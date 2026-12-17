"use client";

import React, { useState, useMemo, useEffect } from 'react';
import HelpTooltip from './HelpTooltip';
import { LEGAL_ENTITY } from '../lib/legalEntity';
import { 
  FileText, 
  Upload, 
  Download, 
  CheckCircle2, 
  AlertTriangle, 
  Building2, 
  User, 
  Calendar, 
  Plus, 
  Trash2, 
  Eye, 
  Printer, 
  Receipt, 
  FileSpreadsheet,
  Calculator,
  Lock,
  Sparkles,
  Edit3,
  RotateCcw,
  ShieldAlert,
  Image as ImageIcon,
  Landmark,
  Send,
  Clock,
  X
} from 'lucide-react';
import { Tenant, Invoice } from '../types';
import { SevenRocksLogo } from './SevenRocksLogo';
import { addLeaseMonths, calculateLeaseMonths, getTodayIsoDate } from '../lib/dates';
import { FEATURES } from '../lib/features';
import { getDefaultMonthlyRentForPropertyType, resolveInvoiceDisplayNumber } from '../lib/formatId';

interface DocumentGeneratorViewProps {
  tenants: Tenant[];
  invoices: Invoice[];
  onCreateInvoice?: (invoice: any) => Promise<any>;
  onSendInvoiceToTenant?: (invoiceId: string, email?: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  onUpdateTenant?: (updatedTenant: Tenant) => Promise<void> | void;
  onAddActivity?: (type: 'tenant' | 'billing' | 'ticket' | 'notification' | 'addon', action: string, details: string) => void;
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  amount: string;
  vatPercent: string;
  vatAmount: string;
  extraTaxes: string;
  total: string;
}

export interface InvoiceMetadata {
  invoiceNumber: string;
  invDate: string;
  dueDate: string;
  stayPeriod: string;
  guestCount: string;
  tenantName: string;
  accommodation: string;
  tenantEmail: string;
  tenantPhone: string;
  tenantUid: string;
}

export interface CompanyDetails {
  name: string;
  logoUrl: string;
  addressLine1: string;
  addressCity: string;
  fullAddress: string;
  email: string;
  infoEmail: string;
  phone: string;
  uidNr: string;
  bank: string;
  accountName: string;
  iban: string;
  bic: string;
  tagline: string;
}

// Approved Official Company & Banking Credentials (derived from canonical LEGAL_ENTITY)
export const OFFICIAL_COMPANY_DETAILS: CompanyDetails = {
  name: LEGAL_ENTITY.legalName,
  logoUrl: '',
  addressLine1: `${LEGAL_ENTITY.streetAddress} ${LEGAL_ENTITY.postalCode}`,
  addressCity: LEGAL_ENTITY.city,
  fullAddress: LEGAL_ENTITY.fullAddress,
  email: LEGAL_ENTITY.salesEmail,
  infoEmail: LEGAL_ENTITY.generalEmail,
  phone: LEGAL_ENTITY.phone,
  uidNr: LEGAL_ENTITY.uidNr,
  bank: LEGAL_ENTITY.bank.name,
  accountName: LEGAL_ENTITY.bank.accountName,
  iban: LEGAL_ENTITY.bank.iban,
  bic: LEGAL_ENTITY.bank.bic,
  tagline: 'Thank you for choosing Seven Rocks Vienna!'
};

export default function DocumentGeneratorView({
  tenants,
  invoices,
  onCreateInvoice,
  onSendInvoiceToTenant,
  onUpdateTenant,
  onAddActivity
}: DocumentGeneratorViewProps) {
  const [docType, setDocType] = useState<'invoice' | 'extension'>('invoice');
  const [selectedTenantId, setSelectedTenantId] = useState<string>(tenants[0]?.id || 'none');
  const [canIssueInvoices, setCanIssueInvoices] = useState(true);

  // Tracking last generated invoice for explicit "Send to Tenant" option
  const [lastGeneratedInvoice, setLastGeneratedInvoice] = useState<{
    id: string;
    invoiceNumber: string;
    tenantName: string;
    tenantEmail: string;
    sent: boolean;
    sentAt?: string;
  } | null>(null);
  const [isSendingToTenant, setIsSendingToTenant] = useState<boolean>(false);

  // Custom Company & Banking Details State (Editable with confirmatory button)
  const [isCustomCompanyEnabled, setIsCustomCompanyEnabled] = useState<boolean>(false);
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [companyDetails, setCompanyDetails] = useState<CompanyDetails>(() => ({ ...OFFICIAL_COMPANY_DETAILS }));

  const handleUpdateCompanyDetail = (key: keyof CompanyDetails, value: string) => {
    setCompanyDetails(prev => {
      const updated = { ...prev, [key]: value };
      if (key === 'addressLine1' || key === 'addressCity') {
        const line1 = key === 'addressLine1' ? value : prev.addressLine1;
        const city = key === 'addressCity' ? value : prev.addressCity;
        updated.fullAddress = `${line1} ${city} AT`.trim();
      }
      return updated;
    });
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please upload an image file (PNG, JPG, SVG, WebP)');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (result) {
        handleUpdateCompanyDetail('logoUrl', result);
        showToast('Custom logo uploaded successfully');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResetToOfficialCompany = () => {
    setCompanyDetails({ ...OFFICIAL_COMPANY_DETAILS });
    showToast('Reset company & banking details to official standard');
  };

  const handleDisableCustomCompany = () => {
    setCompanyDetails({ ...OFFICIAL_COMPANY_DETAILS });
    setIsCustomCompanyEnabled(false);
    showToast('Custom company details disabled. Using official credentials.');
  };

  useEffect(() => {
    fetch('/api/me')
      .then(r => r.json())
      .then(data => {
        if (data.user) {
          const role = data.user.role;
          const depts = Array.isArray(data.user.department) ? data.user.department : [];
          const isSuperAdmin = role === 'super_admin';
          const isFinance = role === 'finance' || depts.includes('finance') || depts.includes('billing');
          const isOpsOnly = (role === 'operations' || depts.includes('operations')) && !isFinance && !isSuperAdmin;
          if (isOpsOnly) {
            setCanIssueInvoices(false);
            setDocType('extension');
          }
        }
      })
      .catch(() => {});
  }, []);

  // Helper to format date as YYYY-MM-DD
  const formatDate = (date: Date) => date.toISOString().split('T')[0];

  const defaultIssueDate = useMemo(() => getTodayIsoDate(), []);
  const defaultDueDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const nextDefaultInvoiceNumber = useMemo(() => {
    const year = new Date().getFullYear();
    const prefix = `SR${year}`;
    let maxSeq = 10000;
    for (const inv of invoices) {
      const displayNo = resolveInvoiceDisplayNumber(inv);
      const match = displayNo.match(new RegExp(`^${prefix}(\\d+)$`, 'i'));
      if (match) {
        const seq = parseInt(match[1], 10);
        if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
      }
    }
    return `${prefix}${String(maxSeq + 1).padStart(5, '0')}`;
  }, [invoices]);

  const buildLineItemsForTenant = (tenant?: Tenant | null): InvoiceLineItem[] => {
    const baseRent = tenant
      ? (tenant.monthlyRent ?? getDefaultMonthlyRentForPropertyType(tenant.propertyType))
      : 1200;
    const baseVat = Number((baseRent * 0.1).toFixed(2));
    const items: InvoiceLineItem[] = [
      {
        id: 'item-1',
        description: 'Monthly Serviced Residence Fee',
        amount: baseRent.toFixed(2),
        vatPercent: '10%',
        vatAmount: baseVat.toFixed(2),
        extraTaxes: '0.00',
        total: (baseRent + baseVat).toFixed(2),
      },
    ];
    if (tenant?.hasExtraPerson) {
      const extraAmt = 100;
      const extraVat = Number((extraAmt * 0.1).toFixed(2));
      items.push({
        id: 'item-2',
        description: 'Co-occupant Extra Surcharge',
        amount: extraAmt.toFixed(2),
        vatPercent: '10%',
        vatAmount: extraVat.toFixed(2),
        extraTaxes: '0.00',
        total: (extraAmt + extraVat).toFixed(2),
      });
    }
    return items;
  };

  const isManualTenant = selectedTenantId === 'none' || selectedTenantId === '';

  const selectedTenant = useMemo(() => {
    if (isManualTenant) return null;
    return tenants.find(t => t.id === selectedTenantId) || null;
  }, [tenants, selectedTenantId, isManualTenant]);

  const [hasCustomizedInvNum, setHasCustomizedInvNum] = useState(false);
  const [hasSyncedInitialTenant, setHasSyncedInitialTenant] = useState(false);

  // Invoice Metadata State (never pre-populates Max Mustermann or hardcoded ATU83198969)
  const [metadata, setMetadata] = useState<InvoiceMetadata>(() => {
    const initTenant = tenants[0];
    return {
      invoiceNumber: nextDefaultInvoiceNumber,
      invDate: defaultIssueDate,
      dueDate: defaultDueDate,
      stayPeriod:
        initTenant?.contractStartDate && initTenant?.contractEndDate
          ? `${initTenant.contractStartDate} - ${initTenant.contractEndDate}`
          : '',
      guestCount: initTenant?.hasExtraPerson ? '2' : '1',
      tenantName: initTenant ? initTenant.name : '',
      accommodation: initTenant
        ? `Unit ${initTenant.roomNumber || 'Unassigned'}, ${initTenant.building || 'Seven Rocks'}`
        : '',
      tenantEmail: initTenant ? initTenant.email : '',
      tenantPhone: initTenant ? initTenant.phone : '',
      tenantUid: '',
    };
  });

  // Sync unique default invoice number as invoices load unless staff edited it
  useEffect(() => {
    if (!hasCustomizedInvNum) {
      setMetadata(prev => ({ ...prev, invoiceNumber: nextDefaultInvoiceNumber }));
    }
  }, [nextDefaultInvoiceNumber, hasCustomizedInvNum]);

  // Line items state
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>(() => buildLineItemsForTenant(tenants[0]));

  // Once tenants finish loading after initial mount, select & populate the first tenant cleanly
  useEffect(() => {
    if (!hasSyncedInitialTenant && tenants.length > 0 && (selectedTenantId === 'none' || !metadata.tenantName)) {
      const first = tenants[0];
      setSelectedTenantId(first.id);
      setMetadata(prev => ({
        ...prev,
        tenantName: first.name,
        tenantEmail: first.email,
        tenantPhone: first.phone || '',
        accommodation: `Unit ${first.roomNumber || 'Unassigned'}, ${first.building || 'Seven Rocks'}`,
        stayPeriod:
          first.contractStartDate && first.contractEndDate
            ? `${first.contractStartDate} - ${first.contractEndDate}`
            : prev.stayPeriod,
        guestCount: first.hasExtraPerson ? '2' : '1',
        tenantUid: '',
      }));
      setLineItems(buildLineItemsForTenant(first));
      setHasSyncedInitialTenant(true);
    }
  }, [tenants, hasSyncedInitialTenant, selectedTenantId, metadata.tenantName]);

  // Keep metadata and base rent line item in sync when tenant changes
  const handleTenantChange = (tenantId: string) => {
    setSelectedTenantId(tenantId);
    setHasSyncedInitialTenant(true);
    if (tenantId === 'none' || tenantId === '') {
      setMetadata(prev => ({
        ...prev,
        tenantName: '',
        tenantEmail: '',
        tenantPhone: '',
        accommodation: '',
        stayPeriod: '',
        guestCount: '1',
        tenantUid: '',
      }));
      setLineItems(buildLineItemsForTenant(null));
      return;
    }
    const tenant = tenants.find(t => t.id === tenantId);
    if (tenant) {
      setMetadata(prev => ({
        ...prev,
        tenantName: tenant.name,
        tenantEmail: tenant.email,
        tenantPhone: tenant.phone || '',
        accommodation: `Unit ${tenant.roomNumber || 'Unassigned'}, ${tenant.building || 'Seven Rocks'}`,
        stayPeriod:
          tenant.contractStartDate && tenant.contractEndDate
            ? `${tenant.contractStartDate} - ${tenant.contractEndDate}`
            : '',
        guestCount: tenant.hasExtraPerson ? '2' : '1',
        tenantUid: '',
      }));
      setLineItems(buildLineItemsForTenant(tenant));
    }
  };

  // Contract Extension Form Fields
  const [extensionMonths, setExtensionMonths] = useState<number>(6);
  const [extensionNotes, setExtensionNotes] = useState<string>(
    'Lease extended under standard SEVEN ROCKS GmbH serviced residence terms. All prior deposit covenants and house rules remain in full effect.'
  );
  const [applyExtensionToLease, setApplyExtensionToLease] = useState<boolean>(true);
  const [isApplyingExtension, setIsApplyingExtension] = useState<boolean>(false);

  // Keep stayPeriod synced when selectedTenant changes or refreshes in context
  useEffect(() => {
    if (!selectedTenant) return;
    const syncedPeriod =
      selectedTenant.contractStartDate && selectedTenant.contractEndDate
        ? `${selectedTenant.contractStartDate} - ${selectedTenant.contractEndDate}`
        : '';
    setMetadata(prev => (
      prev.stayPeriod === syncedPeriod ? prev : { ...prev, stayPeriod: syncedPeriod }
    ));
  }, [selectedTenant]);

  // Toast State
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3800);
  };

