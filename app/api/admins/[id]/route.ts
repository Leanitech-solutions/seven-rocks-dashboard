import { NextResponse } from 'next/server';
import { db } from '../../../../server/db';
import { users } from '../../../../server/schema';
import { eq } from 'drizzle-orm';
import { requireRoles } from '../../../../lib/apiAuth';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_MUTABLE_ROLES = new Set(['admin', 'operations', 'finance', 'staff']);

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(['super_admin']);
    if (auth.error) return auth.error;
    const session = auth.session;

    const { id } = await params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid user ID format' }, { status: 400 });
    }

    const existingRows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (existingRows.length === 0) {
      return NextResponse.json({ error: 'Team member not found' }, { status: 404 });
    }
    const existing = existingRows[0];

    const body = await req.json();
    const updateData: any = { updatedAt: new Date() };

    if (body.department !== undefined) {
      updateData.department = Array.isArray(body.department)
        ? body.department.filter((d: unknown) => typeof d === 'string')
        : [];
    }
    if (body.role !== undefined) {
      if (existing.role === 'super_admin' || session.id === id) {
        return NextResponse.json({ error: 'Cannot change Super Admin role from this endpoint' }, { status: 403 });
      }
      if (!ALLOWED_MUTABLE_ROLES.has(body.role)) {
        return NextResponse.json({ error: 'Invalid role assignment' }, { status: 400 });
      }
      updateData.role = body.role;
    }
    if (typeof body.fullName === 'string' && body.fullName.trim()) {
      updateData.fullName = body.fullName.trim();
    }

    await db.update(users).set(updateData).where(eq(users.id, id));

    const updated = await db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        status: users.status,
        department: users.department,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, id));

    return NextResponse.json(updated[0]);
  } catch (err: any) {
    console.error('Admin PATCH error:', err);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(['super_admin']);
    if (auth.error) return auth.error;
    const session = auth.session;

    const { id } = await params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid user ID format' }, { status: 400 });
    }

    if (session.id === id) {
      return NextResponse.json({ error: 'Cannot delete yourself' }, { status: 400 });
    }

    const existingRows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (existingRows.length === 0) {
      return NextResponse.json({ error: 'Team member not found' }, { status: 404 });
    }
    if (existingRows[0].role === 'super_admin') {
      return NextResponse.json({ error: 'Super Admin accounts cannot be deleted via this endpoint' }, { status: 403 });
    }

    await db.delete(users).where(eq(users.id, id));

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('Admin DELETE error:', err);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
