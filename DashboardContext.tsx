"use client";
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Tenant, SupportTicket, AddOnRequest, HousekeepingRequest, Invoice, Notification, ActivityLog, PolicyFAQ, AppSettings, AddOnService, ContractExtensionRequest, StaffTask } from './types';
import { sanitizeTenantPii, stripTenantSecrets, PII_WIPED_LABEL } from './lib/pii';
import { extractDocumentFileName } from './lib/formatId';
import { getTodayIsoDate } from './lib/dates';

const DashboardContext = createContext<any>(null);

/** Maps a raw DB tenant row → frontend Tenant type */
function mapTenant(t: any): Tenant {
  const baseTenant: Tenant = {
    id: t.id,
    name: t.fullName || t.name,
    email: t.email,
    phone: t.phone || '',
    roomNumber: t.roomNumber || '',
    building: 'Seven Rocks',
    propertyType: t.propertyType || '',
    propertyLocation: 'Seven Rocks',
    status:
      t.status === 'active' ? 'Checked-In'
      : t.status === 'checked_out' ? 'Checked-Out'
      : 'Pending',
    contractStartDate: t.leaseStart || t.contractStartDate || '',
    contractEndDate: t.leaseEnd || t.contractEndDate || '',
    contractLengthMonths: t.contractLengthMonths || 6,
    idDocumentUrl: t.idDocumentUrl || t.id_document_url || '',
    idUploadedAt: t.idUploadedAt || t.id_uploaded_at || undefined,
    idVerificationStatus: (t.idVerificationStatus || t.id_verification_status || 'pending') as any,
    idRejectionReason: t.idRejectionReason || t.id_rejection_reason || undefined,
    idDocumentVerified: t.idVerificationStatus === 'reviewed' || t.idVerificationStatus === 'verified' || t.id_verification_status === 'reviewed' || t.id_verification_status === 'verified' || t.idDocumentVerified === true,
    piiReviewed: t.idVerificationStatus === 'reviewed' || t.idVerificationStatus === 'verified' || t.piiReviewed === true,
    piiReviewedAt: t.piiReviewedAt || t.pii_reviewed_at || undefined,
    piiWipedAt: t.piiWipedAt || t.pii_wiped_at || undefined,
    isPiiWiped: t.idDocumentUrl === PII_WIPED_LABEL || t.isPiiWiped === true,
    createdAt: t.createdAt || t.created_at || undefined,
    contractFileName: extractDocumentFileName(t.contractFileName || t.contractUrl || t.contract_url) || undefined,
    contractUrl: t.contractUrl || t.contract_url || '',
    contractVerificationStatus: t.contractVerificationStatus || t.contract_verification_status || ((t.contractRejectionReason || t.contract_rejection_reason) ? 'rejected' : (t.contractVerified ?? t.contract_verified) ? 'verified' : 'pending'),
    contractRejectionReason: t.contractRejectionReason || t.contract_rejection_reason || undefined,
    contractVerified: t.contractVerified ?? t.contract_verified ?? false,
    additionalDocs: Array.isArray(t.additionalDocs) ? t.additionalDocs : Array.isArray(t.additional_docs) ? t.additional_docs : [],
    hasExtraPerson: t.hasExtraPerson ?? false,
    depositStatus: t.depositStatus || 'Pending',
    depositAmount: Number(t.depositAmount) || 0,
    monthlyRent: Number(t.rentAmount) || 0,
    oneTimeAdminFee: Number(t.oneTimeAdminFee) || 90,
    activeAddOns: t.activeAddOns || [],
    verificationChecklist: t.verificationChecklist || {
      rentReceived: { status: 'Pending' },
      securityDeposit: { status: t.depositStatus === 'Paid' ? 'Approved' : 'Pending' },
      adminFee: { status: 'Pending' },
      finalDeparture: { status: t.status === 'checked_out' ? 'Approved' : 'Pending' },
    },
    checkInImages: Array.isArray(t.checkInImages) ? t.checkInImages : Array.isArray(t.check_in_images) ? t.check_in_images : [],
    checkOutImages: Array.isArray(t.checkOutImages) ? t.checkOutImages : Array.isArray(t.check_out_images) ? t.check_out_images : [],
    inventoryItems: Array.isArray(t.inventoryItems) ? t.inventoryItems : Array.isArray(t.inventory_items) ? t.inventory_items : [],
    stayHistory: Array.isArray(t.stayHistory) ? t.stayHistory : Array.isArray(t.stay_history) ? t.stay_history : [],
    checkedOutAt: t.checkedOutAt || t.checked_out_at || undefined,
    dataRetentionDays: t.dataRetentionDays || t.data_retention_days || 30,
    scheduledDataPurgeDate: t.scheduledDataPurgeDate || t.scheduled_data_purge_date || undefined,
    dataPurgedAt: t.dataPurgedAt || t.data_purged_at || undefined,
  };

  return sanitizeTenantPii(baseTenant);
}

