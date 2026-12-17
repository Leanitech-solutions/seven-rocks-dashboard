"use client";
import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import ResidentPortal from '../../components/ResidentPortal';
import { ResidentPortalSkeleton } from '../../components/Skeleton';
import { Tenant, AddOnRequest, HousekeepingRequest, SupportTicket, Invoice, Notification, ContractExtensionRequest, AddOnService } from '../../types';

export default function PortalPage() {
  const router = useRouter();

  const [isLoading, setIsLoading] = useState(true);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [addOnRequests, setAddOnRequests] = useState<AddOnRequest[]>([]);
  const [housekeepings, setHousekeepings] = useState<HousekeepingRequest[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [extensionRequests, setExtensionRequests] = useState<ContractExtensionRequest[]>([]);
  const [catalogItems, setCatalogItems] = useState<AddOnService[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [portalSettings, setPortalSettings] = useState<any>({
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
    },
  });

  const loadData = useCallback(async () => {
    try {
      // 1. Verify session
      const meRes = await fetch('/api/me', { cache: 'no-store' });
      if (!meRes.ok) { router.push('/'); return; }
      const meData = await meRes.json();
      if (!meData.authenticated) { router.push('/'); return; }

      // 2. Load tenant profile
      const profileRes = await fetch('/api/me/tenant', { cache: 'no-store' });
      if (profileRes.ok) {
        const profileData = await profileRes.json();
        if (profileData.tenant) {
          setTenant(profileData.tenant);
        } else {
          // No tenant profile yet — show a minimal pending state
          setTenant({
            id: meData.user.id,
            name: meData.user.name || meData.user.email.split('@')[0],
            email: meData.user.email,
            phone: '',
            roomNumber: 'Awaiting Assignment',
            building: 'Main Residence',
            status: 'Pending',
            contractStartDate: '',
            contractEndDate: '',
            contractLengthMonths: 6,
            idDocumentUrl: '',
            hasExtraPerson: false,
            depositStatus: 'Pending',
            depositAmount: 0,
            monthlyRent: 0,
            oneTimeAdminFee: 90,
            activeAddOns: [],
            contractUrl: '',
            contractFileName: '',
            additionalDocs: [],
            checkInImages: [],
            checkOutImages: [],
            inventoryItems: [],
            stayHistory: [],
          });
        }
      }

      // 3. Load all tenant-specific data
      const dataRes = await fetch('/api/me/data', { cache: 'no-store' });
      if (dataRes.ok) {
        const d = await dataRes.json();
        setAddOnRequests(d.addOnRequests || []);
        setHousekeepings(d.housekeepings || []);
        setTickets(d.tickets || []);
        setInvoices(d.invoices || []);
        setNotifications(d.notifications || []);
        setExtensionRequests(d.extensionRequests || []);
        setCatalogItems(d.catalogItems || []);
        if (d.settings) setPortalSettings(d.settings);
      }

      // 4. Load public policies
      const polRes = await fetch('/api/policies');
      if (polRes.ok) {
        const p = await polRes.json();
        setPolicies(p);
      }
    } catch (err) {
      console.error('Portal load error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  const lastRefreshRef = useRef<number>(0);

  const triggerRevalidate = useCallback((minGapMs = 3000) => {
    const now = Date.now();
    if (now - lastRefreshRef.current < minGapMs) return;
    lastRefreshRef.current = now;
    void loadData();
  }, [loadData]);

  useEffect(() => {
    lastRefreshRef.current = Date.now();
    void loadData();

    const onFocus = () => triggerRevalidate(3000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerRevalidate(3000);
      }
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        triggerRevalidate(25000);
      }
    }, 30000);

    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(pollTimer);
    };
  }, [loadData, triggerRevalidate]);

  const handleLogout = async () => {
    try { await fetch('/api/logout', { method: 'POST' }); } catch {}
    router.push('/');
  };

  const handleAddAddOnRequest = async (newReq: AddOnRequest) => {
    try {
      const res = await fetch('/api/addon-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId: newReq.tenantId, serviceId: newReq.serviceId }),
      });
      if (res.ok) {
        const saved = await res.json();
        setAddOnRequests(prev => [{
          ...newReq,
          id: saved.id,
          status: 'Pending',
          paymentStatus: 'Unpaid',
        }, ...prev]);
      }
    } catch (err) { console.error('Failed to submit add-on request:', err); }
  };

  const handleDeleteAddOnRequest = async (reqId: string) => {
    try {
      const res = await fetch(`/api/addon-requests/${reqId}`, { method: 'DELETE' });
      if (res.ok) {
        setAddOnRequests(prev => prev.filter(r => r.id !== reqId));
      }
    } catch (err) { console.error('Failed to delete add-on request:', err); }
  };

  const handleAddHousekeeping = async (newHkp: HousekeepingRequest) => {
    try {
      const res = await fetch('/api/housekeeping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: newHkp.tenantId,
          date: newHkp.scheduleDate,
          frequency: newHkp.frequency,
          timeSlot: newHkp.timeSlot || null,
          cleaningType: newHkp.cleaningType || null,
          priceValue: newHkp.priceValue,
          specialInstructions: newHkp.notes || '',
          status: 'Pending',
          generateRecurringCount: (newHkp as any).generateRecurringCount || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        return { success: false, error: data?.error || 'Failed to schedule housekeeping' };
      }
      const rows = Array.isArray(data) ? data : [data];
      const createdItems = rows.filter(Boolean).map((saved: any) => ({
        ...newHkp,
        id: saved.id,
        scheduleDate: saved.date || newHkp.scheduleDate,
        frequency: saved.frequency === 'Bi-Weekly' ? 'Bi-Monthly' : (saved.frequency || newHkp.frequency),
        timeSlot: saved.timeSlot || newHkp.timeSlot,
        cleaningType: saved.cleaningType || newHkp.cleaningType,
        parentRequestId: saved.parentRequestId || undefined,
        status: saved.status || 'Pending',
      }));
      setHousekeepings(prev => [...createdItems, ...prev]);
      return { success: true, items: createdItems };
    } catch (err) {
      console.error('Failed to submit housekeeping:', err);
      return { success: false, error: 'Network error submitting housekeeping' };
    }
  };

  const handleDeleteHousekeeping = async (id: string) => {
    try {
      const res = await fetch(`/api/housekeeping/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setHousekeepings(prev => prev.filter(h => h.id !== id));
      }
    } catch (err) { console.error('Failed to delete housekeeping:', err); }
  };

  const handleAddTicket = async (newTck: SupportTicket) => {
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
          status: 'Open',
        }),
      });
      if (res.ok) {
        const saved = await res.json();
        setTickets(prev => [{ ...newTck, id: saved.id, category: saved.category || newTck.category || 'Other' }, ...prev]);
        return { success: true };
      }
      const errData = await res.json().catch(() => ({}));
      return { success: false, error: errData.error || 'Failed to submit ticket' };
    } catch (err) {
      console.error('Failed to submit ticket:', err);
      return { success: false, error: 'Network error submitting ticket' };
    }
  };

  const handlePayInvoice = async (invoiceId: string, paymentMethod: string, status: string = 'Desk Payment Requested') => {
    try {
      const res = await fetch(`/api/invoices/${invoiceId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          paymentMethod,
          paymentChannel: 'Desk',
          paymentDate: status === 'Paid' ? new Date().toISOString().split('T')[0] : null,
        }),
      });
      if (res.ok) {
        setInvoices(prev => prev.map(inv =>
          (inv.id === invoiceId || inv.notes?.includes(invoiceId)) ? { ...inv, status: status as any, paymentMethod, paymentChannel: 'Desk' } : inv
        ));
      }
    } catch (err) { console.error('Failed to request desk invoice:', err); }
  };

  const handleAddExtensionRequest = async (newReq: ContractExtensionRequest) => {
    try {
      const res = await fetch('/api/extensions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newReq),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const formattedReq: ContractExtensionRequest = {
          ...data,
          requestDate: data.requestDate ? new Date(data.requestDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
        };
        setExtensionRequests(prev => [formattedReq, ...prev]);
        return { success: true, request: formattedReq };
      }
      return { success: false, error: data.error || 'Failed to submit extension request' };
    } catch (err) {
      console.error('Failed to submit extension:', err);
      return { success: false, error: 'Network error submitting extension request' };
    }
  };

  if (isLoading) {
    return <ResidentPortalSkeleton />;
  }

  if (!tenant) return null;

  return (
    <ResidentPortal
      tenant={tenant}
      addOnRequests={addOnRequests}
      catalogItems={catalogItems}
      housekeepings={housekeepings}
      tickets={tickets}
      invoices={invoices}
      notifications={notifications}
      settings={portalSettings}
      onLogout={handleLogout}
      onAddAddOnRequest={handleAddAddOnRequest}
      onDeleteAddOnRequest={handleDeleteAddOnRequest}
      onAddHousekeeping={handleAddHousekeeping}
      onDeleteHousekeeping={handleDeleteHousekeeping}
      onAddTicket={handleAddTicket}
      onPayInvoice={handlePayInvoice}
      onUpdateTenant={setTenant}
      extensionRequests={extensionRequests}
      onAddExtensionRequest={handleAddExtensionRequest}
      policies={policies}
    />
  );
}
