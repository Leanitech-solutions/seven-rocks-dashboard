import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { inspections } from '../../../server/schema';
import { STAFF_ROLES, requireRoles } from '../../../lib/apiAuth';

export async function POST(req: Request) {
  const auth = await requireRoles(STAFF_ROLES);
  if (auth.error) return auth.error;

  const data = await req.json();
  const res = await db.insert(inspections).values(data).returning();
  return NextResponse.json(res[0]);
}
