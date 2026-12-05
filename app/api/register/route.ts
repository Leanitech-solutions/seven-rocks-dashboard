import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../server/db';
import { activityLogs, tenants, users } from '../../../server/schema';
import { AuthSession, setAuthCookies } from '../../../lib/auth';
import { validatePasswordStrength } from '../../../lib/passwordPolicy';
import { checkRateLimit, getClientIp, rateLimitResponse } from '../../../lib/rateLimit';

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

    const passwordError = validatePasswordStrength(password);
    if (passwordError) {
      return NextResponse.json({ error: passwordError }, { status: 400 });
    }

    const startMs = Date.parse(String(leaseStart || ''));
    const endMs = Date.parse(String(leaseEnd || ''));
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      return NextResponse.json(
        { error: 'Check-out date must be a valid date after the check-in date.' },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();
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

    const leaseMonths = Math.max(1, Math.round((endMs - startMs) / (1000 * 60 * 60 * 24 * 30.4)));
    const standardMonthlyRent = 1200;
    const depositMultiplier = leaseMonths < 6 ? 1.5 : 2;
    const serverDeposit = standardMonthlyRent * depositMultiplier;

    const cleanPropertyType =
      typeof propertyType === 'string' && ALLOWED_PROPERTY_TYPES.has(propertyType.trim())
        ? propertyType.trim()
        : 'Small Studio 29m2';

    const passwordHash = await bcrypt.hash(password, 10);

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
        details: `New resident self-registered (${cleanPropertyType}, ${leaseMonths}mo) awaiting suite assignment.`,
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
    return res;
  } catch (error: any) {
    console.error('Public resident registration error:', error);
    return NextResponse.json(
      { error: 'An unexpected error occurred. Please try again later.' },
      { status: 500 }
    );
  }
}
