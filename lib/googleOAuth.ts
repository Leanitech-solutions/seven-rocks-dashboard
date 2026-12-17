import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getAppBaseUrl } from './appUrl';
import { signSignedToken, verifySignedToken } from './auth';
import { PortalAuthMode } from './oauthMessages';

export const OAUTH_STATE_COOKIE_NAME = 'seven_rocks_oauth_state';
export const OAUTH_SIGNUP_COOKIE_NAME = 'seven_rocks_oauth_signup';
export const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
export const GOOGLE_USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  isConfigured: boolean;
}

export interface GoogleOAuthStatePayload {
  state: string;
  nonce: string;
  codeVerifier: string;
  portalMode: PortalAuthMode;
  redirectUri: string;
}

export interface VerifiedGoogleProfile {
  email: string;
  name: string;
  sub: string;
}

export interface GoogleSignupPrefillPayload {
  email: string;
  name: string;
  sub: string;
}

/**
 * Resolves Google OAuth2 configuration from server environment variables.
 * Uses GOOGLE_REDIRECT_URI if explicitly configured; otherwise computes
 * `${getAppBaseUrl(req)}/api/auth/google/callback`.
 */
export function getGoogleOAuthConfig(req?: Request): GoogleOAuthConfig {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const configuredRedirect = (process.env.GOOGLE_REDIRECT_URI || '').trim();
  const redirectUri = configuredRedirect || `${getAppBaseUrl(req)}/api/auth/google/callback`;

  return {
    clientId,
    clientSecret,
    redirectUri,
    isConfigured: Boolean(clientId && clientSecret),
  };
}

/** Generates a PKCE verifier and S256 challenge plus random CSRF state & OIDC nonce. */
export function createGoogleOAuthChallenge() {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const state = crypto.randomBytes(24).toString('base64url');
  const nonce = crypto.randomBytes(24).toString('base64url');

  return {
    codeVerifier,
    codeChallenge,
    state,
    nonce,
  };
}

export function buildGoogleAuthorizationUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  nonce: string;
  codeChallenge: string;
}): string {
  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', params.state);
  url.searchParams.set('nonce', params.nonce);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('prompt', 'select_account');
  return url.toString();
}

export async function signOAuthStateCookie(payload: GoogleOAuthStatePayload): Promise<string> {
  return signSignedToken(payload as unknown as Record<string, unknown>, 10 * 60);
}

export async function verifyOAuthStateCookie(
  rawCookie?: string | null
): Promise<GoogleOAuthStatePayload | null> {
  const parsed = await verifySignedToken<GoogleOAuthStatePayload>(rawCookie);
  if (!parsed || !parsed.state || !parsed.codeVerifier || !parsed.redirectUri) {
    return null;
  }
  return {
    state: parsed.state,
    nonce: parsed.nonce,
    codeVerifier: parsed.codeVerifier,
    portalMode: parsed.portalMode === 'staff' ? 'staff' : 'resident',
    redirectUri: parsed.redirectUri,
  };
}

function expireHttpOnlyCookie(res: NextResponse, cookieName: string) {
  res.cookies.set(cookieName, '', {
    httpOnly: true,
    path: '/',
    expires: new Date(0),
  });
  return res;
}

export function clearOAuthStateCookie(res: NextResponse) {
  return expireHttpOnlyCookie(res, OAUTH_STATE_COOKIE_NAME);
}

export async function signGoogleSignupCookie(payload: GoogleSignupPrefillPayload): Promise<string> {
  return signSignedToken(
    {
      email: payload.email.trim().toLowerCase(),
      name: payload.name || '',
      sub: payload.sub || '',
    },
    20 * 60
  );
}

export async function verifyGoogleSignupCookie(
  rawCookie?: string | null
): Promise<GoogleSignupPrefillPayload | null> {
  const parsed = await verifySignedToken<GoogleSignupPrefillPayload>(rawCookie);
  const cleanEmail = String(parsed?.email || '').trim().toLowerCase();
  if (!parsed || !cleanEmail || !cleanEmail.includes('@')) {
    return null;
  }
  return {
    email: cleanEmail,
    name: String(parsed.name || '').trim(),
    sub: String(parsed.sub || '').trim(),
  };
}

