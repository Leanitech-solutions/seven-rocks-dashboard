import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { db } from '../../../../server/db';
import { addOnRequests } from '../../../../server/schema';
import { getTenantForSession, isStaffRole, requireAuth } from '../../../../lib/apiAuth';

export async function GET() {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    if (isStaffRole(auth.session.role)) {
      const a = await db.select().from(addOnRequests).orderBy(desc(addOnRequests.createdAt));
      return NextResponse.json(a);
    }

    const currentTenant = await getTenantForSession(auth.session);
    if (!currentTenant) return NextResponse.json([]);
    const own = await db
      .select()
      .from(addOnRequests)
      .where(eq(addOnRequests.tenantId, currentTenant.id))
      .orderBy(desc(addOnRequests.createdAt));
    return NextResponse.json(own);
  } catch (error) {
    console.error('Error fetching add-on requests:', error);
    return NextResponse.json({ error: 'Failed to fetch add-on requests' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    const data = await req.json();
    let tenantId = data.tenantId;

    if (!isStaffRole(auth.session.role)) {
      const currentTenant = await getTenantForSession(auth.session);
      if (!currentTenant) {
        return NextResponse.json({ error: 'Forbidden: Resident profile not found' }, { status: 403 });
      }
      tenantId = currentTenant.id;
    }

    const res = await db
      .insert(addOnRequests)
      .values({
        tenantId,
        serviceId: data.serviceId,
        status: 'Pending',
        paymentStatus: 'Unpaid',
        recurring: data.recurring || null,
      })
      .returning();

    return NextResponse.json(res[0]);
  } catch (error) {
    console.error('Error creating add-on request:', error);
    return NextResponse.json({ error: 'Failed to create add-on request' }, { status: 500 });
  }
}
