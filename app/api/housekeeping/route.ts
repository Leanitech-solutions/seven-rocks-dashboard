import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { db } from '../../../server/db';
import { appSettings, housekeepingRequests, tenants } from '../../../server/schema';
import { getTenantForSession, isStaffRole, requireAuth } from '../../../lib/apiAuth';
import { addLeaseMonths, getTodayIsoDate, isValidIsoDateString } from '../../../lib/dates';

function addDaysIso(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().split('T')[0];
}

function normalizeFrequency(freq: unknown): 'Single Use' | 'Bi-Monthly' | 'Monthly' {
  if (freq === 'Monthly') return 'Monthly';
  if (freq === 'Bi-Monthly' || freq === 'Bi-Weekly') return 'Bi-Monthly';
  return 'Single Use';
}

export async function GET() {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    if (isStaffRole(auth.session.role)) {
      const h = await db.select().from(housekeepingRequests).orderBy(desc(housekeepingRequests.createdAt));
      return NextResponse.json(h);
    }

    const currentTenant = await getTenantForSession(auth.session);
    if (!currentTenant) return NextResponse.json([]);
    const h = await db
      .select()
      .from(housekeepingRequests)
      .where(eq(housekeepingRequests.tenantId, currentTenant.id))
      .orderBy(desc(housekeepingRequests.createdAt));
    return NextResponse.json(h);
  } catch (err) {
    console.error('Error loading housekeeping requests:', err);
    return NextResponse.json({ error: 'Failed to load housekeeping requests' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    const body = await req.json();
    let targetTenantId = body?.tenantId;

    if (!isStaffRole(auth.session.role)) {
      const currentTenant = await getTenantForSession(auth.session);
      if (!currentTenant) {
        return NextResponse.json({ error: 'Forbidden: Resident profile not found' }, { status: 403 });
      }
      targetTenantId = currentTenant.id;
    }

    if (!targetTenantId) {
      return NextResponse.json({ error: 'tenantId is required' }, { status: 400 });
    }

    const tenantRows = await db.select().from(tenants).where(eq(tenants.id, targetTenantId));
    const tenant = tenantRows[0];
    if (!tenant) {
      return NextResponse.json({ error: 'Resident not found' }, { status: 404 });
    }
    if (tenant.status === 'checked_out') {
      return NextResponse.json(
        { error: 'Cannot schedule housekeeping for a checked-out stay.' },
        { status: 400 }
      );
    }

    const scheduleDate = typeof body?.date === 'string' ? body.date.trim() : '';
    const todayIso = getTodayIsoDate();
    if (!isValidIsoDateString(scheduleDate)) {
      return NextResponse.json({ error: 'Valid YYYY-MM-DD schedule date is required.' }, { status: 400 });
    }
    if (scheduleDate < todayIso) {
      return NextResponse.json(
        { error: `Housekeeping cannot be scheduled in the past (${scheduleDate}).` },
        { status: 400 }
      );
    }

    const frequency = normalizeFrequency(body?.frequency);
    let requestedStatus = typeof body?.status === 'string' ? body.status : 'Scheduled';
    if (requestedStatus === 'In Progress' && scheduleDate > todayIso) {
      requestedStatus = 'Scheduled';
    }

    // Load authoritative pricing tiers when available
    let defaultPrice = frequency === 'Monthly' ? 140 : frequency === 'Bi-Monthly' ? 120 : 40;
    try {
      const settingsRows = await db.select({ pricingTiers: appSettings.pricingTiers }).from(appSettings).limit(1);
      const tiers = settingsRows[0]?.pricingTiers as any;
      if (tiers) {
        if (frequency === 'Monthly' && Number.isFinite(Number(tiers.housekeepingMonthly))) {
          defaultPrice = Number(tiers.housekeepingMonthly);
        } else if (frequency === 'Bi-Monthly' && Number.isFinite(Number(tiers.housekeepingBiWeekly))) {
          defaultPrice = Number(tiers.housekeepingBiWeekly);
        } else if (frequency === 'Single Use' && Number.isFinite(Number(tiers.housekeepingSingle))) {
          defaultPrice = Number(tiers.housekeepingSingle);
        }
      }
    } catch {
      // Fallback to default pricing tiers
    }

    const numericPrice =
      isStaffRole(auth.session.role) && body?.priceValue !== undefined && Number.isFinite(Number(body.priceValue))
        ? String(Math.max(0, Number(body.priceValue)))
        : String(defaultPrice);

    const timeSlot = typeof body?.timeSlot === 'string' && body.timeSlot.trim() ? body.timeSlot.trim() : null;
    const cleaningType =
      typeof body?.cleaningType === 'string' && body.cleaningType.trim() ? body.cleaningType.trim() : 'Standard Clean';
    const specialInstructions =
      typeof body?.specialInstructions === 'string' ? body.specialInstructions.trim() || null : null;

    const assignedToId =
      isStaffRole(auth.session.role) && typeof body?.assignedToId === 'string' && body.assignedToId.trim()
        ? body.assignedToId.trim()
        : null;
    const assignedToName =
      isStaffRole(auth.session.role) && typeof body?.assignedToName === 'string' && body.assignedToName.trim()
        ? body.assignedToName.trim()
        : null;

    const inserted = await db
      .insert(housekeepingRequests)
      .values({
        tenantId: targetTenantId,
        date: scheduleDate,
        frequency,
        timeSlot,
        cleaningType,
        priceValue: numericPrice,
        specialInstructions,
        status: requestedStatus,
        assignedToId,
        assignedToName,
      })
      .returning();

    const parentRow = inserted[0];
    const recurringCountRaw = Number(body?.generateRecurringCount || 0);

    if ((frequency === 'Bi-Monthly' || frequency === 'Monthly') && recurringCountRaw > 1) {
      const cappedCount = Math.min(6, Math.max(2, Math.round(recurringCountRaw)));
      const childValues: any[] = [];
      for (let idx = 1; idx < cappedCount; idx++) {
        const nextDate =
          frequency === 'Monthly' ? addLeaseMonths(scheduleDate, idx) : addDaysIso(scheduleDate, idx * 14);
        if (tenant.leaseEnd && isValidIsoDateString(tenant.leaseEnd) && nextDate > tenant.leaseEnd) {
          break;
        }
        childValues.push({
          tenantId: targetTenantId,
          parentRequestId: parentRow.id,
          date: nextDate,
          frequency,
          timeSlot,
          cleaningType,
          priceValue: numericPrice,
          specialInstructions,
          status: 'Scheduled',
          assignedToId,
          assignedToName,
        });
      }
      if (childValues.length > 0) {
        const children = await db.insert(housekeepingRequests).values(childValues).returning();
        return NextResponse.json([parentRow, ...children], { status: 201 });
      }
    }

    return NextResponse.json(parentRow, { status: 201 });
  } catch (err) {
    console.error('Error creating housekeeping request:', err);
    return NextResponse.json({ error: 'Failed to schedule housekeeping request' }, { status: 500 });
  }
}
