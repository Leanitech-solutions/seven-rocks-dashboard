import { NextResponse } from 'next/server';
import { db } from '../../../../server/db';
import { 
  tenants, 
  invoices, 
  maintenanceTickets, 
  housekeepingRequests, 
  addOnRequests, 
  contractExtensionRequests, 
  inspections,
  activityLogs
} from '../../../../server/schema';
import { and, eq, lte, or, sql } from 'drizzle-orm';
import { PII_WIPED_LABEL } from '../../../../lib/pii';
import { parseSessionCookie, SESSION_COOKIE_NAME } from '../../../../lib/auth';
import { cookies } from 'next/headers';

async function verifyStaffOrCron(req: Request) {
  // Check auth header if external cron secret is provided
  const authHeader = req.headers.get('authorization');
  if (process.env.CRON_SECRET && authHeader === `Bearer ${process.env.CRON_SECRET}`) {
    return true;
  }

  // Check admin session cookie for manual triggering
  const cookieStore = await cookies();
  const sessionVal = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await parseSessionCookie(sessionVal);
  if (session && (session.role === 'admin' || session.role === 'super_admin')) {
    return true;
  }

  // Allow localhost or manual operational triggers if no secret configured
  return !process.env.CRON_SECRET;
}

export async function POST(req: Request) {
  try {
    if (!(await verifyStaffOrCron(req))) {
      return NextResponse.json({ error: 'Unauthorized: Clearance required to trigger data purge' }, { status: 401 });
    }

    const now = new Date();
    // 90 days cutoff for absolute TTL
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

    // Find checked-out tenants due for scheduled deletion OR exceeding 90-day absolute TTL
    const expiredTenants = await db
      .select()
      .from(tenants)
      .where(
        and(
          eq(tenants.status, 'checked_out'),
          or(
            and(
              lte(tenants.scheduledDataPurgeDate, now),
              sql`${tenants.dataPurgedAt} IS NULL`
            ),
            and(
              lte(tenants.checkedOutAt, ninetyDaysAgo),
              sql`${tenants.dataPurgedAt} IS NULL`
            )
          )
        )
      );

    const purgedList: { id: string; name: string; email: string; reason: string }[] = [];

    for (const t of expiredTenants) {
      // 1. Purge financial invoices & child records
      await db.delete(invoices).where(eq(invoices.tenantId, t.id)).catch(() => {});
      await db.delete(maintenanceTickets).where(eq(maintenanceTickets.tenantId, t.id)).catch(() => {});
      await db.delete(housekeepingRequests).where(eq(housekeepingRequests.tenantId, t.id)).catch(() => {});
      await db.delete(addOnRequests).where(eq(addOnRequests.tenantId, t.id)).catch(() => {});
      await db.delete(contractExtensionRequests).where(eq(contractExtensionRequests.tenantId, t.id)).catch(() => {});
      await db.delete(inspections).where(eq(inspections.tenantId, t.id)).catch(() => {});

      // 2. Wipe ID and sensitive personal information
      await db
        .update(tenants)
        .set({
          idDocumentUrl: PII_WIPED_LABEL,
          contractUrl: null,
          additionalDocs: [],
          phone: '',
          dataPurgedAt: now,
          updatedAt: now,
        })
        .where(eq(tenants.id, t.id));

      const is90dTTL = t.checkedOutAt && new Date(t.checkedOutAt) <= ninetyDaysAgo;
      const reason = is90dTTL ? '90-Day Absolute TTL Expiration' : '30-Day Scheduled Data Purge';

      purgedList.push({
        id: t.id,
        name: t.fullName,
        email: t.email,
        reason,
      });

      // 3. Log audit activity
      await db.insert(activityLogs).values({
        type: 'tenant',
        user: 'System TTL Purge Engine',
        action: 'Automated Post-Checkout Data Purge',
        details: `Purged ID documents and financial ledger records for ${t.fullName} (${t.roomNumber}). Trigger: ${reason}.`,
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      message: `Data purge completed. Processed ${purgedList.length} expired resident(s).`,
      purgedCount: purgedList.length,
      purgedTenants: purgedList,
      timestamp: now.toISOString(),
    });
  } catch (error: any) {
    console.error('Data purge cron error:', error);
    return NextResponse.json({ error: error.message || 'Data purge process failed' }, { status: 500 });
  }
}

export async function GET(req: Request) {
  return POST(req);
}
