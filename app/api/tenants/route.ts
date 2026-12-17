import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { tenants } from '../../../server/schema';
import bcrypt from 'bcryptjs';
import { eq, and, or, desc, sql } from 'drizzle-orm';
import { sendTenantOnboardingEmail } from '../../../lib/email';
import crypto from 'crypto';
import {
  sanitizeTenantPii,
  stripDisallowedTenantWriteFields,
  PII_WIPED_LABEL,
  isIdentityDocName,
} from '../../../lib/pii';

import { ADMIN_ROLES, requireRoles } from '../../../lib/apiAuth';
import { validatePasswordStrength } from '../../../lib/passwordPolicy';
import { wipeIdentityAssetsOnly } from '../../../lib/erasure';
import { getAppBaseUrl } from '../../../lib/appUrl';

export async function GET() {
  const auth = await requireRoles(ADMIN_ROLES);
  if (auth.error) return auth.error;

  // Auto-enforce 48h PII wipe in DB and Cloudinary for records >= 48h after ID upload
  // (falling back to createdAt only for legacy records without id_uploaded_at).
  try {
    const expiredCutoff = new Date(Date.now() - 48 * 60 * 60 * 1000);
    const expiredRows = await db
      .select()
      .from(tenants)
      .where(
        and(
          sql`COALESCE(${tenants.idUploadedAt}, ${tenants.createdAt}) <= ${expiredCutoff}`,
          or(
            and(
              sql`${tenants.idDocumentUrl} IS NOT NULL`,
              sql`${tenants.idDocumentUrl} != ${PII_WIPED_LABEL}`,
              sql`${tenants.idDocumentUrl} != ''`
            ),
            sql`${tenants.idUploadedAt} IS NOT NULL`
          )
        )
      );

    for (const row of expiredRows) {
      const hasUnwipedIdDoc = Boolean(row.idDocumentUrl && row.idDocumentUrl !== PII_WIPED_LABEL);
      const rawDocs = Array.isArray(row.additionalDocs) ? row.additionalDocs : [];
      const hasUnwipedIdentityAdditionalDoc = rawDocs.some(
        (d: any) => d && typeof d === 'object' && !d.wiped && Boolean(d.url) && isIdentityDocName(d.name || '')
      );
      if (!hasUnwipedIdDoc && !hasUnwipedIdentityAdditionalDoc) {
        continue;
      }

      const { sanitizedAdditionalDocs } = await wipeIdentityAssetsOnly(row);
      await db
        .update(tenants)
        .set({
          ...(hasUnwipedIdDoc ? { idDocumentUrl: PII_WIPED_LABEL } : {}),
          idVerificationStatus: 'reviewed',
          additionalDocs: sanitizedAdditionalDocs,
          piiWipedAt: row.piiWipedAt || new Date(),
        })
        .where(eq(tenants.id, row.id));
    }
  } catch (err) {
    console.error('Error auto-wiping expired tenant PII:', err);
  }

  const allTenants = await db.select().from(tenants).orderBy(desc(tenants.createdAt));
  const sanitizedTenants = allTenants.map(t => sanitizeTenantPii(t));
  return NextResponse.json(sanitizedTenants);
}

export async function POST(req: Request) {
  try {
    const auth = await requireRoles(ADMIN_ROLES);
    if (auth.error) return auth.error;

    const rawData = await req.json();
    const data: Record<string, any> = stripDisallowedTenantWriteFields(rawData);

    if (!data.email) {
      return NextResponse.json({ error: 'Email address is required' }, { status: 400 });
    }

    const cleanEmail = data.email.trim().toLowerCase();

    // Check for existing tenant with same email
    const existing = await db.select().from(tenants).where(eq(tenants.email, cleanEmail));
    if (existing.length > 0) {
      return NextResponse.json({ error: 'A resident account with this email address already exists.' }, { status: 400 });
    }

    data.email = cleanEmail;

    // Hash password if provided manually (enforce password policy for tenants)
    if (data.password) {
      const passwordError = validatePasswordStrength(data.password);
      if (passwordError) {
        return NextResponse.json({ error: passwordError }, { status: 400 });
      }
      data.passwordHash = await bcrypt.hash(data.password, 10);
      delete data.password;
    }

    // Generate Onboarding Token & Expiration (7 days validity)
    const token = crypto.randomUUID();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    data.onboardingToken = token;
    data.onboardingTokenExpiresAt = expiresAt;
    data.onboardingCompleted = false;
    data.propertyLocation = 'Seven Rocks';

    if (data.idUploadedAt && typeof data.idUploadedAt === 'string') {
      const parsed = new Date(data.idUploadedAt);
      data.idUploadedAt = isNaN(parsed.getTime()) ? undefined : parsed;
    }
    if (data.idDocumentUrl && data.idDocumentUrl !== PII_WIPED_LABEL && !data.idUploadedAt) {
      data.idUploadedAt = new Date();
    }

    const res = await db.insert(tenants).values(data as typeof tenants.$inferInsert).returning();
    const createdTenant = res[0];

    const onboardingUrl = `${getAppBaseUrl(req)}/onboard?token=${token}`;

    const emailResult = await sendTenantOnboardingEmail({
      toEmail: createdTenant.email,
      tenantName: createdTenant.fullName,
      onboardingUrl,
      token,
    });

    if (!emailResult.success) {
      console.error(`Onboarding email delivery failed for ${createdTenant.email}:`, emailResult.error);
      return NextResponse.json({
        ...sanitizeTenantPii(createdTenant),
        emailSent: false,
        emailWarning: 'Tenant created, but onboarding email could not be delivered. Verify SMTP settings or resend later.',
      });
    }

    return NextResponse.json({
      ...sanitizeTenantPii(createdTenant),
      emailSent: true,
    });
  } catch (error: any) {
    console.error('Tenant creation error:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

