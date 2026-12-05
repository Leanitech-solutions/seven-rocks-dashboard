import { NextResponse } from 'next/server';
import { db } from '../../../../server/db';
import { tenants, activityLogs, invoices } from '../../../../server/schema';
import { and, eq, lte, or, sql } from 'drizzle-orm';
import { eraseTenantOperationalPiiAndAssets } from '../../../../lib/erasure';
import { getSession, isStaffRole } from '../../../../lib/apiAuth';
import { getBaoRetentionStatus } from '../../../../lib/baoRetention';

async function verifyStaffOrCron(req: Request): Promise<boolean> {
  const authHeader = req.headers.get('authorization');
  if (process.env.CRON_SECRET && authHeader === `Bearer ${process.env.CRON_SECRET}`) {
    return true;
  }

  const session = await getSession();
  if (session && isStaffRole(session.role)) {
    return true;
  }

  return false;
}

export async function POST(req: Request) {
  try {
    if (!(await verifyStaffOrCron(req))) {
      return NextResponse.json({ error: 'Unauthorized: Clearance required to trigger data purge' }, { status: 401 });
    }

    const now = new Date();
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

    // Mandatory GDPR/DSG check-out erasure: process checked-out tenants past their
    // scheduled deletion date or exceeding the 90-day absolute TTL (non-bypassable)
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

    const purgedList: { id: string; reason: string; assetsDestroyed: number }[] = [];

    for (const t of expiredTenants) {
      const { assetsDestroyed } = await eraseTenantOperationalPiiAndAssets(t);

      const is90dTTL = t.checkedOutAt && new Date(t.checkedOutAt) <= ninetyDaysAgo;
      const reason = is90dTTL ? '90-Day Absolute TTL Expiration' : '30-Day Scheduled Data Purge';

      purgedList.push({
        id: t.id,
        reason,
        assetsDestroyed,
      });

      await db.insert(activityLogs).values({
        type: 'tenant',
        user: 'System TTL Purge Engine',
        action: 'Automated Post-Checkout Data Purge',
        details: `Anonymized operational PII and destroyed ${assetsDestroyed} cloud file(s) for checked-out resident #${t.id.slice(0, 8)} (${reason}). Statutory BAO § 132 invoices retained.`,
      }).catch(() => {});
    }

    const allInvoices = await db
      .select({ id: invoices.id, createdAt: invoices.createdAt, status: invoices.status })
      .from(invoices);

    let preservedBaoInvoicesCount = 0;
    let baoExpiredInvoicesEligibleCount = 0;
    for (const inv of allInvoices) {
      const bao = getBaoRetentionStatus(inv.createdAt, now);
      if (bao.protected) {
        preservedBaoInvoicesCount += 1;
      } else {
        baoExpiredInvoicesEligibleCount += 1;
      }
    }

    return NextResponse.json({
      success: true,
      message: `Data purge completed. Processed ${purgedList.length} expired resident(s) while preserving ${preservedBaoInvoicesCount} invoice(s) within BAO § 132 retention.`,
      purgedCount: purgedList.length,
      purgedTenants: purgedList,
      baoRetentionSummary: {
        preservedWithin7Years: preservedBaoInvoicesCount,
        eligibleAfter7Years: baoExpiredInvoicesEligibleCount,
      },
      timestamp: now.toISOString(),
    });
  } catch (error: any) {
    console.error('Data purge cron error:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function GET(req: Request) {
  return POST(req);
}
