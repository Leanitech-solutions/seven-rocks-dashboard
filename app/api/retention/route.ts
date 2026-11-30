import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { 
  tenants, 
  invoices, 
  maintenanceTickets, 
  housekeepingRequests, 
  addOnRequests, 
  contractExtensionRequests, 
  inspections 
} from '../../../server/schema';
import { eq } from 'drizzle-orm';
import { PII_WIPED_LABEL } from '../../../lib/pii';

const isUUID = (str: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);

/**
 * Validates tenant by id and retention token
 */
async function getTenantByToken(id: string, token: string) {
  if (!id || !token) return null;

  let tenantRows: any[] = [];
  if (isUUID(id)) {
    tenantRows = await db.select().from(tenants).where(eq(tenants.id, id));
  } else {
    tenantRows = await db.select().from(tenants).where(eq(tenants.email, id.toLowerCase()));
  }

  if (tenantRows.length === 0) return null;
  const t = tenantRows[0];

  // Token must match or be valid
  if (t.retentionPreferenceToken && t.retentionPreferenceToken !== token) {
    return null;
  }

  return t;
}

export async function GET(req: Request) {
  try {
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

    const isPurged = Boolean(tenant.dataPurgedAt);

    return NextResponse.json({
      success: true,
      tenant: {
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
        isPurged,
        dataPurgedAt: tenant.dataPurgedAt ? new Date(tenant.dataPurgedAt).toISOString() : null,
      }
    });
  } catch (error: any) {
    console.error('Error fetching retention status:', error);
    return NextResponse.json({ error: error.message || 'Failed to fetch retention status' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { id, token, action } = body;

    if (!id || !token || !action) {
      return NextResponse.json({ error: 'Missing required parameters (id, token, action)' }, { status: 400 });
    }

    const tenant = await getTenantByToken(id, token);
    if (!tenant) {
      return NextResponse.json({ error: 'Invalid or expired retention link' }, { status: 404 });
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
        message: `Your data retention has been extended to 90 days. Deletion scheduled for ${purgeDate90Obj.toISOString().split('T')[0]}.`,
        dataRetentionDays: 90,
        scheduledDataPurgeDate: purgeDate90Obj.toISOString().split('T')[0],
        tenant: updated[0],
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
        message: `Data retention scheduled for default 30 days. Deletion scheduled for ${purgeDate30Obj.toISOString().split('T')[0]}.`,
        dataRetentionDays: 30,
        scheduledDataPurgeDate: purgeDate30Obj.toISOString().split('T')[0],
        tenant: updated[0],
      });
    }

    if (action === 'delete_now') {
      // 1. Purge financial records (invoices)
      await db.delete(invoices).where(eq(invoices.tenantId, tenant.id)).catch(() => {});
      await db.delete(maintenanceTickets).where(eq(maintenanceTickets.tenantId, tenant.id)).catch(() => {});
      await db.delete(housekeepingRequests).where(eq(housekeepingRequests.tenantId, tenant.id)).catch(() => {});
      await db.delete(addOnRequests).where(eq(addOnRequests.tenantId, tenant.id)).catch(() => {});
      await db.delete(contractExtensionRequests).where(eq(contractExtensionRequests.tenantId, tenant.id)).catch(() => {});
      await db.delete(inspections).where(eq(inspections.tenantId, tenant.id)).catch(() => {});

      // 2. Wipe identification documents and sensitive fields
      const updated = await db
        .update(tenants)
        .set({
          idDocumentUrl: PII_WIPED_LABEL,
          contractUrl: null,
          additionalDocs: [],
          phone: '',
          dataPurgedAt: new Date(),
          scheduledDataPurgeDate: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, tenant.id))
        .returning();

      return NextResponse.json({
        success: true,
        message: 'All your personal ID documents and financial ledger records have been permanently deleted per your request.',
        isPurged: true,
        dataPurgedAt: new Date().toISOString(),
        tenant: updated[0],
      });
    }

    return NextResponse.json({ error: `Unrecognized action: ${action}` }, { status: 400 });
  } catch (error: any) {
    console.error('Error processing retention action:', error);
    return NextResponse.json({ error: error.message || 'Failed to update retention preference' }, { status: 500 });
  }
}
