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

    const updatePayload: Record<string, any> = {};
    if (typeof data?.category === 'string' && data.category.trim()) updatePayload.category = data.category.trim();
    if (typeof data?.question === 'string' && data.question.trim()) updatePayload.question = data.question.trim();
    if (typeof data?.answer === 'string' && data.answer.trim()) updatePayload.answer = data.answer.trim();
    if (data?.audience === 'staff' || data?.audience === 'resident') updatePayload.audience = data.audience;

    const res = await db.update(policies).set(updatePayload).where(eq(policies.id, id)).returning();
    if (!res.length) return NextResponse.json({ error: 'Policy not found' }, { status: 404 });
    return NextResponse.json(res[0]);
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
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
