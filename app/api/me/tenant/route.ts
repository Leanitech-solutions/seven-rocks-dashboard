import { NextResponse } from 'next/server';
import { db } from '../../../../server/db';
import { tenants } from '../../../../server/schema';
import { eq } from 'drizzle-orm';
import { getSession, getTenantForSession } from '../../../../lib/apiAuth';
import { logDsgAccess } from '../../../../lib/dsgAudit';
import {
  sanitizeTenantPii,
  getTenantPiiInfo,
  isOwnedResidentIdentityUrl,
  PII_WIPED_LABEL,
  isIdentityDocName,
} from '../../../../lib/pii';
import { destroyCloudinaryAssets, wipeIdentityAssetsOnly } from '../../../../lib/erasure';

function formatResidentTenant(t: any) {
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

  const additionalDocs = Array.isArray(t.additionalDocs)
    ? t.additionalDocs
    : Array.isArray(t.additional_docs)
    ? t.additional_docs
    : [];
  const checkInImages = Array.isArray(t.checkInImages)
    ? t.checkInImages
    : Array.isArray(t.check_in_images)
    ? t.check_in_images
    : [];
  const checkOutImages = Array.isArray(t.checkOutImages)
    ? t.checkOutImages
    : Array.isArray(t.check_out_images)
    ? t.check_out_images
    : [];
  const inventoryItems = Array.isArray(t.inventoryItems)
    ? t.inventoryItems
    : Array.isArray(t.inventory_items)
    ? t.inventory_items
    : [];

  return {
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
    idDocumentDownloadUrl:
      t.idDocumentUrl && t.idDocumentUrl !== PII_WIPED_LABEL && t.idDocumentUrl.includes('/api/docs/file')
        ? t.idDocumentUrl.replace('mode=inline', 'mode=attachment')
        : undefined,
    idUploadedAt: t.idUploadedAt ? new Date(t.idUploadedAt).toISOString() : undefined,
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
    stayHistory: Array.isArray(t.stayHistory)
      ? t.stayHistory
      : Array.isArray((t as any).stay_history)
      ? (t as any).stay_history
      : [],
  };
}

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const t = await getTenantForSession(session);
    if (!t) {
      return NextResponse.json({ tenant: null });
    }

    const rawTenantObj = formatResidentTenant(t);
    const sanitizedTenant = sanitizeTenantPii(rawTenantObj);
    const additionalDocs = rawTenantObj.additionalDocs;

    // If PII is wiped (48h passed since upload or reviewed) and DB still has raw ID/passport media, destroy Cloudinary asset & update DB
    const hasUnwipedIdDoc = Boolean(t.idDocumentUrl && t.idDocumentUrl !== PII_WIPED_LABEL);
    const hasUnwipedIdentityAdditionalDoc = additionalDocs.some(
      (d: any) => d && typeof d === 'object' && !d.wiped && Boolean(d.url) && isIdentityDocName(d.name || '')
    );
    if (sanitizedTenant.isPiiWiped && (hasUnwipedIdDoc || hasUnwipedIdentityAdditionalDoc)) {
      try {
        const { sanitizedAdditionalDocs } = await wipeIdentityAssetsOnly(t);
        await db.update(tenants).set({
          ...(hasUnwipedIdDoc ? { idDocumentUrl: PII_WIPED_LABEL } : {}),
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

export async function PATCH(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.role !== 'tenant') {
      return NextResponse.json({ error: 'Forbidden: Resident session required' }, { status: 403 });
    }

    const body = await req.json().catch(() => null);
    const incomingUrl = typeof body?.idDocumentUrl === 'string' ? body.idDocumentUrl.trim() : '';

    if (!incomingUrl || !isOwnedResidentIdentityUrl(incomingUrl, session.id)) {
      return NextResponse.json(
        { error: 'Invalid identity document reference. Please upload your document again.' },
        { status: 400 }
      );
    }

    const existing = await getTenantForSession(session);
    if (!existing) {
      return NextResponse.json({ error: 'Resident profile not found' }, { status: 404 });
    }

    const existingPii = getTenantPiiInfo(existing);
    if (existingPii.isReviewed) {
      return NextResponse.json(
        { error: 'Identity verification has already been reviewed and completed.' },
        { status: 409 }
      );
    }

    if (
      existing.idDocumentUrl &&
      existing.idDocumentUrl !== PII_WIPED_LABEL &&
      existing.idDocumentUrl !== incomingUrl
    ) {
      await destroyCloudinaryAssets([existing.idDocumentUrl]);
    }

    const now = new Date();
    const updatedRows = await db
      .update(tenants)
      .set({
        idDocumentUrl: incomingUrl,
        idUploadedAt: now,
        idVerificationStatus: 'pending',
        piiReviewedAt: null,
        piiWipedAt: null,
        updatedAt: now,
      })
      .where(eq(tenants.id, existing.id))
      .returning();

    const updatedTenant = updatedRows[0];

    await logDsgAccess({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'Resident Identity Document Upload',
      resource: 'PATCH /api/me/tenant',
      subjectId: existing.id,
    });

    const formatted = formatResidentTenant(updatedTenant);
    return NextResponse.json({
      tenant: sanitizeTenantPii(formatted),
    });
  } catch (error: any) {
    console.error('Error saving resident identity document:', error);
    return NextResponse.json({ error: 'Failed to save identity document. Please try again.' }, { status: 500 });
  }
}
