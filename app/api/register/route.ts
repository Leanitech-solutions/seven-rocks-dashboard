import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { eq } from 'drizzle-orm';
import { db } from '../../../server/db';
import { activityLogs, appSettings, tenants, users } from '../../../server/schema';
import { AuthSession, setAuthCookies } from '../../../lib/auth';
import {
  OAUTH_SIGNUP_COOKIE_NAME,
  clearGoogleSignupCookie,
  verifyGoogleSignupCookie,
} from '../../../lib/googleOAuth';
import { validatePasswordStrength } from '../../../lib/passwordPolicy';
import { checkRateLimit, getClientIp, rateLimitResponse } from '../../../lib/rateLimit';
import { calculateLeaseMonths } from '../../../lib/dates';
import { getDefaultMonthlyRentForPropertyType } from '../../../lib/formatId';

const ALLOWED_PROPERTY_TYPES = new Set([
  'Small Studio 29m2',
  'Standard Studio 33m2',
  'Large Studio 38m2',
  '1BR Suite 44m2',
  '2BR Family Suite 64m2',
]);

export async function POST(req: Request) {
  try {
    const clientIp = getClientIp(req);
    const ipLimit = checkRateLimit(`register-ip:${clientIp}`, 20, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      return rateLimitResponse(
        'Too many registration attempts from this IP. Please try again later.',
        ipLimit.retryAfterSeconds
      );
    }

    const body = await req.json();
    const {
      fullName,
      email,
      phone,
      password,
      propertyType,
      leaseStart,
      leaseEnd,
      ageConfirmed,
      privacyAccepted,
      googleSignup,
    } = body ?? {};

    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      return NextResponse.json({ error: 'Full name is required.' }, { status: 400 });
    }

    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return NextResponse.json({ error: 'A valid email address is required.' }, { status: 400 });
    }

    if (!phone || typeof phone !== 'string' || phone.trim().length < 5) {
      return NextResponse.json({ error: 'A valid contact phone number is required.' }, { status: 400 });
    }

    if (ageConfirmed !== true) {
      return NextResponse.json(
        { error: 'Please confirm that you meet the minimum legal age requirement (14+ under Austrian law).' },
        { status: 400 }
      );
    }

    if (privacyAccepted !== true) {
      return NextResponse.json(
        { error: 'Please review and acknowledge the Data Protection Notice & Terms of Use before continuing.' },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();
    const cookieStore = await cookies();
    const verifiedGoogle = await verifyGoogleSignupCookie(
      cookieStore.get(OAUTH_SIGNUP_COOKIE_NAME)?.value
    );
    const isVerifiedGoogleSignup = Boolean(verifiedGoogle && verifiedGoogle.email === cleanEmail);

    let passwordHash: string | null = null;
    if (typeof password === 'string' && password.length > 0) {
      const passwordError = validatePasswordStrength(password);
      if (passwordError) {
        return NextResponse.json({ error: passwordError }, { status: 400 });
      }
      passwordHash = await bcrypt.hash(password, 10);
    } else if (!isVerifiedGoogleSignup) {
      return NextResponse.json(
        {
          error: googleSignup
            ? 'Google sign-up verification expired or does not match your email. Please continue with Google again or set a password.'
            : 'Please create a portal password (min. 10 characters with upper, lower, and a number).',
        },
        { status: 400 }
      );
    }

    const startMs = Date.parse(String(leaseStart || ''));
    const endMs = Date.parse(String(leaseEnd || ''));
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      return NextResponse.json(
        { error: 'Check-out date must be a valid date after the check-in date.' },
        { status: 400 }
      );
    }

    const emailLimit = checkRateLimit(`register-email:${cleanEmail}`, 5, 15 * 60 * 1000);
    if (!emailLimit.allowed) {
      return rateLimitResponse(
        'Too many registration attempts for this email. Please wait before trying again.',
        emailLimit.retryAfterSeconds
      );
    }

    const [existingTenant, existingUser] = await Promise.all([
      db.select({ id: tenants.id }).from(tenants).where(eq(tenants.email, cleanEmail)).limit(1),
      db.select({ id: users.id }).from(users).where(eq(users.email, cleanEmail)).limit(1),
    ]);

    if (existingTenant.length > 0 || existingUser.length > 0) {
      return NextResponse.json(
        { error: 'An account with this email address already exists.' },
        { status: 400 }
      );
    }

    const exactMonths = calculateLeaseMonths(String(leaseStart), String(leaseEnd));
    try {
      const settingsRows = await db.select({ lockSingleUseTermsTo6Months: appSettings.lockSingleUseTermsTo6Months }).from(appSettings).limit(1);
      const lock6Months = settingsRows[0]?.lockSingleUseTermsTo6Months ?? true;
      if (lock6Months && exactMonths < 6) {
        return NextResponse.json(
          { error: `Minimum lease stay is 6 months (selected: ${exactMonths} months). Please adjust your check-out date.` },
          { status: 400 }
        );
      }
    } catch {
      // Proceed cleanly if app_settings cannot be read
    }

    const leaseMonths = Math.max(1, Math.round(exactMonths));
    const cleanPropertyType =
      typeof propertyType === 'string' && ALLOWED_PROPERTY_TYPES.has(propertyType.trim())
        ? propertyType.trim()
        : 'Small Studio 29m2';

    const standardMonthlyRent = getDefaultMonthlyRentForPropertyType(cleanPropertyType);
    const depositMultiplier = exactMonths < 6 ? 1.5 : 2;
    const serverDeposit = Math.round(standardMonthlyRent * depositMultiplier);

    const inserted = await db
      .insert(tenants)
      .values({
        userId: `self-reg-${crypto.randomUUID()}`,
        fullName: fullName.trim(),
        email: cleanEmail,
        phone: phone.trim(),
        roomNumber: '',
        propertyType: cleanPropertyType,
        propertyLocation: 'Seven Rocks',
        leaseStart: String(leaseStart),
        leaseEnd: String(leaseEnd),
        contractLengthMonths: leaseMonths,
        rentAmount: String(standardMonthlyRent),
        depositAmount: String(serverDeposit),
        depositStatus: 'Pending',
        oneTimeAdminFee: '90',
        hasExtraPerson: false,
        status: 'pending',
        idVerificationStatus: 'pending',
        idDocumentUrl: null,
        contractUrl: null,
        contractVerified: false,
        activeAddOns: [],
        passwordHash,
        onboardingCompleted: true,
      })
      .returning();

    const createdTenant = inserted[0];

    try {
      await db.insert(activityLogs).values({
        type: 'tenant',
        user: cleanEmail,
        action: 'Self-Service Registration',
        details: `New resident self-registered${isVerifiedGoogleSignup && !passwordHash ? ' via Google OAuth2 (passwordless)' : ''} (${cleanPropertyType}, ${leaseMonths}mo) awaiting suite assignment.`,
      });
    } catch (logErr) {
      console.error('Failed to log self-registration:', logErr);
    }

    const sessionUser: AuthSession = {
      id: createdTenant.id,
      email: createdTenant.email,
      name: createdTenant.fullName,
      role: 'tenant',
    };

    const res = NextResponse.json({
      success: true,
      id: createdTenant.id,
      user: sessionUser,
    });

    await setAuthCookies(res, sessionUser);
    clearGoogleSignupCookie(res);
    return res;
  } catch (error: any) {
    console.error('Public resident registration error:', error);
    return NextResponse.json(
      { error: 'An unexpected error occurred. Please try again later.' },
      { status: 500 }
    );
  }
}
