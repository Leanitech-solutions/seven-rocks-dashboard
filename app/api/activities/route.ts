import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { activityLogs } from '../../../server/schema';
import { desc } from 'drizzle-orm';
import { STAFF_ROLES, requireRoles } from '../../../lib/apiAuth';

export async function GET() {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;

    const logs = await db.select().from(activityLogs).orderBy(desc(activityLogs.timestamp));
    return NextResponse.json(logs);
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;

    const data = await req.json();
    const res = await db.insert(activityLogs).values(data).returning();
    return NextResponse.json(res[0]);
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
