import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../../server/db';
import { addOnRequests } from '../../../../../server/schema';
import { STAFF_ROLES, getTenantForSession, isStaffRole, requireAuth, requireRoles } from '../../../../../lib/apiAuth';

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;

    const { id } = await params;
    const data = await req.json();
    const updateData: Record<string, any> = { updatedAt: new Date() };
    if (data.status !== undefined) updateData.status = data.status;
    if (data.paymentStatus !== undefined) updateData.paymentStatus = data.paymentStatus;

    const res = await db.update(addOnRequests).set(updateData).where(eq(addOnRequests.id, id)).returning();
    if (!res.length) {
      return NextResponse.json({ error: 'Add-on request not found' }, { status: 404 });
    }
    return NextResponse.json(res[0]);
  } catch (error) {
    console.error('Error updating add-on request:', error);
    return NextResponse.json({ error: 'Failed to update add-on request' }, { status: 500 });
  }
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return PUT(req, ctx);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    const { id } = await params;
    if (!isStaffRole(auth.session.role)) {
      const currentTenant = await getTenantForSession(auth.session);
      const existing = await db
        .select({ tenantId: addOnRequests.tenantId })
        .from(addOnRequests)
        .where(eq(addOnRequests.id, id));
      if (!existing.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      if (!currentTenant || existing[0].tenantId !== currentTenant.id) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    await db.delete(addOnRequests).where(eq(addOnRequests.id, id));
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting add-on request:', error);
    return NextResponse.json({ error: 'Failed to delete add-on request' }, { status: 500 });
  }
}
