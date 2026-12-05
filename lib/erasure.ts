import path from 'path';
import { v2 as cloudinary } from 'cloudinary';
import { eq, inArray, or, ilike } from 'drizzle-orm';
import { db } from '../server/db';
import {
  activityLogs,
  addOnRequests,
  contractExtensionRequests,
  housekeepingRequests,
  inspections,
  inventoryPhotos,
  invoices,
  maintenanceTickets,
  tenants,
} from '../server/schema';
import { isIdentityDocName, PII_WIPED_LABEL } from './pii';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export interface CloudinaryAssetRef {
  publicId: string;
  resourceTypeHint: 'image' | 'raw';
}

const RAW_EXTENSIONS = new Set(['.pdf', '.doc', '.docx', '.txt', '.csv']);
const GENERIC_NAMES = new Set(['resident', 'tenant', 'admin', 'staff', 'guest', 'user', 'deleted resident']);

function inferResourceType(publicId: string): 'image' | 'raw' {
  const ext = path.extname(publicId.split('?')[0]).toLowerCase();
  return RAW_EXTENSIONS.has(ext) ? 'raw' : 'image';
}

/**
 * Extracts a Cloudinary asset public_id + resource_type hint from:
 * - /api/docs/file?publicId=... proxy URLs
 * - full https://res.cloudinary.com/.../(image|raw)/upload/... URLs
 * - raw publicId strings (e.g. seven-rocks/tenant-docs/...)
 */
export function extractCloudinaryAsset(raw: unknown): CloudinaryAssetRef | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === PII_WIPED_LABEL || trimmed.startsWith('data:')) {
    return null;
  }

  // Proxy URL: /api/docs/file?publicId=...
  if (trimmed.includes('/api/docs/file')) {
    try {
      const parsed = new URL(trimmed, 'http://localhost');
      const pid = parsed.searchParams.get('publicId') || parsed.searchParams.get('id');
      if (!pid || pid.includes('..')) return null;
      return { publicId: pid, resourceTypeHint: inferResourceType(pid) };
    } catch {
      return null;
    }
  }

  // Full Cloudinary URL
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    if (!trimmed.includes('res.cloudinary.com')) return null;
    try {
      const parsed = new URL(trimmed);
      const parts = parsed.pathname.split('/').filter(Boolean);
      const uploadIdx = parts.indexOf('upload');
      if (uploadIdx === -1) return null;

      const resourceSegment = uploadIdx > 0 ? parts[uploadIdx - 1] : 'image';
      const resourceTypeHint: 'image' | 'raw' = resourceSegment === 'raw' ? 'raw' : 'image';

      let remaining = parts.slice(uploadIdx + 1);
      while (remaining.length > 0) {
        const segment = remaining[0];
        if (segment.startsWith('v') && /^\d+$/.test(segment.slice(1))) {
          remaining = remaining.slice(1);
          break;
        }
        if (
          segment.startsWith('fl_') ||
          segment.includes('_') ||
          segment.includes(',') ||
          segment.includes(':')
        ) {
          remaining = remaining.slice(1);
        } else {
          break;
        }
      }
      const publicId = decodeURIComponent(remaining.join('/'));
      if (!publicId || publicId.includes('..')) return null;
      return { publicId, resourceTypeHint };
    } catch {
      return null;
    }
  }

  // Ignore legacy local paths or placeholder tokens
  if (trimmed.startsWith('/') || trimmed.includes('..') || !trimmed.includes('/')) {
    return null;
  }

  return { publicId: trimmed, resourceTypeHint: inferResourceType(trimmed) };
}

function collectRefsFromValue(val: unknown, out: CloudinaryAssetRef[]) {
  if (!val) return;
  if (typeof val === 'string') {
    const parsed = extractCloudinaryAsset(val);
    if (parsed) out.push(parsed);
    return;
  }
  if (Array.isArray(val)) {
    for (const item of val) collectRefsFromValue(item, out);
    return;
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    for (const key of ['publicId', 'url', 'downloadUrl', 'cloudinaryUrl', 'photoUrl']) {
      if (obj[key]) collectRefsFromValue(obj[key], out);
    }
  }
}

async function destroySingleAsset(ref: CloudinaryAssetRef): Promise<boolean> {
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return false;
  }

  const candidates: Array<{ id: string; type: 'image' | 'raw' }> = [
    { id: ref.publicId, type: ref.resourceTypeHint },
    { id: ref.publicId, type: ref.resourceTypeHint === 'image' ? 'raw' : 'image' },
  ];

  // Legacy Cloudinary image URLs may store public_id without file extension
  const ext = path.extname(ref.publicId);
  if (ext) {
    const withoutExt = ref.publicId.slice(0, -ext.length);
    candidates.push({ id: withoutExt, type: ref.resourceTypeHint });
  }

  for (const candidate of candidates) {
    try {
      const res = await cloudinary.uploader.destroy(candidate.id, {
        resource_type: candidate.type,
        invalidate: true,
      });
      if (res?.result === 'ok') {
        return true;
      }
    } catch (err) {
      console.warn(`Cloudinary destroy attempt failed for ${candidate.id} (${candidate.type}):`, err);
    }
  }
  return false;
}

