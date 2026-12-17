import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { addOnServices } from '../../../server/schema';
import { desc, eq } from 'drizzle-orm';
import { STAFF_ROLES, isStaffRole, requireAuth, requireRoles } from '../../../lib/apiAuth';

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (isStaffRole(auth.session.role)) {
    const a = await db.select().from(addOnServices).orderBy(desc(addOnServices.createdAt));
    return NextResponse.json(a);
  }

  const a = await db
    .select()
    .from(addOnServices)
    .where(eq(addOnServices.isActive, true))
    .orderBy(desc(addOnServices.createdAt));
  return NextResponse.json(a);
}

export async function POST(req: Request) {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;

    const body = await req.json();
    const res = await db.insert(addOnServices).values({
      name: body.name,
      description: body.description || '',
      price: String(body.price || body.priceVal || '0'),
      priceLabel: body.priceLabel || body.price || '',
      type: body.type || 'Subscription',
      category: body.category || 'other',
      iconName: body.iconName || 'Sparkles',
      badge: body.badge || null,
      options: body.options || [],
      recurring: body.recurring || null,
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
    }).returning();
    return NextResponse.json(res[0]);
  } catch (error) {
    console.error('Error creating service:', error);
    return NextResponse.json({ error: 'Failed to create' }, { status: 500 });
  }
}
