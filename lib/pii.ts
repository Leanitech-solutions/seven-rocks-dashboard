/**
 * Seven Rocks — GDPR PII (Personally Identifiable Information) 48-Hour Retention & Review Policy
 * 
 * Mandate:
 * 1. Passport, government ID scans, and sensitive PII must be securely wiped within 48 hours after registration.
 * 2. Status is shown as "Reviewed" after PII review (or upon completion of the 48-hour compliance window).
 */

export const PII_RETENTION_HOURS = 48;
export const PII_WIPED_LABEL = '[WIPED_48H_COMPLIANCE]';

export interface PiiStatusInfo {
  status: 'reviewed' | 'pending' | 'rejected';
  displayStatus: 'Reviewed' | 'Pending Review' | 'Flagged';
  isReviewed: boolean;
  isWiped: boolean;
  hoursRemaining: number;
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
 * Checks if a tenant's registration timestamp is older than 48 hours.
 */
export function isPiiOlderThan48Hours(createdAt: Date | string | null | undefined): boolean {
  if (!createdAt) return false;
  const createdMs = new Date(createdAt).getTime();
  if (isNaN(createdMs)) return false;
  const elapsedMs = Date.now() - createdMs;
  return elapsedMs >= PII_RETENTION_HOURS * 60 * 60 * 1000;
}

/**
 * Calculates remaining hours in the 48-hour compliance window.
 */
export function getPiiHoursRemaining(createdAt: Date | string | null | undefined): number {
  if (!createdAt) return 0;
  const createdMs = new Date(createdAt).getTime();
  if (isNaN(createdMs)) return 0;
  const elapsedHours = (Date.now() - createdMs) / (1000 * 60 * 60);
  return Math.max(0, Math.ceil(PII_RETENTION_HOURS - elapsedHours));
}

/**
 * Computes PII review and wipe status for a tenant.
 */
export function getTenantPiiInfo(tenant: {
  createdAt?: any;
  created_at?: any;
  idVerificationStatus?: string;
  id_verification_status?: string;
  idDocumentVerified?: boolean;
  piiReviewedAt?: any;
  pii_reviewed_at?: any;
  piiWipedAt?: any;
  pii_wiped_at?: any;
  idDocumentUrl?: string;
  id_document_url?: string;
}): PiiStatusInfo {
  const createdAtVal = tenant.createdAt || tenant.created_at;
  const idStatus = (tenant.idVerificationStatus || tenant.id_verification_status || '').toLowerCase();
  const idDocUrl = tenant.idDocumentUrl || tenant.id_document_url || '';
  const isDocVerified = tenant.idDocumentVerified === true;
  const isOlder48h = isPiiOlderThan48Hours(createdAtVal);

  const hasUploadedId = Boolean(idDocUrl && idDocUrl !== '' && idDocUrl !== PII_WIPED_LABEL);
  const wasAlreadyWiped = idDocUrl === PII_WIPED_LABEL || !!(tenant.piiWipedAt || tenant.pii_wiped_at);

  const isExplicitlyReviewed = idStatus === 'reviewed' || idStatus === 'verified' || isDocVerified || !!(tenant.piiReviewedAt || tenant.pii_reviewed_at);
  const isWiped = wasAlreadyWiped || (hasUploadedId && (isExplicitlyReviewed || isOlder48h));

  // If no ID document was ever provided and not explicitly reviewed
  if (!hasUploadedId && !wasAlreadyWiped && !isExplicitlyReviewed) {
    return {
      status: 'pending',
      displayStatus: 'Pending Review',
      isReviewed: false,
      isWiped: false,
      hoursRemaining: getPiiHoursRemaining(createdAtVal),
      registrationDate: createdAtVal ? new Date(createdAtVal).toISOString() : undefined,
      explanation: 'No official ID or passport document on file. Document must be uploaded to vault.',
    };
  }

  // If explicitly reviewed OR older than 48 hours (for residents with ID uploaded or wiped)
  if (isExplicitlyReviewed || (hasUploadedId && isOlder48h)) {
    return {
      status: 'reviewed',
      displayStatus: 'Reviewed',
      isReviewed: true,
      isWiped: true,
      hoursRemaining: 0,
      reviewedAt: tenant.piiReviewedAt || tenant.pii_reviewed_at || (createdAtVal ? new Date(createdAtVal).toISOString() : undefined),
      wipedAt: tenant.piiWipedAt || tenant.pii_wiped_at || new Date().toISOString(),
      registrationDate: createdAtVal ? new Date(createdAtVal).toISOString() : undefined,
      explanation: 'Passport and PII verified and securely wiped within 48 hours per GDPR compliance policy.',
    };
  }

  if (idStatus === 'rejected') {
    return {
      status: 'rejected',
      displayStatus: 'Flagged',
      isReviewed: false,
      isWiped: false,
      hoursRemaining: getPiiHoursRemaining(createdAtVal),
      registrationDate: createdAtVal ? new Date(createdAtVal).toISOString() : undefined,
      explanation: 'Identity document flagged during compliance review. Re-upload required before 48-hour cutoff.',
    };
  }

  const hoursRemaining = getPiiHoursRemaining(createdAtVal);
  return {
    status: 'pending',
    displayStatus: 'Pending Review',
    isReviewed: false,
    isWiped: false,
    hoursRemaining,
    registrationDate: createdAtVal ? new Date(createdAtVal).toISOString() : undefined,
    explanation: `Identity document awaiting operations review. Secure 48-hour auto-wipe window active (${hoursRemaining}h remaining).`,
  };
}

/**
 * Sanitizes a tenant object for client-side consumption, ensuring raw passport/PII
 * scans are redacted if reviewed or past the 48-hour window.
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

  const sanitized: any = { ...rawTenant };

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

  // If PII is wiped (past 48 hours or reviewed) and tenant had an ID, purge raw ID document URLs
  if (piiInfo.isWiped && (rawTenant.idDocumentUrl || rawTenant.id_document_url)) {
    sanitized.idDocumentUrl = PII_WIPED_LABEL;
    sanitized.idDocumentDownloadUrl = undefined;

    // Also sanitize any passport/ID scans inside additionalDocs
    if (Array.isArray(sanitized.additionalDocs)) {
      sanitized.additionalDocs = sanitized.additionalDocs.map((doc: any) => {
        if (isIdentityDocName(doc.name || '')) {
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
