import { useState, FormEvent, ChangeEvent, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import HelpTooltip from './HelpTooltip';
import { useToast } from '../lib/useToast';
import { useDialog } from '../lib/useDialog';
import { formatId, resolveInvoiceDisplayNumber, formatSuiteLabel } from '../lib/formatId';
import { addLeaseMonths, calculateLeaseMonths, formatDisplayDate, getTodayIsoDate } from '../lib/dates';
import { 
  User, 
  Building,
  Building2, 
  Calendar, 
  CreditCard, 
  Coins, 
  Dumbbell, 
  Sparkles, 
  Wrench, 
  Brush, 
  AlertTriangle, 
  CheckCircle2, 
  Plus, 
  HelpCircle, 
  LogOut, 
  ArrowRight,
  ClipboardList,
  MessageSquare,
  ShieldCheck,
  Receipt,
  FileText,
  Menu,
  X,
  Camera,
  Clock,
  Bell,
  CookingPot,
  WashingMachine,
  Compass,
  ShoppingBag,
  ChevronRight,
  Eye,
  Printer,
  Download,
  ExternalLink,
  Upload,
  Loader2,
  BookOpen,
  History,
  XCircle
} from 'lucide-react';
import { OFFICIAL_COMPANY_DETAILS } from './DocumentGeneratorView';
import { PII_WIPED_LABEL, canResidentUploadIdentity, getTenantPiiInfo } from '../lib/pii';

const ICON_MAP = {
  Dumbbell,
  Sparkles,
  CookingPot,
  WashingMachine,
  Compass,
  ShoppingBag
};
import { 
  Tenant, 
  AddOnRequest, 
  HousekeepingRequest, 
  SupportTicket, 
  Invoice, 
  Notification, 
  AppSettings,
  AddOnService,
  ContractExtensionRequest,
  PolicyFAQ
} from '../types';
import { SevenRocksLogo } from './SevenRocksLogo';
import { LegalFooter } from './LegalFooter';
import { FEATURES } from '../lib/features';

interface ResidentPortalProps {
  tenant: Tenant;
  addOnRequests: AddOnRequest[];
  catalogItems?: AddOnService[];
  housekeepings: HousekeepingRequest[];
  tickets: SupportTicket[];
  invoices: Invoice[];
  notifications: Notification[];
  settings: AppSettings;
  onLogout: () => void;
  
  // Callback handlers to update global states
  onAddAddOnRequest: (newReq: AddOnRequest) => void;
  onDeleteAddOnRequest?: (reqId: string) => void;
  onAddHousekeeping: (newHkp: HousekeepingRequest) => void;
  onDeleteHousekeeping?: (reqId: string) => void;
  onAddTicket: (newTck: SupportTicket) => void;
  onPayInvoice: (invoiceId: string, paymentMethod: string) => void;
  onUpdateTenant?: (updated: Tenant) => void;
  extensionRequests?: ContractExtensionRequest[];
  onAddExtensionRequest?: (newReq: ContractExtensionRequest) => void;
  policies?: PolicyFAQ[];
}

export default function ResidentPortal({
  tenant,
  addOnRequests,
  catalogItems = [],
  housekeepings,
  tickets,
  invoices,
  notifications,
  settings,
  onLogout,
  onAddAddOnRequest,
  onDeleteAddOnRequest,
  onAddHousekeeping,
  onDeleteHousekeeping,
  onAddTicket,
  onPayInvoice,
  onUpdateTenant,
  extensionRequests = [],
  onAddExtensionRequest,
  policies = []
}: ResidentPortalProps) {
  const { showToast, ToastElement } = useToast();
  const { confirmDialog, DialogElement } = useDialog();
  const [activeTab, setActiveTab] = useState<'overview' | 'addons' | 'housekeeping' | 'invoices' | 'billing' | 'support' | 'policies'>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // --- Login Alert Notification state (persisted in Postgres, zero localStorage) ---
  const [loginAlertNotification, setLoginAlertNotification] = useState<Notification | null>(null);
  const [acknowledgedAlertIds, setAcknowledgedAlertIds] = useState<string[]>([]);

  // --- Terms & Policies state ---
  const [showPoliciesModal, setShowPoliciesModal] = useState(false);
  const [policySearch, setPolicySearch] = useState('');
  const [activePolicyCategory, setActivePolicyCategory] = useState<'all' | 'house_rules' | 'billing' | 'checkin_checkout' | 'legal'>('all');
  const [expandedPolicyId, setExpandedPolicyId] = useState<string | null>(null);
  const [isExportingData, setIsExportingData] = useState(false);
  const [isUploadingIdentity, setIsUploadingIdentity] = useState(false);
  const [identityUploadError, setIdentityUploadError] = useState<string | null>(null);
  const identityFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleDownloadPersonalData = async () => {
    try {
      setIsExportingData(true);
      const res = await fetch('/api/me/export', { method: 'GET', credentials: 'include' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Could not export personal data.', 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `seven-rocks-personal-data-${tenant.id}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Personal data export downloaded (GDPR Art. 15/20).', 'success');
    } catch {
      showToast('Network error while exporting personal data.', 'error');
    } finally {
      setIsExportingData(false);
    }
  };

  // Success alert states
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [selectedInspectionImage, setSelectedInspectionImage] = useState<{
    url: string;
    title: string;
    filename?: string;
  } | string | null>(null);
  const [activePreviewDoc, setActivePreviewDoc] = useState<{
    fileName: string;
    fileUrl: string;
    downloadUrl?: string;
    fileSize?: string;
    uploadedAt?: string;
  } | null>(null);

  // --- Add-ons request form states ---
  const [activeCatalogTab, setActiveCatalogTab] = useState<'all' | 'fitness' | 'kits' | 'mobility' | 'utilities' | 'other'>('all');
  const [confirmAddOnItem, setConfirmAddOnItem] = useState<any | null>(null);

  // --- Housekeeping request form states ---
  const [hkDate, setHkDate] = useState('');
  const [hkFrequency, setHkFrequency] = useState<'Monthly' | 'Bi-Monthly' | 'Single Use'>('Single Use');
  const [hkTimeSlot, setHkTimeSlot] = useState<'Morning' | 'Midday' | 'Afternoon'>('Morning');
  const [hkCleaningType, setHkCleaningType] = useState<string>('Standard Clean');
  const [isCustomExtDate, setIsCustomExtDate] = useState<boolean>(false);
  const [customExtDate, setCustomExtDate] = useState<string>('');
  const [isSubmittingExtension, setIsSubmittingExtension] = useState<boolean>(false);
  const [hkNotes, setHkNotes] = useState('');
  const [hkNoticeWarning, setHkNoticeWarning] = useState<string | null>(null);

  // --- Support ticket form states ---
  const [tckCategory, setTckCategory] = useState<SupportTicket['category']>('Plumbing');
  const [tckSubject, setTckSubject] = useState('');
  const [tckPriority, setTckPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [tckDesc, setTckDesc] = useState('');

  // --- Stay Extension Form States ---
  const [extMonths, setExtMonths] = useState<number>(3);
  const [extNotes, setExtNotes] = useState<string>('');

  // --- Desk payment modal ---
  const [checkoutInvoice, setCheckoutInvoice] = useState<Invoice | null>(null);
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);

  // Early departure modal
  const [showDepartureModal, setShowDepartureModal] = useState(false);
  const [departureDate, setDepartureDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [departureReason, setDepartureReason] = useState('');

  // Dynamic pricing catalogs (active services only)
  const CATALOG_ITEMS = catalogItems.filter(item => item.isActive !== false);

  const filteredCatalog = CATALOG_ITEMS.filter(item => {
    if (activeCatalogTab === 'all') return true;
    const cat = (item.category || '').toLowerCase();
    const name = (item.name || '').toLowerCase();
    if (activeCatalogTab === 'fitness') {
      return cat === 'fitness' || name.includes('fitness') || name.includes('wellness') || name.includes('gym');
    }
    if (activeCatalogTab === 'kits') {
      return cat === 'kits' || cat.includes('kit') || name.includes('kit') || name.includes('textile') || name.includes('kitchen') || name.includes('linen');
    }
    if (activeCatalogTab === 'mobility') {
      return cat === 'mobility' || name.includes('bike') || name.includes('bicycle') || name.includes('scooter') || name.includes('mobility');
    }
    if (activeCatalogTab === 'utilities') {
      return cat === 'utilities' || name.includes('laundry') || name.includes('clean') || name.includes('utilit');
    }
    if (activeCatalogTab === 'other') {
      return (
        cat === 'other' ||
        (!['fitness', 'kits', 'mobility', 'utilities'].includes(cat) &&
          !name.includes('fitness') &&
          !name.includes('wellness') &&
          !name.includes('gym') &&
          !name.includes('kit') &&
          !name.includes('kitchen') &&
          !name.includes('textile') &&
          !name.includes('bike') &&
          !name.includes('laundry') &&
          !name.includes('clean') &&
          !name.includes('utilit'))
      );
    }
    return cat === activeCatalogTab;
  });

  // Helper trigger success alert
  const triggerSuccess = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => {
      setSuccessMessage(null);
    }, 4500);
  };

  const handleRequestExtension = async (months: number, notes: string, customEnd?: string) => {
    if (!onAddExtensionRequest) {
      showToast('Extension request service is initializing, please try again.', 'error');
      return;
    }
    if (isSubmittingExtension) return;

    const currentEndDateStr = tenant.contractEndDate || getTodayIsoDate();
    const newEndDateStr = customEnd && customEnd.trim()
      ? customEnd.trim()
      : addLeaseMonths(currentEndDateStr, months);

    if (newEndDateStr <= currentEndDateStr) {
      showToast(`Requested checkout date must be after current end date (${currentEndDateStr}).`, 'error');
      return;
    }

    const effectiveMonths = customEnd && customEnd.trim()
      ? Math.max(1, Math.round(calculateLeaseMonths(currentEndDateStr, newEndDateStr)))
      : months;

    setIsSubmittingExtension(true);
    try {
      const newReq: ContractExtensionRequest = {
        id: `EXT-${Math.floor(100 + Math.random() * 900)}`,
        tenantId: tenant.id,
        tenantName: tenant.name,
        roomNumber: tenant.roomNumber,
        building: tenant.building,
        currentEndDate: currentEndDateStr,
        requestedDurationMonths: effectiveMonths,
        newEndDate: newEndDateStr,
        requestDate: getTodayIsoDate(),
        status: 'Pending',
        notes: notes.trim() || undefined
      };

      const res: any = await onAddExtensionRequest(newReq);
      if (res && res.success === false) {
        showToast(res.error || 'Could not submit stay extension request.', 'error');
        return;
      }
      triggerSuccess(`Your stay extension request (to ${formatDisplayDate(newEndDateStr)}) has been submitted for management review.`);
      setExtNotes('');
      setCustomExtDate('');
      setIsCustomExtDate(false);
    } finally {
      setIsSubmittingExtension(false);
    }
  };

  const handleRequestEarlyDeparture = (e: FormEvent) => {
    e.preventDefault();
    const ticketId = `TCK-${Math.floor(100 + Math.random() * 900)}`;
    const newTicket: SupportTicket = {
      id: ticketId,
      tenantId: tenant.id,
      tenantName: tenant.name,
      roomNumber: tenant.roomNumber,
      building: tenant.building,
      category: 'Check-out',
      priority: 'High',
      status: 'Open',
      subject: `Early Departure / Cancellation Request (Target: ${departureDate})`,
      description: `Resident ${tenant.name} has submitted an early departure / cancellation request.\nTarget Move-Out Date: ${departureDate}\nScheduled Lease End Date: ${tenant.contractEndDate}\nReason: ${departureReason.trim() || 'No reason provided.'}\n\n[Staff Action]: Review outside portal, conduct move-out inspection, and update departure clearance in Staff Verification Checklist.`,
      createdAt: getTodayIsoDate()
    };
    onAddTicket(newTicket);
    triggerSuccess(`Early departure request submitted via Support Ticket #${ticketId}. Management will review and contact you.`);
    setShowDepartureModal(false);
    setDepartureReason('');
  };

  // --- Action Submissions ---

  const handleOpenConfirmModal = (item: any) => {
    // Check if tenant already has this add-on active
    const isSubscribed = tenant.activeAddOns?.some(addonStr => {
      const nameOnly = addonStr.split(' (')[0].trim().toLowerCase();
      return nameOnly === item.name.toLowerCase() || addonStr.toLowerCase().includes(item.name.toLowerCase());
    });
    if (isSubscribed) {
      showToast(`You already have an active subscription to ${item.name}.`, 'info');
      return;
    }

    // Check if there is already a pending request for this item
    const hasPending = addOnRequests.some(
      r => (r.tenantId === tenant.id || r.tenantName === tenant.name) &&
           r.serviceName?.toLowerCase() === item.name.toLowerCase() &&
           r.status === 'Pending'
    );
    if (hasPending) {
      showToast(`You already have a pending request for ${item.name} awaiting approval.`, 'info');
      return;
    }

    setConfirmAddOnItem(item);
  };

  const handleConfirmAddOnSubmit = () => {
    if (!confirmAddOnItem) return;
    const item = confirmAddOnItem;

    const newRequest: AddOnRequest = {
      id: `REQ-${Math.floor(600 + Math.random() * 399)}`,
      tenantId: tenant.id,
      serviceId: item.id,
      tenantName: tenant.name,
      roomNumber: tenant.roomNumber,
      building: tenant.building,
      category: item.category === 'fitness' ? 'Fitness & Wellness' : 
                item.category === 'kits' ? 'Equipment Kits' : 
                item.category === 'utilities' ? 'Utilities' :
                item.category === 'mobility' ? 'Bike & Mobility' : 'Other',
      serviceName: item.name,
      priceDetails: item.price || (item.priceVal ? `€${item.priceVal}` : ''),
      priceValue: typeof item.priceVal === 'number' ? item.priceVal : (Number(String(item.price).replace(/[^0-9.]/g, '')) || 0),
      requestDate: new Date().toISOString().split('T')[0],
      status: 'Pending',
      paymentOption: FEATURES.residentBilling ? 'Request Invoice (Pay at Desk)' : 'Monthly Statement Billing',
      recurring: item.recurring || undefined
    };

    onAddAddOnRequest(newRequest);
    setConfirmAddOnItem(null);
    triggerSuccess(
      FEATURES.residentBilling
        ? `Invoice requested for "${item.name}"! Note: It will take 24 hours to 48 hours to activate the subscription.`
        : `Service request for "${item.name}" submitted! Note: It will take 24 hours to 48 hours to activate the subscription.`
    );
  };

  const handleHkDateChange = (val: string) => {
    setHkDate(val);
    if (!val) {
      setHkNoticeWarning(null);
      return;
    }

    const todayStr = getTodayIsoDate();
    const today = new Date(`${todayStr}T00:00:00`);
    const chosen = new Date(`${val}T00:00:00`);
    const diffMs = chosen.getTime() - today.getTime();
    const hours = Math.floor(diffMs / (1000 * 60 * 60));

    if (hours < 0) {
      setHkNoticeWarning("You cannot schedule cleaning in the past!");
    } else if (hours < 24) {
      setHkNoticeWarning("⚠️ Less than 24 hours notice: Requests within 24 hours require operations approval.");
    } else if (hours < 48) {
      setHkNoticeWarning("⚠️ Notice window is between 24-48 hours. Subject to housekeeping availability.");
    } else {
      setHkNoticeWarning(null);
    }
  };

  const handleHousekeepingSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!hkDate) {
      showToast('Please select a date for the housekeeping service.', 'error');
      return;
    }

    const todayStr = getTodayIsoDate();
    if (hkDate < todayStr) {
      showToast('Housekeeping booking cannot be set for a past date.', 'error');
      return;
    }

    let price = settings?.pricingTiers?.housekeepingSingle ?? 40;
    if (hkFrequency === 'Monthly') price = settings?.pricingTiers?.housekeepingMonthly ?? 140;
    if (hkFrequency === 'Bi-Monthly') price = settings?.pricingTiers?.housekeepingBiWeekly ?? 120;

    const newHkp: HousekeepingRequest = {
      id: `HKP-${Math.floor(400 + Math.random() * 599)}`,
      tenantId: tenant.id,
      tenantName: tenant.name,
      roomNumber: tenant.roomNumber,
      building: tenant.building,
      scheduleDate: hkDate,
      requestedAt: todayStr,
      frequency: hkFrequency,
      timeSlot: hkTimeSlot,
      cleaningType: hkCleaningType,
      priceValue: price,
      status: 'Scheduled',
      notes: hkNotes || undefined
    };

    const result: any = await onAddHousekeeping(newHkp);
    if (result && result.success === false) {
      showToast(result.error || 'Could not schedule cleaning visit.', 'error');
      return;
    }
    triggerSuccess(`Success! ${hkCleaningType} (${hkTimeSlot}) scheduled for ${formatDisplayDate(hkDate)} (${hkFrequency} - €${price}).`);
    setHkDate('');
    setHkNotes('');
    setHkNoticeWarning(null);
  };

  const handleCancelHousekeeping = (id: string, frequency: string) => {
    confirmDialog(
      "Cancel Cleaning Booking",
      `Are you sure you want to cancel your ${frequency} cleaning request?`
    ).then(confirmed => {
      if (confirmed) {
        if (onDeleteHousekeeping) {
          onDeleteHousekeeping(id);
          triggerSuccess("Your cleaning booking has been cancelled.");
        }
      }
    });
  };

  const handleTicketSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!tckSubject.trim() || !tckDesc.trim()) {
      showToast('Please fill in the ticket subject and description.', 'error');
      return;
    }

    const newTck: SupportTicket = {
      id: `TCK-${Math.floor(2000 + Math.random() * 7999)}`,
      tenantId: tenant.id,
      tenantName: tenant.name,
      roomNumber: tenant.roomNumber,
      building: tenant.building,
      category: tckCategory,
      subject: tckSubject,
      description: tckDesc,
      priority: tckPriority,
      status: 'Open',
      createdAt: getTodayIsoDate()
    };

    const result: any = await onAddTicket(newTck);
    if (result && result.success === false) {
      showToast(result.error || 'Could not raise support ticket.', 'error');
      return;
    }
    triggerSuccess(`Support Ticket (${tckCategory}) raised successfully! Staff has been alerted.`);
    setTckSubject('');
    setTckDesc('');
  };

  const handlePayInvoiceSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!checkoutInvoice) return;

    setPaymentProcessing(true);

    setTimeout(() => {
      setPaymentProcessing(false);
      onPayInvoice(checkoutInvoice.id, 'Desk Settlement Requested');
      const invId = checkoutInvoice.id;
      setCheckoutInvoice(null);
      triggerSuccess(`Desk settlement request submitted for Invoice ${invId}! Staff at the reception desk have been alerted.`);
    }, 400);
  };

  // Filter datasets belonging to this tenant
  const piiInfo = useMemo(() => getTenantPiiInfo(tenant), [tenant]);
  const hasActiveIdentityDoc = Boolean(tenant.idDocumentUrl && tenant.idDocumentUrl !== PII_WIPED_LABEL);
  const canUploadIdentity = useMemo(() => canResidentUploadIdentity(tenant), [tenant]);

  const openIdentityPreview = () => {
    if (!hasActiveIdentityDoc) return;
    let fileName = 'Official_Identity_Document';
    if (tenant.idDocumentUrl.includes('name=')) {
      try {
        const parsed = new URL(tenant.idDocumentUrl, 'http://localhost');
        fileName = parsed.searchParams.get('name') || fileName;
      } catch {}
    }
    setActivePreviewDoc({
      fileName,
      fileUrl: tenant.idDocumentUrl,
      downloadUrl: tenant.idDocumentDownloadUrl || tenant.idDocumentUrl,
      uploadedAt: tenant.idUploadedAt ? new Date(tenant.idUploadedAt).toLocaleDateString() : undefined,
    });
  };

  const handleResidentIdentityFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIdentityUploadError(null);

    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    const allowedExts = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);
    if (!allowedExts.has(ext)) {
      const msg = 'Unsupported format. Please upload a PDF, JPG, JPEG, PNG, or WEBP file.';
      setIdentityUploadError(msg);
      showToast(msg, 'error');
      return;
    }

    if (file.size <= 0 || file.size > 25 * 1024 * 1024) {
      const msg = 'File must be non-empty and under 25 MB.';
      setIdentityUploadError(msg);
      showToast(msg, 'error');
      return;
    }

    try {
      setIsUploadingIdentity(true);
      const formData = new FormData();
      formData.append('file', file);
      formData.append('category', 'identity');

      const uploadRes = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const uploadData = await uploadRes.json().catch(() => ({}));
      if (!uploadRes.ok || !uploadData?.url) {
        throw new Error(uploadData?.error || 'Failed to upload identity file.');
      }

      const saveRes = await fetch('/api/me/tenant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idDocumentUrl: uploadData.url }),
      });
      const saveData = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok || !saveData?.tenant) {
        throw new Error(saveData?.error || 'Failed to save identity document.');
      }

      onUpdateTenant?.(saveData.tenant);
      showToast('Identity document uploaded. 48-hour GDPR verification window started.', 'success');
    } catch (err: any) {
      const msg = err?.message || 'Could not upload identity document. Please try again.';
      setIdentityUploadError(msg);
      showToast(msg, 'error');
    } finally {
      setIsUploadingIdentity(false);
    }
  };

  const renderIdentityActionControls = (compactLabel?: string) => {
    if (canUploadIdentity) {
      return (
        <button
          type="button"
          onClick={() => identityFileInputRef.current?.click()}
          disabled={isUploadingIdentity}
          className="px-3.5 py-2 bg-brand-primary hover:bg-[#4E4E37] text-white text-[11px] font-bold rounded-xl transition-all cursor-pointer shadow-brand flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isUploadingIdentity ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Uploading...</span>
            </>
          ) : (
            <>
              <Upload className="h-3.5 w-3.5" />
              <span>{piiInfo.status === 'rejected' ? 'Re-upload ID' : compactLabel || 'Upload ID / Passport'}</span>
            </>
          )}
        </button>
      );
    }

    if (hasActiveIdentityDoc && !piiInfo.isReviewed) {
      return (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openIdentityPreview}
            className="px-3 py-1.5 bg-white hover:bg-brand-surface text-brand-dark border border-brand-border text-[11px] font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <Eye className="h-3.5 w-3.5 text-brand-primary" />
            <span>View</span>
          </button>
          <span className="px-2.5 py-1.5 bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold rounded-lg flex items-center gap-1">
            <Clock className="h-3 w-3 shrink-0" />
            <span>{piiInfo.hoursRemaining}h Window</span>
          </span>
        </div>
      );
    }

    return (
      <span className="px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10.5px] font-bold rounded-lg flex items-center gap-1.5">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
        <span>Reviewed &amp; Wiped</span>
      </span>
    );
  };
  const tenantAddOnRequests = addOnRequests.filter(r => r.tenantId === tenant.id || r.tenantName === tenant.name);
  const tenantHousekeepings = housekeepings.filter(h => h.tenantId === tenant.id || h.tenantName === tenant.name);
  const tenantTickets = tickets.filter(t => t.tenantId === tenant.id || t.tenantName === tenant.name);
  const tenantInvoices = useMemo(() => {
    const list = [...invoices.filter(i => i.tenantId === tenant.id || i.tenantName === tenant.name)];
    
    // Also check if primary contractUrl holds an invoice file
    if (tenant.contractUrl && (/invoice/i.test(tenant.contractUrl) || /invoice/i.test(tenant.contractFileName || ''))) {
      const fileName = tenant.contractFileName || 'Invoice_Document.pdf';
      const numMatch = fileName.match(/Invoice[_-]?([A-Za-z0-9]+)/i) || tenant.contractUrl.match(/Invoice[_-]?([A-Za-z0-9]+)/i);
      const invId = numMatch ? numMatch[1] : fileName.replace(/\.pdf$/i, '');
      const alreadyExists = list.some(
        m => m.id === invId || m.notes?.includes(invId) || m.invoiceFileName === fileName
      );
      if (!alreadyExists) {
        const rent = Number(tenant.monthlyRent) || 1200;
        const vat = Math.round(rent * 0.10 * 100) / 100;
        list.unshift({
          id: invId,
          tenantId: tenant.id,
          tenantName: tenant.name,
          roomNumber: tenant.roomNumber || '',
          building: tenant.building || '',
          date: tenant.contractStartDate || new Date().toISOString().split('T')[0],
          dueDate: tenant.contractEndDate || '2026-11-29',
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
          invoiceFileUrl: tenant.contractUrl,
          downloadUrl: tenant.contractDownloadUrl || tenant.contractUrl,
        });
      }
    }

    // Also include any invoice documents stored in tenant.additionalDocs
    const additional = tenant.additionalDocs || [];
    for (const doc of additional) {
      if (/invoice/i.test(doc.name || '') || /invoice/i.test(doc.url || '')) {
        const numMatch = doc.name?.match(/Invoice[_-]?([A-Za-z0-9]+)/i);
        const invId = numMatch ? numMatch[1] : (doc.name || 'INV-DOC').replace(/\.pdf$/i, '');
        const alreadyExists = list.some(
          m => m.id === invId || m.notes?.includes(invId) || m.invoiceFileName === doc.name
        );
        if (!alreadyExists) {
          const rent = Number(tenant.monthlyRent) || 1200;
          const vat = Math.round(rent * 0.10 * 100) / 100;
          list.unshift({
            id: invId,
            tenantId: tenant.id,
            tenantName: tenant.name,
            roomNumber: tenant.roomNumber || '',
            building: tenant.building || '',
            date: doc.uploadedAt || tenant.contractStartDate || new Date().toISOString().split('T')[0],
            dueDate: tenant.contractEndDate || '2026-11-29',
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
          });
        }
      }
    }
    return list;
  }, [invoices, tenant]);

  // Relevant announcements target audience matching
  const matchingNotifications = notifications.filter(n => {
    if (n.targetAudience === 'All Tenants') return true;
    if (n.targetAudience === 'Specific Building' && n.targetValue === tenant.building) return true;
    if (n.targetAudience === 'Specific Tenant' && n.targetValue === tenant.name) return true;
    if (n.targetAudience === 'Bulk Tenants' && n.targetValue && n.targetValue.split(',').includes(tenant.id)) return true;
    return false;
  });

  // Trigger alert message modal on login if there's an unread matching notification
  useEffect(() => {
    if (matchingNotifications.length > 0) {
      const unread = matchingNotifications.find(
        n => !n.isRead && !acknowledgedAlertIds.includes(n.id)
      );
      if (unread) {
        setLoginAlertNotification(unread);
      }
    }
  }, [matchingNotifications, acknowledgedAlertIds]);

  const handleAcknowledgeNotification = (id: string) => {
    setAcknowledgedAlertIds(prev => (prev.includes(id) ? prev : [...prev, id]));
    setLoginAlertNotification(null);
    fetch('/api/me/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notificationId: id }),
    }).catch(() => {});
  };

  const pendingInvoices = tenantInvoices.filter(i => i.status !== 'Paid');
  const totalOutstanding = pendingInvoices.reduce((sum, i) => sum + i.totalAmount, 0);
  const isAwaitingAssignment = !tenant.roomNumber || tenant.roomNumber === 'Awaiting Assignment';

  return (
    <div className="flex flex-col h-screen w-screen bg-brand-bg text-brand-dark overflow-hidden font-sans">
      <input
        ref={identityFileInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp"
        onChange={handleResidentIdentityFileChange}
        className="hidden"
        aria-label="Upload Official Government ID or Passport"
      />
      {ToastElement}
      <DialogElement />

      {/* 1. Header Banner */}
      <header className="bg-white border-b border-brand-border px-4 md:px-8 py-4 md:py-5 flex items-center justify-between shrink-0 shadow-xs z-10">
        
        <div className="flex items-center min-w-0">
          {/* Mobile hamburger menu button */}
          {!isAwaitingAssignment && (
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-brand-secondary hover:text-brand-primary hover:bg-brand-surface rounded-xl border border-brand-border cursor-pointer mr-3 shrink-0"
              title="Open Navigation Menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}

          <div className="h-9 w-9 rounded-xl bg-brand-surface text-brand-primary flex items-center justify-center border border-brand-border p-1.5 shrink-0 hidden sm:flex">
            <SevenRocksLogo className="h-full w-full text-brand-primary" />
          </div>
          <div className="sm:ml-3 min-w-0">
            <div className="flex items-center space-x-2">
              <h2 className="text-sm md:text-lg font-bold text-brand-dark font-serif truncate">Seven Rocks Resident Portal</h2>
              <span className={`text-[9px] md:text-[10px] border px-1.5 md:px-2 py-0.5 rounded-full font-bold uppercase tracking-wider shrink-0 ${
                isAwaitingAssignment 
                  ? 'bg-amber-50 text-amber-700 border-amber-200' 
                  : 'bg-brand-surface text-brand-primary border-brand-border'
              }`}>
                {isAwaitingAssignment ? 'Awaiting Allocation' : 'Active'}
              </span>
            </div>
            <p className="text-[10px] md:text-xs text-brand-secondary font-medium truncate">
              Suite: <strong className="text-brand-dark">{tenant.roomNumber || 'Awaiting Room Assignment'}</strong> • {tenant.building || 'Awaiting Location Allocation'}
            </p>
          </div>
        </div>

        {/* Navigation Tab Bar Controls (Desktop Only) */}
        {!isAwaitingAssignment && (
          <div className="hidden lg:flex space-x-1.5 bg-brand-surface border border-brand-border/60 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'overview' ? 'bg-brand-primary text-white' : 'text-brand-secondary hover:text-brand-dark'
              }`}
            >
              Dashboard
            </button>
            <button
              onClick={() => setActiveTab('addons')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'addons' ? 'bg-brand-primary text-white' : 'text-brand-secondary hover:text-brand-dark'
              }`}
            >
              Add-ons
            </button>
            <button
              onClick={() => setActiveTab('housekeeping')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'housekeeping' ? 'bg-brand-primary text-white' : 'text-brand-secondary hover:text-brand-dark'
              }`}
            >
              Housekeeping
            </button>
            <button
              onClick={() => setActiveTab('invoices')}
              className={`px-4 py-2 rounded-lg text-xs font-bold relative transition-all cursor-pointer flex items-center space-x-1.5 ${
                activeTab === 'invoices' || activeTab === 'billing' ? 'bg-brand-primary text-white' : 'text-brand-secondary hover:text-brand-dark'
              }`}
            >
              <span>Invoices</span>
              {pendingInvoices.length > 0 && (
                <span className="ml-1 px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[9px] font-extrabold">
                  {pendingInvoices.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('support')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'support' ? 'bg-brand-primary text-white' : 'text-brand-secondary hover:text-brand-dark'
              }`}
            >
              Support Tickets
            </button>
            <button
              onClick={() => setActiveTab('policies')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'policies' ? 'bg-brand-primary text-white' : 'text-brand-secondary hover:text-brand-dark'
              }`}
            >
              Terms & Policies
            </button>
          </div>
        )}

        {/* User profile & help guide controls */}
        <div className="flex items-center space-x-2 md:space-x-3 shrink-0">
          <Link
            href="/docs"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-brand-border bg-brand-surface hover:bg-[#E5E0D8] text-brand-primary text-[11px] font-bold transition-colors"
            title="Open Resident & App Usage Guide"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Help &amp; Guide</span>
          </Link>
          <div className="text-right hidden md:block">
            <span className="block text-xs font-bold text-brand-dark">{tenant.name}</span>
            <span className="block text-[10px] text-brand-stone font-mono">{tenant.email}</span>
          </div>
          <button
            onClick={onLogout}
            className="p-2 md:p-2.5 rounded-xl border border-brand-border bg-brand-surface hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer text-brand-secondary shrink-0"
            title="Log out of Portal"
          >
            <LogOut className="h-4 md:h-4.5 w-4 md:w-4.5" />
          </button>
        </div>

      </header>

      {/* 1b. Mobile Navigation Sidebar Overlay for Resident Portal */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden bg-slate-950/60 backdrop-blur-xs animate-fade-in">
          <div className="w-64 bg-white h-full shadow-2xl relative flex flex-col animate-slide-left">
            {/* Header */}
            <div className="p-6 border-b border-brand-border flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="bg-brand-surface text-brand-primary p-2 rounded-xl flex items-center justify-center border border-brand-border">
                  <SevenRocksLogo className="h-5 w-5 text-brand-primary" />
                </div>
                <div>
                  <h1 className="text-lg font-serif text-brand-primary leading-tight font-bold">Seven Rocks</h1>
                  <p className="text-[9px] font-bold uppercase tracking-widest text-brand-stone mt-0.5">Resident Portal</p>
                </div>
              </div>
              <button 
                onClick={() => setMobileMenuOpen(false)} 
                className="p-2 text-brand-stone hover:text-brand-dark cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Resident Info Box in Sidebar */}
            <div className="p-4 border-b border-brand-border bg-[#FAF9F6]">
              <p className="text-xs font-bold text-brand-dark">{tenant.name}</p>
              <p className="text-[10px] text-brand-stone font-mono mt-0.5 truncate">{tenant.email}</p>
              <p className="text-[10px] text-brand-secondary font-semibold mt-1">
                Suite: {tenant.roomNumber || 'Awaiting Room'}
              </p>
            </div>

            {/* Menu Items */}
            <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
              <button
                onClick={() => { setActiveTab('overview'); setMobileMenuOpen(false); }}
                className={`w-full flex items-center px-4 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'overview' ? 'bg-brand-surface text-brand-primary border border-brand-border' : 'text-brand-secondary hover:bg-brand-bg hover:text-brand-dark'
                }`}
              >
                <span>Dashboard Overview</span>
              </button>

              <button
                onClick={() => { setActiveTab('addons'); setMobileMenuOpen(false); }}
                className={`w-full flex items-center px-4 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'addons' ? 'bg-brand-surface text-brand-primary border border-brand-border' : 'text-brand-secondary hover:bg-brand-bg hover:text-brand-dark'
                }`}
              >
                <span>Add-ons</span>
              </button>

              <button
                onClick={() => { setActiveTab('housekeeping'); setMobileMenuOpen(false); }}
                className={`w-full flex items-center px-4 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'housekeeping' ? 'bg-brand-surface text-brand-primary border border-brand-border' : 'text-brand-secondary hover:bg-brand-bg hover:text-brand-dark'
                }`}
              >
                <span>Housekeeping</span>
              </button>

              <button
                onClick={() => { setActiveTab('invoices'); setMobileMenuOpen(false); }}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'invoices' || activeTab === 'billing' ? 'bg-brand-surface text-brand-primary border border-brand-border' : 'text-brand-secondary hover:bg-brand-bg hover:text-brand-dark'
                }`}
              >
                <span>Invoices</span>
                {pendingInvoices.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-rose-500 text-white">
                    {pendingInvoices.length} Due
                  </span>
                )}
              </button>

              <button
                onClick={() => { setActiveTab('support'); setMobileMenuOpen(false); }}
                className={`w-full flex items-center px-4 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'support' ? 'bg-brand-surface text-brand-primary border border-brand-border' : 'text-brand-secondary hover:bg-brand-bg hover:text-brand-dark'
                }`}
              >
                <span>Support Tickets</span>
              </button>

              <button
                onClick={() => { setActiveTab('policies'); setMobileMenuOpen(false); }}
                className={`w-full flex items-center px-4 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'policies' ? 'bg-brand-surface text-brand-primary border border-brand-border' : 'text-brand-secondary hover:bg-brand-bg hover:text-brand-dark'
                }`}
              >
                <span>Terms & Policies</span>
              </button>

              <Link
                href="/docs"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center gap-2 px-4 py-3 rounded-xl text-xs font-bold text-brand-primary bg-brand-surface/60 hover:bg-brand-surface border border-brand-border transition-all"
              >
                <BookOpen className="h-4 w-4" />
                <span>App Help &amp; Usage Guide</span>
              </Link>
            </nav>

            {/* Logout Footer inside Mobile Drawer */}
            <div className="p-4 border-t border-brand-border bg-brand-bg/30">
              <button
                onClick={() => { onLogout(); setMobileMenuOpen(false); }}
                className="w-full flex items-center justify-center space-x-2 py-3 bg-rose-50 hover:bg-rose-100 text-rose-800 rounded-xl text-xs font-bold border border-rose-200 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Log out of Portal</span>
              </button>
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* 2. Success Alert Notification Toast */}
      {successMessage && (
        <div className="bg-brand-primary text-white px-8 py-3 flex items-center justify-between shadow-brand z-50 animate-fade-in shrink-0 border-b border-brand-primary/20">
          <div className="flex items-center space-x-3 text-xs font-bold">
            <CheckCircle2 className="h-4 w-4 text-[#F5F5F0]" />
            <span>{successMessage}</span>
          </div>
          <button 
            onClick={() => setSuccessMessage(null)}
            className="text-white/60 hover:text-white font-bold text-xs"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 3. Primary Workspace Screen Area */}
      <main className="flex-1 overflow-y-auto p-4 md:p-8 bg-[#FAF9F6]">
        
        {isAwaitingAssignment ? (
          /* Custom Onboarding/Wait screen for unallocated tenants */
          <div className="max-w-3xl mx-auto space-y-8 animate-fade-in py-6">
            
            {/* Greeting status card */}
            <div className="relative">
              {/* Solid shadow layer as a background */}
              <div className="absolute inset-0 bg-brand-primary/10 rounded-3xl translate-x-2 translate-y-2"></div>
              
              <div className="relative bg-brand-surface text-brand-dark p-8 rounded-3xl border border-brand-stone/60 space-y-4 overflow-hidden">
                <div className="absolute top-[-50%] right-[-10%] w-[300px] h-[300px] rounded-full bg-brand-primary/5 blur-3xl pointer-events-none" />
                <div className="space-y-2 z-10 relative">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-brand-bg text-natural-dark-olive border border-brand-stone/30 tracking-wider uppercase">
                    <span className="h-1.5 w-1.5 rounded-full bg-brand-primary animate-pulse" />
                    Suite Assignment Pending
                  </span>
                  <h3 className="text-2xl font-serif font-bold text-natural-dark-olive">Welcome to Seven Rocks, {tenant.name}</h3>
                  <p className="text-xs text-brand-secondary leading-relaxed max-w-xl font-medium">
                    Your registration is complete. All passport &amp; personal identifiable information (PII) are reviewed by operations and securely wiped within 48 hours of upload in compliance with GDPR regulations.
                    Our operations team is currently allocating your premium room and unit number.
                  </p>
                </div>
              </div>
            </div>

            {/* Step Onboarding Tracker */}
            <div className="bg-white rounded-2xl border border-brand-border p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-brand-border pb-3">
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-brand-dark text-xs uppercase tracking-widest font-serif italic">
                    Your Seven Rocks GmbH Onboarding Journey
                  </h4>
                  <HelpTooltip
                    title="4-Step Onboarding Guide"
                    description="Complete Step 2 by uploading your ID or passport. Once Operations assigns your suite (Step 3) and finishes check-in (Step 4), full portal tabs unlock."
                    docId="resident-onboarding-journey"
                    context="resident"
                  />
                </div>
                <span className="text-[10px] font-semibold text-brand-stone">
                  PDF, JPG, PNG or WEBP (max 25 MB) &bull; Auto-wiped within 48h of upload
                </span>
              </div>

              <div className="space-y-3">
                {/* Step 1 */}
                <div className="p-4 sm:p-5 rounded-xl border border-emerald-200 bg-emerald-50/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="h-8 w-8 rounded-full bg-brand-primary text-white flex items-center justify-center text-xs font-bold shadow-brand shrink-0">
                      ✓
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-brand-dark">1. Apply Online</span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 uppercase tracking-wider">
                          Completed
                        </span>
                      </div>
                      <p className="text-[11px] text-brand-secondary leading-relaxed font-medium">
                        Registration submitted and portal access credentials logged in system.
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center sm:justify-end">
                    <span className="px-3 py-1.5 bg-white text-emerald-800 border border-emerald-200 text-[10.5px] font-bold rounded-lg flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span>Credentials Logged</span>
                    </span>
                  </div>
                </div>

                {/* Step 2: Identity Verification & PII Review */}
                <div
                  className={`p-4 sm:p-5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    piiInfo.isReviewed
                      ? 'border-emerald-200 bg-emerald-50/30'
                      : piiInfo.status === 'rejected'
                      ? 'border-rose-300 bg-rose-50/40'
                      : canUploadIdentity || hasActiveIdentityDoc
                      ? 'border-amber-300 bg-amber-50/35'
                      : 'border-brand-border bg-brand-bg/40'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        piiInfo.isReviewed
                          ? 'bg-brand-primary text-white shadow-brand'
                          : piiInfo.status === 'rejected'
                          ? 'bg-rose-600 text-white'
                          : 'bg-amber-500 text-white'
                      }`}
                    >
                      {piiInfo.isReviewed ? '✓' : '2'}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-brand-dark">2. Identity &amp; PII Review</span>
                        <HelpTooltip
                          title="48-Hour Identity File Policy"
                          description="Upload a clear PDF, JPG, PNG, or WEBP scan (up to 25 MB). Files are automatically purged within 48 hours of upload in compliance with Austrian GDPR rules."
                          docId="resident-onboarding-journey"
                          context="resident"
                        />
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${
                            piiInfo.isReviewed
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : piiInfo.status === 'rejected'
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : hasActiveIdentityDoc
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-amber-50 text-amber-900 border-amber-300'
                          }`}
                        >
                          {piiInfo.isReviewed
                            ? 'Reviewed'
                            : piiInfo.status === 'rejected'
                            ? 'Flagged'
                            : hasActiveIdentityDoc
                            ? 'Under Review'
                            : 'Action Required'}
                        </span>
                      </div>
                      <p className="text-[11px] text-brand-secondary leading-relaxed font-medium">
                        {piiInfo.isReviewed
                          ? 'Passport and PII reviewed. Document copy wiped within 48 hours of upload per GDPR privacy policy.'
                          : piiInfo.status === 'rejected'
                          ? `Your previous identity upload was flagged.${tenant.idRejectionReason ? ` Reason: "${tenant.idRejectionReason}".` : ''} Please re-upload a clear passport or government ID scan.`
                          : hasActiveIdentityDoc
                          ? `Identity document awaiting operations review. Secure 48-hour auto-wipe window active (${piiInfo.hoursRemaining}h remaining).`
                          : 'Upload your passport or government ID copy so compliance operations can verify your identity. Automatically wiped within 48 hours of upload.'}
                      </p>
                      {identityUploadError && (
                        <p className="text-[11px] font-semibold text-rose-700 pt-0.5">{identityUploadError}</p>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center sm:justify-end">
                    {renderIdentityActionControls('Upload ID / Passport')}
                  </div>
                </div>

                {/* Step 3: Unit Assignment */}
                <div
                  className={`p-4 sm:p-5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    canUploadIdentity
                      ? 'border-brand-border bg-brand-bg/40'
                      : 'border-amber-200 bg-amber-50/25'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        canUploadIdentity
                          ? 'bg-brand-surface text-brand-stone border border-brand-border'
                          : 'bg-amber-500 text-white animate-pulse'
                      }`}
                    >
                      3
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-brand-dark">3. Unit Assignment</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${
                            canUploadIdentity
                              ? 'bg-slate-100 text-slate-700 border-slate-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {canUploadIdentity ? 'Queued' : 'In Progress'}
                        </span>
                      </div>
                      <p className="text-[11px] text-brand-secondary leading-relaxed font-medium">
                        {canUploadIdentity
                          ? 'Operations will allocate your building and suite number once your identity document is submitted.'
                          : 'Awaiting operations staff to assign your building and suite number.'}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center sm:justify-end">
                    <span className="px-3 py-1.5 bg-white text-brand-secondary border border-brand-border text-[10.5px] font-bold rounded-lg flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-brand-stone shrink-0" />
                      <span>{canUploadIdentity ? 'After Step 2' : 'Operations Team'}</span>
                    </span>
                  </div>
                </div>

                {/* Step 4: Check-in Verification */}
                <div className="p-4 sm:p-5 rounded-xl border border-brand-border bg-brand-bg/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="h-8 w-8 rounded-full bg-brand-surface text-brand-stone border border-brand-border flex items-center justify-center text-xs font-bold shrink-0">
                      4
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-brand-dark">
                          {FEATURES.residentBilling ? '4. Pay Escrow' : '4. Check-in Verification'}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 uppercase tracking-wider">
                          Upcoming
                        </span>
                      </div>
                      <p className="text-[11px] text-brand-secondary leading-relaxed font-medium">
                        {FEATURES.residentBilling
                          ? 'Settle move-in invoice and deposit to unlock smart-key and portal services.'
                          : 'Front desk completes check-in verification to unlock your smart-key and full portal access.'}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center sm:justify-end">
                    <span className="px-3 py-1.5 bg-white text-brand-stone border border-brand-border text-[10.5px] font-bold rounded-lg flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span>Move-in Unlock</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Informative details */}
            <div className="bg-brand-surface/50 border border-brand-border rounded-2xl p-6 space-y-4">
              <div className="flex items-center space-x-2">
                <Sparkles className="h-5 w-5 text-brand-primary" />
                <h4 className="font-bold text-brand-dark text-xs uppercase tracking-wider">Premium Seven Rocks GmbH Services</h4>
              </div>
              <p className="text-xs text-brand-secondary leading-relaxed font-medium">
                Seven Rocks GmbH stays include complimentary high-performance gym membership, wellness suites (saunas & steam rooms), high-speed fiber internet, and biometric smart-keys.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
                <div className="p-3 bg-white border border-brand-border rounded-xl flex items-center space-x-2.5">
                  <span className="h-2 w-2 rounded-full bg-brand-primary" />
                  <span className="font-semibold text-brand-dark">Preferred Building: {tenant.building || 'Seven Rocks'}</span>
                </div>
                <div className="p-3 bg-white border border-brand-border rounded-xl flex items-center space-x-2.5">
                  <span className="h-2 w-2 rounded-full bg-brand-primary" />
                  <span className="font-semibold text-brand-dark">Lease Length: {tenant.contractLengthMonths} Months Stay</span>
                </div>
              </div>
            </div>

            {/* Terms & Conditions preview for awaiting assignment tenants */}
            <div className="bg-[#DED9CF]/30 border border-[#DED9CF] rounded-2xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center space-x-3">
                  <div className="p-2.5 bg-white border border-[#DED9CF] rounded-xl text-brand-primary shrink-0">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-brand-dark text-xs uppercase tracking-wider">Seven Rocks GmbH Terms & Policies</h4>
                    <p className="text-[10px] text-brand-secondary font-semibold">Review House Rules, Escrow Security policies, and community guidelines.</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={handleDownloadPersonalData}
                    disabled={isExportingData}
                    className="px-4 py-2 bg-white hover:bg-brand-surface text-brand-dark border border-brand-border text-[11px] font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5 text-brand-primary" />
                    <span>{isExportingData ? 'Exporting...' : 'Download My Data (GDPR Art. 15/20)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPoliciesModal(true)}
                    className="px-4 py-2 bg-brand-primary hover:bg-[#4E4E37] text-white text-[11px] font-bold rounded-xl transition-all cursor-pointer shadow-brand"
                  >
                    Inspect Terms & Policies
                  </button>
                </div>
              </div>
            </div>

            <div className="text-center pt-2">
              <p className="text-[10px] text-brand-stone font-bold uppercase tracking-wider">
                Please wait or contact our Seven Rocks operations if you have questions.
              </p>
            </div>
          </div>
        ) : (
          /* Normal tabbed portal layout */
          <>
            {/* --- TABS 1: OVERVIEW DASHBOARD --- */}
            {activeTab === 'overview' && (
          <div className="space-y-8 animate-fade-in">
            
            {/* Header Greeting Banner */}
            <div className="relative">
              {/* Solid shadow layer as a background */}
              <div className="absolute inset-0 bg-brand-primary/10 rounded-3xl translate-x-2 translate-y-2"></div>
              
              <div className="relative bg-brand-surface text-brand-dark p-8 rounded-3xl border border-brand-stone/60 flex flex-col md:flex-row md:items-center justify-between gap-6 overflow-hidden">
                <div className="space-y-2 z-10">
                  <h3 className="text-2xl md:text-3xl font-serif font-bold text-natural-dark-olive">Welcome to dashboard, {tenant.name}</h3>
                  <p className="text-xs text-brand-secondary leading-relaxed max-w-xl font-medium">
                    We are glad to have you checked-in at <strong className="text-brand-dark font-bold">{tenant.building}</strong>. 
                    Below are your lease terms, active luxury additions, and digital home services options.
                  </p>
                </div>

                <div className="bg-brand-bg border border-brand-stone/40 p-4 rounded-2xl shrink-0 z-10 font-mono text-right text-xs space-y-1 shadow-sm">
                  <p className="text-brand-stone font-semibold">Checked-In Date:</p>
                  <strong className="text-brand-dark font-extrabold">{tenant.contractStartDate}</strong>
                  <p className="text-brand-stone font-semibold pt-2">Contract End date:</p>
                  <strong className="text-brand-dark font-extrabold">{tenant.contractEndDate}</strong>
                </div>
              </div>
            </div>

            {/* Main grid columns */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              
              {/* Column 1 & 2: Leasehold Details & Active Services */}
              <div className="lg:col-span-2 space-y-6">
                
                {/* Leasehold Contract info */}
                <div className="bg-white rounded-2xl border border-brand-border p-6 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-brand-border pb-3">
                    <h4 className="font-bold text-brand-dark text-sm font-serif italic flex items-center gap-2">
                      <Building2 className="h-4.5 w-4.5 text-brand-primary" />
                      <span>Resident Lease Details</span>
                      <HelpTooltip
                        title="Lease Details & GDPR Export"
                        description="Review your rent, lease duration, escrow deposit, and co-occupancy status. Use Download My Data anytime for an instant GDPR Art. 15/20 JSON archive."
                        docId="resident-overview"
                        context="resident"
                      />
                    </h4>
                    <button
                      type="button"
                      onClick={handleDownloadPersonalData}
                      disabled={isExportingData}
                      data-testid="gdpr-export-btn"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-border bg-brand-surface hover:bg-white text-[11px] font-bold text-brand-dark transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5 text-brand-primary" />
                      <span>{isExportingData ? 'Exporting JSON...' : 'Download My Data (GDPR Art. 15/20)'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                    <div className="bg-brand-surface p-3.5 rounded-xl border border-brand-border/60">
                      <span className="text-brand-stone font-semibold block mb-1">Monthly Base Rent</span>
                      <strong className="text-brand-dark text-base font-mono font-extrabold">€{tenant.monthlyRent.toFixed(2)}</strong>
                    </div>

                    <div className="bg-brand-surface p-3.5 rounded-xl border border-brand-border/60">
                      <span className="text-brand-stone font-semibold block mb-1">Lease Length</span>
                      <strong className="text-brand-dark text-base font-extrabold">{tenant.contractLengthMonths} Months</strong>
                    </div>

                    <div className="bg-brand-surface p-3.5 rounded-xl border border-brand-border/60">
                      <span className="text-brand-stone font-semibold block mb-1">Escrow Deposit</span>
                      <strong className="text-brand-dark text-base font-mono font-extrabold">€{tenant.depositAmount.toFixed(2)}</strong>
                      <span className="block text-[9px] text-brand-stone mt-0.5 uppercase font-bold">({tenant.depositStatus})</span>
                    </div>

                    <div className="bg-brand-surface p-3.5 rounded-xl border border-brand-border/60">
                      <span className="text-brand-stone font-semibold block mb-1">Co-Occupancy</span>
                      <strong className="text-brand-dark text-base font-extrabold">
                        {tenant.hasExtraPerson ? 'Active' : 'None'}
                      </strong>
                      <span className="block text-[9px] text-brand-stone mt-0.5 uppercase font-bold">
                        {tenant.hasExtraPerson ? `+€${settings?.pricingTiers?.extraPersonSurcharge ?? 100}/Mo Surcharge` : 'Single Occupant'}
                      </span>
                    </div>
                  </div>

                  {/* Stay Extension Request System */}
                  <div className="mt-5 pt-4 border-t border-brand-border">
                    {(() => {
                      const pendingExtension = extensionRequests.find(
                        (r) => r.tenantId === tenant.id && r.status === 'Pending'
                      );
                      const reviewedExtensions = extensionRequests
                        .filter((r) => r.tenantId === tenant.id && (r.status === 'Approved' || r.status === 'Rejected'))
                        .sort((a, b) => {
                          const bKey = b.reviewedAt || b.requestDate || '';
                          const aKey = a.reviewedAt || a.requestDate || '';
                          return bKey.localeCompare(aKey);
                        });
                      const latestDecision = reviewedExtensions[0];

                      if (pendingExtension) {
                        return (
                          <div className="bg-amber-50/65 border border-amber-200/80 rounded-2xl p-4.5 space-y-3">
                            <div className="flex items-start space-x-3">
                              <div className="p-2 bg-amber-100/80 rounded-xl text-amber-800 shrink-0">
                                <Clock className="h-4.5 w-4.5 animate-pulse" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-1.5">
                                    <h5 className="text-xs font-bold text-amber-950">Stay Extension Request Pending</h5>
                                    <HelpTooltip
                                      title="Pending Stay Extension"
                                      description="Your extension request is queued for Property Operations review. When approved, your Contract End date updates automatically here."
                                      docId="resident-overview"
                                      context="resident"
                                    />
                                  </div>
                                  <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[9px] font-extrabold uppercase rounded-full border border-amber-200">
                                    Under Admin Review
                                  </span>
                                </div>
                                <p className="text-[10px] text-amber-800 mt-0.5 font-medium leading-relaxed">
                                  Submitted on {formatDisplayDate(pendingExtension.requestDate)}. The Seven Rocks property management team is reviewing your requested stay extension.
                                </p>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-[10px] bg-white/80 p-2.5 rounded-xl border border-amber-200 font-medium">
                              <div>
                                <span className="text-brand-stone font-semibold">Requested Stay:</span>
                                <p className="text-brand-dark font-bold">+{pendingExtension.requestedDurationMonths} Months</p>
                              </div>
                              <div>
                                <span className="text-brand-stone font-semibold">Proposed Check-out:</span>
                                <p className="text-brand-dark font-bold font-mono">{formatDisplayDate(pendingExtension.newEndDate)}</p>
                              </div>
                              {pendingExtension.notes && (
                                <div className="col-span-2 pt-1 border-t border-amber-100">
                                  <span className="text-brand-stone font-semibold">Your Notes:</span>
                                  <p className="text-brand-secondary italic truncate">{pendingExtension.notes}</p>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      }

                      const currentEndBase = tenant.contractEndDate || getTodayIsoDate();
                      const proposedDate = isCustomExtDate && customExtDate
                        ? customExtDate
                        : addLeaseMonths(currentEndBase, extMonths);
                      const calculatedSelectedMonths = isCustomExtDate && customExtDate && customExtDate > currentEndBase
                        ? calculateLeaseMonths(currentEndBase, customExtDate)
                        : extMonths;

                      return (
                        <div className="space-y-4">
                          {latestDecision && (
                            <div
                              data-testid="latest-extension-decision"
                              className={`rounded-2xl p-4 border space-y-2 ${
                                latestDecision.status === 'Approved'
                                  ? 'bg-emerald-50/70 border-emerald-200'
                                  : 'bg-rose-50/70 border-rose-200'
                              }`}
                            >
                              <div className="flex items-start gap-2.5">
                                {latestDecision.status === 'Approved' ? (
                                  <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                                ) : (
                                  <XCircle className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" />
                                )}
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <span
                                      className={`text-xs font-bold ${
                                        latestDecision.status === 'Approved' ? 'text-emerald-950' : 'text-rose-950'
                                      }`}
                                    >
                                      {latestDecision.status === 'Approved'
                                        ? 'Latest Extension Request Approved'
                                        : 'Latest Extension Request Declined'}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 text-[9px] font-extrabold uppercase rounded-full border ${
                                        latestDecision.status === 'Approved'
                                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                          : 'bg-rose-100 text-rose-800 border-rose-200'
                                      }`}
                                    >
                                      {latestDecision.status}
                                    </span>
                                  </div>
                                  <p
                                    className={`text-[10px] mt-0.5 font-medium ${
                                      latestDecision.status === 'Approved' ? 'text-emerald-800' : 'text-rose-800'
                                    }`}
                                  >
                                    {latestDecision.status === 'Approved'
                                      ? `Lease extended (+${latestDecision.requestedDurationMonths}m) from ${formatDisplayDate(latestDecision.currentEndDate)} to ${formatDisplayDate(latestDecision.newEndDate)}`
                                      : `Requested checkout (${formatDisplayDate(latestDecision.newEndDate)}) was declined`}
                                    {latestDecision.reviewedAt ? ` on ${formatDisplayDate(latestDecision.reviewedAt)}.` : '.'}
                                  </p>
                                  {latestDecision.reviewNotes && (
                                    <p className="text-[10px] text-brand-secondary mt-1 bg-white/80 px-2.5 py-1.5 rounded-lg border border-brand-border/60 italic">
                                      Admin Note: {latestDecision.reviewNotes}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}

                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <h5 className="text-xs font-bold text-brand-dark">Stay Extension Request</h5>
                                <HelpTooltip
                                  title="Requesting a Lease Extension"
                                  description="Choose extra months or a custom requested checkout date. Management reviews the request and updates your lease once approved."
                                  docId="resident-overview"
                                  context="resident"
                                />
                              </div>
                              <p className="text-[10px] text-brand-stone font-medium mt-0.5">
                                Select a stay extension duration (1–12 months) or pick an exact requested end date.
                              </p>
                            </div>
                            <span className="text-[9px] font-bold bg-brand-surface text-brand-primary px-2 py-0.5 border border-brand-border rounded-lg uppercase tracking-wide shrink-0">
                              Proposed Checkout: <span className="font-mono">{proposedDate ? formatDisplayDate(proposedDate) : 'Select date'}</span>
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                            {/* Dropdown or Custom End Date Selector */}
                            <div className="md:col-span-5 space-y-1">
                              <div className="flex items-center justify-between">
                                <label className="block text-[9px] font-bold text-brand-stone uppercase tracking-wide">
                                  {isCustomExtDate ? 'Custom Requested End Date' : 'Select Extension Period'}
                                </label>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsCustomExtDate(!isCustomExtDate);
                                    setCustomExtDate('');
                                  }}
                                  className="text-[9px] font-bold text-brand-primary hover:underline cursor-pointer"
                                >
                                  {isCustomExtDate ? 'Use Months Dropdown' : 'Choose Custom Date'}
                                </button>
                              </div>
                              {!isCustomExtDate ? (
                                <select
                                  id="extension-period-dropdown"
                                  value={extMonths}
                                  onChange={(e) => setExtMonths(parseInt(e.target.value, 10))}
                                  disabled={isSubmittingExtension}
                                  className="w-full bg-white border border-brand-border rounded-xl p-2 text-xs font-semibold text-brand-dark focus:outline-none cursor-pointer focus:ring-1 focus:ring-brand-primary"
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
                                  min={currentEndBase}
                                  value={customExtDate}
                                  onChange={(e) => setCustomExtDate(e.target.value)}
                                  disabled={isSubmittingExtension}
                                  className="w-full bg-white border border-brand-border rounded-xl p-2 text-xs font-mono font-semibold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                                />
                              )}
                            </div>

                            {/* Brief explanation or context note */}
                            <div className="md:col-span-7">
                              <label className="block text-[9px] font-bold text-brand-stone uppercase tracking-wide mb-1">
                                Message or Notes for Admin Team
                              </label>
                              <input
                                type="text"
                                placeholder="e.g. Project extended, personal relocation timing..."
                                value={extNotes}
                                onChange={(e) => setExtNotes(e.target.value)}
                                disabled={isSubmittingExtension}
                                className="w-full bg-white border border-brand-border rounded-xl p-2 text-xs text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                              />
                            </div>
                          </div>

                          {/* Action submission buttons */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-brand-border/60">
                            <button
                              type="button"
                              onClick={() => setShowDepartureModal(true)}
                              className="px-3 py-1.5 bg-brand-surface hover:bg-rose-50 text-rose-800 border border-brand-border text-[10px] font-bold rounded-xl transition-all cursor-pointer"
                            >
                              Request Early Departure / Cancellation
                            </button>
                            <button
                              type="button"
                              id="submit-extension-request-btn"
                              disabled={isSubmittingExtension || (isCustomExtDate && (!customExtDate || customExtDate <= currentEndBase))}
                              onClick={() => handleRequestExtension(extMonths, extNotes, isCustomExtDate ? customExtDate : undefined)}
                              className="px-4 py-2 bg-brand-primary hover:bg-[#4E4E37] text-white text-[11px] font-bold rounded-xl transition-all cursor-pointer shadow-brand flex items-center space-x-1.5 disabled:opacity-50"
                            >
                              <Sparkles className="h-3.5 w-3.5 text-[#E5E0D8]" />
                              <span>
                                {isSubmittingExtension
                                  ? 'Submitting...'
                                  : isCustomExtDate
                                  ? `Submit Extension (${calculatedSelectedMonths} mo)`
                                  : `Submit ${extMonths}-Month Stay Request`}
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {Array.isArray(tenant.stayHistory) && tenant.stayHistory.length > 0 && (
                    <div className="mt-5 pt-4 border-t border-brand-border space-y-2.5" data-testid="resident-stay-history">
                      <div className="flex items-center gap-1.5">
                        <History className="h-3.5 w-3.5 text-brand-primary" />
                        <h5 className="text-xs font-bold text-brand-dark">Stay &amp; Extension History</h5>
                      </div>
                      <div className="space-y-2">
                        {[...tenant.stayHistory].reverse().map((entry, idx) => (
                          <div
                            key={`stay-hist-${idx}`}
                            className="p-2.5 bg-brand-surface rounded-xl border border-brand-border/70 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                          >
                            <div>
                              <span className="font-bold text-brand-dark capitalize">
                                {entry.type === 'extension' ? 'Lease Extended' : entry.type}
                              </span>
                              {entry.months ? (
                                <span className="ml-1.5 px-1.5 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-[9px] font-bold">
                                  +{entry.months}m
                                </span>
                              ) : null}
                              {(entry.fromEnd || entry.toEnd) && (
                                <p className="text-[10px] text-brand-stone font-mono mt-0.5">
                                  {entry.fromEnd ? formatDisplayDate(entry.fromEnd) : '—'} → {entry.toEnd ? formatDisplayDate(entry.toEnd) : '—'}
                                </p>
                              )}
                              {entry.notes && (
                                <p className="text-[10px] text-brand-secondary italic mt-0.5">{entry.notes}</p>
                              )}
                            </div>
                            <div className="text-right text-[10px] text-brand-stone">
                              {entry.updatedAt && <p className="font-mono">{formatDisplayDate(entry.updatedAt)}</p>}
                              {entry.updatedBy && <p className="text-[9px]">{entry.updatedBy}</p>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Active Services List */}
                <div className="bg-white rounded-2xl border border-brand-border p-6 shadow-xs">
                  <h4 className="font-bold text-brand-dark text-sm font-serif italic mb-4 border-b border-brand-border pb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4.5 w-4.5 text-brand-primary" />
                      <span>Active Add-on Services</span>
                    </div>
                    <button
                      onClick={() => setActiveTab('addons')}
                      className="text-[10px] text-brand-primary font-bold hover:underline"
                    >
                      Browse Catalog →
                    </button>
                  </h4>

                  {tenant.activeAddOns.length === 0 ? (
                    <div className="p-8 text-center text-xs text-brand-stone italic bg-brand-surface border border-dashed border-brand-border rounded-xl">
                      No optional add-ons or kitchen kits are active currently. Subscribe in the Add-on tab.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {tenant.activeAddOns.map((addonStr, i) => (
                        <div 
                          key={`act-${i}`} 
                          className="p-3 bg-brand-surface rounded-xl border border-brand-border flex items-center space-x-3 text-xs"
                        >
                          <div className="p-2 bg-white rounded-lg border border-brand-border text-brand-primary">
                            <CheckCircle2 className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="font-bold text-brand-dark">{addonStr.split(' (')[0]}</p>
                            <p className="text-[10px] text-brand-stone font-semibold font-mono">{addonStr.substring(addonStr.indexOf('('))}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Lease Contract & Official Documents Card */}
                <div className="bg-white rounded-2xl border border-brand-border p-6 shadow-xs space-y-5">
                  <div className="flex items-center justify-between border-b border-brand-border pb-3">
                    <h4 className="font-bold text-brand-dark text-sm font-serif italic flex items-center gap-2">
                      <FileText className="h-4.5 w-4.5 text-brand-primary" />
                      <span>Your Signed Lease Agreement & Documents</span>
                    </h4>
                    <span className="text-[10.5px] bg-[#EAE8E1] border border-[#DCDAD2] text-brand-primary font-bold px-2.5 py-1 rounded-full flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5" /> Official Compliance
                    </span>
                  </div>

                  {/* Government ID & Passport Compliance Verification Record */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold text-brand-stone uppercase tracking-wider block">Identity &amp; Passport Compliance Record</span>
                    <div className={`p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs border ${
                      piiInfo.status === 'rejected'
                        ? 'bg-rose-50/40 border-rose-300'
                        : 'bg-brand-surface border-brand-border'
                    }`}>
                      <div className="flex items-center space-x-2.5 min-w-0">
                        <ShieldCheck className="h-5 w-5 text-brand-primary shrink-0" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-bold text-brand-dark">Official Government ID / Passport</p>
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                              piiInfo.isReviewed
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : piiInfo.status === 'rejected'
                                ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                : hasActiveIdentityDoc
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}>
                              {piiInfo.isReviewed ? 'Reviewed' : piiInfo.status === 'rejected' ? 'Flagged' : hasActiveIdentityDoc ? 'Under Review' : 'Not Uploaded'}
                            </span>
                          </div>
                          <p className="text-[10px] text-brand-stone mt-0.5 leading-relaxed">
                            {piiInfo.isReviewed
                              ? 'Status: Reviewed. Sensitive passport & PII data wiped within 48 hours of upload per GDPR data minimization.'
                              : piiInfo.status === 'rejected'
                              ? `Status: Flagged.${tenant.idRejectionReason ? ` Reason: "${tenant.idRejectionReason}".` : ''} Please re-upload a clear passport or government ID (PDF, JPG, PNG, or WEBP; purged within 48 hours of upload).`
                              : hasActiveIdentityDoc
                              ? `Status: Under Review. Identity document is being verified and will be automatically purged within 48 hours (${piiInfo.hoursRemaining}h remaining).`
                              : 'No official identity document on file. Upload your passport or government ID (PDF, JPG, PNG, or WEBP, max 25 MB) for compliance verification.'}
                          </p>
                          {identityUploadError && (
                            <p className="text-[10px] font-semibold text-rose-700 mt-1">{identityUploadError}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center space-x-2 shrink-0">
                        {renderIdentityActionControls('Upload ID / Passport')}
                      </div>
                    </div>
                  </div>

                  {/* Primary Lease Agreement */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold text-brand-stone uppercase tracking-wider block">Primary Leasehold Agreement</span>
                    {tenant.contractUrl ? (
                      <div className="p-4 bg-brand-surface border border-brand-border rounded-xl flex items-center justify-between text-xs">
                        <div className="flex items-center space-x-2.5 min-w-0">
                          <FileText className="h-5 w-5 text-brand-primary shrink-0" />
                          <div className="min-w-0">
                            <p className="font-bold text-brand-dark truncate">{tenant.contractFileName || 'Seven_Rocks_Lease_Agreement.pdf'}</p>
                            <p className="text-[10px] text-brand-stone font-mono">
                              Signed on {tenant.contractStartDate} &bull; Valid to {tenant.contractEndDate}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setActivePreviewDoc({
                                fileName: tenant.contractFileName || 'Seven_Rocks_Lease_Agreement.pdf',
                                fileUrl: tenant.contractUrl!,
                                downloadUrl: tenant.contractDownloadUrl || tenant.contractUrl,
                                uploadedAt: tenant.contractStartDate,
                              });
                            }}
                            className="text-[10.5px] font-bold text-brand-secondary hover:text-brand-primary bg-white border border-brand-border px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                          >
                            <Eye className="h-3 w-3" />
                            <span>View</span>
                          </button>
                          <a
                            href={tenant.contractDownloadUrl || tenant.contractUrl}
                            download={tenant.contractFileName || 'Seven_Rocks_Lease_Agreement.pdf'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[10.5px] font-bold text-brand-primary hover:text-brand-dark bg-white border border-brand-border px-2.5 py-1.5 rounded-lg transition-colors flex items-center gap-1"
                            title="Download Agreement"
                          >
                            <Download className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-brand-stone italic py-2">No lease agreement uploaded yet.</p>
                    )}
                  </div>

                  {/* Additional Agreements & Compliance Documents */}
                  {tenant.additionalDocs && tenant.additionalDocs.length > 0 && (
                    <div className="space-y-2.5 pt-3 border-t border-brand-surface">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-brand-stone uppercase tracking-wider block">Additional Vault &amp; Compliance Documents</span>
                        <span className="text-[10px] font-semibold text-brand-stone">{tenant.additionalDocs.length} Document(s)</span>
                      </div>
                      <div className="space-y-2">
                        {tenant.additionalDocs.map((doc, idx) => (
                          <div key={`add-doc-${idx}`} className="p-3 bg-brand-surface/60 border border-brand-border rounded-xl flex items-center justify-between text-xs">
                            <div className="flex items-center space-x-2.5 min-w-0">
                              <FileText className="h-4.5 w-4.5 text-brand-secondary shrink-0" />
                              <div className="min-w-0">
                                <p className="font-bold text-brand-dark truncate">{doc.name}</p>
                                <p className="text-[10px] text-brand-stone font-mono">
                                  {doc.uploadedAt ? `Uploaded ${doc.uploadedAt}` : 'Compliance Record'}
                                  {doc.size ? ` • ${doc.size}` : ''}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center space-x-2 shrink-0">
                              {doc.url && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActivePreviewDoc({
                                      fileName: doc.name,
                                      fileUrl: doc.url!,
                                      downloadUrl: doc.downloadUrl || doc.url,
                                      uploadedAt: doc.uploadedAt,
                                      fileSize: doc.size,
                                    });
                                  }}
                                  className="text-[10.5px] font-bold text-brand-secondary hover:text-brand-primary bg-white border border-brand-border px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                                >
                                  <Eye className="h-3 w-3" />
                                  <span>View</span>
                                </button>
                              )}
                              {(doc.downloadUrl || doc.url) && (
                                <a
                                  href={doc.downloadUrl || doc.url}
                                  download={doc.name}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[10.5px] font-bold text-brand-primary hover:text-brand-dark bg-white border border-brand-border px-2.5 py-1.5 rounded-lg transition-colors flex items-center gap-1"
                                  title="Download File"
                                >
                                  <Download className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Property Handover, Inspections & Inventory */}
                <div className="bg-white rounded-2xl border border-brand-border p-6 shadow-xs space-y-6">
                  <div className="flex items-center justify-between border-b border-brand-border pb-3">
                    <h4 className="font-bold text-brand-dark text-sm font-serif italic flex items-center gap-2">
                      <ClipboardList className="h-4.5 w-4.5 text-brand-primary" />
                      <span>Property Handover & Suite Inventory</span>
                      <HelpTooltip
                        title="Suite Inventory & Photos"
                        description="Inspect the registered suite inventory checklist and check-in/check-out condition photos recorded by Property Operations."
                        docId="resident-overview"
                        context="resident"
                      />
                    </h4>
                    {(() => {
                      const isInspected = tenant.verificationChecklist?.handoverInspected?.status === 'Approved' || (tenant.checkInImages && tenant.checkInImages.length > 0);
                      return (
                        <span className={`text-[10.5px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 border ${
                          isInspected
                            ? 'bg-[#EAE8E1] border-[#DCDAD2] text-brand-primary'
                            : 'bg-amber-50 border-amber-200 text-amber-800'
                        }`}>
                          {isInspected ? <ShieldCheck className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                          <span>{isInspected ? 'Handover Inspected' : 'Inspection Pending'}</span>
                        </span>
                      );
                    })()}
                  </div>

                  {/* 1. Check-In & Check-Out Inspection Images */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Check-In Images */}
                    <div className="space-y-2.5">
                      <span className="text-[11px] font-bold text-brand-stone uppercase tracking-wider block">Check-In Inspection Photos</span>
                      {tenant.checkInImages && tenant.checkInImages.length > 0 ? (
                        <div className="grid grid-cols-2 gap-2">
                          {tenant.checkInImages.map((img, i) => (
                            <div 
                              key={`ch-in-${i}`}
                              onClick={() => setSelectedInspectionImage({
                                url: img,
                                title: `Check-In Inspection Photo #${i + 1}`,
                                filename: `checkin-photo-${i + 1}.png`
                              })}
                              className="group relative h-24 rounded-xl border border-brand-border overflow-hidden cursor-pointer hover:border-brand-primary transition-all shadow-2xs"
                            >
                              <img 
                                src={img} 
                                alt={`Check-In ${i + 1}`} 
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                referrerPolicy="no-referrer"
                              />
                              <div className="absolute inset-0 bg-black/15 group-hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                                <span className="text-[10px] text-white font-bold bg-slate-900/80 px-2 py-1 rounded-md">View Photo</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="p-5 text-center text-xs text-brand-stone italic bg-brand-surface border border-dashed border-brand-border rounded-xl h-24 flex items-center justify-center">
                          No check-in photos available.
                        </div>
                      )}
                    </div>

                    {/* Check-Out Images */}
                    <div className="space-y-2.5">
                      <span className="text-[11px] font-bold text-brand-stone uppercase tracking-wider block">Check-Out Inspection Photos</span>
                      {tenant.checkOutImages && tenant.checkOutImages.length > 0 ? (
                        <div className="grid grid-cols-2 gap-2">
                          {tenant.checkOutImages.map((img, i) => (
                            <div 
                              key={`ch-out-${i}`}
                              onClick={() => setSelectedInspectionImage({
                                url: img,
                                title: `Check-Out Inspection Photo #${i + 1}`,
                                filename: `checkout-photo-${i + 1}.png`
                              })}
                              className="group relative h-24 rounded-xl border border-brand-border overflow-hidden cursor-pointer hover:border-brand-primary transition-all shadow-2xs"
                            >
                              <img 
                                src={img} 
                                alt={`Check-Out ${i + 1}`} 
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                referrerPolicy="no-referrer"
                              />
                              <div className="absolute inset-0 bg-black/15 group-hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                                <span className="text-[10px] text-white font-bold bg-slate-900/80 px-2 py-1 rounded-md">View Photo</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="p-5 text-center text-xs text-brand-stone italic bg-brand-surface border border-dashed border-brand-border rounded-xl flex flex-col items-center justify-center h-24">
                          <span className="font-medium text-[11px]">Awaiting check-out inspection</span>
                          <span className="text-[9px] text-brand-stone mt-0.5">(Conducted on lease completion)</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 2. Suite Inventory Items */}
                  <div className="space-y-3 pt-3 border-t border-brand-surface">
                    <div className="flex justify-between items-center">
                      <span className="text-[11px] font-bold text-brand-stone uppercase tracking-wider">Suite Inventory Registry</span>
                      <span className="text-xs font-bold text-brand-primary bg-brand-surface border border-brand-border px-3 py-1 rounded-full">
                        {tenant.inventoryItems?.reduce((sum, item) => sum + item.quantity, 0) || 0} Inventory Items Available
                      </span>
                    </div>

                    {!tenant.inventoryItems || tenant.inventoryItems.length === 0 ? (
                      <p className="text-xs text-brand-stone italic py-2">No inventory registry associated with this suite.</p>
                    ) : (
                      <div className="overflow-hidden border border-brand-border rounded-xl shadow-2xs bg-[#FAF9F6]">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="bg-brand-surface text-brand-stone font-semibold border-b border-brand-border">
                              <th className="p-3">Item Name</th>
                              <th className="p-3 w-20 text-center">Qty</th>
                              <th className="p-3 w-32 text-right">Condition Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-brand-border font-medium text-brand-dark">
                            {tenant.inventoryItems.map((item, idx) => (
                              <tr key={`inv-${idx}`} className="hover:bg-white transition-colors">
                                <td className="p-3 font-semibold">{item.name}</td>
                                <td className="p-3 text-center font-mono text-brand-secondary">{item.quantity}</td>
                                <td className="p-3 text-right">
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                    item.condition === 'Good' 
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800' 
                                      : item.condition === 'Fair'
                                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                                      : 'bg-rose-50 border-rose-200 text-rose-800'
                                  }`}>
                                    {item.condition}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>

              </div>

              {/* Column 3: Announcements & Notifications */}
              <div className="lg:col-span-1 space-y-6">
                
                {/* Financial Overview outstanding card */}
                <div className="bg-brand-surface border border-brand-border p-6 rounded-2xl space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-brand-stone font-bold uppercase tracking-wider block">Financial Summary</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('invoices')}
                      className="text-[10px] font-bold text-brand-primary hover:underline"
                    >
                      View Invoices →
                    </button>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <h5 className="text-xs text-brand-secondary font-medium">Active Account Balance:</h5>
                    <span className="text-xl font-mono font-extrabold text-brand-dark">
                      €{totalOutstanding.toLocaleString('en-IE', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  {pendingInvoices.length > 0 ? (
                    <div className="p-3 bg-white border border-brand-border rounded-xl text-[10.5px] leading-relaxed flex items-center justify-between">
                      <div className="space-y-0.5">
                        <span className="block text-amber-800 font-bold">Pending Invoices</span>
                        <p className="text-brand-stone">You have {pendingInvoices.length} outstanding invoice(s).</p>
                      </div>
                      <button 
                        onClick={() => setActiveTab('invoices')}
                        className="px-2.5 py-1.5 bg-brand-primary hover:bg-[#4E4E37] text-white font-bold rounded-lg text-[9.5px] cursor-pointer"
                      >
                        Settle Now
                      </button>
                    </div>
                  ) : (
                    <div className="p-3 bg-white border border-brand-border rounded-xl text-[10.5px] text-brand-primary font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Lease fully paid & in compliance.</span>
                    </div>
                  )}
                </div>

                {/* Notifications & Announcements */}
                <div
                  className={
                    matchingNotifications.length > 0
                      ? "bg-white rounded-2xl border-2 border-orange-400/80 p-6 shadow-md space-y-4 animate-announcement-glow relative transition-all duration-300"
                      : "bg-white rounded-2xl border border-brand-border p-6 shadow-xs space-y-4"
                  }
                >
                  <div className="flex items-center justify-between border-b border-brand-border pb-3">
                    <div className="flex items-center gap-2">
                      {matchingNotifications.length > 0 && (
                        <span className="relative flex h-2.5 w-2.5">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-orange-500"></span>
                        </span>
                      )}
                      <h4 className="font-bold text-brand-dark text-sm font-serif flex items-center gap-1.5">
                        <Bell className={`w-4 h-4 ${matchingNotifications.length > 0 ? "text-orange-500 animate-bounce" : "text-brand-stone"}`} />
                        Seven Rocks Announcements
                      </h4>
                    </div>
                    {matchingNotifications.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200 shadow-2xs animate-pulse">
                        {matchingNotifications.length} {matchingNotifications.length === 1 ? 'Notice' : 'Notices'}
                      </span>
                    )}
                  </div>

                  <div className="space-y-3">
                    {matchingNotifications.length === 0 ? (
                      <p className="text-xs text-brand-stone italic">No announcements posted for this complex.</p>
                    ) : (
                      matchingNotifications.map((notif) => (
                        <div key={notif.id} className="p-3 bg-brand-surface border border-brand-border rounded-xl space-y-1.5 text-xs">
                          <div className="flex justify-between items-center">
                            <span className="text-[8px] bg-brand-primary text-white font-bold px-1.5 py-0.2 rounded uppercase">
                              {notif.targetAudience === 'All Tenants' ? 'All Complexes' : 'Priority Alert'}
                            </span>
                            <span className="text-[9px] text-brand-stone font-mono">{notif.sentAt}</span>
                          </div>
                          <h5 className="font-bold text-brand-dark leading-snug">{notif.title}</h5>
                          <p className="text-[11px] text-brand-secondary leading-relaxed">{notif.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </div>

            </div>

          </div>
        )}

        {/* --- TABS 2: ADD-ON SERVICES --- */}
        {activeTab === 'addons' && (
          <div className="space-y-6 animate-fade-in">
            
            <div className="bg-white rounded-2xl border border-brand-border p-6 shadow-xs flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
              <div>
                <h3 className="text-lg font-serif italic text-brand-dark font-bold">Elevate Your Living Experience</h3>
                <p className="text-xs text-brand-secondary leading-relaxed max-w-xl">
                  Order complete kitchenware packs, fitness passes, or co-working allowances. 
                  Request an invoice for any service add-on and pay directly at the front desk.
                </p>
              </div>
              <div className="flex items-center space-x-2 bg-brand-surface px-3 py-1.5 rounded-xl border border-brand-border text-[11px] font-semibold text-brand-secondary shrink-0">
                <Sparkles className="h-4 w-4 text-brand-primary" />
                <span>{CATALOG_ITEMS.length} Add-on Services Available</span>
              </div>
            </div>

            {/* 24h-48h Activation Notice Banner */}
            <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-4 flex items-center justify-between text-amber-900 gap-3 shadow-2xs">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-100 rounded-xl text-amber-800 shrink-0">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold font-serif text-amber-950">Subscription Activation Window</h4>
                  <p className="text-[11px] text-amber-850 font-medium leading-relaxed">
                    Please note: Whenever you request an add-on service or package, it will take <strong>24 hours to 48 hours</strong> to activate the subscription.
                  </p>
                </div>
              </div>
            </div>

            {/* Catalog Directory Section (Pricing Tiers Display - Cards List just like in admin dashboard) */}
            <div className="bg-white rounded-2xl border border-brand-border p-6 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-brand-border pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-brand-dark text-sm font-serif">Seven Rocks Add-on Services Directory</h4>
                    <HelpTooltip
                      title="Ordering Add-On Services"
                      description="Filter living extras, wellness passes, and equipment kits by category. New subscriptions take 24 to 48 hours for operations approval and activation."
                      docId="resident-addons"
                      context="resident"
                    />
                  </div>
                  <p className="text-[10px] text-brand-stone font-medium">Select any package to request an upgrade or add-on invoice</p>
                </div>

                <div className="flex items-center space-x-3 shrink-0">
                  <div className="flex flex-wrap gap-1">
                    {[
                      { id: 'all', label: 'All Services' },
                      { id: 'fitness', label: 'Fitness & Wellness' },
                      { id: 'kits', label: 'Equipment Kits' },
                      { id: 'mobility', label: 'Bike & Mobility' },
                      { id: 'utilities', label: 'Utilities & Laundry' },
                      { id: 'other', label: 'Specialty / Others' }
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveCatalogTab(tab.id as any)}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                          activeCatalogTab === tab.id
                            ? 'bg-brand-primary text-white border border-brand-primary'
                            : 'bg-brand-surface text-brand-secondary border border-brand-border hover:bg-[#E5E0D8]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Grid cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {filteredCatalog.map((item) => {
                  let IconComponent = Compass;
                  if (item.iconName && ICON_MAP[item.iconName as keyof typeof ICON_MAP]) {
                    IconComponent = ICON_MAP[item.iconName as keyof typeof ICON_MAP];
                  } else {
                    const nameL = item.name.toLowerCase();
                    if (nameL.includes('fit') || nameL.includes('gym')) IconComponent = Dumbbell;
                    else if (nameL.includes('kit') || nameL.includes('cook')) IconComponent = CookingPot;
                    else if (nameL.includes('laund') || nameL.includes('wash')) IconComponent = WashingMachine;
                    else if (nameL.includes('well') || nameL.includes('spa')) IconComponent = Sparkles;
                  }

                  const isSubscribed = tenant.activeAddOns?.some(addonStr => {
                    const nameOnly = addonStr.split(' (')[0].trim().toLowerCase();
                    return nameOnly === item.name.toLowerCase() || addonStr.toLowerCase().includes(item.name.toLowerCase());
                  });
                  const isApproved = isSubscribed || addOnRequests?.some(r =>
                    (r.tenantId === tenant.id || r.tenantName === tenant.name) &&
                    r.serviceName?.toLowerCase() === item.name.toLowerCase() &&
                    r.status === 'Approved'
                  );
                  const isPending = !isApproved && addOnRequests?.some(r =>
                    (r.tenantId === tenant.id || r.tenantName === tenant.name) &&
                    r.serviceName?.toLowerCase() === item.name.toLowerCase() &&
                    r.status === 'Pending'
                  );

                  return (
                    <div 
                      key={item.id} 
                      className="p-4 border border-brand-border rounded-2xl bg-brand-surface/40 hover:bg-brand-surface hover:border-brand-stone transition-all duration-200 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between">
                          <div className="p-2 bg-brand-surface text-brand-primary rounded-lg border border-brand-border">
                            <IconComponent className="h-4 w-4" />
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap justify-end">
                            {item.recurring && item.recurring !== 'none' && (
                              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 capitalize flex items-center gap-1">
                                <span>🔄</span> {item.recurring}
                              </span>
                            )}
                            {item.badge && (
                              <span className="text-[9px] font-extrabold bg-brand-primary text-white px-2 py-0.5 rounded-full uppercase tracking-wider">
                                {item.badge}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="space-y-0.5">
                          <h5 className="text-xs font-bold text-brand-dark font-serif">{item.name}</h5>
                          <span className="text-brand-stone text-[10px] uppercase font-bold tracking-wider font-mono">
                            {item.category}
                          </span>
                        </div>

                        {item.desc && (
                          <p className="text-[11px] text-brand-secondary line-clamp-2 mt-1 leading-relaxed">
                            {item.desc}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 pt-3 border-t border-brand-border space-y-3">
                        <div className="flex items-baseline justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] text-brand-stone font-medium">Standard rate:</span>
                            {item.recurring && item.recurring !== 'none' && (
                              <span className="text-[9px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100 capitalize">
                                {item.recurring}
                              </span>
                            )}
                          </div>
                          <strong className="text-sm font-extrabold text-brand-dark font-mono">{item.price}</strong>
                        </div>
                        
                        {item.options && item.options.length > 0 && (
                          <div className="space-y-1 text-[10px] text-brand-secondary leading-normal font-medium bg-white p-2 rounded-lg border border-brand-border">
                            <span className="font-bold text-brand-dark block font-serif">Pricing Options / Tiers:</span>
                            {item.options.map((opt: string, i: number) => (
                              <div key={i} className="flex items-center space-x-1">
                                <ChevronRight className="h-2.5 w-2.5 text-brand-primary shrink-0" />
                                <span className="truncate">{opt}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="pt-1">
                          {isApproved ? (
                            <div className="w-full py-2 px-3 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              <span>Active Subscription</span>
                            </div>
                          ) : isPending ? (
                            <div className="w-full py-2 px-3 bg-amber-50 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5">
                              <Clock className="h-3.5 w-3.5 text-amber-600" />
                              <span>Request Pending Approval</span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenConfirmModal(item)}
                              className="w-full py-2 px-3 bg-brand-primary hover:bg-[#4E4E37] text-white rounded-xl text-xs font-bold transition-all shadow-brand flex items-center justify-center space-x-1.5 cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Request Upgrade</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Empty state when filtered category has no items */}
              {filteredCatalog.length === 0 && CATALOG_ITEMS.length > 0 && (
                <div className="flex flex-col items-center justify-center py-12 text-center space-y-2 bg-brand-surface border-2 border-dashed border-brand-border rounded-xl">
                  <Compass className="h-6 w-6 text-brand-stone" />
                  <span className="text-xs text-brand-stone font-medium">No services found in this category.</span>
                </div>
              )}

              {/* Empty state when no services have been created yet */}
              {CATALOG_ITEMS.length === 0 && (
                <div className="flex flex-col items-center justify-center py-16 text-center space-y-3 bg-brand-surface border-2 border-dashed border-brand-border rounded-xl">
                  <Sparkles className="h-8 w-8 text-brand-stone" />
                  <p className="text-sm font-bold text-brand-dark font-serif">No services in the catalog yet</p>
                  <p className="text-[11px] text-brand-stone">Add-on services will appear here once listed by management.</p>
                </div>
              )}
            </div>

            {/* Request History log table */}
            <div className="bg-white rounded-2xl border border-brand-border p-6 shadow-xs">
              <h4 className="font-bold text-brand-dark text-sm font-serif italic mb-4 border-b border-brand-border pb-3">
                Your Service Requests Queue
              </h4>

              {tenantAddOnRequests.length === 0 ? (
                <p className="text-xs text-brand-stone italic py-4">No historical service requests raised yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="text-brand-stone font-serif italic border-b border-brand-border pb-2">
                        <th className="pb-2">Request ID</th>
                        <th className="pb-2">Add-on Service</th>
                        <th className="pb-2">Request Date</th>
                        <th className="pb-2">Price Rate</th>
                        <th className="pb-2">Payment Method</th>
                        <th className="pb-2 text-right">Approval Status</th>
                        <th className="pb-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-surface font-medium text-brand-secondary">
                      {tenantAddOnRequests.map((req) => (
                        <tr key={req.id} className="hover:bg-brand-surface/40">
                          <td className="py-3 font-mono font-bold text-brand-stone">{formatId(req.id)}</td>
                          <td className="py-3 font-bold text-brand-dark">{req.serviceName}</td>
                          <td className="py-3 font-mono">{req.requestDate?.split('T')[0] || req.requestDate}</td>
                          <td className="py-3 font-mono text-brand-primary font-bold">€{req.priceValue}</td>
                          <td className="py-3">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold border ${
                              req.paymentOption === 'Pay at Desk' || req.paymentOption?.includes('Desk')
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}>
                              {req.paymentOption || 'Request Invoice (Pay at Desk)'}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              req.status === 'Approved' 
                                ? 'bg-brand-surface text-brand-primary border-brand-border'
                                : req.status === 'Pending'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-rose-50 text-rose-800 border-rose-200'
                            }`}>
                              {req.status === 'Pending' ? 'Pending (Activates in 24-48h)' : req.status}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            {onDeleteAddOnRequest && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const confirmStr = req.status === 'Approved' 
                                    ? `cancel your active subscription for "${req.serviceName}"` 
                                    : `cancel this pending request for "${req.serviceName}"`;
                                  const isConfirmed = await confirmDialog("Cancel Add-On", `Are you sure you want to ${confirmStr}?`);
                                  if (isConfirmed) {
                                    onDeleteAddOnRequest(req.id);
                                  }
                                }}
                                className="px-2.5 py-1 text-[10px] font-bold text-rose-600 hover:text-white hover:bg-rose-600 border border-rose-200 hover:border-rose-600 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1"
                              >
                                {req.status === 'Approved' ? 'Cancel Service' : 'Cancel Request'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

          </div>
        )}

        {/* --- TABS 3: HOUSEKEEPING & SANITATION --- */}
        {activeTab === 'housekeeping' && (
          <div className="space-y-6 animate-fade-in">
            
            {/* 24h-48h Activation Notice Banner */}
            <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-4 flex items-center justify-between text-amber-900 gap-3 shadow-2xs">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-100 rounded-xl text-amber-800 shrink-0">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold font-serif text-amber-950">Housekeeping &amp; Cleaning Activation Window</h4>
                  <p className="text-[11px] text-amber-850 font-medium leading-relaxed">
                    Please note: Whenever you request housekeeping or sanitation services, it will take <strong>24 hours to 48 hours</strong> to activate the subscription.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              
              {/* Form to Book clean */}
              <div className="lg:col-span-1 bg-white rounded-2xl border border-brand-border p-6 shadow-xs flex flex-col justify-between">
                <form onSubmit={handleHousekeepingSubmit} className="space-y-4 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-brand-dark text-sm font-serif italic">Book Professional Clean</h4>
                      <HelpTooltip
                        title="Scheduling Suite Cleaning"
                        description="Pick Single Use, Bi-Monthly, or Monthly frequency. Requests require 24-48h advance notice to avoid short-notice flagging."
                        docId="resident-housekeeping"
                        context="resident"
                      />
                    </div>
                    <p className="text-[10px] text-brand-stone font-medium">Schedule room maintenance or laundry service</p>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label className="block font-bold text-brand-stone">Frequency</label>
                      <select
                        value={hkFrequency}
                        onChange={(e) => setHkFrequency(e.target.value as any)}
                        className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-semibold text-brand-dark focus:outline-none"
                      >
                        <option value="Single Use">Single Use (€{settings?.pricingTiers?.housekeepingSingle ?? 40}.00)</option>
                        <option value="Bi-Monthly">Bi-Monthly (€{settings?.pricingTiers?.housekeepingBiWeekly ?? 120}.00 / Mo)</option>
                        <option value="Monthly">Monthly (€{settings?.pricingTiers?.housekeepingMonthly ?? 140}.00 / Mo)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="block font-bold text-brand-stone">Cleaning Type</label>
                        <select
                          value={hkCleaningType}
                          onChange={(e) => setHkCleaningType(e.target.value)}
                          className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-semibold text-brand-dark focus:outline-none"
                        >
                          <option value="Standard Clean">Standard Clean</option>
                          <option value="Deep Clean">Deep Clean</option>
                          <option value="Linen & Towel Change">Linen & Towel Change</option>
                          <option value="Turnover / Move-out Prep">Turnover / Move-out Prep</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="block font-bold text-brand-stone">Time Slot</label>
                        <select
                          value={hkTimeSlot}
                          onChange={(e) => setHkTimeSlot(e.target.value as any)}
                          className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-semibold text-brand-dark focus:outline-none"
                        >
                          <option value="Morning">Morning (09:00-12:00)</option>
                          <option value="Midday">Midday (12:00-15:00)</option>
                          <option value="Afternoon">Afternoon (15:00-18:00)</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block font-bold text-brand-stone">Preferred Date</label>
                      <input
                        type="date"
                        required
                        min={getTodayIsoDate()}
                        value={hkDate}
                        onChange={(e) => handleHkDateChange(e.target.value)}
                        className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-bold font-mono text-brand-dark focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block font-bold text-brand-stone">Cleaning Instructions / Notes</label>
                      <p className="text-[10px] text-amber-800 bg-amber-50/90 border border-amber-200/80 rounded-lg px-2.5 py-1.5 leading-snug">
                        <strong>Privacy Reminder (Art. 9 GDPR):</strong> Please do not enter health, medical, allergy, or other special-category personal data in free-text fields.
                      </p>
                      <textarea
                        rows={3}
                        placeholder="e.g. Please vacuum carpet thoroughly, wash bath linens..."
                        value={hkNotes}
                        onChange={(e) => setHkNotes(e.target.value)}
                        className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-medium text-brand-dark focus:outline-none placeholder-brand-stone/40"
                      />
                    </div>
                  </div>

                  {hkNoticeWarning && (
                    <div className="p-3 bg-amber-50 text-amber-800 border border-amber-200 rounded-xl leading-normal font-semibold text-[10px]">
                      {hkNoticeWarning}
                    </div>
                  )}

                  <div className="p-3 bg-amber-50/80 border border-amber-200/80 rounded-xl flex items-start gap-2 text-amber-900 text-xs">
                    <Clock className="h-3.5 w-3.5 text-amber-700 shrink-0 mt-0.5" />
                    <p className="text-[10.5px] leading-relaxed">
                      <span className="font-bold text-amber-950">Activation Notice:</span> It will take <strong>24 hours to 48 hours</strong> to activate the subscription once booked.
                    </p>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 bg-brand-primary hover:bg-[#4E4E37] text-white font-bold rounded-xl transition-colors flex items-center justify-center space-x-1.5 cursor-pointer shadow-brand"
                  >
                    <Brush className="h-3.5 w-3.5" />
                    <span>Sanitary Booking</span>
                  </button>
                </form>
              </div>

              {/* Booking logs */}
              <div className="lg:col-span-2 bg-white rounded-2xl border border-brand-border p-6 shadow-xs flex flex-col justify-between">
                <div className="space-y-4">
                  <div>
                    <h4 className="font-bold text-brand-dark text-sm font-serif italic border-b border-brand-border pb-3">
                      Scheduled Cleaning Logs
                    </h4>
                  </div>

                  {tenantHousekeepings.length === 0 ? (
                    <div className="text-center py-20 bg-[#FAF9F6] border-2 border-dashed border-brand-border rounded-xl text-brand-stone text-xs flex flex-col items-center justify-center space-y-2">
                      <Brush className="h-6 w-6 text-brand-stone animate-bounce" />
                      <span>No cleaning visits scheduled yet. Use the booking form to reserve.</span>
                    </div>
                  ) : (
                    <div className="space-y-3 overflow-y-auto max-h-[350px] pr-1">
                      {tenantHousekeepings.map((hk) => (
                        <div 
                          key={hk.id} 
                          className="p-4 bg-brand-surface/40 hover:bg-brand-surface border border-brand-border rounded-xl flex items-center justify-between text-xs transition-colors"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center flex-wrap gap-2">
                              <span className="font-mono text-[9px] text-brand-stone font-bold">{formatId(hk.id)}</span>
                              <strong className="text-brand-dark">{hk.frequency === 'Bi-Weekly' ? 'Bi-Monthly' : hk.frequency} Cleaning</strong>
                              {hk.cleaningType && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-white border border-brand-border text-brand-secondary font-semibold">{hk.cleaningType}</span>
                              )}
                              {hk.timeSlot && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-white border border-brand-border text-brand-stone font-semibold">{hk.timeSlot}</span>
                              )}
                              <span className="text-[10px] text-brand-primary font-bold font-mono">€{hk.priceValue.toFixed(2)}</span>
                            </div>
                            <p className="text-brand-secondary flex items-center gap-1 font-medium">
                              <Calendar className="h-3.5 w-3.5 text-brand-primary shrink-0" />
                              Booked for <strong className="text-brand-dark font-semibold font-mono">{formatDisplayDate(hk.scheduleDate)}</strong>
                            </p>
                            {hk.notes && (
                              <p className="text-[10px] text-brand-stone italic pl-4 border-l-2 border-brand-border">
                                Notes: "{hk.notes}"
                              </p>
                            )}
                          </div>

                          <div>
                            <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                              hk.status === 'Completed' 
                                ? 'bg-brand-surface text-brand-primary border-brand-border'
                                : (hk.status === 'Scheduled' || hk.status === 'Approved')
                                ? 'bg-blue-50 text-blue-800 border-blue-200'
                                : hk.status === 'In Progress'
                                ? 'bg-purple-50 text-purple-800 border-purple-200'
                                : hk.status === 'Pending'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-rose-50 text-rose-800 border-rose-200'
                            }`}>
                              {hk.status === 'Pending' ? 'Pending (Activates in 24-48h)' : hk.status}
                            </span>
                            
                            {(hk.status === 'Scheduled' || hk.status === 'Pending' || hk.status === 'Approved') && (
                              <button
                                onClick={() => handleCancelHousekeeping(hk.id, hk.frequency || 'Single Use')}
                                className="ml-3 px-2 py-1 bg-transparent hover:bg-rose-50 text-rose-600 border border-rose-200 rounded text-[9px] font-bold transition-colors cursor-pointer"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

            </div>

          </div>
        )}

        {/* --- TABS 4: INVOICES & BILLING --- */}
        {(activeTab === 'invoices' || activeTab === 'billing') && (
          <div className="space-y-6 animate-fade-in">
            
            <div className="relative">
              {/* Solid shadow layer as a background */}
              <div className="absolute inset-0 bg-brand-primary/10 rounded-2xl translate-x-2 translate-y-2"></div>
              
              <div className="relative bg-brand-surface text-brand-dark p-6 rounded-2xl border border-brand-stone/60 flex flex-col sm:flex-row justify-between items-center gap-4 overflow-hidden">
                <div className="space-y-1.5 text-center sm:text-left z-10">
                  <span className="text-[9px] text-brand-secondary font-bold uppercase tracking-wider block">Total Surcharges Outstanding</span>
                  <h4 className="text-2xl font-serif font-bold text-natural-dark-olive">
                    €{totalOutstanding.toLocaleString('en-IE', { minimumFractionDigits: 2 })}
                  </h4>
                  <p className="text-[10px] text-brand-secondary">Itemized under reduced 10% residential rental VAT compliance tier.</p>
                </div>

                <div className="text-xs text-brand-secondary font-semibold flex items-center gap-2 z-10">
                  <ShieldCheck className="h-5 w-5 text-natural-dark-olive" />
                  <span>Encrypted Bank Escrow Protection</span>
                </div>
              </div>
            </div>

            {/* Table of invoices */}
            <div className="bg-white rounded-2xl border border-brand-border p-6 shadow-xs">
              <h4 className="font-bold text-brand-dark text-sm font-serif italic mb-4 border-b border-brand-border pb-3 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Receipt className="h-4.5 w-4.5 text-brand-primary" />
                  <span>Rent Invoices Ledger</span>
                  <HelpTooltip
                    title="Invoices & Front Desk Settlement"
                    description="Review itemized statements with 10% residential VAT, preview/print PDF invoices, or request reception settlement by Cash, Card, or Bank."
                    docId="resident-invoices"
                    context="resident"
                  />
                </div>
                <span className="text-[10px] font-mono text-brand-stone font-normal">
                  {tenantInvoices.length} statement(s) on file
                </span>
              </h4>

              {tenantInvoices.length === 0 ? (
                <p className="text-xs text-brand-stone italic py-4">No billing ledgers parsed yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="text-brand-stone font-serif italic border-b border-brand-border pb-2">
                        <th className="pb-2">Invoice ID</th>
                        <th className="pb-2">Issue Date</th>
                        <th className="pb-2">Due Date</th>
                        <th className="pb-2">Rent / Deposit Summary</th>
                        <th className="pb-2 font-mono">Tax VAT (10%)</th>
                        <th className="pb-2 font-mono">Total (Incl. VAT)</th>
                        <th className="pb-2">Payment Info</th>
                        <th className="pb-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-surface font-medium text-brand-secondary">
                      {tenantInvoices.map((inv) => {
                        const description = [];
                        if (inv.rentAmount > 0) description.push(`Rent: €${inv.rentAmount}`);
                        if (inv.depositAmount > 0) description.push(`Deposit: €${inv.depositAmount}`);
                        if (inv.adminFee > 0) description.push(`Admin: €${inv.adminFee}`);
                        if (inv.addOnTotal > 0) description.push(`Services: €${inv.addOnTotal}`);
                        if (description.length === 0 && inv.description) description.push(inv.description);

                        return (
                          <tr key={inv.id} className="hover:bg-brand-surface/40">
                            <td className="py-4 font-mono text-xs">
                              {(() => {
                                const invNumber = resolveInvoiceDisplayNumber(inv);
                                return (
                                  <div>
                                    <span className="font-mono font-bold text-brand-dark block text-xs">{invNumber}</span>
                                    {(inv.invoiceFileUrl || inv.downloadUrl || inv.invoiceFileName) && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (inv.invoiceFileUrl || inv.downloadUrl) {
                                            setActivePreviewDoc({
                                              fileName: inv.invoiceFileName || `Invoice_${invNumber}.pdf`,
                                              fileUrl: inv.invoiceFileUrl || inv.downloadUrl!,
                                              downloadUrl: inv.downloadUrl || inv.invoiceFileUrl,
                                              uploadedAt: inv.date,
                                            });
                                          } else {
                                            setViewingInvoice(inv);
                                          }
                                        }}
                                        className="text-[9.5px] text-emerald-700 hover:text-emerald-800 underline flex items-center gap-1 mt-0.5 font-sans font-semibold cursor-pointer"
                                        title="Inspect attached invoice PDF"
                                      >
                                        <Receipt className="h-3 w-3 shrink-0" />
                                        <span className="truncate max-w-[140px]">{inv.invoiceFileName || 'View PDF Invoice'}</span>
                                      </button>
                                    )}
                                  </div>
                                );
                              })()}
                            </td>
                            <td className="py-4 font-mono">{formatDisplayDate(inv.date)}</td>
                            <td className="py-4 font-mono">{formatDisplayDate(inv.dueDate)}</td>
                            <td className="py-4 text-[11px] truncate max-w-[200px]" title={description.join(', ')}>
                              {description.join(', ')}
                            </td>
                            <td className="py-4 font-mono text-brand-stone">€{inv.vatAmount.toFixed(2)}</td>
                            <td className="py-4 font-mono font-bold text-brand-dark">€{inv.totalAmount.toFixed(2)}</td>
                            <td className="py-4 text-[10.5px]">
                              {inv.status === 'Paid' ? (
                                <span className="text-brand-primary block font-serif italic">
                                  Settled via {inv.paymentMethod || 'Desk Terminal'}
                                </span>
                              ) : inv.status === 'Desk Payment Requested' ? (
                                <div className="space-y-0.5">
                                  <span className="inline-flex items-center gap-1 text-amber-900 font-bold">
                                    <Clock className="h-3 w-3 text-amber-700 shrink-0" />
                                    Awaiting Desk Review
                                  </span>
                                  <span className="text-[9.5px] text-brand-stone block">Pay at reception</span>
                                </div>
                              ) : (
                                <span className="text-amber-800 font-semibold block">Unpaid</span>
                              )}
                            </td>
                            <td className="py-4 text-right">
                              <div className="flex items-center justify-end space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (inv.invoiceFileUrl || inv.downloadUrl) {
                                      setActivePreviewDoc({
                                        fileName: inv.invoiceFileName || `Invoice_${resolveInvoiceDisplayNumber(inv)}.pdf`,
                                        fileUrl: inv.invoiceFileUrl || inv.downloadUrl!,
                                        downloadUrl: inv.downloadUrl || inv.invoiceFileUrl,
                                        uploadedAt: inv.date,
                                      });
                                    } else {
                                      setViewingInvoice(inv);
                                    }
                                  }}
                                  className="px-2.5 py-1.5 bg-brand-surface hover:bg-[#E5E0D8] text-brand-dark border border-brand-border rounded-lg text-[10px] font-bold flex items-center space-x-1 transition-colors cursor-pointer"
                                  title="View and inspect official invoice"
                                >
                                  <Eye className="h-3 w-3 text-brand-primary" />
                                  <span>View Invoice</span>
                                </button>
                                {(inv.downloadUrl || inv.invoiceFileUrl) && (
                                  <a
                                    href={inv.downloadUrl || inv.invoiceFileUrl}
                                    download={inv.invoiceFileName || `Invoice_${resolveInvoiceDisplayNumber(inv)}.pdf`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1.5 bg-brand-surface hover:bg-[#E5E0D8] text-brand-dark border border-brand-border rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
                                    title="Download PDF Invoice"
                                  >
                                    <Download className="h-3 w-3 text-brand-primary" />
                                  </a>
                                )}
                                {inv.status === 'Paid' ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-surface text-brand-primary border border-brand-border">
                                    Paid &amp; Settled
                                  </span>
                                ) : inv.status === 'Desk Payment Requested' ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-300">
                                    <Clock className="h-3 w-3 text-amber-700 shrink-0" />
                                    Desk Request Pending
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setCheckoutInvoice(inv)}
                                    className="px-3 py-1.5 bg-brand-primary hover:bg-[#4E4E37] text-white text-[10px] font-bold rounded-lg cursor-pointer shrink-0 transition-colors shadow-xs"
                                  >
                                    Request Desk Invoice
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

          </div>
        )}

        {/* --- TABS 5: SUPPORT TICKETS --- */}
        {activeTab === 'support' && (
          <div className="space-y-6 animate-fade-in">
            
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              
              {/* Form to raise ticket */}
              <div className="lg:col-span-1 bg-white rounded-2xl border border-brand-border p-6 shadow-xs flex flex-col justify-between">
                <form onSubmit={handleTicketSubmit} className="space-y-4 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-brand-dark text-sm font-serif italic">Open Support Ticket</h4>
                      <HelpTooltip
                        title="Submitting a Support Ticket"
                        description="Choose a category (e.g., Plumbing, Wi-Fi, Billing, Lease/Extension), set priority, and track progress until resolved by operations."
                        docId="resident-support-gdpr"
                        context="resident"
                      />
                    </div>
                    <p className="text-[10px] text-brand-stone font-medium">Alert facility management about room maintenance</p>
                  </div>

                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="block font-bold text-brand-stone">Category</label>
                        <select
                          value={tckCategory}
                          onChange={(e) => setTckCategory(e.target.value as any)}
                          className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-semibold text-brand-dark focus:outline-none"
                        >
                          <option value="Plumbing">Plumbing</option>
                          <option value="Electrical">Electrical</option>
                          <option value="Heating">Heating</option>
                          <option value="Internet/Wi-Fi">Internet/Wi-Fi</option>
                          <option value="Appliance">Appliance</option>
                          <option value="Key/Access">Key/Access</option>
                          <option value="Payment/Billing">Payment/Billing</option>
                          <option value="Cleaning">Cleaning</option>
                          <option value="Pests">Pests</option>
                          <option value="Noise">Noise</option>
                          <option value="Lease/Extension">Lease/Extension</option>
                          <option value="Check-out">Check-out</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="block font-bold text-brand-stone">Priority</label>
                        <select
                          value={tckPriority}
                          onChange={(e) => setTckPriority(e.target.value as any)}
                          className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-semibold text-brand-dark focus:outline-none"
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block font-bold text-brand-stone">Subject / Title</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Shower drain draining slowly"
                        value={tckSubject}
                        onChange={(e) => setTckSubject(e.target.value)}
                        className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-medium text-brand-dark focus:outline-none placeholder-brand-stone/40"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block font-bold text-brand-stone">Issue Description</label>
                      <p className="text-[10px] text-amber-800 bg-amber-50/90 border border-amber-200/80 rounded-lg px-2.5 py-1.5 leading-snug">
                        <strong>Privacy Reminder (Art. 9 GDPR):</strong> Please do not enter health, medical, allergy, or other special-category personal data in ticket descriptions.
                      </p>
                      <textarea
                        rows={4}
                        required
                        placeholder="Please supply specific details, location inside suite, or troubleshooting steps completed..."
                        value={tckDesc}
                        onChange={(e) => setTckDesc(e.target.value)}
                        className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-medium text-brand-dark focus:outline-none placeholder-brand-stone/40 leading-relaxed"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 bg-brand-primary hover:bg-[#4E4E37] text-white font-bold rounded-xl transition-colors flex items-center justify-center space-x-1.5 cursor-pointer shadow-brand"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    <span>Raise Support Ticket</span>
                  </button>
                </form>
              </div>

              {/* Tickets list */}
              <div className="lg:col-span-2 bg-white rounded-2xl border border-brand-border p-6 shadow-xs flex flex-col justify-between">
                <div className="space-y-4">
                  <div>
                    <h4 className="font-bold text-brand-dark text-sm font-serif italic border-b border-brand-border pb-3">
                      Your Registered Support Tickets
                    </h4>
                  </div>

                  {tenantTickets.length === 0 ? (
                    <div className="text-center py-20 bg-[#FAF9F6] border-2 border-dashed border-brand-border rounded-xl text-brand-stone text-xs flex flex-col items-center justify-center space-y-2">
                      <MessageSquare className="h-6 w-6 text-brand-stone" />
                      <span>No maintenance requests raised yet.</span>
                    </div>
                  ) : (
                    <div className="space-y-3.5 overflow-y-auto max-h-[350px] pr-1">
                      {tenantTickets.map((tck) => (
                        <div 
                          key={tck.id} 
                          className="p-4 bg-brand-surface/40 hover:bg-brand-surface border border-brand-border rounded-xl space-y-2 text-xs transition-colors"
                        >
                          <div className="flex justify-between items-start">
                            <div className="space-y-1">
                              <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                                <span className="font-mono text-[9px] text-brand-stone font-bold">{formatId(tck.id)}</span>
                                <strong className="text-brand-dark text-xs">{tck.subject}</strong>
                                <span className="inline-block px-1.5 py-0.2 bg-brand-bg text-brand-stone text-[9px] border border-brand-border rounded uppercase font-bold">
                                  {tck.category}
                                </span>
                              </div>
                            </div>
                            
                            <div className="flex items-center space-x-2">
                              <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                                tck.priority === 'High' ? 'bg-rose-50 text-rose-800 border border-rose-200' : 'bg-brand-bg text-brand-secondary border border-brand-border'
                              }`}>
                                {tck.priority} Priority
                              </span>
                              <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${
                                tck.status === 'Resolved' 
                                  ? 'bg-brand-surface text-brand-primary border-brand-border'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}>
                                {tck.status}
                              </span>
                            </div>
                          </div>

                          <p className="text-brand-secondary leading-relaxed font-medium pl-2 border-l border-brand-border">
                            {tck.description}
                          </p>

                          <div className="text-[10px] text-brand-stone font-medium font-mono pt-1">
                            Opened: {tck.createdAt}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

            </div>

          </div>
        )}

        {/* --- TABS 6: TERMS & POLICIES --- */}
        {activeTab === 'policies' && (
          <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
            
            {/* Header section with styling */}
            <div className="relative">
              {/* Solid shadow layer as a background */}
              <div className="absolute inset-0 bg-brand-primary/10 rounded-3xl translate-x-2 translate-y-2"></div>
              
              <div className="relative bg-brand-surface text-brand-dark p-6 rounded-3xl border border-brand-stone/60 space-y-2 overflow-hidden">
                <div className="absolute top-[-50%] right-[-10%] w-[300px] h-[300px] rounded-full bg-brand-primary/5 blur-3xl pointer-events-none" />
                <div className="z-10 relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="space-y-1.5">
                    <span className="text-[10px] bg-brand-bg text-natural-dark-olive border border-brand-stone/30 font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider inline-block">
                      Official Guidelines & Contracts
                    </span>
                    <div className="flex items-center gap-2">
                      <h3 className="text-xl font-serif font-bold text-natural-dark-olive">Seven Rocks GmbH Terms & Policies</h3>
                      <HelpTooltip
                        title="Community Guidelines & GDPR Rights"
                        description="Search resident FAQs, review deposit & house policies, or export your full JSON data record under GDPR Art. 15/20."
                        docId="resident-support-gdpr"
                        context="resident"
                      />
                    </div>
                    <p className="text-xs text-brand-secondary font-medium max-w-2xl leading-relaxed">
                      Review the community code of conduct, security deposit rules, and operational procedures that ensure a safe, clean, and collaborative premium environment.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadPersonalData}
                    disabled={isExportingData}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-brand-border bg-white hover:bg-brand-bg text-xs font-bold text-brand-dark transition-colors cursor-pointer shrink-0 self-start sm:self-center disabled:opacity-50 shadow-xs"
                  >
                    <Download className="h-4 w-4 text-brand-primary" />
                    <span>{isExportingData ? 'Exporting JSON...' : 'Download My Data (GDPR Art. 15/20)'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
              
              {/* Left sidebar: category selection & search */}
              <div className="lg:col-span-1 space-y-4">
                
                {/* Search bar */}
                <div className="bg-white rounded-2xl border border-brand-border p-4 shadow-xs space-y-2">
                  <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">Search Guidelines</label>
                  <input
                    type="text"
                    placeholder="e.g. noise, deposit..."
                    value={policySearch}
                    onChange={(e) => setPolicySearch(e.target.value)}
                    className="w-full bg-brand-surface border border-brand-border rounded-xl p-2.5 text-xs font-medium text-brand-dark focus:outline-none placeholder-brand-stone/40 leading-normal"
                  />
                  {policySearch && (
                    <button
                      type="button"
                      onClick={() => setPolicySearch('')}
                      className="text-[10px] text-brand-stone hover:text-brand-dark underline font-bold"
                    >
                      Clear Search
                    </button>
                  )}
                </div>

                {/* Category buttons */}
                <div className="bg-white rounded-2xl border border-brand-border p-3 shadow-xs space-y-1">
                  <span className="block text-[10px] font-bold text-brand-stone uppercase tracking-widest px-3 py-1.5 border-b border-brand-border mb-2 font-serif italic">Categories</span>
                  {[
                    { key: 'all', label: 'All Guidelines' },
                    { key: 'house_rules', label: 'House Rules' },
                    { key: 'billing', label: 'Billing & Escrow' },
                    { key: 'checkin_checkout', label: 'Check-In/Out' },
                    { key: 'legal', label: 'Legal & Insurance' }
                  ].map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => {
                        setActivePolicyCategory(cat.key as any);
                        setExpandedPolicyId(null);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        activePolicyCategory === cat.key
                          ? 'bg-brand-primary text-white'
                          : 'text-brand-secondary hover:bg-brand-surface hover:text-brand-dark'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="p-4 bg-amber-50/50 border border-amber-100 rounded-2xl text-[10px] text-brand-stone font-medium leading-relaxed">
                  Need an official signed copy of your registration agreement or lease certificate? Please open a <strong>Support Ticket</strong> and our Seven Rocks team will email it to you.
                </div>
              </div>

              {/* Right panel: dynamic list of policy cards */}
              <div className="lg:col-span-3 space-y-4">
                {policies.filter(item => {
                  const matchesCategory = activePolicyCategory === 'all' || item.category === activePolicyCategory;
                  const matchesSearch = item.question.toLowerCase().includes(policySearch.toLowerCase()) || 
                    item.answer.toLowerCase().includes(policySearch.toLowerCase());
                  return matchesCategory && matchesSearch;
                }).length === 0 ? (
                  <div className="bg-white rounded-2xl border border-brand-border p-12 text-center text-xs text-brand-stone space-y-2">
                    <FileText className="h-8 w-8 mx-auto text-brand-stone/60" />
                    <p className="font-bold">No results found matching your search.</p>
                    <p className="text-[10px]">Try searching for keywords like "quiet", "deposit", "key" or select another category.</p>
                  </div>
                ) : (
                  policies.filter(item => {
                    const matchesCategory = activePolicyCategory === 'all' || item.category === activePolicyCategory;
                    const matchesSearch = item.question.toLowerCase().includes(policySearch.toLowerCase()) || 
                      item.answer.toLowerCase().includes(policySearch.toLowerCase());
                    return matchesCategory && matchesSearch;
                  }).map((item) => {
                    const isExpanded = expandedPolicyId === item.id;
                    return (
                      <div 
                        key={item.id} 
                        className="bg-white rounded-2xl border border-brand-border overflow-hidden shadow-xs transition-all"
                      >
                        {/* Header banner trigger */}
                        <button
                          type="button"
                          onClick={() => setExpandedPolicyId(isExpanded ? null : item.id)}
                          className="w-full flex items-start justify-between p-5 text-left hover:bg-brand-surface/20 transition-colors focus:outline-none cursor-pointer"
                        >
                          <div className="space-y-1.5 pr-4">
                            <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                              <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-[#DED9CF] text-brand-primary uppercase tracking-wider">
                                {item.category.replace('_', ' ')}
                              </span>
                              <h4 className="font-serif italic font-extrabold text-brand-dark text-sm leading-tight">
                                {item.question}
                              </h4>
                            </div>
                            <p className="text-xs text-brand-secondary font-medium leading-relaxed line-clamp-2">
                              {item.answer}
                            </p>
                          </div>
                          <span className="text-brand-primary font-bold text-sm select-none shrink-0 mt-1 bg-brand-surface h-6 w-6 rounded-lg flex items-center justify-center border border-brand-border">
                            {isExpanded ? '−' : '+'}
                          </span>
                        </button>

                        {/* Expandable details list */}
                        {isExpanded && (
                          <div className="px-6 pb-6 pt-2 border-t border-brand-surface/40 bg-[#FAF9F6] animate-fade-in space-y-3">
                            <div className="text-xs text-brand-secondary font-medium leading-relaxed whitespace-pre-wrap">
                              {item.answer}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

            </div>

          </div>
        )}

      </>
    )}

      <LegalFooter variant="compact" className="mt-10 rounded-2xl border" />
      </main>

      {/* --- OFFICIAL INVOICE VIEW & PRINT MODAL --- */}
      {viewingInvoice && (
        <div className="fixed inset-0 bg-slate-950/70 flex items-center justify-center p-4 z-50 backdrop-blur-xs animate-fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl border border-brand-border max-w-2xl w-full my-8 flex flex-col overflow-hidden shadow-2xl animate-scale-up">
            
            {/* Top Modal Controls */}
            <div className="bg-brand-surface border-b border-brand-border p-4 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2">
                <Receipt className="h-4 w-4 text-brand-primary" />
                <span className="font-bold text-xs text-brand-dark">Official Seven Rocks Invoice</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  viewingInvoice.status === 'Paid'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}>
                  {viewingInvoice.status}
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    const printContent = document.getElementById('printable-resident-invoice');
                    if (!printContent) return;
                    const printWindow = window.open('', '', 'width=900,height=800');
                    if (!printWindow) return;
                    printWindow.document.write(`
                      <html>
                        <head>
                          <title>Invoice - ${viewingInvoice.id}</title>
                          <style>
                            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 32px; color: #0f172a; margin: 0; }
                            table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 12px; }
                            th, td { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; }
                            th { background-color: #f8fafc; font-weight: 600; }
                            .text-right { text-align: right; }
                            .font-bold { font-weight: bold; }
                            .header-row { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; }
                            .company-info { font-size: 11px; line-height: 1.5; }
                            .invoice-title { font-size: 28px; font-weight: bold; margin: 0; text-align: right; }
                            .meta-table { font-size: 11px; margin-top: 8px; }
                            .meta-table td { border: none; padding: 2px 6px; }
                            .total-box { margin-top: 16px; border-top: 2px solid #0f172a; padding-top: 8px; font-size: 13px; }
                            .bank-details { margin-top: 24px; padding: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 10.5px; line-height: 1.5; }
                          </style>
                        </head>
                        <body>
                          ${printContent.innerHTML}
                        </body>
                      </html>
                    `);
                    printWindow.document.close();
                    printWindow.focus();
                    setTimeout(() => {
                      printWindow.print();
                    }, 250);
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-brand-surface text-brand-dark border border-brand-border rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 text-brand-primary" />
                  <span>Print / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingInvoice(null)}
                  className="p-1.5 text-brand-stone hover:text-brand-dark rounded-lg cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Printable Invoice Body */}
            <div className="p-6 md:p-8 overflow-y-auto max-h-[75vh] space-y-6 text-slate-900 bg-white" id="printable-resident-invoice">
              
              {/* Header: Company & Brand Left, Invoice Title Right */}
              <div className="flex justify-between items-start gap-4">
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <SevenRocksLogo className="h-8 w-8 text-[#A4854E]" />
                    <div className="flex flex-col">
                      <span className="font-serif text-base tracking-[0.18em] font-bold text-[#A4854E] uppercase leading-tight">
                        Seven Rocks
                      </span>
                      <span className="text-[7px] tracking-[0.25em] text-[#8C733E] uppercase font-sans font-semibold">
                        Serviced Residences
                      </span>
                    </div>
                  </div>
                  <div className="text-[11px] leading-relaxed text-slate-700">
                    <p className="font-bold text-slate-900">{OFFICIAL_COMPANY_DETAILS.name}</p>
                    <p>{OFFICIAL_COMPANY_DETAILS.addressLine1}</p>
                    <p>{OFFICIAL_COMPANY_DETAILS.addressCity}</p>
                    <p><span className="font-semibold">E:</span> {OFFICIAL_COMPANY_DETAILS.email}</p>
                    <p><span className="font-semibold">T:</span> {OFFICIAL_COMPANY_DETAILS.phone}</p>
                    <p><span className="font-semibold">UID-Nr.:</span> {OFFICIAL_COMPANY_DETAILS.uidNr}</p>
                  </div>
                </div>

                <div className="text-right space-y-2">
                  <h2 className="text-3xl font-bold font-sans text-slate-900 tracking-tight">Invoice</h2>
                  <div className="inline-block text-left text-[11px] text-slate-700">
                    <table className="meta-table">
                      <tbody>
                        <tr>
                          <td className="font-medium text-slate-600">Invoice no.</td>
                          <td>:</td>
                          <td className="font-bold font-mono text-slate-900">
                            {viewingInvoice.notes?.match(/Invoice\s*(?:No\.?|#)?\s*:?\s*([A-Za-z0-9-]+)/i)?.[1]
                              || (viewingInvoice.id && (viewingInvoice.id.startsWith('SR') || viewingInvoice.id.startsWith('INV')) ? viewingInvoice.id : formatId(viewingInvoice.id))}
                          </td>
                        </tr>
                        <tr>
                          <td className="font-medium text-slate-600">Inv. Date</td>
                          <td>:</td>
                          <td>{viewingInvoice.date}</td>
                        </tr>
                        <tr>
                          <td className="font-medium text-slate-600">Due Date</td>
                          <td>:</td>
                          <td>{viewingInvoice.dueDate}</td>
                        </tr>
                        <tr>
                          <td className="font-medium text-slate-600">Status</td>
                          <td>:</td>
                          <td className="font-bold">{viewingInvoice.status}</td>
                        </tr>
                        {viewingInvoice.status === 'Paid' && (
                          <>
                            <tr>
                              <td className="font-medium text-slate-600">Payment Mode</td>
                              <td>:</td>
                              <td className="font-bold text-slate-900">{viewingInvoice.paymentMethod || 'Desk Settlement'}</td>
                            </tr>
                            <tr>
                              <td className="font-medium text-slate-600">Payment Date</td>
                              <td>:</td>
                              <td className="font-mono text-slate-900">{viewingInvoice.paymentDate || viewingInvoice.date}</td>
                            </tr>
                          </>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Recipient "To" Section */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] leading-relaxed">
                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Billed To</span>
                <p className="font-bold text-slate-900 text-xs">{viewingInvoice.tenantName || tenant.name}</p>
                <p className="text-slate-700">{tenant.email}</p>
                <p className="text-slate-700">Unit: {viewingInvoice.roomNumber || tenant.roomNumber} &bull; {viewingInvoice.building || tenant.building || 'Seven Rocks Vienna'}</p>
              </div>

              {/* Line Items Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                    <tr>
                      <th className="p-3">Pos.</th>
                      <th className="p-3">Description</th>
                      <th className="p-3 text-right">Net Amount</th>
                      <th className="p-3 text-right">VAT Rate</th>
                      <th className="p-3 text-right">VAT Amount</th>
                      <th className="p-3 text-right">Total (Gross)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-800">
                    {/* Itemized Rows */}
                    {(() => {
                      const rows = [];
                      let pos = 1;

                      if (viewingInvoice.rentAmount > 0) {
                        const net = viewingInvoice.rentAmount;
                        const vat = net * 0.10;
                        rows.push({
                          pos: pos++,
                          desc: 'Monthly Accommodation Rent',
                          net: net,
                          vatRate: '10%',
                          vat: vat,
                          total: net + vat
                        });
                      }

                      if (viewingInvoice.extraPersonSurcharge > 0) {
                        const net = viewingInvoice.extraPersonSurcharge;
                        const vat = net * 0.10;
                        rows.push({
                          pos: pos++,
                          desc: 'Second Occupant / Extra Person Surcharge',
                          net: net,
                          vatRate: '10%',
                          vat: vat,
                          total: net + vat
                        });
                      }

                      if (viewingInvoice.depositAmount > 0) {
                        rows.push({
                          pos: pos++,
                          desc: 'Security Deposit (Escrow Guarantee)',
                          net: viewingInvoice.depositAmount,
                          vatRate: '0%',
                          vat: 0,
                          total: viewingInvoice.depositAmount
                        });
                      }

                      if (viewingInvoice.adminFee > 0) {
                        const net = viewingInvoice.adminFee;
                        const vat = net * 0.20;
                        rows.push({
                          pos: pos++,
                          desc: 'One-Time Onboarding & Administration Fee',
                          net: net,
                          vatRate: '20%',
                          vat: vat,
                          total: net + vat
                        });
                      }

                      if (viewingInvoice.addOnTotal > 0) {
                        const net = viewingInvoice.addOnTotal;
                        const vat = net * 0.20;
                        rows.push({
                          pos: pos++,
                          desc: 'Add-On Services Subscriptions',
                          net: net,
                          vatRate: '20%',
                          vat: vat,
                          total: net + vat
                        });
                      }

                      if (rows.length === 0) {
                        const total = viewingInvoice.totalAmount;
                        const vatRate = viewingInvoice.vatRate || 10;
                        const net = viewingInvoice.subtotal || (total / (1 + vatRate / 100));
                        const vat = viewingInvoice.vatAmount || (total - net);
                        rows.push({
                          pos: 1,
                          desc: viewingInvoice.description || 'Accommodation Service Charge',
                          net: net,
                          vatRate: `${vatRate}%`,
                          vat: vat,
                          total: total
                        });
                      }

                      return rows.map((r) => (
                        <tr key={r.pos} className="hover:bg-slate-50/50">
                          <td className="p-3 font-mono text-slate-500">{r.pos}</td>
                          <td className="p-3 font-medium text-slate-900">{r.desc}</td>
                          <td className="p-3 text-right font-mono">€{r.net.toFixed(2)}</td>
                          <td className="p-3 text-right font-mono text-slate-600">{r.vatRate}</td>
                          <td className="p-3 text-right font-mono text-slate-600">€{r.vat.toFixed(2)}</td>
                          <td className="p-3 text-right font-mono font-bold text-slate-900">€{r.total.toFixed(2)}</td>
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
              </div>

              {/* Summary Totals */}
              <div className="flex justify-end">
                <div className="w-64 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Net Subtotal:</span>
                    <span className="font-mono">€{(viewingInvoice.subtotal || viewingInvoice.totalAmount * 0.9).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>VAT ({viewingInvoice.vatRate || 10}%):</span>
                    <span className="font-mono">€{(viewingInvoice.vatAmount || viewingInvoice.totalAmount * 0.1).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between border-t-2 border-slate-900 pt-2 text-sm font-bold text-slate-900">
                    <span>Total (Gross):</span>
                    <span className="font-mono text-brand-primary">€{viewingInvoice.totalAmount.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Paper Trail Section if Paid, or Payment Instructions if Unpaid */}
              {viewingInvoice.status === 'Paid' ? (
                <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2 text-[11px] text-emerald-950">
                  <div className="flex items-center justify-between border-b border-emerald-200/80 pb-1.5">
                    <span className="font-bold uppercase tracking-wider text-[10px] flex items-center gap-1.5 text-emerald-900">
                      <span className="inline-block w-2 h-2 rounded-full bg-emerald-600"></span>
                      Official Settlement Paper Trail / Zahlungsbeleg
                    </span>
                    <span className="font-bold text-emerald-800 bg-white border border-emerald-300 px-2 py-0.5 rounded text-[10px]">
                      PAID IN FULL
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    <div>
                      <p className="text-[9.5px] text-emerald-800/80 uppercase font-semibold">Mode of Payment</p>
                      <p className="font-bold text-emerald-950">{viewingInvoice.paymentMethod || 'Desk Settlement'}</p>
                    </div>
                    <div>
                      <p className="text-[9.5px] text-emerald-800/80 uppercase font-semibold">Settlement Channel</p>
                      <p className="font-semibold text-emerald-950">{viewingInvoice.paymentChannel === 'Desk' ? 'Front Desk / Reception' : (viewingInvoice.paymentChannel || 'Front Desk')}</p>
                    </div>
                    <div>
                      <p className="text-[9.5px] text-emerald-800/80 uppercase font-semibold">Settlement Date</p>
                      <p className="font-mono text-emerald-950">{viewingInvoice.paymentDate || viewingInvoice.date}</p>
                    </div>
                    <div>
                      <p className="text-[9.5px] text-emerald-800/80 uppercase font-semibold">Audit Reference</p>
                      <p className="font-mono text-emerald-950 truncate" title={viewingInvoice.notes || 'Settled at front desk'}>
                        {viewingInvoice.notes || 'Verified & Settled'}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-[11px] text-slate-700">
                  <div className="flex items-center space-x-2 text-slate-900 font-bold text-xs">
                    <CreditCard className="h-4 w-4 text-brand-primary" />
                    <span>Payment Information &amp; Banking Details</span>
                  </div>
                  <p>
                    <strong>Bank:</strong> {OFFICIAL_COMPANY_DETAILS.bank}<br />
                    <strong>IBAN:</strong> {OFFICIAL_COMPANY_DETAILS.iban} &bull; <strong>BIC:</strong> {OFFICIAL_COMPANY_DETAILS.bic}
                  </p>
                  <p className="text-[10px] text-slate-500 pt-1 border-t border-slate-200">
                    Desk Payment: You can also settle this invoice in person at reception via Cash, Terminal (Debit/Credit Card), or Apple/Google Pay.
                  </p>
                </div>
              )}

            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 border-t border-brand-border p-4 flex justify-between items-center shrink-0">
              <span className="text-[10px] text-brand-stone font-serif italic">
                {OFFICIAL_COMPANY_DETAILS.tagline}
              </span>
              <div className="flex space-x-2">
                {viewingInvoice.status !== 'Paid' && (
                  <button
                    type="button"
                    onClick={() => {
                      const inv = viewingInvoice;
                      setViewingInvoice(null);
                      setCheckoutInvoice(inv);
                    }}
                    className="px-4 py-2 bg-brand-primary hover:bg-[#4E4E37] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-brand flex items-center space-x-1.5"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    <span>Pay at Desk</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingInvoice(null)}
                  className="px-4 py-2 border border-brand-border text-brand-secondary bg-white hover:bg-brand-surface rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* --- DESK PAYMENT & INVOICE REQUEST MODAL --- */}
      {checkoutInvoice && (
        <div className="fixed inset-0 bg-slate-950/60 flex items-center justify-center p-4 z-50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl border border-brand-border max-w-md w-full p-6 space-y-6 shadow-2xl animate-scale-up">
            
            <div className="flex justify-between items-start border-b border-brand-surface pb-4">
              <div>
                <h3 className="font-bold text-brand-dark text-base font-serif italic">Front Desk Invoice &amp; Settlement</h3>
                <p className="text-xs text-brand-stone">Queue invoice for in-person review &amp; payment at reception</p>
              </div>
              <button 
                onClick={() => setCheckoutInvoice(null)}
                className="text-brand-stone hover:text-brand-dark cursor-pointer p-1"
                disabled={paymentProcessing}
              >
                ✕
              </button>
            </div>

            <div className="bg-brand-surface p-4 rounded-xl border border-brand-border/60 text-xs space-y-1.5 leading-relaxed">
              <div className="flex justify-between text-brand-secondary font-semibold">
                <span>Invoice Statement:</span>
                <strong className="text-brand-dark font-mono font-bold">{checkoutInvoice.id}</strong>
              </div>
              <div className="flex justify-between text-brand-secondary font-semibold">
                <span>Due Date:</span>
                <span className="font-mono text-brand-dark">{checkoutInvoice.dueDate}</span>
              </div>
              <div className="pt-2 border-t border-brand-border flex justify-between items-baseline">
                <span className="text-brand-secondary font-bold font-serif italic text-sm">Total Invoice Value:</span>
                <span className="text-lg font-mono font-extrabold text-brand-primary">€{checkoutInvoice.totalAmount.toFixed(2)}</span>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handlePayInvoiceSubmit} className="space-y-4 text-xs">
              
              <div className="p-4 bg-brand-surface border border-brand-border rounded-2xl space-y-2">
                <div className="flex items-center space-x-2 text-brand-dark font-bold text-xs">
                  <Building className="h-4 w-4 text-brand-primary shrink-0" />
                  <span>Desk Payment Process</span>
                </div>
                <p className="text-[11px] text-brand-secondary leading-relaxed">
                  Submitting this request alerts our reception and property team. Please visit the reception desk to complete payment using:
                </p>
                <ul className="text-[10.5px] text-brand-stone font-medium space-y-1 list-disc list-inside">
                  <li>Physical Debit / Credit Card (Terminal)</li>
                  <li>Contactless / Apple Pay / Google Pay</li>
                  <li>Cash at reception</li>
                </ul>
                <p className="text-[10.5px] text-amber-900 font-semibold pt-1 border-t border-brand-border/40">
                  * Invoice status will update to &ldquo;Paid &amp; Settled&rdquo; once reception staff verifies receipt of payment.
                </p>
              </div>

              <div className="flex space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCheckoutInvoice(null)}
                  disabled={paymentProcessing}
                  className="flex-1 py-2.5 bg-brand-surface hover:bg-brand-bg border border-brand-border text-brand-secondary rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paymentProcessing}
                  className="flex-1 py-2.5 bg-brand-primary hover:bg-[#4E4E37] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center space-x-1.5 shadow-brand"
                >
                  {paymentProcessing ? (
                    <div className="h-4.5 w-4.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <Receipt className="h-4 w-4" />
                      <span>Submit Desk Request</span>
                    </>
                  )}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* --- TERMS & POLICIES MODAL OVERLAY --- */}
      {showPoliciesModal && (
        <div className="fixed inset-0 bg-slate-950/60 flex items-center justify-center p-4 z-50 backdrop-blur-xs animate-fade-in">
          <div className="bg-[#FAF9F6] rounded-3xl border border-brand-border max-w-4xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl animate-scale-up">
            
            {/* Header */}
            <div className="bg-brand-surface text-brand-dark p-6 flex justify-between items-center shrink-0 border-b border-brand-stone/60">
              <div className="space-y-1">
                <h3 className="font-bold text-natural-dark-olive text-base font-serif">Community Guidelines, Terms & Policies</h3>
                <p className="text-xs text-brand-secondary font-medium">Seven Rocks GmbH Stays Agreements</p>
              </div>
              <button 
                onClick={() => {
                  setShowPoliciesModal(false);
                  setPolicySearch('');
                  setActivePolicyCategory('all');
                  setExpandedPolicyId(null);
                }}
                className="text-brand-stone hover:text-brand-dark cursor-pointer p-1.5 rounded-lg border border-brand-stone/40 hover:bg-brand-border/40 text-xs font-bold"
              >
                ✕ Close Window
              </button>
            </div>

            {/* Inner modal body with scrolling content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                
                {/* Category filters */}
                <div className="md:col-span-1 space-y-4">
                  {/* Search */}
                  <div className="bg-white rounded-xl border border-brand-border p-3 space-y-1.5 shadow-xs">
                    <label className="block text-[9px] font-bold text-brand-stone uppercase tracking-wider">Search</label>
                    <input
                      type="text"
                      placeholder="e.g. sound, room..."
                      value={policySearch}
                      onChange={(e) => setPolicySearch(e.target.value)}
                      className="w-full bg-brand-surface border border-brand-border rounded-lg p-2 text-xs font-medium text-brand-dark focus:outline-none placeholder-brand-stone/40"
                    />
                  </div>

                  {/* Categories */}
                  <div className="bg-white rounded-xl border border-brand-border p-2 space-y-0.5 shadow-xs">
                    {[
                      { key: 'all', label: 'All Rules' },
                      { key: 'house_rules', label: 'House Rules' },
                      { key: 'billing', label: 'Billing & Escrow' },
                      { key: 'checkin_checkout', label: 'Check-In/Out' },
                      { key: 'legal', label: 'Legal & Insurance' }
                    ].map((cat) => (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => {
                          setActivePolicyCategory(cat.key as any);
                          setExpandedPolicyId(null);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          activePolicyCategory === cat.key
                            ? 'bg-brand-primary text-white'
                            : 'text-brand-secondary hover:bg-brand-surface hover:text-brand-dark'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Policies list */}
                <div className="md:col-span-3 space-y-3">
                  {policies.filter(item => {
                    const matchesCategory = activePolicyCategory === 'all' || item.category === activePolicyCategory;
                    const matchesSearch = item.question.toLowerCase().includes(policySearch.toLowerCase()) || 
                      item.answer.toLowerCase().includes(policySearch.toLowerCase());
                    return matchesCategory && matchesSearch;
                  }).length === 0 ? (
                    <div className="bg-white rounded-xl border border-brand-border p-12 text-center text-xs text-brand-stone space-y-1">
                      <FileText className="h-6 w-6 mx-auto text-brand-stone/60" />
                      <p className="font-bold">No results found.</p>
                      <p className="text-[10px]">Try typing another word.</p>
                    </div>
                  ) : (
                    policies.filter(item => {
                      const matchesCategory = activePolicyCategory === 'all' || item.category === activePolicyCategory;
                      const matchesSearch = item.question.toLowerCase().includes(policySearch.toLowerCase()) || 
                        item.answer.toLowerCase().includes(policySearch.toLowerCase());
                      return matchesCategory && matchesSearch;
                    }).map((item) => {
                      const isExpanded = expandedPolicyId === item.id;
                      return (
                        <div 
                          key={item.id} 
                          className="bg-white rounded-xl border border-brand-border overflow-hidden shadow-xs"
                        >
                          <button
                            type="button"
                            onClick={() => setExpandedPolicyId(isExpanded ? null : item.id)}
                            className="w-full flex items-start justify-between p-4 text-left hover:bg-brand-surface/10 transition-colors focus:outline-none cursor-pointer"
                          >
                            <div className="space-y-1 pr-3">
                              <div className="flex items-center space-x-1.5 flex-wrap gap-y-0.5">
                                <span className="px-1.5 py-0.2 rounded text-[8px] font-bold bg-[#DED9CF] text-brand-primary uppercase tracking-wide">
                                  {item.category.replace('_', ' ')}
                                </span>
                                <h4 className="font-serif italic font-bold text-brand-dark text-xs">
                                  {item.question}
                                </h4>
                              </div>
                              <p className="text-[10px] text-brand-secondary font-medium line-clamp-2">
                                {item.answer}
                              </p>
                            </div>
                            <span className="text-brand-primary font-bold text-xs select-none shrink-0 mt-0.5 bg-brand-surface h-5 w-5 rounded-md flex items-center justify-center border border-brand-border">
                              {isExpanded ? '−' : '+'}
                            </span>
                          </button>

                          {isExpanded && (
                            <div className="px-5 pb-5 pt-1.5 border-t border-brand-surface bg-[#FAF9F6] space-y-2.5">
                              <div className="text-[11px] text-brand-secondary font-medium leading-relaxed whitespace-pre-wrap">
                                {item.answer}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

              </div>

            </div>

            {/* Footer */}
            <div className="bg-white border-t border-brand-border p-4 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowPoliciesModal(false);
                  setPolicySearch('');
                  setActivePolicyCategory('all');
                  setExpandedPolicyId(null);
                }}
                className="px-5 py-2 bg-brand-primary hover:bg-[#4E4E37] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-brand"
              >
                Acknowledge & Close
              </button>
            </div>

          </div>
        </div>
      )}

      {/* --- CONFIRM ADD-ON UPGRADE PAYMENT MODAL --- */}
      {confirmAddOnItem && (
        <div className="fixed inset-0 bg-slate-950/60 flex items-center justify-center p-4 z-50 backdrop-blur-xs animate-fade-in">
          <div className="bg-[#FAF9F6] rounded-3xl border border-brand-border max-w-md w-full flex flex-col overflow-hidden shadow-2xl animate-scale-up">
            
            {/* Header */}
            <div className="bg-brand-surface text-brand-dark p-6 shrink-0 border-b border-brand-stone/60">
              <span className="text-[9px] bg-brand-bg text-brand-primary border border-brand-stone/30 font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider block w-max mb-1.5">
                Confirm Service Upgrade
              </span>
              <h3 className="font-bold text-natural-dark-olive text-lg font-serif">
                {confirmAddOnItem.name}
              </h3>
              <p className="text-xs text-brand-secondary font-medium">Seven Rocks GmbH Stays</p>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5">
              <div className="bg-brand-surface p-4 rounded-xl border border-brand-border space-y-2 text-xs">
                <div className="flex justify-between items-center border-b border-brand-border/60 pb-2">
                  <span className="text-brand-stone font-semibold">Price Rate:</span>
                  <strong className="text-brand-primary text-sm font-mono">{confirmAddOnItem.price}</strong>
                </div>
                {confirmAddOnItem.recurring && confirmAddOnItem.recurring !== 'none' && (
                  <div className="flex justify-between items-center border-b border-brand-border/60 pb-2">
                    <span className="text-brand-stone font-semibold">Recurring Frequency:</span>
                    <span className="text-blue-700 font-bold capitalize bg-blue-50 px-2 py-0.5 rounded border border-blue-200 text-[11px] flex items-center gap-1">
                      <span>🔄</span> {confirmAddOnItem.recurring}
                    </span>
                  </div>
                )}
                <p className="text-[11px] text-brand-secondary font-medium leading-relaxed pt-1">
                  {confirmAddOnItem.desc}
                </p>
              </div>

              {/* Desk Invoice Notice */}
              <div className="p-4 bg-brand-surface border border-brand-border rounded-2xl space-y-2">
                <div className="flex items-center space-x-2 text-brand-dark font-bold text-xs">
                  {FEATURES.residentBilling ? (
                    <>
                      <Receipt className="h-4 w-4 text-brand-primary shrink-0" />
                      <span>Request Invoice for Add-On</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 text-brand-primary shrink-0" />
                      <span>Submit Add-on Request</span>
                    </>
                  )}
                </div>
                <p className="text-[11px] text-brand-secondary leading-relaxed">
                  {FEATURES.residentBilling
                    ? 'Upon submitting this request, an invoice will be generated. You can settle payment directly at the reception desk via cash, card, or Apple Pay.'
                    : 'Your request will be submitted to the management team for review. Once approved, the service fee will be included in your monthly statement.'}
                </p>
              </div>

              {/* 24-48 hours activation notice */}
              <div className="p-3.5 bg-amber-50 border border-amber-200/80 rounded-2xl flex items-start space-x-2.5 text-xs text-amber-900">
                <Clock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-[11px] leading-relaxed">
                  <strong className="font-bold block text-amber-950">Subscription Activation Window</strong>
                  Please note: It will take <strong>24 hours to 48 hours</strong> to activate this subscription once requested.
                </div>
              </div>

              <p className="text-[10px] text-brand-stone font-medium leading-relaxed bg-amber-50/50 p-3 rounded-xl border border-amber-100">
                ⚠️ Mid-month upgrades are prorated. Subscription items recur monthly and require a 14-day notice period to cancel.
              </p>
            </div>

            {/* Footer */}
            <div className="bg-white border-t border-brand-border p-4 flex justify-end space-x-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmAddOnItem(null)}
                className="px-4 py-2 text-brand-secondary hover:text-brand-dark text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAddOnSubmit}
                className="px-5 py-2 bg-brand-primary hover:bg-[#4E4E37] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-brand flex items-center space-x-1.5"
              >
                {FEATURES.residentBilling ? (
                  <>
                    <Receipt className="h-3.5 w-3.5" />
                    <span>Request Invoice for Add-On</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Submit Add-On Request</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Document Preview Modal */}
      {activePreviewDoc && (
        <div 
          className="fixed inset-0 bg-slate-950/85 flex items-center justify-center p-4 z-[100] backdrop-blur-md animate-fade-in"
          onClick={() => setActivePreviewDoc(null)}
        >
          <div 
            className="relative max-w-4xl w-full bg-white rounded-2xl border border-brand-border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]" 
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 bg-brand-surface border-b border-brand-border flex items-center justify-between">
              <div className="flex items-center space-x-3 min-w-0">
                <FileText className="h-5 w-5 text-brand-primary shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-bold text-sm text-brand-dark truncate">{activePreviewDoc.fileName}</h3>
                  <p className="text-[10px] text-brand-stone font-mono">
                    {activePreviewDoc.uploadedAt ? `Date: ${activePreviewDoc.uploadedAt}` : 'Official Record'}
                    {activePreviewDoc.fileSize ? ` • ${activePreviewDoc.fileSize}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-2 shrink-0">
                <a
                  href={activePreviewDoc.downloadUrl || activePreviewDoc.fileUrl}
                  download={activePreviewDoc.fileName}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-brand-bg hover:bg-brand-surface border border-brand-border text-brand-dark rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </a>
                <a
                  href={activePreviewDoc.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-brand-bg hover:bg-brand-surface border border-brand-border text-brand-dark rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5"
                  title="Open in new tab"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open Tab</span>
                </a>
                <button
                  onClick={() => setActivePreviewDoc(null)}
                  className="p-1.5 text-brand-stone hover:text-brand-dark rounded-lg hover:bg-brand-surface transition-colors cursor-pointer"
                  title="Close preview"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Viewer Content */}
            <div className="p-4 bg-slate-100 flex-1 overflow-auto flex items-center justify-center min-h-[420px]">
              {activePreviewDoc.fileUrl === PII_WIPED_LABEL || (activePreviewDoc as any).wiped || !activePreviewDoc.fileUrl ? (
                <div className="text-center p-8 space-y-3 bg-white rounded-2xl border border-brand-border/60 max-w-md mx-auto shadow-xs">
                  <div className="p-3 bg-emerald-50 text-emerald-800 rounded-full w-12 h-12 mx-auto flex items-center justify-center border border-emerald-200 shadow-2xs">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <h4 className="font-bold text-brand-dark text-base font-serif">PII Record Securely Wiped</h4>
                  <p className="text-xs text-brand-secondary leading-relaxed">
                    This identity document has been verified by compliance operations and permanently purged from server storage in accordance with the mandatory 48-hour GDPR data retention policy.
                  </p>
                  <div className="pt-2">
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                      Status: Reviewed &amp; Wiped
                    </span>
                  </div>
                </div>
              ) : (activePreviewDoc.fileUrl.toLowerCase().includes('.pdf') || activePreviewDoc.fileName.toLowerCase().endsWith('.pdf')) ? (
                <iframe
                  src={activePreviewDoc.fileUrl}
                  className="w-full h-[68vh] rounded-xl border border-brand-border bg-white shadow-inner"
                  title={activePreviewDoc.fileName}
                />
              ) : (/\.(png|jpe?g|webp|gif|svg)$/i.test(activePreviewDoc.fileUrl) || /\.(png|jpe?g|webp|gif|svg)$/i.test(activePreviewDoc.fileName)) ? (
                <img
                  src={activePreviewDoc.fileUrl}
                  alt={activePreviewDoc.fileName}
                  className="max-h-[68vh] max-w-full object-contain rounded-xl shadow-sm"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="text-center p-8 space-y-3">
                  <FileText className="h-12 w-12 text-brand-stone mx-auto" />
                  <p className="text-xs text-brand-dark font-medium">{activePreviewDoc.fileName}</p>
                  <p className="text-[11px] text-brand-stone">This document can be opened in a new tab or downloaded.</p>
                  <a
                    href={activePreviewDoc.downloadUrl || activePreviewDoc.fileUrl}
                    download={activePreviewDoc.fileName}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-bold shadow-brand hover:opacity-95"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download File</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Modal for Inspection Images */}
      {selectedInspectionImage && (() => {
        const inspectionUrl = typeof selectedInspectionImage === 'string' ? selectedInspectionImage : selectedInspectionImage.url;
        const inspectionTitle = typeof selectedInspectionImage === 'string' ? 'Property Handover Inspection Photo' : (selectedInspectionImage.title || 'Property Handover Inspection Photo');
        const inspectionFilename = typeof selectedInspectionImage === 'string' ? 'inspection-photo.png' : (selectedInspectionImage.filename || 'inspection-photo.png');
        const inspectionDownloadUrl = inspectionUrl.includes('/api/docs/file') ? inspectionUrl.replace('mode=inline', 'mode=attachment') : inspectionUrl;

        return (
          <div 
            className="fixed inset-0 bg-slate-950/90 flex items-center justify-center p-4 z-[100] backdrop-blur-md animate-fade-in"
            onClick={() => setSelectedInspectionImage(null)}
          >
            <div className="relative max-w-4xl w-full flex flex-col items-center" onClick={e => e.stopPropagation()}>
              <div className="w-full flex justify-between items-center mb-2 px-1">
                <span className="text-white/80 text-xs font-semibold">{inspectionTitle}</span>
                <div className="flex items-center space-x-2">
                  <a
                    href={inspectionDownloadUrl}
                    download={inspectionFilename}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-white/80 hover:text-white px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 transition-colors text-xs font-bold flex items-center gap-1"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download</span>
                  </a>
                  <a
                    href={inspectionUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-white/80 hover:text-white px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 transition-colors text-xs font-bold flex items-center gap-1"
                    title="Open in new tab"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open Tab</span>
                  </a>
                  <button
                    onClick={() => setSelectedInspectionImage(null)}
                    className="text-white/80 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition-colors flex items-center gap-1.5 text-xs font-bold cursor-pointer"
                    title="Close Lightbox"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-white/10 overflow-hidden p-2 shadow-2xl max-h-[80vh] flex items-center justify-center">
                <img 
                  src={inspectionUrl} 
                  alt={inspectionTitle} 
                  className="max-h-[75vh] max-w-full object-contain rounded-xl"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="mt-3 text-center text-white/90 text-xs font-semibold tracking-wide font-sans">
                {inspectionTitle}
              </div>
            </div>
          </div>
        );
      })()}

      {/* 4. Login Alert Notification Modal */}
      {loginAlertNotification && (
        <div className="fixed inset-0 bg-[#2C2C2C]/55 backdrop-blur-xs flex items-center justify-center p-4 z-[90] animate-fade-in">
          <div className="bg-[#FAF9F6] rounded-3xl border border-brand-stone/60 shadow-2xl max-w-md w-full overflow-hidden flex flex-col animate-scale-up">
            
            {/* Header banner */}
            <div className="bg-brand-surface text-brand-dark p-5 border-b border-brand-stone/60 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-brand-bg text-brand-primary border border-brand-stone/30 rounded-xl">
                  <Bell className="h-5 w-5 text-brand-primary animate-bounce" />
                </div>
                <div>
                  <h3 className="font-bold text-xs uppercase tracking-wider text-brand-dark">New Property Announcement</h3>
                  <p className="text-[10px] text-brand-secondary font-mono font-medium">Seven Rocks Operations Team</p>
                </div>
              </div>
              <button 
                onClick={() => handleAcknowledgeNotification(loginAlertNotification.id)}
                className="text-brand-stone hover:text-brand-dark p-1 rounded-lg hover:bg-brand-border/40 transition-colors cursor-pointer"
                title="Dismiss Alert"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Message Body */}
            <div className="p-6 space-y-4">
              <div className="space-y-1.5">
                <span className="text-[9px] font-bold text-brand-stone font-serif">
                  Notification Received: {new Date(loginAlertNotification.sentAt).toLocaleDateString('en-IE', { month: 'short', day: 'numeric', year: 'numeric' })}
                </span>
                <h4 className="text-sm font-bold text-natural-dark-olive leading-snug">{loginAlertNotification.title}</h4>
              </div>
              
              <p className="text-xs text-brand-secondary leading-relaxed bg-white p-4 rounded-xl border border-brand-border font-medium">
                {loginAlertNotification.message}
              </p>

              <div className="text-[11px] text-brand-primary font-bold flex items-center gap-1.5 bg-brand-surface p-3 rounded-lg border border-brand-border">
                <CheckCircle2 className="h-4 w-4 text-brand-primary shrink-0" />
                <span>We got a new notification. Please review this notice carefully.</span>
              </div>
            </div>

            {/* Footer button */}
            <div className="bg-brand-surface border-t border-brand-border p-4 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => handleAcknowledgeNotification(loginAlertNotification.id)}
                className="w-full px-5 py-2.5 bg-brand-primary hover:bg-[#4E4E37] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-brand text-center"
              >
                I have read and acknowledge this update
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 5. Early Departure / Cancellation Modal */}
      {showDepartureModal && (
        <div className="fixed inset-0 bg-[#2C2C2C]/55 backdrop-blur-xs flex items-center justify-center p-4 z-[90] animate-fade-in">
          <div className="bg-[#FAF9F6] rounded-3xl border border-brand-stone/60 shadow-2xl max-w-md w-full overflow-hidden flex flex-col animate-scale-up">
            
            <div className="bg-brand-surface text-brand-dark p-5 border-b border-brand-stone/60 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-rose-50 text-rose-800 border border-rose-200 rounded-xl">
                  <Clock className="h-5 w-5 text-rose-700" />
                </div>
                <div>
                  <h3 className="font-bold text-xs uppercase tracking-wider text-brand-dark">Early Departure Request</h3>
                  <p className="text-[10px] text-brand-secondary font-mono font-medium">Processed via Priority Support Ticket</p>
                </div>
              </div>
              <button 
                onClick={() => setShowDepartureModal(false)}
                className="text-brand-stone hover:text-brand-dark p-1 rounded-lg hover:bg-brand-border/40 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRequestEarlyDeparture} className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-[11px] text-amber-900 leading-relaxed font-medium">
                Per tenancy policy, early departure requests are routed directly to management as a priority support ticket for manual review and clearance scheduling.
              </div>

              <div className="space-y-1">
                <label className="block font-bold text-brand-stone">Requested Move-Out Date</label>
                <input
                  type="date"
                  required
                  value={departureDate}
                  onChange={(e) => setDepartureDate(e.target.value)}
                  className="w-full bg-white border border-brand-border rounded-xl p-2.5 text-xs text-brand-dark font-medium"
                />
              </div>

              <div className="space-y-1">
                <label className="block font-bold text-brand-stone">Reason for Early Departure</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Please describe reason for departure (relocation, job change, emergency)..."
                  value={departureReason}
                  onChange={(e) => setDepartureReason(e.target.value)}
                  className="w-full bg-white border border-brand-border rounded-xl p-2.5 text-xs text-brand-dark font-medium"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-brand-border">
                <button
                  type="button"
                  onClick={() => setShowDepartureModal(false)}
                  className="px-4 py-2 text-brand-secondary hover:text-brand-dark font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-sm"
                >
                  Submit Ticket Request
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

    </div>
  );
}
