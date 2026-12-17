import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { db } from '../../../../server/db';
import {
  addOnRequests,
  addOnServices,
  contractExtensionRequests,
  housekeepingRequests,
  inspections,
  inventoryPhotos,
  invoices,
  maintenanceTickets,
  notifications,
} from '../../../../server/schema';
import { getTenantForSession, requireAuth } from '../../../../lib/apiAuth';
import { sanitizeTenantPii } from '../../../../lib/pii';
import { LEGAL_ENTITY } from '../../../../lib/legalEntity';
import { logDsgAccess } from '../../../../lib/dsgAudit';

/**
 * GDPR Art. 15 (Right of Access) & Art. 20 (Right to Data Portability)
 * Self-service machine-readable personal data export for authenticated residents.
 */
export async function GET() {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    const tenant = await getTenantForSession(auth.session);
    if (!tenant) {
      return NextResponse.json(
        { error: 'Forbidden: Personal data export is available only for resident accounts.' },
        { status: 403 }
      );
    }

    const [
      tenantInvoices,
      tenantAddOns,
      tenantHousekeeping,
      tenantTickets,
      tenantExtensions,
      tenantInspections,
      tenantInventoryPhotos,
      allNotifications,
    ] = await Promise.all([
      db.select().from(invoices).where(eq(invoices.tenantId, tenant.id)).orderBy(desc(invoices.createdAt)),
      db
        .select({
          id: addOnRequests.id,
          serviceId: addOnRequests.serviceId,
          serviceName: addOnServices.name,
          status: addOnRequests.status,
          paymentStatus: addOnRequests.paymentStatus,
          recurring: addOnRequests.recurring,
          createdAt: addOnRequests.createdAt,
          updatedAt: addOnRequests.updatedAt,
        })
        .from(addOnRequests)
        .leftJoin(addOnServices, eq(addOnRequests.serviceId, addOnServices.id))
        .where(eq(addOnRequests.tenantId, tenant.id))
        .orderBy(desc(addOnRequests.createdAt)),
      db
        .select()
        .from(housekeepingRequests)
        .where(eq(housekeepingRequests.tenantId, tenant.id))
        .orderBy(desc(housekeepingRequests.createdAt)),
      db
        .select()
        .from(maintenanceTickets)
        .where(eq(maintenanceTickets.tenantId, tenant.id))
        .orderBy(desc(maintenanceTickets.createdAt)),
      db
        .select()
        .from(contractExtensionRequests)
        .where(eq(contractExtensionRequests.tenantId, tenant.id))
        .orderBy(desc(contractExtensionRequests.requestDate)),
      db
        .select()
        .from(inspections)
        .where(eq(inspections.tenantId, tenant.id))
        .orderBy(desc(inspections.createdAt)),
      db
        .select({
          id: inventoryPhotos.id,
          inspectionId: inventoryPhotos.inspectionId,
          photoUrl: inventoryPhotos.photoUrl,
        })
        .from(inventoryPhotos)
        .innerJoin(inspections, eq(inventoryPhotos.inspectionId, inspections.id))
        .where(eq(inspections.tenantId, tenant.id))
        .catch(() => []),
      db.select().from(notifications).orderBy(desc(notifications.sentAt)),
    ]);

    // Filter notifications relevant to this resident without exposing other residents' IDs
    const residentNotifications = allNotifications
      .filter((n) => {
        if (n.targetAudience === 'All Tenants' || n.targetAudience === 'Bulk Tenants') return true;
        if (n.targetAudience === 'Specific Building' && n.targetValue === (tenant.propertyLocation || 'Seven Rocks')) return true;
        if (
          n.targetAudience === 'Specific Tenant' &&
          (n.targetValue === tenant.id ||
            n.targetValue === tenant.fullName ||
            (n.targetValue && tenant.email && n.targetValue.toLowerCase() === tenant.email.toLowerCase()))
        ) {
          return true;
        }
        return false;
      })
      .map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        targetAudience: n.targetAudience,
        sentAt: n.sentAt,
        isRead: Array.isArray(n.readByTenantIds) && n.readByTenantIds.includes(tenant.id),
      }));

    // Strip credentials & secret security tokens prior to PII sanitization
    const {
      passwordHash: _passwordHash,
      onboardingToken: _onboardingToken,
      onboardingTokenExpiresAt: _onboardingTokenExpiresAt,
      resetPasswordToken: _resetPasswordToken,
      resetPasswordTokenExpiresAt: _resetPasswordTokenExpiresAt,
      retentionPreferenceToken: _retentionPreferenceToken,
      ...safeTenantBase
    } = tenant;

    const sanitizedProfile = sanitizeTenantPii(safeTenantBase);

    const exportPayload = {
      exportMetadata: {
        gdprBasis: 'Regulation (EU) 2016/679 Art. 15 (Access) & Art. 20 (Data Portability)',
        exportedAt: new Date().toISOString(),
        noticeVersion: LEGAL_ENTITY.privacyVersion,
        controller: {
          legalName: LEGAL_ENTITY.legalName,
          address: LEGAL_ENTITY.fullAddress,
          uidNr: LEGAL_ENTITY.uidNr,
          privacyContact: LEGAL_ENTITY.privacyEmail,
        },
      },
      profile: sanitizedProfile,
      stayHistory: Array.isArray(tenant.stayHistory) ? tenant.stayHistory : [],
      invoices: tenantInvoices,
      addOnRequests: tenantAddOns,
      housekeepingRequests: tenantHousekeeping,
      maintenanceTickets: tenantTickets,
      contractExtensionRequests: tenantExtensions,
      inspections: tenantInspections,
      inventoryPhotos: tenantInventoryPhotos,
      notifications: residentNotifications,
    };

    await logDsgAccess({
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      action: 'Resident Personal Data Export (Art. 15/20)',
      resource: 'GET /api/me/export',
      subjectId: tenant.id,
    });

    return new NextResponse(JSON.stringify(exportPayload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="seven-rocks-personal-data-${tenant.id}.json"`,
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    console.error('GDPR Art. 15/20 export error:', err);
    return NextResponse.json(
      { error: 'Could not generate personal data export at this time.' },
      { status: 500 }
    );
  }
}
