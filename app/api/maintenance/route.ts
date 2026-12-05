import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../server/db';
import { maintenanceTickets } from '../../../server/schema';
import { getTenantForSession, isStaffRole, requireAuth } from '../../../lib/apiAuth';

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (isStaffRole(auth.session.role)) {
    const t = await db.select().from(maintenanceTickets);
    return NextResponse.json(t);
  }

  const currentTenant = await getTenantForSession(auth.session);
  if (!currentTenant) return NextResponse.json([]);
  const t = await db.select().from(maintenanceTickets).where(eq(maintenanceTickets.tenantId, currentTenant.id));
  return NextResponse.json(t);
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

  const res = await db.insert(maintenanceTickets).values(data).returning();
  return NextResponse.json(res[0]);
}
