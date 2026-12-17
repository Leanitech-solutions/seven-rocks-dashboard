"use client";
import React, { useState, useMemo } from 'react';
import { 
  Download, 
  Calendar, 
  FileSpreadsheet, 
  X, 
  Receipt, 
  Users, 
  Sparkles, 
  Wrench, 
  ShieldCheck, 
  CheckCircle2, 
  AlertCircle,
  Clock,
  Layers,
  ChevronRight
} from 'lucide-react';
import { Invoice, Tenant, AddOnRequest, HousekeepingRequest, SupportTicket } from '../types';
import { getInvoiceDisplayNumber } from './BillingView';

export type ExportDatasetType = 
  | 'invoices' 
  | 'desk_settlement' 
  | 'tenants' 
  | 'addons' 
  | 'housekeeping' 
  | 'tickets' 
  | 'verification';

export type TimelineFilterMode = 'monthly' | 'custom' | 'quarterly' | 'ytd' | 'all';

export interface CsvExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDataset?: ExportDatasetType;
  invoices?: Invoice[];
  filteredInvoices?: Invoice[];
  filteredDeskLogs?: Invoice[];
  tenants?: Tenant[];
  addOnRequests?: AddOnRequest[];
  housekeepings?: HousekeepingRequest[];
  tickets?: SupportTicket[];
  onAddActivity?: (type: string, title: string, details: string) => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

