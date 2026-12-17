import { describe, it, expect } from 'vitest';
import {
  PII_RETENTION_HOURS,
  PII_WIPED_LABEL,
  canResidentUploadIdentity,
  getPiiHoursRemaining,
  getTenantPiiInfo,
  hasRealIdentityDocument,
  isIdentityDocName,
  isOwnedResidentIdentityUrl,
  isPiiOlderThan48Hours,
  sanitizeTenantPii,
} from '../lib/pii.ts';

const hoursAgoIso = (hours: number) =>
  new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

describe('48-Hour PII Retention Based on Upload Time', () => {
  it('does not start the 48h countdown or wipe when account is old but no ID is uploaded', () => {
    const info = getTenantPiiInfo({
      createdAt: hoursAgoIso(120), // created 5 days ago
      idDocumentUrl: '',
    });

    expect(info.isReviewed).toBe(false);
    expect(info.isWiped).toBe(false);
    expect(info.status).toBe('pending');
    expect(info.hoursRemaining).toBe(PII_RETENTION_HOURS);
    expect(info.uploadedAt).toBeUndefined();
  });

  it('keeps an ID uploaded 1 hour ago even when account was created 5 days ago', () => {
    const uploadedAt = hoursAgoIso(1);
    const sanitized = sanitizeTenantPii({
      id: 't-recent-upload',
      createdAt: hoursAgoIso(120),
      idUploadedAt: uploadedAt,
      idDocumentUrl: '/api/docs/file?publicId=tenants/passport-1&type=raw',
      idDocumentDownloadUrl: '/api/docs/file?publicId=tenants/passport-1&type=raw&download=1',
      idVerificationStatus: 'pending',
    });

    expect(sanitized.isPiiWiped).toBe(false);
    expect(sanitized.piiReviewed).toBe(false);
    expect(sanitized.piiStatus).toBe('pending');
    expect(sanitized.piiHoursRemaining).toBeGreaterThanOrEqual(46);
    expect(sanitized.piiHoursRemaining).toBeLessThanOrEqual(47);
    expect(sanitized.idDocumentUrl).toBe('/api/docs/file?publicId=tenants/passport-1&type=raw');
    expect(sanitized.idDocumentDownloadUrl).toBe(
      '/api/docs/file?publicId=tenants/passport-1&type=raw&download=1'
    );
  });

  it('wipes and marks reviewed once 48 hours elapse after idUploadedAt', () => {
    const sanitized = sanitizeTenantPii({
      id: 't-expired-upload',
      createdAt: hoursAgoIso(200),
      idUploadedAt: hoursAgoIso(49),
      idDocumentUrl: '/api/docs/file?publicId=tenants/passport-2&type=raw',
      idDocumentDownloadUrl: '/api/docs/file?publicId=tenants/passport-2&type=raw&download=1',
      idVerificationStatus: 'pending',
    });

    expect(sanitized.isPiiWiped).toBe(true);
    expect(sanitized.piiReviewed).toBe(true);
    expect(sanitized.piiStatus).toBe('reviewed');
    expect(sanitized.piiHoursRemaining).toBe(0);
    expect(sanitized.idDocumentUrl).toBe(PII_WIPED_LABEL);
    expect(sanitized.idDocumentDownloadUrl).toBeUndefined();
  });

  it('falls back to createdAt for legacy rows that have an ID but no idUploadedAt', () => {
    const sanitized = sanitizeTenantPii({
      id: 't-legacy',
      createdAt: hoursAgoIso(72),
      idDocumentUrl: '/api/docs/file?publicId=tenants/legacy-id&type=raw',
      idVerificationStatus: 'pending',
    });

    expect(sanitized.isPiiWiped).toBe(true);
    expect(sanitized.piiReviewed).toBe(true);
    expect(sanitized.piiHoursRemaining).toBe(0);
    expect(sanitized.idDocumentUrl).toBe(PII_WIPED_LABEL);
  });

  it('uses uploadedAtIso on identity docs inside additionalDocs before wiping', () => {
    const freshAdditional = sanitizeTenantPii({
      id: 't-add-fresh',
      createdAt: hoursAgoIso(150),
      additionalDocs: [
        {
          name: 'passport_front.pdf',
          uploadedAt: '12/09/2026',
          uploadedAtIso: hoursAgoIso(2),
          url: '/api/docs/file?publicId=tenants/add-fresh',
        },
      ],
    });

    expect(freshAdditional.isPiiWiped).toBe(false);
    expect(freshAdditional.piiHoursRemaining).toBeGreaterThanOrEqual(45);
    expect(freshAdditional.additionalDocs[0].url).toBe('/api/docs/file?publicId=tenants/add-fresh');
    expect(freshAdditional.additionalDocs[0].wiped).toBeUndefined();

    const expiredAdditional = sanitizeTenantPii({
      id: 't-add-expired',
      createdAt: hoursAgoIso(150),
      additionalDocs: [
        {
          name: 'personalausweis_scan.jpg',
          uploadedAt: '12/07/2026',
          uploadedAtIso: hoursAgoIso(49),
          url: '/api/docs/file?publicId=tenants/add-expired',
        },
      ],
    });

    expect(expiredAdditional.isPiiWiped).toBe(true);
    expect(expiredAdditional.piiHoursRemaining).toBe(0);
    expect(expiredAdditional.additionalDocs[0].url).toBeUndefined();
    expect(expiredAdditional.additionalDocs[0].wiped).toBe(true);
  });

  it('ignores non-identity documents in additionalDocs when tracking the 48h ID timer', () => {
    const info = getTenantPiiInfo({
      createdAt: hoursAgoIso(150),
      additionalDocs: [
        {
          name: 'Signed_Lease_Agreement.pdf',
          uploadedAtIso: hoursAgoIso(72),
          url: '/api/docs/file?publicId=tenants/lease',
        },
      ],
    });

    expect(info.isWiped).toBe(false);
    expect(info.isReviewed).toBe(false);
    expect(info.hoursRemaining).toBe(PII_RETENTION_HOURS);
  });

  it('computes helper timestamps and identity filename detection accurately', () => {
    expect(isPiiOlderThan48Hours(hoursAgoIso(47.5))).toBe(false);
    expect(isPiiOlderThan48Hours(hoursAgoIso(48.1))).toBe(true);
    expect(getPiiHoursRemaining(hoursAgoIso(10))).toBe(38);
    expect(getPiiHoursRemaining(hoursAgoIso(50))).toBe(0);

    expect(isIdentityDocName('Reisepass_Max.pdf')).toBe(true);
    expect(isIdentityDocName('Signed_Contract.pdf')).toBe(false);
  });

  it('allows resident upload only when ID is missing or flagged, not while under review or wiped', () => {
    expect(
      canResidentUploadIdentity({
        idDocumentUrl: '',
        idVerificationStatus: 'pending',
      })
    ).toBe(true);

    expect(
      canResidentUploadIdentity({
        idDocumentUrl: '/api/docs/file?publicId=seven-rocks%2Ftenant-docs%2Fidentity%2Fu1%2Fpass.pdf',
        idUploadedAt: hoursAgoIso(2),
        idVerificationStatus: 'pending',
      })
    ).toBe(false);

    expect(
      canResidentUploadIdentity({
        idDocumentUrl: '/api/docs/file?publicId=seven-rocks%2Ftenant-docs%2Fidentity%2Fu1%2Fpass.pdf',
        idUploadedAt: hoursAgoIso(2),
        idVerificationStatus: 'rejected',
      })
    ).toBe(true);

    expect(
      canResidentUploadIdentity({
        idDocumentUrl: PII_WIPED_LABEL,
        idVerificationStatus: 'reviewed',
      })
    ).toBe(false);
  });

  it('scopes resident-uploaded identity URLs strictly to the caller session folder', () => {
    const valid =
      '/api/docs/file?publicId=seven-rocks%2Ftenant-docs%2Fidentity%2Fuser-abc-1%2F170000-passport.pdf&name=passport.pdf&mode=inline';
    expect(isOwnedResidentIdentityUrl(valid, 'user-abc-1')).toBe(true);
    expect(isOwnedResidentIdentityUrl(valid, 'other-user')).toBe(false);
    expect(
      isOwnedResidentIdentityUrl('https://evil.example/passport.pdf', 'user-abc-1')
    ).toBe(false);
    expect(
      isOwnedResidentIdentityUrl(
        '/api/docs/file?publicId=seven-rocks%2Ftenant-docs%2Fidentity%2Fuser-abc-1%2F..%2Fother.pdf',
        'user-abc-1'
      )
    ).toBe(false);
  });

  it('ignores empty or wiped tombstones when checking for real uploaded identity files', () => {
    expect(hasRealIdentityDocument('')).toBe(false);
    expect(hasRealIdentityDocument('   ')).toBe(false);
    expect(hasRealIdentityDocument(null)).toBe(false);
    expect(hasRealIdentityDocument(undefined)).toBe(false);
    expect(hasRealIdentityDocument(PII_WIPED_LABEL)).toBe(false);
    expect(
      hasRealIdentityDocument('/api/docs/file?publicId=seven-rocks%2Ftenant-docs%2Fidentity%2Fu1%2Fid.pdf')
    ).toBe(true);
  });
});
