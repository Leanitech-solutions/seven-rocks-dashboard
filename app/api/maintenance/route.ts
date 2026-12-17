import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../server/db';
import { maintenanceTickets } from '../../../server/schema';
import { getTenantForSession, isStaffRole, requireAuth } from '../../../lib/apiAuth';

const ALLOWED_TICKET_CATEGORIES = new Set([
  'Plumbing',
  'Electrical',
  'Heating',
  'Internet/Wi-Fi',
  'Appliance',
  'Key/Access',
  'Payment/Billing',
  'Cleaning',
  'Pests',
  'Noise',
  'Lease/Extension',
  'Check-out',
  'Other',
]);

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
  let tenantId = data?.tenantId;
  if (!isStaffRole(auth.session.role)) {
    const currentTenant = await getTenantForSession(auth.session);
    if (!currentTenant) {
      return NextResponse.json({ error: 'Forbidden: Resident profile not found' }, { status: 403 });
    }
    tenantId = currentTenant.id;
  }

  const category =
    typeof data?.category === 'string' && ALLOWED_TICKET_CATEGORIES.has(data.category)
      ? data.category
      : 'Other';

  const res = await db
    .insert(maintenanceTickets)
    .values({
      tenantId,
      category,
      subject: String(data?.subject || '').trim() || 'Support Request',
      description: String(data?.description || data?.subject || '').trim(),
      priority: data?.priority || 'Medium',
      status: isStaffRole(auth.session.role) ? (data?.status || 'Open') : 'Open',
      assignedToId: isStaffRole(auth.session.role) ? (data?.assignedToId || null) : null,
      assignedToName: isStaffRole(auth.session.role) ? (data?.assignedToName || null) : null,
    })
    .returning();
  return NextResponse.json(res[0]);
}
