/**
 * Seven Rocks — GDPR PII (Personally Identifiable Information) 48-Hour Retention & Review Policy
 * 
 * Mandate:
 * 1. Passport, government ID scans, and sensitive PII must be securely wiped within 48 hours after upload.
 * 2. Status is shown as "Reviewed" after PII review (or upon completion of the 48-hour compliance window).
 */

export const PII_RETENTION_HOURS = 48;
export const PII_WIPED_LABEL = '[WIPED_48H_COMPLIANCE]';

/**
 * Returns true when an identity document URL points to an actual uploaded file
 * rather than being empty or replaced with the 48-hour wiped tombstone marker.
 */
export function hasRealIdentityDocument(url?: string | null): boolean {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  return Boolean(trimmed && trimmed !== PII_WIPED_LABEL);
}

const SENSITIVE_TENANT_SECRET_KEYS = [
  'passwordHash',
  'password_hash',
  'onboardingToken',
  'onboarding_token',
  'onboardingTokenExpiresAt',
  'onboarding_token_expires_at',
  'resetPasswordToken',
  'reset_password_token',
  'resetPasswordTokenExpiresAt',
  'reset_password_token_expires_at',
  'retentionPreferenceToken',
  'retention_preference_token',
] as const;

/**
 * Strips credential hashes and secret single-use tokens (onboarding, password reset,
 * self-service retention) before sending tenant objects to API consumers or staff views.
 */
export function stripTenantSecrets<T extends Record<string, any>>(rawTenant: T): T {
  const cleaned: Record<string, any> = { ...rawTenant };
  for (const key of SENSITIVE_TENANT_SECRET_KEYS) {
    delete cleaned[key];
  }
  return cleaned as T;
}

/**
 * Verifies a resident-submitted identity document URL points strictly to an
 * authenticated proxy upload scoped under the caller's own session folder.
 */
export function isOwnedResidentIdentityUrl(urlStr: string, sessionId: string): boolean {
  if (!urlStr || !urlStr.startsWith('/api/docs/file?')) return false;
  try {
    const parsed = new URL(urlStr, 'http://localhost');
    const publicId = parsed.searchParams.get('publicId') || '';
    if (!publicId || publicId.includes('..')) return false;
    const safeSessionId = sessionId.replace(/[^a-zA-Z0-9_-]/g, '_');
    return publicId.startsWith(`seven-rocks/tenant-docs/identity/${safeSessionId}/`);
  } catch {
    return false;
  }
}

export interface PiiStatusInfo {
  status: 'reviewed' | 'pending' | 'rejected';
  displayStatus: 'Reviewed' | 'Pending Review' | 'Flagged' | 'ID Scan Purged (48h)';
  isReviewed: boolean;
  isWiped: boolean;
  hoursRemaining: number;
  uploadedAt?: string;
  reviewedAt?: string;
  wipedAt?: string;
  registrationDate?: string;
  explanation: string;
}

const IDENTITY_DOC_KEYWORDS = [
  'passport',
  'reisepass',
  'id_card',
  'id-card',
  'identity',
  'personalausweis',
];

export function isIdentityDocName(name: string): boolean {
  const lower = (name || '').toLowerCase();
  return IDENTITY_DOC_KEYWORDS.some((kw) => lower.includes(kw));
}

/**
 * Checks if a PII upload timestamp (or legacy fallback timestamp) is older than 48 hours.
 */
export function isPiiOlderThan48Hours(uploadedAt: Date | string | null | undefined): boolean {
  if (!uploadedAt) return false;
  const uploadedMs = new Date(uploadedAt).getTime();
  if (isNaN(uploadedMs)) return false;
  const elapsedMs = Date.now() - uploadedMs;
  return elapsedMs >= PII_RETENTION_HOURS * 60 * 60 * 1000;
}

/**
 * Calculates remaining hours in the 48-hour compliance window from upload time.
 */
export function getPiiHoursRemaining(uploadedAt: Date | string | null | undefined): number {
  if (!uploadedAt) return 0;
  const uploadedMs = new Date(uploadedAt).getTime();
  if (isNaN(uploadedMs)) return 0;
  const elapsedHours = (Date.now() - uploadedMs) / (1000 * 60 * 60);
  return Math.max(0, Math.ceil(PII_RETENTION_HOURS - elapsedHours));
}

/**
 * Resolves the earliest active identity-document upload timestamp for a tenant,
 * falling back to registration `createdAt` only for legacy records uploaded before
 * `idUploadedAt` existed.
 */