/** Extract standard YYYY-MM-DD from any date string or ISO timestamp */
function extractDateOnly(dateStr?: string): string | null {
  if (!dateStr) return null;
  const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[1]}-${match[2]}-${match[3]}`;
  }
  const d = new Date(dateStr);
  if (!isNaN(d.getTime())) {
    return d.toISOString().split('T')[0];
  }
  return null;
}

/** Format cell with RFC-4180 quotes */
function formatCsvCell(val: any): string {
  if (val === undefined || val === null) return '""';
  const str = String(val).replace(/"/g, '""');
  return `"${str}"`;
}

/** Trigger file download with UTF-8 BOM for Excel / Numbers */
function triggerCsvDownload(csvString: string, filename: string) {
  const blob = new Blob(['\uFEFF' + csvString], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function CsvExportModal({
  isOpen,
  onClose,
  initialDataset = 'invoices',
  invoices = [],
  filteredInvoices,
  filteredDeskLogs,
  tenants = [],
  addOnRequests = [],
  housekeepings = [],
  tickets = [],
  onAddActivity
}: CsvExportModalProps) {
  const [selectedDataset, setSelectedDataset] = useState<ExportDatasetType>(initialDataset);
  const [matchScreenFilters, setMatchScreenFilters] = useState<boolean>(false);

  // Sync initial dataset when modal opens with a specific dataset
  React.useEffect(() => {
    if (isOpen && initialDataset) {
      setSelectedDataset(initialDataset);
      setMatchScreenFilters(
        (initialDataset === 'invoices' && Array.isArray(filteredInvoices)) ||
        (initialDataset === 'desk_settlement' && Array.isArray(filteredDeskLogs))
      );
    }
  }, [isOpen, initialDataset, filteredInvoices, filteredDeskLogs]);

  // Current date defaults
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthIdx = now.getMonth(); // 0-indexed (10 = November)

  // Timeline State (Defaults to Monthly)
  const [filterMode, setFilterMode] = useState<TimelineFilterMode>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonthIdx);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedQuarter, setSelectedQuarter] = useState<number>(Math.floor(currentMonthIdx / 3) + 1);
  const [customStartDate, setCustomStartDate] = useState<string>(
    `${currentYear}-${String(currentMonthIdx + 1).padStart(2, '0')}-01`
  );
  const [customEndDate, setCustomEndDate] = useState<string>(
    new Date(currentYear, currentMonthIdx + 1, 0).toISOString().split('T')[0]
  );
  const [tenantFilterMode, setTenantFilterMode] = useState<'active' | 'started'>('active');

  // Compute effective date range
  const { startDate, endDate, timelineLabel, filenameTimeline } = useMemo(() => {
    if (filterMode === 'all') {
      return {
        startDate: '1970-01-01',
        endDate: '2099-12-31',
        timelineLabel: 'All-Time (Full History)',
        filenameTimeline: 'All_Time'
      };
    }

    if (filterMode === 'monthly') {
      const monthStr = String(selectedMonth + 1).padStart(2, '0');
      const start = `${selectedYear}-${monthStr}-01`;
      const lastDay = new Date(selectedYear, selectedMonth + 1, 0).getDate();
      const end = `${selectedYear}-${monthStr}-${String(lastDay).padStart(2, '0')}`;
      const mName = MONTH_NAMES[selectedMonth];
      return {
        startDate: start,
        endDate: end,
        timelineLabel: `${mName} ${selectedYear} (${start} to ${end})`,
        filenameTimeline: `${mName}_${selectedYear}`
      };
    }

    if (filterMode === 'quarterly') {
      const startMonth = (selectedQuarter - 1) * 3;
      const endMonth = startMonth + 2;
      const start = `${selectedYear}-${String(startMonth + 1).padStart(2, '0')}-01`;
      const lastDay = new Date(selectedYear, endMonth + 1, 0).getDate();
      const end = `${selectedYear}-${String(endMonth + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      return {
        startDate: start,
        endDate: end,
        timelineLabel: `Q${selectedQuarter} ${selectedYear} (${start} to ${end})`,
        filenameTimeline: `Q${selectedQuarter}_${selectedYear}`
      };
    }

    if (filterMode === 'ytd') {
      const start = `${selectedYear}-01-01`;
      const end = `${selectedYear}-12-31`;
      return {
        startDate: start,
        endDate: end,
        timelineLabel: `Full Year ${selectedYear} (${start} to ${end})`,
        filenameTimeline: `FullYear_${selectedYear}`
      };
    }

    // Custom
    return {
      startDate: customStartDate || '1970-01-01',
      endDate: customEndDate || '2099-12-31',
      timelineLabel: `Custom Range (${customStartDate} to ${customEndDate})`,
      filenameTimeline: `Custom_${customStartDate}_to_${customEndDate}`
    };
  }, [filterMode, selectedMonth, selectedYear, selectedQuarter, customStartDate, customEndDate]);

  // Dataset configurations & Filtered records
  const datasetConfig = useMemo(() => {
    return {
      invoices: {
        id: 'invoices',
        title: 'Invoices & Financial Report',
        description: 'Tenant billing ledger, base rent, surcharge, add-ons, VAT splits, and payment status.',
        icon: Receipt,
        records: (matchScreenFilters && Array.isArray(filteredInvoices) ? filteredInvoices : invoices).filter(inv => {
          if (filterMode === 'all' || matchScreenFilters) return true;
          const d = extractDateOnly(inv.date) || extractDateOnly(inv.dueDate);
          return d ? d >= startDate && d <= endDate : false;
        }),
        getTotalAmount: (recs: Invoice[]) => recs.reduce((sum, i) => sum + (i.totalAmount || 0), 0)
      },
      desk_settlement: {
        id: 'desk_settlement',
        title: 'Desk Settlement Log',
        description: 'Physical front desk payment receipts (Cash, Terminal Card, Desk settlements).',
        icon: Receipt,
        records: (
          matchScreenFilters && Array.isArray(filteredDeskLogs)
            ? filteredDeskLogs
            : invoices.filter(inv => inv.status === 'Paid' && inv.paymentChannel !== 'Online')
        ).filter(inv => {
          if (filterMode === 'all' || matchScreenFilters) return true;
          const d = extractDateOnly(inv.paymentDate) || extractDateOnly(inv.date) || extractDateOnly(inv.dueDate);
          return d ? d >= startDate && d <= endDate : false;
        }),
        getTotalAmount: (recs: Invoice[]) => recs.reduce((sum, i) => sum + (i.totalAmount || 0), 0)
      },
      tenants: {
        id: 'tenants',
        title: 'Resident Leasehold Directory',
        description: 'Resident directory, suite allocations, monthly rents, lease terms, and PII verification status.',
        icon: Users,
        records: tenants.filter(t => {
          if (filterMode === 'all') return true;
          const start = extractDateOnly(t.contractStartDate);
          const end = extractDateOnly(t.contractEndDate);
          if (tenantFilterMode === 'started') {
            return start ? start >= startDate && start <= endDate : false;
          }
          // Active in period
          if (!start && !end) return false;
          const s = start || '1970-01-01';
          const e = end || '2099-12-31';
          return s <= endDate && e >= startDate;
        }),
        getTotalAmount: (recs: Tenant[]) => recs.reduce((sum, t) => sum + (t.monthlyRent || 0), 0)
      },
      addons: {
        id: 'addons',
        title: 'Add-on Service Requests',
        description: 'Requests for gym, laundry, parking, kitchen packs, coworking allowances, and front-desk invoices.',
        icon: Sparkles,
        records: addOnRequests.filter(r => {
          if (filterMode === 'all') return true;
          const d = extractDateOnly(r.requestDate) || extractDateOnly(r.paymentDate);
          return d ? d >= startDate && d <= endDate : false;
        }),
        getTotalAmount: (recs: AddOnRequest[]) => recs.reduce((sum, r) => sum + (r.priceValue || 0), 0)
      },
      housekeeping: {
        id: 'housekeeping',
        title: 'Housekeeping Cleaning Schedule',
        description: 'Routine room cleanings, turnover cleans, sanitary bookings, linen changes, and staff schedules.',
        icon: Layers,
        records: housekeepings.filter(h => {
          if (filterMode === 'all') return true;
          const d = extractDateOnly(h.scheduleDate) || extractDateOnly(h.requestedAt);
          return d ? d >= startDate && d <= endDate : false;
        }),
        getTotalAmount: (recs: HousekeepingRequest[]) => recs.reduce((sum, h) => sum + (h.priceValue || 0), 0)
      },
      tickets: {
        id: 'tickets',
        title: 'Maintenance & Support Tickets',
        description: 'Resident facility support requests, priority levels, categories, and resolution logs.',
        icon: Wrench,
        records: tickets.filter(t => {
          if (filterMode === 'all') return true;
          const d = extractDateOnly(t.createdAt);
          return d ? d >= startDate && d <= endDate : false;
        }),
        getTotalAmount: () => 0
      },
      verification: {
        id: 'verification',
        title: 'Staff Verification Checklist',
        description: 'Move-in compliance, first rent clearance, deposit receipt, admin fee, and departure inspection.',
        icon: ShieldCheck,
        records: tenants.filter(t => {
          if (filterMode === 'all') return true;
          const start = extractDateOnly(t.contractStartDate);
          return start ? start >= startDate && start <= endDate : false;
        }),
        getTotalAmount: () => 0
      }
    };
  }, [invoices, tenants, addOnRequests, housekeepings, tickets, filterMode, startDate, endDate, tenantFilterMode]);

  const activeDatasetObj = datasetConfig[selectedDataset];
  const matchingRecords = activeDatasetObj.records;
  const totalFinancialAmount = activeDatasetObj.getTotalAmount(matchingRecords as any);

  // Quick preset month setter
  const handleSetQuickMonth = (offsetMonths: number) => {
    setFilterMode('monthly');
    const targetDate = new Date(currentYear, currentMonthIdx + offsetMonths, 1);
    setSelectedYear(targetDate.getFullYear());
    setSelectedMonth(targetDate.getMonth());
  };

  // Perform CSV Generation
  const handleExport = () => {
    let headers: string[] = [];
    let rows: any[][] = [];
    const timestampStr = new Date().toISOString().split('T')[0];

    switch (selectedDataset) {
      case 'invoices': {
        headers = [
          'Invoice Number',
          'Database ID',
          'Tenant Name',
          'Suite/Room',
          'Building',
          'Issue Date',
          'Due Date',
          'Rent Amount (€)',
          'Extra Surcharge (€)',
          'Add-on Total (€)',
          'Admin Fee (€)',
          'Deposit Amount (€)',
          'Subtotal (€)',
          'VAT Rate (%)',
          'VAT Amount (€)',
          'Total Amount (€)',
          'Status',
          'Payment Method',
          'Payment Channel',
          'Notes'
        ];
        rows = (matchingRecords as Invoice[]).map(inv => [
          getInvoiceDisplayNumber(inv),
          inv.id,
          inv.tenantName,
          inv.roomNumber,
          inv.building,
          inv.date,
          inv.dueDate,
          (inv.rentAmount ?? 0).toFixed(2),
          (inv.extraPersonSurcharge || 0).toFixed(2),
          (inv.addOnTotal || 0).toFixed(2),
          (inv.adminFee || 0).toFixed(2),
          (inv.depositAmount || 0).toFixed(2),
          (inv.subtotal ?? 0).toFixed(2),
          inv.vatRate ?? 0,
          (inv.vatAmount ?? 0).toFixed(2),
          (inv.totalAmount ?? 0).toFixed(2),
          inv.status,
          inv.paymentMethod || 'Unpaid',
          inv.paymentChannel || 'N/A',
          inv.notes || ''
        ]);
        break;
      }

      case 'desk_settlement': {
        headers = [
          'Receipt Number',
          'Database ID',
          'Tenant Name',
          'Suite/Room',
          'Building',
          'Payment Date',
          'Amount Paid (€)',
          'Payment Method',
          'Channel',
          'Status',
          'Notes'
        ];
        rows = (matchingRecords as Invoice[]).map(inv => [
          getInvoiceDisplayNumber(inv),
          inv.id,
          inv.tenantName,
          inv.roomNumber,
          inv.building,
          inv.paymentDate || inv.date,
          (inv.totalAmount ?? 0).toFixed(2),
          inv.paymentMethod || 'Desk Cash / Terminal',
          inv.paymentChannel || 'Desk',
          inv.status,
          inv.notes || ''
        ]);
        break;
      }

      case 'tenants': {
        headers = [
          'Tenant ID',
          'Full Name',
          'Email',
          'Phone',
          'Suite/Room',
          'Building/Location',
          'Property Type',
          'Status',
          'Lease Start Date',
          'Lease End Date',
          'Contract Length (Months)',
          'Monthly Base Rent (€)',
          'Security Deposit (€)',
          'Deposit Status',
          'PII Review Status',
          'Co-Occupancy',
          'Created At'
        ];
        rows = (matchingRecords as Tenant[]).map(t => [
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
          t.depositStatus,
          t.idVerificationStatus || (t.idDocumentVerified ? 'reviewed' : 'pending'),
          t.hasExtraPerson ? `Yes (${t.extraPersonName || 'Additional Person'})` : 'No (Single)',
          t.createdAt || ''
        ]);
        break;
      }

      case 'addons': {
        headers = [
          'Request ID',
          'Resident Name',
          'Suite/Room',
          'Building',
          'Service Requested',
          'Category',
          'Recurring Frequency',
          'Requested Date',
          'Price Details',
          'Price (€)',
          'Approval Status',
          'Payment Option',
          'Payment Status',
          'Payment Channel',
          'Payment Date'
        ];
        rows = (matchingRecords as AddOnRequest[]).map(req => [
          req.id,
          req.tenantName,
          req.roomNumber,
          req.building || '',
          req.serviceName,
          req.category,
          req.recurring || 'None / One-Time',
          req.requestDate,
          req.priceDetails,
          req.priceValue,
          req.status,
          req.paymentOption || 'Request Invoice (Pay at Desk)',
          req.paymentStatus || 'Unpaid',
          req.paymentChannel || 'Desk',
          req.paymentDate || ''
        ]);
        break;
      }

      case 'housekeeping': {
        headers = [
          'Schedule ID',
          'Resident Name',
          'Suite/Room',
          'Building',
          'Scheduled Date',
          'Requested On',
          'Frequency',
          'Rate (€)',
          'Status',
          'Notes'
        ];
        rows = (matchingRecords as HousekeepingRequest[]).map(h => [
          h.id,
          h.tenantName,
          h.roomNumber,
          h.building || '',
          h.scheduleDate,
          h.requestedAt,
          h.frequency,
          h.priceValue,
          h.status,
          h.notes || ''
        ]);
        break;
      }

      case 'tickets': {
        headers = [
          'Ticket ID',
          'Resident Name',
          'Suite/Room',
          'Building',
          'Subject',
          'Category',
          'Priority',
          'Status',
          'Created Date',
          'Description'
        ];
        rows = (matchingRecords as SupportTicket[]).map(t => [
          t.id,
          t.tenantName,
          t.roomNumber,
          t.building || '',
          t.subject,
          t.category,
          t.priority,
          t.status,
          t.createdAt,
          t.description
        ]);
        break;
      }

      case 'verification': {
        headers = [
          'Tenant ID',
          'Resident Name',
          'Suite/Room',
          'Building',
          'Lease Start Date',
          'Lease End Date',
          'Rent Received Status',
          'Security Deposit Status',
          'One-Time Admin Fee Status',
          'Departure Inspection Status',
          'Overall Verification Status'
        ];
        rows = (matchingRecords as Tenant[]).map(t => {
          const chk = t.verificationChecklist || {
            rentReceived: { status: 'Pending' },
            securityDeposit: { status: 'Pending' },
            adminFee: { status: 'Pending' },
            finalDeparture: { status: 'Pending' }
          };
          const allApproved = 
            chk.rentReceived?.status === 'Approved' && 
            chk.securityDeposit?.status === 'Approved' && 
            chk.adminFee?.status === 'Approved';
          return [
            t.id,
            t.name,
            t.roomNumber,
            t.propertyLocation || t.building,
            t.contractStartDate,
            t.contractEndDate,
            chk.rentReceived?.status || 'Pending',
            chk.securityDeposit?.status || (t.depositStatus === 'Paid' ? 'Approved' : 'Pending'),
            chk.adminFee?.status || 'Pending',
            chk.finalDeparture?.status || 'Pending',
            allApproved ? 'Verified & Compliant' : 'Pending Review'
          ];
        });
        break;
      }
    }

    const csvContent = [
      headers.map(formatCsvCell).join(','),
      ...rows.map(row => row.map(formatCsvCell).join(','))
    ].join('\r\n');

    const filename = `Seven_Rocks_${selectedDataset}_${filenameTimeline}_${timestampStr}.csv`;
    triggerCsvDownload(csvContent, filename);

    if (onAddActivity) {
      onAddActivity(
        'billing',
        `Exported CSV: ${activeDatasetObj.title}`,
        `Staff exported ${matchingRecords.length} records for timeline "${timelineLabel}" to ${filename}.`
      );
    }

    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-dark/40 backdrop-blur-xs animate-fade-in">
      <div 
        className="bg-white rounded-3xl border border-brand-border shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh] animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-brand-border bg-brand-surface/50 flex justify-between items-center">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-orange-100 border border-orange-200 flex items-center justify-center text-natural-orange shadow-2xs">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-serif font-bold text-brand-dark">Seven Rocks CSV Export Center</h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-natural-orange text-white uppercase tracking-wider">
                  Timeline Filter
                </span>
              </div>
              <p className="text-xs text-brand-secondary">
                Export audit-ready CSV spreadsheets with targeted monthly or custom timelines.
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 text-brand-stone hover:text-brand-dark hover:bg-brand-surface rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body: Split Pane */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
          
          {/* Left Column: Dataset Selection (5 cols) */}
          <div className="md:col-span-5 space-y-3">
            <label className="text-[11px] font-bold text-brand-secondary uppercase tracking-wider block">
              1. Select Target Dataset
            </label>
            <div className="space-y-1.5">
              {(Object.keys(datasetConfig) as ExportDatasetType[]).map((key) => {
                const ds = datasetConfig[key];
                const IconComponent = ds.icon;
                const isSelected = selectedDataset === ds.id;
                return (
                  <button
                    key={ds.id}
                    onClick={() => setSelectedDataset(ds.id as ExportDatasetType)}
                    className={`w-full text-left p-3 rounded-2xl border transition-all flex items-start space-x-3 cursor-pointer ${
                      isSelected
                        ? 'border-natural-orange bg-orange-50/60 shadow-xs ring-1 ring-natural-orange/30'
                        : 'border-brand-border hover:border-brand-stone bg-white hover:bg-brand-surface/40'
                    }`}
                  >
                    <div className={`p-2 rounded-xl mt-0.5 shrink-0 ${
                      isSelected ? 'bg-natural-orange text-white' : 'bg-brand-surface text-brand-secondary'
                    }`}>
                      <IconComponent className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-bold ${isSelected ? 'text-brand-dark' : 'text-brand-secondary'}`}>
                          {ds.title}
                        </span>
                        {isSelected && <ChevronRight className="w-3.5 h-3.5 text-natural-orange shrink-0" />}
                      </div>
                      <p className="text-[10.5px] text-brand-stone line-clamp-1 mt-0.5">
                        {ds.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Timeline Filter & Download Preview (7 cols) */}
          <div className="md:col-span-7 space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              
              {/* Timeline Mode Tabs */}
              <div>
                <label className="text-[11px] font-bold text-brand-secondary uppercase tracking-wider block mb-2">
                  2. Choose Specific Timeline (Most Important: Monthly)
                </label>

                {/* Filter Mode Buttons */}
                {((selectedDataset === 'invoices' && Array.isArray(filteredInvoices)) ||
                  (selectedDataset === 'desk_settlement' && Array.isArray(filteredDeskLogs))) && (
                  <label className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-brand-dark bg-orange-50/60 border border-orange-200 px-3 py-2 rounded-xl cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={matchScreenFilters}
                      onChange={(e) => setMatchScreenFilters(e.target.checked)}
                      className="rounded border-brand-border text-natural-orange focus:ring-natural-orange accent-[#F27D26]"
                    />
                    <span>Match current on-screen table filters &amp; search</span>
                  </label>
                )}
                <div className="grid grid-cols-4 gap-1 p-1 bg-brand-surface rounded-xl border border-brand-border text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setFilterMode('monthly')}
                    className={`py-1.5 px-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
                      filterMode === 'monthly'
                        ? 'bg-white text-natural-orange shadow-2xs font-bold border border-brand-border'
                        : 'text-brand-secondary hover:text-brand-dark'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Monthly</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFilterMode('quarterly')}
                    className={`py-1.5 px-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
                      filterMode === 'quarterly'
                        ? 'bg-white text-natural-orange shadow-2xs font-bold border border-brand-border'
                        : 'text-brand-secondary hover:text-brand-dark'
                    }`}
                  >
                    <span>Quarterly</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFilterMode('custom')}
                    className={`py-1.5 px-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
                      filterMode === 'custom'
                        ? 'bg-white text-natural-orange shadow-2xs font-bold border border-brand-border'
                        : 'text-brand-secondary hover:text-brand-dark'
                    }`}
                  >
                    <span>Custom</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFilterMode('all')}
                    className={`py-1.5 px-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
                      filterMode === 'all'
                        ? 'bg-white text-natural-orange shadow-2xs font-bold border border-brand-border'
                        : 'text-brand-secondary hover:text-brand-dark'
                    }`}
                  >
                    <span>All Time</span>
                  </button>
                </div>
              </div>

              {/* Monthly Controls */}
              {filterMode === 'monthly' && (
                <div className="p-4 bg-brand-surface/40 rounded-2xl border border-brand-border space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-brand-dark flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-natural-orange" />
                      Quick Presets:
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSetQuickMonth(-1)}
                        className="px-2.5 py-1 text-[10.5px] rounded-lg border border-brand-border bg-white hover:bg-brand-surface font-semibold text-brand-dark transition-colors"
                      >
                        Last Month ({MONTH_NAMES[(currentMonthIdx + 11) % 12].slice(0, 3)})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetQuickMonth(0)}
                        className="px-2.5 py-1 text-[10.5px] rounded-lg border border-natural-orange bg-orange-50 font-bold text-natural-orange shadow-2xs transition-colors"
                      >
                        This Month ({MONTH_NAMES[currentMonthIdx].slice(0, 3)})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetQuickMonth(1)}
                        className="px-2.5 py-1 text-[10.5px] rounded-lg border border-brand-border bg-white hover:bg-brand-surface font-semibold text-brand-dark transition-colors"
                      >
                        Next Month ({MONTH_NAMES[(currentMonthIdx + 1) % 12].slice(0, 3)})
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="text-[10.5px] font-semibold text-brand-secondary block mb-1">
                        Select Month:
                      </label>
                      <select
                        value={selectedMonth}
                        onChange={(e) => setSelectedMonth(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-white border border-brand-border rounded-xl text-xs font-semibold text-brand-dark focus:ring-2 focus:ring-natural-orange focus:outline-none"
                      >
                        {MONTH_NAMES.map((name, idx) => (
                          <option key={name} value={idx}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10.5px] font-semibold text-brand-secondary block mb-1">
                        Select Year:
                      </label>
                      <select
                        value={selectedYear}
                        onChange={(e) => setSelectedYear(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-white border border-brand-border rounded-xl text-xs font-semibold text-brand-dark focus:ring-2 focus:ring-natural-orange focus:outline-none"
                      >
                        {[2024, 2025, 2026, 2027, 2028].map(y => (
                          <option key={y} value={y}>{y}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Quarterly Controls */}
              {filterMode === 'quarterly' && (
                <div className="p-4 bg-brand-surface/40 rounded-2xl border border-brand-border grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10.5px] font-semibold text-brand-secondary block mb-1">Quarter:</label>
                    <select
                      value={selectedQuarter}
                      onChange={(e) => setSelectedQuarter(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-white border border-brand-border rounded-xl text-xs font-semibold text-brand-dark focus:ring-2 focus:ring-natural-orange focus:outline-none"
                    >
                      <option value={1}>Q1 (Jan 1 - Mar 31)</option>
                      <option value={2}>Q2 (Apr 1 - Jun 30)</option>
                      <option value={3}>Q3 (Jul 1 - Sep 30)</option>
                      <option value={4}>Q4 (Oct 1 - Dec 31)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10.5px] font-semibold text-brand-secondary block mb-1">Year:</label>
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-white border border-brand-border rounded-xl text-xs font-semibold text-brand-dark focus:ring-2 focus:ring-natural-orange focus:outline-none"
                    >
                      {[2024, 2025, 2026, 2027, 2028].map(y => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Custom Date Range Controls */}
              {filterMode === 'custom' && (
                <div className="p-4 bg-brand-surface/40 rounded-2xl border border-brand-border grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10.5px] font-semibold text-brand-secondary block mb-1">From (Start Date):</label>
                    <input
                      type="date"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-brand-border rounded-xl text-xs font-semibold text-brand-dark focus:ring-2 focus:ring-natural-orange focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] font-semibold text-brand-secondary block mb-1">To (End Date):</label>
                    <input
                      type="date"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-brand-border rounded-xl text-xs font-semibold text-brand-dark focus:ring-2 focus:ring-natural-orange focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Extra Tenant filter toggle if Tenants dataset is selected */}
              {selectedDataset === 'tenants' && filterMode !== 'all' && (
                <div className="flex items-center gap-2 px-3 py-2 bg-white rounded-xl border border-brand-border text-xs">
                  <span className="text-[11px] font-semibold text-brand-secondary">Match Residents:</span>
                  <button
                    type="button"
                    onClick={() => setTenantFilterMode('active')}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      tenantFilterMode === 'active'
                        ? 'bg-brand-primary text-white'
                        : 'bg-brand-surface text-brand-secondary'
                    }`}
                  >
                    Active During Period
                  </button>
                  <button
                    type="button"
                    onClick={() => setTenantFilterMode('started')}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      tenantFilterMode === 'started'
                        ? 'bg-brand-primary text-white'
                        : 'bg-brand-surface text-brand-secondary'
                    }`}
                  >
                    Lease Started in Period
                  </button>
                </div>
              )}

              {/* Real-time Match Summary Card */}
              <div className="p-4 rounded-2xl border border-brand-border bg-white space-y-2">
                <div className="flex justify-between items-center border-b border-brand-border pb-2.5">
                  <span className="text-xs font-semibold text-brand-secondary">Target Timeline:</span>
                  <span className="text-xs font-mono font-bold text-brand-dark bg-brand-surface px-2 py-0.5 rounded-lg border border-brand-border">
                    {timelineLabel}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-xs font-semibold text-brand-secondary">Matching Records:</span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    matchingRecords.length > 0 
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}>
                    {matchingRecords.length} {matchingRecords.length === 1 ? 'record' : 'records'}
                  </span>
                </div>

                {totalFinancialAmount > 0 && (
                  <div className="flex justify-between items-center pt-1 border-t border-brand-border/60">
                    <span className="text-xs font-semibold text-brand-secondary">Total Value:</span>
                    <span className="text-xs font-mono font-bold text-brand-primary">
                      €{totalFinancialAmount.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                )}
              </div>

            </div>

          </div>

        </div>

        {/* Modal Footer / Action Bar */}
        <div className="px-6 py-4 border-t border-brand-border bg-brand-surface/50 flex items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-brand-stone">
            Format: <span className="font-semibold text-brand-dark">RFC-4180 CSV with UTF-8 BOM</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-brand-border hover:bg-white rounded-xl text-xs font-semibold text-brand-secondary transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={matchingRecords.length === 0}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-all cursor-pointer ${
                matchingRecords.length > 0
                  ? 'bg-natural-orange hover:bg-orange-600 text-white shadow-orange-500/20 hover:scale-[1.01]'
                  : 'bg-brand-surface text-brand-stone border border-brand-border cursor-not-allowed opacity-60'
              }`}
            >
              <Download className="w-4 h-4" />
              <span>Download {activeDatasetObj.title} CSV ({matchingRecords.length})</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
