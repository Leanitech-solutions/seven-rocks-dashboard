import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { addOnRequests, addOnServices, tenants } from '../../../server/schema';
import { eq, desc } from 'drizzle-orm';
import { getTenantForSession, isStaffRole, requireAuth } from '../../../lib/apiAuth';

export async function GET() {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    const baseQuery = db
      .select({
        id: addOnRequests.id,
        tenantId: addOnRequests.tenantId,
        tenantName: tenants.fullName,
        roomNumber: tenants.roomNumber,
        serviceId: addOnRequests.serviceId,
        serviceName: addOnServices.name,
        category: addOnServices.type,
        requestDate: addOnRequests.createdAt,
        priceValue: addOnServices.price,
        priceDetails: addOnServices.description,
        status: addOnRequests.status,
        paymentStatus: addOnRequests.paymentStatus,
        recurring: addOnRequests.recurring,
      })
      .from(addOnRequests)
      .leftJoin(tenants, eq(addOnRequests.tenantId, tenants.id))
      .leftJoin(addOnServices, eq(addOnRequests.serviceId, addOnServices.id));

    let data;
    if (isStaffRole(auth.session.role)) {
      data = await baseQuery.orderBy(desc(addOnRequests.createdAt));
    } else {
      const currentTenant = await getTenantForSession(auth.session);
      if (!currentTenant) return NextResponse.json([]);
      data = await baseQuery.where(eq(addOnRequests.tenantId, currentTenant.id)).orderBy(desc(addOnRequests.createdAt));
    }
      
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching add-on requests:', error);
    return NextResponse.json({ error: 'Failed to fetch' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    const body = await req.json();
    let tenantId = body.tenantId;
    if (!isStaffRole(auth.session.role)) {
      const currentTenant = await getTenantForSession(auth.session);
      if (!currentTenant) {
        return NextResponse.json({ error: 'Forbidden: Resident profile not found' }, { status: 403 });
      }
      tenantId = currentTenant.id;
    }

    const res = await db.insert(addOnRequests).values({
      tenantId,
      serviceId: body.serviceId,
      status: 'Pending',
      paymentStatus: 'Unpaid',
      recurring: body.recurring || null,
    }).returning();
    
    // Fetch the joined data to return to the client
    const data = await db
      .select({
        id: addOnRequests.id,
        tenantId: addOnRequests.tenantId,
        tenantName: tenants.fullName,
        roomNumber: tenants.roomNumber,
        serviceId: addOnRequests.serviceId,
        serviceName: addOnServices.name,
        category: addOnServices.type,
        requestDate: addOnRequests.createdAt,
        priceValue: addOnServices.price,
        priceDetails: addOnServices.description,
        status: addOnRequests.status,
        paymentStatus: addOnRequests.paymentStatus,
        recurring: addOnRequests.recurring,
      })
      .from(addOnRequests)
      .leftJoin(tenants, eq(addOnRequests.tenantId, tenants.id))
      .leftJoin(addOnServices, eq(addOnRequests.serviceId, addOnServices.id))
      .where(eq(addOnRequests.id, res[0].id));

    return NextResponse.json(data[0]);
  } catch (error) {
    console.error('Error creating add-on request:', error);
    return NextResponse.json({ error: 'Failed to create' }, { status: 500 });
  }
}
