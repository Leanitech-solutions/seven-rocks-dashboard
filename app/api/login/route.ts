import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { eq } from 'drizzle-orm';
import { users, tenants } from '../../../server/schema';
import bcrypt from 'bcryptjs';
import { setAuthCookies, AuthSession } from '../../../lib/auth';
import { checkRateLimit, getClientIp, rateLimitResponse, resetRateLimit } from '../../../lib/rateLimit';

export async function POST(req: Request) {
  try {
    const { email, password, role } = await req.json();

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    const cleanEmail = email.trim().toLowerCase();
    const clientIp = getClientIp(req);

    const ipLimit = checkRateLimit(`login-ip:${clientIp}`, 20, 60 * 1000);
    if (!ipLimit.allowed) {
      return rateLimitResponse('Too many login attempts from this IP. Please try again shortly.', ipLimit.retryAfterSeconds);
    }

    const accountKey = `login-acct:${clientIp}:${cleanEmail}`;
    const acctLimit = checkRateLimit(accountKey, 5, 60 * 1000);
    if (!acctLimit.allowed) {
      return rateLimitResponse('Too many failed login attempts. Please wait before trying again.', acctLimit.retryAfterSeconds);
    }

    // Precomputed bcrypt hash (cost 10) for constant-time rejection when account/hash is missing (SEC-15)
    const DUMMY_BCRYPT_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8u1q7o9k9wK8g2H8zG3h2uP9Q8X5mS';

    let sessionUser: AuthSession | null = null;

    if (role === 'admin') {
      const u = await db.select().from(users).where(eq(users.email, cleanEmail));
      const hashToCheck = u.length > 0 && u[0].passwordHash ? u[0].passwordHash : DUMMY_BCRYPT_HASH;
      let isMatch = false;
      try {
        isMatch = await bcrypt.compare(password, hashToCheck);
      } catch {}

      if (isMatch && u.length > 0 && u[0].passwordHash && u[0].status === 'active') {
        sessionUser = {
          id: u[0].id,
          email: u[0].email,
          name: u[0].fullName,
          role: u[0].role as 'admin' | 'super_admin' | 'operations' | 'finance' | 'tenant',
          department: (Array.isArray(u[0].department) ? u[0].department : []) as string[],
        };
      }

    } else {
      const t = await db.select().from(tenants).where(eq(tenants.email, cleanEmail));
      const hashToCheck = t.length > 0 && t[0].passwordHash ? t[0].passwordHash : DUMMY_BCRYPT_HASH;
      let isMatch = false;
      try {
        isMatch = await bcrypt.compare(password, hashToCheck);
      } catch {}

      if (isMatch && t.length > 0 && t[0].passwordHash) {
        sessionUser = {
          id: t[0].id,
          email: t[0].email,
          name: t[0].fullName,
          role: 'tenant',
        };
      }
    }

    if (!sessionUser) {
      return NextResponse.json({ error: 'Invalid security credentials or email' }, { status: 401 });
    }

    // Clear per-account rate limit on successful authentication
    resetRateLimit(accountKey);

    const res = NextResponse.json({
      success: true,
      message: 'Login successful',
      role: sessionUser.role,
      user: sessionUser,
    });

    // Attach HttpOnly cookie & client user cookie
    await setAuthCookies(res, sessionUser);

    return res;
  } catch (error: any) {
    console.error('Login error:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
