import { NextResponse } from 'next/server';
import { getGoogleOAuthConfig } from '../../../../../lib/googleOAuth';

export async function GET(req: Request) {
  const config = getGoogleOAuthConfig(req);
  return NextResponse.json({
    configured: config.isConfigured,
    callbackUrl: config.redirectUri,
  });
}
