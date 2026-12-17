import React, { useState, useRef, useCallback, useMemo } from 'react';
import HelpTooltip from './HelpTooltip';
import { useToast } from '../lib/useToast';
import { useDialog } from '../lib/useDialog';
import { formatId, resolveInvoiceDisplayNumber, extractDocumentFileName, formatSuiteLabel, normalizeRoomInput, getDefaultMonthlyRentForPropertyType } from '../lib/formatId';
import { addLeaseMonths, calculateLeaseMonths, formatDisplayDate, getTodayIsoDate } from '../lib/dates';
import { 
  User, 
  Mail, 
  Phone, 
  MapPin, 
  FileCheck, 
  Plus, 
  Minus, 
  Calendar, 
  Euro, 
  Sparkles,
  AlertCircle,
  X,
  Clock,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
  Eye,
  FileText,
  Check,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Printer,
  Download,
  AlertTriangle,
  Search,
  Shield,
  UploadCloud,
  Trash2,
  Paperclip,
  ChevronDown,
  ChevronUp,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  SlidersHorizontal,
  Pencil,
  Loader2,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Filter,
  LogOut
} from 'lucide-react';
import { Tenant, ContractExtensionRequest, Invoice, SupportTicket, TenantVerificationChecklist, AppSettings } from '../types';
import { FEATURES } from '../lib/features';
import { PII_WIPED_LABEL, isPiiOlderThan48Hours, getTenantPiiInfo, isIdentityDocName } from '../lib/pii';
import CsvExportModal from './CsvExportModal';

interface TenantsViewProps {
  tenants: Tenant[];
  searchTerm: string;
  onUpdateTenant: (updatedTenant: Tenant) => Promise<void> | void;
  onDeleteTenant?: (tenantId: string) => void;
  onAddActivity: (type: 'tenant' | 'billing' | 'addon' | 'ticket' | 'notification', action: string, details: string) => void;
  onOpenQuickAddTenant?: () => void;
  extensionRequests?: ContractExtensionRequest[];
  onApproveExtensionRequest?: (requestId: string, options?: { customEndDate?: string; durationMonths?: number; reviewNotes?: string; updateDepositIfApplicable?: boolean }) => Promise<any> | void;
  onRejectExtensionRequest?: (requestId: string, notes?: string) => Promise<any> | void;
  invoices?: Invoice[];
  tickets?: SupportTicket[];
  settings?: AppSettings;
}

export type SortColumn = 'name' | 'room' | 'status';

export interface SortRule {
  column: SortColumn;
  direction: 'asc' | 'desc';
}

