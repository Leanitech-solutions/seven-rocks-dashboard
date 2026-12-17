import { NextResponse } from 'next/server';
import { getAppBaseUrl } from '../../../../lib/appUrl';
import { checkRateLimit, getClientIp, rateLimitResponse } from '../../../../lib/rateLimit';
import {
  OAUTH_STATE_COOKIE_NAME,
  buildGoogleAuthorizationUrl,
  createGoogleOAuthChallenge,
  getGoogleOAuthConfig,
  signOAuthStateCookie,
} from '../../../../lib/googleOAuth';
import { PortalAuthMode } from '../../../../lib/oauthMessages';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const baseUrl = getAppBaseUrl(req);
  if (searchParams.get('mode') === 'staff') {
    return NextResponse.redirect(new URL('/staff-login?error=oauth_resident_only', baseUrl));
  }

  const portalMode: PortalAuthMode = 'resident';
  const loginPath = '/';

  const clientIp = getClientIp(req);
  const ipLimit = checkRateLimit(`oauth-init:${clientIp}`, 20, 60 * 1000);
  if (!ipLimit.allowed) {
    return rateLimitResponse(
      'Too many Google sign-in requests. Please try again shortly.',
      ipLimit.retryAfterSeconds
    );
  }

  const config = getGoogleOAuthConfig(req);
  if (!config.isConfigured) {
    return NextResponse.redirect(new URL(`${loginPath}?error=oauth_not_configured`, baseUrl));
  }

  const { codeVerifier, codeChallenge, state, nonce } = createGoogleOAuthChallenge();
  const signedState = await signOAuthStateCookie({
    state,
    nonce,
    codeVerifier,
    portalMode,
    redirectUri: config.redirectUri,
  });

  const authorizationUrl = buildGoogleAuthorizationUrl({
    clientId: config.clientId,
    redirectUri: config.redirectUri,
    state,
    nonce,
    codeChallenge,
  });

  const res = NextResponse.redirect(authorizationUrl);
  res.cookies.set(OAUTH_STATE_COOKIE_NAME, signedState, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 600,
  });

  return res;
}