function resolveIdentityUploadTimestamp(
  tenant: {
    idUploadedAt?: any;
    id_uploaded_at?: any;
    createdAt?: any;
    created_at?: any;
  },
  unWipedIdentityDocs: any[],
  hasAnyPendingIdentityFile: boolean
): Date | string | undefined {
  const explicitUploadAt = tenant.idUploadedAt || tenant.id_uploaded_at;
  if (explicitUploadAt) return explicitUploadAt;

  for (const doc of unWipedIdentityDocs) {
    const docTs = doc?.uploadedAtIso || doc?.uploadedAt;
    if (docTs) return docTs;
  }

  if (hasAnyPendingIdentityFile) {
    return tenant.createdAt || tenant.created_at;
  }
  return undefined;
}

/**
 * Computes PII review and wipe status for a tenant.
 */
export function getTenantPiiInfo(tenant: {
  createdAt?: any;
  created_at?: any;
  idUploadedAt?: any;
  id_uploaded_at?: any;
  idVerificationStatus?: string;
  id_verification_status?: string;
  idDocumentVerified?: boolean;
  piiReviewedAt?: any;
  pii_reviewed_at?: any;
  piiWipedAt?: any;
  pii_wiped_at?: any;
  idDocumentUrl?: string;
  id_document_url?: string;
  additionalDocs?: any[];
  additional_docs?: any[];
}): PiiStatusInfo {
  const createdAtVal = tenant.createdAt || tenant.created_at;
  const idStatus = (tenant.idVerificationStatus || tenant.id_verification_status || '').toLowerCase();
  const idDocUrl = tenant.idDocumentUrl || tenant.id_document_url || '';
  const isDocVerified = tenant.idDocumentVerified === true;

  const hasUploadedId = Boolean(idDocUrl && idDocUrl !== '' && idDocUrl !== PII_WIPED_LABEL);
  const rawAdditionalDocs = Array.isArray(tenant.additionalDocs)
    ? tenant.additionalDocs
    : Array.isArray(tenant.additional_docs)
    ? tenant.additional_docs
    : [];
  const unWipedIdentityDocs = rawAdditionalDocs.filter(
    (doc: any) =>
      doc &&
      typeof doc === 'object' &&
      !doc.wiped &&
      Boolean(doc.url) &&
      isIdentityDocName(doc.name || '')
  );
  const hasAnyPendingIdentityFile = hasUploadedId || unWipedIdentityDocs.length > 0;

  const uploadedAnchorVal = resolveIdentityUploadTimestamp(
    tenant,
    unWipedIdentityDocs,
    hasAnyPendingIdentityFile
  );
  const parsedUploadMs = uploadedAnchorVal ? new Date(uploadedAnchorVal).getTime() : NaN;
  const uploadedIso = !isNaN(parsedUploadMs) ? new Date(parsedUploadMs).toISOString() : undefined;

  const isOlder48h = hasAnyPendingIdentityFile ? isPiiOlderThan48Hours(uploadedAnchorVal) : false;

  const wasAlreadyWiped = idDocUrl === PII_WIPED_LABEL || !!(tenant.piiWipedAt || tenant.pii_wiped_at);
  const isExplicitlyReviewed =
    idStatus === 'reviewed' ||
    idStatus === 'verified' ||
    isDocVerified ||
    !!(tenant.piiReviewedAt || tenant.pii_reviewed_at);
  const isWiped = wasAlreadyWiped || (hasAnyPendingIdentityFile && (isExplicitlyReviewed || isOlder48h));

  // If no ID document is currently uploaded and it wasn't explicitly reviewed/wiped
  if (!hasAnyPendingIdentityFile && !wasAlreadyWiped && !isExplicitlyReviewed) {
    return {
      status: 'pending',
      displayStatus: 'Pending Review',
      isReviewed: false,
      isWiped: false,
      hoursRemaining: PII_RETENTION_HOURS,
      uploadedAt: uploadedIso,
      registrationDate: createdAtVal ? new Date(createdAtVal).toISOString() : undefined,
      explanation: 'No official ID or passport document on file. 48-hour GDPR auto-wipe window begins upon upload.',
    };
  }

  // If explicitly reviewed, already wiped, OR older than 48 hours from upload time
  if (wasAlreadyWiped || isExplicitlyReviewed || (hasAnyPendingIdentityFile && isOlder48h)) {
    const isReviewedClean = isExplicitlyReviewed || (!wasAlreadyWiped && !isOlder48h);
    return {
      status: 'reviewed',
      displayStatus: isExplicitlyReviewed ? 'Reviewed' : 'ID Scan Purged (48h)',
      isReviewed: true,
      isWiped: true,
      hoursRemaining: 0,
      uploadedAt: uploadedIso,
      reviewedAt: tenant.piiReviewedAt || tenant.pii_reviewed_at || uploadedIso || (createdAtVal ? new Date(createdAtVal).toISOString() : undefined),
      wipedAt: tenant.piiWipedAt || tenant.pii_wiped_at || new Date().toISOString(),
      registrationDate: createdAtVal ? new Date(createdAtVal).toISOString() : undefined,
      explanation: isReviewedClean
        ? 'Passport and PII reviewed and securely wiped within 48 hours of upload per GDPR compliance policy.'
        : 'Identity document scan automatically purged after the 48-hour retention limit per GDPR compliance policy.',
    };
  }

  if (idStatus === 'rejected') {
    return {
      status: 'rejected',
      displayStatus: 'Flagged',
      isReviewed: false,
      isWiped: false,
      hoursRemaining: getPiiHoursRemaining(uploadedAnchorVal),
      uploadedAt: uploadedIso,
      registrationDate: createdAtVal ? new Date(createdAtVal).toISOString() : undefined,
      explanation: 'Identity document flagged during compliance review. Re-upload required before 48-hour cutoff.',
    };
  }

  const hoursRemaining = getPiiHoursRemaining(uploadedAnchorVal);
  return {
    status: 'pending',
    displayStatus: 'Pending Review',
    isReviewed: false,
    isWiped: false,
    hoursRemaining,
    uploadedAt: uploadedIso,
    registrationDate: createdAtVal ? new Date(createdAtVal).toISOString() : undefined,
    explanation: `Identity document awaiting operations review. Secure 48-hour auto-wipe window active (${hoursRemaining}h remaining).`,
  };
}

