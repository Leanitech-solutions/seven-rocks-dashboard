import { NextResponse } from 'next/server';
import { db } from '../../../../server/db';
import { addOnServices } from '../../../../server/schema';
import { eq } from 'drizzle-orm';
import { STAFF_ROLES, requireRoles } from '../../../../lib/apiAuth';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;

    const { id } = await params;
    const body = await req.json();
    const updatePayload: Record<string, any> = { updatedAt: new Date() };
    if (body.name !== undefined) updatePayload.name = body.name;
    if (body.description !== undefined) updatePayload.description = body.description;
    if (body.price !== undefined) updatePayload.price = String(body.price);
    if (body.priceLabel !== undefined) updatePayload.priceLabel = body.priceLabel;
    if (body.type !== undefined) updatePayload.type = body.type;
    if (body.category !== undefined) updatePayload.category = body.category;
    if (body.iconName !== undefined) updatePayload.iconName = body.iconName;
    if (body.badge !== undefined) updatePayload.badge = body.badge;
    if (body.options !== undefined) updatePayload.options = body.options;
    if (body.recurring !== undefined) updatePayload.recurring = body.recurring;
    if (body.isActive !== undefined) updatePayload.isActive = Boolean(body.isActive);

    const updated = await db
      .update(addOnServices)
      .set(updatePayload)
      .where(eq(addOnServices.id, id))
      .returning();
    if (!updated.length) {
      return NextResponse.json({ error: 'Add-on service not found' }, { status: 404 });
    }
    return NextResponse.json(updated[0]);
  } catch (error) {
    console.error('Error updating service:', error);
    return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;

    const { id } = await params;
    await db.delete(addOnServices).where(eq(addOnServices.id, id));
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting service:', error);
    return NextResponse.json({ error: 'Failed to delete' }, { status: 500 });
  }
}