/** Maps a raw DB invoice row → frontend Invoice type */
function mapInvoice(i: any, tenantLookup: Record<string, any>): Invoice {
  const t = tenantLookup[i.tenantId];
  const totalAmount = Number(i.amount) || 0;
  const vatRate = Number(i.vatRate) || 10;
  const subtotal = i.subtotal ? Number(i.subtotal) : parseFloat((totalAmount / (1 + vatRate / 100)).toFixed(2));
  const vatAmount = i.vatAmount ? Number(i.vatAmount) : parseFloat((totalAmount - subtotal).toFixed(2));

  // Extract human invoice number if present
  let resolvedInvoiceNumber: string | undefined = i.invoiceNumber;
  if (!resolvedInvoiceNumber && i.notes) {
    const invMatch = i.notes.match(/Invoice No:\s*([^\s|;]+)/i);
    if (invMatch) resolvedInvoiceNumber = invMatch[1].trim();
  }
  if (!resolvedInvoiceNumber && i.description) {
    const descMatch = i.description.match(/Invoice\s+(SR\w+|INV-\w+)/i);
    if (descMatch) resolvedInvoiceNumber = descMatch[1].trim();
  }
  if (!resolvedInvoiceNumber && typeof i.id === 'string' && (i.id.startsWith('SR') || i.id.startsWith('INV-'))) {
    resolvedInvoiceNumber = i.id;
  }

  // Detect whether this invoice was generated via Document Generator
  const isGenerated = i.isGenerated !== undefined
    ? Boolean(i.isGenerated)
    : Boolean(
        resolvedInvoiceNumber?.startsWith('SR') ||
        i.type === 'Standard Invoice' ||
        (i.notes && i.notes.includes('Invoice No: SR'))
      );

  // Fallback metadata resolution for guest/resident names
  let resolvedTenantName = i.tenantName || t?.fullName;
  let resolvedRoomNumber = i.roomNumber || t?.roomNumber;
  let resolvedBuilding = i.building || t?.propertyLocation;

  if (!resolvedTenantName && i.notes) {
    const resMatch = i.notes.match(/(?:Resident|Tenant|Guest):\s*([^|;]+)/i);
    if (resMatch) resolvedTenantName = resMatch[1].trim();
  }
  if (!resolvedRoomNumber && i.notes) {
    const roomMatch = i.notes.match(/(?:Room|Suite|Unit):\s*([^|;]+)/i);
    if (roomMatch) resolvedRoomNumber = roomMatch[1].trim();
  }
  if (!resolvedBuilding && i.notes) {
    const bldMatch = i.notes.match(/(?:Building|Facility):\s*([^|;]+)/i);
    if (bldMatch) resolvedBuilding = bldMatch[1].trim();
  }

  if (!resolvedTenantName && isGenerated) {
    resolvedTenantName = 'Walk-In / Unassigned';
    resolvedRoomNumber = resolvedRoomNumber || 'Unassigned';
    resolvedBuilding = resolvedBuilding || 'Seven Rocks';
  }

  const sentMatch = i.notes?.match(/Sent to Tenant:\s*([^|;]+)/i);
  const sentToTenant = Boolean(i.sentToTenant || (sentMatch && !sentMatch[1].toLowerCase().includes('no')));
  const sentToTenantAt = i.sentToTenantAt || (sentMatch ? sentMatch[1].trim() : undefined);

  return {
    id: i.id,
    invoiceNumber: resolvedInvoiceNumber,
    isGenerated,
    tenantId: i.tenantId,
    tenantName: resolvedTenantName || 'Resident',
    roomNumber: resolvedRoomNumber || 'Unknown',
    building: resolvedBuilding || 'Unknown',
    date: i.createdAt ? new Date(i.createdAt).toISOString().split('T')[0] : i.dueDate,
    dueDate: i.dueDate || '',
    rentAmount: Number(i.rentAmount) || subtotal,
    extraPersonSurcharge: Number(i.extraPersonSurcharge) || 0,
    addOnTotal: Number(i.addOnTotal) || 0,
    adminFee: Number(i.adminFee) || 0,
    depositAmount: Number(i.depositAmount) || 0,
    subtotal,
    vatRate,
    vatAmount,
    totalAmount,
    status: (i.status as Invoice['status']) || 'Pending',
    type: i.type,
    description: i.description,
    paymentMethod: i.paymentMethod,
    paymentDate: i.paymentDate,
    paymentChannel: i.paymentChannel,
    notes: i.notes,
    sentToTenant,
    sentToTenantAt,
  };
}

function mapHousekeeping(h: any, tenantLookup: Record<string, any> = {}): HousekeepingRequest {
  const rawFreq = h.frequency || 'Single Use';
  const normalizedFreq: HousekeepingRequest['frequency'] =
    rawFreq === 'Bi-Weekly' ? 'Bi-Monthly' : rawFreq;
  return {
    id: h.id,
    tenantId: h.tenantId,
    tenantName: h.tenantName || tenantLookup[h.tenantId]?.fullName || 'Resident',
    roomNumber: h.roomNumber || tenantLookup[h.tenantId]?.roomNumber || 'Unknown',
    building: h.building || tenantLookup[h.tenantId]?.propertyLocation || 'Seven Rocks',
    scheduleDate: h.date || h.scheduleDate || '',
    requestedAt: h.createdAt ? new Date(h.createdAt).toISOString().split('T')[0] : (h.date || h.scheduleDate || ''),
    frequency: normalizedFreq,
    timeSlot: h.timeSlot || h.time_slot || undefined,
    cleaningType: h.cleaningType || h.cleaning_type || undefined,
    parentRequestId: h.parentRequestId || h.parent_request_id || undefined,
    priceValue: Number(h.priceValue) || (normalizedFreq === 'Monthly' ? 140 : normalizedFreq === 'Bi-Monthly' ? 120 : 40),
    status: h.status || 'Scheduled',
    notes: h.specialInstructions || h.notes || '',
    assignedToId: h.assignedToId || undefined,
    assignedToName: h.assignedToName || undefined,
  };
}

export const DEFAULT_SETTINGS = {
  lockSingleUseTermsTo6Months: true,
  requiresNotice24To48Hours: true,
  enforceGdprAnonymization: true,
  enableTwoFactorAuthLock: false,
  pricingTiers: {
    extraPersonSurcharge: 100,
    oneTimeAdminFee: 90,
    housekeepingMonthly: 140,
    housekeepingBiWeekly: 120,
    housekeepingSingle: 40,
  }
};