/**
 * Destroys all unique Cloudinary assets referenced by the given URLs/objects/arrays.
 */
export async function destroyCloudinaryAssets(values: unknown[]): Promise<number> {
  const collected: CloudinaryAssetRef[] = [];
  for (const v of values) collectRefsFromValue(v, collected);

  const uniqueMap = new Map<string, CloudinaryAssetRef>();
  for (const ref of collected) {
    if (!uniqueMap.has(ref.publicId)) {
      uniqueMap.set(ref.publicId, ref);
    }
  }

  const results = await Promise.all(Array.from(uniqueMap.values()).map(destroySingleAsset));
  return results.filter(Boolean).length;
}

/**
 * Destroys Cloudinary blobs associated with a tenant's government ID / passport
 * scans (48-hour PII minimization rule) and returns scrubbed additionalDocs.
 */
export async function wipeIdentityAssetsOnly(tenantRow: any): Promise<{
  assetsDestroyed: number;
  sanitizedAdditionalDocs: any[];
}> {
  const refsToDestroy: unknown[] = [tenantRow?.idDocumentUrl, tenantRow?.id_document_url];
  const rawDocs = Array.isArray(tenantRow?.additionalDocs)
    ? tenantRow.additionalDocs
    : Array.isArray(tenantRow?.additional_docs)
    ? tenantRow.additional_docs
    : [];

  const sanitizedAdditionalDocs = rawDocs.map((doc: any) => {
    if (doc && typeof doc === 'object' && isIdentityDocName(doc.name || '')) {
      refsToDestroy.push(doc);
      return {
        ...doc,
        url: undefined,
        downloadUrl: undefined,
        cloudinaryUrl: undefined,
        publicId: undefined,
        wiped: true,
        status: 'Reviewed & Purged (48h Policy)',
      };
    }
    return doc;
  });

  const assetsDestroyed = await destroyCloudinaryAssets(refsToDestroy);
  return { assetsDestroyed, sanitizedAdditionalDocs };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Scrubs references to a deleted/erased resident's name and email from activity logs.
 */
export async function anonymizeTenantActivityLogs(
  fullName?: string | null,
  email?: string | null
): Promise<void> {
  const cleanEmail = email?.trim().toLowerCase() || '';
  const cleanName = fullName?.trim() || '';
  const hasRealEmail = Boolean(cleanEmail && !cleanEmail.endsWith('@anonymized.invalid'));
  const hasRealName = Boolean(cleanName.length >= 3 && !GENERIC_NAMES.has(cleanName.toLowerCase()));

  if (!hasRealEmail && !hasRealName) return;

  const filters = [];
  if (hasRealEmail) {
    filters.push(ilike(activityLogs.user, `%${cleanEmail}%`));
    filters.push(ilike(activityLogs.details, `%${cleanEmail}%`));
  }
  if (hasRealName) {
    filters.push(ilike(activityLogs.user, `%${cleanName}%`));
    filters.push(ilike(activityLogs.details, `%${cleanName}%`));
  }

  const matchingLogs = await db
    .select()
    .from(activityLogs)
    .where(or(...filters));

  const emailRe = hasRealEmail ? new RegExp(escapeRegExp(cleanEmail), 'gi') : null;
  const nameRe = hasRealName ? new RegExp(escapeRegExp(cleanName), 'gi') : null;

  const scrub = (val: string | null): string | null => {
    if (!val) return val;
    let out = val;
    if (emailRe) out = out.replace(emailRe, '[anonymized-email]');
    if (nameRe) out = out.replace(nameRe, '[Anonymized Resident]');
    return out;
  };

  for (const entry of matchingLogs) {
    const newUser = scrub(entry.user) || 'Anonymized Resident';
    const newDetails = scrub(entry.details);
    if (newUser !== entry.user || newDetails !== entry.details) {
      await db
        .update(activityLogs)
        .set({ user: newUser, details: newDetails })
        .where(eq(activityLogs.id, entry.id))
        .catch(() => {});
    }
  }
}

/**
 * Collects all Cloudinary asset references for a tenant and its non-financial children.
 */
async function collectTenantMediaRefs(tenantRow: any): Promise<unknown[]> {
  const refs: unknown[] = [
    tenantRow.idDocumentUrl,
    tenantRow.contractUrl,
    tenantRow.additionalDocs,
    tenantRow.checkInImages,
    tenantRow.checkOutImages,
  ];

  const tickets = await db
    .select({ mediaUrls: maintenanceTickets.mediaUrls })
    .from(maintenanceTickets)
    .where(eq(maintenanceTickets.tenantId, tenantRow.id));
  for (const ticket of tickets) {
    if (ticket.mediaUrls) refs.push(ticket.mediaUrls);
  }

  const inspRows = await db
    .select({ id: inspections.id })
    .from(inspections)
    .where(eq(inspections.tenantId, tenantRow.id));
  if (inspRows.length > 0) {
    const inspIds = inspRows.map((i) => i.id);
    const photos = await db
      .select({ photoUrl: inventoryPhotos.photoUrl })
      .from(inventoryPhotos)
      .where(inArray(inventoryPhotos.inspectionId, inspIds));
    for (const p of photos) {
      if (p.photoUrl) refs.push(p.photoUrl);
    }
  }

  return refs;
}

async function deleteNonFinancialChildren(tenantId: string): Promise<void> {
  const inspRows = await db
    .select({ id: inspections.id })
    .from(inspections)
    .where(eq(inspections.tenantId, tenantId));

  if (inspRows.length > 0) {
    const inspIds = inspRows.map((i) => i.id);
    await db.delete(inventoryPhotos).where(inArray(inventoryPhotos.inspectionId, inspIds)).catch(() => {});
  }

  await db.delete(maintenanceTickets).where(eq(maintenanceTickets.tenantId, tenantId)).catch(() => {});
  await db.delete(housekeepingRequests).where(eq(housekeepingRequests.tenantId, tenantId)).catch(() => {});
  await db.delete(addOnRequests).where(eq(addOnRequests.tenantId, tenantId)).catch(() => {});
  await db.delete(contractExtensionRequests).where(eq(contractExtensionRequests.tenantId, tenantId)).catch(() => {});
  await db.delete(inspections).where(eq(inspections.tenantId, tenantId)).catch(() => {});
}

/**
 * Performs post-checkout GDPR operational erasure (`delete_now` / 30d / 90d TTL):
 * - Destroys all Cloudinary files (IDs, contracts, additional docs, inspection photos, ticket media)
 * - Deletes operational child tables (tickets, housekeeping, add-on requests, extensions, inspections)
 * - Anonymizes the tenant record (clears name, email, phone, passwordHash, tokens)
 * - Preserves statutory accounting invoices intact for Austrian BAO § 132 7-year compliance
 * - Redacts tenant name/email from activity logs
 */
export async function eraseTenantOperationalPiiAndAssets(tenantRow: any): Promise<{
  assetsDestroyed: number;
  updatedTenant: any;
}> {
  const mediaRefs = await collectTenantMediaRefs(tenantRow);
  const assetsDestroyed = await destroyCloudinaryAssets(mediaRefs);

  await deleteNonFinancialChildren(tenantRow.id);

  const now = new Date();
  const anonymizedEmail = `deleted-${tenantRow.id}@anonymized.invalid`;

  const updated = await db
    .update(tenants)
    .set({
      fullName: 'Deleted Resident',
      email: anonymizedEmail,
      phone: '',
      passwordHash: null,
      onboardingToken: null,
      onboardingTokenExpiresAt: null,
      resetPasswordToken: null,
      resetPasswordTokenExpiresAt: null,
      retentionPreferenceToken: null,
      idDocumentUrl: PII_WIPED_LABEL,
      idVerificationStatus: 'reviewed',
      piiWipedAt: tenantRow.piiWipedAt || now,
      contractUrl: null,
      additionalDocs: [],
      checkInImages: [],
      checkOutImages: [],
      inventoryItems: [],
      activeAddOns: [],
      dataPurgedAt: now,
      scheduledDataPurgeDate: tenantRow.scheduledDataPurgeDate || now,
      updatedAt: now,
    })
    .where(eq(tenants.id, tenantRow.id))
    .returning();

  await anonymizeTenantActivityLogs(tenantRow.fullName, tenantRow.email);

  return {
    assetsDestroyed,
    updatedTenant: updated[0] ?? null,
  };
}

/**
 * Staff-triggered tenant deletion (`DELETE /api/tenants/[id]`):
 * - Destroys all Cloudinary files first
 * - Detaches any existing invoices (setting tenantId = null) so ON DELETE CASCADE
 *   never deletes statutory BAO § 132 tax/accounting ledgers
 * - Deletes child operational records and tenant row
 * - Scrubs tenant PII from activity logs
 */
export async function deleteTenantForStaff(tenantRow: any, actorEmail: string): Promise<{
  assetsDestroyed: number;
}> {
  const mediaRefs = await collectTenantMediaRefs(tenantRow);
  const assetsDestroyed = await destroyCloudinaryAssets(mediaRefs);

  // Preserve statutory accounting ledgers by detaching FK before deleting tenant row
  await db
    .update(invoices)
    .set({ tenantId: null, updatedAt: new Date() })
    .where(eq(invoices.tenantId, tenantRow.id));

  await deleteNonFinancialChildren(tenantRow.id);
  await db.delete(tenants).where(eq(tenants.id, tenantRow.id));

  await anonymizeTenantActivityLogs(tenantRow.fullName, tenantRow.email);

  try {
    await db.insert(activityLogs).values({
      type: 'tenant',
      user: actorEmail || 'Admin',
      action: 'Tenant Deleted',
      details: `Resident record #${String(tenantRow.id).slice(0, 8)} deleted (${assetsDestroyed} cloud file(s) destroyed; BAO § 132 invoices detached if present) by ${actorEmail}.`,
    });
  } catch (e) {
    console.error('Failed to log tenant deletion:', e);
  }

  return { assetsDestroyed };
}
