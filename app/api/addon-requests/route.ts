import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { addOnRequests, addOnServices, tenants } from '../../../server/schema';
import { eq, desc } from 'drizzle-orm';
import { getTenantForSession, isStaffRole, requireAuth } from '../../../lib/apiAuth';

function formatAddOnRequestRow(r: any) {
  const numPrice = Number(r.priceValue) || 0;
  return {
    id: r.id,
    tenantId: r.tenantId,
    tenantName: r.tenantName || 'Resident',
    roomNumber: r.roomNumber || 'Unknown',
    serviceId: r.serviceId,
    serviceName: r.serviceName || 'Unknown Service',
    category: r.category || 'Other',
    requestDate: r.requestDate,
    priceValue: numPrice,
    priceDetails: r.priceLabel || (numPrice > 0 ? `€${numPrice}` : 'Price TBC'),
    status: r.status || 'Pending',
    paymentStatus: r.paymentStatus || 'Unpaid',
    recurring: r.recurring || undefined,
  };
}

const requestSelection = {
  id: addOnRequests.id,
  tenantId: addOnRequests.tenantId,
  tenantName: tenants.fullName,
  roomNumber: tenants.roomNumber,
  serviceId: addOnRequests.serviceId,
  serviceName: addOnServices.name,
  category: addOnServices.category,
  requestDate: addOnRequests.createdAt,
  priceValue: addOnServices.price,
  priceLabel: addOnServices.priceLabel,
  status: addOnRequests.status,
  paymentStatus: addOnRequests.paymentStatus,
  recurring: addOnRequests.recurring,
};

export async function GET() {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    const baseQuery = db
      .select(requestSelection)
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

    return NextResponse.json(data.map(formatAddOnRequestRow));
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

    if (body.serviceId) {
      const serviceRows = await db.select().from(addOnServices).where(eq(addOnServices.id, body.serviceId));
      if (!serviceRows.length) {
        return NextResponse.json({ error: 'Add-on service not found' }, { status: 404 });
      }
      if (serviceRows[0].isActive === false) {
        return NextResponse.json(
          { error: 'This add-on service is currently paused and unavailable.' },
          { status: 400 }
        );
      }
    }

    const res = await db
      .insert(addOnRequests)
      .values({
        tenantId,
        serviceId: body.serviceId,
        status: 'Pending',
        paymentStatus: 'Unpaid',
        recurring: body.recurring || null,
      })
      .returning();

    const data = await db
      .select(requestSelection)
      .from(addOnRequests)
      .leftJoin(tenants, eq(addOnRequests.tenantId, tenants.id))
      .leftJoin(addOnServices, eq(addOnRequests.serviceId, addOnServices.id))
      .where(eq(addOnRequests.id, res[0].id));

    return NextResponse.json(data[0] ? formatAddOnRequestRow(data[0]) : res[0]);
  } catch (error) {
    console.error('Error creating add-on request:', error);
    return NextResponse.json({ error: 'Failed to create' }, { status: 500 });
  }
}
