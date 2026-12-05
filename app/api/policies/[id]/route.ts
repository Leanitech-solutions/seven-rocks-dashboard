import { NextResponse } from 'next/server';
import { db } from '../../../../server/db';
import { policies } from '../../../../server/schema';
import { eq } from 'drizzle-orm';
import { requireRoles } from '../../../../lib/apiAuth';

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(['super_admin', 'admin', 'operations']);
    if (auth.error) return auth.error;
    const { id } = await context.params;
    const data = await req.json();
    const res = await db.update(policies).set(data).where(eq(policies.id, id)).returning();
    return NextResponse.json(res[0]);
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(['super_admin', 'admin', 'operations']);
    if (auth.error) return auth.error;
    const { id } = await context.params;
    await db.delete(policies).where(eq(policies.id, id));
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
