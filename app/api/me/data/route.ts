import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { SESSION_COOKIE_NAME, parseSessionCookie } from '../../../../lib/auth';
import { db } from '../../../../server/db';
import {
  tenants,
  addOnRequests,
  addOnServices,
  housekeepingRequests,
  maintenanceTickets,
  invoices,
  notifications,
  contractExtensionRequests,
  appSettings,
} from '../../../../server/schema';
import { eq, or, desc } from 'drizzle-orm';
import { logDsgAccess } from '../../../../lib/dsgAudit';

export async function GET() {
  try {
    const cookieStore = await cookies();
    const sessionVal = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const session = await parseSessionCookie(sessionVal);

    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get the tenant row
    const tenantRows = await db.select().from(tenants).where(
      or(eq(tenants.userId, session.id), eq(tenants.email, session.email))
    ).limit(1);

    if (tenantRows.length === 0) {
      return NextResponse.json({
        addOnRequests: [], housekeepings: [], tickets: [], invoices: [],
        notifications: [], extensionRequests: [], catalogItems: [],
      });
    }

    const tenant = tenantRows[0];
    const tenantId = tenant.id;

    // Fetch all tenant-specific data in parallel
    const [reqRows, hkRows, ticketRows, invoiceRows, notifRows, extRows, catalogRows, settingsRows] = await Promise.all([
      db.select({
        id: addOnRequests.id,
        tenantId: addOnRequests.tenantId,
        serviceId: addOnRequests.serviceId,
        serviceName: addOnServices.name,
        priceValue: addOnServices.price,
        priceLabel: addOnServices.priceLabel,
        category: addOnServices.category,
        status: addOnRequests.status,
        paymentStatus: addOnRequests.paymentStatus,
        requestDate: addOnRequests.createdAt,
        recurring: addOnRequests.recurring,
      })
        .from(addOnRequests)
        .leftJoin(addOnServices, eq(addOnRequests.serviceId, addOnServices.id))
        .where(eq(addOnRequests.tenantId, tenantId))
        .orderBy(desc(addOnRequests.createdAt)),

      db.select().from(housekeepingRequests).where(eq(housekeepingRequests.tenantId, tenantId)).orderBy(desc(housekeepingRequests.createdAt)),
      db.select().from(maintenanceTickets).where(eq(maintenanceTickets.tenantId, tenantId)).orderBy(desc(maintenanceTickets.createdAt)),
      db.select().from(invoices).where(eq(invoices.tenantId, tenantId)).orderBy(desc(invoices.createdAt)),
      db.select().from(notifications).orderBy(desc(notifications.sentAt)),
      db.select().from(contractExtensionRequests).where(eq(contractExtensionRequests.tenantId, tenantId)).orderBy(desc(contractExtensionRequests.requestDate)),
      db.select().from(addOnServices).where(eq(addOnServices.isActive, true)).orderBy(desc(addOnServices.createdAt)),
      db.select().from(appSettings).limit(1).catch(() => []),
    ]);

    const residentNotifications = notifRows.filter((n) => {
      if (n.targetAudience === 'All Tenants' || n.targetAudience === 'Bulk Tenants') {
        if (n.targetAudience === 'Bulk Tenants' && n.targetValue) {
          const ids = String(n.targetValue).split(',').map((s) => s.trim());
          return ids.includes(tenantId);
        }
        return true;
      }
      if (n.targetAudience === 'Specific Building') {
        return !n.targetValue || n.targetValue === (tenant.propertyLocation || 'Seven Rocks');
      }
      if (n.targetAudience === 'Specific Tenant') {
        return (
          n.targetValue === tenantId ||
          n.targetValue === tenant.fullName ||
          (n.targetValue && tenant.email && n.targetValue.toLowerCase() === tenant.email.toLowerCase())
        );
      }
      return false;
    });

    await logDsgAccess({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'Resident Data Accessed (DSG § 50)',
      resource: 'GET /api/me/data',
      subjectId: tenantId,
    });

    return NextResponse.json({
      addOnRequests: reqRows.map(r => {
        const numPrice = Number(r.priceValue) || 0;
        return {
          id: r.id,
          tenantId: r.tenantId,
          serviceId: r.serviceId,
          tenantName: tenant.fullName,
          roomNumber: tenant.roomNumber || '',
          building: tenant.propertyLocation || '',
          serviceName: r.serviceName || 'Unknown',
          priceDetails: r.priceLabel || (numPrice > 0 ? `€${numPrice}` : 'Price TBC'),
          priceValue: numPrice,
          category: (r.category as any) || 'Other',
          requestDate: r.requestDate ? new Date(r.requestDate).toISOString().split('T')[0] : '',
          status: r.status || 'Pending',
          paymentStatus: r.paymentStatus || 'Unpaid',
          recurring: r.recurring || undefined,
        };
      }),
      housekeepings: hkRows.map(h => {
        const freq = h.frequency === 'Bi-Weekly' ? 'Bi-Monthly' : (h.frequency || 'Single Use');
        return {
          id: h.id,
          tenantId: h.tenantId,
          tenantName: tenant.fullName,
          roomNumber: tenant.roomNumber || '',
          building: tenant.propertyLocation || '',
          scheduleDate: h.date,
          requestedAt: h.createdAt ? new Date(h.createdAt).toISOString().split('T')[0] : '',
          frequency: freq,
          timeSlot: h.timeSlot || undefined,
          cleaningType: h.cleaningType || undefined,
          parentRequestId: h.parentRequestId || undefined,
          priceValue: Number(h.priceValue) || 40,
          status: h.status,
          notes: h.specialInstructions,
        };
      }),
      tickets: ticketRows.map(t => ({
        id: t.id,
        tenantId: t.tenantId,
        tenantName: tenant.fullName,
        roomNumber: tenant.roomNumber || '',
        building: tenant.propertyLocation || '',
        subject: t.subject,
        description: t.description,
        status: t.status,
        priority: t.priority,
        createdAt: t.createdAt ? new Date(t.createdAt).toISOString().split('T')[0] : '',
        category: t.category || 'Other',
      })),
      invoices: (() => {
        const mapped = invoiceRows.map(i => {
          const invNoMatch = i.notes?.match(/Invoice\s*(?:No\.?|#)?\s*:?\s*([A-Za-z0-9-]+)/i);
          const customNo = invNoMatch ? invNoMatch[1] : undefined;
          return {
            id: i.id,
            tenantId: i.tenantId,
            tenantName: tenant.fullName,
            roomNumber: tenant.roomNumber || '',
            building: tenant.propertyLocation || '',
            date: i.createdAt ? new Date(i.createdAt).toISOString().split('T')[0] : '',
            dueDate: i.dueDate,
            rentAmount: Number(i.rentAmount) || 0,
            extraPersonSurcharge: Number(i.extraPersonSurcharge) || 0,
            addOnTotal: Number(i.addOnTotal) || 0,
            adminFee: Number(i.adminFee) || 0,
            depositAmount: Number(i.depositAmount) || 0,
            subtotal: Number(i.subtotal) || 0,
            vatRate: Number(i.vatRate) || 10,
            vatAmount: Number(i.vatAmount) || 0,
            totalAmount: Number(i.amount) || 0,
            status: i.status || 'Pending',
            paymentMethod: i.paymentMethod || '',
            paymentDate: i.paymentDate || '',
            type: i.type,
            description: i.description,
            notes: i.notes,
            invoiceFileName: customNo ? `Invoice_${customNo}.pdf` : undefined,
          };
        });

        // Check if primary contractUrl holds an invoice file and include it in Rent Invoices Ledger
        const contractUrl = tenant.contractUrl || (tenant as any).contract_url;
        if (contractUrl && /invoice/i.test(contractUrl)) {
          let fileName = 'Invoice_Document.pdf';
          try {
            const urlObj = new URL(contractUrl, 'http://localhost');
            fileName = urlObj.searchParams.get('name') || contractUrl.split('/').pop()?.split('?')[0] || 'Invoice_Document.pdf';
          } catch {
            fileName = contractUrl.split('/').pop() || 'Invoice_Document.pdf';
          }
          const numMatch = fileName.match(/Invoice[_-]?([A-Za-z0-9]+)/i) || contractUrl.match(/Invoice[_-]?([A-Za-z0-9]+)/i);
          const invId = numMatch ? numMatch[1] : fileName.replace(/\.pdf$/i, '');
          const alreadyExists = mapped.some(
            m => m.id === invId || m.notes?.includes(invId) || m.invoiceFileName === fileName
          );
          if (!alreadyExists) {
            const rent = Number(tenant.rentAmount) || 1200;
            const vat = Math.round(rent * 0.10 * 100) / 100;
            mapped.unshift({
              id: invId,
              tenantId: tenant.id,
              tenantName: tenant.fullName,
              roomNumber: tenant.roomNumber || '',
              building: tenant.propertyLocation || '',
              date: tenant.leaseStart ? String(tenant.leaseStart) : new Date().toISOString().split('T')[0],
              dueDate: tenant.leaseEnd ? String(tenant.leaseEnd) : '2026-11-29',
              rentAmount: rent,
              extraPersonSurcharge: 0,
              addOnTotal: 0,
              adminFee: 0,
              depositAmount: 0,
              subtotal: rent,
              vatRate: 10,
              vatAmount: vat,
              totalAmount: rent + vat,
              status: 'Pending',
              paymentMethod: '',
              paymentDate: '',
              type: 'Standard Invoice',
              description: 'Monthly Serviced Residence Fee',
              notes: `Invoice No: ${invId}`,
              invoiceFileName: fileName,
              invoiceFileUrl: contractUrl,
              downloadUrl: contractUrl,
            } as any);
          }
        }

        // Scan additional_docs for any uploaded invoice files and include them in Rent Invoices Ledger
        const tenantDocs = Array.isArray(tenant.additionalDocs)
          ? tenant.additionalDocs
          : Array.isArray((tenant as any).additional_docs)
          ? (tenant as any).additional_docs
          : [];

        for (const doc of tenantDocs) {
          if (/invoice/i.test(doc.name || '') || /invoice/i.test(doc.url || '')) {
            const numMatch = doc.name?.match(/Invoice[_-]?([A-Za-z0-9]+)/i);
            const invId = numMatch ? numMatch[1] : (doc.name || 'INV-FILE').replace(/\.pdf$/i, '');
            const alreadyExists = mapped.some(
              m => m.id === invId || m.notes?.includes(invId) || m.invoiceFileName === doc.name
            );
            if (!alreadyExists) {
              const rent = Number(tenant.rentAmount) || 1200;
              const vat = Math.round(rent * 0.10 * 100) / 100;
              mapped.unshift({
                id: invId,
                tenantId: tenant.id,
                tenantName: tenant.fullName,
                roomNumber: tenant.roomNumber || '',
                building: tenant.propertyLocation || '',
                date: doc.uploadedAt || (tenant.leaseStart ? String(tenant.leaseStart) : new Date().toISOString().split('T')[0]),
                dueDate: tenant.leaseEnd ? String(tenant.leaseEnd) : '2026-11-29',
                rentAmount: rent,
                extraPersonSurcharge: 0,
                addOnTotal: 0,
                adminFee: 0,
                depositAmount: 0,
                subtotal: rent,
                vatRate: 10,
                vatAmount: vat,
                totalAmount: rent + vat,
                status: 'Pending',
                paymentMethod: '',
                paymentDate: '',
                type: 'Standard Invoice',
                description: 'Monthly Serviced Residence Fee',
                notes: `Invoice No: ${invId}`,
                invoiceFileName: doc.name,
                invoiceFileUrl: doc.url,
                downloadUrl: doc.downloadUrl || doc.url,
              } as any);
            }
          }
        }

        return mapped;
      })(),
      notifications: residentNotifications.map(n => ({
        id: n.id,
        title: n.title,
        message: n.message,
        targetAudience: n.targetAudience,
        targetValue: n.targetValue,
        sentAt: n.sentAt ? new Date(n.sentAt).toISOString() : '',
        readCount: n.readCount || 0,
        deliveredCount: n.deliveredCount || 0,
        isRead: Array.isArray(n.readByTenantIds) && n.readByTenantIds.includes(tenantId),
      })),
      extensionRequests: extRows.map(e => ({
        id: e.id,
        tenantId: e.tenantId,
        tenantName: tenant.fullName,
        roomNumber: tenant.roomNumber || '',
        building: tenant.propertyLocation || '',
        currentEndDate: e.currentEndDate,
        requestedDurationMonths: e.requestedDurationMonths,
        newEndDate: e.newEndDate,
        requestDate: e.requestDate ? new Date(e.requestDate).toISOString().split('T')[0] : '',
        status: e.status || 'Pending',
        notes: e.notes,
        reviewedBy: e.reviewedBy || undefined,
        reviewedAt: e.reviewedAt ? new Date(e.reviewedAt).toISOString().split('T')[0] : undefined,
        reviewNotes: e.reviewNotes || undefined,
      })),
      catalogItems: catalogRows.map(c => ({
        id: c.id,
        name: c.name,
        desc: c.description || '',
        price: c.priceLabel || (Number(c.price) > 0 ? `€${c.price}` : 'Price TBC'),
        priceVal: Number(c.price) || 0,
        type: c.type || 'One-Time',
        category: c.category || 'other',
        iconName: c.iconName || 'Sparkles',
        badge: c.badge || undefined,
        options: Array.isArray(c.options) ? c.options : [],
        recurring: c.recurring || undefined,
        isActive: c.isActive !== undefined ? Boolean(c.isActive) : true,
      })),
      settings: settingsRows[0]
        ? {
            lockSingleUseTermsTo6Months: settingsRows[0].lockSingleUseTermsTo6Months ?? true,
            requiresNotice24To48Hours: settingsRows[0].requiresNotice24To48Hours ?? true,
            enforceGdprAnonymization: true,
            enableTwoFactorAuthLock: false,
            pricingTiers: {
              extraPersonSurcharge: 100,
              oneTimeAdminFee: 90,
              housekeepingMonthly: 140,
              housekeepingBiWeekly: 120,
              housekeepingSingle: 40,
              ...((settingsRows[0].pricingTiers as any) || {}),
            },
          }
        : undefined,
    });
  } catch (error: any) {
    console.error('Error fetching tenant data:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
