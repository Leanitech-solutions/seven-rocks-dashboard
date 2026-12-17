import { NextResponse } from 'next/server';
import { db } from '../../../../server/db';
import { addOnRequests, addOnServices, tenants, activityLogs } from '../../../../server/schema';
import { eq } from 'drizzle-orm';
import { STAFF_ROLES, getTenantForSession, isStaffRole, requireAuth, requireRoles } from '../../../../lib/apiAuth';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;

    const { id } = await params;
    const body = await req.json();
    const { status, paymentStatus } = body;

    const updateData: any = { updatedAt: new Date() };
    if (status) updateData.status = status;
    if (paymentStatus) updateData.paymentStatus = paymentStatus;

    await db.update(addOnRequests)
      .set(updateData)
      .where(eq(addOnRequests.id, id));

    // Return updated row with joins
    const data = await db
      .select({
        id: addOnRequests.id,
        tenantId: addOnRequests.tenantId,
        tenantName: tenants.fullName,
        roomNumber: tenants.roomNumber,
        serviceId: addOnRequests.serviceId,
        serviceName: addOnServices.name,
        category: addOnServices.category,
        priceValue: addOnServices.price,
        priceLabel: addOnServices.priceLabel,
        status: addOnRequests.status,
        paymentStatus: addOnRequests.paymentStatus,
        requestDate: addOnRequests.createdAt,
        recurring: addOnRequests.recurring,
      })
      .from(addOnRequests)
      .leftJoin(tenants, eq(addOnRequests.tenantId, tenants.id))
      .leftJoin(addOnServices, eq(addOnRequests.serviceId, addOnServices.id))
      .where(eq(addOnRequests.id, id));

    const row = data[0];
    if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const numPrice = Number(row.priceValue) || 0;
    return NextResponse.json({
      ...row,
      category: row.category || 'Other',
      priceValue: numPrice,
      priceDetails: row.priceLabel || (numPrice > 0 ? `€${numPrice}` : 'Price TBC'),
    });
  } catch (error) {
    console.error('Error updating add-on request:', error);
    return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    const { id } = await params;
    if (!isStaffRole(auth.session.role)) {
      const currentTenant = await getTenantForSession(auth.session);
      const existing = await db.select({ tenantId: addOnRequests.tenantId }).from(addOnRequests).where(eq(addOnRequests.id, id));
      if (!existing.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      if (!currentTenant || existing[0].tenantId !== currentTenant.id) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    await db.delete(addOnRequests).where(eq(addOnRequests.id, id));

    try {
      await db.insert(activityLogs).values({
        type: 'addon',
        user: auth.session.email || 'User',
        action: 'Add-on Request Deleted',
        details: `Add-on request ${id} deleted by ${auth.session.email}.`,
      });
    } catch (e) {
      console.error('Failed to log add-on request deletion:', e);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting add-on request:', error);
    return NextResponse.json({ error: 'Failed to delete' }, { status: 500 });
  }
}
