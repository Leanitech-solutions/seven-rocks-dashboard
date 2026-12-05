import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../server/db';
import { tenants } from '../../../server/schema';
import { eraseTenantOperationalPiiAndAssets } from '../../../lib/erasure';
import { checkRateLimit, getClientIp, rateLimitResponse } from '../../../lib/rateLimit';

const isUUID = (str: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);

const MAX_RETENTION_TOKEN_AGE_MS = 100 * 24 * 60 * 60 * 1000;

/**
 * Validates checked-out tenant by id/email and retention preference token using
 * strict non-null verification, constant-time comparison, and expiry checks.
 */
async function getTenantByToken(id: string, token: string) {
  if (!id || !token || token.trim().length < 16) return null;

  let tenantRows: any[] = [];
  if (isUUID(id)) {
    tenantRows = await db.select().from(tenants).where(eq(tenants.id, id));
  } else {
    tenantRows = await db.select().from(tenants).where(eq(tenants.email, id.trim().toLowerCase()));
  }

  if (tenantRows.length === 0) return null;
  const t = tenantRows[0];

  if (t.status !== 'checked_out') {
    return null;
  }

  if (!t.retentionPreferenceToken || typeof t.retentionPreferenceToken !== 'string' || t.retentionPreferenceToken.length < 16) {
    return null;
  }

  const expectedBuf = Buffer.from(t.retentionPreferenceToken, 'utf8');
  const providedBuf = Buffer.from(token.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return null;
  }

  if (t.checkedOutAt) {
    const elapsed = Date.now() - new Date(t.checkedOutAt).getTime();
    if (!Number.isNaN(elapsed) && elapsed > MAX_RETENTION_TOKEN_AGE_MS) {
      return null;
    }
  }

  return t;
}

function buildRetentionPayload(tenant: any) {
  const checkoutDate = tenant.checkedOutAt
    ? new Date(tenant.checkedOutAt).toISOString().split('T')[0]
    : tenant.leaseEnd || new Date().toISOString().split('T')[0];

  const checkoutObj = new Date(checkoutDate);
  const purgeDate30Obj = new Date(checkoutObj);
  purgeDate30Obj.setDate(purgeDate30Obj.getDate() + 30);

  const purgeDate90Obj = new Date(checkoutObj);
  purgeDate90Obj.setDate(purgeDate90Obj.getDate() + 90);

  const currentPurgeDate = tenant.scheduledDataPurgeDate
    ? new Date(tenant.scheduledDataPurgeDate).toISOString().split('T')[0]
    : purgeDate30Obj.toISOString().split('T')[0];

  return {
    id: tenant.id,
    name: tenant.fullName,
    email: tenant.email,
    roomNumber: tenant.roomNumber,
    propertyLocation: tenant.propertyLocation || 'Seven Rocks',
    status: tenant.status,
    checkedOutAt: checkoutDate,
    dataRetentionDays: tenant.dataRetentionDays || 30,
    scheduledDataPurgeDate: currentPurgeDate,
    purgeDate30: purgeDate30Obj.toISOString().split('T')[0],
    purgeDate90: purgeDate90Obj.toISOString().split('T')[0],
    isPurged: Boolean(tenant.dataPurgedAt),
    dataPurgedAt: tenant.dataPurgedAt ? new Date(tenant.dataPurgedAt).toISOString() : null,
  };
}

export async function GET(req: Request) {
  try {
    const clientIp = getClientIp(req);
    const limit = checkRateLimit(`retention-get:${clientIp}`, 30, 60 * 1000);
    if (!limit.allowed) {
      return rateLimitResponse('Too many retention lookup requests. Please wait shortly.', limit.retryAfterSeconds);
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const token = searchParams.get('token');

    if (!id || !token) {
      return NextResponse.json({ error: 'Missing retention token or resident identifier' }, { status: 400 });
    }

    const tenant = await getTenantByToken(id, token);
    if (!tenant) {
      return NextResponse.json({ error: 'Invalid or expired retention link' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      tenant: buildRetentionPayload(tenant),
    });
  } catch (error: any) {
    console.error('Error fetching retention status:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const clientIp = getClientIp(req);
    const limit = checkRateLimit(`retention-post:${clientIp}`, 20, 60 * 1000);
    if (!limit.allowed) {
      return rateLimitResponse('Too many retention update attempts. Please try again later.', limit.retryAfterSeconds);
    }

    const body = await req.json();
    const { id, token, action } = body;

    if (!id || !token || !action) {
      return NextResponse.json({ error: 'Missing required parameters (id, token, action)' }, { status: 400 });
    }

    const tenant = await getTenantByToken(id, token);
    if (!tenant) {
      return NextResponse.json({ error: 'Invalid or expired retention link' }, { status: 404 });
    }

    if (tenant.dataPurgedAt) {
      return NextResponse.json({ error: 'Operational personal data for this stay has already been erased.' }, { status: 410 });
    }

    const checkoutDate = tenant.checkedOutAt
      ? new Date(tenant.checkedOutAt)
      : new Date(tenant.leaseEnd || new Date());

    if (action === 'extend_90') {
      const purgeDate90Obj = new Date(checkoutDate);
      purgeDate90Obj.setDate(purgeDate90Obj.getDate() + 90);

      const updated = await db
        .update(tenants)
        .set({
          dataRetentionDays: 90,
          scheduledDataPurgeDate: purgeDate90Obj,
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, tenant.id))
        .returning();

      return NextResponse.json({
        success: true,
        message: `Your operational PII retention has been extended to 90 days. Deletion scheduled for ${purgeDate90Obj.toISOString().split('T')[0]}.`,
        dataRetentionDays: 90,
        scheduledDataPurgeDate: purgeDate90Obj.toISOString().split('T')[0],
        tenant: buildRetentionPayload(updated[0]),
      });
    }

    if (action === 'keep_30') {
      const purgeDate30Obj = new Date(checkoutDate);
      purgeDate30Obj.setDate(purgeDate30Obj.getDate() + 30);

      const updated = await db
        .update(tenants)
        .set({
          dataRetentionDays: 30,
          scheduledDataPurgeDate: purgeDate30Obj,
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, tenant.id))
        .returning();

      return NextResponse.json({
        success: true,
        message: `Data retention scheduled for standard 30 days. Deletion scheduled for ${purgeDate30Obj.toISOString().split('T')[0]}.`,
        dataRetentionDays: 30,
        scheduledDataPurgeDate: purgeDate30Obj.toISOString().split('T')[0],
        tenant: buildRetentionPayload(updated[0]),
      });
    }

    if (action === 'delete_now') {
      const { assetsDestroyed, updatedTenant } = await eraseTenantOperationalPiiAndAssets(tenant);

      return NextResponse.json({
        success: true,
        message:
          'All personal identification documents, uploaded files, handover photos, credentials, and operational records have been permanently erased. Statutory accounting invoices remain preserved for 7 years under Austrian tax law (BAO § 132).',
        isPurged: true,
        assetsDestroyed,
        dataPurgedAt: updatedTenant?.dataPurgedAt ? new Date(updatedTenant.dataPurgedAt).toISOString() : new Date().toISOString(),
        tenant: buildRetentionPayload(updatedTenant || tenant),
      });
    }

    return NextResponse.json({ error: `Unrecognized action: ${action}` }, { status: 400 });
  } catch (error: any) {
    console.error('Error processing retention action:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
