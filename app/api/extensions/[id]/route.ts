import { NextResponse } from 'next/server';
import { and, eq, ilike, ne, or } from 'drizzle-orm';
import { db } from '../../../../server/db';
import { activityLogs, contractExtensionRequests, maintenanceTickets, tenants } from '../../../../server/schema';
import { ADMIN_ROLES, requireRoles } from '../../../../lib/apiAuth';
import { addLeaseMonths, calculateLeaseMonths, getTodayIsoDate, isValidIsoDateString } from '../../../../lib/dates';
import { stripTenantSecrets } from '../../../../lib/pii';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(ADMIN_ROLES);
    if (auth.error) return auth.error;

    const { id } = await params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid extension request ID' }, { status: 400 });
    }

    const existingRows = await db
      .select()
      .from(contractExtensionRequests)
      .where(eq(contractExtensionRequests.id, id));
    if (!existingRows.length) {
      return NextResponse.json({ error: 'Extension request not found' }, { status: 404 });
    }
    const existingReq = existingRows[0];

    const body = await req.json();
    const {
      status,
      customEndDate,
      durationMonths,
      reviewNotes,
      updateDepositIfApplicable,
    } = body || {};

    if (status !== 'Approved' && status !== 'Rejected') {
      return NextResponse.json({ error: 'Status must be Approved or Rejected' }, { status: 400 });
    }

    if (existingReq.status !== 'Pending') {
      return NextResponse.json(
        { error: `Extension request is already ${existingReq.status.toLowerCase()}` },
        { status: 409 }
      );
    }

    const tenantRows = await db
      .select()
      .from(tenants)
      .where(eq(tenants.id, existingReq.tenantId));
    const tenant = tenantRows[0];
    if (!tenant) {
      return NextResponse.json({ error: 'Associated tenant not found' }, { status: 404 });
    }

    const actor = auth.session.email || 'Admin';
    const now = new Date();
    const trimmedNotes = typeof reviewNotes === 'string' ? reviewNotes.trim() : undefined;

    let updatedTenantPayload: Record<string, any> | null = null;
    let finalEndDate = existingReq.newEndDate;
    let updatedRequestedMonths = existingReq.requestedDurationMonths;

    if (status === 'Approved') {
      if (tenant.status === 'checked_out') {
        return NextResponse.json(
          { error: 'Cannot approve an extension for a checked-out tenant' },
          { status: 400 }
        );
      }

      const baseEndDate =
        (isValidIsoDateString(tenant.leaseEnd) ? tenant.leaseEnd : null) ||
        (isValidIsoDateString(existingReq.currentEndDate) ? existingReq.currentEndDate : null) ||
        getTodayIsoDate();

      if (customEndDate !== undefined && customEndDate !== null && customEndDate !== '') {
        if (!isValidIsoDateString(customEndDate) || customEndDate <= baseEndDate) {
          return NextResponse.json(
            { error: `Custom end date must be a valid YYYY-MM-DD date after ${baseEndDate}` },
            { status: 400 }
          );
        }
        finalEndDate = customEndDate;
      } else if (durationMonths !== undefined && Number(durationMonths) > 0) {
        finalEndDate = addLeaseMonths(baseEndDate, Math.round(Number(durationMonths)));
      } else if (
        existingReq.newEndDate &&
        isValidIsoDateString(existingReq.newEndDate) &&
        existingReq.newEndDate > baseEndDate
      ) {
        finalEndDate = existingReq.newEndDate;
      } else {
        finalEndDate = addLeaseMonths(baseEndDate, existingReq.requestedDurationMonths || 3);
      }

      const addedExactMonths = calculateLeaseMonths(baseEndDate, finalEndDate);
      updatedRequestedMonths = Math.max(1, Math.round(addedExactMonths));

      const hasValidStart = isValidIsoDateString(tenant.leaseStart);
      const previousTermMonths = hasValidStart
        ? calculateLeaseMonths(tenant.leaseStart, baseEndDate)
        : Number(tenant.contractLengthMonths || 0);
      const newTermExactMonths = hasValidStart
        ? calculateLeaseMonths(tenant.leaseStart, finalEndDate)
        : previousTermMonths + addedExactMonths;
      const newContractLengthInt = Math.max(1, Math.round(newTermExactMonths));

      let nextDepositAmount = Number(tenant.depositAmount || 0);
      if (
        updateDepositIfApplicable !== false &&
        previousTermMonths > 0 &&
        previousTermMonths < 6 &&
        newTermExactMonths >= 6 &&
        Number(tenant.rentAmount || 0) > 0
      ) {
        nextDepositAmount = Math.max(nextDepositAmount, Math.round(Number(tenant.rentAmount) * 2));
      }

      const currentHistory: any[] = Array.isArray(tenant.stayHistory) ? [...tenant.stayHistory] : [];
      if (currentHistory.length === 0 && hasValidStart && baseEndDate) {
        currentHistory.push({
          type: 'initial',
          fromEnd: tenant.leaseStart,
          toEnd: baseEndDate,
          months: calculateLeaseMonths(tenant.leaseStart, baseEndDate),
          roomNumber: tenant.roomNumber || undefined,
          updatedBy: 'System',
          updatedAt: tenant.createdAt ? new Date(tenant.createdAt).toISOString() : now.toISOString(),
          notes: 'Initial lease term',
        });
      }

      currentHistory.push({
        type: 'extension',
        fromEnd: baseEndDate,
        toEnd: finalEndDate,
        months: addedExactMonths,
        roomNumber: tenant.roomNumber || undefined,
        updatedBy: actor,
        updatedAt: now.toISOString(),
        notes: trimmedNotes || existingReq.notes || 'Lease extension approved',
      });

      const updatedTenants = await db
        .update(tenants)
        .set({
          leaseEnd: finalEndDate,
          contractLengthMonths: newContractLengthInt,
          depositAmount: String(nextDepositAmount),
          stayHistory: currentHistory,
          updatedAt: now,
        })
        .where(eq(tenants.id, tenant.id))
        .returning();

      if (updatedTenants[0]) {
        updatedTenantPayload = stripTenantSecrets(updatedTenants[0]);
      }
    }

    const updatedRequests = await db
      .update(contractExtensionRequests)
      .set({
        status,
        newEndDate: finalEndDate,
        requestedDurationMonths: updatedRequestedMonths,
        reviewedBy: actor,
        reviewedAt: now,
        reviewNotes: trimmedNotes !== undefined ? trimmedNotes : existingReq.reviewNotes,
        updatedAt: now,
      })
      .where(eq(contractExtensionRequests.id, id))
      .returning();

    // Auto-resolve any matching open lease extension ticket created for this resident
    try {
      await db
        .update(maintenanceTickets)
        .set({
          status: 'Resolved',
          updatedAt: now,
        })
        .where(
          and(
            eq(maintenanceTickets.tenantId, existingReq.tenantId),
            or(
              eq(maintenanceTickets.category, 'Lease/Extension'),
              ilike(maintenanceTickets.subject, 'Stay Extension Request%')
            )
          )
        );
    } catch (ticketErr) {
      console.error('Failed to sync extension support ticket status:', ticketErr);
    }

    try {
      await db.insert(activityLogs).values({
        type: 'tenant',
        user: actor,
        action: status === 'Approved' ? 'Lease Extension Approved' : 'Lease Extension Rejected',
        details:
          status === 'Approved'
            ? `Approved stay extension for ${tenant.fullName} (${tenant.roomNumber || 'Unassigned'}) through ${finalEndDate}.`
            : `Declined stay extension request for ${tenant.fullName} (${tenant.roomNumber || 'Unassigned'}).${trimmedNotes ? ` Reason: ${trimmedNotes}` : ''}`,
      });
    } catch (logErr) {
      console.error('Failed to write extension activity log:', logErr);
    }

    const row = updatedRequests[0];

    let supersededRequestIds: string[] = [];
    if (status === 'Approved') {
      const supersededRows = await db
        .update(contractExtensionRequests)
        .set({
          status: 'Rejected',
          reviewedBy: actor,
          reviewedAt: now,
          reviewNotes: 'Superseded by approved extension request',
          updatedAt: now,
        })
        .where(
          and(
            eq(contractExtensionRequests.tenantId, existingReq.tenantId),
            eq(contractExtensionRequests.status, 'Pending'),
            ne(contractExtensionRequests.id, id)
          )
        )
        .returning({ id: contractExtensionRequests.id });
      supersededRequestIds = supersededRows.map(r => r.id);
    }

    return NextResponse.json({
      request: {
        ...row,
        tenantName: tenant.fullName,
        roomNumber: tenant.roomNumber,
        building: 'Seven Rocks',
        propertyType: tenant.propertyType,
        requestDate: row.requestDate,
        createdAt: row.requestDate,
      },
      tenant: updatedTenantPayload,
      supersededRequestIds,
    });
  } catch (error) {
    console.error('Error processing extension request:', error);
    return NextResponse.json({ error: 'Failed to process extension request' }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(ADMIN_ROLES);
    if (auth.error) return auth.error;

    const { id } = await params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid extension request ID' }, { status: 400 });
    }

    const deleted = await db
      .delete(contractExtensionRequests)
      .where(eq(contractExtensionRequests.id, id))
      .returning();

    if (!deleted.length) {
      return NextResponse.json({ error: 'Extension request not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting extension request:', error);
    return NextResponse.json({ error: 'Failed to delete extension request' }, { status: 500 });
  }
}
