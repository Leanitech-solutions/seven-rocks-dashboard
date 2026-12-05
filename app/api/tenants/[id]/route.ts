import { NextResponse } from 'next/server';
import { db } from '../../../../server/db';
import { eq } from 'drizzle-orm';
import { tenants } from '../../../../server/schema';
import { STAFF_ROLES, requireRoles } from '../../../../lib/apiAuth';
import { PII_WIPED_LABEL } from '../../../../lib/pii';
import { deleteTenantForStaff, wipeIdentityAssetsOnly } from '../../../../lib/erasure';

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

async function handleSaveTenant(id: string, data: any) {
  delete data.id;
  data.propertyLocation = 'Seven Rocks';

  const existingTenant = await findExistingTenant(id, data.email);

  // Enforce PII Reviewed & Wiped logic (including Cloudinary blob destruction)
  const shouldWipeIdentity =
    data.idDocumentVerified === true ||
    data.idVerificationStatus === 'reviewed' ||
    data.idVerificationStatus === 'verified' ||
    data.piiReviewed === true;

  if (shouldWipeIdentity) {
    data.idVerificationStatus = 'reviewed';
    if (!data.piiReviewedAt) data.piiReviewedAt = new Date();
    if (!data.piiWipedAt) data.piiWipedAt = new Date();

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
  }

  // Convert date strings to Date objects for Drizzle timestamp columns
  if (data.checkedOutAt && typeof data.checkedOutAt === 'string') {
    data.checkedOutAt = new Date(data.checkedOutAt);
  }
  if (data.scheduledDataPurgeDate && typeof data.scheduledDataPurgeDate === 'string') {
    data.scheduledDataPurgeDate = new Date(data.scheduledDataPurgeDate);
  }
  if (data.dataPurgedAt && typeof data.dataPurgedAt === 'string') {
    data.dataPurgedAt = new Date(data.dataPurgedAt);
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

    updated = await db.insert(tenants).values(data).returning();
  }

  return updated[0];
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;
    const { id } = await params;
    const data = await req.json();
    const result = await handleSaveTenant(id, data);
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Failed to update tenant:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;
    const { id } = await params;
    const data = await req.json();
    const result = await handleSaveTenant(id, data);
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Failed to update tenant:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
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
