/**
 * Resolves the canonical application base URL for transactional email links
 * (onboarding invitations, password resets, invoice alerts, and retention notices).
 */
export function getAppBaseUrl(req?: Request): string {
  const configured =
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXTAUTH_URL ||
    process.env.BASE_URL;

  if (configured && configured.trim()) {
    return configured.trim().replace(/\/+$/, '');
  }

  if (req) {
    const origin = req.headers.get('origin');
    if (origin && origin.trim()) {
      return origin.trim().replace(/\/+$/, '');
    }

    const host = req.headers.get('host');
    if (host && host.trim()) {
      const forwardedProto = req.headers.get('x-forwarded-proto');
      const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
      const protocol = forwardedProto?.trim() || (isLocal ? 'http' : 'https');
      return `${protocol}://${host.trim()}`;
    }
  }

  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.trim().replace(/\/+$/, '')}`;
  }

  return 'http://localhost:3000';
}
