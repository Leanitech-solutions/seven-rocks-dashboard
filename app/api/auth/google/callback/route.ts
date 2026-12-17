import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { eq } from 'drizzle-orm';
import { db } from '../../../../../server/db';
import { activityLogs, tenants, users } from '../../../../../server/schema';
import { AuthSession, setAuthCookies } from '../../../../../lib/auth';
import { getAppBaseUrl } from '../../../../../lib/appUrl';
import { checkRateLimit, getClientIp, rateLimitResponse } from '../../../../../lib/rateLimit';
import {
  OAUTH_SIGNUP_COOKIE_NAME,
  OAUTH_STATE_COOKIE_NAME,
  clearGoogleSignupCookie,
  clearOAuthStateCookie,
  exchangeGoogleCodeAndVerify,
  getGoogleOAuthConfig,
  signGoogleSignupCookie,
  verifyOAuthStateCookie,
} from '../../../../../lib/googleOAuth';
import { PortalAuthMode } from '../../../../../lib/oauthMessages';

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function redirectWithClearedOAuthState(url: string, baseUrl: string) {
  const res = NextResponse.redirect(new URL(url, baseUrl));
  return clearOAuthStateCookie(res);
}

export async function GET(req: Request) {
  const baseUrl = getAppBaseUrl(req);
  const { searchParams } = new URL(req.url);

  const clientIp = getClientIp(req);
  const ipLimit = checkRateLimit(`oauth-cb:${clientIp}`, 30, 60 * 1000);
  if (!ipLimit.allowed) {
    return rateLimitResponse(
      'Too many OAuth callback attempts. Please try again shortly.',
      ipLimit.retryAfterSeconds
    );
  }

  const cookieStore = await cookies();
  const rawStateCookie = cookieStore.get(OAUTH_STATE_COOKIE_NAME)?.value;
  const statePayload = await verifyOAuthStateCookie(rawStateCookie);

  if (statePayload?.portalMode === 'staff') {
    return redirectWithClearedOAuthState('/staff-login?error=oauth_resident_only', baseUrl);
  }

  const portalMode: PortalAuthMode = 'resident';
  const loginPath = '/';

  const providerError = searchParams.get('error');
  if (providerError) {
    const code = providerError === 'access_denied' ? 'oauth_cancelled' : 'oauth_failed';
    return redirectWithClearedOAuthState(`${loginPath}?error=${code}`, baseUrl);
  }

  const returnedState = searchParams.get('state') || '';
  const code = searchParams.get('code') || '';

  if (!statePayload || !returnedState || !safeTimingEqual(statePayload.state, returnedState) || !code) {
    return redirectWithClearedOAuthState(`${loginPath}?error=oauth_invalid_state`, baseUrl);
  }

  const config = getGoogleOAuthConfig(req);
  if (!config.isConfigured) {
    return redirectWithClearedOAuthState(`${loginPath}?error=oauth_not_configured`, baseUrl);
  }

  try {
    const verified = await exchangeGoogleCodeAndVerify({
      code,
      codeVerifier: statePayload.codeVerifier,
      redirectUri: statePayload.redirectUri,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      expectedNonce: statePayload.nonce,
    });

    if (verified.errorCode || !verified.profile) {
      return redirectWithClearedOAuthState(
        `${loginPath}?error=${verified.errorCode || 'oauth_failed'}`,
        baseUrl
      );
    }

    const cleanEmail = verified.profile.email.trim().toLowerCase();

    // Staff & admin users cannot sign in via Google OAuth
    const matchedStaff = await db
      .select({ id: users.id, role: users.role })
      .from(users)
      .where(eq(users.email, cleanEmail))
      .limit(1);

    if (matchedStaff.length > 0 && matchedStaff[0].role !== 'tenant') {
      return redirectWithClearedOAuthState('/?error=oauth_use_staff_login', baseUrl);
    }

    // Existing resident: sign directly into /portal (supports passwordless Google sign-ups)
    const matchedTenants = await db
      .select()
      .from(tenants)
      .where(eq(tenants.email, cleanEmail))
      .limit(1);

    const tenant = matchedTenants[0];
    if (tenant && !tenant.dataPurgedAt) {
      const sessionUser: AuthSession = {
        id: tenant.id,
        email: tenant.email,
        name: tenant.fullName,
        role: 'tenant',
      };

      try {
        await db.insert(activityLogs).values({
          type: 'auth',
          user: tenant.email,
          action: 'Google OAuth Login',
          details: `Resident ${tenant.fullName} signed in via Google OAuth2.`,
        });
      } catch {}

      const res = NextResponse.redirect(new URL('/portal', baseUrl));
      await setAuthCookies(res, sessionUser);
      clearGoogleSignupCookie(res);
      return clearOAuthStateCookie(res);
    }

    // New applicant: issue signed short-lived Google signup verification cookie & prefill registration form
    const signedSignupToken = await signGoogleSignupCookie({
      email: cleanEmail,
      name: verified.profile.name || '',
      sub: verified.profile.sub || '',
    });

    const signupUrl = new URL('/', baseUrl);
    signupUrl.searchParams.set('signup', 'google');
    signupUrl.searchParams.set('email', cleanEmail);
    if (verified.profile.name) {
      signupUrl.searchParams.set('name', verified.profile.name);
    }

    const res = NextResponse.redirect(new URL(signupUrl.pathname + signupUrl.search, baseUrl));
    res.cookies.set(OAUTH_SIGNUP_COOKIE_NAME, signedSignupToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 20 * 60,
    });
    return clearOAuthStateCookie(res);
  } catch (err) {
    console.error('[GOOGLE-OAUTH-CALLBACK] Unexpected error:', err);
    return redirectWithClearedOAuthState(`${loginPath}?error=oauth_failed`, baseUrl);
  }
}