export function DashboardProvider({ children }: { children: React.ReactNode }) {
  // Primary Business States
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [addOnRequests, setAddOnRequests] = useState<AddOnRequest[]>([]);
  const [housekeepings, setHousekeepings] = useState<HousekeepingRequest[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [policies, setPolicies] = useState<PolicyFAQ[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [catalogItems, setCatalogItems] = useState<AddOnService[]>([]);
  const [extensionRequests, setExtensionRequests] = useState<ContractExtensionRequest[]>([]);
  const [staffTasks, setStaffTasks] = useState<StaffTask[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // ─── Data Loading ────────────────────────────────────────────────────
  useEffect(() => {
    async function loadData() {
      try {
        const [tRes, mRes, hRes, iRes, cRes, nRes, aRes, pRes, sRes, eRes, reqRes, stRes] = await Promise.all([
          fetch('/api/tenants'),
          fetch('/api/maintenance'),
          fetch('/api/housekeeping'),
          fetch('/api/invoices'),
          fetch('/api/addons'),
          fetch('/api/notifications'),
          fetch('/api/activities'),
          fetch('/api/policies'),
          fetch('/api/settings'),
          fetch('/api/extensions'),
          fetch('/api/addon-requests'),
          fetch('/api/staff-tasks')
        ]);

        let rawTenants: any[] = [];

        if (tRes.ok) {
          rawTenants = await tRes.json();
          setTenants(rawTenants.map(mapTenant));
        } else {
          setTenants([]);
        }

        // Build lookup for enriching related records
        const tenantLookup: Record<string, any> = {};
        rawTenants.forEach((t: any) => { tenantLookup[t.id] = t; });

        if (mRes.ok) {
          const mData = await mRes.json();
          setTickets(mData.map((m: any) => ({
            id: m.id,
            tenantId: m.tenantId,
            tenantName: tenantLookup[m.tenantId]?.fullName || 'Resident',
            roomNumber: tenantLookup[m.tenantId]?.roomNumber || 'Unknown',
            building: tenantLookup[m.tenantId]?.propertyLocation || 'Seven Rocks',
            subject: m.subject,
            description: m.description || m.subject,
            status: m.status,
            priority: m.priority,
            createdAt: m.createdAt ? new Date(m.createdAt).toISOString().split('T')[0] : '',
            category: (m.category as any) || 'Other',
            assignedToId: m.assignedToId || undefined,
            assignedToName: m.assignedToName || undefined,
          })));
        }

        if (hRes.ok) {
          const hData = await hRes.json();
          setHousekeepings(hData.map((h: any) => mapHousekeeping(h, tenantLookup)));
        }

        if (iRes.ok) {
          const iData = await iRes.json();
          setInvoices(iData.map((i: any) => mapInvoice(i, tenantLookup)));
        }

        if (cRes.ok) {
          const cData = await cRes.json();
          setCatalogItems(cData.map((c: any) => ({
            id: c.id,
            name: c.name,
            desc: c.description || '',
            price: c.priceLabel || `€${c.price}`,
            priceVal: Number(c.price) || 0,
            type: c.type || (Array.isArray(c.options) && c.options.length > 1 ? 'Subscription' : 'One-Time'),
            category: (c.category as any) || 'other',
            iconName: (c.iconName as any) || 'Sparkles',
            badge: c.badge || undefined,
            options: Array.isArray(c.options) ? c.options : [],
            recurring: c.recurring || undefined,
            isActive: c.isActive !== undefined ? Boolean(c.isActive) : true,
          })));
        }
        if (reqRes && reqRes.ok) {
          const reqData = await reqRes.json();
          setAddOnRequests(reqData.map((r: any) => ({
            id: r.id,
            tenantId: r.tenantId,
            serviceId: r.serviceId,
            tenantName: r.tenantName || tenantLookup[r.tenantId]?.fullName || 'Resident',
            roomNumber: r.roomNumber || tenantLookup[r.tenantId]?.roomNumber || 'Unknown',
            building: tenantLookup[r.tenantId]?.propertyLocation || 'Seven Rocks',
            category: (r.category as any) || 'Other',
            serviceName: r.serviceName || 'Unknown Service',
            priceDetails: r.priceDetails || (Number(r.priceValue) > 0 ? `€${r.priceValue}` : 'Price TBC'),
            priceValue: Number(r.priceValue) || 0,
            requestDate: r.requestDate ? new Date(r.requestDate).toISOString().split('T')[0] : '',
            status: r.status || 'Pending',
            paymentStatus: r.paymentStatus || 'Unpaid',
            recurring: r.recurring || undefined,
          })));
        }
        if (nRes.ok) {
          const nData = await nRes.json();
          setNotifications(nData);
        }

        if (aRes.ok) {
          const aData = await aRes.json();
          setActivityLogs(aData);
        }

        if (pRes.ok) {
          const pData = await pRes.json();
          setPolicies(
            Array.isArray(pData)
              ? pData.map((p: any) => ({ ...p, audience: p.audience || 'resident' }))
              : []
          );
        }

        if (sRes.ok) {
          const sData = await sRes.json();
          setSettings(
            sData.id
              ? {
                  ...DEFAULT_SETTINGS,
                  ...sData,
                  enforceGdprAnonymization: true,
                  pricingTiers: {
                    ...DEFAULT_SETTINGS.pricingTiers,
                    ...(sData.pricingTiers || {}),
                  },
                }
              : DEFAULT_SETTINGS
          );
        }

        if (eRes.ok) {
          const eData = await eRes.json();
          setExtensionRequests(
            Array.isArray(eData)
              ? eData.map((e: any) => ({
                  ...e,
                  tenantName: e.tenantName || tenantLookup[e.tenantId]?.fullName || 'Resident',
                  roomNumber: e.roomNumber || tenantLookup[e.tenantId]?.roomNumber || 'Unassigned',
                  building: e.building || tenantLookup[e.tenantId]?.propertyLocation || 'Seven Rocks',
                  requestDate: e.requestDate
                    ? new Date(e.requestDate).toISOString().split('T')[0]
                    : e.createdAt
                    ? new Date(e.createdAt).toISOString().split('T')[0]
                    : '',
                }))
              : []
          );
        }

        if (stRes && stRes.ok) {
          const stData = await stRes.json();
          setStaffTasks(stData.map((s: any) => ({
            id: s.id,
            title: s.title,
            description: s.description || '',
            department: s.department || 'operations',
            priority: s.priority || 'Medium',
            status: s.status || 'Pending',
            assignedToId: s.assignedToId || undefined,
            assignedToName: s.assignedToName || undefined,
            assignedToEmail: s.assignedToEmail || undefined,
            assignedById: s.assignedById || undefined,
            assignedByName: s.assignedByName || undefined,
            dueDate: s.dueDate ? new Date(s.dueDate).toISOString().split('T')[0] : undefined,
            roomNumber: s.roomNumber || undefined,
            building: s.building || undefined,
            notes: s.notes || undefined,
            createdAt: s.createdAt ? new Date(s.createdAt).toISOString().split('T')[0] : '',
          })));
        }

      } catch (err) {
        console.error('Error loading backend data:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, []);

  // ─── Tenant Mutations (API-backed) ───────────────────────────────────

  const handleCreateTenant = useCallback(async (tenantPayload: any): Promise<Tenant | null> => {
    try {
      const res = await fetch('/api/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tenantPayload),
      });
      if (!res.ok) {
        let errorMsg = 'Failed to create tenant';
        try {
          const errJson = await res.json();
          errorMsg = errJson.error || errJson.message || errorMsg;
        } catch {
          errorMsg = await res.text();
        }
        throw new Error(errorMsg);
      }
      const created = await res.json();
      const mapped = mapTenant(created);
      setTenants(prev => [mapped, ...prev]);
      return mapped;
    } catch (err: any) {
      console.error('Failed to create tenant:', err);
      throw err;
    }
  }, []);

  const handleUpdateTenant = useCallback(async (updated: Tenant) => {
    // Optimistically update frontend state so documents and changes show immediately
    setTenants(prev => prev.map(t => (t.id === updated.id || t.email.toLowerCase() === updated.email.toLowerCase()) ? updated : t));

    try {
      const payload: Record<string, any> = {
        fullName: updated.name,
        email: updated.email,
        phone: updated.phone,
        roomNumber: updated.roomNumber,
        propertyType: updated.propertyType,
        propertyLocation: 'Seven Rocks',
        leaseStart: updated.contractStartDate || null,
        leaseEnd: updated.contractEndDate || null,
        rentAmount: updated.monthlyRent,
        depositAmount: updated.depositAmount,
        depositStatus: updated.depositStatus,
        idDocumentUrl: updated.idDocumentUrl,
        idRejectionReason: updated.idRejectionReason ?? null,
        ...(updated.idUploadedAt ? { idUploadedAt: updated.idUploadedAt } : {}),
        contractUrl: updated.contractUrl || null,
        contractVerified: updated.contractVerified,
        contractRejectionReason: updated.contractRejectionReason ?? null,
        additionalDocs: updated.additionalDocs || [],
        hasExtraPerson: updated.hasExtraPerson,
        contractLengthMonths: updated.contractLengthMonths,
        oneTimeAdminFee: updated.oneTimeAdminFee,
        activeAddOns: updated.activeAddOns,
        verificationChecklist: updated.verificationChecklist,
        checkInImages: updated.checkInImages || [],
        checkOutImages: updated.checkOutImages || [],
        inventoryItems: updated.inventoryItems || [],
        stayHistory: updated.stayHistory || [],
        checkedOutAt: updated.checkedOutAt,
        dataRetentionDays: updated.dataRetentionDays,
        scheduledDataPurgeDate: updated.scheduledDataPurgeDate,
        dataPurgedAt: updated.dataPurgedAt,
        status:
          updated.status === 'Checked-In' ? 'active'
          : updated.status === 'Checked-Out' ? 'checked_out'
          : 'pending',
        idVerificationStatus:
          updated.idVerificationStatus === 'rejected'
            ? 'rejected'
            : updated.idDocumentVerified
            ? 'verified'
            : updated.idVerificationStatus === 'reviewed'
            ? 'reviewed'
            : 'pending',
      };

      const res = await fetch(`/api/tenants/${updated.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const rawText = await res.text().catch(() => '');
        let errMessage = `Failed to update tenant (${res.status})`;
        if (rawText) {
          try {
            const parsed = JSON.parse(rawText);
            errMessage = parsed?.error || parsed?.message || rawText;
          } catch {
            errMessage = rawText;
          }
        }
        throw new Error(errMessage);
      }

      const savedDbRow = await res.json();
      const mappedSaved = mapTenant(savedDbRow);
      setTenants(prev => prev.map(t => (t.id === updated.id || t.email.toLowerCase() === updated.email.toLowerCase()) ? mappedSaved : t));
    } catch (err) {
      console.error('Failed to update tenant:', err);
      fetch('/api/tenants')
        .then(r => (r.ok ? r.json() : Promise.reject(new Error('Refresh failed'))))
        .then(data => {
          if (Array.isArray(data)) setTenants(data.map(mapTenant));
        })
        .catch(() => {});
      throw err instanceof Error ? err : new Error('Failed to update tenant');
    }
  }, []);

  const handleDeleteTenant = useCallback(async (tenantId: string) => {
    try {
      const res = await fetch(`/api/tenants/${tenantId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(await res.text());
      setTenants(prev => prev.filter(t => t.id !== tenantId));
      setInvoices(prev => prev.filter(inv => inv.tenantId !== tenantId));
      setTickets(prev => prev.filter(tck => tck.tenantId !== tenantId));
      setHousekeepings(prev => prev.filter(hk => hk.tenantId !== tenantId));
      setAddOnRequests(prev => prev.filter(req => req.tenantId !== tenantId));
    } catch (err) {
      console.error('Failed to delete tenant:', err);
      throw err;
    }
  }, []);

  const handleCreateInvoice = useCallback(async (invoicePayload: any): Promise<Invoice | null> => {
    try {
      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(invoicePayload),
      });
      if (!res.ok) throw new Error(await res.text());
      const created = await res.json();
      const tenantLookup: Record<string, any> = {};
      tenants.forEach(t => {
        tenantLookup[t.id] = { fullName: t.name, roomNumber: t.roomNumber, propertyLocation: t.building };
      });
      const mapped = mapInvoice(created, tenantLookup);
      if (!tenantLookup[created.tenantId]) {
        if (invoicePayload.tenantName) mapped.tenantName = invoicePayload.tenantName;
        if (invoicePayload.roomNumber) mapped.roomNumber = invoicePayload.roomNumber;
        if (invoicePayload.building) mapped.building = invoicePayload.building;
      }
      if (invoicePayload.invoiceNumber) mapped.invoiceNumber = invoicePayload.invoiceNumber;
      if (invoicePayload.isGenerated !== undefined) mapped.isGenerated = invoicePayload.isGenerated;
      setInvoices(prev => [mapped, ...prev]);
      return mapped;
    } catch (err) {
      console.error('Failed to create invoice:', err);
      return null;
    }
  }, [tenants]);

  const handleSendInvoiceToTenant = useCallback(async (invoiceId: string, recipientEmail?: string) => {
    try {
      const res = await fetch(`/api/invoices/${encodeURIComponent(invoiceId)}/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientEmail }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to send invoice to tenant');
      }

      const sentDate = data.sentToTenantAt || new Date().toISOString().split('T')[0];
      setInvoices(prev => prev.map(inv => {
        if (inv.id === invoiceId || inv.invoiceNumber === invoiceId) {
          return {
            ...inv,
            sentToTenant: true,
            sentToTenantAt: sentDate,
          };
        }
        return inv;
      }));

      return { success: true, message: data.message };
    } catch (err: any) {
      console.error('Failed to send invoice to tenant:', err);
      return { success: false, error: err.message };
    }
  }, []);

  const handleAddAddOnRequest = useCallback(async (newReq: AddOnRequest) => {
    try {
      const res = await fetch('/api/addon-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: newReq.tenantId,
          serviceId: newReq.serviceId,
          recurring: newReq.recurring || null,
        }),
      });
      if (res.ok) {
        const saved = await res.json();
        const mapped: AddOnRequest = {
          id: saved.id,
          tenantId: saved.tenantId,
          serviceId: saved.serviceId,
          tenantName: saved.tenantName || newReq.tenantName,
          roomNumber: saved.roomNumber || newReq.roomNumber,
          building: newReq.building,
          category: newReq.category,
          serviceName: saved.serviceName || newReq.serviceName,
          priceDetails: saved.priceDetails || newReq.priceDetails,
          priceValue: Number(saved.priceValue) || newReq.priceValue,
          requestDate: saved.requestDate ? new Date(saved.requestDate).toISOString().split('T')[0] : newReq.requestDate,
          status: (saved.status as any) || 'Pending',
          paymentStatus: (saved.paymentStatus as any) || 'Unpaid',
          recurring: saved.recurring || newReq.recurring || undefined,
        };
        setAddOnRequests(prev => [mapped, ...prev]);
      }
    } catch (err) {
      console.error('Failed to save add-on request:', err);
    }
  }, []);

  const handleUpdateAddOnRequest = useCallback(async (updatedReq: AddOnRequest) => {
    try {
      const res = await fetch(`/api/addon-requests/${updatedReq.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: updatedReq.status,
          paymentStatus: updatedReq.paymentStatus,
        }),
      });
      if (res.ok) {
        setAddOnRequests(prev =>
          prev.map(r => (r.id === updatedReq.id ? { ...r, ...updatedReq } : r))
        );
      } else {
        console.error('Failed to update add-on request');
      }
    } catch (err) {
      console.error('Failed to update add-on request:', err);
    }
  }, []);

  const handleAddHousekeeping = useCallback(async (newHkp: HousekeepingRequest) => {
    try {
      const res = await fetch('/api/housekeeping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: newHkp.tenantId,
          date: newHkp.scheduleDate,
          frequency: newHkp.frequency || 'Single Use',
          timeSlot: newHkp.timeSlot || null,
          cleaningType: newHkp.cleaningType || null,
          priceValue: newHkp.priceValue,
          specialInstructions: newHkp.notes || '',
          status: newHkp.status || 'Scheduled',
          assignedToId: newHkp.assignedToId || null,
          assignedToName: newHkp.assignedToName || null,
          generateRecurringCount: (newHkp as any).generateRecurringCount || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        return { success: false, error: data?.error || 'Failed to schedule housekeeping' };
      }
      const rows = Array.isArray(data) ? data : [data];
      const mappedRows = rows.filter(Boolean).map((row: any) =>
        mapHousekeeping({
          ...row,
          tenantName: row.tenantName || newHkp.tenantName,
          roomNumber: row.roomNumber || newHkp.roomNumber,
          building: row.building || newHkp.building,
        })
      );
      setHousekeepings(prev => [...mappedRows, ...prev]);
      return { success: true, items: mappedRows };
    } catch (err) {
      console.error('Failed to save housekeeping request:', err);
      return { success: false, error: 'Network error while scheduling housekeeping' };
    }
  }, []);

  const handleUpdateHousekeeping = useCallback(async (id: string, updates: Partial<HousekeepingRequest> | HousekeepingRequest['status']) => {
    try {
      const payload = typeof updates === 'string' ? { status: updates } : updates;
      const res = await fetch(`/api/housekeeping/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const saved = await res.json();
        setHousekeepings(prev => prev.map(h => {
          if (h.id === id) {
            return {
              ...h,
              ...payload,
              ...(saved && typeof saved === 'object' && saved.status ? { status: saved.status } : {})
            };
          }
          return h;
        }));
      }
    } catch (err) {
      console.error('Failed to update housekeeping:', err);
    }
  }, []);

  const handleAddTicket = useCallback(async (newTck: SupportTicket) => {
    try {
      const res = await fetch('/api/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: newTck.tenantId,
          category: newTck.category || 'Other',
          subject: newTck.subject,
          description: newTck.description,
          priority: newTck.priority,
          status: newTck.status || 'Open',
          assignedToId: newTck.assignedToId || null,
          assignedToName: newTck.assignedToName || null,
        }),
      });
      if (res.ok) {
        const saved = await res.json().catch(() => null);
        const mappedTicket: SupportTicket = {
          ...newTck,
          id: saved?.id || newTck.id,
          category: (saved?.category || newTck.category || 'Other') as any,
          createdAt: saved?.createdAt ? new Date(saved.createdAt).toISOString().split('T')[0] : newTck.createdAt,
        };
        setTickets(prev => [mappedTicket, ...prev]);
        return { success: true, ticket: mappedTicket };
      }
      const errData = await res.json().catch(() => ({}));
      return { success: false, error: errData.error || 'Failed to submit support ticket' };
    } catch (err) {
      console.error('Failed to save maintenance ticket:', err);
      return { success: false, error: 'Failed to save maintenance ticket' };
    }
  }, []);

  const handleUpdateTicketStatus = useCallback(async (id: string, status: string, assignedToId?: string, assignedToName?: string) => {
    try {
      const payload: any = { status };
      if (assignedToId !== undefined) payload.assignedToId = assignedToId;
      if (assignedToName !== undefined) payload.assignedToName = assignedToName;
      const res = await fetch(`/api/maintenance/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setTickets(prev => prev.map(t => t.id === id ? { 
          ...t, 
          status: status as any,
          ...(assignedToId !== undefined ? { assignedToId, assignedToName } : {})
        } : t));
      }
    } catch (err) {
      console.error('Failed to update ticket status:', err);
    }
  }, []);

  const handleAssignTicket = useCallback(async (id: string, assignedToId: string, assignedToName: string) => {
    try {
      const res = await fetch(`/api/maintenance/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedToId, assignedToName }),
      });
      if (res.ok) {
        setTickets(prev => prev.map(t => t.id === id ? { ...t, assignedToId, assignedToName } : t));
      }
    } catch (err) {
      console.error('Failed to assign ticket to staff:', err);
    }
  }, []);

  const handleAddStaffTask = useCallback(async (taskPayload: any): Promise<StaffTask | null> => {
    try {
      const res = await fetch('/api/staff-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(taskPayload),
      });
      if (res.ok) {
        const created = await res.json();
        setStaffTasks(prev => [created, ...prev]);
        return created;
      }
    } catch (err) {
      console.error('Failed to create staff task:', err);
    }
    return null;
  }, []);

  const handleUpdateStaffTask = useCallback(async (id: string, updates: any): Promise<StaffTask | null> => {
    try {
      const res = await fetch(`/api/staff-tasks/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (res.ok) {
        const updated = await res.json();
        setStaffTasks(prev => prev.map(t => t.id === id ? { ...t, ...updated } : t));
        return updated;
      }
    } catch (err) {
      console.error('Failed to update staff task:', err);
    }
    return null;
  }, []);

  const handleDeleteStaffTask = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/staff-tasks/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setStaffTasks(prev => prev.filter(t => t.id !== id));
      }
    } catch (err) {
      console.error('Failed to delete staff task:', err);
    }
  }, []);

  const handlePayInvoice = useCallback(async (invoiceId: string, paymentMethod: string, status: 'Paid' | 'Desk Payment Requested' = 'Desk Payment Requested') => {
    const today = new Date().toISOString().split('T')[0];
    try {
      const res = await fetch(`/api/invoices/${invoiceId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          paymentMethod,
          paymentChannel: 'Desk',
          paymentDate: status === 'Paid' ? today : null,
        }),
      });
      if (res.ok) {
        setInvoices(prev => prev.map(inv => (inv.id === invoiceId || inv.notes?.includes(invoiceId)) ? {
          ...inv,
          status,
          paymentMethod,
          paymentChannel: 'Desk',
          paymentDate: status === 'Paid' ? today : undefined,
        } : inv));
      }
    } catch (err) {
      console.error('Failed to update invoice payment status:', err);
    }
  }, []);

  const handleUpdateInvoiceStatus = useCallback(async (invoiceId: string, status: 'Paid' | 'Pending' | 'Overdue' | 'Desk Payment Requested', paymentMethod?: string, paymentChannel?: 'Online' | 'Desk', notes?: string) => {
    const today = getTodayIsoDate();
    try {
      const res = await fetch(`/api/invoices/${invoiceId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          paymentMethod,
          paymentDate: status === 'Paid' ? today : undefined,
          paymentChannel,
          notes,
        }),
      });
      if (res.ok) {
        const updatedInvoice = await res.json().catch(() => null);
        setInvoices(prev => prev.map(inv => (inv.id === invoiceId || inv.notes?.includes(invoiceId)) ? {
          ...inv,
          status,
          paymentMethod: status === 'Pending' ? undefined : (updatedInvoice?.paymentMethod ?? paymentMethod ?? inv.paymentMethod),
          paymentDate: status === 'Paid' ? (updatedInvoice?.paymentDate || today) : undefined,
          paymentChannel: status === 'Pending' ? undefined : (updatedInvoice?.paymentChannel ?? paymentChannel ?? inv.paymentChannel),
          notes: updatedInvoice?.notes ?? (notes !== undefined ? notes : inv.notes),
        } : inv));
      }
    } catch (err) {
      console.error('Failed to update invoice status:', err);
    }
  }, []);

  const handleAddExtensionRequest = useCallback(async (newReq: ContractExtensionRequest) => {
    try {
      const res = await fetch('/api/extensions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newReq)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const mappedCreated = {
          ...data,
          requestDate: data.requestDate ? new Date(data.requestDate).toISOString().split('T')[0] : getTodayIsoDate(),
        };
        setExtensionRequests(prev => [mappedCreated, ...prev]);
        return { success: true, request: mappedCreated };
      }
      return { success: false, error: data.error || 'Failed to create extension request' };
    } catch (err) {
      console.error('Failed to create extension request:', err);
      return { success: false, error: 'Network error while submitting extension request' };
    }
  }, []);

  const refreshActivities = useCallback(async () => {
    try {
      const res = await fetch('/api/activities');
      if (res.ok) {
        const aData = await res.json();
        if (Array.isArray(aData)) {
          setActivityLogs(aData);
        }
      }
    } catch {
      // Ignore background activity refresh failures
    }
  }, []);

  const handleApproveExtensionRequest = useCallback(async (
    id: string,
    options?: { customEndDate?: string; durationMonths?: number; reviewNotes?: string; updateDepositIfApplicable?: boolean }
  ) => {
    try {
      const res = await fetch(`/api/extensions/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Approved', ...(options || {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to approve extension request' };
      }
      if (data.request) {
        const formattedReq = {
          ...data.request,
          requestDate: data.request.requestDate ? new Date(data.request.requestDate).toISOString().split('T')[0] : '',
        };
        const supersededSet = new Set<string>(
          Array.isArray(data.supersededRequestIds) ? data.supersededRequestIds : []
        );
        const reviewedAtIso = formattedReq.reviewedAt || new Date().toISOString();
        setExtensionRequests(prev =>
          prev.map(r => {
            if (r.id === id) return formattedReq;
            if (supersededSet.has(r.id)) {
              return {
                ...r,
                status: 'Rejected' as const,
                reviewedBy: formattedReq.reviewedBy,
                reviewedAt: reviewedAtIso,
                reviewNotes: 'Superseded by approved extension request',
              };
            }
            return r;
          })
        );
      }
      if (data.tenant) {
        const mappedTenant = mapTenant(data.tenant);
        setTenants(prev => prev.map(t => (t.id === mappedTenant.id ? mappedTenant : t)));
      }
      refreshActivities();
      setTickets(prev =>
        prev.map(t =>
          t.tenantId === data.request?.tenantId &&
          (t.category === 'Lease/Extension' || t.subject.startsWith('Stay Extension Request'))
            ? { ...t, status: 'Resolved' }
            : t
        )
      );
      return { success: true, ...data };
    } catch (err) {
      console.error('Failed to approve extension request:', err);
      return { success: false, error: 'Network error approving extension request' };
    }
  }, []);

  const handleRejectExtensionRequest = useCallback(async (id: string, reviewNotes?: string) => {
    try {
      const res = await fetch(`/api/extensions/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Rejected', reviewNotes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to reject extension request' };
      }
      if (data.request) {
        const formattedReq = {
          ...data.request,
          requestDate: data.request.requestDate ? new Date(data.request.requestDate).toISOString().split('T')[0] : '',
        };
        setExtensionRequests(prev => prev.map(r => (r.id === id ? formattedReq : r)));
      }
      setTickets(prev =>
        prev.map(t =>
          t.tenantId === data.request?.tenantId &&
          (t.category === 'Lease/Extension' || t.subject.startsWith('Stay Extension Request'))
            ? { ...t, status: 'Resolved' as const }
            : t
        )
      );
      refreshActivities();
      return { success: true, ...data };
    } catch (err) {
      console.error('Failed to reject extension request:', err);
      return { success: false, error: 'Network error rejecting extension request' };
    }
  }, [refreshActivities]);

  const handleAddActivity = useCallback(async (
    type: ActivityLog['type'],
    action: string,
    details: string
  ) => {
    const payload = {
      type,
      action,
      details,
    };
    try {
      const res = await fetch('/api/activities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const created = await res.json();
        setActivityLogs(prev => [created, ...prev]);
      }
    } catch (err) {
      console.error('Failed to log activity:', err);
    }
  }, []);

  const handleAddCatalogItem = useCallback(async (newItem: AddOnService) => {
    try {
      const res = await fetch('/api/addons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newItem.name,
          description: newItem.desc,
          price: String(newItem.priceVal),
          priceLabel: newItem.price,
          type: newItem.type || (newItem.options?.length > 1 ? 'Subscription' : 'One-Time'),
          category: newItem.category,
          iconName: newItem.iconName,
          badge: newItem.badge || null,
          options: newItem.options || [],
          recurring: newItem.recurring || null,
          isActive: newItem.isActive !== undefined ? newItem.isActive : true,
        }),
      });
      if (res.ok) {
        const saved = await res.json();
        const mapped: AddOnService = {
          id: saved.id,
          name: saved.name,
          desc: saved.description || '',
          price: saved.priceLabel || `€${saved.price}`,
          priceVal: Number(saved.price) || 0,
          type: saved.type || (Array.isArray(saved.options) && saved.options.length > 1 ? 'Subscription' : 'One-Time'),
          category: saved.category || 'other',
          iconName: saved.iconName || 'Sparkles',
          badge: saved.badge || undefined,
          options: Array.isArray(saved.options) ? saved.options : [],
          recurring: saved.recurring || undefined,
          isActive: saved.isActive !== undefined ? Boolean(saved.isActive) : true,
        };
        setCatalogItems(prev => [mapped, ...prev]);
      }
    } catch (err) {
      console.error('Failed to create catalog item:', err);
    }
  }, []);

  const handleEditCatalogItem = useCallback(async (updatedItem: AddOnService) => {
    try {
      const res = await fetch(`/api/addons/${updatedItem.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: updatedItem.name,
          description: updatedItem.desc,
          price: String(updatedItem.priceVal),
          priceLabel: updatedItem.price,
          type: updatedItem.type || (updatedItem.options?.length > 1 ? 'Subscription' : 'One-Time'),
          category: updatedItem.category,
          iconName: updatedItem.iconName,
          badge: updatedItem.badge || null,
          options: updatedItem.options || [],
          recurring: updatedItem.recurring !== undefined ? updatedItem.recurring : null,
          isActive: updatedItem.isActive !== undefined ? updatedItem.isActive : true,
        }),
      });
      if (res.ok) {
        const saved = await res.json();
        const mapped: AddOnService = {
          id: saved.id,
          name: saved.name,
          desc: saved.description || '',
          price: saved.priceLabel || `€${saved.price}`,
          priceVal: Number(saved.price) || 0,
          type: saved.type || (Array.isArray(saved.options) && saved.options.length > 1 ? 'Subscription' : 'One-Time'),
          category: saved.category || 'other',
          iconName: saved.iconName || 'Sparkles',
          badge: saved.badge || undefined,
          options: Array.isArray(saved.options) ? saved.options : [],
          recurring: saved.recurring || undefined,
          isActive: saved.isActive !== undefined ? Boolean(saved.isActive) : true,
        };
        setCatalogItems(prev => prev.map(i => i.id === updatedItem.id ? mapped : i));
      }
    } catch (err) {
      console.error('Failed to edit catalog item:', err);
    }
  }, []);

  const handleDeleteCatalogItem = useCallback(async (id: string) => {
    try {
      await fetch(`/api/addons/${id}`, { method: 'DELETE' });
      setCatalogItems(prev => prev.filter(i => i.id !== id));
    } catch (err) {
      console.error('Failed to delete catalog item:', err);
    }
  }, []);

  const handleAddNotification = useCallback(async (notification: Notification) => {
    try {
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const { id, readCount: _ignoredRead, ...rest } = notification as any;
      const payload = uuidRegex.test(String(id || '')) ? { id, ...rest } : rest;

      const res = await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const created = data.notification || data;
        setNotifications(prev => [created, ...prev]);
        return {
          success: true,
          notification: created,
          emailDispatchError: data.emailDispatchError || null,
        };
      }
      return { success: false, error: data.error || 'Failed to save notification' };
    } catch (err) {
      console.error('Failed to send notification:', err);
      return { success: false, error: 'Network error sending notification' };
    }
  }, []);

  const handleUpdateSettings = useCallback(async (nextSettings: AppSettings) => {
    try {
      const payload = {
        lockSingleUseTermsTo6Months: Boolean(nextSettings.lockSingleUseTermsTo6Months),
        requiresNotice24To48Hours: Boolean(nextSettings.requiresNotice24To48Hours),
        enforceGdprAnonymization: true,
        enableTwoFactorAuthLock: Boolean(nextSettings.enableTwoFactorAuthLock),
        pricingTiers: nextSettings.pricingTiers,
      };
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to save settings' };
      }
      setSettings(prev => ({ ...prev, ...data, enforceGdprAnonymization: true }));
      return { success: true, settings: data };
    } catch (err) {
      console.error('Failed to save settings:', err);
      return { success: false, error: 'Network error saving settings' };
    }
  }, []);

  const value = {
    tenants, setTenants,
    notifications, setNotifications,
    addOnRequests, setAddOnRequests,
    housekeepings, setHousekeepings,
    tickets, setTickets,
    invoices, setInvoices,
    activityLogs, setActivityLogs,
    policies, setPolicies,
    settings, setSettings,
    catalogItems, setCatalogItems,
    extensionRequests, setExtensionRequests,
    staffTasks, setStaffTasks,
    searchTerm, setSearchTerm,
    isLoading,
    onAddActivity: handleAddActivity,
    onAddNotification: handleAddNotification,
    onCreateTenant: handleCreateTenant,
    onUpdateTenant: handleUpdateTenant,
    onDeleteTenant: handleDeleteTenant,
    onCreateInvoice: handleCreateInvoice,
    onAddInvoice: handleCreateInvoice,
    onSendInvoiceToTenant: handleSendInvoiceToTenant,
    onAddAddOnRequest: handleAddAddOnRequest,
    onUpdateAddOnRequest: handleUpdateAddOnRequest,
    onAddCatalogItem: handleAddCatalogItem,
    onEditCatalogItem: handleEditCatalogItem,
    onDeleteCatalogItem: handleDeleteCatalogItem,
    onAddHousekeeping: handleAddHousekeeping,
    onUpdateHousekeeping: handleUpdateHousekeeping,
    onAddTicket: handleAddTicket,
    onUpdateTicketStatus: handleUpdateTicketStatus,
    onAssignTicket: handleAssignTicket,
    onAddStaffTask: handleAddStaffTask,
    onUpdateStaffTask: handleUpdateStaffTask,
    onDeleteStaffTask: handleDeleteStaffTask,
    onPayInvoice: handlePayInvoice,
    onUpdateInvoiceStatus: handleUpdateInvoiceStatus,
    onAddExtensionRequest: handleAddExtensionRequest,
    onApproveExtensionRequest: handleApproveExtensionRequest,
    onRejectExtensionRequest: handleRejectExtensionRequest,
    onUpdateSettings: handleUpdateSettings,
    onCreatePolicy: async (policy: Omit<PolicyFAQ, 'id'>) => {
      try {
        const res = await fetch('/api/policies', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(policy),
        });
        if (res.ok) {
          const newPolicy = await res.json();
          setPolicies(prev => [...prev, newPolicy]);
          handleAddActivity('tenant', 'Added Policy', `Added new policy in category ${policy.category}`);
        }
      } catch (err) { console.error(err); }
    },
    onUpdatePolicy: async (policy: PolicyFAQ) => {
      try {
        const res = await fetch(`/api/policies/${policy.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(policy),
        });
        if (res.ok) {
          const updated = await res.json();
          setPolicies(prev => prev.map(p => p.id === policy.id ? updated : p));
          handleAddActivity('tenant', 'Updated Policy', `Updated policy: ${policy.question}`);
        }
      } catch (err) { console.error(err); }
    },
    onDeletePolicy: async (id: string) => {
      try {
        const res = await fetch(`/api/policies/${id}`, { method: 'DELETE' });
        if (res.ok) {
          setPolicies(prev => prev.filter(p => p.id !== id));
          handleAddActivity('tenant', 'Deleted Policy', `Deleted policy ID ${id}`);
        }
      } catch (err) { console.error(err); }
    },
  };

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}

export function useDashboardContext() {
  return useContext(DashboardContext);
}
