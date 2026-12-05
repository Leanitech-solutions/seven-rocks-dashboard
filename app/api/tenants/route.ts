import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { tenants } from '../../../server/schema';
import bcrypt from 'bcryptjs';
import { eq, and, sql } from 'drizzle-orm';
import { sendTenantOnboardingEmail } from '../../../lib/email';
import crypto from 'crypto';
import { sanitizeTenantPii, PII_WIPED_LABEL, isPiiOlderThan48Hours } from '../../../lib/pii';

import { STAFF_ROLES, requireRoles } from '../../../lib/apiAuth';
import { validatePasswordStrength } from '../../../lib/passwordPolicy';
import { wipeIdentityAssetsOnly } from '../../../lib/erasure';
import { getAppBaseUrl } from '../../../lib/appUrl';

export async function GET() {
  const auth = await requireRoles(STAFF_ROLES);
  if (auth.error) return auth.error;

  // Auto-enforce 48h PII wipe in DB and Cloudinary for any records older than 48h not wiped yet
  try {
    const expiredCutoff = new Date(Date.now() - 48 * 60 * 60 * 1000);
    const expiredRows = await db
      .select()
      .from(tenants)
      .where(
        and(
          sql`${tenants.createdAt} <= ${expiredCutoff}`,
          sql`${tenants.idDocumentUrl} IS NOT NULL`,
          sql`${tenants.idDocumentUrl} != ${PII_WIPED_LABEL}`,
          sql`${tenants.idDocumentUrl} != ''`
        )
      );

    for (const row of expiredRows) {
      const { sanitizedAdditionalDocs } = await wipeIdentityAssetsOnly(row);
      await db
        .update(tenants)
        .set({
          idDocumentUrl: PII_WIPED_LABEL,
          idVerificationStatus: 'reviewed',
          additionalDocs: sanitizedAdditionalDocs,
          piiWipedAt: row.piiWipedAt || new Date(),
        })
        .where(eq(tenants.id, row.id));
    }
  } catch (err) {
    console.error('Error auto-wiping expired tenant PII:', err);
  }

  const allTenants = await db.select().from(tenants);
  const sanitizedTenants = allTenants.map(t => sanitizeTenantPii(t));
  return NextResponse.json(sanitizedTenants);
}

export async function POST(req: Request) {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;

    const data = await req.json();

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

    const res = await db.insert(tenants).values(data).returning();
    const createdTenant = res[0];

    const onboardingUrl = `${getAppBaseUrl(req)}/onboard?token=${token}`;

    // Send onboarding email — fail loudly if delivery fails
    const emailResult = await sendTenantOnboardingEmail({
      toEmail: createdTenant.email,
      tenantName: createdTenant.fullName,
      onboardingUrl,
      token,
    });

    if (!emailResult.success) {
      console.error(`Email delivery failed for ${createdTenant.email}:`, emailResult.error);
      return NextResponse.json(
        { error: `Tenant created but onboarding email failed to deliver: ${emailResult.error}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ...createdTenant,
      emailSent: true,
    });
  } catch (error: any) {
    console.error('Tenant creation error:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

