import crypto from 'crypto';
import { describe, it, expect, afterEach } from 'vitest';
import {
  buildGoogleAuthorizationUrl,
  createGoogleOAuthChallenge,
  getGoogleOAuthConfig,
  signGoogleSignupCookie,
  signOAuthStateCookie,
  validateIdTokenClaims,
  verifyGoogleSignupCookie,
  verifyOAuthStateCookie,
} from '../lib/googleOAuth.ts';
import { getLoginErrorMessage } from '../lib/oauthMessages.ts';

describe('Google OAuth2 Helpers & Security Controls', () => {
  const originalEnv = {
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI,
    APP_URL: process.env.APP_URL,
  };

  afterEach(() => {
    process.env.GOOGLE_CLIENT_ID = originalEnv.GOOGLE_CLIENT_ID;
    process.env.GOOGLE_CLIENT_SECRET = originalEnv.GOOGLE_CLIENT_SECRET;
    process.env.GOOGLE_REDIRECT_URI = originalEnv.GOOGLE_REDIRECT_URI;
    process.env.APP_URL = originalEnv.APP_URL;
  });

  it('reports unconfigured when client ID or secret are empty, and resolves callback URL cleanly', () => {
    process.env.GOOGLE_CLIENT_ID = '';
    process.env.GOOGLE_CLIENT_SECRET = '';
    process.env.GOOGLE_REDIRECT_URI = '';
    process.env.APP_URL = 'https://portal.sevenrocks.example';

    const unconfigured = getGoogleOAuthConfig();
    expect(unconfigured.isConfigured).toBe(false);
    expect(unconfigured.redirectUri).toBe(
      'https://portal.sevenrocks.example/api/auth/google/callback'
    );

    process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
    process.env.GOOGLE_REDIRECT_URI = 'https://custom.sevenrocks.example/oauth/cb';

    const configured = getGoogleOAuthConfig();
    expect(configured.isConfigured).toBe(true);
    expect(configured.redirectUri).toBe('https://custom.sevenrocks.example/oauth/cb');
  });

  it('generates valid S256 PKCE challenges and builds Google OAuth2 authorization URLs', () => {
    const challenge = createGoogleOAuthChallenge();
    const expectedChallenge = crypto
      .createHash('sha256')
      .update(challenge.codeVerifier)
      .digest('base64url');

    expect(challenge.codeChallenge).toBe(expectedChallenge);
    expect(challenge.state.length).toBeGreaterThanOrEqual(20);
    expect(challenge.nonce.length).toBeGreaterThanOrEqual(20);

    const authUrl = new URL(
      buildGoogleAuthorizationUrl({
        clientId: 'my-client-id',
        redirectUri: 'http://localhost:3000/api/auth/google/callback',
        state: challenge.state,
        nonce: challenge.nonce,
        codeChallenge: challenge.codeChallenge,
      })
    );

    expect(authUrl.origin + authUrl.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(authUrl.searchParams.get('client_id')).toBe('my-client-id');
    expect(authUrl.searchParams.get('redirect_uri')).toBe(
      'http://localhost:3000/api/auth/google/callback'
    );
    expect(authUrl.searchParams.get('response_type')).toBe('code');
    expect(authUrl.searchParams.get('scope')).toBe('openid email profile');
    expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authUrl.searchParams.get('prompt')).toBe('select_account');
  });

  it('signs and verifies OAuth state cookies and rejects tampered tokens', async () => {
    const token = await signOAuthStateCookie({
      state: 'state-123',
      nonce: 'nonce-456',
      codeVerifier: 'verifier-789',
      portalMode: 'staff',
      redirectUri: 'http://localhost:3000/api/auth/google/callback',
    });

    const verified = await verifyOAuthStateCookie(token);
    expect(verified).toEqual({
      state: 'state-123',
      nonce: 'nonce-456',
      codeVerifier: 'verifier-789',
      portalMode: 'staff',
      redirectUri: 'http://localhost:3000/api/auth/google/callback',
    });

    expect(await verifyOAuthStateCookie(`${token}tampered`)).toBeNull();
    expect(await verifyOAuthStateCookie(undefined)).toBeNull();
  });

  it('signs and verifies passwordless Google sign-up verification cookies cleanly', async () => {
    const signupToken = await signGoogleSignupCookie({
      email: 'NewResident@Example.com',
      name: 'New Resident',
      sub: 'google-sub-123',
    });

    const verified = await verifyGoogleSignupCookie(signupToken);
    expect(verified).toEqual({
      email: 'newresident@example.com',
      name: 'New Resident',
      sub: 'google-sub-123',
    });

    expect(await verifyGoogleSignupCookie(`${signupToken}x`)).toBeNull();
    expect(await verifyGoogleSignupCookie(undefined)).toBeNull();
  });

  it('validates ID token claims strictly (issuer, audience, expiry, nonce, email_verified)', () => {
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const validClaims = {
      iss: 'https://accounts.google.com',
      aud: 'client-123',
      exp: futureExp,
      nonce: 'nonce-abc',
      email: 'resident@example.com',
      email_verified: true,
    };

    expect(validateIdTokenClaims(validClaims, 'client-123', 'nonce-abc')).toEqual({ valid: true });
    expect(validateIdTokenClaims({ ...validClaims, iss: 'https://evil.example' }, 'client-123').valid).toBe(false);
    expect(validateIdTokenClaims({ ...validClaims, aud: 'wrong-client' }, 'client-123').valid).toBe(false);
    expect(validateIdTokenClaims({ ...validClaims, exp: 1000 }, 'client-123').valid).toBe(false);
    expect(validateIdTokenClaims({ ...validClaims, nonce: 'wrong' }, 'client-123', 'nonce-abc').valid).toBe(false);
    expect(validateIdTokenClaims({ ...validClaims, email_verified: false }, 'client-123')).toEqual({
      valid: false,
      reason: 'unverified_email',
    });
  });

  it('returns clear user-facing OAuth error messages per portal mode', () => {
    expect(getLoginErrorMessage('oauth_not_configured', 'resident')).toContain('GOOGLE_CLIENT_ID');
    expect(getLoginErrorMessage('oauth_unauthorized_staff', 'staff')).toContain('active Seven Rocks staff');
    expect(getLoginErrorMessage('oauth_use_staff_login', 'resident')).toContain('Staff Portal Login');
    expect(getLoginErrorMessage('oauth_resident_only', 'staff')).toContain('disabled for staff accounts');
    expect(getLoginErrorMessage('unknown_code', 'resident')).toBe('');
  });
});