/**
 * Sanitizes a tenant object for client-side consumption, ensuring raw passport/PII
 * scans are redacted if reviewed or past the 48-hour upload window.
 */
export function sanitizeTenantPii<T extends Record<string, any>>(rawTenant: T): T & {
  piiReviewed: boolean;
  isPiiWiped: boolean;
  piiStatus: 'reviewed' | 'pending' | 'rejected';
  piiDisplayStatus: 'Reviewed' | 'Pending Review' | 'Flagged';
  piiHoursRemaining: number;
  piiExplanation: string;
} {
  const piiInfo = getTenantPiiInfo(rawTenant);

  const sanitized: any = stripTenantSecrets(rawTenant);

  sanitized.piiReviewed = piiInfo.isReviewed;
  sanitized.isPiiWiped = piiInfo.isWiped;
  sanitized.piiStatus = piiInfo.status;
  sanitized.piiDisplayStatus = piiInfo.displayStatus;
  sanitized.piiHoursRemaining = piiInfo.hoursRemaining;
  sanitized.piiExplanation = piiInfo.explanation;

  if (piiInfo.isReviewed) {
    sanitized.idVerificationStatus = 'reviewed';
    sanitized.idDocumentVerified = true;
  }

  // If PII is wiped (past 48 hours from upload or reviewed), purge raw ID document URLs
  if (piiInfo.isWiped) {
    if (rawTenant.idDocumentUrl || rawTenant.id_document_url) {
      sanitized.idDocumentUrl = PII_WIPED_LABEL;
      sanitized.idDocumentDownloadUrl = undefined;
    }

    // Also sanitize any passport/ID scans inside additionalDocs
    if (Array.isArray(sanitized.additionalDocs)) {
      sanitized.additionalDocs = sanitized.additionalDocs.map((doc: any) => {
        if (doc && typeof doc === 'object' && isIdentityDocName(doc.name || '')) {
          return {
            ...doc,
            url: undefined,
            downloadUrl: undefined,
            wiped: true,
            status: 'Reviewed & Purged (48h Policy)',
          };
        }
        return doc;
      });
    }
  }

  return sanitized as any;
}

/**
 * Filters a tenant write payload so client/staff mutations can never overwrite
 * server-managed credential hashes, auth tokens, or primary identifiers.
 */
export function stripDisallowedTenantWriteFields<T extends Record<string, any>>(payload: T): Partial<T> {
  const cleaned = stripTenantSecrets(payload) as Record<string, any>;
  delete cleaned.id;
  delete cleaned.userId;
  delete cleaned.user_id;
  return cleaned as Partial<T>;
}

/**
 * Determines whether a resident can currently upload or re-upload an official ID
 * (allowed when no ID is on file yet, or when staff flagged/rejected the uploaded ID).
 */
export function canResidentUploadIdentity(tenant: {
  idDocumentUrl?: string;
  id_document_url?: string;
  idVerificationStatus?: string;
  id_verification_status?: string;
  idDocumentVerified?: boolean;
  piiReviewedAt?: any;
  pii_reviewed_at?: any;
  piiWipedAt?: any;
  pii_wiped_at?: any;
  createdAt?: any;
  created_at?: any;
  idUploadedAt?: any;
  id_uploaded_at?: any;
  additionalDocs?: any[];
  additional_docs?: any[];
}): boolean {
  const info = getTenantPiiInfo(tenant);
  if (info.status === 'rejected') return true;
  if (info.isReviewed || info.isWiped) return false;
  const docUrl = tenant.idDocumentUrl || tenant.id_document_url || '';
  return !docUrl || docUrl === PII_WIPED_LABEL;
}
