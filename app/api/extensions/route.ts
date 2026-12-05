import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { contractExtensionRequests } from '../../../server/schema';
import { desc, eq } from 'drizzle-orm';
import { STAFF_ROLES, getTenantForSession, isStaffRole, requireAuth } from '../../../lib/apiAuth';

export async function GET() {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    if (isStaffRole(auth.session.role)) {
      const extensions = await db
        .select()
        .from(contractExtensionRequests)
        .orderBy(desc(contractExtensionRequests.requestDate));
      return NextResponse.json(extensions);
    }

    const currentTenant = await getTenantForSession(auth.session);
    if (!currentTenant) return NextResponse.json([]);
    const own = await db
      .select()
      .from(contractExtensionRequests)
      .where(eq(contractExtensionRequests.tenantId, currentTenant.id))
      .orderBy(desc(contractExtensionRequests.requestDate));
    return NextResponse.json(own);
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    const data = await req.json();
    let tenantId = data.tenantId;
    let status = data.status || 'Pending';

    if (!isStaffRole(auth.session.role)) {
      const currentTenant = await getTenantForSession(auth.session);
      if (!currentTenant) {
        return NextResponse.json({ error: 'Forbidden: Resident profile not found' }, { status: 403 });
      }
      tenantId = currentTenant.id;
      status = 'Pending';
    }

    if (!STAFF_ROLES.includes(auth.session.role) && auth.session.role !== 'tenant') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const res = await db
      .insert(contractExtensionRequests)
      .values({
        tenantId,
        currentEndDate: data.currentEndDate,
        requestedDurationMonths: Number(data.requestedDurationMonths) || 1,
        newEndDate: data.newEndDate,
        status,
        notes: data.notes || null,
      })
      .returning();

    return NextResponse.json(res[0]);
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
