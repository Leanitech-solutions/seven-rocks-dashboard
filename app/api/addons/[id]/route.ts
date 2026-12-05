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
    const updated = await db.update(addOnServices)
      .set({
        name: body.name,
        description: body.description,
        price: body.price,
        priceLabel: body.priceLabel,
        type: body.type,
        category: body.category,
        iconName: body.iconName,
        badge: body.badge !== undefined ? body.badge : undefined,
        options: body.options !== undefined ? body.options : undefined,
        recurring: body.recurring !== undefined ? body.recurring : undefined,
        updatedAt: new Date(),
      })
      .where(eq(addOnServices.id, id))
      .returning();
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
