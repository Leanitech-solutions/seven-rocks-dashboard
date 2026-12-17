/**
 * Canonical lease and date math helpers shared across portal, staff verification,
 * extension workflows, and PDF document generation.
 */

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidIsoDateString(value?: string | null): boolean {
  if (!value || typeof value !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return false;
  const [y, m, d] = value.trim().split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Adds N calendar months to an ISO YYYY-MM-DD date string without timezone shift
 * and clamps the day to the last day of the target month (e.g. Jan 31 + 1m -> Feb 28/29).
 */
export function addLeaseMonths(startDateStr: string, months: number): string {
  const trimmed = (startDateStr || '').trim();
  const baseDatePart = trimmed.includes('T') ? trimmed.split('T')[0] : trimmed;
  const parts = baseDatePart.split('-').map(Number);

  let y: number;
  let m: number;
  let d: number;
  if (parts.length === 3 && !parts.some(isNaN)) {
    [y, m, d] = parts;
  } else {
    const fallback = getTodayIsoDate().split('-').map(Number);
    [y, m, d] = fallback;
  }

  const totalMonths = y * 12 + (m - 1) + Math.trunc(months);
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthZeroIndexed = ((totalMonths % 12) + 12) % 12;
  const maxDaysInTargetMonth = new Date(Date.UTC(targetYear, targetMonthZeroIndexed + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDaysInTargetMonth);

  return `${targetYear}-${String(targetMonthZeroIndexed + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Calculates lease length in months rounded to 1 decimal place (e.g. 5.6 instead of
 * misleadingly rounding 12 Nov - 30 Apr up to 6 months). Exact calendar month multiples
 * return clean integers (e.g. 6).
 */
export function calculateLeaseMonths(startDateStr?: string | null, endDateStr?: string | null): number {
  if (!startDateStr || !endDateStr) return 0;
  const start = new Date(`${String(startDateStr).split('T')[0]}T00:00:00Z`);
  const end = new Date(`${String(endDateStr).split('T')[0]}T00:00:00Z`);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) return 0;

  const startY = start.getUTCFullYear();
  const startM = start.getUTCMonth();
  const startD = start.getUTCDate();
  const endY = end.getUTCFullYear();
  const endM = end.getUTCMonth();
  const endD = end.getUTCDate();

  const wholeMonthDiff = (endY - startY) * 12 + (endM - startM);
  if (wholeMonthDiff > 0 && addLeaseMonths(startDateStr, wholeMonthDiff) === String(endDateStr).split('T')[0]) {
    return wholeMonthDiff;
  }

  const diffDays = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
  const rawMonths = diffDays / 30.4375;
  return Math.max(0.1, Number(rawMonths.toFixed(1)));
}

export function formatDisplayDate(value?: string | Date | null): string {
  if (!value) return '—';
  const dt = value instanceof Date ? value : new Date(value);
  if (isNaN(dt.getTime())) {
    return typeof value === 'string' ? value : '—';
  }
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const TENANT_DATE_COLUMNS = ['leaseStart', 'leaseEnd'] as const;
const TENANT_TIMESTAMP_COLUMNS = [
  'checkedOutAt',
  'scheduledDataPurgeDate',
  'dataPurgedAt',
  'piiReviewedAt',
  'piiWipedAt',
  'idUploadedAt',
] as const;

/**
 * Normalizes tenant PG date (`YYYY-MM-DD`) and timestamp inputs so blank strings (`""`)
 * become `null` instead of triggering Postgres syntax errors on Drizzle updates.
 */
export function normalizeTenantDatePayload(
  data: Record<string, any>
): { ok: boolean; error?: string } {
  for (const col of TENANT_DATE_COLUMNS) {
    if (!(col in data)) continue;
    const raw = data[col];
    if (raw === undefined) {
      delete data[col];
      continue;
    }
    if (raw === null || (typeof raw === 'string' && !raw.trim())) {
      data[col] = null;
      continue;
    }
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      const normalized = /^\d{4}-\d{2}-\d{2}/.test(trimmed) ? trimmed.slice(0, 10) : trimmed;
      if (!isValidIsoDateString(normalized)) {
        return { ok: false, error: `Invalid ${col} format (expected YYYY-MM-DD)` };
      }
      data[col] = normalized;
    }
  }

  for (const col of TENANT_TIMESTAMP_COLUMNS) {
    if (!(col in data)) continue;
    const raw = data[col];
    if (raw === undefined) {
      delete data[col];
      continue;
    }
    if (raw === null || (typeof raw === 'string' && !raw.trim())) {
      data[col] = null;
      continue;
    }
    if (typeof raw === 'string') {
      const parsed = new Date(raw);
      if (Number.isNaN(parsed.getTime())) {
        return { ok: false, error: `Invalid ${col} timestamp` };
      }
      data[col] = parsed;
    }
  }

  return { ok: true };
}