  // DUPLICATE INVOICE NUMBER PREVENTION
  const isDuplicateInvoice = useMemo(() => {
    if (docType !== 'invoice') return false;
    const cleanNum = metadata.invoiceNumber.trim().toLowerCase();
    if (!cleanNum) return false;
    return invoices.some(inv => {
      const idMatch = inv.id.trim().toLowerCase() === cleanNum;
      const notesMatch = inv.notes && inv.notes.toLowerCase().includes(cleanNum);
      const descMatch = inv.description && inv.description.toLowerCase().includes(cleanNum);
      return Boolean(idMatch || notesMatch || descMatch);
    });
  }, [invoices, metadata.invoiceNumber, docType]);

  // Numerical parser helper
  const parseNum = (val: string | number | undefined): number => {
    if (val === undefined || val === null) return 0;
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    const cleaned = String(val).replace(/[^0-9.-]/g, '');
    const n = parseFloat(cleaned);
    return isNaN(n) ? 0 : n;
  };

  // Subtotal and Totals calculated strictly as sums of staff-entered line figures
  const totalAmount = useMemo(() => {
    return lineItems.reduce((sum, item) => sum + parseNum(item.amount), 0);
  }, [lineItems]);

  const totalVatAmount = useMemo(() => {
    return lineItems.reduce((sum, item) => sum + parseNum(item.vatAmount), 0);
  }, [lineItems]);

  const totalExtraTaxes = useMemo(() => {
    return lineItems.reduce((sum, item) => sum + parseNum(item.extraTaxes), 0);
  }, [lineItems]);

  const invoiceGrandTotal = useMemo(() => {
    return lineItems.reduce((sum, item) => sum + parseNum(item.total), 0);
  }, [lineItems]);

  // Line item manipulation
  const handleAddLineItem = () => {
    setLineItems(prev => [
      ...prev,
      {
        id: `item-${Date.now()}`,
        description: '',
        amount: '',
        vatPercent: '10%',
        vatAmount: '',
        extraTaxes: '0.00',
        total: ''
      }
    ]);
  };

  const handleRemoveLineItem = (id: string) => {
    if (lineItems.length <= 1) return;
    setLineItems(prev => prev.filter(i => i.id !== id));
  };

  const handleUpdateLineItem = (id: string, field: keyof InvoiceLineItem, val: string) => {
    setLineItems(prev =>
      prev.map(item => {
        if (item.id !== id) return item;
        const next: InvoiceLineItem = { ...item, [field]: val };
        const amt = parseNum(field === 'amount' ? val : next.amount);
        const pct = parseNum(field === 'vatPercent' ? val : next.vatPercent);
        const extra = parseNum(field === 'extraTaxes' ? val : next.extraTaxes);

        if (field === 'amount' || field === 'vatPercent') {
          const calcVat = pct >= 0 ? Number(((amt * pct) / 100).toFixed(2)) : parseNum(next.vatAmount);
          next.vatAmount = calcVat.toFixed(2);
          next.total = (amt + calcVat + extra).toFixed(2);
        } else if (field === 'vatAmount' || field === 'extraTaxes') {
          const vat = parseNum(field === 'vatAmount' ? val : next.vatAmount);
          next.total = (amt + vat + extra).toFixed(2);
        }
        return next;
      })
    );
  };

  // Optional convenience helper to sum row without forcing it automatically
  const handleAutoSumRow = (id: string) => {
    setLineItems(prev => prev.map(item => {
      if (item.id !== id) return item;
      const amt = parseNum(item.amount);
      const vat = parseNum(item.vatAmount);
      const extra = parseNum(item.extraTaxes);
      return {
        ...item,
        total: (amt + vat + extra).toFixed(2)
      };
    }));
  };

  // Proposed End Date for Extension (uses canonical pure calendar helper)
  const calculatedExtensionEndDate = useMemo(() => {
    const baseEndDate = selectedTenant?.contractEndDate || getTodayIsoDate();
    return addLeaseMonths(baseEndDate, Number(extensionMonths));
  }, [selectedTenant, extensionMonths]);

  const persistExtensionToTenant = async (): Promise<{
    newEndDate: string;
    previousEndDate: string;
  } | null> => {
    if (!selectedTenant) {
      showToast('Select a registered resident to update their lease record.');
      return null;
    }
    if (!onUpdateTenant) {
      showToast('Lease update handler is not connected in this view.');
      return null;
    }
    if (selectedTenant.status === 'Checked-Out') {
      showToast('Cannot extend lease for a resident who is already Checked-Out.');
      return null;
    }

    const previousEndDate = selectedTenant.contractEndDate || getTodayIsoDate();
    const newEndDate = calculatedExtensionEndDate;
    if (!newEndDate || newEndDate <= previousEndDate) {
      showToast(`Proposed end date (${newEndDate}) must be after current end date (${previousEndDate}).`);
      return null;
    }

    const totalMonths = selectedTenant.contractStartDate
      ? calculateLeaseMonths(selectedTenant.contractStartDate, newEndDate)
      : Number(selectedTenant.contractLengthMonths || 0) + Number(extensionMonths);

    const existingHistory = Array.isArray(selectedTenant.stayHistory) ? [...selectedTenant.stayHistory] : [];
    const nextHistory = [
      ...existingHistory,
      {
        type: 'extension',
        fromEnd: previousEndDate,
        toEnd: newEndDate,
        months: Number(extensionMonths),
        roomNumber: selectedTenant.roomNumber || undefined,
        updatedAt: new Date().toISOString(),
        updatedBy: 'Document Generator (Addendum)',
        notes: extensionNotes.trim() || `Extended via Document Generator (+${extensionMonths}m)`,
      },
    ];

    const nextDepositAmount =
      FEATURES.automaticFinancialCalculations && totalMonths >= 6
        ? Math.max(selectedTenant.depositAmount, selectedTenant.monthlyRent * 2)
        : selectedTenant.depositAmount;

    await onUpdateTenant({
      ...selectedTenant,
      contractEndDate: newEndDate,
      contractLengthMonths: totalMonths,
      depositAmount: nextDepositAmount,
      stayHistory: nextHistory,
    });

    if (onAddActivity) {
      onAddActivity(
        'tenant',
        'Applied Contract Extension Addendum',
        `Extended ${selectedTenant.name} (Unit ${selectedTenant.roomNumber || 'Unassigned'}) from ${previousEndDate} to ${newEndDate} (+${extensionMonths}m) via Document Generator.`
      );
    }

    return { newEndDate, previousEndDate };
  };

  const handleApplyExtensionOnly = async () => {
    setIsApplyingExtension(true);
    try {
      const result = await persistExtensionToTenant();
      if (result) {
        showToast(`Lease extended to ${result.newEndDate} for ${selectedTenant?.name || 'resident'}.`);
      }
    } catch (err: any) {
      showToast(`Failed to apply lease extension: ${err?.message || 'Network error'}`);
    } finally {
      setIsApplyingExtension(false);
    }
  };

