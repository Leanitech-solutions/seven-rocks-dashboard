"use client";

import React, { useState, useEffect, useMemo } from 'react';
import HelpTooltip from './HelpTooltip';
import { 
  ClipboardCheck, 
  CheckCircle2, 
  Clock, 
  ShieldCheck, 
  Search, 
  Filter, 
  Check, 
  X, 
  Info, 
  Building2, 
  User, 
  Calendar,
  AlertCircle,
  ExternalLink,
  ChevronDown,
  Download,
  LogOut,
  RotateCcw,
  Loader2,
  CalendarPlus,
  Trash2
} from 'lucide-react';
import { Tenant, TenantVerificationChecklist, VerificationCheckpoint, ContractExtensionRequest, Invoice } from '../types';
import { getTenantPiiInfo } from '../lib/pii';
import { addLeaseMonths, calculateLeaseMonths, formatDisplayDate, getTodayIsoDate } from '../lib/dates';
import { formatSuiteLabel } from '../lib/formatId';
import CsvExportModal from './CsvExportModal';

interface StaffVerificationViewProps {
  tenants: Tenant[];
  invoices?: Invoice[];
  onUpdateTenant: (tenant: Tenant) => Promise<void> | void;
  onAddActivity?: (type: 'tenant' | 'billing' | 'ticket' | 'notification' | 'addon', action: string, details?: string) => void;
  searchTerm?: string;
  setSearchTerm?: (val: string) => void;
  extensionRequests?: ContractExtensionRequest[];
  onApproveExtensionRequest?: (id: string, options?: { customEndDate?: string; durationMonths?: number; reviewNotes?: string; updateDepositIfApplicable?: boolean }) => Promise<any>;
  onRejectExtensionRequest?: (id: string, reviewNotes?: string) => Promise<any>;
}

type CheckpointKey = keyof TenantVerificationChecklist;

const CHECKPOINTS: { key: CheckpointKey; label: string; description: string }[] = [
  { key: 'rentReceived', label: 'Rent Received', description: 'Initial rent receipt verified against PMS / banking records.' },
  { key: 'securityDeposit', label: 'Security Deposit', description: 'Holding deposit confirmed received by operations.' },
  { key: 'adminFee', label: 'Admin Setup Fee', description: 'Mandatory tenant onboarding / administration fee verified.' },
  { key: 'handoverInspected', label: 'Handover Inspected', description: 'Unit check-in photos & apartment inventory verified.' },
  { key: 'finalDeparture', label: 'Departure Clearance', description: 'Final key return, room inspection & account clearance.' },
];

