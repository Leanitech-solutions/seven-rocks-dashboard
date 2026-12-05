import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../server/db';
import { housekeepingRequests } from '../../../server/schema';
import { getTenantForSession, isStaffRole, requireAuth } from '../../../lib/apiAuth';

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (isStaffRole(auth.session.role)) {
    const h = await db.select().from(housekeepingRequests);
    return NextResponse.json(h);
  }

  const currentTenant = await getTenantForSession(auth.session);
  if (!currentTenant) return NextResponse.json([]);
  const h = await db.select().from(housekeepingRequests).where(eq(housekeepingRequests.tenantId, currentTenant.id));
  return NextResponse.json(h);
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const data = await req.json();
  if (!isStaffRole(auth.session.role)) {
    const currentTenant = await getTenantForSession(auth.session);
    if (!currentTenant) {
      return NextResponse.json({ error: 'Forbidden: Resident profile not found' }, { status: 403 });
    }
    data.tenantId = currentTenant.id;
  }

  const res = await db.insert(housekeepingRequests).values(data).returning();
  return NextResponse.json(res[0]);
}