  // Direct PDF Download (Client-Side HTML-to-PDF Generation via html2pdf.js)
  const handleGenerateAndDownload = async () => {
    if (docType === 'invoice' && isDuplicateInvoice) {
      showToast('Error: Duplicate invoice number detected. Please enter a unique invoice number.');
      return;
    }

    const previewEl = document.getElementById('generated-document-preview');
    if (!previewEl) {
      showToast('Document preview element not found.');
      return;
    }

    const documentTitle = docType === 'invoice'
      ? `Invoice_${metadata.invoiceNumber}_${(metadata.tenantName || 'Guest').replace(/\s+/g, '_')}`
      : `Contract_Extension_${(selectedTenant?.name || 'Guest').replace(/\s+/g, '_')}_${calculatedExtensionEndDate}`;

    setIsGeneratingPdf(true);

    try {
      // Clone element for print-clean A4 dimensions without web shadows or rounded borders
      const clone = previewEl.cloneNode(true) as HTMLElement;
      clone.style.width = '794px';
      clone.style.maxWidth = '794px';
      clone.style.boxSizing = 'border-box';
      clone.style.padding = '28px 32px';
      clone.style.margin = '0';
      clone.style.borderRadius = '0';
      clone.style.border = 'none';
      clone.style.boxShadow = 'none';
      clone.style.background = '#ffffff';

      // Ensure all tables inside clone are 100% width and table-layout fixed
      const tables = clone.querySelectorAll('table.invoice-table');
      tables.forEach(t => {
        (t as HTMLElement).style.width = '100%';
        (t as HTMLElement).style.maxWidth = '100%';
        (t as HTMLElement).style.tableLayout = 'fixed';
      });

      // Temporarily mount clone off-screen
      const container = document.createElement('div');
      container.style.position = 'fixed';
      container.style.top = '-9999px';
      container.style.left = '0';
      container.style.width = '794px';
      container.style.boxSizing = 'border-box';
      container.style.zIndex = '-9999';
      container.appendChild(clone);
      document.body.appendChild(container);

      // Sanitize colors for html2canvas compatibility (convert lab, oklch, oklab to standard rgba)
      const colorCanvas = document.createElement('canvas');
      colorCanvas.width = 1;
      colorCanvas.height = 1;
      const colorCtx = colorCanvas.getContext('2d', { willReadFrequently: true });

      const toStandardRgb = (colorStr: string) => {
        if (!colorStr || colorStr === 'transparent' || colorStr === 'inherit' || !colorCtx) return colorStr;
        try {
          colorCtx.clearRect(0, 0, 1, 1);
          colorCtx.fillStyle = colorStr;
          colorCtx.fillRect(0, 0, 1, 1);
          const [r, g, b, a] = colorCtx.getImageData(0, 0, 1, 1).data;
          return `rgba(${r}, ${g}, ${b}, ${+(a / 255).toFixed(3)})`;
        } catch {
          return colorStr;
        }
      };

      const colorProperties: Array<keyof CSSStyleDeclaration> = [
        'color',
        'backgroundColor',
        'borderColor',
        'borderTopColor',
        'borderRightColor',
        'borderBottomColor',
        'borderLeftColor',
        'outlineColor',
        'textDecorationColor',
      ];

      const sanitizeColors = (root: Element) => {
        const all = [root, ...Array.from(root.querySelectorAll('*'))];
        for (const el of all) {
          if (!(el instanceof HTMLElement)) continue;
          const cs = window.getComputedStyle(el);
          for (const prop of colorProperties) {
            const val = cs[prop as any] as string;
            if (val && (val.includes('lab') || val.includes('oklch') || val.includes('oklab') || val.includes('color('))) {
              (el.style as any)[prop] = toStandardRgb(val);
            }
          }
        }
      };

      sanitizeColors(clone);

      try {
        const html2canvas = (await import('html2canvas')).default;
        const { jsPDF } = await import('jspdf');

        const canvas = await html2canvas(clone, {
          scale: 2,
          useCORS: true,
          logging: false,
          scrollY: 0,
          scrollX: 0,
          backgroundColor: '#ffffff',
          windowWidth: 794,
          onclone: (clonedDoc: Document) => {
            const style = clonedDoc.createElement('style');
            style.innerHTML = `
              * { box-sizing: border-box !important; }
              body { margin: 0 !important; padding: 0 !important; background: #ffffff !important; }
              table.invoice-table { width: 100% !important; max-width: 100% !important; table-layout: fixed !important; }
            `;
            clonedDoc.head.appendChild(style);
            sanitizeColors(clonedDoc.body);
          }
        });

        const pdf = new jsPDF({
          unit: 'mm',
          format: 'a4',
          orientation: 'portrait'
        });

        const pageWidth = pdf.internal.pageSize.getWidth(); // 210 mm
        const pageHeight = pdf.internal.pageSize.getHeight(); // 297 mm
        const imgWidth = pageWidth;
        const imgHeight = (canvas.height * imgWidth) / canvas.width;
        const imgData = canvas.toDataURL('image/jpeg', 0.98);

        if (imgHeight <= pageHeight) {
          pdf.addImage(imgData, 'JPEG', 0, 0, imgWidth, imgHeight);
        } else {
          let heightLeft = imgHeight;
          let position = 0;
          pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
          heightLeft -= pageHeight;
          while (heightLeft > 0) {
            position -= pageHeight;
            pdf.addPage();
            pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
            heightLeft -= pageHeight;
          }
        }

        pdf.save(`${documentTitle}.pdf`);
      } finally {
        if (container.parentNode) {
          document.body.removeChild(container);
        }
      }

      // Record invoice in DB if handler provided
      if (docType === 'invoice' && onCreateInvoice) {
        try {
          const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
          const validTenantId = selectedTenant?.id && uuidPattern.test(selectedTenant.id) ? selectedTenant.id : null;

          // Parse room and building from accommodation if manual
          const manualRoom = metadata.accommodation.match(/(?:Unit|Suite|Room|Apt)\s*([^,;]+)/i)?.[1]?.trim() || 
            metadata.accommodation.split(',')[0]?.replace(/(?:Unit|Suite|Room|Apt)\s*/i, '').trim() || '';
          const manualBuilding = metadata.accommodation.includes(',') 
            ? metadata.accommodation.split(',').slice(1).join(',').trim() 
            : 'Seven Rocks';

          const resolvedRoom = selectedTenant?.roomNumber || manualRoom;
          const resolvedBuilding = selectedTenant?.building || manualBuilding;
          const resolvedName = metadata.tenantName.trim() || 'Manual Entry / Guest';

          const roomForNotes = resolvedRoom ? ` | Room: ${resolvedRoom}` : '';
          const buildingForNotes = resolvedBuilding ? ` | Building: ${resolvedBuilding}` : '';

          let rentComponent = 0;
          let extraComponent = 0;
          let addOnComponent = 0;
          let adminFeeComponent = 0;
          let depositComponent = 0;

          for (const item of lineItems) {
            const amt = parseNum(item.amount);
            const desc = (item.description || '').toLowerCase();
            if (desc.includes('extra person') || desc.includes('co-occupant') || desc.includes('surcharge')) {
              extraComponent += amt;
            } else if (desc.includes('admin') || desc.includes('setup fee')) {
              adminFeeComponent += amt;
            } else if (desc.includes('deposit') || desc.includes('escrow')) {
              depositComponent += amt;
            } else if (desc.includes('add-on') || desc.includes('addon') || desc.includes('fitness') || desc.includes('wellness') || desc.includes('laundry') || desc.includes('kit') || desc.includes('housekeeping')) {
              addOnComponent += amt;
            } else {
              rentComponent += amt;
            }
          }

          const uniqueRates = Array.from(
            new Set(lineItems.filter(i => parseNum(i.amount) > 0).map(i => parseNum(i.vatPercent)))
          );
          const derivedVatRate =
            uniqueRates.length === 1
              ? uniqueRates[0]
              : totalAmount > 0 && totalVatAmount > 0
              ? Number(((totalVatAmount / totalAmount) * 100).toFixed(1))
              : parseNum(lineItems[0]?.vatPercent);

          const reconciledTotal = Number((totalAmount + totalVatAmount + totalExtraTaxes).toFixed(2));
          const persistedGrandTotal = invoiceGrandTotal > 0 ? invoiceGrandTotal : reconciledTotal;

          const created = await onCreateInvoice({
            invoiceNumber: metadata.invoiceNumber,
            isGenerated: true,
            tenantId: validTenantId,
            tenantName: resolvedName,
            roomNumber: resolvedRoom,
            building: resolvedBuilding,
            date: metadata.invDate,
            dueDate: metadata.dueDate,
            amount: persistedGrandTotal,
            totalAmount: persistedGrandTotal,
            rentAmount: Number(rentComponent.toFixed(2)),
            extraPersonSurcharge: Number(extraComponent.toFixed(2)),
            addOnTotal: Number(addOnComponent.toFixed(2)),
            adminFee: Number(adminFeeComponent.toFixed(2)),
            depositAmount: Number(depositComponent.toFixed(2)),
            subtotal: Number(totalAmount.toFixed(2)),
            vatRate: derivedVatRate,
            vatAmount: Number(totalVatAmount.toFixed(2)),
            status: 'Pending',
            type: 'Standard Invoice',
            description: lineItems.map(i => i.description).filter(Boolean).join('; ') || 'Serviced Residence Fee',
            notes: `Invoice No: ${metadata.invoiceNumber} | Resident: ${resolvedName}${roomForNotes}${buildingForNotes}`,
            sendToTenant: false,
          });

          const createdId = (created && (created.id || created.invoiceNumber)) || metadata.invoiceNumber;
          setLastGeneratedInvoice({
            id: createdId,
            invoiceNumber: metadata.invoiceNumber,
            tenantName: resolvedName,
            tenantEmail: metadata.tenantEmail || selectedTenant?.email || '',
            sent: false,
          });
        } catch (err) {
          console.warn('Optional invoice auto-record note:', err);
        }
      }

      // Log Activity
      let extensionSyncResult: { newEndDate: string; previousEndDate: string } | null = null;
      let extensionSyncError: string | null = null;
      if (docType === 'extension' && applyExtensionToLease && selectedTenant && onUpdateTenant) {
        try {
          extensionSyncResult = await persistExtensionToTenant();
        } catch (extErr: any) {
          extensionSyncError = extErr?.message || 'Database update failed';
        }
      }

      if (onAddActivity && !extensionSyncResult) {
        const targetResident = metadata.tenantName.trim() || selectedTenant?.name || 'Manual Resident';
        onAddActivity(
          'billing',
          `Generated ${docType === 'invoice' ? 'Invoice' : 'Extension'} Document`,
          `Staff generated and downloaded ${docType === 'invoice' ? `Invoice #${metadata.invoiceNumber} (€${invoiceGrandTotal.toFixed(2)})` : `Contract Extension (+${extensionMonths}m)`} for ${targetResident}.`
        );
      }

      if (docType === 'invoice') {
        showToast(`Invoice #${metadata.invoiceNumber} generated & downloaded! Review and click "Send to Tenant" when ready.`);
      } else if (extensionSyncError) {
        showToast(`Addendum PDF downloaded, but updating resident lease failed: ${extensionSyncError}`);
      } else if (extensionSyncResult) {
        showToast(`Addendum PDF downloaded & lease updated to ${extensionSyncResult.newEndDate}!`);
      } else {
        showToast('Contract Extension document downloaded directly as PDF!');
      }
    } catch (err: any) {
      console.error('PDF generation error:', err);
      showToast(`Failed to generate PDF: ${err.message || 'Unknown error'}`);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // Explicit handler to send generated invoice to tenant
  const handleSendInvoiceToTenant = async () => {
    if (!lastGeneratedInvoice) {
      showToast('Please generate the invoice first before sending to tenant.');
      return;
    }
    if (lastGeneratedInvoice.sent) {
      showToast('This invoice has already been sent to the tenant.');
      return;
    }
    const emailToSend = lastGeneratedInvoice.tenantEmail || metadata.tenantEmail || selectedTenant?.email;
    if (!emailToSend || !emailToSend.includes('@')) {
      showToast('Error: Please provide a valid recipient email address for this resident.');
      return;
    }

    setIsSendingToTenant(true);
    try {
      if (onSendInvoiceToTenant) {
        const res = await onSendInvoiceToTenant(lastGeneratedInvoice.id, emailToSend);
        if (res.success) {
          const sentDate = new Date().toISOString().split('T')[0];
          setLastGeneratedInvoice(prev => prev ? { ...prev, sent: true, sentAt: sentDate } : null);
          showToast(`Invoice #${lastGeneratedInvoice.invoiceNumber} successfully dispatched to ${emailToSend}!`);
        } else {
          showToast(`Failed to send invoice: ${res.error || 'Unknown error'}`);
        }
      } else {
        const res = await fetch(`/api/invoices/${encodeURIComponent(lastGeneratedInvoice.id)}/send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ recipientEmail: emailToSend }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          const sentDate = data.sentToTenantAt || new Date().toISOString().split('T')[0];
          setLastGeneratedInvoice(prev => prev ? { ...prev, sent: true, sentAt: sentDate } : null);
          showToast(`Invoice #${lastGeneratedInvoice.invoiceNumber} successfully dispatched to ${emailToSend}!`);
        } else {
          showToast(`Failed to send invoice: ${data.error || 'Unknown error'}`);
        }
      }
    } catch (err: any) {
      showToast(`Error sending invoice: ${err.message || 'Network error'}`);
    } finally {
      setIsSendingToTenant(false);
    }
  };

  // Optional Print Dialog Action for physical printers
  const handlePrintDialog = () => {
    if (docType === 'invoice' && isDuplicateInvoice) {
      showToast('Error: Duplicate invoice number detected. Please enter a unique invoice number.');
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showToast('Please enable popups in your browser to print the document.');
      return;
    }

    const documentTitle = docType === 'invoice'
      ? `Invoice_${metadata.invoiceNumber}_${(metadata.tenantName || 'Guest').replace(/\s+/g, '_')}`
      : `Contract_Extension_${(selectedTenant?.name || 'Guest').replace(/\s+/g, '_')}_${calculatedExtensionEndDate}`;

    const docContent = document.getElementById('generated-document-preview')?.innerHTML || '';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${documentTitle}</title>
          <meta charset="utf-8">
          <style>
            @page {
              size: A4 portrait;
              margin: 8mm 10mm;
            }
            * {
              box-sizing: border-box !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
              margin: 0 !important;
              padding: 0 !important;
              color: #0f172a;
              background: #fff;
              line-height: 1.35;
              width: 100% !important;
            }
            .print-container {
              width: 100% !important;
              max-width: 100% !important;
              margin: 0 !important;
              padding: 0 !important;
            }
            table.invoice-meta-table, 
            table.invoice-bank-table {
              border-collapse: collapse;
              width: auto;
              margin: 0;
            }
            table.invoice-meta-table td, 
            table.invoice-bank-table td {
              border: none !important;
              padding: 1.5px 0;
              vertical-align: top;
            }
            table.invoice-table {
              width: 100% !important;
              max-width: 100% !important;
              table-layout: fixed !important;
              border-collapse: collapse !important;
              margin-top: 10px;
            }
            table.invoice-table th, 
            table.invoice-table td {
              border: 1px solid #111827 !important;
              padding: 4px 6px;
            }
            @media print {
              html, body {
                margin: 0 !important;
                padding: 0 !important;
                background: #fff !important;
              }
              .print-container {
                width: 100% !important;
                max-width: 100% !important;
                padding: 0 !important;
                margin: 0 !important;
              }
              .no-print { display: none !important; }
              .page-break-avoid { page-break-inside: avoid; break-inside: avoid; }
            }
            /* Self-hosted print layout styles (zero external CSS CDN requests) */
            .flex { display: flex; }
            .inline-block { display: inline-block; }
            .flex-col { flex-direction: column; }
            .justify-between { justify-content: space-between; }
            .items-start { align-items: flex-start; }
            .items-center { align-items: center; }
            .gap-4 { gap: 16px; }
            .gap-8 { gap: 32px; }
            .grid { display: grid; }
            .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
            .space-y-0\.5 > * + * { margin-top: 2px; }
            .space-y-1 > * + * { margin-top: 4px; }
            .space-y-2 > * + * { margin-top: 8px; }
            .space-y-3 > * + * { margin-top: 12px; }
            .space-y-4 > * + * { margin-top: 16px; }
            .space-y-6 > * + * { margin-top: 24px; }
            .space-x-2 > * + * { margin-left: 8px; }
            .space-x-2\.5 > * + * { margin-left: 10px; }
            .p-2\.5 { padding: 10px; }
            .p-3 { padding: 12px; }
            .p-3\.5 { padding: 14px; }
            .px-2 { padding-left: 8px; padding-right: 8px; }
            .px-2\.5 { padding-left: 10px; padding-right: 10px; }
            .px-3 { padding-left: 12px; padding-right: 12px; }
            .py-1 { padding-top: 4px; padding-bottom: 4px; }
            .py-2 { padding-top: 8px; padding-bottom: 8px; }
            .py-2\.5 { padding-top: 10px; padding-bottom: 10px; }
            .pt-1 { padding-top: 4px; }
            .pt-2 { padding-top: 8px; }
            .pt-3 { padding-top: 12px; }
            .pt-6 { padding-top: 24px; }
            .pt-8 { padding-top: 32px; }
            .pb-5 { padding-bottom: 20px; }
            .mt-6 { margin-top: 24px; }
            .mb-8 { margin-bottom: 32px; }
            .w-1\/3 { width: 33.333333%; }
            .w-6 { width: 24px; }
            .h-6 { height: 24px; }
            .w-10 { width: 40px; }
            .h-10 { height: 40px; }
            .w-auto { width: auto; }
            .w-full { width: 100%; }
            .max-w-\[100px\] { max-width: 100px; }
            .max-w-\[140px\] { max-width: 140px; }
            .max-w-\[280px\] { max-width: 280px; }
            .object-contain { object-fit: contain; }
            .font-sans { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
            .font-serif { font-family: Georgia, "Times New Roman", serif; }
            .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
            .font-medium { font-weight: 500; }
            .font-semibold { font-weight: 600; }
            .font-bold { font-weight: 700; }
            .font-extrabold { font-weight: 800; }
            .italic { font-style: italic; }
            .uppercase { text-transform: uppercase; }
            .tracking-wide { letter-spacing: 0.025em; }
            .tracking-wider { letter-spacing: 0.05em; }
            .tracking-tight { letter-spacing: -0.025em; }
            .leading-tight { line-height: 1.25; }
            .leading-relaxed { line-height: 1.5; }
            .text-left { text-align: left; }
            .text-right { text-align: right; }
            .text-center { text-align: center; }
            .text-xs { font-size: 12px; }
            .text-sm { font-size: 14px; }
            .text-lg { font-size: 18px; }
            .text-3xl { font-size: 28px; }
            .text-\[7\.5px\] { font-size: 7.5px; }
            .text-\[9px\] { font-size: 9px; }
            .text-\[9\.5px\] { font-size: 9.5px; }
            .text-\[10px\] { font-size: 10px; }
            .text-\[11px\] { font-size: 11px; }
            .bg-slate-50 { background-color: #f8fafc; }
            .bg-slate-100 { background-color: #f1f5f9; }
            .text-slate-400 { color: #94a3b8; }
            .text-slate-500 { color: #64748b; }
            .text-slate-600 { color: #475569; }
            .text-slate-700 { color: #334155; }
            .text-slate-800 { color: #1e293b; }
            .text-slate-900 { color: #0f172a; }
            .text-emerald-800 { color: #065f46; }
            .text-emerald-900 { color: #064e3b; }
            .text-\[\#A4854E\] { color: #A4854E; }
            .text-\[\#8C733E\] { color: #8C733E; }
            .border { border: 1px solid #cbd5e1; }
            .border-t { border-top: 1px solid #e2e8f0; }
            .border-b-2 { border-bottom: 2px solid #1e293b; }
            .border-slate-100 { border-color: #f1f5f9; }
            .border-slate-200 { border-color: #e2e8f0; }
            .border-slate-400 { border-color: #94a3b8; }
            .border-slate-800 { border-color: #1e293b; }
            .border-slate-900 { border-color: #0f172a; }
            .divide-y > * + * { border-top: 1px solid #e2e8f0; }
            .rounded { border-radius: 4px; }
            .rounded-lg { border-radius: 8px; }
            .overflow-hidden { overflow: hidden; }
          </style>
        </head>
        <body>
          <div class="print-container">
            ${docContent}
          </div>
          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Helper to format currency display
  const formatCellAmount = (val: string, prefix = '€') => {
    if (!val || val.trim() === '') return '-';
    const clean = val.replace(/[^0-9.-]/g, '');
    const num = parseFloat(clean);
    if (!isNaN(num)) {
      return `${prefix}${num.toFixed(2)}`;
    }
    return val;
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#3C3C2A] text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center space-x-3 text-xs font-bold border border-white/10 animate-slide-up">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-[#5A5A40] rounded-2xl p-6 text-white flex flex-col md:flex-row md:items-center justify-between shadow-brand border border-[#4A4A33]">
        <div className="space-y-1">
          <div className="flex items-center space-x-2.5">
            <FileSpreadsheet className="h-6 w-6 text-emerald-300" />
            <h2 className="text-xl font-bold font-serif tracking-tight !text-white">Seven Rocks Document Generator</h2>
            <HelpTooltip
              title="Document Generator Guide"
              description="Generate official PDF-ready invoices (Finance/Super Admin) or Contract Extension Addendums synced directly to resident records."
              docId="staff-documents"
              context="staff"
              variant="onDark"
            />
          </div>
          <p className="text-xs text-[#E5E0D8]/80 font-medium">
            Staff tool to generate official invoices and lease addendums with approved company details and staff-entered figures.
          </p>
        </div>

        {/* Template Upload as Future Feature */}
        <div className="mt-4 md:mt-0 flex items-center space-x-3">
          <div 
            title="Custom template upload is scheduled for a future release. Currently using the single official approved template."
            className="px-3.5 py-2 bg-[#4A4A33]/70 text-[#E5E0D8]/70 text-xs font-semibold rounded-xl border border-white/10 flex items-center space-x-2 select-none cursor-not-allowed"
          >
            <Upload className="h-3.5 w-3.5 opacity-60 text-emerald-300" />
            <span>Custom Invoice Template Upload</span>
            <span className="px-1.5 py-0.5 text-[9px] font-bold rounded-md bg-amber-400/20 text-amber-200 border border-amber-300/30">
              Coming Soon
            </span>
          </div>
        </div>
      </div>

      {/* Document Type Selector & Approved Template Indicator */}
      <div className="bg-white p-4 rounded-2xl border border-brand-border shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Toggle Mode */}
        <div className="flex items-center space-x-2">
          {canIssueInvoices ? (
            <button
              type="button"
              onClick={() => setDocType('invoice')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer ${
                docType === 'invoice'
                  ? 'bg-brand-primary text-white shadow-xs'
                  : 'bg-brand-surface text-brand-secondary hover:text-brand-dark border border-brand-border'
              }`}
            >
              <Receipt className="h-4 w-4" />
              <span>Official Invoice Generator</span>
            </button>
          ) : (
            <div 
              title="Invoice issuance is managed by the Finance Department"
              className="px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-100 text-slate-400 border border-slate-200 flex items-center space-x-1.5 cursor-not-allowed select-none"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Invoicing (Finance Dept)</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setDocType('extension')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer ${
              docType === 'extension'
                ? 'bg-brand-primary text-white shadow-xs'
                : 'bg-brand-surface text-brand-secondary hover:text-brand-dark border border-brand-border'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>Contract Extension Addendum</span>
          </button>
        </div>

        {/* Approved Single Template Status Badge */}
        <div className="flex items-center space-x-2 text-xs">
          <span className="text-[11px] text-brand-stone font-bold">Approved Template:</span>
          <div className="flex items-center space-x-1.5 bg-emerald-50 text-emerald-900 px-3 py-1.5 rounded-lg border border-emerald-200 text-xs font-semibold">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            <span>
              {docType === 'invoice' 
                ? 'Seven Rocks Official Invoice Template (PDF Standard)' 
                : 'Seven Rocks Contract Extension Addendum (Standard)'}
            </span>
          </div>
          <HelpTooltip
            title="Approved Standard Templates"
            description="Official Invoice Generator requires Finance or Super Admin permissions. Contract Extension Addendums update lease end dates and stay history when saved."
            docId="staff-documents"
            context="staff"
          />
        </div>
      </div>

      {/* Main Layout: Staff Input Form (Left) & Live Preview (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Form Controls - Span 5 */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-brand-border shadow-xs space-y-5">
            
            {/* Resident & Lease Selector */}
            <div className="space-y-3">
              <h4 className="font-bold text-brand-dark text-sm font-serif border-b border-brand-border pb-3 flex items-center justify-between">
                <span>1. Resident Profile &amp; Premises</span>
                <span className="text-[10px] font-mono text-brand-stone uppercase">Pre-fill</span>
              </h4>

              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <label className="block font-bold text-brand-stone">Select Resident Profile</label>
                  {isManualTenant && (
                    <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                      Null / Manual Mode
                    </span>
                  )}
                </div>
                <select
                  value={selectedTenantId}
                  onChange={(e) => handleTenantChange(e.target.value)}
                  className="w-full bg-brand-surface border border-brand-border rounded-xl p-2.5 font-medium text-brand-dark focus:outline-none"
                >
                  <option value="none">-- None / Manual Entry (Custom Resident &amp; Values) --</option>
                  {tenants.map(t => (
                    <option key={t.id} value={t.id}>{t.name} &bull; Unit {t.roomNumber} ({t.building})</option>
                  ))}
                </select>
              </div>

              {selectedTenant ? (
                <div className="p-3 bg-brand-surface rounded-xl border border-brand-border text-[11px] space-y-1 text-brand-secondary">
                  <div className="flex justify-between">
                    <span>Lease Period:</span>
                    <strong className="font-mono text-brand-dark">{selectedTenant.contractStartDate} &rarr; {selectedTenant.contractEndDate}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Premises:</span>
                    <strong className="text-brand-dark">Unit {selectedTenant.roomNumber} &bull; {selectedTenant.building}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Contact:</span>
                    <strong className="font-mono text-brand-dark">{selectedTenant.email}</strong>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl text-[11px] space-y-1.5 text-amber-900">
                  <div className="flex items-center space-x-1.5 font-bold">
                    <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                    <span>Null / Manual Entry Mode Active</span>
                  </div>
                  <p className="text-[10.5px] text-amber-800 leading-relaxed font-medium">
                    No resident profile linked. Type custom resident name, room/unit, property location, dates, and line item values manually in the fields below.
                  </p>
                </div>
              )}
            </div>

            {/* DOCUMENT-SPECIFIC FORMS */}
            {docType === 'invoice' ? (
              /* --- INVOICE GENERATOR FORM --- */
              <div className="space-y-5 pt-2 border-t border-brand-border">
                <div className="flex items-center justify-between border-b border-brand-border pb-3">
                  <h4 className="font-bold text-brand-dark text-sm font-serif">
                    2. Invoice Metadata Fields
                  </h4>
                  <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-mono font-bold">
                    PDF Approved
                  </span>
                </div>

                {/* Duplicate Invoice Number Prevention */}
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <label className="block font-bold text-brand-stone">Invoice no.</label>
                    {isDuplicateInvoice && (
                      <span className="text-[10px] text-rose-700 font-bold flex items-center space-x-1 animate-pulse">
                        <AlertTriangle className="h-3 w-3" />
                        <span>Duplicate Number Detected</span>
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={metadata.invoiceNumber}
                    onChange={(e) => {
                      setHasCustomizedInvNum(true);
                      setMetadata({ ...metadata, invoiceNumber: e.target.value });
                    }}
                    placeholder="e.g. SR202610001"
                    className={`w-full bg-brand-surface border rounded-xl p-2.5 font-mono text-xs font-bold text-brand-dark focus:outline-none ${
                      isDuplicateInvoice 
                        ? 'border-rose-500 bg-rose-50/50 text-rose-900 focus:ring-1 focus:ring-rose-500' 
                        : 'border-brand-border focus:border-brand-primary'
                    }`}
                  />
                  {isDuplicateInvoice && (
                    <p className="text-[10.5px] text-rose-700 font-medium leading-relaxed bg-rose-50 p-2 rounded-lg border border-rose-200">
                      ⚠️ <strong>Duplicate Prevention Rule:</strong> Invoice number <strong>{metadata.invoiceNumber}</strong> is already recorded. Invoices must have unique identifiers.
                    </p>
                  )}
                </div>

                {/* Dates: Inv. Date & Due Date */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="block font-bold text-brand-stone">Inv. Date</label>
                    <input
                      type="date"
                      value={metadata.invDate}
                      onChange={(e) => setMetadata({ ...metadata, invDate: e.target.value })}
                      className="w-full bg-brand-surface border border-brand-border rounded-xl p-2 text-xs font-medium text-brand-dark focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-bold text-brand-stone">Due Date</label>
                    <input
                      type="date"
                      value={metadata.dueDate}
                      onChange={(e) => setMetadata({ ...metadata, dueDate: e.target.value })}
                      className="w-full bg-brand-surface border border-brand-border rounded-xl p-2 text-xs font-medium text-brand-dark focus:outline-none"
                    />
                  </div>
                </div>

                {/* Stay Period & Guest Count */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="block font-bold text-brand-stone">Stay Period</label>
                    <input
                      type="text"
                      value={metadata.stayPeriod}
                      onChange={(e) => setMetadata({ ...metadata, stayPeriod: e.target.value })}
                      placeholder="e.g. 01.10.2026 - 31.10.2026"
                      className="w-full bg-brand-surface border border-brand-border rounded-xl p-2 text-xs font-medium text-brand-dark focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-bold text-brand-stone">Guest Count</label>
                    <input
                      type="text"
                      value={metadata.guestCount}
                      onChange={(e) => setMetadata({ ...metadata, guestCount: e.target.value })}
                      placeholder="e.g. 1"
                      className="w-full bg-brand-surface border border-brand-border rounded-xl p-2 text-xs font-medium text-brand-dark focus:outline-none"
                    />
                  </div>
                </div>

                {/* Tenant Name & Accommodation */}
                <div className="space-y-3 text-xs">
                  <div className="space-y-1">
                    <label className="block font-bold text-brand-stone">Tenant Name</label>
                    <input
                      type="text"
                      value={metadata.tenantName}
                      onChange={(e) => setMetadata({ ...metadata, tenantName: e.target.value })}
                      placeholder="Full Tenant Name"
                      className="w-full bg-brand-surface border border-brand-border rounded-xl p-2 text-xs font-medium text-brand-dark focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block font-bold text-brand-stone">Accommodation</label>
                    <input
                      type="text"
                      value={metadata.accommodation}
                      onChange={(e) => setMetadata({ ...metadata, accommodation: e.target.value })}
                      placeholder="Unit Number, Building Name"
                      className="w-full bg-brand-surface border border-brand-border rounded-xl p-2 text-xs font-medium text-brand-dark focus:outline-none"
                    />
                  </div>
                </div>

                {/* Tenant Contact & Tax ID (To Block) */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="block font-bold text-brand-stone">Tenant Email (E:)</label>
                    <input
                      type="email"
                      value={metadata.tenantEmail}
                      onChange={(e) => setMetadata({ ...metadata, tenantEmail: e.target.value })}
                      placeholder="tenant@email.com"
                      className="w-full bg-brand-surface border border-brand-border rounded-xl p-2 text-xs font-medium text-brand-dark focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-bold text-brand-stone">Tenant Phone (T:)</label>
                    <input
                      type="text"
                      value={metadata.tenantPhone}
                      onChange={(e) => setMetadata({ ...metadata, tenantPhone: e.target.value })}
                      placeholder="+43 660..."
                      className="w-full bg-brand-surface border border-brand-border rounded-xl p-2 text-xs font-medium text-brand-dark focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  <label className="block font-bold text-brand-stone">Tenant Tax ID (Optional UID-Nr.:)</label>
                  <input
                    type="text"
                    value={metadata.tenantUid}
                    onChange={(e) => setMetadata({ ...metadata, tenantUid: e.target.value })}
                    placeholder="Optional customer UID (e.g. ATU...)"
                    className="w-full bg-brand-surface border border-brand-border rounded-xl p-2 text-xs font-medium text-brand-dark focus:outline-none"
                  />
                </div>

                {/* 3. LINE ITEMS (AUTO-RECALCULATED TOTALS WITH MANUAL OVERRIDE) */}
                <div className="space-y-3 pt-3 border-t border-brand-border">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-brand-dark text-sm font-serif">
                        3. Table Line Items
                      </h4>
                      <p className="text-[10px] text-brand-stone">
                        Changing Amount or VAT% automatically updates VAT Amount and row Total; totals can also be adjusted directly.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddLineItem}
                      className="px-2.5 py-1.5 bg-brand-surface border border-brand-border hover:bg-slate-100 rounded-lg text-xs font-bold text-brand-primary flex items-center space-x-1 cursor-pointer transition-colors shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Row</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {lineItems.map((item, idx) => (
                      <div 
                        key={item.id} 
                        className="p-3 bg-brand-surface rounded-xl border border-brand-border space-y-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between font-bold text-slate-700">
                          <span className="font-mono text-[11px] text-brand-stone">Sl. No. {idx + 1}</span>
                          <div className="flex items-center space-x-2">
                            <button
                              type="button"
                              onClick={() => handleAutoSumRow(item.id)}
                              title="Optional: Calculate Total = Amount + VAT Amount + Extra Taxes for this row"
                              className="text-[10.5px] text-brand-primary hover:underline flex items-center space-x-1 font-semibold"
                            >
                              <Calculator className="h-3 w-3" />
                              <span>Sum Row</span>
                            </button>
                            {lineItems.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveLineItem(item.id)}
                                className="text-slate-400 hover:text-rose-600 p-1 rounded"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Description */}
                        <div>
                          <label className="block text-[10px] font-bold text-brand-stone mb-1">Description</label>
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) => handleUpdateLineItem(item.id, 'description', e.target.value)}
                            placeholder="e.g. Monthly Serviced Residence Fee"
                            className="w-full bg-white border border-brand-border rounded-lg p-2 text-xs font-medium text-brand-dark focus:outline-none"
                          />
                        </div>

                        {/* Financial Inputs: Amount, VAT%, VAT Amount, Extra Taxes, Total */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                          <div>
                            <label className="block text-[10px] font-bold text-brand-stone mb-1">Amount</label>
                            <input
                              type="text"
                              value={item.amount}
                              onChange={(e) => handleUpdateLineItem(item.id, 'amount', e.target.value)}
                              placeholder="1200.00"
                              className="w-full bg-white border border-brand-border rounded-lg p-1.5 font-mono text-xs font-semibold text-brand-dark focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-brand-stone mb-1">VAT%</label>
                            <input
                              type="text"
                              value={item.vatPercent}
                              onChange={(e) => handleUpdateLineItem(item.id, 'vatPercent', e.target.value)}
                              placeholder="10%"
                              className="w-full bg-white border border-brand-border rounded-lg p-1.5 font-mono text-xs text-brand-dark focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-brand-stone mb-1">VAT Amount</label>
                            <input
                              type="text"
                              value={item.vatAmount}
                              onChange={(e) => handleUpdateLineItem(item.id, 'vatAmount', e.target.value)}
                              placeholder="120.00"
                              className="w-full bg-white border border-brand-border rounded-lg p-1.5 font-mono text-xs font-semibold text-brand-dark focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-brand-stone mb-1">Extra Taxes</label>
                            <input
                              type="text"
                              value={item.extraTaxes}
                              onChange={(e) => handleUpdateLineItem(item.id, 'extraTaxes', e.target.value)}
                              placeholder="0.00"
                              className="w-full bg-white border border-brand-border rounded-lg p-1.5 font-mono text-xs text-brand-dark focus:outline-none"
                            />
                          </div>

                          <div className="col-span-2 sm:col-span-1">
                            <label className="block text-[10px] font-bold text-emerald-800 mb-1">Total</label>
                            <input
                              type="text"
                              value={item.total}
                              onChange={(e) => handleUpdateLineItem(item.id, 'total', e.target.value)}
                              placeholder="1320.00"
                              className="w-full bg-white border border-emerald-300 rounded-lg p-1.5 font-mono text-xs font-bold text-emerald-900 focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Summary Totals of Staff Entered Figures */}
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Sum of Line Amounts:</span>
                      <span className="font-mono font-bold">€{totalAmount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Sum of VAT Amounts:</span>
                      <span className="font-mono font-bold">€{totalVatAmount.toFixed(2)}</span>
                    </div>
                    {totalExtraTaxes > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Sum of Extra Taxes:</span>
                        <span className="font-mono font-bold">€{totalExtraTaxes.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-extrabold text-slate-900 border-t border-slate-200 pt-1.5">
                      <span>Invoice Total (Sum of Line Totals):</span>
                      <span className="font-mono text-emerald-800">€{invoiceGrandTotal.toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                {/* 3. Company & Banking Profile Section (Editable with Confirmatory Button) */}
                <div className="pt-2 border-t border-brand-border space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-brand-dark text-sm font-serif flex items-center space-x-1.5">
                      <Landmark className="h-4 w-4 text-brand-primary" />
                      <span>3. Company Profile &amp; Banking Details</span>
                    </h4>
                    {isCustomCompanyEnabled ? (
                      <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full flex items-center space-x-1 border border-amber-300">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                        <span>Custom Active</span>
                      </span>
                    ) : (
                      <span className="text-[10px] bg-emerald-50 text-emerald-800 font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                        Official Locked
                      </span>
                    )}
                  </div>

                  {!isCustomCompanyEnabled ? (
                    <div className="p-3.5 bg-[#FAF8F5] rounded-xl border border-brand-border/80 space-y-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 text-slate-700">
                          <p className="font-bold text-brand-dark text-xs flex items-center space-x-1.5">
                            <span>{companyDetails.name}</span>
                            <span className="text-[10px] text-slate-500 font-normal">(Approved Standard)</span>
                          </p>
                          <p className="text-[11px] text-slate-600 leading-tight">
                            {companyDetails.fullAddress} &bull; UID: {companyDetails.uidNr}
                          </p>
                          <p className="text-[11px] font-mono text-slate-600">
                            {companyDetails.bank} &bull; IBAN: {companyDetails.iban} &bull; BIC: {companyDetails.bic}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-brand-border/60 flex items-center justify-between">
                        <p className="text-[10.5px] text-slate-500 italic">
                          Official corporate branding and Erste Bank account
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowConfirmModal(true)}
                          className="px-3 py-1.5 bg-white border border-brand-primary text-brand-primary hover:bg-brand-primary hover:text-white rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 shadow-xs cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Customize Company &amp; Bank</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 bg-amber-50/40 rounded-xl border border-amber-200/80 space-y-4 text-xs">
                      <div className="flex items-center justify-between pb-2 border-b border-amber-200/60">
                        <span className="text-[11px] font-bold text-amber-900 flex items-center space-x-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                          <span>Editable Entity, Logo &amp; Bank Information</span>
                        </span>
                        <div className="flex items-center space-x-2">
                          <button
                            type="button"
                            onClick={handleResetToOfficialCompany}
                            title="Reset all fields to official Seven Rocks defaults"
                            className="text-[10.5px] text-slate-600 hover:text-slate-900 flex items-center space-x-1 font-semibold px-2 py-1 rounded bg-white/80 border border-slate-200 cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Reset Defaults</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleDisableCustomCompany}
                            title="Lock and revert to official Seven Rocks details"
                            className="text-[10.5px] text-rose-700 hover:text-rose-900 flex items-center space-x-1 font-semibold px-2 py-1 rounded bg-rose-50 border border-rose-200 cursor-pointer"
                          >
                            <Lock className="h-3 w-3" />
                            <span>Lock Standard</span>
                          </button>
                        </div>
                      </div>

                      {/* Logo Customization */}
                      <div className="space-y-2">
                        <label className="block text-[11px] font-bold text-slate-800 flex items-center space-x-1.5">
                          <ImageIcon className="h-3.5 w-3.5 text-brand-primary" />
                          <span>Company Logo</span>
                        </label>
                        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                          <div className="h-12 w-28 bg-white border border-brand-border rounded-lg p-1.5 flex items-center justify-center overflow-hidden shrink-0 shadow-2xs">
                            {companyDetails.logoUrl ? (
                              <img src={companyDetails.logoUrl} alt="Custom Logo" className="max-h-full max-w-full object-contain" />
                            ) : (
                              <div className="flex items-center space-x-1 text-[9px] font-bold text-[#A4854E] uppercase">
                                <SevenRocksLogo className="h-5 w-5 text-[#A4854E]" />
                                <span>Official</span>
                              </div>
                            )}
                          </div>
                          <div className="flex-1 space-y-1.5 w-full">
                            <div className="flex items-center space-x-2">
                              <label className="px-2.5 py-1 bg-white border border-brand-border hover:bg-slate-50 text-slate-700 rounded-md text-[11px] font-bold cursor-pointer transition-colors shadow-2xs">
                                <span>Upload Logo Image</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={handleLogoUpload}
                                  className="hidden"
                                />
                              </label>
                              {companyDetails.logoUrl && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateCompanyDetail('logoUrl', '')}
                                  className="text-[10px] text-slate-500 hover:text-rose-600 underline cursor-pointer"
                                >
                                  Use Official Logo
                                </button>
                              )}
                            </div>
                            <input
                              type="text"
                              value={companyDetails.logoUrl}
                              onChange={(e) => handleUpdateCompanyDetail('logoUrl', e.target.value)}
                              placeholder="Or paste Logo Image URL (e.g. https://...)"
                              className="w-full bg-white border border-brand-border rounded-lg p-1.5 text-[11px] font-mono text-slate-800 focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Company Name */}
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1">Company Legal Name</label>
                        <input
                          type="text"
                          value={companyDetails.name}
                          onChange={(e) => handleUpdateCompanyDetail('name', e.target.value)}
                          placeholder="e.g. SEVEN ROCKS GmbH"
                          className="w-full bg-white border border-brand-border rounded-lg p-2 text-xs font-semibold text-slate-900 focus:outline-none"
                        />
                      </div>

                      {/* Address & Contacts */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-700 mb-1">Address Line 1</label>
                          <input
                            type="text"
                            value={companyDetails.addressLine1}
                            onChange={(e) => handleUpdateCompanyDetail('addressLine1', e.target.value)}
                            placeholder="Laaer Berg Straße 47A 1100"
                            className="w-full bg-white border border-brand-border rounded-lg p-1.5 text-xs text-slate-800 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-700 mb-1">City &amp; Country</label>
                          <input
                            type="text"
                            value={companyDetails.addressCity}
                            onChange={(e) => handleUpdateCompanyDetail('addressCity', e.target.value)}
                            placeholder="wien"
                            className="w-full bg-white border border-brand-border rounded-lg p-1.5 text-xs text-slate-800 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-700 mb-1">Contact Email</label>
                          <input
                            type="email"
                            value={companyDetails.email}
                            onChange={(e) => handleUpdateCompanyDetail('email', e.target.value)}
                            placeholder="sales@sevenrocksvienna.com"
                            className="w-full bg-white border border-brand-border rounded-lg p-1.5 text-xs text-slate-800 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-700 mb-1">Info Email (Footer)</label>
                          <input
                            type="email"
                            value={companyDetails.infoEmail}
                            onChange={(e) => handleUpdateCompanyDetail('infoEmail', e.target.value)}
                            placeholder="info@sevenrocksvienna.com"
                            className="w-full bg-white border border-brand-border rounded-lg p-1.5 text-xs text-slate-800 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-700 mb-1">Phone Number</label>
                          <input
                            type="text"
                            value={companyDetails.phone}
                            onChange={(e) => handleUpdateCompanyDetail('phone', e.target.value)}
                            placeholder="+43 1 ..."
                            className="w-full bg-white border border-brand-border rounded-lg p-1.5 text-xs text-slate-800 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-700 mb-1">UID-Nr. / VAT ID</label>
                          <input
                            type="text"
                            value={companyDetails.uidNr}
                            onChange={(e) => handleUpdateCompanyDetail('uidNr', e.target.value)}
                            placeholder="ATU83575105"
                            className="w-full bg-white border border-brand-border rounded-lg p-1.5 text-xs font-mono text-slate-800 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Bank Details */}
                      <div className="pt-2 border-t border-amber-200/60 space-y-2">
                        <label className="block text-[11px] font-bold text-slate-800 flex items-center space-x-1.5">
                          <Landmark className="h-3.5 w-3.5 text-brand-primary" />
                          <span>Bank &amp; Settlement Account</span>
                        </label>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-700 mb-1">Bank Name</label>
                            <input
                              type="text"
                              value={companyDetails.bank}
                              onChange={(e) => handleUpdateCompanyDetail('bank', e.target.value)}
                              placeholder="ERSTE BANK..."
                              className="w-full bg-white border border-brand-border rounded-lg p-1.5 text-xs text-slate-800 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-700 mb-1">Account Holder Name</label>
                            <input
                              type="text"
                              value={companyDetails.accountName}
                              onChange={(e) => handleUpdateCompanyDetail('accountName', e.target.value)}
                              placeholder="Seven Rocks GmbH"
                              className="w-full bg-white border border-brand-border rounded-lg p-1.5 text-xs text-slate-800 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-700 mb-1">IBAN</label>
                            <input
                              type="text"
                              value={companyDetails.iban}
                              onChange={(e) => handleUpdateCompanyDetail('iban', e.target.value)}
                              placeholder="AT55..."
                              className="w-full bg-white border border-brand-border rounded-lg p-1.5 text-xs font-mono font-bold text-slate-900 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-700 mb-1">BIC / SWIFT</label>
                            <input
                              type="text"
                              value={companyDetails.bic}
                              onChange={(e) => handleUpdateCompanyDetail('bic', e.target.value)}
                              placeholder="GIBAATWWXXX"
                              className="w-full bg-white border border-brand-border rounded-lg p-1.5 text-xs font-mono text-slate-800 focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Tagline */}
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1">Invoice Tagline (Footer)</label>
                        <input
                          type="text"
                          value={companyDetails.tagline}
                          onChange={(e) => handleUpdateCompanyDetail('tagline', e.target.value)}
                          placeholder="Thank you for choosing Seven Rocks Vienna!"
                          className="w-full bg-white border border-brand-border rounded-lg p-1.5 text-xs italic text-slate-800 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* --- CONTRACT EXTENSION FORM --- */
              <div className="space-y-4 pt-2 border-t border-brand-border">
                <h4 className="font-bold text-brand-dark text-sm font-serif">
                  2. Stay Extension Parameters
                </h4>

                <div className="space-y-1.5 text-xs">
                  <label className="block font-bold text-brand-stone">Extension Duration</label>
                  <select
                    value={extensionMonths}
                    onChange={(e) => setExtensionMonths(Number(e.target.value))}
                    className="w-full bg-brand-surface border border-brand-border rounded-xl p-2.5 text-xs font-medium text-brand-dark"
                  >
                    <option value={1}>+1 Month Extension</option>
                    <option value={2}>+2 Months Extension</option>
                    <option value={3}>+3 Months Extension</option>
                    <option value={6}>+6 Months Extension (Standard)</option>
                    <option value={12}>+12 Months Extension (Full Year)</option>
                  </select>
                </div>

                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs space-y-1 text-emerald-900 font-medium">
                  <div className="flex justify-between">
                    <span>Current Lease End Date:</span>
                    <strong className="font-mono">{selectedTenant?.contractEndDate || getTodayIsoDate()}</strong>
                  </div>
                  <div className="flex justify-between border-t border-emerald-200/80 pt-1">
                    <span>Amended Terminus Date:</span>
                    <strong className="font-mono text-emerald-900">{calculatedExtensionEndDate}</strong>
                  </div>
                </div>

                {selectedTenant && selectedTenant.status !== 'Checked-Out' && onUpdateTenant ? (
                  <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-brand-surface border border-brand-border text-xs cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={applyExtensionToLease}
                      onChange={(e) => setApplyExtensionToLease(e.target.checked)}
                      className="mt-0.5 rounded border-brand-border text-brand-primary focus:ring-brand-primary cursor-pointer"
                    />
                    <span className="leading-snug text-brand-dark font-medium">
                      <strong className="block">Sync extension to resident lease record</strong>
                      <span className="text-[11px] text-brand-stone">
                        Updates checkout date to <span className="font-mono">{calculatedExtensionEndDate}</span> and logs stay history when downloading PDF.
                      </span>
                    </span>
                  </label>
                ) : (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 font-medium">
                    {selectedTenant?.status === 'Checked-Out'
                      ? 'This resident is Checked-Out; addendum generation is preview/PDF only and will not reopen the lease.'
                      : 'Select a registered resident above to persist this extension directly to their lease record.'}
                  </p>
                )}

                <div className="space-y-1 text-xs">
                  <label className="block font-bold text-brand-stone">Addendum Clauses / Covenants</label>
                  <textarea
                    rows={3}
                    value={extensionNotes}
                    onChange={(e) => setExtensionNotes(e.target.value)}
                    className="w-full bg-brand-surface border border-brand-border rounded-xl p-2 text-xs text-brand-dark font-medium leading-relaxed"
                  />
                </div>
              </div>
            )}

            {/* Direct PDF Download & Print Action Buttons */}
            <div className="pt-3 border-t border-brand-border space-y-2">
              <button
                type="button"
                disabled={(docType === 'invoice' && isDuplicateInvoice) || isGeneratingPdf}
                onClick={handleGenerateAndDownload}
                className={`w-full py-3 rounded-xl font-bold text-xs flex items-center justify-center space-x-2 transition-all cursor-pointer shadow-brand ${
                  (docType === 'invoice' && isDuplicateInvoice) || isGeneratingPdf
                    ? 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none'
                    : 'bg-brand-primary hover:bg-[#4E4E37] text-white'
                }`}
              >
                {isGeneratingPdf ? (
                  <>
                    <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Generating &amp; Downloading PDF...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>Download {docType === 'invoice' ? 'Invoice' : 'Addendum'} as PDF</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={(docType === 'invoice' && isDuplicateInvoice) || isGeneratingPdf}
                onClick={handlePrintDialog}
                className="w-full py-2 bg-brand-surface hover:bg-brand-border text-brand-dark border border-brand-border rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
                title="Open system print preview dialog if printing to a physical printer"
              >
                <Printer className="h-3.5 w-3.5 text-brand-stone" />
                <span>Open System Print Dialog</span>
              </button>

              {docType === 'extension' && selectedTenant && selectedTenant.status !== 'Checked-Out' && onUpdateTenant && (
                <button
                  type="button"
                  disabled={isApplyingExtension || isGeneratingPdf}
                  onClick={handleApplyExtensionOnly}
                  className="w-full py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {isApplyingExtension
                      ? 'Saving Extension to Lease...'
                      : `Apply +${extensionMonths}m Extension to Lease Only`}
                  </span>
                </button>
              )}

              {/* Send to Tenant Option (Admin explicitly decides when to send) */}
              {docType === 'invoice' && (
                <div className="pt-3 border-t border-brand-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-brand-stone uppercase tracking-wider flex items-center space-x-1.5">
                      <Send className="h-3.5 w-3.5 text-brand-primary" />
                      <span>Tenant Delivery Dispatch</span>
                    </span>
                    {lastGeneratedInvoice && (
                      <span className={`px-2 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                        lastGeneratedInvoice.sent
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-amber-100 text-amber-900 border border-amber-300'
                      }`}>
                        {lastGeneratedInvoice.sent ? 'Dispatched' : 'Not Sent Yet'}
                      </span>
                    )}
                  </div>

                  {lastGeneratedInvoice ? (
                    <div className={`p-3 rounded-xl border text-xs space-y-2 transition-all ${
                      lastGeneratedInvoice.sent
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                        : 'bg-amber-50/70 border-amber-200 text-amber-950'
                    }`}>
                      <p className="text-[11px] leading-relaxed">
                        {lastGeneratedInvoice.sent ? (
                          <>
                            Invoice <strong>#{lastGeneratedInvoice.invoiceNumber}</strong> was dispatched to <strong>{lastGeneratedInvoice.tenantEmail || 'tenant'}</strong> on {lastGeneratedInvoice.sentAt || 'today'}.
                          </>
                        ) : (
                          <>
                            Invoice <strong>#{lastGeneratedInvoice.invoiceNumber}</strong> was generated and saved to records. It has <strong>not</strong> been sent to the tenant. Click below to send:
                          </>
                        )}
                      </p>

                      <button
                        type="button"
                        disabled={isSendingToTenant}
                        onClick={handleSendInvoiceToTenant}
                        className={`w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center space-x-1.5 transition-colors cursor-pointer shadow-xs ${
                          lastGeneratedInvoice.sent
                            ? 'bg-white hover:bg-slate-50 text-slate-800 border border-slate-300'
                            : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-emerald-700/20'
                        }`}
                      >
                        {isSendingToTenant ? (
                          <>
                            <div className="h-3.5 w-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            <span>Sending Email to Tenant...</span>
                          </>
                        ) : (
                          <>
                            <Send className="h-3.5 w-3.5" />
                            <span>{lastGeneratedInvoice.sent ? 'Re-Send to Tenant' : 'Send to Tenant'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="p-3 bg-brand-surface/60 border border-brand-border rounded-xl text-[11px] text-brand-stone space-y-1">
                      <p className="font-semibold text-brand-dark">Decoupled Email Dispatch</p>
                      <p>Invoices are not sent directly upon generation. Download &amp; generate first, then click &ldquo;Send to Tenant&rdquo; when approved.</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Live Document Preview (Right Column - Span 7) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-brand-stone uppercase tracking-wider flex items-center space-x-1.5">
              <Eye className="h-4 w-4 text-brand-primary" />
              <span>Approved Template Live Render (Print Ready)</span>
            </span>
            <div className="flex items-center space-x-2">
              {isCustomCompanyEnabled && (
                <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded border border-amber-300">
                  Custom Entity &amp; Bank Details
                </span>
              )}
              <span className="text-[10px] text-brand-stone bg-brand-surface border border-brand-border px-2 py-0.5 rounded font-mono">
                A4 Standard Layout
              </span>
            </div>
          </div>

          {/* Document Preview Sheet */}
          <div 
            id="generated-document-preview"
            className="bg-white p-8 md:p-12 rounded-2xl border border-brand-border shadow-lg min-h-[750px] text-slate-900 text-xs font-sans space-y-6"
          >
            {docType === 'invoice' ? (
              /* =========================================================================
                 OFFICIAL SEVEN ROCKS INVOICE TEMPLATE (MATCHING Invoice Template.pdf)
                 ========================================================================= */
              <div className="space-y-6">
                
                {/* Top Section: Brand & Company Info (Left) + Invoice Metadata (Right) */}
                <div className="flex justify-between items-start gap-4">
                  
                  {/* Left: Logo & Company Address */}
                  <div className="space-y-4 max-w-[280px]">
                    {/* Seven Rocks Logo & Brand Title */}
                    <div className="flex items-center space-x-2.5">
                      {companyDetails.logoUrl ? (
                        <div className="flex items-center">
                          <img 
                            src={companyDetails.logoUrl} 
                            alt={companyDetails.name} 
                            className="h-10 w-auto max-w-[140px] object-contain" 
                          />
                        </div>
                      ) : (
                        <>
                          <SevenRocksLogo className="h-10 w-10 text-[#A4854E]" />
                          <div className="flex flex-col">
                            <span className="font-serif text-lg tracking-[0.18em] font-bold text-[#A4854E] uppercase leading-tight">
                              Seven Rocks
                            </span>
                            <span className="text-[7.5px] tracking-[0.25em] text-[#8C733E] uppercase font-sans font-semibold">
                              Serviced Residences
                            </span>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Company Details */}
                    <div className="text-[11px] leading-relaxed text-slate-800 space-y-0.5">
                      <p className="font-bold text-slate-900">{companyDetails.name}</p>
                      <p>{companyDetails.addressLine1}</p>
                      <p>{companyDetails.addressCity}</p>
                      <p><span className="font-semibold text-slate-700">E:</span> {companyDetails.email}</p>
                      <p><span className="font-semibold text-slate-700">T:</span> {!companyDetails.phone || companyDetails.phone.includes('TO BE INSERTED') ? '—' : companyDetails.phone}</p>
                      <p><span className="font-semibold text-slate-700">UID-Nr.:</span> {companyDetails.uidNr}</p>
                    </div>

                    {/* Recipient "To" Section */}
                    <div className="pt-2 text-[11px] leading-relaxed text-slate-800 space-y-0.5">
                      <p className="font-bold text-slate-900">To</p>
                      <p className="font-semibold text-slate-900">{metadata.tenantName || '—'}</p>
                      <p><span className="font-semibold text-slate-700">E:</span> {metadata.tenantEmail || '—'}</p>
                      <p><span className="font-semibold text-slate-700">T:</span> {metadata.tenantPhone || '—'}</p>
                      <p><span className="font-semibold text-slate-700">UID-Nr.:</span> {metadata.tenantUid || '—'}</p>
                    </div>
                  </div>

                  {/* Right: "Invoice" Title & Aligned Metadata Grid */}
                  <div className="text-right space-y-2">
                    <h1 className="text-3xl md:text-4xl font-bold font-sans text-slate-900 tracking-tight">
                      Invoice
                    </h1>

                    <div className="inline-block text-left text-[11px] leading-relaxed text-slate-800 pt-1">
                      <table className="invoice-meta-table" style={{ borderCollapse: 'collapse', border: 'none', width: 'auto' }}>
                        <tbody>
                          <tr>
                            <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Invoice no.</td>
                            <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                            <td className="font-bold font-mono text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{metadata.invoiceNumber}</td>
                          </tr>
                          <tr>
                            <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Inv. Date</td>
                            <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                            <td className="text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{metadata.invDate}</td>
                          </tr>
                          <tr>
                            <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Due Date</td>
                            <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                            <td className="text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{metadata.dueDate}</td>
                          </tr>
                          <tr>
                            <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Stay Period</td>
                            <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                            <td className="text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{metadata.stayPeriod}</td>
                          </tr>
                          <tr>
                            <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Guest Count</td>
                            <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                            <td className="text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{metadata.guestCount}</td>
                          </tr>
                          <tr>
                            <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Tenant Name</td>
                            <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                            <td className="font-semibold text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{metadata.tenantName}</td>
                          </tr>
                          <tr>
                            <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Accommodation</td>
                            <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                            <td className="text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{metadata.accommodation}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Main Table: Sl. No. | Description | Amount | VAT% | VAT Amount | Extra Taxes | Total */}
                <div className="mt-6">
                  <table 
                    className="w-full text-left text-[11px] border-collapse invoice-table border border-slate-900" 
                    style={{ border: '1px solid #0f172a', tableLayout: 'fixed', width: '100%' }}
                  >
                    <thead>
                      <tr className="bg-slate-50 text-slate-900 font-bold uppercase text-[10px]">
                        <th className="py-2.5 px-2 border border-slate-900 text-center" style={{ width: '8%' }}>Sl. No.</th>
                        <th className="py-2.5 px-3 border border-slate-900" style={{ width: '33%' }}>Description</th>
                        <th className="py-2.5 px-2 border border-slate-900 text-right font-mono" style={{ width: '12%' }}>Amount</th>
                        <th className="py-2.5 px-2 border border-slate-900 text-center font-mono" style={{ width: '9%' }}>VAT%</th>
                        <th className="py-2.5 px-2 border border-slate-900 text-right font-mono" style={{ width: '12%' }}>VAT Amount</th>
                        <th className="py-2.5 px-2 border border-slate-900 text-right font-mono" style={{ width: '12%' }}>Extra Taxes</th>
                        <th className="py-2.5 px-2 border border-slate-900 text-right font-mono" style={{ width: '14%' }}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Staff-entered rows */}
                      {lineItems.map((item, index) => (
                        <tr key={item.id} className="text-slate-800">
                          <td className="py-2 px-2 border border-slate-900 text-center font-mono">{index + 1}</td>
                          <td className="py-2 px-3 border border-slate-900 font-medium">{item.description || '—'}</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono">{formatCellAmount(item.amount)}</td>
                          <td className="py-2 px-2 border border-slate-900 text-center font-mono">{item.vatPercent || '—'}</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono">{formatCellAmount(item.vatAmount)}</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono">{formatCellAmount(item.extraTaxes)}</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono font-bold text-slate-900">{formatCellAmount(item.total)}</td>
                        </tr>
                      ))}



                      {/* Total Row matching standard invoice accounting */}
                      <tr className="bg-slate-50 font-bold text-slate-900">
                        <td colSpan={2} className="py-2.5 px-3 border border-slate-900 text-right font-serif">
                          Total (EUR):
                        </td>
                        <td className="py-2.5 px-3 border border-slate-900 text-right font-mono">
                          €{totalAmount.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-2 border border-slate-900 text-center font-mono">
                          -
                        </td>
                        <td className="py-2.5 px-3 border border-slate-900 text-right font-mono">
                          €{totalVatAmount.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 border border-slate-900 text-right font-mono">
                          €{totalExtraTaxes.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 border border-slate-900 text-right font-mono text-emerald-900 text-xs">
                          €{invoiceGrandTotal.toFixed(2)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Bank Details Section */}
                <div className="pt-6 space-y-2 text-[11px] text-slate-800">
                  <h3 className="font-bold text-slate-900 text-xs">Bank Details</h3>
                  <table className="invoice-bank-table" style={{ borderCollapse: 'collapse', border: 'none', width: 'auto' }}>
                    <tbody>
                      <tr>
                        <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Bank</td>
                        <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                        <td className="font-semibold text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{companyDetails.bank}</td>
                      </tr>
                      <tr>
                        <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Account Name</td>
                        <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                        <td className="font-semibold text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{companyDetails.accountName}</td>
                      </tr>
                      <tr>
                        <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>IBAN</td>
                        <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                        <td className="font-mono font-bold text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{companyDetails.iban}</td>
                      </tr>
                      <tr>
                        <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>BIC</td>
                        <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                        <td className="font-mono font-bold text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{companyDetails.bic}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Footer Section: "Thank you for choosing Seven Rocks Vienna!" + Company/Bank footer */}
                <div className="pt-8 space-y-3">
                  <p className="text-center text-xs font-semibold text-slate-900 italic">
                    {companyDetails.tagline}
                  </p>

                  <div className="grid grid-cols-3 gap-4 text-[9.5px] leading-relaxed text-slate-600 border-t border-slate-200 pt-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                    <div>
                      <p className="font-bold text-slate-900">{companyDetails.name}</p>
                      <p>{companyDetails.fullAddress}</p>
                      <p>{companyDetails.infoEmail}</p>
                    </div>

                    <div>
                      <p><span className="font-medium text-slate-700">USt:</span> {companyDetails.uidNr}</p>
                      <p className="font-semibold text-slate-800">{companyDetails.bank}</p>
                      <p>{companyDetails.accountName}</p>
                    </div>

                    <div>
                      <p><span className="font-medium text-slate-700">IBAN:</span> {companyDetails.iban}</p>
                      <p><span className="font-medium text-slate-700">BIC:</span> {companyDetails.bic}</p>
                    </div>
                  </div>
                </div>

              </div>
            ) : (
              /* =========================================================================
                 CONTRACT EXTENSION ADDENDUM (PRESERVED & STYLED)
                 ========================================================================= */
              <div className="space-y-6">
                
                {/* Header */}
                <div className="flex justify-between items-start border-b-2 border-slate-800 pb-5">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      {companyDetails.logoUrl ? (
                        <img 
                          src={companyDetails.logoUrl} 
                          alt={companyDetails.name} 
                          className="h-6 w-auto max-w-[100px] object-contain" 
                        />
                      ) : (
                        <SevenRocksLogo className="h-6 w-6 text-[#A4854E]" />
                      )}
                      <h1 className="font-serif text-lg font-bold text-slate-900 tracking-wide">
                        {companyDetails.name}
                      </h1>
                    </div>
                    <p className="text-[10px] text-slate-500 font-medium leading-relaxed">
                      {companyDetails.fullAddress} &bull; UID: {companyDetails.uidNr}<br />
                      {companyDetails.email} &bull; Tel: {!companyDetails.phone || companyDetails.phone.includes('TO BE INSERTED') ? '—' : companyDetails.phone}
                    </p>
                  </div>

                  <div className="text-right space-y-1">
                    <span className="inline-block px-2.5 py-1 bg-slate-100 text-slate-800 font-mono font-bold text-xs uppercase tracking-wider rounded">
                      LEASE ADDENDUM
                    </span>
                    <p className="text-[11px] font-mono font-extrabold text-slate-900">
                      EXT-{selectedTenant?.id || '2026'}
                    </p>
                  </div>
                </div>

                {/* Resident Recipient Block */}
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-0.5">
                    <span className="text-[9px] uppercase font-bold text-slate-400">RESIDENT DETAILS</span>
                    <p className="font-bold text-slate-900 text-sm">{selectedTenant?.name || metadata.tenantName || 'Resident'}</p>
                    <p className="text-slate-600 font-mono text-[11px]">{selectedTenant?.email || metadata.tenantEmail || '—'}</p>
                    <p className="text-slate-600 font-mono text-[11px]">{selectedTenant?.phone || metadata.tenantPhone || '—'}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-0.5">
                    <span className="text-[9px] uppercase font-bold text-slate-400">ALLOCATED PREMISES</span>
                    <p className="font-bold text-slate-900 text-sm">Unit {selectedTenant?.roomNumber || metadata.accommodation || '—'}</p>
                    <p className="text-slate-600">{selectedTenant?.building || 'Main Complex'}</p>
                    <p className="text-slate-500 text-[10px]">Seven Rocks Vienna Portfolio</p>
                  </div>
                </div>

                {/* Addendum Body */}
                <div className="space-y-4">
                  <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-100 text-xs space-y-1.5">
                    <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wide">
                      Addendum to Residential Lease Agreement
                    </h4>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      This addendum formally extends the residential lease term executed between <strong>{companyDetails.name}</strong> (&quot;Landlord&quot;) and <strong>{selectedTenant?.name || metadata.tenantName || 'Resident'}</strong> (&quot;Resident&quot;) for the premises referenced above.
                    </p>
                  </div>

                  <table className="w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden">
                    <tbody className="divide-y divide-slate-200 text-xs">
                      <tr>
                        <td className="p-2.5 bg-slate-50 font-bold text-slate-600 w-1/3">Extension Term:</td>
                        <td className="p-2.5 font-bold text-slate-900">+{extensionMonths} Additional Months</td>
                      </tr>
                      <tr>
                        <td className="p-2.5 bg-slate-50 font-bold text-slate-600">Original End Date:</td>
                        <td className="p-2.5 font-mono text-slate-800">{selectedTenant?.contractEndDate || getTodayIsoDate()}</td>
                      </tr>
                      <tr>
                        <td className="p-2.5 bg-slate-50 font-bold text-slate-600">Amended Lease Terminus:</td>
                        <td className="p-2.5 font-mono font-bold text-emerald-800">{calculatedExtensionEndDate}</td>
                      </tr>
                      <tr>
                        <td className="p-2.5 bg-slate-50 font-bold text-slate-600">Premises Unit:</td>
                        <td className="p-2.5 text-slate-800">Unit {selectedTenant?.roomNumber} ({selectedTenant?.building})</td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 text-[11px] space-y-1">
                    <p className="font-bold text-slate-700">Special Covenants &amp; Declarations:</p>
                    <p className="text-slate-600 text-[10px] leading-relaxed">{extensionNotes}</p>
                  </div>
                </div>

                {/* Signatures */}
                <div className="pt-8 border-t border-slate-200 grid grid-cols-2 gap-8 text-[10px]">
                  <div>
                    <p className="font-bold text-slate-400 uppercase tracking-wider mb-8">AUTHORIZED LANDLORD SIGNATURE</p>
                    <div className="border-t border-slate-400 pt-1 flex justify-between">
                      <span className="font-serif italic font-bold text-slate-800">{companyDetails.name}</span>
                      <span className="text-slate-400 font-mono">{defaultIssueDate}</span>
                    </div>
                  </div>
                  <div>
                    <p className="font-bold text-slate-400 uppercase tracking-wider mb-8">RESIDENT ACKNOWLEDGEMENT</p>
                    <div className="border-t border-slate-400 pt-1 flex justify-between">
                      <span className="font-bold text-slate-800">{selectedTenant?.name}</span>
                      <span className="text-slate-400 font-mono">{defaultIssueDate}</span>
                    </div>
                  </div>
                </div>

              </div>
            )}
          </div>
        </div>

      </div>

      {/* Confirmatory Modal to Enable Custom Company & Banking Details */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-brand-border space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start space-x-3.5">
              <div className="p-3 bg-amber-100 rounded-xl text-amber-700 shrink-0">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 font-serif">
                  Customize Company &amp; Banking Details?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  By standard protocol, invoices are issued under official <strong>SEVEN ROCKS GmbH</strong> corporate credentials, registered Vienna address, and Erste Bank routing information.
                </p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">Enabling custom fields allows you to edit:</p>
              <ul className="list-disc list-inside space-y-1 text-slate-600 pl-1">
                <li>Company Logo (Upload custom image or URL)</li>
                <li>Company Legal Entity Name</li>
                <li>Registered Address, Emails, Phone &amp; UID-Nr</li>
                <li>Bank Name, Account Holder, IBAN &amp; BIC</li>
              </ul>
            </div>

            <div className="flex items-center justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel / Keep Standard
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCustomCompanyEnabled(true);
                  setShowConfirmModal(false);
                  showToast('Custom company & banking details enabled');
                }}
                className="px-4 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Confirm &amp; Enable Custom Editing</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
