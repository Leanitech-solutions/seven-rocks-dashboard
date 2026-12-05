import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { SESSION_COOKIE_NAME, parseSessionCookie } from '../../../../lib/auth';
import { db } from '../../../../server/db';
import { tenants } from '../../../../server/schema';
import { eq, or } from 'drizzle-orm';
import { sanitizeTenantPii, PII_WIPED_LABEL } from '../../../../lib/pii';
import { wipeIdentityAssetsOnly } from '../../../../lib/erasure';

export async function GET() {
  try {
    const cookieStore = await cookies();
    const sessionVal = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const session = await parseSessionCookie(sessionVal);

    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Look up the tenant by either userId (Better Auth) or email
    const rows = await db.select().from(tenants).where(
      or(
        eq(tenants.userId, session.id),
        eq(tenants.email, session.email)
      )
    ).limit(1);

    if (rows.length === 0) {
      return NextResponse.json({ tenant: null });
    }

    const t = rows[0];

    // Compute clean contract file name and download URL
    let contractFileName = '';
    let contractDownloadUrl = '';
    if (t.contractUrl) {
      if (t.contractUrl.includes('name=')) {
        try {
          const u = new URL(t.contractUrl, 'http://localhost');
          contractFileName = u.searchParams.get('name') || '';
        } catch {}
      }
      if (!contractFileName) {
        contractFileName = t.contractUrl.split('/').pop()?.replace(/^\d+-/, '') || 'lease_agreement.pdf';
      }
      contractDownloadUrl = t.contractUrl.includes('/api/docs/file')
        ? t.contractUrl.replace('mode=inline', 'mode=attachment')
        : t.contractUrl;
    }

    const additionalDocs = Array.isArray(t.additionalDocs) ? t.additionalDocs : Array.isArray((t as any).additional_docs) ? (t as any).additional_docs : [];
    const checkInImages = Array.isArray(t.checkInImages) ? t.checkInImages : Array.isArray((t as any).check_in_images) ? (t as any).check_in_images : [];
    const checkOutImages = Array.isArray(t.checkOutImages) ? t.checkOutImages : Array.isArray((t as any).check_out_images) ? (t as any).check_out_images : [];
    const inventoryItems = Array.isArray(t.inventoryItems) ? t.inventoryItems : Array.isArray((t as any).inventory_items) ? (t as any).inventory_items : [];

    const rawTenantObj = {
      id: t.id,
      name: t.fullName,
      email: t.email,
      phone: t.phone || '',
      roomNumber: t.roomNumber || 'Awaiting Assignment',
      building: 'Seven Rocks',
      status: (t.status === 'active' ? 'Checked-In' : t.status === 'checked_out' ? 'Checked-Out' : 'Pending') as any,
      contractStartDate: t.leaseStart || '',
      contractEndDate: t.leaseEnd || '',
      contractLengthMonths: t.contractLengthMonths || 6,
      monthlyRent: Number(t.rentAmount) || 0,
      depositAmount: Number(t.depositAmount) || 0,
      depositStatus: (t.depositStatus as any) || 'Pending',
      oneTimeAdminFee: Number(t.oneTimeAdminFee) || 90,
      hasExtraPerson: t.hasExtraPerson || false,
      idDocumentUrl: t.idDocumentUrl || '',
      idVerificationStatus: (t.idVerificationStatus || 'pending') as any,
      idDocumentVerified: t.idVerificationStatus === 'reviewed' || t.idVerificationStatus === 'verified',
      piiReviewedAt: t.piiReviewedAt ? new Date(t.piiReviewedAt).toISOString() : undefined,
      piiWipedAt: t.piiWipedAt ? new Date(t.piiWipedAt).toISOString() : undefined,
      createdAt: t.createdAt ? new Date(t.createdAt).toISOString() : undefined,
      contractUrl: t.contractUrl,
      contractFileName,
      contractDownloadUrl,
      contractVerified: t.contractVerified || false,
      activeAddOns: Array.isArray(t.activeAddOns) ? t.activeAddOns : [],
      propertyType: t.propertyType || '',
      propertyLocation: 'Seven Rocks',
      additionalDocs,
      checkInImages,
      checkOutImages,
      inventoryItems,
    };

    const sanitizedTenant = sanitizeTenantPii(rawTenantObj);

    // If PII is wiped (48h passed or reviewed) and DB still has raw idDocumentUrl, destroy Cloudinary asset & update DB
    if (sanitizedTenant.isPiiWiped && t.idDocumentUrl && t.idDocumentUrl !== PII_WIPED_LABEL) {
      try {
        const { sanitizedAdditionalDocs } = await wipeIdentityAssetsOnly(t);
        await db.update(tenants).set({
          idDocumentUrl: PII_WIPED_LABEL,
          idVerificationStatus: 'reviewed',
          additionalDocs: sanitizedAdditionalDocs,
          piiWipedAt: t.piiWipedAt || new Date(),
        }).where(eq(tenants.id, t.id));
      } catch (e) {
        console.error('Failed to update PII wipe in DB:', e);
      }
    }

    return NextResponse.json({
      tenant: sanitizedTenant
    });
  } catch (error: any) {
    console.error('Error fetching tenant profile:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
