/**
 * Formats any ID string for display in the UI.
 * - UUID format (e.g. "3e4f5a6b-7c8d-..."): shows "#" + first 6 chars uppercased
 * - Prefixed format (e.g. "TEN-123", "INV-5001"): shows as-is (already short)
 * - Other (long random string): shows "#" + first 8 chars
 */
export function formatId(id: string): string {
  if (!id) return '—';

  // UUID: 8-4-4-4-12 hex groups separated by hyphens
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidPattern.test(id)) {
    return '#' + id.replace(/-/g, '').slice(0, 6).toUpperCase();
  }

  // Already a short/prefixed ID like "TEN-123", "INV-5001", "LOG-456"
  if (id.length <= 12) {
    return id;
  }

  // Fallback: truncate with hash prefix
  return '#' + id.slice(0, 8).toUpperCase();
}

/**
 * Extracts a clean, human-readable filename from a Cloudinary proxy URL
 * (`/api/docs/file?publicId=...&name=...`), raw URL, or plain filename.
 */
export function extractDocumentFileName(urlOrPath?: string | null, fallback = 'Document'): string {
  if (!urlOrPath || typeof urlOrPath !== 'string') return fallback;
  const trimmed = urlOrPath.trim();
  if (!trimmed || trimmed === '[WIPED_48H_COMPLIANCE]') return fallback;

  if (trimmed.includes('/api/docs/file')) {
    try {
      const parsed = new URL(trimmed, 'http://localhost');
      const explicitName = parsed.searchParams.get('name');
      if (explicitName && explicitName.trim()) {
        return decodeURIComponent(explicitName).replace(/^\d+-/, '').trim() || fallback;
      }
      const publicId = parsed.searchParams.get('publicId');
      if (publicId) {
        const decodedId = decodeURIComponent(publicId);
        const leaf = decodedId.split('/').pop() || decodedId;
        return leaf.replace(/^\d+-/, '').trim() || fallback;
      }
    } catch {}
  }

  if (trimmed.startsWith('data:')) return fallback;

  const withoutQuery = trimmed.split('?')[0];
  const segment = withoutQuery.split('/').pop() || trimmed;
  try {
    return decodeURIComponent(segment).replace(/^\d+-/, '').trim() || fallback;
  } catch {
    return segment.replace(/^\d+-/, '').trim() || fallback;
  }
}

/**
 * Normalizes a room/suite input before persistence by stripping redundant prefixes ("Suite 213" -> "213").
 */
export function normalizeRoomInput(roomNumber?: string | null): string {
  if (!roomNumber || typeof roomNumber !== 'string') return '';
  const cleaned = roomNumber.trim().replace(/^(?:suite|room|apt\.?|unit)\s+/i, '').trim();
  if (!cleaned || /^awaiting assignment$/i.test(cleaned)) return '';
  return cleaned;
}

/**
 * Formats a unit/suite label consistently without doubling prefixes (e.g. never "Suite Suite 213").
 */
export function formatSuiteLabel(roomNumber?: string | null): string {
  const normalized = normalizeRoomInput(roomNumber);
  if (!normalized) return 'Awaiting Assignment';
  return `Suite ${normalized}`;
}

/**
 * Standard monthly base rent by unit category when no explicit custom rent is provided.
 */
export function getDefaultMonthlyRentForPropertyType(propertyType?: string | null): number {
  const pt = (propertyType || '').toLowerCase();
  if (pt.includes('1br') || pt.includes('44m') || pt.includes('1-bedroom') || pt.includes('one bedroom')) {
    return 1500;
  }
  return 1200;
}

/**
 * Resolves a human-readable invoice number consistently across billing tables,
 * tenant history, reminders, emails, and CSV exports.
 */
export function resolveInvoiceDisplayNumber(inv: {
  id?: string;
  invoiceNumber?: string | null;
  notes?: string | null;
  description?: string | null;
}): string {
  if (inv.invoiceNumber && String(inv.invoiceNumber).trim()) {
    return String(inv.invoiceNumber).trim();
  }
  const invNoMatch = inv.notes?.match(/Invoice No:\s*([^\s|;]+)/i);
  if (invNoMatch?.[1]) {
    return invNoMatch[1].trim();
  }
  const descMatch = inv.description?.match(/Invoice\s+(SR[A-Za-z0-9-]+|INV-[A-Za-z0-9-]+)/i);
  if (descMatch?.[1]) {
    return descMatch[1].trim();
  }
  if (inv.id && /^(?:SR|INV-|RNT-)/i.test(inv.id)) {
    return inv.id;
  }
  return inv.id ? formatId(inv.id) : '—';
}
