import { describe, it, expect } from 'vitest';
import {
  addLeaseMonths,
  calculateLeaseMonths,
  formatDisplayDate,
  isValidIsoDateString,
  normalizeTenantDatePayload,
} from '../lib/dates.ts';
import {
  extractDocumentFileName,
  formatSuiteLabel,
  getDefaultMonthlyRentForPropertyType,
  normalizeRoomInput,
  resolveInvoiceDisplayNumber,
} from '../lib/formatId.ts';
import {
  stripDisallowedTenantWriteFields,
  stripTenantSecrets,
  sanitizeTenantPii,
  PII_WIPED_LABEL,
} from '../lib/pii.ts';

describe('Audit Fix Verification Suite', () => {
  describe('Date Arithmetic & Lease Duration Precision (lib/dates.ts)', () => {
    it('adds lease months using pure calendar dates without UTC day shift', () => {
      expect(addLeaseMonths('2026-01-01', 6)).toBe('2026-07-01');
      expect(addLeaseMonths('2026-01-31', 1)).toBe('2026-02-28');
      expect(addLeaseMonths('2024-01-31', 1)).toBe('2024-02-29'); // leap year
      expect(addLeaseMonths('2026-10-15', 3)).toBe('2027-01-15');
    });

    it('computes 1-decimal lease month durations without rounding 5.6 up to 6', () => {
      expect(calculateLeaseMonths('2026-01-01', '2026-07-01')).toBe(6);
      expect(calculateLeaseMonths('2026-01-14', '2026-07-01')).toBeLessThan(6);
      expect(calculateLeaseMonths('2026-01-14', '2026-07-01')).toBeCloseTo(5.5, 1);
    });

    it('validates ISO dates and formats human-readable display dates consistently', () => {
      expect(isValidIsoDateString('2026-11-30')).toBe(true);
      expect(isValidIsoDateString('2026-02-30')).toBe(false);
      expect(isValidIsoDateString('invalid')).toBe(false);
      expect(formatDisplayDate('2026-07-01')).toBeTruthy();
      expect(formatDisplayDate('')).toBe('—');
    });

    it('normalizes nullable lease dates and timestamp strings cleanly without crashing Postgres updates', () => {
      const patchPayload: Record<string, any> = {
        leaseStart: '',
        leaseEnd: '2027-02-28T00:00:00.000Z',
        checkedOutAt: '   ',
        scheduledDataPurgeDate: null,
        dataPurgedAt: '',
        piiWipedAt: '2026-12-17T10:00:00.000Z',
      };

      const res = normalizeTenantDatePayload(patchPayload);
      expect(res.ok).toBe(true);
      expect(patchPayload.leaseStart).toBeNull();
      expect(patchPayload.leaseEnd).toBe('2027-02-28');
      expect(patchPayload.checkedOutAt).toBeNull();
      expect(patchPayload.scheduledDataPurgeDate).toBeNull();
      expect(patchPayload.dataPurgedAt).toBeNull();
      expect(patchPayload.piiWipedAt).toBeInstanceOf(Date);

      // Omitted date keys remain omitted on partial updates
      const partial: Record<string, any> = { leaseEnd: '2027-05-01' };
      expect(normalizeTenantDatePayload(partial).ok).toBe(true);
      expect('leaseStart' in partial).toBe(false);

      // Invalid ISO dates return a structured error rather than hitting Postgres with 500
      const invalidPayload: Record<string, any> = { leaseStart: '2026-02-30' };
      const invalidRes = normalizeTenantDatePayload(invalidPayload);
      expect(invalidRes.ok).toBe(false);
      expect(invalidRes.error).toContain('leaseStart');
    });
  });

  describe('Suite Labels, Document Filenames, Invoice Numbers & Rent Defaults (lib/formatId.ts)', () => {
    it('prevents double "Suite Suite" labels and normalizes room inputs', () => {
      expect(normalizeRoomInput('Suite 312')).toBe('312');
      expect(normalizeRoomInput('312')).toBe('312');
      expect(formatSuiteLabel('Suite 312')).toBe('Suite 312');
      expect(formatSuiteLabel('312')).toBe('Suite 312');
      expect(formatSuiteLabel('')).toBe('Awaiting Assignment');
    });

    it('extracts clean document filenames from proxy URLs and paths', () => {
      expect(
        extractDocumentFileName(
          '/api/docs/file?publicId=seven-rocks%2Ftenant-docs%2Fpassport.pdf&name=Passport_Jane.pdf&mode=inline'
        )
      ).toBe('Passport_Jane.pdf');
      expect(extractDocumentFileName('/uploads/1700000000-lease_contract.pdf')).toBe('lease_contract.pdf');
    });

    it('resolves authoritative invoice numbers before UUID fallback', () => {
      expect(
        resolveInvoiceDisplayNumber({
          id: '12345678-aaaa-bbbb-cccc-1234567890ab',
          invoiceNumber: 'SR20261001',
          notes: 'Invoice No: SR20260999',
        })
      ).toBe('SR20261001');

      expect(
        resolveInvoiceDisplayNumber({
          id: '12345678-aaaa-bbbb-cccc-1234567890ab',
          notes: 'Invoice No: SR20260999 | Generated internally',
        })
      ).toBe('SR20260999');

      expect(
        resolveInvoiceDisplayNumber({
          id: 'SR20260500',
        })
      ).toBe('SR20260500');
    });

    it('derives default monthly rent from propertyType cleanly', () => {
      expect(getDefaultMonthlyRentForPropertyType('1BR Suite 44m2')).toBe(1500);
      expect(getDefaultMonthlyRentForPropertyType('Standard Studio 33m2')).toBe(1200);
      expect(getDefaultMonthlyRentForPropertyType('Small Studio 29m2')).toBe(1200);
    });
  });

  describe('Secret Stripping & PII Redaction (lib/pii.ts)', () => {
    it('strips all password hashes and security tokens in both camelCase and snake_case', () => {
      const stripped = stripTenantSecrets({
        id: 't-1',
        fullName: 'Jane Doe',
        passwordHash: 'hash',
        password_hash: 'hash2',
        onboardingToken: 'tok1',
        onboarding_token: 'tok2',
        onboardingTokenExpiresAt: '2026-12-01',
        resetPasswordToken: 'rt1',
        reset_password_token: 'rt2',
        retentionPreferenceToken: 'ret1',
        retention_preference_token: 'ret2',
      });

      expect(stripped.fullName).toBe('Jane Doe');
      expect(stripped.passwordHash).toBeUndefined();
      expect(stripped.password_hash).toBeUndefined();
      expect(stripped.onboardingToken).toBeUndefined();
      expect(stripped.onboarding_token).toBeUndefined();
      expect(stripped.resetPasswordToken).toBeUndefined();
      expect(stripped.reset_password_token).toBeUndefined();
      expect(stripped.retentionPreferenceToken).toBeUndefined();
      expect(stripped.retention_preference_token).toBeUndefined();
    });

    it('strips disallowed tenant write fields and sanitizes secrets inside sanitizeTenantPii', () => {
      const writeClean = stripDisallowedTenantWriteFields({
        fullName: 'Jane Doe',
        passwordHash: 'evil',
        onboardingToken: 'evil',
        retentionPreferenceToken: 'evil',
      });
      expect(writeClean.fullName).toBe('Jane Doe');
      expect(writeClean.passwordHash).toBeUndefined();
      expect(writeClean.onboardingToken).toBeUndefined();
      expect(writeClean.retentionPreferenceToken).toBeUndefined();

      const sanitized = sanitizeTenantPii({
        id: 't-2',
        idDocumentUrl: PII_WIPED_LABEL,
        passwordHash: 'secret-hash',
        retentionPreferenceToken: 'secret-token',
      });
      expect(sanitized.passwordHash).toBeUndefined();
      expect(sanitized.retentionPreferenceToken).toBeUndefined();
      expect(sanitized.isPiiWiped).toBe(true);
    });
  });
});