export function clearGoogleSignupCookie(res: NextResponse) {
  return expireHttpOnlyCookie(res, OAUTH_SIGNUP_COOKIE_NAME);
}

export function parseJwtClaimsUnverified(jwt: string): Record<string, any> | null {
  try {
    const parts = jwt.split('.');
    if (parts.length !== 3) return null;
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    return JSON.parse(json) as Record<string, any>;
  } catch {
    return null;
  }
}

export function validateIdTokenClaims(
  claims: Record<string, any> | null,
  expectedClientId: string,
  expectedNonce?: string
): { valid: boolean; reason?: string } {
  if (!claims) return { valid: false, reason: 'missing_claims' };

  const validIssuers = new Set(['https://accounts.google.com', 'accounts.google.com']);
  if (!validIssuers.has(String(claims.iss || ''))) {
    return { valid: false, reason: 'invalid_issuer' };
  }

  const aud = claims.aud;
  const audMatches = Array.isArray(aud) ? aud.includes(expectedClientId) : aud === expectedClientId;
  if (!audMatches) {
    return { valid: false, reason: 'invalid_audience' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof claims.exp === 'number' && claims.exp < nowSec - 60) {
    return { valid: false, reason: 'expired_token' };
  }

  if (expectedNonce && claims.nonce && claims.nonce !== expectedNonce) {
    return { valid: false, reason: 'invalid_nonce' };
  }

  const emailVerified = claims.email_verified === true || claims.email_verified === 'true';
  if (!emailVerified || !claims.email) {
    return { valid: false, reason: 'unverified_email' };
  }

  return { valid: true };
}

/**
 * Exchanges an OAuth2 authorization code (with PKCE verifier) at Google's token
 * endpoint over HTTPS, validates ID token claims, and cross-verifies the user's
 * verified email address with Google's OpenID Connect UserInfo endpoint.
 */
export async function exchangeGoogleCodeAndVerify(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
  expectedNonce?: string;
}): Promise<{ profile?: VerifiedGoogleProfile; errorCode?: string }> {
  const tokenBody = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: 'authorization_code',
    code_verifier: params.codeVerifier,
  });

  const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: tokenBody.toString(),
    cache: 'no-store',
  });

  if (!tokenRes.ok) {
    return { errorCode: 'oauth_failed' };
  }

  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    id_token?: string;
  };

  if (!tokenData.access_token || !tokenData.id_token) {
    return { errorCode: 'oauth_failed' };
  }

  const idClaims = parseJwtClaimsUnverified(tokenData.id_token);
  const claimsCheck = validateIdTokenClaims(idClaims, params.clientId, params.expectedNonce);
  if (!claimsCheck.valid || !idClaims) {
    return {
      errorCode: claimsCheck.reason === 'unverified_email' ? 'oauth_unverified_email' : 'oauth_failed',
    };
  }

  // Authoritative profile confirmation via Google UserInfo endpoint over HTTPS
  const userInfoRes = await fetch(GOOGLE_USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
    cache: 'no-store',
  });

  if (!userInfoRes.ok) {
    return { errorCode: 'oauth_failed' };
  }

  const userInfo = (await userInfoRes.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  const userInfoEmail = String(userInfo.email || '').trim().toLowerCase();
  const idTokenEmail = String(idClaims.email || '').trim().toLowerCase();

  if (!userInfo.email_verified || !userInfoEmail || userInfoEmail !== idTokenEmail) {
    return { errorCode: 'oauth_unverified_email' };
  }

  return {
    profile: {
      email: userInfoEmail,
      name: String(userInfo.name || idClaims.name || '').trim(),
      sub: String(userInfo.sub || idClaims.sub || ''),
    },
  };
}