export default function TenantsView({ 
  tenants, 
  searchTerm, 
  onUpdateTenant: persistTenant, 
  onDeleteTenant,
  onAddActivity,
  onOpenQuickAddTenant,
  extensionRequests = [],
  onApproveExtensionRequest,
  onRejectExtensionRequest,
  invoices = [],
  tickets = [],
  settings
}: TenantsViewProps) {
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(tenants[0]?.id || null);
  const [expandedTenantId, setExpandedTenantId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('All');

  const [sortRules, setSortRules] = useState<SortRule[]>([
    { column: 'name', direction: 'asc' }
  ]);
  const [showSortManager, setShowSortManager] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);

  // Check-In / Check-Out Calendar Filter State
  const [showCalendarFilter, setShowCalendarFilter] = useState(false);
  const [dateFilterMode, setDateFilterMode] = useState<'checkin' | 'checkout' | 'staying'>('checkin');
  const [dateFilterStart, setDateFilterStart] = useState<string>('');
  const [dateFilterEnd, setDateFilterEnd] = useState<string>('');
  const [calFilterYear, setCalFilterYear] = useState(() => new Date().getFullYear());
  const [calFilterMonth, setCalFilterMonth] = useState(() => new Date().getMonth());
  const [calSelectionStep, setCalSelectionStep] = useState<'start' | 'end'>('start');

  const isDateFilterActive = !!(dateFilterStart || dateFilterEnd);

  const handleClearDateFilter = () => {
    setDateFilterStart('');
    setDateFilterEnd('');
    setCalSelectionStep('start');
  };

  const handleApplyPreset = (preset: 'today' | 'this_month' | 'next_month' | 'next_30' | 'next_90' | 'all') => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const pad = (n: number) => String(n).padStart(2, '0');
    const toYMD = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

    if (preset === 'today') {
      const todayStr = toYMD(now);
      setDateFilterStart(todayStr);
      setDateFilterEnd(todayStr);
      setCalFilterYear(y);
      setCalFilterMonth(m);
    } else if (preset === 'this_month') {
      const firstDay = `${y}-${pad(m + 1)}-01`;
      const lastDay = `${y}-${pad(m + 1)}-${pad(new Date(y, m + 1, 0).getDate())}`;
      setDateFilterStart(firstDay);
      setDateFilterEnd(lastDay);
      setCalFilterYear(y);
      setCalFilterMonth(m);
    } else if (preset === 'next_month') {
      const nextM = m === 11 ? 0 : m + 1;
      const nextY = m === 11 ? y + 1 : y;
      const firstDay = `${nextY}-${pad(nextM + 1)}-01`;
      const lastDay = `${nextY}-${pad(nextM + 1)}-${pad(new Date(nextY, nextM + 1, 0).getDate())}`;
      setDateFilterStart(firstDay);
      setDateFilterEnd(lastDay);
      setCalFilterYear(nextY);
      setCalFilterMonth(nextM);
    } else if (preset === 'next_30') {
      const start = toYMD(now);
      const end = toYMD(new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000));
      setDateFilterStart(start);
      setDateFilterEnd(end);
      setCalFilterYear(y);
      setCalFilterMonth(m);
    } else if (preset === 'next_90') {
      const start = toYMD(now);
      const end = toYMD(new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000));
      setDateFilterStart(start);
      setDateFilterEnd(end);
      setCalFilterYear(y);
      setCalFilterMonth(m);
    } else if (preset === 'all') {
      handleClearDateFilter();
    }
  };

  const handlePrevCalMonth = () => {
    if (calFilterMonth === 0) {
      setCalFilterMonth(11);
      setCalFilterYear(prev => prev - 1);
    } else {
      setCalFilterMonth(prev => prev - 1);
    }
  };

  const handleNextCalMonth = () => {
    if (calFilterMonth === 11) {
      setCalFilterMonth(0);
      setCalFilterYear(prev => prev + 1);
    } else {
      setCalFilterMonth(prev => prev + 1);
    }
  };

  // Group events by date (Check-ins, Check-outs)
  const calendarDayEvents = useMemo(() => {
    const map = new Map<string, { checkIns: Tenant[]; checkOuts: Tenant[] }>();
    tenants.forEach(t => {
      const start = t.contractStartDate ? t.contractStartDate.split('T')[0] : '';
      const end = t.contractEndDate ? t.contractEndDate.split('T')[0] : '';
      if (start) {
        const curr = map.get(start) || { checkIns: [], checkOuts: [] };
        curr.checkIns.push(t);
        map.set(start, curr);
      }
      if (end) {
        const curr = map.get(end) || { checkIns: [], checkOuts: [] };
        curr.checkOuts.push(t);
        map.set(end, curr);
      }
    });
    return map;
  }, [tenants]);

  const handleCalendarDayClick = (dateStr: string) => {
    if (calSelectionStep === 'start') {
      setDateFilterStart(dateStr);
      setDateFilterEnd(dateStr);
      setCalSelectionStep('end');
    } else {
      if (dateFilterStart && dateStr < dateFilterStart) {
        setDateFilterStart(dateStr);
        setDateFilterEnd(dateFilterStart);
      } else {
        setDateFilterEnd(dateStr);
      }
      setCalSelectionStep('start');
    }
  };

  const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const calendarCells = useMemo(() => {
    const cells: { dayNum: number; dateStr: string; isCurrentMonth: boolean }[] = [];
    const daysInCurrMonth = new Date(calFilterYear, calFilterMonth + 1, 0).getDate();
    const firstDayIdx = (new Date(calFilterYear, calFilterMonth, 1).getDay() + 6) % 7;
    const prevMonthDays = new Date(calFilterYear, calFilterMonth, 0).getDate();

    for (let i = firstDayIdx - 1; i >= 0; i--) {
      const dayNum = prevMonthDays - i;
      const prevM = calFilterMonth === 0 ? 11 : calFilterMonth - 1;
      const prevY = calFilterMonth === 0 ? calFilterYear - 1 : calFilterYear;
      const dateStr = `${prevY}-${String(prevM + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      cells.push({ dayNum, dateStr, isCurrentMonth: false });
    }

    for (let dayNum = 1; dayNum <= daysInCurrMonth; dayNum++) {
      const dateStr = `${calFilterYear}-${String(calFilterMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      cells.push({ dayNum, dateStr, isCurrentMonth: true });
    }

    const remaining = (7 - (cells.length % 7)) % 7;
    for (let dayNum = 1; dayNum <= remaining; dayNum++) {
      const nextM = calFilterMonth === 11 ? 0 : calFilterMonth + 1;
      const nextY = calFilterMonth === 11 ? calFilterYear + 1 : calFilterYear;
      const dateStr = `${nextY}-${String(nextM + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      cells.push({ dayNum, dateStr, isCurrentMonth: false });
    }

    return cells;
  }, [calFilterYear, calFilterMonth]);

  const { showToast, ToastElement } = useToast();
  const { promptDialog, confirmDialog, DialogElement } = useDialog();

  // Guard non-awaited callers so backend failures show an error toast cleanly
  const onUpdateTenant = (updatedTenant: Tenant) => {
    return Promise.resolve(persistTenant(updatedTenant)).catch((err: any) => {
      showToast(err?.message || 'Failed to save changes. Reverted to server state.', 'error');
    });
  };

  const handleSendOnboardingLink = async (tenantId: string, email: string, name: string) => {
    try {
      showToast(`Sending onboarding email to ${name}...`, 'info');
      const res = await fetch(`/api/tenants/${tenantId}/send-onboarding`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        showToast(data.error || 'Failed to send onboarding email', 'error');
      } else {
        showToast(`Onboarding email sent to ${email}!`, 'success');
        onAddActivity('tenant', 'Onboarding Email Sent', `Sent onboarding invitation email to ${name} (${email}).`);
      }
    } catch (err: any) {
      showToast('Failed to send onboarding email. Please try again.', 'error');
    }
  };

  const handleDeleteSelectedClient = async () => {
    if (!selectedTenant) return;
    const confirmed = await confirmDialog(
      'Delete Client',
      `Are you sure you want to permanently delete resident "${selectedTenant.name}"? All associated lease records, invoices, tickets, and inspection data will be removed.`
    );
    if (!confirmed) return;

    try {
      if (onDeleteTenant) {
        await onDeleteTenant(selectedTenant.id);
      }
      setSelectedTenantId(null);
      showToast(`Resident ${selectedTenant.name} has been permanently deleted.`, 'info');
    } catch (e: any) {
      showToast(`Failed to delete resident: ${e.message || 'Server error'}`, 'error');
    }
  };

  const handleSortClick = (column: SortColumn, isShiftKey: boolean) => {
    setSortRules(prevRules => {
      const index = prevRules.findIndex(r => r.column === column);
      
      if (isShiftKey) {
        if (index > -1) {
          const rule = prevRules[index];
          if (rule.direction === 'asc') {
            const updated = [...prevRules];
            updated[index] = { ...rule, direction: 'desc' };
            return updated;
          } else {
            return prevRules.filter(r => r.column !== column);
          }
        } else {
          return [...prevRules, { column, direction: 'asc' }];
        }
      } else {
        if (prevRules.length === 1 && prevRules[0].column === column) {
          return [{
            column,
            direction: prevRules[0].direction === 'asc' ? 'desc' : 'asc'
          }];
        } else {
          return [{ column, direction: 'asc' }];
        }
      }
    });
  };

  const handleDownloadCSV = () => {
    // CSV headers
    const headers = [
      'ID',
      'Name',
      'Email',
      'Phone',
      'Suite/Room',
      'Building/Location',
      'Property Type',
      'Status',
      'Start Date',
      'End Date',
      'Lease Duration (Months)',
      'Monthly Rent (€)',
      'Security Deposit (€)',
      'Deposit Status'
    ];

    // CSV rows
    const rows = sortedAndFilteredTenants.map(t => [
      t.id,
      t.name,
      t.email,
      t.phone,
      t.roomNumber,
      t.propertyLocation || t.building,
      t.propertyType || 'Standard Studio 33m2',
      t.status,
      t.contractStartDate,
      t.contractEndDate,
      t.contractLengthMonths,
      t.monthlyRent,
      t.depositAmount,
      t.depositStatus
    ]);

    // Escape values and join
    const csvContent = [
      headers.join(','),
      ...rows.map(r => r.map(val => {
        const strVal = val === undefined || val === null ? '' : String(val);
        // Escape quotes
        const escaped = strVal.replace(/"/g, '""');
        // Wrap in quotes if it contains commas, quotes, or newlines
        return /[,\n"]/.test(escaped) ? `"${escaped}"` : escaped;
      }).join(','))
    ].join('\n');

    // Create download link
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `resident_directory_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    onAddActivity(
      'tenant',
      'Exported Resident Directory',
      `Admin exported directory for ${sortedAndFilteredTenants.length} residents to a CSV spreadsheet.`
    );
  };

  const handleRowClick = (tenantId: string) => {
    handleSelectTenant(tenantId);
    setExpandedTenantId(prev => prev === tenantId ? null : tenantId);
  };

  // Unit Assignment states
  const [assignRoomNum, setAssignRoomNum] = useState('');
  const [assignBuilding, setAssignBuilding] = useState('Seven Rocks');
  const [assignPropertyType, setAssignPropertyType] = useState('Standard Studio 33m2');
  const [assignPropertyLocation, setAssignPropertyLocation] = useState('Seven Rocks');
  const [assignStartDate, setAssignStartDate] = useState('');
  const [assignEndDate, setAssignEndDate] = useState('');

  // Handover & Inventory Addition States
  const [newInvName, setNewInvName] = useState('');
  const [newInvQty, setNewInvQty] = useState(1);
  const [newInvCondition, setNewInvCondition] = useState<'Good' | 'Fair' | 'Needs Replacement'>('Good');

  // Lease price editing states
  const [isEditingPrices, setIsEditingPrices] = useState(false);
  const [editMonthlyRent, setEditMonthlyRent] = useState<number>(0);
  const [editDepositAmount, setEditDepositAmount] = useState<number>(0);
  const [editDepositStatus, setEditDepositStatus] = useState<'Paid' | 'Unpaid' | 'Refunded' | 'Pending'>('Pending');
  const [editAdminFee, setEditAdminFee] = useState<number>(90);

  // Effect to sync states when selected tenant changes
  React.useEffect(() => {
    const selected = tenants.find(t => t.id === selectedTenantId);
    if (selected) {
      setAssignRoomNum(selected.roomNumber || '');
      setAssignBuilding('Seven Rocks');
      setAssignPropertyType(selected.propertyType || 'Standard Studio 33m2');
      setAssignPropertyLocation('Seven Rocks');
      setAssignStartDate(selected.contractStartDate || '2026-07-09');
      setAssignEndDate(selected.contractEndDate || '2027-01-09');
      if (!isEditingPrices) {
        setEditMonthlyRent(selected.monthlyRent || 0);
        setEditDepositAmount(selected.depositAmount || 0);
        setEditDepositStatus(selected.depositStatus || 'Pending');
        setEditAdminFee(selected.oneTimeAdminFee ?? 90);
      }
    }
  }, [selectedTenantId, tenants]);

  const handleSavePrices = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenant) return;

    const updated: Tenant = {
      ...selectedTenant,
      monthlyRent: editMonthlyRent,
      depositAmount: editDepositAmount,
      depositStatus: editDepositStatus,
      oneTimeAdminFee: editAdminFee,
    };

    try {
      await persistTenant(updated);
      setIsEditingPrices(false);
      showToast(`Lease rates for ${selectedTenant.name} updated: Rent €${editMonthlyRent.toFixed(2)}, Deposit €${editDepositAmount.toFixed(2)}.`, 'success');
      onAddActivity(
        'tenant',
        'Updated Lease Pricing',
        `Admin updated lease rates for ${selectedTenant.name}: Rent €${editMonthlyRent.toFixed(2)}/mo, Deposit €${editDepositAmount.toFixed(2)} (${editDepositStatus}), One-Time Admin Fee €${editAdminFee.toFixed(2)}.`
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to update lease pricing.', 'error');
    }
  };

  // Document Vault preview states
  const [activePreviewDoc, setActivePreviewDoc] = useState<{
    fileName: string;
    docType: 'id' | 'contract' | 'other';
    fileUrl?: string;       // preview URL (fl_inline for Cloudinary)
    downloadUrl?: string;   // download URL (fl_attachment for Cloudinary)
    fileType?: string;
    fileSize?: string;
    uploadedAt?: string;
  } | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [rotation, setRotation] = useState<number>(0);
  const [watermarkEnabled, setWatermarkEnabled] = useState<boolean>(true);
  const [showRejectionForm, setShowRejectionForm] = useState<boolean>(false);
  const [rejectionReason, setRejectionReason] = useState<string>('');

  // Helper to open document preview with clean defaults
  const openDocumentPreview = (
    fileName: string,
    docType: 'contract' | 'id' | 'other',
    fileUrl?: string,
    fileType?: string,
    fileSize?: string,
    uploadedAt?: string,
    downloadUrl?: string
  ) => {
    let resolvedFileUrl = fileUrl;
    let resolvedDownloadUrl = downloadUrl;

    // Automatically route direct Cloudinary URLs through the authenticated streaming proxy
    if (fileUrl && fileUrl.includes('cloudinary.com')) {
      const safeName = encodeURIComponent(fileName);
      const encodedId = encodeURIComponent(fileUrl);
      resolvedFileUrl = `/api/docs/file?publicId=${encodedId}&name=${safeName}&mode=inline`;
      resolvedDownloadUrl = `/api/docs/file?publicId=${encodedId}&name=${safeName}&mode=attachment`;
    }

    setActivePreviewDoc({
      fileName,
      docType,
      fileUrl: resolvedFileUrl,
      downloadUrl: resolvedDownloadUrl,
      fileType,
      fileSize,
      uploadedAt
    });
    setZoomLevel(100);
    setRotation(0);
    setWatermarkEnabled(true);
    setShowRejectionForm(false);
    setRejectionReason('');
  };

  // --- Drag and Drop File Upload States ---
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingCheckIn, setIsUploadingCheckIn] = useState(false);
  const [isUploadingCheckOut, setIsUploadingCheckOut] = useState(false);
  const [selectedInspectionPhoto, setSelectedInspectionPhoto] = useState<string | null>(null);
  const [showCheckOutConfirmationModal, setShowCheckOutConfirmationModal] = useState(false);
  const [recentCheckOutPhotos, setRecentCheckOutPhotos] = useState<string[]>([]);
  const [pendingCheckOutTenant, setPendingCheckOutTenant] = useState<Tenant | null>(null);
  const [isConfirmingCheckOut, setIsConfirmingCheckOut] = useState(false);
  const [acknowledgeCheckoutOpenBalances, setAcknowledgeCheckoutOpenBalances] = useState(false);
  const [processingExtensionId, setProcessingExtensionId] = useState<string | null>(null);
  const [uploadDocType, setUploadDocType] = useState<'contract' | 'id' | 'other'>('contract');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const detailViewRef = useRef<HTMLDivElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (isUploading) return;
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      processUploadedFile(files[0]);
    }
  };

  const processUploadedFile = async (file: File) => {
    if (!selectedTenant) {
      showToast('Please select a resident record first before uploading documents.', 'warning');
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (uploadDocType === 'id' || isIdentityDocName(file.name)) {
        formData.append('category', 'identity');
      } else if (uploadDocType === 'contract') {
        formData.append('category', 'contract');
      } else {
        formData.append('category', 'compliance');
      }

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Upload failed' }));
        throw new Error(err.error || `Upload failed (Status ${res.status})`);
      }

      const result = await res.json();
      const fileUrl = result.url;
      const downloadUrl = result.downloadUrl || result.url;
      const originalName = result.name || file.name;
      const sizeStr = result.size || `${(file.size / 1024).toFixed(1)} KB`;
      const uploadDate = result.uploadedAt || getTodayIsoDate();

      if (uploadDocType === 'contract') {
        const updated: Tenant = {
          ...selectedTenant,
          contractFileName: originalName,
          contractUrl: fileUrl,
          contractDownloadUrl: downloadUrl,
          contractVerificationStatus: 'pending',
          contractRejectionReason: undefined,
          contractVerified: undefined
        };
        onUpdateTenant(updated);
        showToast(`Uploaded lease contract "${originalName}" successfully.`, 'success');
        onAddActivity(
          'tenant',
          'Uploaded Lease Contract',
          `Admin uploaded lease contract "${originalName}" (${sizeStr}) for resident ${selectedTenant.name}.`
        );
      } else if (uploadDocType === 'id') {
        const nowIso = new Date().toISOString();
        const updated: Tenant = {
          ...selectedTenant,
          idDocumentUrl: fileUrl,
          idDocumentDownloadUrl: downloadUrl,
          idUploadedAt: nowIso,
          idVerificationStatus: 'pending',
          idRejectionReason: undefined,
          idDocumentVerified: undefined,
          piiReviewed: false,
          piiReviewedAt: undefined,
          piiWipedAt: undefined,
          isPiiWiped: false
        };
        onUpdateTenant(updated);
        showToast(`Uploaded ID document "${originalName}" successfully.`, 'success');
        onAddActivity(
          'tenant',
          'Uploaded ID Document',
          `Admin uploaded ID document "${originalName}" (${sizeStr}) for resident ${selectedTenant.name}.`
        );
      } else {
        const nowIso = new Date().toISOString();
        const newDoc = {
          name: originalName,
          uploadedAt: uploadDate,
          uploadedAtIso: nowIso,
          size: sizeStr,
          url: fileUrl,
          downloadUrl,
          fileType: result.type || file.type
        };
        const currentDocs = selectedTenant.additionalDocs || [];
        const isIdentityUpload = isIdentityDocName(originalName);
        const updated: Tenant = {
          ...selectedTenant,
          additionalDocs: [...currentDocs, newDoc],
          ...(isIdentityUpload
            ? {
                idUploadedAt: nowIso,
                idVerificationStatus: 'pending' as const,
                piiReviewed: false,
                piiReviewedAt: undefined,
                piiWipedAt: undefined,
                isPiiWiped: false
              }
            : {})
        };
        onUpdateTenant(updated);
        showToast(`Uploaded compliance document "${originalName}" successfully.`, 'success');
        onAddActivity(
          'tenant',
          'Uploaded Compliance Document',
          `Admin uploaded additional document "${originalName}" (${sizeStr}) for resident ${selectedTenant.name}.`
        );
      }
    } catch (err: any) {
      console.error('File upload error:', err);
      showToast(`Upload failed: ${err.message || 'Server error'}`, 'error');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDeleteAdditionalDoc = (indexToDelete: number, docName?: string) => {
    if (!selectedTenant) return;
    const currentDocs = selectedTenant.additionalDocs || [];
    const targetDoc = currentDocs[indexToDelete];
    const name = docName || targetDoc?.name || 'document';
    const updated: Tenant = {
      ...selectedTenant,
      additionalDocs: currentDocs.filter((_, idx) => idx !== indexToDelete)
    };
    onUpdateTenant(updated);
    showToast(`Removed "${name}" from vault records.`, 'info');
    onAddActivity(
      'tenant',
      'Deleted Compliance Document',
      `Admin deleted additional document "${name}" from ${selectedTenant.name}'s profile.`
    );
  };

  const handleUploadInspectionPhoto = async (files: FileList | File[], type: 'checkIn' | 'checkOut') => {
    if (!selectedTenant) {
      showToast('Please select a resident record first.', 'warning');
      return;
    }

    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    if (type === 'checkIn') {
      setIsUploadingCheckIn(true);
    } else {
      setIsUploadingCheckOut(true);
    }

    try {
      const uploadedUrls: string[] = [];

      for (const file of fileArray) {
        if (!file.type.startsWith('image/')) {
          showToast(`"${file.name}" is not an image. Only photos are supported for inspections.`, 'warning');
          continue;
        }
        if (isIdentityDocName(file.name)) {
          showToast(`"${file.name}" appears to be an identity document. Please upload IDs/passports strictly in the Document Vault.`, 'warning');
          continue;
        }

        const formData = new FormData();
        formData.append('file', file);
        formData.append('category', type === 'checkIn' ? 'check-in' : 'check-out');

        const res = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({ error: 'Upload failed' }));
          throw new Error(err.error || `Upload failed with status ${res.status}`);
        }

        const result = await res.json();
        const photoUrl = result.url || result.cloudinaryUrl;
        if (photoUrl) {
          uploadedUrls.push(photoUrl);
        }
      }

      if (uploadedUrls.length > 0) {
        if (type === 'checkIn') {
          const existingCi = selectedTenant.checkInImages || [];
          const uniqueUrls = uploadedUrls.filter(url => !existingCi.includes(url));
          if (uniqueUrls.length === 0) {
            showToast('Selected photo(s) already exist in Check-In Photos.', 'info');
          } else {
            const updated: Tenant = {
              ...selectedTenant,
              checkInImages: [...existingCi, ...uniqueUrls],
            };
            onUpdateTenant(updated);
            showToast(`Uploaded ${uniqueUrls.length} check-in photo(s).`, 'success');
            onAddActivity('tenant', 'Uploaded Handover Photo', `Admin uploaded ${uniqueUrls.length} check-in photo(s) for ${selectedTenant.name}.`);
          }
        } else {
          const existingCi = selectedTenant.checkInImages || [];
          const existingCo = selectedTenant.checkOutImages || [];
          const uniqueCoUrls = uploadedUrls.filter(url => !existingCo.includes(url) && !existingCi.includes(url));
          if (uniqueCoUrls.length === 0) {
            showToast('Skipped duplicate photo(s) already present in check-in/check-out gallery.', 'warning');
          } else if (selectedTenant.status !== 'Checked-Out') {
            // Do not mutate resident checkOutImages or initiate check-out until staff confirms in the modal
            setRecentCheckOutPhotos(uniqueCoUrls);
            setPendingCheckOutTenant(selectedTenant);
            setAcknowledgeCheckoutOpenBalances(false);
            setShowCheckOutConfirmationModal(true);
          } else {
            const updated: Tenant = {
              ...selectedTenant,
              checkOutImages: [...existingCo, ...uniqueCoUrls],
            };
            onUpdateTenant(updated);
            showToast(`Uploaded ${uniqueCoUrls.length} check-out photo(s).`, 'success');
            onAddActivity('tenant', 'Uploaded Handover Photo', `Admin uploaded ${uniqueCoUrls.length} check-out photo(s) for ${selectedTenant.name}.`);
          }
        }
      }
    } catch (err: any) {
      console.error('Inspection photo upload error:', err);
      showToast(`Upload failed: ${err.message || 'Server error'}`, 'error');
    } finally {
      if (type === 'checkIn') {
        setIsUploadingCheckIn(false);
      } else {
        setIsUploadingCheckOut(false);
      }
    }
  };

  const handleConfirmCheckOutFromModal = async () => {
    if (!pendingCheckOutTenant) return;
    setIsConfirmingCheckOut(true);

    const todayStr = getTodayIsoDate();
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);

    try {
      let checkoutApiResult: any = null;
      try {
        const res = await fetch('/api/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenantId: pendingCheckOutTenant.id,
            checkoutDate: todayStr,
            notes: 'Check-out finalized following check-out inspection photo upload.',
            keysReturned: true,
            roomInspected: true,
            markDepartureApproved: true,
          }),
        });
        if (res.ok) {
          checkoutApiResult = await res.json();
        }
      } catch (e) {
        console.warn('API checkout call error:', e);
      }

      const purgeDate30Str = checkoutApiResult?.retention?.purgeDate30 || 
        new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      const currentChecklist = pendingCheckOutTenant.verificationChecklist || {
        rentReceived: { status: 'Pending' as const },
        securityDeposit: { status: (pendingCheckOutTenant.depositStatus === 'Paid' ? 'Approved' : 'Pending') as 'Approved' | 'Pending' },
        adminFee: { status: 'Pending' as const },
        finalDeparture: { status: 'Pending' as const },
      };
      const updatedChecklist: TenantVerificationChecklist = {
        ...(checkoutApiResult?.tenant?.verificationChecklist || {}),
        ...currentChecklist,
        finalDeparture: {
          status: 'Approved',
          approvedBy: 'Staff Admin',
          approvedAt: nowStr,
        },
      };

      const mergedCheckOutImages = Array.from(
        new Set([...(pendingCheckOutTenant.checkOutImages || []), ...recentCheckOutPhotos])
      );
      const existingHistory = Array.isArray(pendingCheckOutTenant.stayHistory) ? [...pendingCheckOutTenant.stayHistory] : [];
      const nextHistory = [
        ...existingHistory,
        {
          type: 'checkout',
          fromEnd: pendingCheckOutTenant.contractEndDate || undefined,
          toEnd: todayStr,
          roomNumber: pendingCheckOutTenant.roomNumber || undefined,
          updatedAt: new Date().toISOString(),
          updatedBy: 'Staff Admin',
          notes: `Checked out with ${recentCheckOutPhotos.length} inspection photo(s)`,
        },
      ];

      const updatedTenant: Tenant = {
        ...pendingCheckOutTenant,
        checkOutImages: mergedCheckOutImages,
        stayHistory: nextHistory,
        status: 'Checked-Out',
        checkedOutAt: todayStr,
        dataRetentionDays: 30,
        scheduledDataPurgeDate: purgeDate30Str,
        verificationChecklist: updatedChecklist,
      };

      await persistTenant(updatedTenant);
      if (!checkoutApiResult) {
        onAddActivity(
          'tenant',
          'Resident Checked Out',
          `Staff confirmed check-out for ${pendingCheckOutTenant.name} (${formatSuiteLabel(pendingCheckOutTenant.roomNumber)}) following upload of ${recentCheckOutPhotos.length} check-out inspection photo(s).`
        );
      }

      showToast(`Resident ${pendingCheckOutTenant.name} checked out successfully. Moved to Checked-Out.`, 'success');
      setFilterStatus('Checked-Out');
      setShowCheckOutConfirmationModal(false);
      setPendingCheckOutTenant(null);
      setRecentCheckOutPhotos([]);
      setAcknowledgeCheckoutOpenBalances(false);
    } catch (err: any) {
      console.error('Check-out confirmation failed:', err);
      showToast(`Check-out failed: ${err.message || 'Server error'}`, 'error');
    } finally {
      setIsConfirmingCheckOut(false);
    }
  };

  const handleCancelCheckOutModal = () => {
    setShowCheckOutConfirmationModal(false);
    showToast(`Check-out cancelled. ${pendingCheckOutTenant?.name || 'Resident'} remains Checked-In.`, 'info');
    setPendingCheckOutTenant(null);
    setRecentCheckOutPhotos([]);
    setAcknowledgeCheckoutOpenBalances(false);
  };

  const handleSelectTenant = (tenantId: string) => {
    setSelectedTenantId(tenantId);
    setTimeout(() => {
      if (window.innerWidth < 1280) {
        detailViewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
  };

  // Filter tenants by search term, status, and check-in / check-out calendar dates
  const filteredTenants = tenants.filter(t => {
    const q = (searchTerm || '').toLowerCase();
    const name = (t.name || '').toLowerCase();
    const id = (t.id || '').toLowerCase();
    const room = (t.roomNumber || '').toLowerCase();
    const bldg = (t.building || t.propertyLocation || '').toLowerCase();
    const matchesSearch = !q || name.includes(q) || id.includes(q) || room.includes(q) || bldg.includes(q);
    
    if (!matchesSearch) return false;
    if (filterStatus === 'Ended Leases') {
      if (!(t.status === 'Checked-In' && Boolean(t.contractEndDate) && t.contractEndDate < getTodayIsoDate())) {
        return false;
      }
    } else if (filterStatus !== 'All' && t.status !== filterStatus) {
      return false;
    }

    // Calendar Date Filtering (Check-in, Check-out, or Active Stay Period)
    if (dateFilterStart || dateFilterEnd) {
      const checkIn = t.contractStartDate ? String(t.contractStartDate).split('T')[0] : '';
      const checkOut = t.contractEndDate ? String(t.contractEndDate).split('T')[0] : '';

      if (dateFilterMode === 'checkin') {
        if (!checkIn) return false;
        if (dateFilterStart && checkIn < dateFilterStart) return false;
        if (dateFilterEnd && checkIn > dateFilterEnd) return false;
      } else if (dateFilterMode === 'checkout') {
        if (!checkOut) return false;
        if (dateFilterStart && checkOut < dateFilterStart) return false;
        if (dateFilterEnd && checkOut > dateFilterEnd) return false;
      } else if (dateFilterMode === 'staying') {
        // Resident is actively staying if stay period overlaps with selected filter range
        if (dateFilterStart && checkOut && checkOut < dateFilterStart) return false;
        if (dateFilterEnd && checkIn && checkIn > dateFilterEnd) return false;
      }
    }

    return true;
  });

  // Sort the filtered tenants based on active sortRules hierarchy
  const sortedAndFilteredTenants = [...filteredTenants].sort((a, b) => {
    const activeRules = sortRules.length > 0 ? sortRules : [{ column: 'name', direction: 'asc' } as const];
    for (const rule of activeRules) {
      let comp = 0;
      if (rule.column === 'name') {
        comp = a.name.localeCompare(b.name, 'de', { sensitivity: 'base' });
      } else if (rule.column === 'room') {
        const rA = a.roomNumber || '';
        const rB = b.roomNumber || '';
        comp = rA.localeCompare(rB, undefined, { numeric: true, sensitivity: 'base' });
      } else if (rule.column === 'status') {
        comp = a.status.localeCompare(b.status, undefined, { sensitivity: 'base' });
      }

      if (comp !== 0) {
        return rule.direction === 'asc' ? comp : -comp;
      }
    }
    return 0;
  });

  const selectedTenant = tenants.find(t => t.id === selectedTenantId);

  // Helper for deposit description
  const getDepositRuleText = (months: number) => {
    if (months < 6) return "Short-stay (1.5x Rent Deposit)";
    return "Standard long-stay (2x Rent Deposit)";
  };

  // Toggle Extra Person Surcharge
  const handleToggleExtraPerson = () => {
    if (!selectedTenant) return;
    const surcharge = settings?.pricingTiers?.extraPersonSurcharge ?? 100;

    const updated: Tenant = {
      ...selectedTenant,
      hasExtraPerson: !selectedTenant.hasExtraPerson,
      extraPersonName: !selectedTenant.hasExtraPerson ? 'Registered Co-occupant' : undefined
    };

    onUpdateTenant(updated);
    onAddActivity(
      'billing', 
      'Co-occupancy Surcharge Modified', 
      `${selectedTenant.name}: Surcharge of €${surcharge.toFixed(2)}/month ${!selectedTenant.hasExtraPerson ? 'ENABLED' : 'DISABLED'}.`
    );
  };

  const renderSortableHeader = (column: SortColumn, label: string) => {
    const ruleIndex = sortRules.findIndex(r => r.column === column);
    const rule = ruleIndex > -1 ? sortRules[ruleIndex] : null;
    
    return (
      <th 
        onClick={(e) => handleSortClick(column, e.shiftKey)}
        className="px-6 py-4 text-xs font-bold text-brand-stone uppercase tracking-wider cursor-pointer hover:bg-brand-surface/70 select-none group/header transition-colors"
        title={`Sort by ${label}. Hold Shift to add/toggle secondary sorting rules.`}
      >
        <div className="flex items-center space-x-1.5">
          <span>{label}</span>
          <span className="flex items-center space-x-0.5">
            {rule ? (
              <>
                {rule.direction === 'asc' ? (
                  <ArrowUp className="h-3 w-3 text-brand-primary font-bold" />
                ) : (
                  <ArrowDown className="h-3 w-3 text-brand-primary font-bold" />
                )}
                {sortRules.length > 1 && (
                  <span className="text-[9px] bg-brand-primary text-white rounded-full h-3.5 w-3.5 flex items-center justify-center font-bold font-mono">
                    {ruleIndex + 1}
                  </span>
                )}
              </>
            ) : (
              <ArrowUpDown className="h-3 w-3 text-brand-stone/40 group-hover/header:text-brand-stone/80 transition-colors" />
            )}
          </span>
        </div>
      </th>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {ToastElement}
      <DialogElement />
        
        {/* Pending Extension Requests Admin Review Section */}
        {extensionRequests && extensionRequests.length > 0 && (
          <div className="bg-white rounded-2xl border border-brand-border p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-brand-border pb-3">
              <div className="flex items-center space-x-2">
                <div className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                <h3 className="text-xs font-bold text-brand-dark uppercase tracking-wide flex items-center gap-1.5 font-sans">
                  <Sparkles className="h-4.5 w-4.5 text-brand-primary" />
                  <span>Stay Extension Requests</span>
                  <HelpTooltip
                    title="Stay Extension Approval Queue"
                    description="Review resident-submitted extension requests here. Approving updates Contract End date, lease duration, and Stay History immediately."
                    docId="staff-tenants"
                    context="staff"
                  />
                </h3>
              </div>
              <span className="px-2 py-0.5 bg-amber-50 text-amber-700 text-[10px] font-bold border border-amber-200 rounded-lg">
                {extensionRequests.filter(r => r.status === 'Pending').length} Pending Review
              </span>
            </div>

            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {extensionRequests.map((req) => (
                <div 
                  key={req.id} 
                  className={`p-4 rounded-xl border transition-all duration-500 ease-in-out ${
                    req.status === 'Pending' 
                      ? 'bg-amber-50/45 border-amber-200/80 shadow-xs' 
                      : req.status === 'Approved'
                      ? 'bg-emerald-50/25 border-emerald-100 shadow-sm scale-[1.01]'
                      : 'bg-slate-50/50 border-slate-200 opacity-80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 flex-wrap sm:flex-nowrap">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-brand-dark">{req.tenantName || 'Resident'}</span>
                        <span className="text-[10px] bg-white border border-brand-border text-brand-secondary px-1.5 py-0.5 rounded font-mono">
                          {formatSuiteLabel(req.roomNumber)} ({req.building || 'Seven Rocks'})
                        </span>
                      </div>
                      <p className="text-[10px] text-brand-secondary">
                        Current lease checkout: <span className="font-semibold font-mono text-brand-dark">{formatDisplayDate(req.currentEndDate)}</span> &rarr; Proposed checkout: <span className="font-semibold font-mono text-brand-primary">{formatDisplayDate(req.newEndDate)}</span>
                      </p>
                      <p className="text-[10px] text-brand-dark">
                        Requested stay addition: <span className="font-bold">+{req.requestedDurationMonths} Months</span>
                      </p>
                      {req.notes && (
                        <p className="text-[10px] text-brand-secondary italic mt-2 bg-white/60 p-2 rounded-lg border border-brand-border/40 leading-relaxed">
                          &ldquo;{req.notes}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end justify-between self-stretch shrink-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[9px] font-mono text-brand-stone">Submitted: {formatDisplayDate(req.requestDate)}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border transition-all duration-500 ease-in-out ${
                          req.status === 'Pending' 
                            ? 'bg-amber-100 text-amber-800 border-amber-200 animate-pulse' 
                            : req.status === 'Approved'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200 scale-105'
                            : 'bg-slate-100 text-slate-800 border-slate-200'
                        }`}>
                          {req.status}
                        </span>
                      </div>

                      {req.status === 'Pending' && (
                        <div className="flex items-center gap-2 mt-3 sm:mt-auto">
                          {onRejectExtensionRequest && (
                            <button
                              type="button"
                              disabled={processingExtensionId === req.id}
                              onClick={async () => {
                                const reason = await promptDialog("Decline Extension", "Enter rejection reason (optional):", "e.g., Suite not available");
                                if (reason !== null) {
                                  setProcessingExtensionId(req.id);
                                  try {
                                    await onRejectExtensionRequest(req.id, reason);
                                  } finally {
                                    setProcessingExtensionId(null);
                                  }
                                }
                              }}
                              className="px-2.5 py-1 text-[10px] font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Decline
                            </button>
                          )}
                          {onApproveExtensionRequest && (
                            <button
                              type="button"
                              disabled={processingExtensionId === req.id}
                              onClick={async () => {
                                setProcessingExtensionId(req.id);
                                try {
                                  const res = await onApproveExtensionRequest(req.id);
                                  if (res && res.success === false) {
                                    showToast(res.error || 'Could not approve extension request.', 'error');
                                  } else {
                                    showToast(`Approved stay extension for ${req.tenantName || 'resident'}.`, 'success');
                                  }
                                } finally {
                                  setProcessingExtensionId(null);
                                }
                              }}
                              className="px-2.5 py-1 text-[10px] font-bold text-white bg-brand-primary hover:bg-[#4E4E37] border border-brand-primary rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-xs disabled:opacity-50"
                            >
                              {processingExtensionId === req.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                              <span>{processingExtensionId === req.id ? 'Approving...' : 'Approve Stay'}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Table Filters & Control Header */}
        <div className="w-full bg-white p-4 rounded-2xl border border-brand-border flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center flex-wrap gap-2">
            {['All', 'Checked-In', 'Pending', 'Ended Leases', 'Checked-Out'].map((status) => {
              const endedCount = status === 'Ended Leases'
                ? tenants.filter(t => t.status === 'Checked-In' && Boolean(t.contractEndDate) && t.contractEndDate < getTodayIsoDate()).length
                : 0;
              return (
                <button
                  key={status}
                  onClick={() => setFilterStatus(status)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    filterStatus === status
                      ? 'bg-brand-primary text-white'
                      : 'bg-brand-surface text-brand-secondary hover:bg-[#E5E0D8] hover:text-brand-primary border border-brand-border'
                  }`}
                >
                  <span>{status}</span>
                  {status === 'Ended Leases' && endedCount > 0 && (
                    <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                      filterStatus === status ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700'
                    }`}>
                      {endedCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex items-center flex-wrap gap-2 shrink-0">
            {/* Calendar Filter Button */}
            <button 
              onClick={() => setShowCalendarFilter(!showCalendarFilter)}
              className={`px-4 py-2 border rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                showCalendarFilter || isDateFilterActive
                  ? 'bg-brand-primary text-white border-brand-primary hover:bg-[#4E4E37]' 
                  : 'bg-brand-surface text-brand-primary hover:bg-[#E5E0D8] border border-brand-border'
              }`}
              title="Filter residents by Check-In, Check-Out, or Active Stay calendar dates"
            >
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              <span>
                {isDateFilterActive 
                  ? `${dateFilterMode === 'checkin' ? 'Check-In' : dateFilterMode === 'checkout' ? 'Check-Out' : 'Stay'}: ${dateFilterStart || 'Any'} → ${dateFilterEnd || 'Any'}`
                  : 'Calendar Filter'}
              </span>
              {isDateFilterActive && (
                <span className="ml-1 px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-mono font-bold">
                  {filteredTenants.length}
                </span>
              )}
            </button>
            <HelpTooltip
              title="Resident Directory Filters"
              description="Filter by stay status, Check-In/Check-Out date ranges, multi-column sorting, or click any row to inspect the Resident Vault and Handover Inventory."
              docId="staff-tenants"
              context="staff"
            />
            <button 
              onClick={() => setShowSortManager(!showSortManager)}
              className={`px-4 py-2 border rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                showSortManager || sortRules.length > 1
                  ? 'bg-brand-primary text-white border-brand-primary hover:bg-[#4E4E37]' 
                  : 'bg-brand-surface text-brand-primary hover:bg-[#E5E0D8] border border-brand-border'
              }`}
              title="Configure multi-column sorting rules"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span>Sort ({sortRules.length})</span>
            </button>
            <button 
              onClick={() => setShowExportModal(true)}
              className="px-4 py-2 bg-brand-surface hover:bg-[#E5E0D8] text-brand-primary border border-brand-border rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              title="Export resident list with timeline filter (Monthly, Custom, All-Time)"
            >
              <Download className="h-3.5 w-3.5 text-natural-orange shrink-0" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Multi-Column Sort Manager Panel */}
        {showSortManager && (
          <div className="bg-brand-surface border border-brand-border p-4 rounded-2xl space-y-3 animate-fade-in">
            <div className="flex items-center justify-between border-b border-brand-border pb-2">
              <div>
                <h5 className="text-xs font-bold text-brand-dark uppercase tracking-wider font-sans">Multi-Column Sort Manager</h5>
                <p className="text-[10px] text-brand-stone mt-0.5">Specify a sequence of sorting rules to organize large rosters. Rules are applied in priority order.</p>
              </div>
              <button 
                onClick={() => setShowSortManager(false)}
                className="text-brand-stone hover:text-brand-primary p-1 rounded-md hover:bg-white border border-transparent hover:border-brand-border transition-all cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* List of active sort rules */}
            <div className="space-y-2">
              {sortRules.map((rule, index) => {
                return (
                  <div key={rule.column} className="flex flex-wrap items-center gap-2 bg-white p-2 border border-brand-border rounded-lg text-xs">
                    <span className="font-semibold text-brand-stone text-[10px] uppercase w-20">
                      {index === 0 ? 'Primary' : index === 1 ? 'Secondary' : 'Tertiary'} Sort:
                    </span>
                    
                    {/* Column select */}
                    <select
                      value={rule.column}
                      onChange={(e) => {
                        const newCol = e.target.value as SortColumn;
                        setSortRules(prev => {
                          const updated = [...prev];
                          // Swap columns if the column is already used elsewhere
                          const existingIdx = prev.findIndex(r => r.column === newCol);
                          if (existingIdx > -1) {
                            updated[existingIdx] = { column: rule.column, direction: prev[existingIdx].direction };
                          }
                          updated[index] = { column: newCol, direction: rule.direction };
                          return updated;
                        });
                      }}
                      className="px-2 py-1 border border-brand-border rounded bg-brand-surface font-semibold text-brand-primary outline-hidden cursor-pointer"
                    >
                      <option value="name">Tenant Name</option>
                      <option value="room">Suite / Room Number</option>
                      <option value="status">Lease Status</option>
                    </select>

                    {/* Direction toggle */}
                    <button
                      onClick={() => {
                        setSortRules(prev => {
                          const updated = [...prev];
                          updated[index] = { ...rule, direction: rule.direction === 'asc' ? 'desc' : 'asc' };
                          return updated;
                        });
                      }}
                      className="px-2.5 py-1 bg-brand-surface hover:bg-brand-bg text-brand-primary border border-brand-border rounded font-semibold flex items-center space-x-1 cursor-pointer transition-colors"
                    >
                      {rule.direction === 'asc' ? (
                        <>
                          <ArrowUp className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Ascending (A-Z, 1-9)</span>
                        </>
                      ) : (
                        <>
                          <ArrowDown className="h-3.5 w-3.5 text-natural-orange" />
                          <span>Descending (Z-A, 9-1)</span>
                        </>
                      )}
                    </button>

                    {/* Rule movement (reorder priority) */}
                    <div className="flex items-center space-x-1 sm:ml-auto">
                      <button
                        disabled={index === 0}
                        onClick={() => {
                          setSortRules(prev => {
                            const updated = [...prev];
                            const temp = updated[index - 1];
                            updated[index - 1] = updated[index];
                            updated[index] = temp;
                            return updated;
                          });
                        }}
                        className="p-1 border border-brand-border rounded bg-brand-surface text-brand-secondary hover:text-brand-primary disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed"
                        title="Increase priority"
                      >
                        <ChevronUp className="h-3 w-3" />
                      </button>
                      <button
                        disabled={index === sortRules.length - 1}
                        onClick={() => {
                          setSortRules(prev => {
                            const updated = [...prev];
                            const temp = updated[index + 1];
                            updated[index + 1] = updated[index];
                            updated[index] = temp;
                            return updated;
                          });
                        }}
                        className="p-1 border border-brand-border rounded bg-brand-surface text-brand-secondary hover:text-brand-primary disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed"
                        title="Decrease priority"
                      >
                        <ChevronDown className="h-3 w-3" />
                      </button>
                      
                      {/* Delete rule */}
                      <button
                        onClick={() => {
                          setSortRules(prev => prev.filter(r => r.column !== rule.column));
                        }}
                        className="p-1 text-red-600 hover:bg-red-50 hover:border-red-200 border border-transparent rounded ml-1 cursor-pointer"
                        title="Remove sorting level"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add new sort rule row */}
            <div className="flex items-center justify-between pt-1">
              {sortRules.length < 3 ? (
                <div className="flex items-center space-x-2">
                  <span className="text-[11px] text-brand-stone font-semibold">Add Sorting Level:</span>
                  {(['name', 'room', 'status'] as SortColumn[])
                    .filter(col => !sortRules.some(r => r.column === col))
                    .map(col => {
                      const label = col === 'name' ? 'Tenant Name' : col === 'room' ? 'Suite / Room' : 'Lease Status';
                      return (
                        <button
                          key={col}
                          onClick={() => {
                            setSortRules(prev => [...prev, { column: col, direction: 'asc' }]);
                          }}
                          className="px-2 py-1 bg-white hover:bg-brand-surface text-brand-primary border border-brand-border rounded text-[11px] font-bold flex items-center space-x-1 cursor-pointer transition-colors"
                        >
                          <Plus className="h-3 w-3" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                </div>
              ) : (
                <span className="text-[11px] text-brand-stone italic font-semibold">All columns included in sort hierarchy.</span>
              )}

              <button
                onClick={() => {
                  setSortRules([{ column: 'name', direction: 'asc' }]);
                }}
                className="text-[11px] font-bold text-brand-secondary hover:text-brand-primary underline cursor-pointer"
              >
                Reset Default Sort
              </button>
            </div>
            
            <p className="text-[10px] text-brand-stone italic mt-1 font-medium bg-white p-2 rounded border border-brand-border/40">
              💡 <strong>Pro-Tip:</strong> You can set a single sort by clicking any table header. Hold <strong>Shift</strong> while clicking table headers to add or toggle secondary sorting rules instantly!
            </p>
          </div>
        )}

        {/* Active Date Filter Pill Banner */}
        {isDateFilterActive && (
          <div className="bg-amber-50/80 border border-amber-200/90 rounded-2xl p-3 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 animate-fade-in shadow-2xs">
            <div className="flex items-center space-x-2.5">
              <span className="p-1.5 bg-amber-200/70 text-amber-900 rounded-lg shrink-0">
                <CalendarDays className="h-4 w-4" />
              </span>
              <div className="leading-tight">
                <span className="font-bold">
                  Active Calendar Filter: {dateFilterMode === 'checkin' ? 'Move-In / Check-In Date' : dateFilterMode === 'checkout' ? 'Move-Out / Check-Out Date' : 'Active Resident Stay Window'}
                </span>
                <div className="text-[11px] text-amber-800 font-medium mt-0.5">
                  Range: <span className="font-mono font-bold">{dateFilterStart || 'Beginning'}</span> &rarr; <span className="font-mono font-bold">{dateFilterEnd || 'Ongoing'}</span> &bull; Showing <strong className="font-bold text-amber-950">{sortedAndFilteredTenants.length}</strong> of <strong>{tenants.length}</strong> residents.
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button 
                onClick={() => setShowCalendarFilter(true)}
                className="px-2.5 py-1 bg-white hover:bg-amber-100/60 border border-amber-300 text-amber-900 text-[11px] font-bold rounded-lg cursor-pointer transition-colors"
              >
                Modify Dates
              </button>
              <button 
                onClick={handleClearDateFilter}
                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-1 shadow-2xs"
              >
                <X className="h-3 w-3" />
                <span>Clear Filter</span>
              </button>
            </div>
          </div>
        )}

        {/* Check-In / Check-Out Calendar Filter Panel */}
        {showCalendarFilter && (
          <div className="bg-white border-2 border-brand-primary/20 rounded-3xl p-5 shadow-brand space-y-5 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-brand-border/80 pb-3.5">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-brand-surface rounded-2xl text-brand-primary border border-brand-border shrink-0 shadow-xs">
                  <CalendarDays className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="font-serif font-bold text-brand-dark text-base">Check-In & Check-Out Calendar Filter</h4>
                  <p className="text-[11px] text-brand-secondary font-medium">Filter resident leaseholders by their Move-In (Check-In), Move-Out (Check-Out), or Active Stay dates.</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowCalendarFilter(false)}
                  className="p-1.5 rounded-xl text-brand-stone hover:text-brand-dark hover:bg-brand-surface border border-brand-border cursor-pointer transition-colors"
                  title="Close Calendar Filter"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Filter Mode Switcher */}
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">1. Select Filter Mode</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { mode: 'checkin' as const, label: 'Check-In Date', desc: 'Residents moving in within range', icon: '📥' },
                  { mode: 'checkout' as const, label: 'Check-Out Date', desc: 'Residents moving out within range', icon: '📤' },
                  { mode: 'staying' as const, label: 'Active Stay Period', desc: 'Residents staying during range', icon: '🗓️' },
                ].map((item) => (
                  <button
                    key={item.mode}
                    onClick={() => setDateFilterMode(item.mode)}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      dateFilterMode === item.mode
                        ? 'bg-brand-primary text-white border-brand-primary shadow-brand'
                        : 'bg-brand-surface text-brand-secondary hover:text-brand-dark hover:bg-[#E5E0D8]/60 border-brand-border'
                    }`}
                  >
                    <div className="flex items-center space-x-2">
                      <span className="text-sm">{item.icon}</span>
                      <span className="text-xs font-bold">{item.label}</span>
                    </div>
                    <p className={`text-[10px] mt-1 font-medium ${dateFilterMode === item.mode ? 'text-[#E5E0D8]/90' : 'text-brand-stone'}`}>
                      {item.desc}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Presets Row */}
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">2. Quick Presets</label>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'today' as const, label: 'Today' },
                  { id: 'this_month' as const, label: 'This Month' },
                  { id: 'next_month' as const, label: 'Next Month' },
                  { id: 'next_30' as const, label: 'Next 30 Days' },
                  { id: 'next_90' as const, label: 'Next 90 Days' },
                  { id: 'all' as const, label: 'Clear Dates (All)' },
                ].map(p => (
                  <button
                    key={p.id}
                    onClick={() => handleApplyPreset(p.id)}
                    className="px-3 py-1.5 bg-brand-surface hover:bg-brand-bg text-brand-dark hover:text-brand-primary border border-brand-border rounded-xl text-xs font-semibold cursor-pointer transition-colors shadow-2xs"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Main Calendar & Range Selector Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-1">
              
              {/* Left Side: Visual Interactive Month Calendar (7 cols) */}
              <div className="lg:col-span-7 bg-brand-surface/40 p-4 rounded-2xl border border-brand-border/80 space-y-3">
                {/* Month Navigation */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={handlePrevCalMonth}
                      className="p-1.5 rounded-lg bg-white border border-brand-border text-brand-dark hover:bg-brand-surface cursor-pointer shadow-2xs"
                      title="Previous Month"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="font-serif font-bold text-sm text-brand-dark tracking-tight min-w-[130px] text-center">
                      {MONTH_NAMES[calFilterMonth]} {calFilterYear}
                    </span>
                    <button
                      onClick={handleNextCalMonth}
                      className="p-1.5 rounded-lg bg-white border border-brand-border text-brand-dark hover:bg-brand-surface cursor-pointer shadow-2xs"
                      title="Next Month"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center space-x-1.5">
                    <button
                      onClick={() => {
                        const now = new Date();
                        setCalFilterYear(now.getFullYear());
                        setCalFilterMonth(now.getMonth());
                      }}
                      className="px-2.5 py-1 text-[10px] font-bold bg-white hover:bg-brand-surface border border-brand-border text-brand-secondary rounded-lg cursor-pointer transition-colors"
                    >
                      Jump to Today
                    </button>
                  </div>
                </div>

                {/* Days of Week Header */}
                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-brand-stone uppercase tracking-wider">
                  <div>Mon</div>
                  <div>Tue</div>
                  <div>Wed</div>
                  <div>Thu</div>
                  <div>Fri</div>
                  <div>Sat</div>
                  <div>Sun</div>
                </div>

                {/* Calendar Grid Days */}
                <div className="grid grid-cols-7 gap-1">
                  {calendarCells.map((cell, idx) => {
                    const events = calendarDayEvents.get(cell.dateStr);
                    const checkInCount = events?.checkIns.length || 0;
                    const checkOutCount = events?.checkOuts.length || 0;

                    const isSelected = isDateFilterActive && (
                      (dateFilterStart && dateFilterEnd && cell.dateStr >= dateFilterStart && cell.dateStr <= dateFilterEnd) ||
                      (cell.dateStr === dateFilterStart || cell.dateStr === dateFilterEnd)
                    );

                    const isBoundary = cell.dateStr === dateFilterStart || cell.dateStr === dateFilterEnd;

                    return (
                      <button
                        key={`${cell.dateStr}-${idx}`}
                        type="button"
                        onClick={() => handleCalendarDayClick(cell.dateStr)}
                        className={`min-h-[52px] p-1 rounded-xl flex flex-col justify-between items-center text-xs transition-all relative border cursor-pointer ${
                          !cell.isCurrentMonth ? 'opacity-35 bg-transparent border-transparent' : 'bg-white'
                        } ${
                          isBoundary
                            ? 'bg-brand-primary text-white border-brand-primary font-bold shadow-xs scale-102 z-10'
                            : isSelected
                            ? 'bg-brand-primary/10 text-brand-primary border-brand-primary/40 font-semibold'
                            : cell.isCurrentMonth
                            ? 'border-brand-border/60 hover:border-brand-primary hover:bg-brand-surface/70 text-brand-dark'
                            : 'border-transparent'
                        }`}
                        title={`${cell.dateStr} — ${checkInCount} Check-In(s), ${checkOutCount} Check-Out(s). Click to filter.`}
                      >
                        <span className={`text-[11px] font-mono leading-none ${isBoundary ? 'text-white font-bold' : ''}`}>
                          {cell.dayNum}
                        </span>

                        {/* Movement Badges */}
                        <div className="flex flex-col gap-0.5 w-full items-center">
                          {checkInCount > 0 && (
                            <span className={`px-1 py-0.2 rounded text-[8px] font-bold leading-tight truncate max-w-full ${
                              isBoundary ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'
                            }`}>
                              📥 {checkInCount} in
                            </span>
                          )}
                          {checkOutCount > 0 && (
                            <span className={`px-1 py-0.2 rounded text-[8px] font-bold leading-tight truncate max-w-full ${
                              isBoundary ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-900'
                            }`}>
                              📤 {checkOutCount} out
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Calendar Grid Legend */}
                <div className="flex flex-wrap items-center justify-between text-[10px] text-brand-stone pt-2 border-t border-brand-border/60">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1 font-medium">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      <span>Check-In</span>
                    </span>
                    <span className="flex items-center gap-1 font-medium">
                      <span className="h-2 w-2 rounded-full bg-amber-500" />
                      <span>Check-Out</span>
                    </span>
                    <span className="flex items-center gap-1 font-medium">
                      <span className="h-2 w-2 rounded-full bg-brand-primary" />
                      <span>Selected Range</span>
                    </span>
                  </div>
                  <span className="italic">Click a date to select start, click another for range.</span>
                </div>
              </div>

              {/* Right Side: Manual Range Inputs & Matching Preview (5 cols) */}
              <div className="lg:col-span-5 flex flex-col justify-between space-y-4 bg-brand-surface/30 p-4 rounded-2xl border border-brand-border/80">
                <div className="space-y-3.5">
                  <h5 className="text-xs font-bold text-brand-dark uppercase tracking-wider font-sans border-b border-brand-border pb-1.5 flex items-center justify-between">
                    <span>Date Range Parameters</span>
                    {isDateFilterActive && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-primary text-white">
                        Active Filter
                      </span>
                    )}
                  </h5>

                  {/* Start & End Date Inputs */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">From Date</label>
                      <input
                        type="date"
                        value={dateFilterStart}
                        onChange={(e) => {
                          setDateFilterStart(e.target.value);
                          if (e.target.value) {
                            const [y, m] = e.target.value.split('-');
                            setCalFilterYear(parseInt(y));
                            setCalFilterMonth(parseInt(m) - 1);
                          }
                        }}
                        className="w-full bg-white border border-brand-border rounded-xl p-2 text-xs font-semibold text-brand-dark focus:outline-none focus:border-brand-primary font-mono shadow-2xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">To Date</label>
                      <input
                        type="date"
                        value={dateFilterEnd}
                        onChange={(e) => {
                          setDateFilterEnd(e.target.value);
                          if (e.target.value) {
                            const [y, m] = e.target.value.split('-');
                            setCalFilterYear(parseInt(y));
                            setCalFilterMonth(parseInt(m) - 1);
                          }
                        }}
                        className="w-full bg-white border border-brand-border rounded-xl p-2 text-xs font-semibold text-brand-dark focus:outline-none focus:border-brand-primary font-mono shadow-2xs"
                      />
                    </div>
                  </div>

                  {/* Matching Residents Preview Counter */}
                  <div className="p-3 bg-white rounded-xl border border-brand-border space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-brand-dark">Matching Directory Count:</span>
                      <span className="font-mono font-bold text-brand-primary text-sm px-2 py-0.5 rounded-lg bg-brand-surface border border-brand-border">
                        {filteredTenants.length} / {tenants.length}
                      </span>
                    </div>

                    <div className="max-h-[160px] overflow-y-auto space-y-1.5 pr-1 divide-y divide-brand-border/40">
                      {filteredTenants.length === 0 ? (
                        <p className="text-[11px] text-brand-stone italic py-2 text-center">
                          No residents match the selected date parameters.
                        </p>
                      ) : (
                        filteredTenants.map(t => (
                          <div key={t.id} className="pt-1.5 first:pt-0 flex items-center justify-between text-[11px]">
                            <div className="truncate mr-2">
                              <span className="font-bold text-brand-dark block truncate">{t.name}</span>
                              <span className="text-[10px] text-brand-stone truncate">Unit {t.roomNumber} &bull; {t.building}</span>
                            </div>
                            <div className="text-right text-[10px] font-mono shrink-0">
                              <span className="text-emerald-700 font-bold block">{t.contractStartDate}</span>
                              <span className="text-amber-700 font-semibold block">&rarr; {t.contractEndDate}</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Footer Controls */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-brand-border">
                  <button
                    type="button"
                    onClick={handleClearDateFilter}
                    disabled={!isDateFilterActive}
                    className="px-3 py-2 bg-white hover:bg-brand-bg text-brand-secondary border border-brand-border rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Reset Filter
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCalendarFilter(false)}
                    className="px-4 py-2 bg-brand-primary hover:bg-[#4E4E37] text-white rounded-xl text-xs font-bold transition-all shadow-brand cursor-pointer flex items-center space-x-1.5"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Apply & Close</span>
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* Main Grid Layout: Left Table (col-span-2) & Right Detail Drawer (col-span-1) */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
          {/* Left Column (Data Table) */}
          <div className="xl:col-span-2 space-y-4">
            {/* Directory Table */}
            <div className="bg-white rounded-2xl border border-brand-border overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-brand-surface border-b border-brand-border">
                  {renderSortableHeader('name', 'Tenant')}
                  {renderSortableHeader('room', 'Suite / Building')}
                  {renderSortableHeader('status', 'Status')}
                  <th className="px-6 py-4 text-xs font-bold text-brand-stone uppercase tracking-wider">Lease Length</th>
                  <th className="px-6 py-4 text-right text-xs font-bold text-brand-stone uppercase tracking-wider">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {sortedAndFilteredTenants.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-12 text-brand-stone text-sm">
                      No residents found matching the filters.
                    </td>
                  </tr>
                ) : (
                  sortedAndFilteredTenants.map((t) => {
                    const isSelected = t.id === selectedTenantId;
                    const isExpanded = t.id === expandedTenantId;
                    return (
                      <React.Fragment key={t.id}>
                        <tr 
                          onClick={() => handleRowClick(t.id)}
                          className={`group hover:bg-brand-surface/40 cursor-pointer transition-colors ${
                            isSelected ? 'bg-brand-surface font-medium' : ''
                          }`}
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center space-x-3">
                              {/* Expand/Collapse Chevron Indicator */}
                              <div className="text-brand-stone hover:text-brand-primary transition-colors shrink-0">
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </div>
                              <div className={`h-9 w-9 shrink-0 aspect-square rounded-full flex items-center justify-center font-bold text-xs ${
                                isSelected 
                                  ? 'bg-brand-primary text-white' 
                                  : 'bg-brand-surface text-brand-primary border border-brand-border group-hover:bg-[#E5E0D8]'
                              }`}>
                                {t.name.split(' ').map((n: string) => n[0]).join('')}
                              </div>
                              <div>
                                <p className="text-xs font-bold text-brand-dark">{t.name}</p>
                                <p className="text-[10px] text-brand-stone font-mono font-semibold">{formatId(t.id)}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <p className="text-xs font-bold text-brand-dark">{formatSuiteLabel(t.roomNumber)}</p>
                            <p className="text-[10px] text-brand-secondary">{t.building}</p>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex flex-col items-start space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${
                                  t.status === 'Checked-In' 
                                    ? 'bg-brand-surface text-brand-primary border border-brand-border' 
                                    : t.status === 'Pending'
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                    : 'bg-brand-bg text-brand-secondary border border-brand-border'
                                }`}>
                                  {t.status}
                                </span>
                                {t.status === 'Checked-In' && t.contractEndDate && t.contractEndDate < getTodayIsoDate() && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                                    Ended Lease
                                  </span>
                                )}
                              </div>
                              {t.status === 'Checked-Out' && (
                                t.dataPurgedAt ? (
                                  <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-rose-50 text-rose-800 border border-rose-200 whitespace-nowrap">
                                    <Trash2 className="h-2.5 w-2.5 text-rose-600" />
                                    <span>Purged (TTL) ✅</span>
                                  </span>
                                ) : t.scheduledDataPurgeDate ? (
                                  <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-purple-50 text-purple-800 border border-purple-200 font-mono whitespace-nowrap" title={`Scheduled automated data purge on ${t.scheduledDataPurgeDate}`}>
                                    <Clock className="h-2.5 w-2.5 text-purple-600" />
                                    <span>TTL: {t.scheduledDataPurgeDate.split('T')[0]} ({t.dataRetentionDays || 30}d)</span>
                                  </span>
                                ) : null
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            {(() => {
                              const exactMonths = t.contractStartDate && t.contractEndDate
                                ? calculateLeaseMonths(t.contractStartDate, t.contractEndDate)
                                : t.contractLengthMonths;
                              return (
                                <div className="flex items-center space-x-1.5">
                                  <span className="text-xs font-semibold text-brand-dark font-mono">{exactMonths} months</span>
                                  <span className="text-[10px] text-brand-secondary font-medium">({exactMonths >= 6 ? '>=6m' : '<6m'})</span>
                                </div>
                              );
                            })()}
                          </td>
                          <td className="px-6 py-4 text-right">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRowClick(t.id);
                              }}
                              className={`px-3 py-1 text-xs font-bold rounded-lg border transition-colors ${
                                isSelected 
                                  ? 'bg-brand-primary text-white border-brand-primary' 
                                  : 'bg-white text-brand-secondary border-brand-border hover:bg-brand-bg'
                              }`}
                            >
                              View File
                            </button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-[#FAF9F6] border-t border-b border-brand-border/60">
                            <td colSpan={5} className="px-6 py-5">
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 animate-fade-in text-brand-dark">
                                
                                {/* Col 1: Resident Mini-Profile */}
                                <div className="space-y-4">
                                  <div className="flex items-center space-x-2 pb-2 border-b border-brand-border/60">
                                    <User className="h-4 w-4 text-brand-primary" />
                                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-brand-stone font-mono">Resident Profile</h4>
                                  </div>
                                  <div className="space-y-2.5 text-[11px]">
                                    <div className="flex items-center space-x-2 text-brand-dark">
                                      <Mail className="h-3.5 w-3.5 text-brand-stone shrink-0" />
                                      <span className="font-medium truncate" title={t.email}>{t.email}</span>
                                    </div>
                                    <div className="flex items-center space-x-2 text-brand-dark">
                                      <Phone className="h-3.5 w-3.5 text-brand-stone shrink-0" />
                                      <span className="font-medium">{t.phone}</span>
                                    </div>
                                    <div className="flex items-center space-x-2 text-brand-dark">
                                      <Calendar className="h-3.5 w-3.5 text-brand-stone shrink-0" />
                                      <span>Lease: <span className="font-mono font-bold text-brand-primary">{formatDisplayDate(t.contractStartDate)}</span> &rarr; <span className="font-mono font-bold text-brand-primary">{formatDisplayDate(t.contractEndDate)}</span></span>
                                    </div>
                                    <div className="flex items-center space-x-2 text-brand-dark">
                                      <Euro className="h-3.5 w-3.5 text-brand-stone shrink-0" />
                                      <span>Monthly Rent: <span className="font-bold">€{t.monthlyRent}</span></span>
                                    </div>
                                    <div className="flex items-center space-x-2 text-brand-dark">
                                      <ShieldCheck className="h-3.5 w-3.5 text-brand-stone shrink-0" />
                                      <span>Security Deposit: <span className="font-bold">€{t.depositAmount}</span> 
                                        <span className={`ml-1.5 px-2 py-0.5 rounded font-mono text-[9px] font-bold ${
                                          t.depositStatus === 'Paid' 
                                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                                            : t.depositStatus === 'Pending' || t.depositStatus === 'Unpaid'
                                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                            : 'bg-slate-50 text-slate-700 border border-slate-200'
                                        }`}>{t.depositStatus}</span>
                                      </span>
                                    </div>
                                    {t.activeAddOns && t.activeAddOns.length > 0 && (
                                      <div className="pt-2 border-t border-brand-border/40">
                                        <span className="text-[10px] font-bold text-brand-stone block mb-1 font-mono uppercase tracking-wider">Active Add-on Services:</span>
                                        <div className="flex flex-wrap gap-1">
                                          {t.activeAddOns.map(addon => (
                                            <span key={addon} className="px-1.5 py-0.5 bg-brand-surface border border-brand-border text-brand-secondary rounded text-[9px] font-semibold">
                                              {addon}
                                            </span>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                    {t.status === 'Checked-Out' && (
                                      <div className="pt-2 border-t border-brand-border/40 space-y-1">
                                        <span className="text-[10px] font-bold text-brand-stone block font-mono uppercase tracking-wider">Post-Checkout Retention &amp; TTL:</span>
                                        <div className="text-[11px] space-y-0.5">
                                          <p className="text-brand-dark">
                                            Retention: <strong className="text-brand-primary">{t.dataPurgedAt ? 'Purged (TTL Applied)' : `${t.dataRetentionDays || 30} Days`}</strong>
                                          </p>
                                          {t.scheduledDataPurgeDate && !t.dataPurgedAt && (
                                            <p className="text-brand-stone font-mono text-[10px]">
                                              Scheduled Wipe: <span className="font-semibold text-brand-dark">{t.scheduledDataPurgeDate.split('T')[0]}</span>
                                            </p>
                                          )}
                                          {t.dataPurgedAt && (
                                            <p className="text-rose-700 font-mono text-[10px]">
                                              Wiped on: {new Date(t.dataPurgedAt).toLocaleDateString()}
                                            </p>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Col 2: Uploaded Documents & Filelist */}
                                <div className="space-y-4">
                                  <div className="flex items-center justify-between pb-2 border-b border-brand-border/60">
                                    <div className="flex items-center space-x-2">
                                      <Paperclip className="h-4 w-4 text-brand-primary" />
                                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-brand-stone font-mono">Uploaded Documents</h4>
                                    </div>
                                    <span className="text-[9px] font-bold bg-brand-surface border border-brand-border text-brand-secondary px-2 py-0.5 rounded-full font-mono">
                                      {(t.idDocumentUrl && t.idDocumentUrl !== '' ? 1 : 0) + (t.contractFileName || t.contractUrl ? 1 : 0) + (t.additionalDocs?.length || 0)} files
                                    </span>
                                  </div>
                                  <div className="space-y-2">
                                    {/* Government ID */}
                                    <div className="p-2.5 bg-white border border-brand-border/50 rounded-xl flex items-center justify-between text-[11px]">
                                      <div className="min-w-0 pr-2">
                                        <p className="text-[9px] font-bold text-brand-stone uppercase">Government ID / Passport</p>
                                        <p className="font-bold text-brand-dark truncate">
                                          {t.idDocumentUrl === PII_WIPED_LABEL || t.isPiiWiped
                                            ? 'ID Scan Purged (48h Policy)'
                                            : (extractDocumentFileName(t.idDocumentUrl) || 'No ID on file')}
                                        </p>
                                        <span className={`text-[9px] font-bold ${
                                          t.idVerificationStatus === 'reviewed' || t.idDocumentVerified === true || t.isPiiWiped || t.idDocumentUrl === PII_WIPED_LABEL
                                            ? 'text-emerald-700' 
                                            : !t.idDocumentUrl
                                            ? 'text-brand-stone'
                                            : t.idVerificationStatus === 'rejected'
                                            ? 'text-rose-700' 
                                            : 'text-amber-700'
                                        }`}>
                                          {t.idVerificationStatus === 'reviewed' || t.idDocumentVerified === true || t.isPiiWiped || t.idDocumentUrl === PII_WIPED_LABEL
                                            ? 'Reviewed ✅'
                                            : !t.idDocumentUrl
                                            ? 'Awaiting Upload'
                                            : t.idVerificationStatus === 'rejected'
                                            ? `Rejected ❌${t.idRejectionReason ? ` — ${t.idRejectionReason}` : ''}` 
                                            : 'Awaiting Review (48h Window)'}
                                        </span>
                                      </div>
                                      {t.idDocumentUrl && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleSelectTenant(t.id);
                                            openDocumentPreview(
                                              extractDocumentFileName(t.idDocumentUrl) || 'Government_ID',
                                              'id',
                                              t.idDocumentUrl,
                                              undefined,
                                              undefined,
                                              undefined,
                                              t.idDocumentDownloadUrl
                                            );
                                          }}
                                          className="px-2 py-1 bg-brand-surface hover:bg-brand-bg border border-brand-border text-brand-secondary rounded text-[10px] font-bold cursor-pointer shrink-0"
                                        >
                                          Inspect
                                        </button>
                                      )}
                                    </div>

                                    {/* Lease Contract */}
                                    <div className="p-2.5 bg-white border border-brand-border/50 rounded-xl flex items-center justify-between text-[11px]">
                                      <div className="min-w-0 pr-2">
                                        <p className="text-[9px] font-bold text-brand-stone uppercase">Lease Contract</p>
                                        <p className="font-bold text-brand-dark truncate">
                                          {t.contractFileName || (t.contractUrl ? 'Lease_Agreement.pdf' : 'No contract on file')}
                                        </p>
                                        <span className={`text-[9px] font-bold ${
                                          t.contractVerified === true
                                            ? 'text-emerald-700' 
                                            : t.contractVerificationStatus === 'rejected' || Boolean(t.contractRejectionReason)
                                            ? 'text-rose-700'
                                            : t.contractFileName || t.contractUrl
                                            ? 'text-amber-700'
                                            : 'text-brand-stone'
                                        }`}>
                                          {t.contractVerified === true
                                            ? 'Signed & Countersigned' 
                                            : t.contractVerificationStatus === 'rejected' || Boolean(t.contractRejectionReason)
                                            ? `Rejected ❌${t.contractRejectionReason ? ` — ${t.contractRejectionReason}` : ''}`
                                            : t.contractFileName || t.contractUrl
                                            ? 'Awaiting Review'
                                            : 'Not generated / No contract'}
                                        </span>
                                      </div>
                                      {(t.contractFileName || t.contractUrl) && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleSelectTenant(t.id);
                                            openDocumentPreview(
                                              t.contractFileName || 'lease_agreement.pdf',
                                              'contract',
                                              t.contractUrl,
                                              undefined,
                                              undefined,
                                              undefined,
                                              t.contractDownloadUrl
                                            );
                                          }}
                                          className="px-2 py-1 bg-brand-surface hover:bg-brand-bg border border-brand-border text-brand-secondary rounded text-[10px] font-bold cursor-pointer shrink-0"
                                        >
                                          Inspect
                                        </button>
                                      )}
                                    </div>

                                    {/* Additional Compliance Documents */}
                                    {t.additionalDocs && t.additionalDocs.length > 0 ? (
                                      t.additionalDocs.map((doc, idx) => (
                                        <div key={idx} className="p-2.5 bg-white border border-brand-border/50 rounded-xl flex items-center justify-between text-[11px]">
                                          <div className="min-w-0 pr-2">
                                            <p className="text-[9px] font-bold text-brand-stone uppercase">Compliance Document</p>
                                            <p className="font-bold text-brand-dark truncate" title={doc.name}>{doc.name}</p>
                                            <p className="text-[9px] text-brand-stone font-mono">{doc.uploadedAt} {doc.size ? `• ${doc.size}` : ''}</p>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleSelectTenant(t.id);
                                              openDocumentPreview(
                                                doc.name,
                                                'other',
                                                doc.url,
                                                doc.fileType,
                                                doc.size,
                                                doc.uploadedAt,
                                                doc.downloadUrl
                                              );
                                            }}
                                            className="px-2 py-1 bg-brand-surface hover:bg-brand-bg border border-brand-border text-brand-secondary rounded text-[10px] font-bold cursor-pointer shrink-0"
                                          >
                                            Inspect
                                          </button>
                                        </div>
                                      ))
                                    ) : (
                                      <div className="p-2 bg-white/60 border border-dashed border-brand-border/60 rounded-xl text-center">
                                        <p className="text-[10px] text-brand-stone italic">No additional files uploaded.</p>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Col 3: Recent Invoice History */}
                                <div className="space-y-4">
                                  <div className="flex items-center space-x-2 pb-2 border-b border-brand-border/60">
                                    <FileText className="h-4 w-4 text-brand-primary" />
                                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-brand-stone font-mono">Invoice History</h4>
                                  </div>
                                  <div className="space-y-2">
                                    {invoices.filter(inv => inv.tenantId === t.id).length === 0 ? (
                                      <p className="text-[11px] text-brand-stone italic py-2">No invoices issued yet.</p>
                                    ) : (
                                      invoices
                                        .filter(inv => inv.tenantId === t.id)
                                        .slice(0, 3)
                                        .map(inv => (
                                          <div key={inv.id} className="p-2.5 bg-white border border-brand-border/50 rounded-xl flex items-center justify-between text-[11px]">
                                            <div className="space-y-0.5">
                                              <p className="font-bold text-brand-dark font-mono">{resolveInvoiceDisplayNumber(inv)}</p>
                                              <p className="text-[10px] text-brand-stone font-mono">{inv.dueDate}</p>
                                            </div>
                                            <div className="text-right space-y-1">
                                              <p className="font-bold text-brand-dark">€{inv.totalAmount.toFixed(2)}</p>
                                              <span className={`inline-block px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                                                inv.status === 'Paid'
                                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                  : inv.status === 'Pending'
                                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                                              }`}>
                                                {inv.status}
                                              </span>
                                            </div>
                                          </div>
                                        ))
                                    )}
                                  </div>
                                </div>

                                {/* Col 4: Active Support Tickets */}
                                <div className="space-y-4">
                                  <div className="flex items-center space-x-2 pb-2 border-b border-brand-border/60">
                                    <AlertTriangle className="h-4 w-4 text-brand-primary" />
                                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-brand-stone font-mono">Support Tickets</h4>
                                  </div>
                                  <div className="space-y-2">
                                    {tickets.filter(tick => tick.tenantId === t.id).length === 0 ? (
                                      <p className="text-[11px] text-brand-stone italic py-2">No active tickets.</p>
                                    ) : (
                                      tickets
                                        .filter(tick => tick.tenantId === t.id)
                                        .slice(0, 3)
                                        .map(tick => (
                                          <div key={tick.id} className="p-2.5 bg-white border border-brand-border/50 rounded-xl space-y-1.5 text-[11px]">
                                            <div className="flex items-start justify-between gap-1.5">
                                              <p className="font-bold text-brand-dark truncate max-w-[70%]" title={tick.subject}>{tick.subject}</p>
                                              <span className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-bold whitespace-nowrap ${
                                                tick.priority === 'High'
                                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                                  : tick.priority === 'Medium'
                                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                                  : 'bg-slate-50 text-slate-700 border border-slate-200'
                                              }`}>
                                                {tick.priority}
                                              </span>
                                            </div>
                                            <div className="flex items-center justify-between text-[9.5px] text-brand-stone">
                                              <span className="font-mono">{tick.category}</span>
                                              <span className={`font-semibold ${
                                                tick.status === 'Open'
                                                  ? 'text-rose-600'
                                                  : tick.status === 'In Progress'
                                                  ? 'text-amber-600'
                                                  : 'text-emerald-600'
                                              }`}>{tick.status}</span>
                                            </div>
                                          </div>
                                        ))
                                    )}
                                  </div>
                                </div>

                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right Column (Resident Detail Drawer/View) */}
      <div ref={detailViewRef} className="xl:col-span-1">
        {selectedTenant ? (
          <div className="bg-white rounded-2xl border border-brand-border p-6 shadow-xs space-y-6 sticky top-4">
            
            {/* Actions Block: Onboarding & Deletion */}
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => handleSendOnboardingLink(selectedTenant.id, selectedTenant.email, selectedTenant.name)}
                className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold rounded-xl text-xs flex items-center justify-center space-x-1.5 shadow-xs transition-all cursor-pointer group"
                title="Send onboarding invitation email to resident"
              >
                <Mail className="h-4 w-4 text-emerald-300 group-hover:scale-110 transition-transform" />
                <span>Send Onboarding Email</span>
              </button>
              {onDeleteTenant && (
                <button
                  type="button"
                  onClick={handleDeleteSelectedClient}
                  className="w-full py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-extrabold rounded-xl text-xs flex items-center justify-center space-x-1.5 transition-all cursor-pointer group"
                >
                  <Trash2 className="h-4 w-4 text-rose-600 group-hover:scale-110 transition-transform" />
                  <span>Delete Client</span>
                </button>
              )}
            </div>

            {/* 0. Assign Unit Alert & Form (ONLY for Pending Tenants) */}
            {selectedTenant.status === 'Pending' && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-3.5">
                <div className="flex items-start space-x-2.5">
                  <AlertCircle className="h-4.5 w-4.5 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <h5 className="text-xs font-bold text-amber-900 font-serif">Pending Suite Allocation</h5>
                    <p className="text-[10px] text-amber-800 leading-relaxed font-medium">
                      This resident is awaiting suite assignment to gain portal access and start checked-in Seven Rocks GmbH features.
                    </p>
                  </div>
                </div>

                <form onSubmit={(e) => {
                  e.preventDefault();
                  const normalizedRoom = normalizeRoomInput(assignRoomNum);
                  if (!normalizedRoom) {
                    showToast('Please enter a valid Room/Suite number.', 'error');
                    return;
                  }
                  if (!assignStartDate || !assignEndDate || assignEndDate <= assignStartDate) {
                    showToast('Check-out date must be after check-in date.', 'error');
                    return;
                  }

                  const exactLength = calculateLeaseMonths(assignStartDate, assignEndDate);
                  if (settings?.lockSingleUseTermsTo6Months && exactLength < 6) {
                    showToast(`Minimum 6-month lease lock is enabled in Settings (selected: ${exactLength} months).`, 'warning');
                    return;
                  }

                  const calculatedLengthInt = Math.max(1, Math.round(exactLength));
                  const effectiveMonthlyRent = selectedTenant.monthlyRent > 0
                    ? selectedTenant.monthlyRent
                    : getDefaultMonthlyRentForPropertyType(assignPropertyType);
                  const calculatedDeposit = FEATURES.automaticFinancialCalculations
                    ? effectiveMonthlyRent * (exactLength < 6 ? 1.5 : 2)
                    : (selectedTenant.depositAmount || 0);

                  const updated: Tenant = {
                    ...selectedTenant,
                    roomNumber: normalizedRoom,
                    building: 'Seven Rocks',
                    propertyType: assignPropertyType,
                    propertyLocation: 'Seven Rocks',
                    contractStartDate: assignStartDate,
                    contractEndDate: assignEndDate,
                    contractLengthMonths: calculatedLengthInt,
                    monthlyRent: effectiveMonthlyRent,
                    depositAmount: calculatedDeposit,
                    status: 'Checked-In'
                  };
                  onUpdateTenant(updated);
                  onAddActivity(
                    'tenant',
                    'Assigned Unit & Checked-In',
                    `Admin approved application & checked-in ${selectedTenant.name}. Assigned ${assignPropertyType} at Seven Rocks (${formatSuiteLabel(normalizedRoom)}) for dates ${assignStartDate} to ${assignEndDate} (${exactLength} months).`
                  );
                  showToast(`${formatSuiteLabel(normalizedRoom)} allocated to ${selectedTenant.name}! Move-In Escrow Invoice generated.`);
                  setAssignRoomNum('');
                }} className="space-y-3">
                  
                  {/* Property Type and Location (Flexible / Not pre-required) */}
                  <div className="grid grid-cols-2 gap-2 text-[10px]">
                    <div className="space-y-1">
                      <label className="block font-bold text-amber-900">Property Type (Optional)</label>
                      <select 
                        value={assignPropertyType} 
                        onChange={(e) => setAssignPropertyType(e.target.value)}
                        className="w-full bg-white border border-amber-200 rounded-lg p-1.5 text-[10px] font-semibold text-brand-dark focus:outline-none"
                      >
                        <option value="Small Studio 29m2">Small Studio 29m2</option>
                        <option value="Standard Studio 33m2">Standard Studio 33m2</option>
                        <option value="Large Studio 38m2">Large Studio 38m2</option>
                        <option value="1BR Suite 44m2">1BR Suite 44m2</option>
                        <option value="2BR Family Suite 64m2">2BR Family Suite 64m2</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="block font-bold text-amber-900">Property Location</label>
                      <input 
                        type="text" 
                        value="Seven Rocks"
                        readOnly
                        disabled
                        className="w-full bg-slate-100 border border-amber-200 rounded-lg p-1.5 text-[10px] font-semibold text-slate-500 cursor-not-allowed focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Dates Grid */}
                  <div className="grid grid-cols-2 gap-2 text-[10px]">
                    <div className="space-y-1">
                      <label className="block font-bold text-amber-900">Check-in Date *</label>
                      <input 
                        type="date" 
                        required
                        value={assignStartDate}
                        onChange={(e) => setAssignStartDate(e.target.value)}
                        className="w-full bg-white border border-amber-200 rounded-lg p-1.5 text-[10px] font-semibold text-brand-dark focus:outline-none font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block font-bold text-amber-900">Check-out Date *</label>
                      <input 
                        type="date" 
                        required
                        value={assignEndDate}
                        onChange={(e) => setAssignEndDate(e.target.value)}
                        className="w-full bg-white border border-amber-200 rounded-lg p-1.5 text-[10px] font-semibold text-brand-dark focus:outline-none font-mono"
                      />
                    </div>
                  </div>

                  {/* Room Number & Target Monthly Rent Indicator */}
                  <div className="grid grid-cols-2 gap-2 text-[10px]">
                    <div className="space-y-1 col-span-2">
                      <label className="block font-bold text-amber-900">Assign Suite / Room No. *</label>
                      <input 
                        type="text" 
                        required 
                        placeholder="e.g. Suite 312"
                        value={assignRoomNum}
                        onChange={(e) => setAssignRoomNum(e.target.value)}
                        className="w-full bg-white border border-amber-200 rounded-lg p-1.5 text-[10px] font-semibold text-brand-dark focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2 bg-amber-700 hover:bg-amber-800 text-[#F9F8F6] font-bold rounded-lg text-[10px] tracking-wide uppercase transition-all shadow-xs cursor-pointer mt-1"
                  >
                    Assign Unit & Approve Portal
                  </button>
                </form>
              </div>
            )}

            {/* Header: Name & Badges */}
            <div className="border-b border-brand-border pb-5 space-y-3">
              <div className="flex items-start justify-between">
                <div className="flex items-center space-x-3">
                  <div className="h-12 w-12 shrink-0 aspect-square bg-brand-surface border border-brand-border text-brand-primary font-extrabold text-sm rounded-full flex items-center justify-center">
                    {selectedTenant.name.split(' ').map(n => n[0]).join('')}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-brand-dark font-serif">{selectedTenant.name}</h4>
                    <p className="text-[11px] text-brand-stone font-mono">{selectedTenant.id}</p>
                  </div>
                </div>
                <div className="flex flex-col items-end space-y-1">
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border border-brand-border whitespace-nowrap shrink-0 ${
                    selectedTenant.status === 'Checked-In' 
                      ? 'bg-brand-surface text-brand-primary' 
                      : selectedTenant.status === 'Pending'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-brand-bg text-brand-secondary'
                  }`}>
                    {selectedTenant.status}
                  </span>
                  {selectedTenant.status === 'Checked-Out' && (
                    selectedTenant.dataPurgedAt ? (
                      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                        <Trash2 className="h-2.5 w-2.5 text-rose-600" />
                        <span>TTL: Purged ✅</span>
                      </span>
                    ) : selectedTenant.scheduledDataPurgeDate ? (
                      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-purple-50 text-purple-800 border border-purple-200 font-mono">
                        <Clock className="h-2.5 w-2.5 text-purple-600" />
                        <span>TTL: {selectedTenant.scheduledDataPurgeDate.split('T')[0]} ({selectedTenant.dataRetentionDays || 30}d)</span>
                      </span>
                    ) : null
                  )}
                </div>
              </div>

              {/* Primary Contact & Lease Details Display */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center space-x-2 text-xs text-brand-secondary">
                  <Mail className="h-3.5 w-3.5 text-brand-stone" />
                  <span className="font-medium">{selectedTenant.email}</span>
                </div>
                <div className="flex items-center space-x-2 text-xs text-brand-secondary">
                  <Phone className="h-3.5 w-3.5 text-brand-stone" />
                  <span className="font-medium font-mono">{selectedTenant.phone}</span>
                </div>
                <div className="flex items-center space-x-2 text-xs text-brand-secondary">
                  <MapPin className="h-3.5 w-3.5 text-brand-stone" />
                  <span className="font-semibold text-brand-dark">{selectedTenant.roomNumber ? formatSuiteLabel(selectedTenant.roomNumber) : 'No unit assigned'}</span>
                  <span className="text-[10px] text-brand-stone font-medium">
                    ({selectedTenant.propertyType || 'Standard Studio 33m2'} • {selectedTenant.propertyLocation || selectedTenant.building || 'Seven Rocks'})
                  </span>
                </div>
                <div className="flex items-center space-x-2 text-xs text-brand-secondary">
                  <Calendar className="h-3.5 w-3.5 text-brand-stone" />
                  <span className="font-semibold text-brand-dark">
                    {formatDisplayDate(selectedTenant.contractStartDate)} to {formatDisplayDate(selectedTenant.contractEndDate)}
                  </span>
                  <span className="text-[10px] text-brand-stone font-medium">
                    ({selectedTenant.contractStartDate && selectedTenant.contractEndDate ? calculateLeaseMonths(selectedTenant.contractStartDate, selectedTenant.contractEndDate) : selectedTenant.contractLengthMonths} mo)
                  </span>
                </div>
              </div>
            </div>

            {/* Stay History Timeline */}
            <div className="space-y-2.5 bg-brand-surface/20 p-4 rounded-2xl border border-brand-border">
              <div className="flex items-center justify-between">
                <h5 className="text-[10px] uppercase font-bold text-brand-stone tracking-wider">Stay & Extension History</h5>
                <span className="text-[9px] font-mono font-semibold text-brand-secondary">
                  {(selectedTenant.stayHistory?.length || 0) > 0 ? `${selectedTenant.stayHistory!.length} event(s)` : 'Initial Term'}
                </span>
              </div>
              {selectedTenant.stayHistory && selectedTenant.stayHistory.length > 0 ? (
                <div className="space-y-1.5 text-[11px]">
                  {selectedTenant.stayHistory.map((item, idx) => (
                    <div key={`stay-${idx}`} className="p-2 bg-white rounded-lg border border-brand-border/60 flex items-start justify-between gap-2">
                      <div>
                        <span className="font-bold text-brand-dark uppercase text-[9px] px-1.5 py-0.5 rounded bg-brand-surface border border-brand-border mr-1.5">
                          {item.type}
                        </span>
                        <span className="font-mono text-brand-primary font-semibold">
                          {item.fromEnd ? `${formatDisplayDate(item.fromEnd)} → ` : ''}{item.toEnd ? formatDisplayDate(item.toEnd) : '—'}
                        </span>
                        {item.notes && <p className="text-[10px] text-brand-secondary mt-0.5">{item.notes}</p>}
                      </div>
                      <span className="text-[9px] text-brand-stone font-mono shrink-0">
                        {item.updatedBy || 'Staff'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-brand-secondary">
                  Initial lease window: <span className="font-mono font-semibold">{formatDisplayDate(selectedTenant.contractStartDate)} → {formatDisplayDate(selectedTenant.contractEndDate)}</span>
                </p>
              )}
            </div>

            {/* Interactive Document & Contract Vault */}
            <div className="space-y-4 bg-brand-surface/30 p-4 rounded-2xl border border-brand-border">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <h5 className="text-[10px] uppercase font-bold text-brand-stone tracking-wider">Document & Contract Vault</h5>
                  <HelpTooltip
                    title="Document Vault & 48h ID Wipe"
                    description="Store lease agreements and inspect resident identity documents. Under Austrian GDPR policy, ID scans are auto-wiped within 48 hours of upload."
                    docId="staff-tenants"
                    context="staff"
                  />
                </div>
                <span className="text-[9px] font-bold bg-brand-primary text-[#F9F8F6] px-2.5 py-1 rounded-full font-mono whitespace-nowrap shrink-0">
                  {(selectedTenant.idDocumentUrl && selectedTenant.idDocumentUrl !== '' ? 1 : 0) + (selectedTenant.contractFileName || selectedTenant.contractUrl ? 1 : 0) + (selectedTenant.additionalDocs?.length || 0)} Documents
                </span>
              </div>

              {/* 1. List of Current Vault Files */}
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {/* ID Document */}
                <div className="p-3 bg-white border border-brand-border rounded-xl flex items-center justify-between shadow-2xs hover:shadow-xs transition-shadow">
                  <div className="flex items-center space-x-2.5 min-w-0">
                    {selectedTenant.idDocumentVerified === true || selectedTenant.idVerificationStatus === 'reviewed' || selectedTenant.isPiiWiped || selectedTenant.idDocumentUrl === PII_WIPED_LABEL ? (
                      <ShieldCheck className="h-4.5 w-4.5 text-brand-primary shrink-0" />
                    ) : selectedTenant.idDocumentUrl && selectedTenant.idVerificationStatus === 'rejected' ? (
                      <AlertTriangle className="h-4.5 w-4.5 text-rose-600 shrink-0" />
                    ) : selectedTenant.idDocumentUrl ? (
                      <Clock className="h-4.5 w-4.5 text-amber-500 shrink-0" />
                    ) : (
                      <AlertCircle className="h-4.5 w-4.5 text-brand-stone shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-brand-stone uppercase tracking-wider">Government ID / Passport</p>
                      <p className="text-xs font-semibold text-brand-dark truncate">
                        {selectedTenant.dataPurgedAt ? (
                          <span className="text-rose-700 font-medium">Passport / ID &amp; Financial Data Purged (TTL Policy)</span>
                        ) : selectedTenant.idDocumentUrl === PII_WIPED_LABEL || selectedTenant.isPiiWiped ? (
                          <span className="text-brand-dark font-medium">ID Scan Purged (48h Policy)</span>
                        ) : selectedTenant.idDocumentUrl ? (
                          extractDocumentFileName(selectedTenant.idDocumentUrl) || 'Government_ID'
                        ) : (
                          <span className="text-brand-stone italic font-normal">No ID document uploaded yet</span>
                        )}
                      </p>
                      {selectedTenant.idDocumentUrl ? (
                        selectedTenant.dataPurgedAt ? (
                          <p className="text-[9px] text-rose-700 font-bold flex items-center gap-1">
                            <Trash2 className="h-3 w-3 text-rose-600" />
                            Purged via Post-Checkout TTL
                          </p>
                        ) : selectedTenant.idVerificationStatus === 'reviewed' || selectedTenant.idDocumentVerified === true || selectedTenant.isPiiWiped || selectedTenant.idDocumentUrl === PII_WIPED_LABEL ? (
                          <p className="text-[9px] text-emerald-700 font-bold flex items-center gap-1">
                            <Check className="h-3 w-3 text-emerald-600" />
                            Reviewed (Passport &amp; PII Wiped)
                          </p>
                        ) : selectedTenant.idVerificationStatus === 'rejected' ? (
                          <div className="space-y-0.5">
                            <p className="text-[9px] text-rose-700 font-bold flex items-center gap-1">
                              Rejected / Action Needed
                            </p>
                            {selectedTenant.idRejectionReason && (
                              <p className="text-[9px] text-rose-600 italic">{selectedTenant.idRejectionReason}</p>
                            )}
                          </div>
                        ) : (
                          <p className="text-[9px] text-amber-700 font-semibold flex items-center gap-1">
                            Awaiting Review (48h Auto-Wipe)
                          </p>
                        )
                      ) : (
                        <p className="text-[9px] text-brand-stone italic">Upload via selector below</p>
                      )}
                    </div>
                  </div>
                  {selectedTenant.idDocumentUrl && (
                    <button 
                      type="button"
                      onClick={() => {
                        openDocumentPreview(
                          extractDocumentFileName(selectedTenant.idDocumentUrl) || 'Government_ID',
                          'id',
                          selectedTenant.idDocumentUrl,
                          undefined,
                          undefined,
                          undefined,
                          selectedTenant.idDocumentDownloadUrl
                        );
                      }}
                      className="text-[10px] font-bold text-brand-secondary hover:text-brand-primary bg-brand-surface border border-brand-border px-2.5 py-1 rounded-lg transition-all cursor-pointer shrink-0"
                    >
                      Inspect
                    </button>
                  )}
                </div>

                {/* Lease Contract */}
                <div className="p-3 bg-white border border-brand-border rounded-xl flex items-center justify-between shadow-2xs hover:shadow-xs transition-shadow">
                  <div className="flex items-center space-x-2.5 min-w-0">
                    {selectedTenant.contractVerified === true ? (
                      <ShieldCheck className="h-4.5 w-4.5 text-brand-primary shrink-0" />
                    ) : (selectedTenant.contractFileName || selectedTenant.contractUrl) && (selectedTenant.contractVerificationStatus === 'rejected' || Boolean(selectedTenant.contractRejectionReason)) ? (
                      <AlertTriangle className="h-4.5 w-4.5 text-rose-600 shrink-0" />
                    ) : selectedTenant.contractFileName || selectedTenant.contractUrl ? (
                      <Clock className="h-4.5 w-4.5 text-amber-500 shrink-0" />
                    ) : (
                      <FileText className="h-4.5 w-4.5 text-brand-stone shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-brand-stone uppercase tracking-wider">Lease Contract</p>
                      <p className="text-xs font-semibold text-brand-dark truncate">
                        {extractDocumentFileName(selectedTenant.contractFileName || selectedTenant.contractUrl) || (
                          <span className="text-brand-stone italic font-normal">No contract on file</span>
                        )}
                      </p>
                      {selectedTenant.contractFileName || selectedTenant.contractUrl ? (
                        selectedTenant.contractVerified === true ? (
                          <p className="text-[9px] text-brand-primary font-bold flex items-center gap-1">
                            Signed & Approved
                          </p>
                        ) : selectedTenant.contractVerificationStatus === 'rejected' || Boolean(selectedTenant.contractRejectionReason) ? (
                          <div className="space-y-0.5">
                            <p className="text-[9px] text-rose-700 font-bold flex items-center gap-1">
                              Signature Rejected
                            </p>
                            {selectedTenant.contractRejectionReason && (
                              <p className="text-[9px] text-rose-600 italic">{selectedTenant.contractRejectionReason}</p>
                            )}
                          </div>
                        ) : (
                          <p className="text-[9px] text-amber-700 font-semibold flex items-center gap-1">
                            Awaiting Review
                          </p>
                        )
                      ) : (
                        <p className="text-[9px] text-brand-stone font-medium">Awaiting upload or generation</p>
                      )}
                    </div>
                  </div>
                  {(selectedTenant.contractFileName || selectedTenant.contractUrl) && (
                    <button 
                      type="button"
                      onClick={() => {
                        openDocumentPreview(
                          selectedTenant.contractFileName || 'lease_agreement.pdf',
                          'contract',
                          selectedTenant.contractUrl,
                          undefined,
                          undefined,
                          undefined,
                          selectedTenant.contractDownloadUrl
                        );
                      }}
                      className="text-[10px] font-bold text-brand-secondary hover:text-brand-primary bg-brand-surface border border-brand-border px-2.5 py-1 rounded-lg transition-all cursor-pointer shrink-0"
                    >
                      Inspect
                    </button>
                  )}
                </div>

                {/* Additional Documents List */}
                {selectedTenant.additionalDocs && selectedTenant.additionalDocs.length > 0 ? (
                  selectedTenant.additionalDocs.map((doc, idx) => (
                    <div 
                      key={idx} 
                      className="p-3 bg-white border border-brand-border rounded-xl flex items-center justify-between shadow-2xs hover:shadow-xs transition-shadow animate-fade-in"
                    >
                      <div className="flex items-center space-x-2.5 min-w-0">
                        <Paperclip className="h-4.5 w-4.5 text-brand-primary shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold text-brand-stone uppercase tracking-wider">Additional Document</p>
                          <p className="text-xs font-semibold text-brand-dark truncate" title={doc.name}>
                            {doc.name}
                          </p>
                          <p className="text-[9px] text-brand-stone font-medium">
                            Uploaded on {doc.uploadedAt} {doc.size ? `• ${doc.size}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-1.5 shrink-0">
                        <button 
                          type="button"
                          onClick={() => {
                            openDocumentPreview(
                              doc.name,
                              'other',
                              doc.url,
                              doc.fileType,
                              doc.size,
                              doc.uploadedAt,
                              doc.downloadUrl
                            );
                          }}
                          className="text-[10px] font-bold text-brand-secondary hover:text-brand-primary bg-brand-surface border border-brand-border px-2 py-1 rounded-lg transition-all cursor-pointer"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAdditionalDoc(idx, doc.name)}
                          className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg border border-rose-100 transition-colors cursor-pointer"
                          title="Delete document"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-3 bg-white/70 border border-dashed border-brand-border rounded-xl text-center">
                    <p className="text-[11px] text-brand-stone italic">No additional compliance files uploaded yet.</p>
                  </div>
                )}
              </div>

              {/* 2. Drag & Drop Upload Zone */}
              <div className="pt-3 border-t border-brand-border/60 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">
                    Upload & Associate New Files
                  </label>
                  <span className="text-[9px] font-extrabold text-brand-stone uppercase">
                    Target: <span className="text-brand-primary">{uploadDocType === 'contract' ? 'Lease Contract' : uploadDocType === 'id' ? 'Govt ID' : 'Other Doc'}</span>
                  </span>
                </div>

                {/* Association Selector Pills */}
                <div className="grid grid-cols-3 gap-1 bg-white p-1 rounded-xl border border-brand-border/60">
                  <button
                    type="button"
                    onClick={() => setUploadDocType('contract')}
                    className={`py-1 text-[10px] font-bold rounded-lg transition-all ${
                      uploadDocType === 'contract'
                        ? 'bg-brand-primary text-white shadow-xs'
                        : 'text-brand-secondary hover:bg-brand-surface'
                    }`}
                  >
                    Contract
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadDocType('id')}
                    className={`py-1 text-[10px] font-bold rounded-lg transition-all ${
                      uploadDocType === 'id'
                        ? 'bg-brand-primary text-white shadow-xs'
                        : 'text-brand-secondary hover:bg-brand-surface'
                    }`}
                  >
                    Govt ID
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadDocType('other')}
                    className={`py-1 text-[10px] font-bold rounded-lg transition-all ${
                      uploadDocType === 'other'
                        ? 'bg-brand-primary text-white shadow-xs'
                        : 'text-brand-secondary hover:bg-brand-surface'
                    }`}
                  >
                    Other Doc
                  </button>
                </div>

                {/* Interactive Drag & Drop Box */}
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => {
                    if (!isUploading) {
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`border-2 border-dashed rounded-xl p-5 text-center transition-all duration-200 select-none ${
                    isUploading
                      ? 'border-brand-primary bg-brand-surface/40 cursor-wait'
                      : isDragging
                      ? 'border-brand-primary bg-brand-surface/70 scale-[0.99] shadow-inner cursor-pointer'
                      : 'border-brand-border hover:border-brand-primary hover:bg-white bg-white/50 cursor-pointer'
                  }`}
                >
                  {/* Hidden Input for Click Trigger */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    disabled={isUploading}
                    accept=".pdf,.doc,.docx,image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        processUploadedFile(file);
                      }
                    }}
                    className="hidden"
                  />

                  {isUploading ? (
                    <div className="flex flex-col items-center space-y-2.5 py-3 w-full max-w-xs">
                      <div className="w-10 h-10 rounded-full bg-[#EAE7DF] animate-pulse skeleton-shimmer flex items-center justify-center">
                        <UploadCloud className="h-5 w-5 text-brand-primary/60 animate-pulse" />
                      </div>
                      <div className="w-full space-y-1.5 text-center">
                        <p className="text-xs font-bold text-brand-primary">Uploading & verifying file...</p>
                        <div className="w-full h-1.5 rounded-full bg-[#EAE7DF] overflow-hidden">
                          <div className="h-full bg-brand-primary/70 rounded-full animate-pulse skeleton-shimmer w-2/3" />
                        </div>
                        <p className="text-[10px] text-brand-stone font-medium">Securing file into Vault & updating database</p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center space-y-1.5">
                      <UploadCloud className={`h-8 w-8 transition-transform ${isDragging ? 'text-brand-primary scale-110 animate-pulse' : 'text-brand-stone'}`} />
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-brand-dark">
                          {isDragging ? "Drop your file here!" : "Drag & drop files here"}
                        </p>
                        <p className="text-[10px] text-brand-stone font-medium">
                          or <span className="text-brand-primary font-bold">browse your computer</span>
                        </p>
                      </div>
                      <p className="text-[9px] text-brand-stone font-medium pt-1">
                        Supports PDF, DOC, DOCX or Images up to 25MB
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Financial Parameters */}
            <div className="space-y-3 bg-brand-surface/50 p-4 rounded-xl border border-brand-border">
              <div className="flex items-center justify-between">
                <h5 className="text-[10px] uppercase font-bold text-brand-stone tracking-wider">
                  {isEditingPrices ? "Edit Lease Configuration & Rates" : "Lease Configuration & Rates"}
                </h5>
                {!isEditingPrices ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditMonthlyRent(selectedTenant.monthlyRent || 0);
                      setEditDepositAmount(selectedTenant.depositAmount || 0);
                      setEditDepositStatus(selectedTenant.depositStatus || 'Pending');
                      setEditAdminFee(selectedTenant.oneTimeAdminFee ?? 90);
                      setIsEditingPrices(true);
                    }}
                    className="px-2.5 py-1 text-[10px] font-bold text-brand-primary hover:bg-brand-surface rounded-lg border border-brand-border flex items-center gap-1 cursor-pointer transition-colors"
                    title="Edit monthly rent, security deposit and one-time admin fee"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Edit Prices</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditingPrices(false)}
                    className="text-[10px] font-bold text-brand-stone hover:text-brand-dark cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
              
              {!isEditingPrices ? (
                <div className="divide-y divide-brand-border text-xs">
                  {/* Monthly Rent */}
                  <div className="flex justify-between py-2">
                    <span className="text-brand-secondary font-medium">Base Room Rent</span>
                    <span className="font-bold text-brand-dark font-mono">€{selectedTenant.monthlyRent.toFixed(2)}/mo</span>
                  </div>

                  {/* Extra Person Surcharge */}
                  <div className="flex justify-between py-2 items-center">
                    <div className="space-y-0.5">
                      <span className="text-brand-secondary flex items-center gap-1">
                        Extra Person Surcharge 
                        <span className="text-[10px] font-bold text-brand-stone">(€{(settings?.pricingTiers?.extraPersonSurcharge ?? 100).toFixed(2)}/mo)</span>
                      </span>
                      {selectedTenant.hasExtraPerson && (
                        <p className="text-[10px] text-brand-primary font-medium font-serif italic">Co-occupant active</p>
                      )}
                    </div>
                    <button
                      onClick={handleToggleExtraPerson}
                      className="text-brand-secondary hover:text-brand-primary transition-colors cursor-pointer"
                      title={selectedTenant.hasExtraPerson ? "Disable surcharge" : "Enable surcharge"}
                    >
                      {selectedTenant.hasExtraPerson ? (
                        <ToggleRight className="h-6 w-6 text-brand-primary" />
                      ) : (
                        <ToggleLeft className="h-6 w-6 text-brand-stone" />
                      )}
                    </button>
                  </div>

                  {/* Deposit Calculator */}
                  <div className="flex justify-between py-2.5">
                    <div className="space-y-0.5">
                      <span className="text-brand-secondary">Security Deposit Status</span>
                      <p className="text-[9px] text-brand-stone font-medium">
                        {getDepositRuleText(selectedTenant.contractLengthMonths)}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-brand-dark font-mono">€{selectedTenant.depositAmount.toFixed(2)}</span>
                      <span className={`block text-[9px] font-extrabold ${
                        selectedTenant.depositStatus === 'Paid' ? 'text-brand-primary' : 'text-amber-600'
                      }`}>
                        {selectedTenant.depositStatus}
                      </span>
                    </div>
                  </div>

                  {/* Move in Admin Fee */}
                  <div className="flex justify-between py-2">
                    <div className="space-y-0.5">
                      <span className="text-brand-secondary">One-Time Admin Fee</span>
                      <p className="text-[9px] text-brand-stone font-medium">Standard institutional setup</p>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-brand-dark font-mono">€{selectedTenant.oneTimeAdminFee.toFixed(2)}</span>
                      <span className="block text-[9px] text-brand-primary font-extrabold font-serif italic">Billed (One-time)</span>
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSavePrices} className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {/* Base Monthly Rent */}
                    <div className="space-y-1">
                      <label className="block text-[10px] font-bold text-brand-stone uppercase">Monthly Rent (€)</label>
                      <div className="relative">
                        <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-brand-stone font-bold text-xs pointer-events-none">€</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          required
                          value={editMonthlyRent}
                          onChange={(e) => setEditMonthlyRent(parseFloat(e.target.value) || 0)}
                          className="w-full pl-6 pr-3 py-1.5 bg-white border border-brand-border rounded-lg text-xs font-mono font-bold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                        />
                      </div>
                    </div>

                    {/* Deposit Amount */}
                    <div className="space-y-1">
                      <div className="flex justify-between items-center">
                        <label className="block text-[10px] font-bold text-brand-stone uppercase">Security Deposit (€)</label>
                        <button
                          type="button"
                          onClick={() => {
                            const mult = (selectedTenant.contractLengthMonths || 6) < 6 ? 1.5 : 2;
                            setEditDepositAmount(parseFloat((editMonthlyRent * mult).toFixed(2)));
                          }}
                          className="text-[9px] text-brand-primary hover:underline font-semibold cursor-pointer"
                          title="Auto calculate deposit from monthly rent"
                        >
                          Auto ({(selectedTenant.contractLengthMonths || 6) < 6 ? '1.5x' : '2x'})
                        </button>
                      </div>
                      <div className="relative">
                        <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-brand-stone font-bold text-xs pointer-events-none">€</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          required
                          value={editDepositAmount}
                          onChange={(e) => setEditDepositAmount(parseFloat(e.target.value) || 0)}
                          className="w-full pl-6 pr-3 py-1.5 bg-white border border-brand-border rounded-lg text-xs font-mono font-bold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                        />
                      </div>
                    </div>

                    {/* Deposit Status */}
                    <div className="space-y-1">
                      <label className="block text-[10px] font-bold text-brand-stone uppercase">Deposit Status</label>
                      <select
                        value={editDepositStatus}
                        onChange={(e) => setEditDepositStatus(e.target.value as any)}
                        className="w-full px-2.5 py-1.5 bg-white border border-brand-border rounded-lg text-xs font-bold text-brand-dark focus:outline-none"
                      >
                        <option value="Pending">Pending</option>
                        <option value="Paid">Paid</option>
                        <option value="Unpaid">Unpaid</option>
                        <option value="Refunded">Refunded</option>
                      </select>
                    </div>

                    {/* Move-in Admin Fee */}
                    <div className="space-y-1">
                      <label className="block text-[10px] font-bold text-brand-stone uppercase">Move-in Admin Fee (€)</label>
                      <div className="relative">
                        <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-brand-stone font-bold text-xs pointer-events-none">€</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          required
                          value={editAdminFee}
                          onChange={(e) => setEditAdminFee(parseFloat(e.target.value) || 0)}
                          className="w-full pl-6 pr-3 py-1.5 bg-white border border-brand-border rounded-lg text-xs font-mono font-bold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end items-center gap-2 pt-2 border-t border-brand-border/60">
                    <button
                      type="button"
                      onClick={() => setIsEditingPrices(false)}
                      className="px-3 py-1.5 border border-brand-border text-brand-secondary hover:bg-white text-[11px] font-bold rounded-lg cursor-pointer transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-brand-primary hover:bg-[#4E4E37] text-white text-[11px] font-bold rounded-lg cursor-pointer transition-colors shadow-xs"
                    >
                      Save Lease Prices
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Active Add-on services */}
            <div className="space-y-2">
              <h5 className="text-[10px] uppercase font-bold text-brand-stone tracking-wider">Active Add-on Subscriptions</h5>
              {selectedTenant.activeAddOns.length === 0 ? (
                <p className="text-xs text-brand-stone italic">No add-on subscriptions active.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {selectedTenant.activeAddOns.map((addon, index) => (
                    <span 
                      key={index}
                      className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs bg-brand-surface text-brand-primary font-semibold border border-brand-border"
                    >
                      <Sparkles className="h-3 w-3 text-brand-primary mr-1" />
                      {addon}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Property Handover, Inspection Photos & Suite Inventory Registry */}
            <div className="space-y-4 bg-brand-surface/30 p-4 rounded-2xl border border-brand-border">
              <div className="flex items-center justify-between border-b border-brand-border/60 pb-2.5">
                <div className="flex items-center gap-1.5">
                  <h5 className="text-[10px] uppercase font-bold text-brand-stone tracking-wider">Handover & Suite Inventory Manager</h5>
                  <HelpTooltip
                    title="Handover Inspection & Photos"
                    description="Log suite fixtures and upload check-in/check-out condition photos. Avoid capturing personal papers or individuals; photos purge 30-90 days after check-out."
                    docId="staff-tenants"
                    context="staff"
                  />
                </div>
                <span className="text-[9px] font-bold bg-[#EAE8E1] border border-[#DCDAD2] text-brand-primary px-2.5 py-1 rounded-full font-mono whitespace-nowrap shrink-0">
                  {(selectedTenant.inventoryItems || []).reduce((sum, item) => sum + item.quantity, 0)} Items Registered
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-[10px] text-amber-950 font-medium leading-relaxed">
                <strong>DSG &sect;&sect; 12&ndash;13 Handover Photo Notice:</strong> Photograph room condition &amp; fixtures only for deposit settlement; avoid capturing personal papers, IDs, or individuals. Images auto-purge 30&ndash;90 days post-checkout.
              </div>

              {/* 1. Check-In & Check-Out Image Uploaders */}
              <div className="grid grid-cols-2 gap-4 text-xs pt-1">
                {/* Check-In Photo Manager */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="block font-bold text-[10px] uppercase tracking-wider text-brand-stone">Check-In Photos</span>
                    <span className="text-[9px] font-mono font-semibold text-brand-secondary">
                      {(selectedTenant.checkInImages || []).length} photo{((selectedTenant.checkInImages || []).length === 1 ? '' : 's')}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(selectedTenant.checkInImages || []).map((img, idx) => (
                      <div 
                        key={`ci-${idx}`} 
                        className="relative group h-14 rounded-lg border border-brand-border overflow-hidden bg-white shadow-2xs cursor-pointer"
                        onClick={() => setSelectedInspectionPhoto(img)}
                      >
                        <img src={img} alt={`CI-${idx}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform" referrerPolicy="no-referrer" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-between p-1">
                          <span className="p-1 text-white bg-slate-900/60 rounded" title="View full size">
                            <Eye className="h-3 w-3" />
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const updated = {
                                ...selectedTenant,
                                checkInImages: (selectedTenant.checkInImages || []).filter((_, i) => i !== idx)
                              };
                              onUpdateTenant(updated);
                              onAddActivity('tenant', 'Deleted Handover Photo', `Admin removed check-in image for ${selectedTenant.name}`);
                              showToast('Removed check-in photo.', 'info');
                            }}
                            className="p-1 text-white bg-rose-600/90 hover:bg-rose-700 rounded transition-colors cursor-pointer"
                            title="Delete check-in photo"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                    
                    {isUploadingCheckIn && (
                      <div className="h-14 rounded-lg border border-brand-border/60 bg-[#EAE7DF] animate-pulse skeleton-shimmer flex flex-col items-center justify-center gap-1">
                        <div className="w-4 h-4 rounded bg-[#D5D1C6] animate-pulse skeleton-shimmer" />
                        <span className="text-[7px] font-bold text-brand-secondary uppercase tracking-wider">Saving...</span>
                      </div>
                    )}
                    
                    <label className={`border border-dashed border-brand-stone/60 hover:border-brand-primary bg-white hover:bg-brand-surface/40 h-14 rounded-lg flex flex-col items-center justify-center cursor-pointer transition-colors shadow-2xs ${isUploadingCheckIn ? 'opacity-60 pointer-events-none' : ''}`}>
                      {isUploadingCheckIn ? (
                        <Loader2 className="h-4 w-4 text-brand-primary animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4 text-brand-primary" />
                      )}
                      <span className="text-[8px] font-bold text-brand-stone uppercase tracking-wide mt-0.5">
                        {isUploadingCheckIn ? 'Saving...' : 'Add'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={isUploadingCheckIn}
                        onChange={(e) => {
                          if (e.target.files && e.target.files.length > 0) {
                            handleUploadInspectionPhoto(e.target.files, 'checkIn');
                            e.target.value = '';
                          }
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Check-Out Photo Manager */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="block font-bold text-[10px] uppercase tracking-wider text-brand-stone">Check-Out Photos</span>
                    <span className="text-[9px] font-mono font-semibold text-brand-secondary">
                      {(selectedTenant.checkOutImages || []).length} photo{((selectedTenant.checkOutImages || []).length === 1 ? '' : 's')}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(selectedTenant.checkOutImages || []).map((img, idx) => (
                      <div 
                        key={`co-${idx}`} 
                        className="relative group h-14 rounded-lg border border-brand-border overflow-hidden bg-white shadow-2xs cursor-pointer"
                        onClick={() => setSelectedInspectionPhoto(img)}
                      >
                        <img src={img} alt={`CO-${idx}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform" referrerPolicy="no-referrer" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-between p-1">
                          <span className="p-1 text-white bg-slate-900/60 rounded" title="View full size">
                            <Eye className="h-3 w-3" />
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const updated = {
                                ...selectedTenant,
                                checkOutImages: (selectedTenant.checkOutImages || []).filter((_, i) => i !== idx)
                              };
                              onUpdateTenant(updated);
                              onAddActivity('tenant', 'Deleted Handover Photo', `Admin removed check-out image for ${selectedTenant.name}`);
                              showToast('Removed check-out photo.', 'info');
                            }}
                            className="p-1 text-white bg-rose-600/90 hover:bg-rose-700 rounded transition-colors cursor-pointer"
                            title="Delete check-out photo"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                    
                    {isUploadingCheckOut && (
                      <div className="h-14 rounded-lg border border-brand-border/60 bg-[#EAE7DF] animate-pulse skeleton-shimmer flex flex-col items-center justify-center gap-1">
                        <div className="w-4 h-4 rounded bg-[#D5D1C6] animate-pulse skeleton-shimmer" />
                        <span className="text-[7px] font-bold text-brand-secondary uppercase tracking-wider">Saving...</span>
                      </div>
                    )}
                    
                    <label className={`border border-dashed border-brand-stone/60 hover:border-brand-primary bg-white hover:bg-brand-surface/40 h-14 rounded-lg flex flex-col items-center justify-center cursor-pointer transition-colors shadow-2xs ${isUploadingCheckOut ? 'opacity-60 pointer-events-none' : ''}`}>
                      {isUploadingCheckOut ? (
                        <Loader2 className="h-4 w-4 text-brand-primary animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4 text-brand-primary" />
                      )}
                      <span className="text-[8px] font-bold text-brand-stone uppercase tracking-wide mt-0.5">
                        {isUploadingCheckOut ? 'Saving...' : 'Add'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={isUploadingCheckOut}
                        onChange={(e) => {
                          if (e.target.files && e.target.files.length > 0) {
                            handleUploadInspectionPhoto(e.target.files, 'checkOut');
                            e.target.value = '';
                          }
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* 2. Suite Inventory Management */}
              <div className="space-y-2 pt-2 border-t border-brand-border/60">
                <span className="block font-bold text-[10px] uppercase tracking-wider text-brand-stone">Suite Inventory List</span>
                
                {/* List items */}
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {!(selectedTenant.inventoryItems && selectedTenant.inventoryItems.length > 0) ? (
                    <p className="text-[11px] text-brand-stone italic py-1">No inventory items associated with this suite.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {selectedTenant.inventoryItems.map((item, idx) => (
                        <div key={`inv-edit-${idx}`} className="p-2 bg-white border border-brand-border rounded-xl flex items-center justify-between text-xs gap-2 shadow-2xs">
                          {/* Name */}
                          <div className="flex-1 min-w-0">
                            <input
                              type="text"
                              value={item.name}
                              onChange={(e) => {
                                const updatedItems = [...(selectedTenant.inventoryItems || [])];
                                updatedItems[idx] = { ...item, name: e.target.value };
                                onUpdateTenant({
                                  ...selectedTenant,
                                  inventoryItems: updatedItems
                                });
                              }}
                              className="w-full bg-transparent font-semibold text-brand-dark focus:outline-none focus:bg-brand-surface/40 px-1 py-0.5 rounded-md"
                            />
                          </div>
                          
                          {/* Qty incrementer/decrementer */}
                          <div className="flex items-center space-x-1 shrink-0 bg-brand-surface border border-brand-border rounded-lg p-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (item.quantity > 1) {
                                  const updatedItems = [...(selectedTenant.inventoryItems || [])];
                                  updatedItems[idx] = { ...item, quantity: item.quantity - 1 };
                                  onUpdateTenant({
                                    ...selectedTenant,
                                    inventoryItems: updatedItems
                                  });
                                }
                              }}
                              className="p-1 hover:bg-white rounded-md text-brand-secondary cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="font-mono text-xs font-bold text-brand-dark px-1">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => {
                                const updatedItems = [...(selectedTenant.inventoryItems || [])];
                                updatedItems[idx] = { ...item, quantity: item.quantity + 1 };
                                onUpdateTenant({
                                  ...selectedTenant,
                                  inventoryItems: updatedItems
                                });
                              }}
                              className="p-1 hover:bg-white rounded-md text-brand-secondary cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          {/* Condition Selector */}
                          <select
                            value={item.condition}
                            onChange={(e) => {
                              const updatedItems = [...(selectedTenant.inventoryItems || [])];
                              updatedItems[idx] = { ...item, condition: e.target.value as any };
                              onUpdateTenant({
                                ...selectedTenant,
                                inventoryItems: updatedItems
                              });
                            }}
                            className="bg-brand-surface border border-brand-border rounded-lg py-1 px-1 text-[10px] text-brand-secondary font-bold focus:outline-none cursor-pointer shrink-0"
                          >
                            <option value="Good">Good</option>
                            <option value="Fair">Fair</option>
                            <option value="Needs Replacement">Replace</option>
                          </select>

                          {/* Trash */}
                          <button
                            type="button"
                            onClick={() => {
                              const updatedItems = (selectedTenant.inventoryItems || []).filter((_, i) => i !== idx);
                              onUpdateTenant({
                                ...selectedTenant,
                                inventoryItems: updatedItems
                              });
                              onAddActivity('tenant', 'Deleted Inventory Item', `Admin deleted inventory item ${item.name} for ${selectedTenant.name}`);
                            }}
                            className="p-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-100 text-rose-600 rounded-lg cursor-pointer shrink-0"
                            title="Remove item"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Inline Add Form */}
                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newInvName.trim()) return;
                    const updatedItems = [
                      ...(selectedTenant.inventoryItems || []),
                      {
                        name: newInvName.trim(),
                        quantity: newInvQty,
                        condition: newInvCondition
                      }
                    ];
                    onUpdateTenant({
                      ...selectedTenant,
                      inventoryItems: updatedItems
                    });
                    onAddActivity('tenant', 'Inventory Item Registered', `Admin added ${newInvQty}x ${newInvName.trim()} (${newInvCondition}) to suite inventory for ${selectedTenant.name}`);
                    setNewInvName('');
                    setNewInvQty(1);
                    setNewInvCondition('Good');
                  }}
                  className="grid grid-cols-12 gap-1 bg-white p-1.5 border border-brand-border/60 rounded-xl text-[10px]"
                >
                  <div className="col-span-6">
                    <input
                      type="text"
                      required
                      placeholder="New item name..."
                      value={newInvName}
                      onChange={(e) => setNewInvName(e.target.value)}
                      className="w-full bg-brand-surface/40 hover:bg-brand-surface/60 border border-brand-border/60 rounded-lg p-1.5 text-[11px] text-brand-dark focus:bg-white focus:outline-none"
                    />
                  </div>
                  
                  <div className="col-span-2">
                    <input
                      type="number"
                      min="1"
                      required
                      value={newInvQty}
                      onChange={(e) => setNewInvQty(parseInt(e.target.value) || 1)}
                      className="w-full bg-brand-surface/40 border border-brand-border/60 rounded-lg p-1.5 text-[11px] font-mono text-center text-brand-dark focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="col-span-3">
                    <select
                      value={newInvCondition}
                      onChange={(e) => setNewInvCondition(e.target.value as any)}
                      className="w-full bg-brand-surface/40 border border-brand-border/60 rounded-lg p-1.5 text-[10.5px] text-brand-secondary focus:bg-white focus:outline-none cursor-pointer"
                    >
                      <option value="Good">Good</option>
                      <option value="Fair">Fair</option>
                      <option value="Needs Replacement">Replace</option>
                    </select>
                  </div>

                  <div className="col-span-1">
                    <button
                      type="submit"
                      className="w-full h-full bg-brand-primary hover:bg-[#4E4E37] text-white rounded-lg flex items-center justify-center cursor-pointer transition-colors"
                      title="Add item"
                    >
                      <Plus className="h-4.5 w-4.5" />
                    </button>
                  </div>
                </form>
              </div>
            </div>

            {/* Restricted Direct Modification Notice Banner */}
            <div className="pt-4 border-t border-brand-border">
              <div className="p-3.5 bg-brand-surface/60 rounded-xl border border-brand-border flex items-start space-x-3 text-xs">
                <AlertCircle className="h-4 w-4 text-brand-stone shrink-0 mt-0.5" />
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="font-bold text-brand-dark">Managing Stay Extensions &amp; Departures</p>
                    <HelpTooltip
                      title="Where to Extend or Modify a Lease"
                      description="Approve resident extension requests in the queue above, or issue a direct lease extension in Staff Verification or Document Generator (Contract Extension Addendum)."
                      docId="staff-verification"
                      context="staff"
                    />
                  </div>
                  <p className="text-[11px] text-brand-secondary leading-relaxed">
                    Approve or decline resident-submitted extension requests in the Stay Extension Requests queue above, or extend leases directly via <strong>Staff Verification</strong> or <strong>Document Generator (Contract Extension Addendum)</strong>. Early departure requests are initiated by residents in their portal.
                  </p>
                </div>
              </div>
            </div>

          </div>
        ) : (
          <div className="bg-brand-surface border-2 border-dashed border-brand-border rounded-2xl p-12 text-center text-brand-stone text-xs font-medium">
            Select a tenant from the directory to review credentials and configure rate options.
          </div>
        )}
      </div>

      {/* Document Vault Modal Dialog */}
      {activePreviewDoc && selectedTenant && (() => {
        const isRealFile = Boolean(
          activePreviewDoc.fileUrl && (
            activePreviewDoc.fileUrl.startsWith('/') ||
            activePreviewDoc.fileUrl.startsWith('http://') ||
            activePreviewDoc.fileUrl.startsWith('https://') ||
            activePreviewDoc.fileUrl.startsWith('data:')
          )
        );
        const cleanPreviewUrl = activePreviewDoc.fileUrl ? activePreviewDoc.fileUrl.split('?')[0] : '';
        const urlSearchParams = activePreviewDoc.fileUrl && activePreviewDoc.fileUrl.includes('?')
          ? activePreviewDoc.fileUrl.split('?')[1].toLowerCase()
          : '';
        const isPdf = Boolean(
          cleanPreviewUrl.toLowerCase().includes('.pdf') ||
          urlSearchParams.includes('.pdf') ||
          (activePreviewDoc.fileName && activePreviewDoc.fileName.toLowerCase().endsWith('.pdf')) ||
          activePreviewDoc.fileType?.includes('pdf') ||
          activePreviewDoc.fileUrl?.startsWith('data:application/pdf')
        );
        const isImage = Boolean(
          (/\.(png|jpe?g|webp|gif|svg)$/i.test(cleanPreviewUrl)) ||
          (/\.(png|jpe?g|webp|gif|svg)(&|$)/i.test(urlSearchParams)) ||
          (activePreviewDoc.fileName && /\.(png|jpe?g|webp|gif|svg)$/i.test(activePreviewDoc.fileName)) ||
          activePreviewDoc.fileType?.startsWith('image/') ||
          activePreviewDoc.fileUrl?.startsWith('data:image/')
        );

        const handlePrint = () => {
          if (activePreviewDoc.fileUrl) {
            const printWin = window.open(activePreviewDoc.fileUrl, '_blank');
            if (printWin) {
              printWin.focus();
            } else {
              window.print();
            }
          } else {
            window.print();
          }
        };

        const handleDownload = async () => {
          if (activePreviewDoc.fileUrl) {
            // Use the dedicated download URL (Cloudinary fl_attachment) if available —
            // it instructs Cloudinary to serve the file with the correct filename + extension.
            const url = activePreviewDoc.downloadUrl || activePreviewDoc.fileUrl;
            const a = document.createElement('a');
            a.href = url;
            a.download = activePreviewDoc.fileName;
            a.target = '_blank';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            showToast(`Exported "${activePreviewDoc.fileName}" to local directory.`, 'success');
          } else {
            showToast(`Document archived for resident ${selectedTenant.name}.`, 'info');
          }
        };

        return (
          <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center p-4 md:p-6 z-50 backdrop-blur-xs animate-fade-in">
            <div className="bg-white rounded-3xl border border-brand-border max-w-6xl w-full h-[90vh] md:h-[85vh] flex flex-col md:flex-row overflow-hidden shadow-2xl animate-scale-up">
              
              {/* Left: Document Viewport Area */}
              <div className="flex-1 bg-slate-900 flex flex-col min-w-0 border-b md:border-b-0 md:border-r border-brand-border">
                {/* Document Toolbar */}
                <div className="bg-slate-800 px-4 py-3 flex items-center justify-between gap-4 border-b border-slate-700 shrink-0">
                  <div className="flex items-center space-x-2 min-w-0">
                    <div className="p-1.5 bg-brand-surface text-brand-primary border border-brand-border rounded-lg shrink-0">
                      {activePreviewDoc.docType === 'id' ? (
                        <User className="h-4 w-4" />
                      ) : (
                        <FileText className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-white truncate font-mono">{activePreviewDoc.fileName}</h4>
                      <p className="text-[9px] text-slate-400 font-medium">
                        {isRealFile ? "Real Document Inspection • Secure Previewer" : "Document Vault Secure Previewer (Audit Template)"}
                      </p>
                    </div>
                  </div>

                  {/* Toolbar controls */}
                  <div className="flex items-center space-x-1 sm:space-x-2">
                    <button
                      type="button"
                      onClick={() => setZoomLevel(prev => Math.max(50, prev - 25))}
                      title="Zoom Out"
                      className="p-1.5 bg-slate-700 hover:bg-slate-600 border border-slate-600 text-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-[10px] font-bold text-slate-300 font-mono w-10 text-center select-none">
                      {zoomLevel}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoomLevel(prev => Math.min(200, prev + 25))}
                      title="Zoom In"
                      className="p-1.5 bg-slate-700 hover:bg-slate-600 border border-slate-600 text-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                    
                    <div className="h-4 w-px bg-slate-700 mx-1 hidden sm:block"></div>

                    <button
                      type="button"
                      onClick={() => setRotation(prev => (prev + 90) % 360)}
                      title="Rotate 90°"
                      className="p-1.5 bg-slate-700 hover:bg-slate-600 border border-slate-600 text-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setWatermarkEnabled(!watermarkEnabled)}
                      title="Toggle Watermark"
                      className={`p-1.5 border rounded-lg transition-colors cursor-pointer hidden sm:block ${
                        watermarkEnabled 
                          ? 'bg-brand-primary border-brand-primary text-white' 
                          : 'bg-slate-700 border-slate-600 text-slate-400'
                      }`}
                    >
                      <Shield className="h-3.5 w-3.5" />
                    </button>

                    <div className="h-4 w-px bg-slate-700 mx-1 hidden sm:block"></div>

                    <button
                      type="button"
                      onClick={handlePrint}
                      title="Print Document"
                      className="p-1.5 bg-slate-700 hover:bg-slate-600 border border-slate-600 text-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" />
                    </button>
                    
                    <button
                      type="button"
                      onClick={handleDownload}
                      title="Download Document"
                      className="p-1.5 bg-slate-700 hover:bg-slate-600 border border-slate-600 text-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

              {/* Document Canvas Viewer Grid */}
              <div className="flex-1 bg-slate-950 p-6 overflow-auto flex items-center justify-center relative">
                {/* Simulated Watermark Overlay */}
                {watermarkEnabled && (
                  <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center space-y-4 opacity-10 select-none overflow-hidden">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div 
                        key={i} 
                        className="text-white text-xs md:text-sm font-black uppercase tracking-widest font-mono whitespace-nowrap -rotate-12 translate-x-12"
                      >
                        SEVEN ROCKS AUDIT SECURE PREVIEW • NO DIRECT DISTRIBUTION ALLOWED • SYSTEM COMPLIANCE VERIFICATION • 
                      </div>
                    ))}
                  </div>
                )}

                {/* Real File Rendering or Simulated Canvas */}
                {isRealFile ? (
                  isPdf ? (
                    <div className="w-full h-full min-h-[550px] p-2 md:p-4 flex flex-col z-20">
                      <iframe
                        src={activePreviewDoc.fileUrl}
                        className="w-full flex-1 min-h-[550px] rounded-xl border border-slate-700 bg-white shadow-2xl"
                        title={activePreviewDoc.fileName}
                      />
                    </div>
                  ) : isImage ? (
                    <div className="w-full h-full flex items-center justify-center p-4 overflow-auto z-20">
                      <img
                        src={activePreviewDoc.fileUrl}
                        alt={activePreviewDoc.fileName}
                        className="max-w-full max-h-[75vh] object-contain rounded-xl shadow-2xl border border-slate-700"
                        style={{
                          transform: `scale(${zoomLevel / 100}) rotate(${rotation}deg)`,
                          transition: 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                        }}
                      />
                    </div>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-slate-200 space-y-4 z-20">
                      <div className="p-4 bg-slate-800 rounded-2xl border border-slate-700">
                        <FileText className="h-14 w-14 text-brand-primary" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-white font-mono">{activePreviewDoc.fileName}</h3>
                        <p className="text-xs text-slate-400 mt-1">Uploaded document ready for compliance verification.</p>
                      </div>
                      <a
                        href={activePreviewDoc.fileUrl}
                        download={activePreviewDoc.fileName}
                        className="px-4 py-2 bg-brand-primary hover:bg-brand-primary/90 text-white font-bold rounded-xl text-xs flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Download className="h-4 w-4" />
                        Download & Open Original File
                      </a>
                    </div>
                  )
                ) : (
                /* PDF Page Container */
                <div 
                  style={{ 
                    transform: `scale(${zoomLevel / 100}) rotate(${rotation}deg)`,
                    transition: 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                  }}
                  className={`bg-white rounded-xl shadow-2xl border border-slate-800 relative shrink-0 overflow-hidden select-none select-none-all ${
                    activePreviewDoc.docType === 'id' 
                      ? 'w-[520px] h-[330px]' 
                      : 'w-[560px] h-[780px] p-8 md:p-12'
                  }`}
                >
                  {/* Watermark security line inside file */}
                  {watermarkEnabled && (
                    <div className="absolute inset-0 pointer-events-none border-2 border-brand-primary/10 m-2 flex items-center justify-center">
                      <div className="text-[11px] font-extrabold text-brand-primary/5 uppercase font-serif tracking-widest -rotate-45 text-center leading-loose">
                        PROPERTY OF SEVEN ROCKS RESIDENCE GMBH<br />
                        COMPLIANCE AUDIT PREVIEW BY ADMIN<br />
                        NOT FOR OFFICIAL LEASE RECORD OUTSIDE PORTAL
                      </div>
                    </div>
                  )}

                  {/* ID Document Preview Template */}
                  {activePreviewDoc.docType === 'id' ? (
                    selectedTenant.idDocumentUrl === PII_WIPED_LABEL || selectedTenant.isPiiWiped || selectedTenant.idVerificationStatus === 'reviewed' ? (
                      <div className="h-full w-full bg-linear-to-br from-slate-50 to-slate-100/70 p-6 flex flex-col justify-between relative text-slate-800">
                        <div className="flex justify-between items-start border-b border-slate-300 pb-2">
                          <div>
                            <h5 className="text-[10px] font-black tracking-widest text-slate-900 uppercase font-mono">
                              SEVEN ROCKS COMPLIANCE VAULT
                            </h5>
                            <h6 className="text-[9px] font-extrabold text-brand-primary font-serif italic tracking-wide">
                              PII REVIEW &amp; 48-HOUR DATA PURGE COMPLIANCE
                            </h6>
                          </div>
                          <div className="flex space-x-1 items-center">
                            <span className="text-[9px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-300">
                              Status: Reviewed ✅
                            </span>
                          </div>
                        </div>

                        <div className="my-auto text-center space-y-3 py-6">
                          <div className="h-12 w-12 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto border border-emerald-300 shadow-2xs">
                            <ShieldCheck className="h-6 w-6" />
                          </div>
                          <div className="space-y-1">
                            <h4 className="font-bold text-slate-900 text-sm">Passport / Identity Document Reviewed</h4>
                            <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                              Personal Identifiable Information (PII) copy was verified by operations and has been permanently purged from server storage in accordance with the 48-hour privacy retention policy.
                            </p>
                          </div>
                          <div className="inline-block bg-white p-3 rounded-xl border border-slate-200 text-[10px] text-slate-600 font-mono text-left space-y-1 shadow-2xs">
                            <div>Resident: <strong className="text-slate-900">{selectedTenant.name}</strong></div>
                            <div>Compliance Status: <span className="text-emerald-700 font-bold">Reviewed ✅</span></div>
                            <div>Data Retention: <span className="text-slate-700">Wiped within 48h of upload</span></div>
                          </div>
                        </div>

                        <div className="border-t border-slate-300 pt-1.5 flex justify-between items-end">
                          <div className="font-mono text-[7px] text-slate-500">GDPR COMPLIANCE / DATA MINIMIZATION ART. 5(1)(c)</div>
                          <div className="shrink-0 flex items-center space-x-1">
                            <span className="text-[6px] font-black text-slate-400 font-mono">SEVEN ROCKS SECURE</span>
                            <ShieldCheck className="h-3 w-3 text-brand-primary" />
                          </div>
                        </div>
                      </div>
                    ) : (
                    <div className="h-full w-full bg-linear-to-br from-slate-50 to-slate-100/70 p-6 flex flex-col justify-between relative text-slate-800">
                      <div className="flex justify-between items-start border-b border-slate-300 pb-2">
                        <div>
                          <h5 className="text-[10px] font-black tracking-widest text-slate-900 uppercase font-mono">
                            SEVEN ROCKS COMPLIANCE VAULT
                          </h5>
                          <h6 className="text-[9px] font-extrabold text-brand-primary font-serif italic tracking-wide">
                            IDENTITY DOCUMENT AUDIT RECORD
                          </h6>
                        </div>
                        <span className="text-[9px] font-bold bg-amber-50 text-amber-800 px-2 py-0.5 rounded-full border border-amber-300">
                          {selectedTenant.idDocumentUrl ? 'Awaiting Verification' : 'No Document Uploaded'}
                        </span>
                      </div>

                      <div className="my-auto text-center space-y-3 py-6">
                        <div className="h-12 w-12 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center mx-auto border border-slate-300 shadow-2xs">
                          <User className="h-6 w-6" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="font-bold text-slate-900 text-sm">
                            {selectedTenant.idDocumentUrl ? `Document: ${extractDocumentFileName(selectedTenant.idDocumentUrl) || 'Government_ID'}` : 'No ID Document Uploaded'}
                          </h4>
                          <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                            {selectedTenant.idDocumentUrl 
                              ? 'Official document file reference recorded. Please verify the physical ID or upload a direct image/PDF scan to the vault.'
                              : 'This resident registered without an uploaded ID document. Operational staff must collect and upload government ID papers before move-in.'}
                          </p>
                        </div>
                      </div>

                      <div className="border-t border-slate-300 pt-1.5 flex justify-between items-end">
                        <div className="font-mono text-[7px] text-slate-500">RESIDENT ID AUDIT &bull; SEVEN ROCKS COMPLIANCE</div>
                        <div className="shrink-0 flex items-center space-x-1">
                          <span className="text-[6px] font-black text-slate-400 font-mono">SEVEN ROCKS SECURE</span>
                          <ShieldCheck className="h-3 w-3 text-brand-primary" />
                        </div>
                      </div>
                    </div>
                    )
                  ) : !selectedTenant.contractUrl && !selectedTenant.contractFileName ? (
                    /* No Contract on File Notice */
                    <div className="h-full w-full bg-white flex flex-col justify-between text-slate-800 font-serif leading-relaxed text-xs p-6">
                      <div className="text-center space-y-2 border-b border-slate-200 pb-4">
                        <h4 className="text-sm font-extrabold uppercase tracking-wide text-slate-900 font-serif">
                          SEVEN ROCKS GMBH RESIDENTIAL AGREEMENT
                        </h4>
                        <p className="text-[9px] uppercase tracking-widest text-slate-500 font-sans font-bold">
                          OFFICIAL LEASE MANAGEMENT
                        </p>
                      </div>

                      <div className="my-auto text-center space-y-4 py-8">
                        <div className="h-14 w-14 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto border border-amber-200 shadow-2xs">
                          <FileText className="h-7 w-7" />
                        </div>
                        <div className="space-y-1.5">
                          <h3 className="font-bold text-slate-900 text-base font-serif">No Lease Contract on File</h3>
                          <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                            A tenant contract is not automatically generated upon resident signup. To issue an official lease agreement for <strong className="text-slate-900">{selectedTenant.name}</strong>, use the <strong>Document Generator</strong> or upload a signed PDF to the Document Vault.
                          </p>
                        </div>
                        <div className="inline-block bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-[11px] text-slate-600 font-mono text-left space-y-1 shadow-2xs">
                          <div>Resident: <strong className="text-slate-900">{selectedTenant.name}</strong></div>
                          <div>Stay Period: <span className="text-slate-800 font-semibold">{selectedTenant.contractStartDate || 'N/A'} &rarr; {selectedTenant.contractEndDate || 'N/A'}</span></div>
                          <div>Monthly Rent: <span className="text-slate-800 font-semibold">€{selectedTenant.monthlyRent?.toFixed(2) || '0.00'}</span></div>
                          <div>Deposit: <span className="text-slate-800 font-semibold">€{selectedTenant.depositAmount?.toFixed(2) || '0.00'}</span></div>
                        </div>
                      </div>

                      <div className="border-t border-slate-200 pt-3 text-center text-[10px] text-slate-400 font-sans">
                        SEVEN ROCKS GMBH &bull; COMPLIANCE &bull; OFFICIAL CONTRACT MANAGEMENT
                      </div>
                    </div>
                  ) : (
                    /* Contract Document Preview Template */
                    <div className="h-full w-full bg-white flex flex-col justify-between text-slate-800 font-serif leading-relaxed text-xs">
                      {/* Legal Contract Header */}
                      <div className="text-center space-y-2 border-b border-slate-200 pb-4">
                        <h4 className="text-sm font-extrabold uppercase tracking-wide text-slate-900 font-serif">
                          SEVEN ROCKS GMBH RESIDENTIAL AGREEMENT
                        </h4>
                        <p className="text-[9px] uppercase tracking-widest text-slate-500 font-sans font-bold">
                          SEVEN ROCKS GMBH OPERATING & MANAGEMENT
                        </p>
                      </div>

                      {/* Content Scroll Area inside preview */}
                      <div className="flex-1 overflow-y-auto pr-1 my-4 space-y-4 text-[9.5px] text-slate-700 leading-relaxed max-h-[500px]">
                        <div>
                          <p className="font-bold text-slate-800 uppercase font-sans text-[10px]">SECTION 1: CONTRACTING PARTIES</p>
                          <p className="mt-1">
                            This rental agreement is formed by and between <strong>Seven Rocks Operations</strong> ("Landlord") and the registered Seven Rocks GmbH occupant:
                          </p>
                          <p className="mt-1 pl-4 font-sans text-[9px] border-l border-brand-primary text-slate-800">
                            <strong>Resident Name:</strong> {selectedTenant.name}<br />
                            <strong>Email Address:</strong> {selectedTenant.email}<br />
                            <strong>Contact Phone:</strong> {selectedTenant.phone}
                          </p>
                        </div>

                        <div>
                          <p className="font-bold text-slate-800 uppercase font-sans text-[10px]">SECTION 2: ALLOCATED PREMISES</p>
                          <p className="mt-1">
                            Landlord hereby leases to Resident, and Resident hereby leases the private residential unit and common-room allocations specified below:
                          </p>
                          <p className="mt-1 pl-4 font-sans text-[9px] border-l border-brand-primary text-slate-800">
                            <strong>Unit Identifier:</strong> {selectedTenant.roomNumber}<br />
                            <strong>Seven Rocks GmbH Building Complex:</strong> {selectedTenant.building}<br />
                            <strong>Lease Commencing:</strong> {selectedTenant.contractStartDate}<br />
                            <strong>Lease Terminus:</strong> {selectedTenant.contractEndDate} ({selectedTenant.contractLengthMonths} Months duration)
                          </p>
                        </div>

                        <div>
                          <p className="font-bold text-slate-800 uppercase font-sans text-[10px]">SECTION 3: FINANCIAL AGREEMENT</p>
                          <p className="mt-1">
                            The resident agrees to pay base rental rate, additional Seven Rocks GmbH utility pack subscriptions, and secure institutional deposit as outlined:
                          </p>
                          <table className="mt-1 w-full text-left font-sans text-[9px] border border-slate-200 rounded-lg">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200">
                                <th className="p-1 px-2 font-bold text-slate-600">Cost Category</th>
                                <th className="p-1 px-2 font-bold text-slate-600 text-right">Rate Type</th>
                                <th className="p-1 px-2 font-bold text-slate-600 text-right">Amount</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr className="border-b border-slate-100">
                                <td className="p-1 px-2">Base Room Rental</td>
                                <td className="p-1 px-2 text-right">Monthly Recurring</td>
                                <td className="p-1 px-2 text-right font-mono">€{selectedTenant.monthlyRent.toFixed(2)}</td>
                              </tr>
                              {selectedTenant.hasExtraPerson && (
                                <tr className="border-b border-slate-100">
                                  <td className="p-1 px-2">Extra Person Surcharge</td>
                                  <td className="p-1 px-2 text-right">Monthly Recurring</td>
                                  <td className="p-1 px-2 text-right font-mono">€{(settings?.pricingTiers?.extraPersonSurcharge ?? 100).toFixed(2)}</td>
                                </tr>
                              )}
                              <tr className="border-b border-slate-100">
                                <td className="p-1 px-2">Security Deposit (Retainable)</td>
                                <td className="p-1 px-2 text-right">One-time Deposit</td>
                                <td className="p-1 px-2 text-right font-mono">€{selectedTenant.depositAmount.toFixed(2)}</td>
                              </tr>
                              <tr>
                                <td className="p-1 px-2">Administrative Setup Fee</td>
                                <td className="p-1 px-2 text-right">Non-refundable</td>
                                <td className="p-1 px-2 text-right font-mono">€{selectedTenant.oneTimeAdminFee.toFixed(2)}</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        <div>
                          <p className="font-bold text-slate-800 uppercase font-sans text-[10px]">SECTION 4: COMPLIANCE &amp; COMMUNITY RULES</p>
                          <p className="mt-1">
                            The resident acknowledges full subjection to municipal fire codes, structural regulations, and the quiet-hours policy (Ruhigezeiten) between 22:00 and 07:00. Substance abuse, room subleases, and unlogged commercial operations inside common spaces are strictly prohibited and constitute immediate lease cancellation grounds.
                          </p>
                        </div>
                      </div>

                      {/* Legal Signatures block */}
                      <div className="border-t border-slate-200 pt-3 flex justify-between text-[9px] items-center">
                        <div className="space-y-1">
                          <p className="font-sans font-bold uppercase text-[7px] text-slate-400">LANDLORD SIGNATURE</p>
                          <div className="h-8 flex items-end">
                            <span className="font-serif italic font-extrabold text-blue-900 border-b border-slate-300 pb-0.5 tracking-wide text-xs">
                              Seven Rocks Ops Team
                            </span>
                          </div>
                          <p className="text-[7px] font-mono text-slate-500">DIGITALLY COUNTERSIGNED SECURELY</p>
                        </div>
                        <div className="space-y-1 text-right">
                          <p className="font-sans font-bold uppercase text-[7px] text-slate-400">RESIDENT CO-OCCUPANT</p>
                          <div className="h-8 flex items-end justify-end">
                            <span className="font-serif italic text-emerald-800 border-b border-slate-300 pb-0.5 text-xs">
                              {selectedTenant.name}
                            </span>
                          </div>
                          <p className="text-[7px] font-mono text-slate-500">SIGNED ON STARTUP: {selectedTenant.contractStartDate}</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                )}
              </div>
            </div>

            {/* Right: Administrative Verification Sidebar */}
            <div className="w-full md:w-80 bg-[#FAF9F6] p-6 flex flex-col justify-between shrink-0 overflow-y-auto">
              <div className="space-y-6">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[9px] bg-slate-200 text-slate-800 px-2 py-0.5 rounded font-extrabold uppercase font-mono tracking-wider">
                      Document Audit
                    </span>
                    <h3 className="font-bold text-brand-dark text-base font-serif mt-1">Verification Suite</h3>
                  </div>
                  <button 
                    type="button"
                    onClick={() => setActivePreviewDoc(null)}
                    className="p-1.5 bg-white border border-brand-border hover:bg-brand-bg rounded-lg text-brand-stone hover:text-brand-dark transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Resident Details card */}
                <div className="bg-white border border-brand-border p-3.5 rounded-xl space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-brand-stone font-bold uppercase text-[9px] tracking-wider">Associated Resident</span>
                    <span className="text-[9px] bg-brand-surface text-brand-primary px-1.5 py-0.5 rounded font-extrabold font-mono">
                      {selectedTenant.id}
                    </span>
                  </div>
                  <div className="flex items-center space-x-2.5">
                    <div className="h-8 w-8 shrink-0 aspect-square bg-brand-surface border border-brand-border rounded-full flex items-center justify-center font-bold text-xs text-brand-primary">
                      {selectedTenant.name.split(' ').map(n => n[0]).join('')}
                    </div>
                    <div className="min-w-0">
                      <p className="font-extrabold text-brand-dark truncate">{selectedTenant.name}</p>
                      <p className="text-[10px] text-brand-stone font-semibold">{selectedTenant.roomNumber} ({selectedTenant.building})</p>
                    </div>
                  </div>
                </div>

                {/* Document Metadata Details */}
                <div className="space-y-3">
                  <h5 className="text-[9px] uppercase font-extrabold text-brand-stone tracking-wider">Document Metadata</h5>
                  <div className="space-y-2 text-[11px] font-semibold divide-y divide-brand-border/60">
                    <div className="flex justify-between py-1">
                      <span className="text-brand-stone">File Type</span>
                      <span className="text-brand-dark font-mono font-bold">
                        {isPdf ? 'PDF (Portable Document)' : isImage ? 'Image Document' : activePreviewDoc.fileType ? activePreviewDoc.fileType.toUpperCase() : 'Compliance Record'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1.5">
                      <span className="text-brand-stone">File Size</span>
                      <span className="text-brand-dark font-mono font-bold">
                        {activePreviewDoc.fileSize || (isRealFile ? 'Uploaded File' : 'Generated Document')}
                      </span>
                    </div>
                    <div className="flex justify-between py-1.5">
                      <span className="text-brand-stone">Vault Status</span>
                      <span className="text-brand-stone font-mono text-[9px] truncate max-w-[120px]">
                        {isRealFile ? 'Verified File' : 'Draft / Template'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1.5 items-center">
                      <span className="text-brand-stone">Audit Status</span>
                      {activePreviewDoc.docType === 'id' ? (
                        selectedTenant.idVerificationStatus === 'reviewed' || selectedTenant.idDocumentVerified === true || selectedTenant.isPiiWiped || selectedTenant.idDocumentUrl === PII_WIPED_LABEL ? (
                          <span className="text-[9px] bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full border border-emerald-200 font-extrabold whitespace-nowrap shrink-0">Reviewed ✅</span>
                        ) : selectedTenant.idVerificationStatus === 'rejected' ? (
                          <span className="text-[9px] bg-rose-50 text-rose-700 px-2.5 py-1 rounded-full border border-rose-200 font-extrabold whitespace-nowrap shrink-0">Flagged ❌</span>
                        ) : (
                          <span className="text-[9px] bg-amber-50 text-amber-700 px-2.5 py-1 rounded-full border border-amber-200 font-extrabold whitespace-nowrap shrink-0">Awaiting Review</span>
                        )
                      ) : activePreviewDoc.docType === 'contract' ? (
                        selectedTenant.contractVerified === true ? (
                          <span className="text-[9px] bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full border border-emerald-200 font-extrabold whitespace-nowrap shrink-0">Approved ✅</span>
                        ) : selectedTenant.contractVerificationStatus === 'rejected' || Boolean(selectedTenant.contractRejectionReason) ? (
                          <span className="text-[9px] bg-rose-50 text-rose-700 px-2.5 py-1 rounded-full border border-rose-200 font-extrabold whitespace-nowrap shrink-0">Flagged ❌</span>
                        ) : (
                          <span className="text-[9px] bg-amber-50 text-amber-700 px-2.5 py-1 rounded-full border border-amber-200 font-extrabold whitespace-nowrap shrink-0">Awaiting Review</span>
                        )
                      ) : (
                        <span className="text-[9px] bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full border border-emerald-200 font-extrabold whitespace-nowrap shrink-0">Active On Record</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Audit Actions Forms */}
                <div className="space-y-3 pt-2">
                  <h5 className="text-[9px] uppercase font-extrabold text-brand-stone tracking-wider">Verification Controls</h5>
                  
                  {!showRejectionForm ? (
                    <div className="flex flex-col space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!selectedTenant) return;
                          const isIdVerified = activePreviewDoc.docType === 'id' ? true : !!selectedTenant.idDocumentVerified;
                          const isContractVerified = activePreviewDoc.docType === 'contract' ? true : !!selectedTenant.contractVerified;
                          const willBeFullyVerified = isIdVerified && isContractVerified;

                          const updated: Tenant = {
                            ...selectedTenant,
                            ...(activePreviewDoc.docType === 'id' ? { 
                              idDocumentVerified: true,
                              idVerificationStatus: 'reviewed',
                              idRejectionReason: undefined,
                              piiReviewed: true,
                              piiReviewedAt: new Date().toISOString(),
                              piiWipedAt: new Date().toISOString(),
                              isPiiWiped: true,
                              idDocumentUrl: PII_WIPED_LABEL
                            } : {}),
                            ...(activePreviewDoc.docType === 'contract' ? {
                              contractVerified: true,
                              contractVerificationStatus: 'verified',
                              contractRejectionReason: undefined,
                            } : {}),
                            status: willBeFullyVerified && selectedTenant.status === 'Pending' ? 'Checked-In' : selectedTenant.status
                          };
                          onUpdateTenant(updated);
                          onAddActivity(
                            'tenant',
                            activePreviewDoc.docType === 'id' ? 'PII Reviewed & Purged' : 'Document Verified',
                            `Admin reviewed and verified ${activePreviewDoc.docType === 'id' ? 'Government ID / Passport PII' : activePreviewDoc.docType === 'contract' ? 'Lease Contract' : 'Compliance Document'} (${activePreviewDoc.fileName}) for resident ${selectedTenant.name}. Status updated to Reviewed.${activePreviewDoc.docType === 'id' ? ' Sensitive copy wiped within 48h policy.' : ''}${willBeFullyVerified ? ' All onboarding documents verified: Resident status shifted to Checked-In.' : ''}`
                          );
                          setActivePreviewDoc(null);
                          if (activePreviewDoc.docType === 'id') {
                            showToast(`Government ID / Passport reviewed! PII data wiped and status updated to Reviewed.`);
                          } else if (willBeFullyVerified) {
                            showToast(`All onboarding compliance documents verified! Resident ${selectedTenant.name} has been updated to Checked-In.`);
                          } else {
                            showToast(`Document has been marked as Approved & Verified!`);
                          }
                        }}
                        className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer"
                      >
                        <Check className="h-4 w-4" />
                        <span>{activePreviewDoc.docType === 'id' ? 'Review & Wipe PII (Status: Reviewed)' : 'Approve & Verify Document'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowRejectionForm(true);
                          setRejectionReason('');
                        }}
                        className="w-full py-2.5 bg-white hover:bg-rose-50 border border-brand-border text-rose-600 hover:border-rose-200 rounded-xl text-xs font-bold transition-colors flex items-center justify-center space-x-1.5 cursor-pointer"
                      >
                        <AlertTriangle className="h-4 w-4" />
                        <span>Reject / Flag Document</span>
                      </button>
                    </div>
                  ) : (
                    <div className="bg-rose-50/50 border border-rose-200 p-3 rounded-xl space-y-3 animate-fade-in text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-rose-800 font-bold uppercase text-[9px]">Rejection Feedbacks</span>
                        <button
                          type="button"
                          onClick={() => setShowRejectionForm(false)}
                          className="text-rose-500 hover:text-rose-700 text-[10px] font-bold"
                        >
                          Cancel
                        </button>
                      </div>
                      <div className="space-y-1">
                        <label className="block text-brand-stone text-[10px] font-bold uppercase">Reason for Flagging *</label>
                        <textarea
                          rows={3}
                          required
                          placeholder="e.g. Document copy is blurry and illegible, passport photo has reflections, or ID has expired."
                          value={rejectionReason}
                          onChange={(e) => setRejectionReason(e.target.value)}
                          className="w-full bg-white border border-rose-200 rounded-lg p-2.5 text-xs text-brand-dark focus:ring-1 focus:ring-rose-500 focus:outline-none placeholder-brand-stone/40"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (!rejectionReason.trim()) {
                            showToast("Please describe why this document is being rejected.", 'error');
                            return;
                          }
                          const updated: Tenant = {
                            ...selectedTenant,
                            ...(activePreviewDoc.docType === 'id' ? {
                              idDocumentVerified: false,
                              idVerificationStatus: 'rejected' as const,
                              idRejectionReason: rejectionReason.trim(),
                            } : {}),
                            ...(activePreviewDoc.docType === 'contract' ? {
                              contractVerified: false,
                              contractVerificationStatus: 'rejected' as const,
                              contractRejectionReason: rejectionReason.trim(),
                            } : {})
                          };
                          onUpdateTenant(updated);
                          onAddActivity(
                            'tenant',
                            'Document Flagged',
                            `Admin rejected ${activePreviewDoc.docType === 'id' ? 'Compliance ID' : activePreviewDoc.docType === 'contract' ? 'Lease Contract' : 'Compliance Document'} (${activePreviewDoc.fileName}) for resident ${selectedTenant.name}. Reason: "${rejectionReason}"`
                          );
                          setActivePreviewDoc(null);
                          showToast(`Document Rejected: Resident flagged with reason: "${rejectionReason}".`, 'warning');
                        }}
                        className="w-full py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center justify-center space-x-1.5 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Confirm Flag / Reject</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Secure Audit Notice */}
              <div className="pt-4 border-t border-brand-border/60 text-[9px] text-brand-stone leading-relaxed">
                <p className="flex items-center gap-1 font-bold text-brand-secondary">
                  <ShieldCheck className="h-3 w-3 text-brand-primary" />
                  <span>Audit Compliant & SSL Secure</span>
                </p>
                <p className="mt-0.5">
                  Previews of compliance documents are watermarked on-the-fly and rendered sandbox-side without resident data leak risk.
                </p>
              </div>
            </div>
          </div>
        </div>
      );
    })()}

      {/* Post-Upload Check-Out Confirmation Modal */}
      {showCheckOutConfirmationModal && pendingCheckOutTenant && (
        <div className="fixed inset-0 bg-slate-950/70 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl border border-brand-border max-w-lg w-full p-6 space-y-5 shadow-2xl animate-scale-up">
            {/* Modal Header */}
            <div className="flex justify-between items-start border-b border-brand-surface pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="p-2.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-xl shadow-2xs">
                  <LogOut className="h-5 w-5 text-amber-700" />
                </div>
                <div>
                  <h3 className="font-bold text-brand-dark text-base font-serif">Confirm Resident Check-Out</h3>
                  <p className="text-xs text-brand-stone">Departure inspection photos uploaded</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={handleCancelCheckOutModal}
                className="text-brand-stone hover:text-brand-dark cursor-pointer p-1 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Resident Card Banner */}
            <div className="p-3.5 bg-brand-surface/70 rounded-xl border border-brand-border flex items-center justify-between">
              <div>
                <span className="font-bold text-sm text-brand-dark block">{pendingCheckOutTenant.name}</span>
                <span className="text-[11px] text-brand-stone">
                  {formatSuiteLabel(pendingCheckOutTenant.roomNumber)} &bull; {pendingCheckOutTenant.building || 'Seven Rocks'}
                </span>
              </div>
              <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold rounded-full">
                Current: {pendingCheckOutTenant.status}
              </span>
            </div>

            {/* Thumbnails/Preview of Uploaded Check-Out Photos */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-brand-stone uppercase tracking-wider">
                <span>Uploaded Check-Out Photos ({recentCheckOutPhotos.length})</span>
                <span className="text-[10px] text-brand-secondary font-medium font-sans normal-case">Click photo to zoom</span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-44 overflow-y-auto p-1 bg-brand-surface/30 rounded-xl border border-brand-border/60">
                {recentCheckOutPhotos.map((imgUrl, i) => (
                  <div
                    key={`modal-co-img-${i}`}
                    className="relative group h-20 rounded-lg overflow-hidden border border-brand-border bg-white cursor-pointer shadow-xs"
                    onClick={() => setSelectedInspectionPhoto(imgUrl)}
                  >
                    <img
                      src={imgUrl}
                      alt={`Check-out photo ${i + 1}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                      <Eye className="h-4 w-4" />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Clear Confirmation Prompt */}
            <div className="p-3.5 bg-amber-50/90 border border-amber-200/90 rounded-xl space-y-1.5 text-xs text-amber-950">
              <div className="flex items-center space-x-1.5 font-bold text-amber-900">
                <AlertCircle className="h-4 w-4 text-amber-700 shrink-0" />
                <span>Check-out inspection images uploaded. Has {pendingCheckOutTenant.name} checked out?</span>
              </div>
              <p className="text-[11px] text-amber-900 leading-relaxed">
                Confirming check-out will attach these photos, update status to <strong>Checked-Out</strong>, move the resident to the <strong>Checked-Out</strong> directory, approve departure clearance, and start the 30/90-day privacy retention schedule.
              </p>
            </div>

            {(() => {
              const cl = pendingCheckOutTenant.verificationChecklist;
              const openInvoices = invoices.filter(i => i.tenantId === pendingCheckOutTenant.id && i.status !== 'Paid');
              const hasOpenCheckpoints = cl && (
                cl.rentReceived?.status !== 'Approved' ||
                cl.securityDeposit?.status !== 'Approved' ||
                cl.adminFee?.status !== 'Approved'
              );
              if (openInvoices.length === 0 && !hasOpenCheckpoints) return null;
              return (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl space-y-2 text-xs text-rose-900">
                  <p className="font-bold text-rose-950 flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                    <span>Open Balance / Verification Warning</span>
                  </p>
                  {openInvoices.length > 0 && (
                    <p className="text-[11px]">
                      <strong>{openInvoices.length} unpaid invoice(s)</strong> remain on file (€{openInvoices.reduce((s, i) => s + Number(i.totalAmount || 0), 0).toFixed(2)}).
                    </p>
                  )}
                  {hasOpenCheckpoints && (
                    <p className="text-[11px]">One or more onboarding payment checkpoints remain Pending.</p>
                  )}
                  <label className="flex items-start space-x-2 pt-1 border-t border-rose-200/70 cursor-pointer text-[11px] font-semibold">
                    <input
                      type="checkbox"
                      checked={acknowledgeCheckoutOpenBalances}
                      onChange={(e) => setAcknowledgeCheckoutOpenBalances(e.target.checked)}
                      className="mt-0.5 rounded text-rose-600 focus:ring-rose-500"
                    />
                    <span>Proceed with check-out despite open balances/checkpoints</span>
                  </label>
                </div>
              );
            })()}

            {/* Modal Actions */}
            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                onClick={handleCancelCheckOutModal}
                disabled={isConfirmingCheckOut}
                className="flex-1 py-2.5 bg-brand-surface hover:bg-brand-bg border border-brand-border text-brand-secondary rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Keep as Checked-In / Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCheckOutFromModal}
                disabled={
                  isConfirmingCheckOut ||
                  ((() => {
                    const cl = pendingCheckOutTenant.verificationChecklist;
                    const hasOpen =
                      invoices.some(i => i.tenantId === pendingCheckOutTenant.id && i.status !== 'Paid') ||
                      (cl && (cl.rentReceived?.status !== 'Approved' || cl.securityDeposit?.status !== 'Approved' || cl.adminFee?.status !== 'Approved'));
                    return Boolean(hasOpen) && !acknowledgeCheckoutOpenBalances;
                  })())
                }
                className="flex-1 py-2.5 bg-brand-primary hover:bg-[#4E4E37] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-brand flex items-center justify-center space-x-1.5 disabled:opacity-50"
              >
                {isConfirmingCheckOut ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Processing...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Confirm Check-Out</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Handover Inspection Photo Lightbox Modal */}
      {selectedInspectionPhoto && (
        <div className="fixed inset-0 bg-slate-950/90 flex items-center justify-center p-4 z-[100] backdrop-blur-md animate-fade-in">
          <div className="relative max-w-4xl w-full flex flex-col items-center">
            <button
              type="button"
              onClick={() => setSelectedInspectionPhoto(null)}
              className="absolute top-[-40px] right-0 text-white/80 hover:text-white p-2 rounded-full hover:bg-white/10 transition-colors flex items-center gap-1.5 text-xs font-bold cursor-pointer"
              title="Close Lightbox"
            >
              <X className="h-5 w-5" />
              <span>Close</span>
            </button>
            <div className="bg-white rounded-2xl border border-white/10 overflow-hidden p-2 shadow-2xl max-h-[80vh] flex items-center justify-center">
              <img 
                src={selectedInspectionPhoto} 
                alt="Property Handover Inspection Photograph" 
                className="max-h-[75vh] max-w-full object-contain rounded-xl"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="mt-3 text-center text-white/90 text-xs font-semibold tracking-wide font-sans">
              Property Handover Inspection Photograph • Seven Rocks Residence
            </div>
          </div>
        </div>
      )}

      {/* Seven Rocks CSV Export Center */}
      <CsvExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        initialDataset="tenants"
        tenants={tenants}
        onAddActivity={onAddActivity}
      />
    </div>
  </div>
);
}
