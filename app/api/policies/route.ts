import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { policies } from '../../../server/schema';

import { requireRoles } from '../../../lib/apiAuth';

export async function GET() {
  try {
    const allPolicies = await db.select().from(policies);
    return NextResponse.json(allPolicies);
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireRoles(['super_admin', 'admin', 'operations']);
    if (auth.error) return auth.error;
    const data = await req.json();
    const res = await db.insert(policies).values(data).returning();
    return NextResponse.json(res[0]);
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