export default function StaffVerificationView({
  tenants,
  invoices = [],
  onUpdateTenant,
  onAddActivity,
  searchTerm: parentSearchTerm,
  setSearchTerm: parentSetSearchTerm,
  extensionRequests = [],
  onApproveExtensionRequest,
  onRejectExtensionRequest,
}: StaffVerificationViewProps) {
  const [localSearch, setLocalSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'needs_action' | 'fully_cleared' | 'Checked-In' | 'Pending' | 'Checked-Out'>('all');
  const [currentUser, setCurrentUser] = useState<{ name: string; email: string }>({ name: 'Ops Staff', email: 'staff@sevenrocks.com' });
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);

  // Check-Out Modal state
  const [checkoutModalTenant, setCheckoutModalTenant] = useState<Tenant | null>(null);
  const [checkoutDate, setCheckoutDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [checkoutNotes, setCheckoutNotes] = useState<string>('');
  const [keysReturned, setKeysReturned] = useState<boolean>(true);
  const [roomInspected, setRoomInspected] = useState<boolean>(true);
  const [markDepartureApproved, setMarkDepartureApproved] = useState<boolean>(true);
  const [acknowledgeOpenPayments, setAcknowledgeOpenPayments] = useState<boolean>(false);
  const [isProcessingCheckout, setIsProcessingCheckout] = useState<boolean>(false);

  // Lease Extension Modal state
  const [extensionModalTenant, setExtensionModalTenant] = useState<Tenant | null>(null);
  const [extensionDurationMonths, setExtensionDurationMonths] = useState<number>(3);
  const [customExtensionDate, setCustomExtensionDate] = useState<string>('');
  const [isCustomExtensionDate, setIsCustomExtensionDate] = useState<boolean>(false);
  const [extensionNotes, setExtensionNotes] = useState<string>('');
  const [updateDepositIfApplicable, setUpdateDepositIfApplicable] = useState<boolean>(true);
  const [isProcessingExtension, setIsProcessingExtension] = useState<boolean>(false);
  const [isPurgingTtl, setIsPurgingTtl] = useState<boolean>(false);

  const effectiveSearch = parentSearchTerm !== undefined ? parentSearchTerm : localSearch;
  const updateSearch = parentSetSearchTerm || setLocalSearch;

  // Retrieve current logged in staff details for audit trail
  useEffect(() => {
    fetch('/api/me')
      .then(res => res.json())
      .then(data => {
        if (data.user) {
          setCurrentUser({
            name: data.user.name || data.user.email?.split('@')[0] || 'Staff Ops',
            email: data.user.email || 'staff@sevenrocks.com'
          });
        }
      })
      .catch(() => {});
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Ensure every tenant has a verification checklist object
  const getChecklist = (t: Tenant): TenantVerificationChecklist => {
    const base = t.verificationChecklist || {
      rentReceived: { status: 'Pending' },
      securityDeposit: { status: t.depositStatus === 'Paid' ? 'Approved' : 'Pending' },
      adminFee: { status: 'Pending' },
      finalDeparture: { status: t.status === 'Checked-Out' ? 'Approved' : 'Pending' },
    };
    return {
      ...base,
      handoverInspected: base.handoverInspected || {
        status: ((t.checkInImages?.length || 0) > 0 && (t.inventoryItems?.length || 0) > 0) ? 'Approved' : 'Pending',
      },
    };
  };

  // Filtered tenants list
  const filteredTenants = useMemo(() => {
    return tenants.filter(t => {
      const q = effectiveSearch.toLowerCase().trim();
      const matchesSearch = !q || 
        t.name.toLowerCase().includes(q) ||
        t.roomNumber.toLowerCase().includes(q) ||
        t.building.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q);

      if (!matchesSearch) return false;

      const cl = getChecklist(t);
      const isComplete = cl.rentReceived.status === 'Approved' &&
                         cl.securityDeposit.status === 'Approved' &&
                         cl.adminFee.status === 'Approved';

      if (statusFilter === 'needs_action') {
        return !isComplete;
      }
      if (statusFilter === 'fully_cleared') {
        return isComplete;
      }
      if (statusFilter === 'Checked-In' || statusFilter === 'Pending' || statusFilter === 'Checked-Out') {
        return t.status === statusFilter;
      }
      return true;
    });
  }, [tenants, effectiveSearch, statusFilter]);

  // Overall metrics
  const metrics = useMemo(() => {
    let rentApproved = 0;
    let depositApproved = 0;
    let feeApproved = 0;
    let departureApproved = 0;
    let checkedOutCount = 0;

    tenants.forEach(t => {
      const cl = getChecklist(t);
      if (cl.rentReceived.status === 'Approved') rentApproved++;
      if (cl.securityDeposit.status === 'Approved') depositApproved++;
      if (cl.adminFee.status === 'Approved') feeApproved++;
      if (cl.finalDeparture.status === 'Approved') departureApproved++;
      if (t.status === 'Checked-Out') checkedOutCount++;
    });

    return {
      total: tenants.length,
      rentApproved,
      depositApproved,
      feeApproved,
      departureApproved,
      checkedOutCount,
    };
  }, [tenants]);

  // Check-Out Modal handlers
  const openCheckoutModal = (t: Tenant) => {
    setCheckoutModalTenant(t);
    setCheckoutDate(getTodayIsoDate());
    setCheckoutNotes('');
    setKeysReturned(true);
    setRoomInspected(true);
    setMarkDepartureApproved(true);
    setAcknowledgeOpenPayments(false);
  };

  const closeCheckoutModal = () => {
    if (isProcessingCheckout) return;
    setCheckoutModalTenant(null);
  };

  const handleConfirmCheckout = async () => {
    if (!checkoutModalTenant) return;
    setIsProcessingCheckout(true);
    setUpdatingId(`${checkoutModalTenant.id}-checkout`);

    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const currentChecklist = getChecklist(checkoutModalTenant);

    const updatedChecklist: TenantVerificationChecklist = {
      ...currentChecklist,
      ...(markDepartureApproved ? {
        finalDeparture: {
          status: 'Approved',
          approvedBy: currentUser.name,
          approvedAt: nowStr
        }
      } : {})
    };

    const updatedTenant: Tenant = {
      ...checkoutModalTenant,
      status: 'Checked-Out',
      verificationChecklist: updatedChecklist
    };

    try {
      let checkoutApiResult: any = null;
      try {
        const res = await fetch('/api/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenantId: checkoutModalTenant.id,
            checkoutDate,
            notes: checkoutNotes,
            keysReturned,
            roomInspected,
            markDepartureApproved,
          }),
        });
        if (res.ok) {
          checkoutApiResult = await res.json();
        }
      } catch (e) {
        console.warn('API checkout route call warning:', e);
      }

      const purgeDate30Str = checkoutApiResult?.retention?.purgeDate30 ||
        new Date(new Date(checkoutDate).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      const mergedChecklist: TenantVerificationChecklist = {
        ...(checkoutApiResult?.tenant?.verificationChecklist || {}),
        ...updatedChecklist,
      };
      const existingHistory = Array.isArray(checkoutModalTenant.stayHistory) ? [...checkoutModalTenant.stayHistory] : [];
      const nextHistory = [
        ...existingHistory,
        {
          type: 'checkout',
          fromEnd: checkoutModalTenant.contractEndDate || undefined,
          toEnd: checkoutDate,
          roomNumber: checkoutModalTenant.roomNumber || undefined,
          updatedAt: new Date().toISOString(),
          updatedBy: currentUser.name,
          notes: checkoutNotes.trim() || 'Resident checked out via Verification matrix',
        },
      ];

      await onUpdateTenant({
        ...updatedTenant,
        verificationChecklist: mergedChecklist,
        stayHistory: nextHistory,
        checkedOutAt: checkoutDate,
        dataRetentionDays: 30,
        scheduledDataPurgeDate: purgeDate30Str,
      });

      const emailNotice = checkoutApiResult?.emailSent
        ? ' Post-checkout data retention email sent (30d default / 90d TTL).'
        : ' Post-checkout retention notice registered (30d default / 90d TTL).';
      showToast(`Resident ${checkoutModalTenant.name} checked out.${emailNotice}`);
      setCheckoutModalTenant(null);
    } catch (err: any) {
      showToast(`Error processing checkout: ${err.message || 'Network error'}`);
    } finally {
      setIsProcessingCheckout(false);
      setUpdatingId(null);
    }
  };

  const handleRunTtlPurge = async () => {
    setIsPurgingTtl(true);
    try {
      const res = await fetch('/api/cron/purge-expired-tenants', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        if (data.purgedCount > 0) {
          showToast(`Automated TTL purge executed: Purged ${data.purgedCount} expired resident record(s).`);
          window.location.reload();
        } else {
          showToast('TTL check complete: No expired resident records pending purge.');
        }
      } else {
        showToast(`TTL purge warning: ${data.error || 'Failed to run purge'}`);
      }
    } catch (err: any) {
      showToast(`Error running TTL purge: ${err.message || 'Network error'}`);
    } finally {
      setIsPurgingTtl(false);
    }
  };

  const handleRevertCheckout = async (tenant: Tenant) => {
    if (!confirm(`Are you sure you want to revert check-out and restore ${tenant.name} (${tenant.roomNumber}) to Checked-In status?`)) {
      return;
    }

    setUpdatingId(`${tenant.id}-revert`);
    const currentChecklist = getChecklist(tenant);

    const updatedTenant: Tenant = {
      ...tenant,
      status: 'Checked-In',
      verificationChecklist: {
        ...currentChecklist,
        finalDeparture: {
          status: 'Pending',
          approvedBy: undefined,
          approvedAt: undefined
        }
      }
    };

    try {
      await onUpdateTenant(updatedTenant);
      if (onAddActivity) {
        onAddActivity(
          'tenant',
          'Reverted Check-Out',
          `${currentUser.name} restored ${tenant.name} (${tenant.roomNumber}) back to Checked-In.`
        );
      }
      showToast(`${tenant.name} restored to Checked-In status.`);
    } catch (err: any) {
      showToast(`Error reverting check-out: ${err.message || 'Network error'}`);
    } finally {
      setUpdatingId(null);
    }
  };

  // --- Lease Extension Helpers & Handlers ---
  const openExtensionModal = (t: Tenant) => {
    const pendingReq = extensionRequests?.find(r => r.tenantId === t.id && r.status === 'Pending');
    setExtensionModalTenant(t);
    if (pendingReq) {
      const baseEnd = t.contractEndDate || pendingReq.currentEndDate || getTodayIsoDate();
      const standardProposed = addLeaseMonths(baseEnd, pendingReq.requestedDurationMonths || 3);
      const usesCustomDate = Boolean(pendingReq.newEndDate && pendingReq.newEndDate !== standardProposed);
      setExtensionDurationMonths(pendingReq.requestedDurationMonths || 3);
      setIsCustomExtensionDate(usesCustomDate);
      setCustomExtensionDate(usesCustomDate ? pendingReq.newEndDate : '');
      setExtensionNotes(pendingReq.notes ? `Resident Online Request: "${pendingReq.notes}"` : '');
    } else {
      setExtensionDurationMonths(3);
      setIsCustomExtensionDate(false);
      setCustomExtensionDate('');
      setExtensionNotes('');
    }
    setUpdateDepositIfApplicable(true);
  };

  const closeExtensionModal = () => {
    if (isProcessingExtension) return;
    setExtensionModalTenant(null);
  };

  const extMonthlyRent = useMemo(() => {
    if (!extensionModalTenant) return 1200;
    return Number(extensionModalTenant.monthlyRent || 1200);
  }, [extensionModalTenant]);

  const extCurrentEnd = useMemo(() => {
    if (!extensionModalTenant) return '';
    return extensionModalTenant.contractEndDate || getTodayIsoDate();
  }, [extensionModalTenant]);

  const extProposedEndDate = useMemo(() => {
    if (!extensionModalTenant) return '';
    if (isCustomExtensionDate && customExtensionDate) {
      return customExtensionDate;
    }
    return addLeaseMonths(extCurrentEnd, extensionDurationMonths);
  }, [extensionModalTenant, extCurrentEnd, extensionDurationMonths, isCustomExtensionDate, customExtensionDate]);

  const extCurrentMonths = useMemo(() => {
    if (!extensionModalTenant) return 6;
    if (extensionModalTenant.contractStartDate && extensionModalTenant.contractEndDate) {
      return calculateLeaseMonths(extensionModalTenant.contractStartDate, extensionModalTenant.contractEndDate);
    }
    return extensionModalTenant.contractLengthMonths || 6;
  }, [extensionModalTenant]);

  const extNewTotalMonths = useMemo(() => {
    if (!extensionModalTenant) return 0;
    if (isCustomExtensionDate && customExtensionDate) {
      const start = extensionModalTenant.contractStartDate || getTodayIsoDate();
      return calculateLeaseMonths(start, customExtensionDate);
    }
    if (extensionModalTenant.contractStartDate && extProposedEndDate) {
      return calculateLeaseMonths(extensionModalTenant.contractStartDate, extProposedEndDate);
    }
    return Number((extCurrentMonths + extensionDurationMonths).toFixed(1));
  }, [extensionModalTenant, extCurrentMonths, extensionDurationMonths, isCustomExtensionDate, customExtensionDate]);

  const extCurrentDeposit = useMemo(() => {
    if (!extensionModalTenant) return 0;
    return Number(extensionModalTenant.depositAmount || (extMonthlyRent * (extCurrentMonths < 6 ? 1.5 : 2)));
  }, [extensionModalTenant, extMonthlyRent, extCurrentMonths]);

  const extLongStayDeposit = useMemo(() => {
    return extMonthlyRent * 2;
  }, [extMonthlyRent]);

  const extDepositNeedsUpgrade = useMemo(() => {
    return extNewTotalMonths >= 6 && extCurrentMonths < 6 && extCurrentDeposit < extLongStayDeposit;
  }, [extNewTotalMonths, extCurrentMonths, extCurrentDeposit, extLongStayDeposit]);

  const handleConfirmExtension = async () => {
    if (!extensionModalTenant) return;
    setIsProcessingExtension(true);
    setUpdatingId(`${extensionModalTenant.id}-extension`);

    try {
      const finalEndDate = extProposedEndDate;
      if (!finalEndDate || finalEndDate <= extCurrentEnd) {
        showToast(`Proposed end date must be after current end date (${extCurrentEnd}).`);
        return;
      }

      const pendingReq = extensionRequests?.find(r => r.tenantId === extensionModalTenant.id && r.status === 'Pending');

      if (pendingReq) {
        const approvalPayload = {
          ...(isCustomExtensionDate ? { customEndDate: customExtensionDate } : { durationMonths: extensionDurationMonths }),
          reviewNotes: extensionNotes.trim() || undefined,
          updateDepositIfApplicable,
        };
        if (onApproveExtensionRequest) {
          const result = await onApproveExtensionRequest(pendingReq.id, approvalPayload);
          if (!result?.success) {
            throw new Error(result?.error || 'Failed to approve extension request');
          }
        } else {
          const res = await fetch(`/api/extensions/${pendingReq.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'Approved', ...approvalPayload }),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Failed to approve extension request');
          }
        }
      } else {
        const finalMonthsInt = Math.max(1, Math.round(extNewTotalMonths));
        const finalDeposit = (extDepositNeedsUpgrade && updateDepositIfApplicable) ? extLongStayDeposit : extensionModalTenant.depositAmount;
        const currentHistory = Array.isArray(extensionModalTenant.stayHistory) ? [...extensionModalTenant.stayHistory] : [];
        if (currentHistory.length === 0 && extensionModalTenant.contractStartDate && extCurrentEnd) {
          currentHistory.push({
            type: 'initial',
            fromEnd: extensionModalTenant.contractStartDate,
            toEnd: extCurrentEnd,
            months: extCurrentMonths,
            roomNumber: extensionModalTenant.roomNumber || undefined,
            updatedBy: 'System',
            updatedAt: new Date().toISOString(),
            notes: 'Initial lease term',
          });
        }
        currentHistory.push({
          type: 'extension',
          fromEnd: extCurrentEnd,
          toEnd: finalEndDate,
          months: calculateLeaseMonths(extCurrentEnd, finalEndDate),
          roomNumber: extensionModalTenant.roomNumber || undefined,
          updatedAt: new Date().toISOString(),
          updatedBy: currentUser.name,
          notes: extensionNotes.trim() || 'Direct staff lease extension',
        });

        const updatedTenant: Tenant = {
          ...extensionModalTenant,
          contractEndDate: finalEndDate,
          contractLengthMonths: finalMonthsInt,
          depositAmount: finalDeposit,
          stayHistory: currentHistory,
        };
        await onUpdateTenant(updatedTenant);

        if (onAddActivity) {
          const notesStr = extensionNotes.trim() ? ` Notes: "${extensionNotes.trim()}".` : '';
          const depositStr = (extDepositNeedsUpgrade && updateDepositIfApplicable)
            ? ` Security deposit updated to €${extLongStayDeposit.toFixed(2)} (2.0x long-stay rule for >=6mo).`
            : '';
          onAddActivity(
            'tenant',
            'Extended Resident Lease',
            `${currentUser.name} extended lease for ${extensionModalTenant.name} (${formatSuiteLabel(extensionModalTenant.roomNumber)}) through ${finalEndDate} (Total: ${extNewTotalMonths} months).${depositStr}${notesStr}`
          );
        }
      }

      showToast(`Successfully extended lease for ${extensionModalTenant.name} until ${finalEndDate}.`);
      setExtensionModalTenant(null);
    } catch (err: any) {
      console.error('Error extending lease:', err);
      showToast(`Error processing extension: ${err.message || 'Network error'}`);
    } finally {
      setIsProcessingExtension(false);
      setUpdatingId(null);
    }
  };

  const handleDeclineExtension = async (pendingReq: ContractExtensionRequest) => {
    if (!extensionModalTenant || !onRejectExtensionRequest) return;
    setIsProcessingExtension(true);
    try {
      const res = await onRejectExtensionRequest(pendingReq.id, extensionNotes.trim() || undefined);
      if (!res?.success) {
        throw new Error(res?.error || 'Failed to decline extension request');
      }
      showToast(`Declined lease extension request for ${extensionModalTenant.name}.`);
      setExtensionModalTenant(null);
    } catch (err: any) {
      showToast(`Error declining request: ${err.message || 'Network error'}`);
    } finally {
      setIsProcessingExtension(false);
    }
  };

  // Handle toggling verification status
  const handleToggleCheckpoint = async (tenant: Tenant, key: CheckpointKey) => {
    const currentChecklist = getChecklist(tenant);
    const current = currentChecklist[key] || { status: 'Pending' };
    const willApprove = current.status !== 'Approved';

    if (key === 'finalDeparture' && willApprove && tenant.status !== 'Checked-Out') {
      showToast('Use the "Check Out" button to process Departure Clearance for a Checked-In resident.');
      return;
    }

    const actionKey = `${tenant.id}-${key}`;
    setUpdatingId(actionKey);

    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);

    const updatedCheckpoint: VerificationCheckpoint = willApprove ? {
      status: 'Approved',
      approvedBy: currentUser.name,
      approvedAt: nowStr
    } : {
      status: 'Pending',
      approvedBy: undefined,
      approvedAt: undefined
    };

    const newChecklist: TenantVerificationChecklist = {
      ...currentChecklist,
      [key]: updatedCheckpoint
    };

    // Keep depositStatus in sync if securityDeposit was modified
    let newDepositStatus = tenant.depositStatus;
    if (key === 'securityDeposit') {
      newDepositStatus = willApprove ? 'Paid' : 'Pending';
    }

    const updatedTenant: Tenant = {
      ...tenant,
      depositStatus: newDepositStatus,
      verificationChecklist: newChecklist
    };

    try {
      await onUpdateTenant(updatedTenant);
      const label = CHECKPOINTS.find(c => c.key === key)?.label || key;
      const statusText = willApprove ? 'Approved' : 'Marked Pending';
      showToast(`${label} for ${tenant.name} ${statusText}.`);
      
      if (onAddActivity) {
        onAddActivity(
          'tenant',
          `Verification ${statusText}`,
          `${currentUser.name} ${statusText.toLowerCase()} ${label} for ${tenant.name} (${tenant.roomNumber}).`
        );
      }
    } catch (err: any) {
      showToast(`Error updating verification: ${err.message || 'Network error'}`);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#3C3C2A] text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center space-x-3 text-xs font-bold border border-white/10 animate-slide-up">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-[#5A5A40] rounded-2xl p-6 text-white flex flex-col md:flex-row md:items-center justify-between shadow-brand border border-[#4A4A33]">
        <div className="space-y-1">
          <div className="flex items-center space-x-2.5">
            <ClipboardCheck className="h-6 w-6 text-emerald-300" />
            <h2 className="text-xl font-bold font-serif tracking-tight !text-white">Staff Verification Checklist</h2>
            <HelpTooltip
              title="Staff Verification Matrix"
              description="Approve 5 manual operational checkpoints per resident, extend leases or checkout dates directly, and process 30/90-day GDPR departures."
              docId="staff-verification"
              context="staff"
              variant="onDark"
            />
          </div>
          <p className="text-xs text-[#E5E0D8]/80 font-medium">
            Internal operational sign-off for resident clearances. Approvals record the reviewer identity and timestamp.
          </p>
        </div>
        <div className="mt-4 md:mt-0 flex items-center space-x-2">
          <span className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-[#4A4A33] text-emerald-300 text-xs font-bold rounded-xl border border-white/10">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Staff Reviewer: {currentUser.name}</span>
          </span>
        </div>
      </div>

      {/* Operational Policy Guide */}
      <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 flex items-start space-x-3 text-xs">
        <Info className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-0.5 text-amber-900 leading-relaxed font-medium">
          <strong className="font-bold">Zero-Calculation Verification Policy:</strong> Staff verify checkpoints manually against the PMS or approved external banking statements before marking approval. In accordance with platform governance, this screen processes no monetary sums or automatic transactions.
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-brand-border shadow-xs space-y-1">
          <span className="text-[10px] uppercase font-bold text-brand-stone tracking-wider">Residents</span>
          <p className="text-2xl font-serif text-brand-dark font-bold">{metrics.total}</p>
          <span className="text-[11px] text-brand-secondary">In active directory</span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-brand-border shadow-xs space-y-1">
          <span className="text-[10px] uppercase font-bold text-brand-stone tracking-wider">Rent Verified</span>
          <p className="text-2xl font-serif text-brand-primary font-bold">{metrics.rentApproved} <span className="text-xs text-brand-stone font-normal font-sans">/ {metrics.total}</span></p>
          <span className="text-[11px] text-emerald-700 font-semibold">{Math.round((metrics.rentApproved / (metrics.total || 1)) * 100)}% approved</span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-brand-border shadow-xs space-y-1">
          <span className="text-[10px] uppercase font-bold text-brand-stone tracking-wider">Deposit Verified</span>
          <p className="text-2xl font-serif text-brand-primary font-bold">{metrics.depositApproved} <span className="text-xs text-brand-stone font-normal font-sans">/ {metrics.total}</span></p>
          <span className="text-[11px] text-emerald-700 font-semibold">{Math.round((metrics.depositApproved / (metrics.total || 1)) * 100)}% approved</span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-brand-border shadow-xs space-y-1">
          <span className="text-[10px] uppercase font-bold text-brand-stone tracking-wider">Admin Fee</span>
          <p className="text-2xl font-serif text-brand-primary font-bold">{metrics.feeApproved} <span className="text-xs text-brand-stone font-normal font-sans">/ {metrics.total}</span></p>
          <span className="text-[11px] text-emerald-700 font-semibold">{Math.round((metrics.feeApproved / (metrics.total || 1)) * 100)}% approved</span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-brand-border shadow-xs space-y-1 col-span-2 md:col-span-1">
          <span className="text-[10px] uppercase font-bold text-brand-stone tracking-wider">Departure / Checked-Out</span>
          <p className="text-2xl font-serif text-brand-primary font-bold">{metrics.checkedOutCount} <span className="text-xs text-brand-stone font-normal font-sans">/ {metrics.total}</span></p>
          <span className="text-[11px] text-slate-600 font-semibold">{metrics.departureApproved} clearances approved</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-brand-border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-stone" />
          <input
            type="text"
            value={effectiveSearch}
            onChange={(e) => updateSearch(e.target.value)}
            placeholder="Search resident, room number, or property..."
            className="w-full pl-9 pr-4 py-2 bg-brand-surface border border-brand-border rounded-xl text-xs text-brand-dark focus:outline-none focus:border-brand-primary"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[11px] text-brand-stone font-bold mr-1 flex items-center">
            <Filter className="h-3 w-3 mr-1" /> Filter:
          </span>
          {[
            { id: 'all', label: 'All' },
            { id: 'needs_action', label: 'Needs Action' },
            { id: 'fully_cleared', label: 'Fully Approved' },
            { id: 'Checked-In', label: 'Checked-In' },
            { id: 'Pending', label: 'Pending Check-In' },
            { id: 'Checked-Out', label: 'Checked-Out' },
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setStatusFilter(f.id as any)}
              className={`px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-brand-primary text-white shadow-xs'
                  : 'bg-brand-surface text-brand-secondary hover:text-brand-dark border border-brand-border'
              }`}
            >
              {f.label}
            </button>
          ))}
          <button
            type="button"
            onClick={handleRunTtlPurge}
            disabled={isPurgingTtl}
            className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold transition-colors cursor-pointer flex items-center space-x-1.5 shrink-0 shadow-2xs disabled:opacity-50"
            title="Execute automated TTL purge for checked-out residents whose scheduled retention (30 or 90 days) has expired"
          >
            {isPurgingTtl ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
            )}
            <span>{isPurgingTtl ? 'Purging TTL...' : 'Run TTL Purge'}</span>
          </button>
          <HelpTooltip
            title="GDPR Retention & TTL Purge"
            description="Checked-out residents receive a 30 or 90-day retention TTL. Running TTL Purge immediately anonymizes expired profiles and wipes expired files."
            docId="staff-verification"
            context="staff"
          />
          <button
            type="button"
            onClick={() => setShowExportModal(true)}
            className="px-3 py-1.5 bg-brand-surface hover:bg-[#E5E0D8] text-brand-primary border border-brand-border rounded-xl font-bold transition-colors cursor-pointer flex items-center space-x-1.5 ml-auto shrink-0 shadow-2xs"
            title="Export Staff Verification Checklist with timeline filter (Monthly, Custom, All-Time)"
          >
            <Download className="h-3.5 w-3.5 text-natural-orange" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Verification Matrix Table */}
      <div className="bg-white rounded-2xl border border-brand-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-brand-surface/70 border-b border-brand-border text-brand-stone uppercase text-[10px] tracking-wider font-bold">
                <th className="py-3.5 px-4 font-bold">Resident / Premises</th>
                <th className="py-3.5 px-4 font-bold text-center">Rent Received</th>
                <th className="py-3.5 px-4 font-bold text-center">Security Deposit</th>
                <th className="py-3.5 px-4 font-bold text-center">Admin Setup Fee</th>
                <th className="py-3.5 px-4 font-bold text-center">Handover Inspected</th>
                <th className="py-3.5 px-4 font-bold text-center">Departure Clearance</th>
                <th className="py-3.5 px-4 font-bold text-right">Lease Actions & Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border/60">
              {filteredTenants.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-brand-stone">
                    <AlertCircle className="h-8 w-8 mx-auto mb-2 text-brand-stone/60" />
                    <p className="font-bold text-sm">No residents found matching current filters.</p>
                    <p className="text-xs mt-1">Try clearing your search term or selecting another filter category.</p>
                  </td>
                </tr>
              ) : (
                filteredTenants.map((t) => {
                  const cl = getChecklist(t);

                  const checkpointsCompleted = [
                    cl.rentReceived.status === 'Approved',
                    cl.securityDeposit.status === 'Approved',
                    cl.adminFee.status === 'Approved'
                  ].filter(Boolean).length;

                  return (
                    <tr key={t.id} className="hover:bg-brand-surface/30 transition-colors">
                      {/* Resident Info Column */}
                      <td className="py-4 px-4 align-top">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-brand-dark text-sm">{t.name}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              t.status === 'Checked-In'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : t.status === 'Checked-Out'
                                ? 'bg-slate-100 text-slate-700 border border-slate-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}>
                              {t.status}
                            </span>
                            {(() => {
                              const pii = getTenantPiiInfo(t);
                              if (pii.status === 'reviewed') {
                                return (
                                  <span 
                                    className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                                    title={pii.explanation}
                                  >
                                    <ShieldCheck className="h-2.5 w-2.5 text-emerald-600" />
                                    <span>PII: Reviewed ✅</span>
                                  </span>
                                );
                              }
                              return (
                                <span 
                                  className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-blue-50 text-blue-800 border border-blue-200"
                                  title={pii.explanation}
                                >
                                  <Clock className="h-2.5 w-2.5 text-blue-600" />
                                  <span>PII: Pending ({pii.hoursRemaining}h)</span>
                                </span>
                              );
                            })()}
                            {t.status === 'Checked-Out' && (
                              t.dataPurgedAt ? (
                                <span 
                                  className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-rose-50 text-rose-800 border border-rose-200"
                                  title={`Resident data purged on ${t.dataPurgedAt}`}
                                >
                                  <Trash2 className="h-2.5 w-2.5 text-rose-600" />
                                  <span>TTL: Purged ✅</span>
                                </span>
                              ) : t.scheduledDataPurgeDate ? (
                                <span 
                                  className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-purple-50 text-purple-800 border border-purple-200 font-mono"
                                  title={`Scheduled automated data purge on ${t.scheduledDataPurgeDate} (${t.dataRetentionDays || 30} days retention schedule)`}
                                >
                                  <Clock className="h-2.5 w-2.5 text-purple-600" />
                                  <span>TTL: {t.scheduledDataPurgeDate.split('T')[0]} ({t.dataRetentionDays || 30}d)</span>
                                </span>
                              ) : null
                            )}
                          </div>
                          <div className="flex items-center space-x-2 text-[11px] text-brand-stone">
                            <Building2 className="h-3 w-3 shrink-0" />
                            <span>{formatSuiteLabel(t.roomNumber)} &bull; {t.building}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-brand-stone/80 font-mono">
                            <span>
                              {formatDisplayDate(t.contractStartDate)} &rarr; {formatDisplayDate(t.contractEndDate)} ({calculateLeaseMonths(t.contractStartDate, t.contractEndDate)}m)
                            </span>
                            {t.status === 'Checked-In' && t.contractEndDate && t.contractEndDate < getTodayIsoDate() && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-sans font-bold text-[9px]">
                                Lease Ended
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 1. Rent Received Checkpoint */}
                      <td className="py-4 px-4 align-top text-center">
                        <CheckpointButton
                          checkpoint={cl.rentReceived}
                          isLoading={updatingId === `${t.id}-rentReceived`}
                          onToggle={() => handleToggleCheckpoint(t, 'rentReceived')}
                        />
                      </td>

                      {/* 2. Security Deposit Checkpoint */}
                      <td className="py-4 px-4 align-top text-center">
                        <CheckpointButton
                          checkpoint={cl.securityDeposit}
                          isLoading={updatingId === `${t.id}-securityDeposit`}
                          onToggle={() => handleToggleCheckpoint(t, 'securityDeposit')}
                        />
                      </td>

                      {/* 3. Administration Fee Checkpoint */}
                      <td className="py-4 px-4 align-top text-center">
                        <CheckpointButton
                          checkpoint={cl.adminFee}
                          isLoading={updatingId === `${t.id}-adminFee`}
                          onToggle={() => handleToggleCheckpoint(t, 'adminFee')}
                        />
                      </td>

                      {/* 4. Handover Inspected Checkpoint */}
                      <td className="py-4 px-4 align-top text-center">
                        <CheckpointButton
                          checkpoint={cl.handoverInspected || { status: 'Pending' }}
                          isLoading={updatingId === `${t.id}-handoverInspected`}
                          onToggle={() => handleToggleCheckpoint(t, 'handoverInspected')}
                        />
                      </td>

                      {/* 5. Final Departure Clearance Checkpoint */}
                      <td className="py-4 px-4 align-top text-center">
                        <CheckpointButton
                          checkpoint={cl.finalDeparture}
                          isLoading={updatingId === `${t.id}-finalDeparture`}
                          onToggle={() => handleToggleCheckpoint(t, 'finalDeparture')}
                          accentColor="slate"
                        />
                      </td>

                      {/* Checkout & Status Actions */}
                      <td className="py-4 px-4 align-top text-right">
                        <div className="flex flex-col items-end space-y-1.5">
                          {t.status === 'Checked-Out' ? (
                            <div className="flex flex-col items-end space-y-1">
                              <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-xl text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-300 shadow-2xs">
                                <Check className="h-3 w-3 text-slate-500" />
                                <span>Checked-Out</span>
                              </span>
                              {cl.finalDeparture.approvedAt && (
                                <span className="text-[9px] text-brand-stone font-mono">
                                  {cl.finalDeparture.approvedAt.split(' ')[0]}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRevertCheckout(t)}
                                disabled={updatingId === `${t.id}-revert`}
                                className="text-[10px] text-brand-secondary hover:text-brand-dark flex items-center space-x-1 underline font-medium cursor-pointer pt-0.5 disabled:opacity-50"
                                title="Revert back to Checked-In status"
                              >
                                <RotateCcw className="h-2.5 w-2.5" />
                                <span>Revert Check-In</span>
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-col items-end space-y-1.5">
                              <div className="flex items-center space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => openExtensionModal(t)}
                                  disabled={updatingId === `${t.id}-extension`}
                                  className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 active:scale-95 text-emerald-800 border border-emerald-300 rounded-xl text-[10px] font-bold shadow-2xs transition-all flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                                  title={`Extend residential lease for ${t.name}`}
                                >
                                  <CalendarPlus className="h-3 w-3 text-emerald-600" />
                                  <span>Extend Lease</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openCheckoutModal(t)}
                                  disabled={updatingId === `${t.id}-checkout`}
                                  className="px-2.5 py-1.5 bg-[#3C3C2A] hover:bg-[#2A2A1D] active:scale-95 text-white rounded-xl text-[10px] font-bold shadow-2xs transition-all flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                                  title={`Initiate check-out for ${t.name}`}
                                >
                                  <LogOut className="h-3 w-3 text-amber-300" />
                                  <span>Check Out</span>
                                </button>
                              </div>

                              {/* Pending Extension Request Alert Pill */}
                              {(() => {
                                const pendingReq = extensionRequests?.find(r => r.tenantId === t.id && r.status === 'Pending');
                                if (pendingReq) {
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => openExtensionModal(t)}
                                      className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-lg text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300 animate-pulse cursor-pointer hover:bg-amber-200"
                                      title={`Resident requested +${pendingReq.requestedDurationMonths} months extension. Click to review.`}
                                    >
                                      <Clock className="h-2.5 w-2.5 text-amber-700" />
                                      <span>Online Req: +{pendingReq.requestedDurationMonths}mo</span>
                                    </button>
                                  );
                                }
                                return null;
                              })()}
                              <span className={`inline-block px-2 py-0.5 rounded-lg text-[9px] font-semibold ${
                                checkpointsCompleted === 3
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-brand-surface text-brand-stone border border-brand-border'
                              }`}>
                                {checkpointsCompleted}/3 Onboarding
                              </span>
                              {cl.finalDeparture.status === 'Approved' && (
                                <span className="block text-[9px] text-emerald-700 font-semibold">
                                  ✓ Clearance Approved
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Resident Check-Out Modal */}
      {checkoutModalTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-brand-border shadow-2xl overflow-hidden animate-scale-in">
            {/* Modal Header */}
            <div className="bg-[#3C3C2A] text-white p-5 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-amber-300">
                  <LogOut className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold font-serif !text-white">Resident Departure & Check-Out</h3>
                  <p className="text-xs text-[#E5E0D8]/80 font-medium">Finalize resident departure and sign off clearances</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCheckoutModal}
                disabled={isProcessingCheckout}
                className="text-[#E5E0D8]/70 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4 text-xs">
              {/* Resident Summary Card */}
              <div className="bg-brand-surface/60 border border-brand-border rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-sm text-brand-dark block">{checkoutModalTenant.name}</span>
                    <span className="text-[11px] text-brand-stone">{formatSuiteLabel(checkoutModalTenant.roomNumber)} &bull; {checkoutModalTenant.building}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    checkoutModalTenant.status === 'Checked-In'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}>
                    {checkoutModalTenant.status}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-brand-border/60">
                  <div>
                    <span className="text-brand-stone block">Contract End Date:</span>
                    <span className="font-mono font-semibold text-brand-dark">{checkoutModalTenant.contractEndDate || 'Not specified'}</span>
                  </div>
                  <div>
                    <span className="text-brand-stone block">Holding Deposit:</span>
                    <span className="font-semibold text-brand-dark">€{checkoutModalTenant.depositAmount ? Number(checkoutModalTenant.depositAmount).toFixed(2) : '0.00'} ({checkoutModalTenant.depositStatus})</span>
                  </div>
                </div>
              </div>

              {/* Check-Out Date Input */}
              <div className="space-y-1.5">
                <label className="block font-bold text-brand-stone uppercase text-[10px] tracking-wider">
                  Actual Check-Out Date
                </label>
                <input
                  type="date"
                  value={checkoutDate}
                  onChange={(e) => setCheckoutDate(e.target.value)}
                  disabled={isProcessingCheckout}
                  className="w-full px-3 py-2 bg-brand-surface border border-brand-border rounded-xl text-xs text-brand-dark focus:outline-none focus:border-brand-primary"
                />
              </div>

              {/* Clearance Checkpoints */}
              <div className="space-y-2.5 bg-slate-50/80 p-3.5 rounded-xl border border-slate-200">
                <span className="block font-bold text-slate-800 text-[11px] uppercase tracking-wider">
                  Departure Sign-Off Checklist
                </span>
                
                <label className="flex items-start space-x-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keysReturned}
                    onChange={(e) => setKeysReturned(e.target.checked)}
                    disabled={isProcessingCheckout}
                    className="mt-0.5 rounded text-brand-primary focus:ring-brand-primary"
                  />
                  <div className="text-[11px] text-slate-700">
                    <strong className="text-slate-900">Keys & Access Cards Returned:</strong> Resident returned all room keys, main entrance fob, and mailbox keys.
                  </div>
                </label>

                <label className="flex items-start space-x-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={roomInspected}
                    onChange={(e) => setRoomInspected(e.target.checked)}
                    disabled={isProcessingCheckout}
                    className="mt-0.5 rounded text-brand-primary focus:ring-brand-primary"
                  />
                  <div className="text-[11px] text-slate-700">
                    <strong className="text-slate-900">Room Handover & Inventory Inspected:</strong> Premises inspected for damages and inventory items accounted for.
                  </div>
                </label>

                <label className="flex items-start space-x-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={markDepartureApproved}
                    onChange={(e) => setMarkDepartureApproved(e.target.checked)}
                    disabled={isProcessingCheckout}
                    className="mt-0.5 rounded text-brand-primary focus:ring-brand-primary"
                  />
                  <div className="text-[11px] text-slate-700">
                    <strong className="text-slate-900">Mark Departure Clearance Approved:</strong> Sign off Departure Clearance checkpoint by {currentUser.name}.
                  </div>
                </label>
              </div>

              {/* Optional Staff Notes */}
              <div className="space-y-1.5">
                <label className="block font-bold text-brand-stone uppercase text-[10px] tracking-wider">
                  Check-Out Notes (Optional)
                </label>
                <textarea
                  value={checkoutNotes}
                  onChange={(e) => setCheckoutNotes(e.target.value)}
                  disabled={isProcessingCheckout}
                  placeholder="e.g., Room inspected, key handed to reception, deposit approved for refund processing..."
                  rows={2}
                  className="w-full px-3 py-2 bg-brand-surface border border-brand-border rounded-xl text-xs text-brand-dark focus:outline-none focus:border-brand-primary resize-none"
                />
              </div>

              {/* Open Payment / Balance Warning */}
              {(() => {
                const cl = getChecklist(checkoutModalTenant);
                const pendingCheckpoints: string[] = [];
                if (cl.rentReceived.status !== 'Approved') pendingCheckpoints.push('Rent Received');
                if (cl.securityDeposit.status !== 'Approved') pendingCheckpoints.push('Security Deposit');
                if (cl.adminFee.status !== 'Approved') pendingCheckpoints.push('Admin Setup Fee');
                const openInvoices = invoices.filter(i => i.tenantId === checkoutModalTenant.id && i.status !== 'Paid');

                if (pendingCheckpoints.length === 0 && openInvoices.length === 0) return null;

                return (
                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 space-y-2 text-[11px] text-rose-900">
                    <div className="flex items-center space-x-1.5 font-bold text-rose-950">
                      <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                      <span>Open Payment / Verification Warning</span>
                    </div>
                    {openInvoices.length > 0 && (
                      <p className="text-rose-800">
                        This resident has <strong>{openInvoices.length} unpaid invoice(s)</strong> (totalling €
                        {openInvoices.reduce((s, i) => s + Number(i.totalAmount || 0), 0).toFixed(2)}).
                      </p>
                    )}
                    {pendingCheckpoints.length > 0 && (
                      <p className="text-rose-800">
                        Pending verification checkpoints: <strong>{pendingCheckpoints.join(', ')}</strong>.
                      </p>
                    )}
                    <label className="flex items-start space-x-2 pt-1 border-t border-rose-200/80 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={acknowledgeOpenPayments}
                        onChange={(e) => setAcknowledgeOpenPayments(e.target.checked)}
                        className="mt-0.5 rounded text-rose-600 focus:ring-rose-500"
                      />
                      <span>Confirm check-out anyway and handle remaining settlement separately</span>
                    </label>
                  </div>
                );
              })()}

              {/* Automated Data Retention & TTL Notice */}
              <div className="bg-amber-50/90 border border-amber-200/90 rounded-xl p-3.5 space-y-1.5 text-[11px] text-amber-950">
                <div className="flex items-center space-x-1.5 font-bold text-amber-900">
                  <ShieldCheck className="h-4 w-4 text-amber-700 shrink-0" />
                  <span>Automated Post-Checkout Privacy & Retention Notice</span>
                </div>
                <p className="text-amber-900 leading-relaxed">
                  Upon check-out, an automated privacy & retention notice email is immediately sent to <strong>{checkoutModalTenant.email}</strong>. Identity documents & financial data will be scheduled for deletion on the <strong>30th day</strong> ({new Date(new Date(checkoutDate).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}).
                </p>
                <p className="text-amber-800 leading-relaxed">
                  The resident can extend retention up to <strong>90 days</strong> (until {new Date(new Date(checkoutDate).getTime() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}) or request immediate data deletion anytime via their secure link.
                </p>
                <div className="text-[10px] text-amber-700 font-mono font-semibold pt-0.5 border-t border-amber-200/60">
                  🔒 TTL Hard Purge: All remaining records automatically wiped on 90th day.
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-brand-surface/70 px-6 py-4 border-t border-brand-border flex items-center justify-between">
              <button
                type="button"
                onClick={closeCheckoutModal}
                disabled={isProcessingCheckout}
                className="px-4 py-2 border border-brand-border rounded-xl text-brand-secondary hover:text-brand-dark font-bold text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCheckout}
                disabled={
                  isProcessingCheckout ||
                  ((() => {
                    const cl = getChecklist(checkoutModalTenant);
                    const hasPending =
                      cl.rentReceived.status !== 'Approved' ||
                      cl.securityDeposit.status !== 'Approved' ||
                      cl.adminFee.status !== 'Approved' ||
                      invoices.some(i => i.tenantId === checkoutModalTenant.id && i.status !== 'Paid');
                    return hasPending && !acknowledgeOpenPayments;
                  })())
                }
                className="px-4 py-2 bg-[#3C3C2A] hover:bg-[#2A2A1D] text-white rounded-xl font-bold text-xs shadow-xs transition-all flex items-center space-x-2 cursor-pointer disabled:opacity-50"
              >
                {isProcessingCheckout ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
                    <span>Processing Check-Out...</span>
                  </>
                ) : (
                  <>
                    <LogOut className="h-4 w-4 text-amber-300" />
                    <span>Confirm & Process Check-Out</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Resident Lease Extension Modal */}
      {extensionModalTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-brand-border shadow-2xl overflow-hidden animate-scale-in">
            {/* Modal Header */}
            <div className="bg-[#3C3C2A] text-white p-5 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-emerald-300">
                  <CalendarPlus className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold font-serif !text-white">Resident Lease Extension</h3>
                  <p className="text-xs text-[#E5E0D8]/80 font-medium">Extend residential stay duration and adjust lease parameters</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeExtensionModal}
                disabled={isProcessingExtension}
                className="text-[#E5E0D8]/70 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4 text-xs">
              {/* Resident Summary Card */}
              <div className="bg-brand-surface/60 border border-brand-border rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-sm text-brand-dark block">{extensionModalTenant.name}</span>
                    <span className="text-[11px] text-brand-stone">{formatSuiteLabel(extensionModalTenant.roomNumber)} &bull; {extensionModalTenant.building}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    extensionModalTenant.status === 'Checked-In'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}>
                    {extensionModalTenant.status}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-brand-border/60">
                  <div>
                    <span className="text-brand-stone block">Current Lease Period:</span>
                    <span className="font-mono font-semibold text-brand-dark">
                      {formatDisplayDate(extensionModalTenant.contractStartDate)} &rarr; {formatDisplayDate(extCurrentEnd)}
                    </span>
                    <span className="text-[10px] text-brand-stone block">({extCurrentMonths} months)</span>
                  </div>
                  <div>
                    <span className="text-brand-stone block">Monthly Rent & Deposit:</span>
                    <span className="font-semibold text-brand-dark">€{extMonthlyRent.toFixed(2)} / mo</span>
                    <span className="text-[10px] text-brand-stone block">
                      Deposit: €{extCurrentDeposit.toFixed(2)} ({extensionModalTenant.depositStatus})
                    </span>
                  </div>
                </div>
              </div>

              {/* Online Request Alert if available */}
              {(() => {
                const pendingReq = extensionRequests?.find(r => r.tenantId === extensionModalTenant.id && r.status === 'Pending');
                if (pendingReq) {
                  return (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-900 space-y-1">
                      <div className="flex items-center space-x-1.5 font-bold text-[11px]">
                        <Clock className="h-3.5 w-3.5 text-amber-700" />
                        <span>Online Resident Request Pending</span>
                      </div>
                      <p className="text-[10px] text-amber-800">
                        Resident requested an extension of <strong>+{pendingReq.requestedDurationMonths} Months</strong> (Proposed end: {pendingReq.newEndDate}) on {pendingReq.requestDate}.
                      </p>
                      {pendingReq.notes && (
                        <p className="text-[10px] text-amber-700 italic">
                          "{pendingReq.notes}"
                        </p>
                      )}
                    </div>
                  );
                }
                return null;
              })()}

              {/* Extension Duration Selector */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="block font-bold text-brand-stone uppercase text-[10px] tracking-wider">
                    Select Extension Duration *
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsCustomExtensionDate(!isCustomExtensionDate)}
                    className="text-[10px] text-brand-primary hover:underline font-semibold cursor-pointer"
                  >
                    {isCustomExtensionDate ? 'Use Duration Dropdown' : 'Choose Custom End Date'}
                  </button>
                </div>

                {!isCustomExtensionDate ? (
                  <select
                    value={extensionDurationMonths}
                    onChange={(e) => setExtensionDurationMonths(Number(e.target.value))}
                    disabled={isProcessingExtension}
                    className="w-full px-3 py-2 bg-brand-surface border border-brand-border rounded-xl text-xs text-brand-dark font-medium focus:outline-none focus:border-brand-primary"
                  >
                    <option value={1}>1 Month Stay Extension</option>
                    <option value={2}>2 Months Stay Extension</option>
                    <option value={3}>3 Months Stay Extension</option>
                    <option value={4}>4 Months Stay Extension</option>
                    <option value={5}>5 Months Stay Extension</option>
                    <option value={6}>6 Months Stay Extension</option>
                    <option value={7}>7 Months Stay Extension</option>
                    <option value={8}>8 Months Stay Extension</option>
                    <option value={9}>9 Months Stay Extension</option>
                    <option value={10}>10 Months Stay Extension</option>
                    <option value={11}>11 Months Stay Extension</option>
                    <option value={12}>12 Months Stay Extension (1 Year)</option>
                  </select>
                ) : (
                  <input
                    type="date"
                    value={customExtensionDate}
                    onChange={(e) => setCustomExtensionDate(e.target.value)}
                    disabled={isProcessingExtension}
                    min={extCurrentEnd}
                    className="w-full px-3 py-2 bg-brand-surface border border-brand-border rounded-xl text-xs text-brand-dark font-medium focus:outline-none focus:border-brand-primary"
                  />
                )}
              </div>

              {/* Extension Live Calculation Card */}
              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-3.5 space-y-2">
                <span className="block font-bold text-emerald-900 text-[11px] uppercase tracking-wider">
                  Updated Lease Schedule
                </span>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-emerald-750 text-[10px] block font-medium">New Proposed End Date:</span>
                    <span className="font-mono font-bold text-emerald-950 text-sm">
                      {extProposedEndDate ? formatDisplayDate(extProposedEndDate) : 'Invalid date'}
                    </span>
                  </div>
                  <div>
                    <span className="text-emerald-750 text-[10px] block font-medium">New Total Duration:</span>
                    <span className="font-bold text-emerald-950 text-sm">
                      {extNewTotalMonths} Months
                    </span>
                    <span className="text-[10px] text-emerald-700 block">
                      (+{isCustomExtensionDate ? `${Math.max(0.1, Number((extNewTotalMonths - extCurrentMonths).toFixed(1)))}m` : `${extensionDurationMonths}m`})
                    </span>
                  </div>
                </div>

                {extDepositNeedsUpgrade && (
                  <div className="pt-2 border-t border-emerald-200/60 mt-1 space-y-1.5">
                    <div className="flex items-start space-x-2">
                      <input
                        type="checkbox"
                        id="updateDepositCheck"
                        checked={updateDepositIfApplicable}
                        onChange={(e) => setUpdateDepositIfApplicable(e.target.checked)}
                        disabled={isProcessingExtension}
                        className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      <label htmlFor="updateDepositCheck" className="text-[11px] text-emerald-900 cursor-pointer">
                        <strong className="text-emerald-950">Update Holding Deposit to 2.0x (€{extLongStayDeposit.toFixed(2)}):</strong> Total lease duration reaches ≥6 months (previously &lt;6m at 1.5x deposit). Apply standard long-stay deposit rate.
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* Staff Notes */}
              <div className="space-y-1.5">
                <label className="block font-bold text-brand-stone uppercase text-[10px] tracking-wider">
                  Extension & Verification Notes (Optional)
                </label>
                <textarea
                  value={extensionNotes}
                  onChange={(e) => setExtensionNotes(e.target.value)}
                  disabled={isProcessingExtension}
                  placeholder="e.g., Resident requested 3-month stay extension; verified availability with PMS. Tenant contract addendum prepared."
                  rows={2}
                  className="w-full px-3 py-2 bg-brand-surface border border-brand-border rounded-xl text-xs text-brand-dark focus:outline-none focus:border-brand-primary resize-none"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-brand-surface/70 px-6 py-4 border-t border-brand-border flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={closeExtensionModal}
                disabled={isProcessingExtension}
                className="px-4 py-2 border border-brand-border rounded-xl text-brand-secondary hover:text-brand-dark font-bold text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <div className="flex items-center gap-2">
                {(() => {
                  const pendingReq = extensionRequests?.find(r => r.tenantId === extensionModalTenant.id && r.status === 'Pending');
                  if (!pendingReq || !onRejectExtensionRequest) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => handleDeclineExtension(pendingReq)}
                      disabled={isProcessingExtension}
                      className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Decline Request
                    </button>
                  );
                })()}
                <button
                  type="button"
                  onClick={handleConfirmExtension}
                  disabled={isProcessingExtension || (isCustomExtensionDate && !customExtensionDate)}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs shadow-xs transition-all flex items-center space-x-2 cursor-pointer disabled:opacity-50"
                >
                {isProcessingExtension ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-white" />
                    <span>Processing Extension...</span>
                  </>
                ) : (
                  <>
                    <CalendarPlus className="h-4 w-4 text-emerald-200" />
                    <span>Confirm & Extend Lease</span>
                  </>
                )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Seven Rocks CSV Export Center */}
      <CsvExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        initialDataset="verification"
        tenants={tenants}
        onAddActivity={onAddActivity}
      />

    </div>
  );
}

interface CheckpointButtonProps {
  checkpoint: VerificationCheckpoint;
  isLoading: boolean;
  onToggle: () => void;
  accentColor?: 'emerald' | 'slate';
}

function CheckpointButton({
  checkpoint,
  isLoading,
  onToggle,
  accentColor = 'emerald'
}: CheckpointButtonProps) {
  if (isLoading) {
    return (
      <div className="flex flex-col items-center space-y-1">
        <div className="w-20 h-7 rounded-xl bg-[#EAE7DF] animate-pulse skeleton-shimmer" />
      </div>
    );
  }

  const isApproved = checkpoint.status === 'Approved';

  return (
    <div className="flex flex-col items-center space-y-1">
      <button
        type="button"
        disabled={isLoading}
        onClick={onToggle}
        className={`px-3 py-1.5 rounded-xl font-bold text-[11px] transition-all flex items-center space-x-1.5 cursor-pointer shadow-2xs ${
          isApproved
            ? accentColor === 'slate'
              ? 'bg-slate-700 hover:bg-slate-800 text-white'
              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            : 'bg-brand-surface hover:bg-amber-100/70 text-amber-900 border border-amber-300'
        } ${isLoading ? 'opacity-60 cursor-not-allowed' : ''}`}
      >
        {isApproved ? (
          <>
            <Check className="h-3.5 w-3.5 text-white" />
            <span>Approved</span>
          </>
        ) : (
          <>
            <Clock className="h-3.5 w-3.5 text-amber-700" />
            <span>Pending</span>
          </>
        )}
      </button>

      {/* Reviewer & Timestamp audit note */}
      {isApproved && (
        <div className="text-[9px] text-brand-stone leading-tight max-w-[130px] truncate">
          <span className="font-semibold text-brand-dark">{checkpoint.approvedBy || 'Staff'}</span>
          {checkpoint.approvedAt && (
            <span className="block text-[8px] text-brand-stone/70">
              {checkpoint.approvedAt.split(' ')[0]}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
