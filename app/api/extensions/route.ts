import { NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../../server/db';
import { activityLogs, contractExtensionRequests, tenants } from '../../../server/schema';
import { ADMIN_ROLES, getTenantForSession, requireAuth } from '../../../lib/apiAuth';
import { addLeaseMonths, calculateLeaseMonths, getTodayIsoDate, isValidIsoDateString } from '../../../lib/dates';

export async function GET() {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    const baseSelect = {
      id: contractExtensionRequests.id,
      tenantId: contractExtensionRequests.tenantId,
      tenantName: tenants.fullName,
      roomNumber: tenants.roomNumber,
      propertyType: tenants.propertyType,
      currentEndDate: contractExtensionRequests.currentEndDate,
      requestedDurationMonths: contractExtensionRequests.requestedDurationMonths,
      newEndDate: contractExtensionRequests.newEndDate,
      status: contractExtensionRequests.status,
      notes: contractExtensionRequests.notes,
      reviewedBy: contractExtensionRequests.reviewedBy,
      reviewedAt: contractExtensionRequests.reviewedAt,
      reviewNotes: contractExtensionRequests.reviewNotes,
      requestDate: contractExtensionRequests.requestDate,
    };

    if (ADMIN_ROLES.includes(auth.session.role)) {
      const rows = await db
        .select(baseSelect)
        .from(contractExtensionRequests)
        .leftJoin(tenants, eq(contractExtensionRequests.tenantId, tenants.id))
        .orderBy(desc(contractExtensionRequests.requestDate));

      return NextResponse.json(
        rows.map((r) => ({
          ...r,
          createdAt: r.requestDate,
          building: 'Seven Rocks',
        }))
      );
    }

    if (auth.session.role === 'staff') {
      return NextResponse.json([]);
    }

    const currentTenant = await getTenantForSession(auth.session);
    if (!currentTenant) return NextResponse.json([]);

    const rows = await db
      .select(baseSelect)
      .from(contractExtensionRequests)
      .leftJoin(tenants, eq(contractExtensionRequests.tenantId, tenants.id))
      .where(eq(contractExtensionRequests.tenantId, currentTenant.id))
      .orderBy(desc(contractExtensionRequests.requestDate));

    return NextResponse.json(
      rows.map((r) => ({
        ...r,
        createdAt: r.requestDate,
        building: 'Seven Rocks',
      }))
    );
  } catch (error) {
    console.error('Error fetching extension requests:', error);
    return NextResponse.json({ error: 'Failed to load extension requests' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    if (auth.session.role === 'staff') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    let targetTenantId: string = body?.tenantId;

    if (!ADMIN_ROLES.includes(auth.session.role)) {
      const currentTenant = await getTenantForSession(auth.session);
      if (!currentTenant) {
        return NextResponse.json({ error: 'Forbidden: Resident profile not found' }, { status: 403 });
      }
      targetTenantId = currentTenant.id;
    }

    if (!targetTenantId) {
      return NextResponse.json({ error: 'tenantId is required' }, { status: 400 });
    }

    const tenantRows = await db.select().from(tenants).where(eq(tenants.id, targetTenantId));
    const tenant = tenantRows[0];
    if (!tenant) {
      return NextResponse.json({ error: 'Tenant not found' }, { status: 404 });
    }

    if (tenant.status === 'checked_out') {
      return NextResponse.json(
        { error: 'Cannot create a lease extension request for a checked-out stay' },
        { status: 400 }
      );
    }

    const existingPending = await db
      .select({ id: contractExtensionRequests.id })
      .from(contractExtensionRequests)
      .where(
        and(
          eq(contractExtensionRequests.tenantId, targetTenantId),
          eq(contractExtensionRequests.status, 'Pending')
        )
      );

    if (existingPending.length > 0) {
      return NextResponse.json(
        { error: 'A pending lease extension request already exists for this resident.' },
        { status: 409 }
      );
    }

    const effectiveCurrentEnd =
      (isValidIsoDateString(body?.currentEndDate) ? body.currentEndDate : null) ||
      (isValidIsoDateString(tenant.leaseEnd) ? tenant.leaseEnd : null) ||
      getTodayIsoDate();

    let resolvedNewEnd: string;
    let resolvedMonths: number;

    if (body?.newEndDate && isValidIsoDateString(body.newEndDate)) {
      if (body.newEndDate <= effectiveCurrentEnd) {
        return NextResponse.json(
          { error: `Requested end date must be after current end date (${effectiveCurrentEnd})` },
          { status: 400 }
        );
      }
      resolvedNewEnd = body.newEndDate;
      resolvedMonths = body?.requestedDurationMonths
        ? Math.max(1, Math.round(Number(body.requestedDurationMonths)))
        : Math.max(1, Math.round(calculateLeaseMonths(effectiveCurrentEnd, resolvedNewEnd)));
    } else {
      const requestedMonthsRaw = Number(body?.requestedDurationMonths);
      const monthsInt = Number.isFinite(requestedMonthsRaw) && requestedMonthsRaw > 0
        ? Math.min(36, Math.round(requestedMonthsRaw))
        : 3;
      resolvedMonths = monthsInt;
      resolvedNewEnd = addLeaseMonths(effectiveCurrentEnd, monthsInt);
    }

    const inserted = await db
      .insert(contractExtensionRequests)
      .values({
        tenantId: targetTenantId,
        currentEndDate: effectiveCurrentEnd,
        requestedDurationMonths: resolvedMonths,
        newEndDate: resolvedNewEnd,
        status: 'Pending',
        notes: typeof body?.notes === 'string' ? body.notes.trim() || null : null,
      })
      .returning();

    const row = inserted[0];

    try {
      await db.insert(activityLogs).values({
        type: 'tenant',
        user: auth.session.email || tenant.fullName,
        action: 'Extension Requested',
        details: `Lease extension request submitted for ${tenant.fullName} (${tenant.roomNumber || 'Unassigned'}) through ${resolvedNewEnd}.`,
      });
    } catch (logErr) {
      console.error('Failed to log extension request creation:', logErr);
    }

    return NextResponse.json(
      {
        ...row,
        tenantName: tenant.fullName,
        roomNumber: tenant.roomNumber,
        building: 'Seven Rocks',
        propertyType: tenant.propertyType,
        requestDate: row.requestDate,
        createdAt: row.requestDate,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating extension request:', error);
    return NextResponse.json({ error: 'Failed to submit extension request' }, { status: 500 });
  }
}
