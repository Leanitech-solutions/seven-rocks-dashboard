import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../server/db';
import { housekeepingRequests, tenants } from '../../../../server/schema';
import { getTenantForSession, isStaffRole, requireAuth } from '../../../../lib/apiAuth';
import { getTodayIsoDate, isValidIsoDateString } from '../../../../lib/dates';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    const { id } = await params;

    const existingRows = await db
      .select()
      .from(housekeepingRequests)
      .where(eq(housekeepingRequests.id, id));
    if (!existingRows.length) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    const existingReq = existingRows[0];

    if (!isStaffRole(auth.session.role)) {
      const currentTenant = await getTenantForSession(auth.session);
      if (!currentTenant || existingReq.tenantId !== currentTenant.id) {
        return NextResponse.json({ error: 'Forbidden: You do not have access to this request' }, { status: 403 });
      }
    }

    const raw = await req.text();
    const body = raw ? JSON.parse(raw) : {};
    const status = typeof body === 'string' ? body : body?.status;
    const {
      scheduleDate,
      date,
      frequency,
      priceValue,
      timeSlot,
      cleaningType,
      notes,
      specialInstructions,
      assignedToId,
      assignedToName,
    } = typeof body === 'object' && body !== null ? body : {};

    const nextDate = typeof (scheduleDate ?? date) === 'string' ? (scheduleDate ?? date).trim() : undefined;
    const todayIso = getTodayIsoDate();

    if (nextDate !== undefined) {
      if (!isValidIsoDateString(nextDate)) {
        return NextResponse.json({ error: 'Invalid YYYY-MM-DD schedule date' }, { status: 400 });
      }
      if (nextDate < todayIso && nextDate !== existingReq.date) {
        return NextResponse.json({ error: 'Cannot reschedule housekeeping to a past date.' }, { status: 400 });
      }
    }

    const effectiveDate = nextDate ?? existingReq.date;
    if (status === 'In Progress' && effectiveDate > todayIso) {
      return NextResponse.json(
        { error: `Cannot start "In Progress" for a future visit scheduled on ${effectiveDate}.` },
        { status: 400 }
      );
    }

    const updateData: any = { updatedAt: new Date() };
    if (status) updateData.status = status;
    if (nextDate !== undefined) updateData.date = nextDate;
    if (frequency) updateData.frequency = frequency === 'Bi-Weekly' ? 'Bi-Monthly' : frequency;
    if (priceValue !== undefined) updateData.priceValue = String(priceValue);
    if (timeSlot !== undefined) updateData.timeSlot = timeSlot || null;
    if (cleaningType !== undefined) updateData.cleaningType = cleaningType || null;
    if (notes !== undefined || specialInstructions !== undefined) {
      updateData.specialInstructions = (specialInstructions ?? notes) || null;
    }
    if (isStaffRole(auth.session.role)) {
      if (assignedToId !== undefined) updateData.assignedToId = assignedToId || null;
      if (assignedToName !== undefined) updateData.assignedToName = assignedToName || null;
    }

    await db.update(housekeepingRequests).set(updateData).where(eq(housekeepingRequests.id, id));

    const updated = await db
      .select({
        id: housekeepingRequests.id,
        tenantId: housekeepingRequests.tenantId,
        tenantName: tenants.fullName,
        roomNumber: tenants.roomNumber,
        building: tenants.propertyLocation,
        scheduleDate: housekeepingRequests.date,
        requestedAt: housekeepingRequests.createdAt,
        frequency: housekeepingRequests.frequency,
        timeSlot: housekeepingRequests.timeSlot,
        cleaningType: housekeepingRequests.cleaningType,
        parentRequestId: housekeepingRequests.parentRequestId,
        priceValue: housekeepingRequests.priceValue,
        status: housekeepingRequests.status,
        notes: housekeepingRequests.specialInstructions,
        assignedToId: housekeepingRequests.assignedToId,
        assignedToName: housekeepingRequests.assignedToName,
      })
      .from(housekeepingRequests)
      .leftJoin(tenants, eq(housekeepingRequests.tenantId, tenants.id))
      .where(eq(housekeepingRequests.id, id));

    if (!updated.length) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const row = updated[0];
    return NextResponse.json({
      id: row.id,
      tenantId: row.tenantId,
      tenantName: row.tenantName || 'Resident',
      roomNumber: row.roomNumber || 'Unknown',
      building: row.building || 'Seven Rocks',
      scheduleDate: row.scheduleDate,
      requestedAt: row.requestedAt ? new Date(row.requestedAt).toISOString().split('T')[0] : row.scheduleDate,
      frequency: row.frequency === 'Bi-Weekly' ? 'Bi-Monthly' : (row.frequency || 'Single Use'),
      timeSlot: row.timeSlot || undefined,
      cleaningType: row.cleaningType || undefined,
      parentRequestId: row.parentRequestId || undefined,
      priceValue: Number(row.priceValue) || 40,
      status: row.status,
      notes: row.notes,
      assignedToId: row.assignedToId || undefined,
      assignedToName: row.assignedToName || undefined,
    });
  } catch (error) {
    console.error('Error updating housekeeping:', error);
    return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    const { id } = await params;

    if (!isStaffRole(auth.session.role)) {
      const currentTenant = await getTenantForSession(auth.session);
      const existing = await db
        .select({ tenantId: housekeepingRequests.tenantId })
        .from(housekeepingRequests)
        .where(eq(housekeepingRequests.id, id));
      if (!existing.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      if (!currentTenant || existing[0].tenantId !== currentTenant.id) {
        return NextResponse.json({ error: 'Forbidden: You do not have access to this request' }, { status: 403 });
      }
    }

    await db.delete(housekeepingRequests).where(eq(housekeepingRequests.id, id));
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting housekeeping:', error);
    return NextResponse.json({ error: 'Failed to delete' }, { status: 500 });
  }
}
