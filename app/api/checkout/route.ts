import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { tenants } from '../../../server/schema';
import { eq } from 'drizzle-orm';
import crypto from 'crypto';
import { sendPostCheckoutRetentionEmail } from '../../../lib/email';
import { parseSessionCookie, SESSION_COOKIE_NAME } from '../../../lib/auth';
import { cookies } from 'next/headers';

const isUUID = (str: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);

async function checkAdmin() {
  const cookieStore = await cookies();
  const sessionVal = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await parseSessionCookie(sessionVal);
  if (!session || (session.role !== 'admin' && session.role !== 'super_admin')) {
    return null;
  }
  return session;
}

export async function POST(req: Request) {
  try {
    const adminSession = await checkAdmin();
    if (!adminSession) {
      return NextResponse.json({ error: 'Unauthorized: Admin clearance required' }, { status: 401 });
    }

    const body = await req.json();
    const { 
      tenantId, 
      checkoutDate, 
      notes, 
      keysReturned = true, 
      roomInspected = true, 
      markDepartureApproved = true 
    } = body;

    if (!tenantId) {
      return NextResponse.json({ error: 'tenantId is required' }, { status: 400 });
    }

    // 1. Locate existing tenant
    let existingTenant: any = null;
    if (isUUID(tenantId)) {
      const rows = await db.select().from(tenants).where(eq(tenants.id, tenantId));
      if (rows.length > 0) existingTenant = rows[0];
    }
    if (!existingTenant) {
      const rows = await db.select().from(tenants).where(eq(tenants.email, tenantId.toLowerCase()));
      if (rows.length > 0) existingTenant = rows[0];
    }

    if (!existingTenant) {
      return NextResponse.json({ error: 'Tenant record not found' }, { status: 404 });
    }

    // 2. Compute checkout dates & data retention schedule
    const actualCheckoutStr = checkoutDate || new Date().toISOString().split('T')[0];
    const checkoutDateObj = new Date(actualCheckoutStr);

    // 30 days default purge date
    const purgeDate30Obj = new Date(checkoutDateObj);
    purgeDate30Obj.setDate(purgeDate30Obj.getDate() + 30);
    const purgeDate30Str = purgeDate30Obj.toISOString().split('T')[0];

    // 90 days maximum TTL purge date
    const purgeDate90Obj = new Date(checkoutDateObj);
    purgeDate90Obj.setDate(purgeDate90Obj.getDate() + 90);
    const purgeDate90Str = purgeDate90Obj.toISOString().split('T')[0];

    // Generate secure random preference token
    const retentionToken = crypto.randomBytes(24).toString('hex');

    // Update verification checklist
    const nowAuditStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const currentChecklist = existingTenant.verificationChecklist || {
      rentReceived: { status: 'Pending' },
      securityDeposit: { status: 'Pending' },
      adminFee: { status: 'Pending' },
      finalDeparture: { status: 'Pending' },
    };

    const updatedChecklist = {
      ...currentChecklist,
      ...(markDepartureApproved ? {
        finalDeparture: {
          status: 'Approved',
          approvedBy: adminSession.name || 'Admin',
          approvedAt: nowAuditStr,
        }
      } : {}),
      checkoutDetails: {
        checkoutDate: actualCheckoutStr,
        keysReturned,
        roomInspected,
        staffNotes: notes || '',
        processedBy: adminSession.name || 'Admin',
        processedAt: nowAuditStr,
      }
    };

    // 3. Persist check-out and retention schedule in Postgres
    const updatedRows = await db
      .update(tenants)
      .set({
        status: 'checked_out',
        checkedOutAt: checkoutDateObj,
        dataRetentionDays: 30,
        scheduledDataPurgeDate: purgeDate30Obj,
        retentionPreferenceToken: retentionToken,
        verificationChecklist: updatedChecklist,
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, existingTenant.id))
      .returning();

    const updatedTenant = updatedRows[0];

    // 4. Send post-checkout retention notice email to resident
    const baseUrl = process.env.NEXTAUTH_URL || process.env.BASE_URL || 'http://localhost:3000';
    const retentionUrl = `${baseUrl}/retention?id=${existingTenant.id}&token=${retentionToken}`;

    let emailResult: { success: boolean; messageId?: string; error?: string } = { success: false, error: '' };
    try {
      emailResult = await sendPostCheckoutRetentionEmail({
        toEmail: existingTenant.email,
        tenantName: existingTenant.fullName || existingTenant.name || 'Resident',
        checkoutDate: actualCheckoutStr,
        roomNumber: existingTenant.roomNumber || undefined,
        purgeDate30: purgeDate30Str,
        purgeDate90: purgeDate90Str,
        retentionUrl,
      });
    } catch (err: any) {
      console.warn('Post-checkout email delivery issue (non-fatal):', err.message);
      emailResult = { success: false, error: err.message };
    }

    return NextResponse.json({
      success: true,
      message: `Tenant ${existingTenant.fullName} successfully checked out. Data retention scheduled for 30 days (${purgeDate30Str}) with up to 90-day TTL.`,
      tenant: updatedTenant,
      retention: {
        checkoutDate: actualCheckoutStr,
        dataRetentionDays: 30,
        purgeDate30: purgeDate30Str,
        purgeDate90: purgeDate90Str,
        retentionUrl,
      },
      emailSent: emailResult.success,
      emailError: emailResult.error || undefined,
    });
  } catch (error: any) {
    console.error('Checkout processing error:', error);
    return NextResponse.json({ error: error.message || 'Failed to process checkout' }, { status: 500 });
  }
}
