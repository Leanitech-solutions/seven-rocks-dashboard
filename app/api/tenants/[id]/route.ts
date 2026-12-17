import { NextResponse } from 'next/server';
import { db } from '../../../../server/db';
import { eq } from 'drizzle-orm';
import { normalizeTenantDatePayload } from '../../../../lib/dates';
import { tenants } from '../../../../server/schema';
import { ADMIN_ROLES, requireRoles } from '../../../../lib/apiAuth';
import {
  PII_WIPED_LABEL,
  hasRealIdentityDocument,
  isIdentityDocName,
  sanitizeTenantPii,
  stripDisallowedTenantWriteFields,
} from '../../../../lib/pii';
import { deleteTenantForStaff, destroyCloudinaryAssets, wipeIdentityAssetsOnly } from '../../../../lib/erasure';

const isUUID = (str: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);

async function findExistingTenant(id: string, email?: string | null) {
  if (isUUID(id)) {
    const rows = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);
    if (rows.length > 0) return rows[0];
  }
  const emailCandidate = email?.trim().toLowerCase() || (!isUUID(id) && id.includes('@') ? id.trim().toLowerCase() : '');
  if (emailCandidate) {
    const rows = await db.select().from(tenants).where(eq(tenants.email, emailCandidate)).limit(1);
    if (rows.length > 0) return rows[0];
  }
  return null;
}

async function handleSaveTenant(id: string, rawData: any) {
  const data: Record<string, any> = stripDisallowedTenantWriteFields(rawData);
  data.propertyLocation = 'Seven Rocks';

  const existingTenant = await findExistingTenant(id, data.email);

  if (typeof data.idUploadedAt === 'string') {
    const parsedUpload = new Date(data.idUploadedAt);
    if (!isNaN(parsedUpload.getTime())) {
      data.idUploadedAt = parsedUpload;
    } else {
      delete data.idUploadedAt;
    }
  } else if (data.idUploadedAt === undefined) {
    delete data.idUploadedAt;
  }

  // Enforce PII Reviewed & Wiped logic (including Cloudinary blob destruction)
  const shouldWipeIdentity =
    data.idDocumentVerified === true ||
    data.idVerificationStatus === 'reviewed' ||
    data.idVerificationStatus === 'verified' ||
    data.piiReviewed === true;

  const incomingIdUrl = typeof data.idDocumentUrl === 'string' ? data.idDocumentUrl.trim() : '';
  const prevIdUrl = existingTenant?.idDocumentUrl || '';
  const hasRealPrevId = hasRealIdentityDocument(prevIdUrl);
  const hasRealIncomingId = hasRealIdentityDocument(incomingIdUrl);
  const idUrlChangedToNewFile = hasRealIncomingId && incomingIdUrl !== prevIdUrl;

  const prevIdentityDocUrls = new Set(
    (Array.isArray(existingTenant?.additionalDocs) ? existingTenant.additionalDocs : [])
      .filter((d: any) => d && typeof d === 'object' && !d.wiped && d.url && isIdentityDocName(d.name || ''))
      .map((d: any) => String(d.url))
  );
  const incomingIdentityDocAdded = Array.isArray(data.additionalDocs)
    ? data.additionalDocs.some(
        (d: any) =>
          d &&
          typeof d === 'object' &&
          !d.wiped &&
          Boolean(d.url) &&
          isIdentityDocName(d.name || '') &&
          !prevIdentityDocUrls.has(String(d.url))
      )
    : false;

  if (shouldWipeIdentity) {
    data.idVerificationStatus = 'reviewed';
    data.piiReviewedAt = existingTenant?.piiReviewedAt || data.piiReviewedAt || new Date();
    data.piiWipedAt = existingTenant?.piiWipedAt || data.piiWipedAt || new Date();
    if (!existingTenant?.idUploadedAt && !data.idUploadedAt && (hasRealPrevId || hasRealIncomingId)) {
      data.idUploadedAt = new Date();
    }

    if (existingTenant) {
      const { sanitizedAdditionalDocs } = await wipeIdentityAssetsOnly({
        ...existingTenant,
        additionalDocs: data.additionalDocs ?? existingTenant.additionalDocs,
      });
      data.additionalDocs = sanitizedAdditionalDocs;
    } else if (data.idDocumentUrl) {
      await wipeIdentityAssetsOnly(data);
    }

    data.idDocumentUrl = PII_WIPED_LABEL;
    data.idRejectionReason = null;
  } else if (data.idVerificationStatus === 'rejected') {
    data.piiReviewedAt = null;
    data.piiWipedAt = null;
  } else if (idUrlChangedToNewFile || incomingIdentityDocAdded) {
    // New identity document uploaded: start a fresh 48-hour upload window and clear old wipe/rejection markers.
    data.idUploadedAt = new Date();
    data.piiReviewedAt = null;
    data.piiWipedAt = null;
    data.idRejectionReason = null;

    if (idUrlChangedToNewFile && hasRealPrevId) {
      await destroyCloudinaryAssets([prevIdUrl]);
    }
  } else if (!existingTenant && hasRealIncomingId && !data.idUploadedAt) {
    data.idUploadedAt = new Date();
  }

  if (data.contractVerified === true) {
    data.contractRejectionReason = null;
  } else if (
    data.contractUrl &&
    existingTenant?.contractUrl &&
    data.contractUrl !== existingTenant.contractUrl
  ) {
    data.contractRejectionReason = null;
  }

  // Normalize nullable PG date strings and convert timestamp strings cleanly
  const dateNormalization = normalizeTenantDatePayload(data);
  if (!dateNormalization.ok) {
    return NextResponse.json({ error: dateNormalization.error }, { status: 400 });
  }

  let updated: any[] = [];

  if (isUUID(id)) {
    updated = await db
      .update(tenants)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(tenants.id, id))
      .returning();
  }

  if (updated.length === 0 && data.email) {
    const cleanEmail = data.email.trim().toLowerCase();
    updated = await db
      .update(tenants)
      .set({ ...data, email: cleanEmail, updatedAt: new Date() })
      .where(eq(tenants.email, cleanEmail))
      .returning();
  }

  if (updated.length === 0) {
    if (!data.fullName && data.name) {
      data.fullName = data.name;
    }
    if (!data.fullName) {
      data.fullName = 'Resident';
    }
    if (!data.email) {
      throw new Error('Email is required to save tenant record');
    }
    data.email = data.email.trim().toLowerCase();
    data.userId = data.userId || `user-${Date.now()}`;

    updated = await db.insert(tenants).values(data as typeof tenants.$inferInsert).returning();
  }

  return sanitizeTenantPii(updated[0]);
}

async function handleUpsertRequest(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(ADMIN_ROLES);
    if (auth.error) return auth.error;
    const { id } = await params;
    const data = await req.json();
    const result = await handleSaveTenant(id, data);
    if (result instanceof NextResponse) return result;
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Failed to update tenant:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  return handleUpsertRequest(req, context);
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  return handleUpsertRequest(req, context);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(['super_admin', 'admin', 'operations']);
    if (auth.error) return auth.error;
    const { id } = await params;

    const existing = await findExistingTenant(id);
    if (!existing) {
      return NextResponse.json({ error: 'Tenant record not found' }, { status: 404 });
    }

    const { assetsDestroyed } = await deleteTenantForStaff(existing, auth.session.email || 'Staff');
    return NextResponse.json({ success: true, assetsDestroyed });
  } catch (error: any) {
    console.error('Delete tenant error:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
