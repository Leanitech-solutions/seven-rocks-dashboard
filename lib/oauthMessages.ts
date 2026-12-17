export type PortalAuthMode = 'resident' | 'staff';

const ERROR_MESSAGES: Record<string, Record<PortalAuthMode, string>> = {
  unauthorized: {
    resident: 'Your session expired or you are not authorized to view that page. Please log in again.',
    staff: 'Your session expired or staff clearance is required to view that page. Please sign in.',
  },
  oauth_not_configured: {
    resident: 'Google Sign-In is not configured yet. Please sign in with email and password, or set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
    staff: 'Google Sign-In is not configured yet. Please sign in with staff email/password, or set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
  },
  oauth_cancelled: {
    resident: 'Google Sign-In was cancelled before completion.',
    staff: 'Google Sign-In was cancelled before completion.',
  },
  oauth_invalid_state: {
    resident: 'Security verification failed or expired during Google Sign-In. Please try again.',
    staff: 'Security verification failed or expired during Google Sign-In. Please try again.',
  },
  oauth_failed: {
    resident: 'Could not complete Google authentication. Please try again or use your email and password.',
    staff: 'Could not complete Google authentication. Please try again or use your staff credentials.',
  },
  oauth_unverified_email: {
    resident: 'Your Google account email address must be verified by Google before signing in.',
    staff: 'Your Google account email address must be verified by Google before signing in.',
  },
  oauth_unauthorized_staff: {
    resident: 'No active account found for this Google email.',
    staff: 'Access Denied: This Google email is not linked to an active Seven Rocks staff or administrator account.',
  },
  oauth_use_staff_login: {
    resident: 'This Google email belongs to a Seven Rocks staff account. Staff members must sign in with email and password on the Staff Portal Login page.',
    staff: 'Please use your staff credentials on this page.',
  },
  oauth_resident_only: {
    resident: 'Use the Resident Portal below to sign up or sign in with Google.',
    staff: 'Google Sign-In is disabled for staff accounts. Please sign in with your Seven Rocks staff email and password.',
  },
};

export function getLoginErrorMessage(
  errorCode?: string | null,
  portalMode: PortalAuthMode = 'resident'
): string {
  if (!errorCode) return '';
  return ERROR_MESSAGES[errorCode]?.[portalMode] || '';
}
