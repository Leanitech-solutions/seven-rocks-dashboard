import { useState, FormEvent, useEffect } from 'react';
import HelpTooltip from './HelpTooltip';
import { useToast } from '../lib/useToast';
import {
  formatId,
  getDefaultMonthlyRentForPropertyType,
  resolveInvoiceDisplayNumber,
} from '../lib/formatId';
import { 
  Receipt, 
  Coins, 
  CreditCard, 
  Plus, 
  Check, 
  X, 
  TrendingUp, 
  DollarSign, 
  Clock, 
  Search, 
  ShieldCheck,
  Building,
  CheckCircle2,
  AlertTriangle,
  Download,
  FileSpreadsheet,
  Filter,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  Trash2,
  FileText,
  Eye,
  Printer,
  ExternalLink,
  Sparkles,
  Send,
  Banknote,
  Landmark
} from 'lucide-react';
import { Invoice, Tenant, Notification } from '../types';
import CsvExportModal, { ExportDatasetType } from './CsvExportModal';
import { SevenRocksLogo } from './SevenRocksLogo';
import { OFFICIAL_COMPANY_DETAILS } from './DocumentGeneratorView';

export function getInvoiceDisplayNumber(inv: Invoice): string {
  return resolveInvoiceDisplayNumber(inv);
}

export function isGeneratedInvoice(inv: Invoice): boolean {
  if (inv.isGenerated) return true;
  if (inv.invoiceNumber?.startsWith('SR')) return true;
  if (inv.type === 'Standard Invoice') return true;
  if (inv.notes && inv.notes.includes('Invoice No: SR')) return true;
  if (inv.id?.startsWith('SR')) return true;
  return false;
}

export type SortColumn = 'tenantName' | 'date' | 'vatAmount' | 'totalAmount' | 'status';

export interface SortRule {
  column: SortColumn;
  direction: 'asc' | 'desc';
}

interface BillingViewProps {
  invoices: Invoice[];
  tenants: Tenant[];
  searchTerm: string;
  onUpdateInvoiceStatus: (id: string, status: 'Paid' | 'Pending' | 'Overdue' | 'Desk Payment Requested', paymentMethod?: string, paymentChannel?: 'Online' | 'Desk', notes?: string) => void;
  onAddInvoice: (invoice: Invoice) => void;
  onSendInvoiceToTenant?: (invoiceId: string, email?: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  onAddActivity: (type: 'tenant' | 'billing' | 'addon' | 'ticket' | 'notification', action: string, details: string) => void;
  onAddNotification?: (newNtf: Notification) => void;
}

export default function BillingView({ 
  invoices, 
  tenants, 
  searchTerm, 
  onUpdateInvoiceStatus,
  onAddInvoice,
  onSendInvoiceToTenant,
  onAddActivity,
  onAddNotification
}: BillingViewProps) {
  const { showToast, ToastElement } = useToast();
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(invoices[0]?.id || null);
  const [filterPaymentStatus, setFilterPaymentStatus] = useState<string>('All');
  
  const [sortRules, setSortRules] = useState<SortRule[]>([
    { column: 'date', direction: 'desc' }
  ]);
  const [showSortManager, setShowSortManager] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportModalDataset, setExportModalDataset] = useState<ExportDatasetType>('invoices');
  const [isSendingInvoiceEmail, setIsSendingInvoiceEmail] = useState(false);

  const handleSendInvoice = async (inv: Invoice) => {
    const tenant = tenants.find(t => t.id === inv.tenantId || t.name === inv.tenantName);
    const email = tenant?.email;
    const invDisplay = getInvoiceDisplayNumber(inv);

    setIsSendingInvoiceEmail(true);
    try {
      if (onSendInvoiceToTenant) {
        const res = await onSendInvoiceToTenant(inv.id, email);
        if (res.success) {
          showToast(`Invoice ${invDisplay} successfully dispatched to resident ${inv.tenantName}!`);
        } else {
          showToast(`Failed to dispatch invoice: ${res.error || 'Unknown error'}`);
        }
      } else {
        const res = await fetch(`/api/invoices/${encodeURIComponent(inv.id)}/send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ recipientEmail: email }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          showToast(`Invoice ${invDisplay} successfully dispatched to resident ${inv.tenantName}!`);
        } else {
          showToast(`Failed to dispatch invoice: ${data.error || 'Unknown error'}`);
        }
      }
    } catch (err: any) {
      showToast(`Error dispatching invoice: ${err.message || 'Network error'}`);
    } finally {
      setIsSendingInvoiceEmail(false);
    }
  };

  // Custom manual invoice form state
  const [showAddInvoiceModal, setShowAddInvoiceModal] = useState(false);
  const [formTenantId, setFormTenantId] = useState(tenants[0]?.id || 'none');
  const [formAddonTotal, setFormAddonTotal] = useState(0);
  const [formRentAmount, setFormRentAmount] = useState(() =>
    tenants[0] ? (tenants[0].monthlyRent ?? getDefaultMonthlyRentForPropertyType(tenants[0].propertyType)) : 1200
  );
  const [formDepositAmount, setFormDepositAmount] = useState(0);
  const [formAdminFee, setFormAdminFee] = useState(0);
  const [formVatAmount, setFormVatAmount] = useState(0);
  const [manualTenantName, setManualTenantName] = useState('');
  const [manualRoomNumber, setManualRoomNumber] = useState('');
  const [manualBuilding, setManualBuilding] = useState('Seven Rocks');
  const [manualCustomInvoiceNo, setManualCustomInvoiceNo] = useState('');
  const [manualDueDate, setManualDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return d.toISOString().split('T')[0];
  });

  // Sync manual modal tenant/rent defaults whenever tenants load or modal opens
  const openManualInvoiceModal = () => {
    const targetTenant = tenants.find(t => t.id === formTenantId) || tenants[0] || null;
    if (targetTenant && formTenantId !== 'none') {
      setFormTenantId(targetTenant.id);
      setFormRentAmount(targetTenant.monthlyRent ?? getDefaultMonthlyRentForPropertyType(targetTenant.propertyType));
    }
    const year = new Date().getFullYear();
    setManualCustomInvoiceNo(`SR${year}${Math.floor(10000 + Math.random() * 90000)}`);
    setShowAddInvoiceModal(true);
  };

  // Third-party Invoice upload form states
  const [showUploadInvoiceModal, setShowUploadInvoiceModal] = useState(false);
  const [uploadInvoiceNumber, setUploadInvoiceNumber] = useState('');
  const [uploadPrice, setUploadPrice] = useState('');
  const [uploadVatRate, setUploadVatRate] = useState<number>(10);
  const [uploadTenantId, setUploadTenantId] = useState(tenants[0]?.id || '');
  const [uploadedFileName, setUploadedFileName] = useState('');

  // Desk Settlement state
  const [deskSearchTerm, setDeskSearchTerm] = useState('');
  const [deskFilterMethod, setDeskFilterMethod] = useState<'All' | 'Cash' | 'Card (POS Terminal)' | 'Bank Transfer'>('All');
  const [showDeskSettlementModal, setShowDeskSettlementModal] = useState(false);
  const [settlementInvoiceId, setSettlementInvoiceId] = useState('');
  const [settlementMethod, setSettlementMethod] = useState<'Cash' | 'Card (POS Terminal)' | 'Bank Transfer'>('Cash');
  const [settlementNotes, setSettlementNotes] = useState('');

  const selectedInvoice = invoices.find(inv => inv.id === selectedInvoiceId);

  // Full-fidelity Invoice Preview / Print Modal state for generated invoices
  const [showInvoicePdfModal, setShowInvoicePdfModal] = useState(false);
  const [previewingInvoice, setPreviewingInvoice] = useState<Invoice | null>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  // Recurring background check states
  const [lastCheckTime, setLastCheckTime] = useState<string>('');
  const [backgroundScanLog, setBackgroundScanLog] = useState<string>('');
  const [nearingInvoicesCount, setNearingInvoicesCount] = useState<number>(0);

  const getDaysRemaining = (dueDateStr: string): number => {
    const due = new Date(dueDateStr);
    const today = new Date();
    due.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);
    const diffTime = due.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  useEffect(() => {
    const performScan = () => {
      const pendingNearing = invoices.filter(inv => {
        if (inv.status !== 'Pending') return false;
        const days = getDaysRemaining(inv.dueDate);
        return days >= 0 && days <= 3;
      });
      
      const timeStr = new Date().toLocaleTimeString();
      setLastCheckTime(timeStr);
      setNearingInvoicesCount(pendingNearing.length);
      if (pendingNearing.length > 0) {
        setBackgroundScanLog(`Found ${pendingNearing.length} pending monthly/service invoice(s) nearing their due date (within 3 days).`);
      } else {
        setBackgroundScanLog('All active invoices monitored. No pending invoices with imminent due dates within 3 days.');
      }
    };

    // Run immediately on load
    performScan();

    // Recur scanning in background every 15 seconds
    const interval = setInterval(performScan, 15000);
    return () => clearInterval(interval);
  }, [invoices]);

  const handleSendReminder = (invoice: Invoice) => {
    if (!onAddNotification) return;

    const daysLeft = getDaysRemaining(invoice.dueDate);
    let daysStr = '';
    if (daysLeft < 0) {
      daysStr = `is OVERDUE by ${Math.abs(daysLeft)} days`;
    } else if (daysLeft === 0) {
      daysStr = `is DUE TODAY`;
    } else {
      daysStr = `is due in ${daysLeft} days (Due: ${invoice.dueDate})`;
    }

    const displayInv = getInvoiceDisplayNumber(invoice);
    const title = `⚠️ Monthly Rent Payment Reminder`;
    const message = `Dear ${invoice.tenantName}, this is a friendly reminder that your monthly invoice ${displayInv} for €${(invoice.totalAmount ?? 0).toFixed(2)} ${daysStr}. Please settle your balance in the Billing tab as soon as possible.`;

    onAddNotification({
      title,
      message,
      targetAudience: 'Specific Tenant',
      targetValue: invoice.tenantName,
      sentAt: new Date().toISOString().split('T')[0],
      readCount: 0,
      deliveredCount: 1
    } as Notification);

    onAddActivity(
      'notification',
      'Sent Invoice Reminder',
      `Sent automated payment reminder notification to ${invoice.tenantName} for Invoice ${displayInv} (${daysStr}).`
    );

    showToast(`Notification reminder sent successfully to ${invoice.tenantName}!`);
  };

  const handleSendAllReminders = () => {
    const pendingNearing = invoices.filter(inv => {
      if (inv.status !== 'Pending') return false;
      const days = getDaysRemaining(inv.dueDate);
      return days >= 0 && days <= 3;
    });

    if (pendingNearing.length === 0) {
      showToast('No pending invoices are currently within 3 days of their due date.', 'info');
      return;
    }

    pendingNearing.forEach(inv => {
      const daysLeft = getDaysRemaining(inv.dueDate);
      let daysStr = '';
      if (daysLeft === 0) {
        daysStr = `is DUE TODAY`;
      } else {
        daysStr = `is due in ${daysLeft} days (Due: ${inv.dueDate})`;
      }

      const displayInv = getInvoiceDisplayNumber(inv);
      onAddNotification?.({
        title: `⚠️ Monthly Rent Payment Reminder`,
        message: `Dear ${inv.tenantName}, this is a friendly reminder that your monthly invoice ${displayInv} for €${(inv.totalAmount ?? 0).toFixed(2)} ${daysStr}. Please settle your balance in the Billing tab as soon as possible.`,
        targetAudience: 'Specific Tenant',
        targetValue: inv.tenantName,
        sentAt: new Date().toISOString().split('T')[0],
        readCount: 0,
        deliveredCount: 1
      } as Notification);

      onAddActivity(
        'notification',
        'Sent Invoice Reminder (Bulk)',
        `Sent automated payment reminder notification to ${inv.tenantName} for Invoice ${displayInv} (${daysStr}).`
      );
    });

    showToast(`All reminders (${pendingNearing.length}) dispatched successfully to respective tenants.`);
  };

  // Filter list with support for generated invoice numbers, notes, and Generated tab filter
  const filteredInvoicesUnsorted = invoices.filter(inv => {
    const searchLower = searchTerm.toLowerCase();
    const displayNum = getInvoiceDisplayNumber(inv).toLowerCase();
    const rawId = (inv.id || '').toLowerCase();
    const tenantName = (inv.tenantName || '').toLowerCase();
    const room = (inv.roomNumber || '').toLowerCase();
    const building = (inv.building || '').toLowerCase();
    const notes = (inv.notes || '').toLowerCase();
    const description = (inv.description || '').toLowerCase();
    const type = (inv.type || '').toLowerCase();

    const matchesSearch = !searchTerm ||
                          displayNum.includes(searchLower) ||
                          rawId.includes(searchLower) ||
                          tenantName.includes(searchLower) ||
                          room.includes(searchLower) ||
                          building.includes(searchLower) ||
                          notes.includes(searchLower) ||
                          description.includes(searchLower) ||
                          type.includes(searchLower);
    
    if (!matchesSearch) return false;

    if (filterPaymentStatus === 'All') return true;
    if (filterPaymentStatus === 'Generated') return isGeneratedInvoice(inv);
    if (filterPaymentStatus === 'Desk Requested') return inv.status === 'Desk Payment Requested';
    return inv.status === filterPaymentStatus;
  });

  const filteredInvoices = [...filteredInvoicesUnsorted].sort((a, b) => {
    const activeRules = sortRules.length > 0 ? sortRules : [{ column: 'date', direction: 'desc' } as const];
    for (const rule of activeRules) {
      let comp = 0;
      if (rule.column === 'tenantName') {
        comp = a.tenantName.localeCompare(b.tenantName, 'de', { sensitivity: 'base' });
      } else if (rule.column === 'date') {
        comp = new Date(a.date).getTime() - new Date(b.date).getTime();
      } else if (rule.column === 'vatAmount') {
        comp = (a.vatAmount ?? 0) - (b.vatAmount ?? 0);
      } else if (rule.column === 'totalAmount') {
        comp = (a.totalAmount ?? 0) - (b.totalAmount ?? 0);
      } else if (rule.column === 'status') {
        comp = a.status.localeCompare(b.status, undefined, { sensitivity: 'base' });
      }

      if (comp !== 0) {
        return rule.direction === 'asc' ? comp : -comp;
      }
    }
    return 0;
  });

  // Calculate high level numbers
  const paidInvoices = invoices.filter(inv => inv.status === 'Paid');
  const pendingInvoices = invoices.filter(inv => inv.status === 'Pending');
  const overdueInvoices = invoices.filter(inv => inv.status === 'Overdue');

  const totalCollected = paidInvoices.reduce((sum, inv) => sum + inv.totalAmount, 0);
  
  const onlineCollected = paidInvoices
    .filter(inv => inv.paymentChannel === 'Online' || (!inv.paymentChannel && inv.paymentMethod?.toLowerCase().includes('online')))
    .reduce((sum, inv) => sum + inv.totalAmount, 0);

  const deskCollected = paidInvoices
    .filter(inv => inv.paymentChannel === 'Desk' || (!inv.paymentChannel && !inv.paymentMethod?.toLowerCase().includes('online')))
    .reduce((sum, inv) => sum + inv.totalAmount, 0);

  const totalOutstanding = pendingInvoices.reduce((sum, inv) => sum + inv.totalAmount, 0) + 
                            overdueInvoices.reduce((sum, inv) => sum + inv.totalAmount, 0);

  // Handle manual checkout/pay logging (server PUT /api/invoices/[id] records the audit entry)
  const handleRecordPayment = (id: string, method: string, channel: 'Online' | 'Desk', notes?: string) => {
    onUpdateInvoiceStatus(id, 'Paid', method, channel, notes);
  };

  // Filter Desk Settlement Logs (Paid invoices settled via Desk / Reception, excluding Online gateway transactions)
  const deskSettledInvoices = invoices.filter(
    inv => inv.status === 'Paid' && inv.paymentChannel !== 'Online' && !inv.paymentMethod?.toLowerCase().includes('online')
  );
  const filteredDeskLogs = deskSettledInvoices.filter(inv => {
    const searchLower = deskSearchTerm.toLowerCase();
    const displayNo = getInvoiceDisplayNumber(inv).toLowerCase();
    const matchesSearch = displayNo.includes(searchLower) ||
                          inv.id.toLowerCase().includes(searchLower) ||
                          inv.tenantName.toLowerCase().includes(searchLower) ||
                          inv.roomNumber.toLowerCase().includes(searchLower) ||
                          (inv.paymentMethod && inv.paymentMethod.toLowerCase().includes(searchLower)) ||
                          (inv.notes && inv.notes.toLowerCase().includes(searchLower));
    if (!matchesSearch) return false;

    if (deskFilterMethod === 'All') return true;
    if (deskFilterMethod === 'Cash') return inv.paymentMethod?.toLowerCase().includes('cash');
    if (deskFilterMethod === 'Card (POS Terminal)') return inv.paymentMethod?.toLowerCase().includes('card') || inv.paymentMethod?.toLowerCase().includes('terminal') || inv.paymentMethod?.toLowerCase().includes('pos');
    if (deskFilterMethod === 'Bank Transfer') return inv.paymentMethod?.toLowerCase().includes('bank') || inv.paymentMethod?.toLowerCase().includes('wire') || inv.paymentMethod?.toLowerCase().includes('transfer');
    return true;
  });

  const openDeskSettlementModal = (invoiceId?: string, defaultNotes?: string) => {
    setSettlementInvoiceId(invoiceId || '');
    setSettlementMethod('Cash');
    setSettlementNotes(defaultNotes || '');
    setShowDeskSettlementModal(true);
  };

  const handleDeskSettlementSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!settlementInvoiceId) {
      showToast('Please select a pending invoice to settle at desk.', 'error');
      return;
    }
    const targetInv = invoices.find(inv => inv.id === settlementInvoiceId);
    handleRecordPayment(settlementInvoiceId, settlementMethod, 'Desk', settlementNotes.trim() || undefined);
    setShowDeskSettlementModal(false);
    showToast(`Invoice ${targetInv ? getInvoiceDisplayNumber(targetInv) : settlementInvoiceId} settled via ${settlementMethod} at desk.`, 'success');
    setSettlementInvoiceId('');
    setSettlementNotes('');
  };

  // Full-fidelity PDF download of generated invoice
  const handleDownloadModalPdf = async () => {
    if (!previewingInvoice) return;
    const previewEl = document.getElementById('billing-invoice-printable-template');
    if (!previewEl) return;

    setIsDownloadingPdf(true);
    try {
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

      const tables = clone.querySelectorAll('table');
      tables.forEach(t => {
        (t as HTMLElement).style.width = '100%';
        (t as HTMLElement).style.maxWidth = '100%';
        (t as HTMLElement).style.tableLayout = 'fixed';
      });

      const container = document.createElement('div');
      container.style.position = 'fixed';
      container.style.top = '-9999px';
      container.style.left = '0';
      container.style.width = '794px';
      container.style.zIndex = '-9999';
      container.appendChild(clone);
      document.body.appendChild(container);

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
          windowWidth: 794
        });

        const pdf = new jsPDF({
          unit: 'mm',
          format: 'a4',
          orientation: 'portrait'
        });

        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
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

        const invNum = getInvoiceDisplayNumber(previewingInvoice);
        pdf.save(`Invoice_${invNum}_${(previewingInvoice.tenantName || 'Resident').replace(/\s+/g, '_')}.pdf`);
        showToast(`Invoice #${invNum} downloaded as PDF successfully!`);
      } finally {
        if (container.parentNode) {
          document.body.removeChild(container);
        }
      }
    } catch (err: any) {
      console.error('PDF download error:', err);
      showToast(`Failed to generate PDF: ${err.message || 'Error'}`);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handlePrintModalInvoice = () => {
    const previewEl = document.getElementById('billing-invoice-printable-template');
    if (!previewEl) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showToast('Popup blocker prevented print preview. Please allow popups.', 'error');
      return;
    }
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Invoice - ${previewingInvoice ? getInvoiceDisplayNumber(previewingInvoice) : ''}</title>
          <style>
            @page { size: A4 portrait; margin: 12mm; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 0; color: #0f172a; background: #fff; }
            table { width: 100% !important; border-collapse: collapse; }
            * { box-sizing: border-box; }
          </style>
        </head>
        <body>
          ${previewEl.innerHTML}
          <script>
            window.onload = function() {
              window.focus();
              window.print();
              setTimeout(function() { window.close(); }, 500);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Submit manual invoice creation
  const handleCreateInvoice = (e: FormEvent) => {
    e.preventDefault();
    
    const isManual = formTenantId === 'none' || formTenantId === '';
    const tenant = isManual ? null : tenants.find(t => t.id === formTenantId);
    if (!isManual && !tenant) return;

    const resolvedTenantName = isManual ? (manualTenantName.trim() || 'Manual Entry Resident') : tenant!.name;
    const resolvedRoom = isManual ? (manualRoomNumber.trim() || 'Unassigned') : tenant!.roomNumber;
    const resolvedBuilding = isManual ? (manualBuilding.trim() || 'Seven Rocks') : tenant!.building;
    const extraSurcharge = (!isManual && tenant?.hasExtraPerson) ? 100.00 : 0;
    
    const subtotal = formRentAmount + extraSurcharge + Number(formAddonTotal) + Number(formDepositAmount) + Number(formAdminFee);
    const vatAmount = Number(formVatAmount) || 0;
    const vatRate = subtotal > 0 && vatAmount > 0 ? Number(((vatAmount / subtotal) * 100).toFixed(1)) : 0;
    const totalAmount = subtotal + vatAmount;

    // Use custom invoice number if provided or generate an official SR number
    const generatedInvNum = manualCustomInvoiceNo.trim()
      ? manualCustomInvoiceNo.trim()
      : `SR${new Date().getFullYear()}${Math.floor(10000 + Math.random() * 90000)}`;

    const newInvoice: Invoice = {
      id: generatedInvNum,
      invoiceNumber: generatedInvNum,
      isGenerated: true,
      tenantId: tenant ? tenant.id : null,
      tenantName: resolvedTenantName,
      roomNumber: resolvedRoom,
      building: resolvedBuilding,
      date: new Date().toISOString().split('T')[0],
      dueDate: manualDueDate || new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      rentAmount: formRentAmount,
      extraPersonSurcharge: extraSurcharge,
      addOnTotal: Number(formAddonTotal),
      adminFee: Number(formAdminFee),
      depositAmount: Number(formDepositAmount),
      subtotal,
      vatRate,
      vatAmount,
      totalAmount,
      status: 'Pending',
      type: 'Standard Invoice',
      notes: `Invoice No: ${generatedInvNum} | Resident: ${resolvedTenantName} | Room: ${resolvedRoom} | Building: ${resolvedBuilding}`
    };

    onAddInvoice(newInvoice);
    onAddActivity(
      'billing',
      'Generated Manual Invoice',
      `Invoice ${generatedInvNum} generated for ${resolvedTenantName} (${resolvedRoom}). Total billed: €${totalAmount.toFixed(2)}${vatAmount > 0 ? ` (€${vatAmount.toFixed(2)} tax)` : ''}.`
    );

    setShowAddInvoiceModal(false);
    setFormVatAmount(0);
    setFormAdminFee(0);
    setFormDepositAmount(0);
    setManualTenantName('');
    setManualRoomNumber('');
    setManualCustomInvoiceNo('');
  };

  const handleUploadInvoice = (e: FormEvent) => {
    e.preventDefault();
    if (!uploadInvoiceNumber.trim() || !uploadPrice.trim() || !uploadedFileName) {
      showToast('Please fill out invoice number, price, and select a file.', 'error');
      return;
    }

    const tenant = tenants.find(t => t.id === uploadTenantId);
    if (!tenant) return;

    const totalVal = parseFloat(uploadPrice) || 0;
    const vatRate = Number(uploadVatRate) || 0;
    const subtotal = vatRate > 0 ? Number((totalVal / (1 + vatRate / 100)).toFixed(2)) : totalVal;
    const vatAmount = Number((totalVal - subtotal).toFixed(2));

    const newInvoice: Invoice = {
      id: uploadInvoiceNumber.trim(),
      invoiceNumber: uploadInvoiceNumber.trim(),
      tenantId: tenant.id,
      tenantName: tenant.name,
      roomNumber: tenant.roomNumber,
      building: tenant.building,
      date: new Date().toISOString().split('T')[0],
      dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      rentAmount: subtotal,
      extraPersonSurcharge: 0,
      addOnTotal: 0,
      adminFee: 0,
      depositAmount: 0,
      subtotal,
      vatRate,
      vatAmount,
      totalAmount: totalVal,
      status: 'Pending',
      invoiceFileName: uploadedFileName
    };

    onAddInvoice(newInvoice);
    onAddActivity(
      'billing',
      'Uploaded Monthly Rental Invoice',
      `Uploaded monthly rental invoice #${uploadInvoiceNumber.trim()} for ${tenant.name} - Amount: €${totalVal.toFixed(2)} (${vatRate}% VAT). Document: ${uploadedFileName}`
    );

    showToast(`Monthly Rental Invoice #${uploadInvoiceNumber} for €${totalVal.toFixed(2)} uploaded successfully!`);

    // Reset fields
    setUploadInvoiceNumber('');
    setUploadPrice('');
    setUploadVatRate(10);
    setUploadedFileName('');
    setShowUploadInvoiceModal(false);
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

  const renderSortableHeader = (column: SortColumn, label: string) => {
    const ruleIndex = sortRules.findIndex(r => r.column === column);
    const rule = ruleIndex > -1 ? sortRules[ruleIndex] : null;
    
    return (
      <th 
        onClick={(e) => handleSortClick(column, e.shiftKey)}
        className="px-6 py-4 whitespace-nowrap text-xs font-bold text-brand-stone uppercase tracking-wider cursor-pointer hover:bg-brand-surface/70 select-none group/header transition-colors"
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
    <div className="space-y-8 animate-fade-in">
      {ToastElement}
      
      {/* Visual financial health widget */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* KPI 1: Collected */}
        <div className="bg-white p-5 rounded-2xl border border-brand-border shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center space-x-4">
            <div className="p-3 rounded-xl bg-brand-surface text-brand-primary border border-brand-border">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[9px] uppercase font-bold text-brand-stone tracking-wider">Total Revenue Collected</p>
              <h4 className="text-lg font-extrabold text-brand-dark font-mono">
                €{totalCollected.toLocaleString('en-IE', { minimumFractionDigits: 2 })}
              </h4>
            </div>
          </div>
          
          {/* Channels Breakdown */}
          <div className="pt-2 border-t border-brand-border/60 grid grid-cols-2 gap-2 text-[10.5px]">
            <div>
              <span className="text-brand-stone font-semibold">Paid Online:</span>
              <strong className="block text-emerald-800 font-mono">
                €{onlineCollected.toLocaleString('en-IE', { minimumFractionDigits: 2 })}
              </strong>
            </div>
            <div>
              <span className="text-brand-stone font-semibold">Paid at Desk:</span>
              <strong className="block text-brand-primary font-mono font-bold">
                €{deskCollected.toLocaleString('en-IE', { minimumFractionDigits: 2 })}
              </strong>
            </div>
          </div>
        </div>

        {/* KPI 2: Outstanding */}
        <div className="bg-white p-6 rounded-2xl border border-brand-border shadow-xs flex items-center space-x-4">
          <div className="p-3.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200">
            <Clock className="h-6 w-6" />
          </div>
          <div>
            <p className="text-[10px] uppercase font-bold text-brand-stone tracking-wider">Total Active Receivables</p>
            <h4 className="text-xl font-extrabold text-brand-dark font-mono">
              €{totalOutstanding.toLocaleString('en-IE', { minimumFractionDigits: 2 })}
            </h4>
            <p className="text-[10px] text-amber-800 font-semibold font-sans mt-0.5">Includes pending & overdue invoices</p>
          </div>
        </div>

        {/* KPI 3: Billing & Settlement */}
        <div className="relative">
          {/* Solid shadow layer as a background */}
          <div className="absolute inset-0 bg-brand-primary/10 rounded-2xl translate-x-1.5 translate-y-1.5"></div>
          
          <div className="relative bg-brand-surface text-brand-dark p-6 rounded-2xl border border-brand-stone/60 flex items-center space-x-4 h-full">
            <div className="p-3.5 rounded-xl bg-brand-bg text-brand-primary border border-brand-stone/30">
              <CreditCard className="h-6 w-6" />
            </div>
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <p className="text-[10px] uppercase font-bold text-brand-stone tracking-wider">Seven Rocks Settlement Model</p>
                <HelpTooltip
                  title="Billing & Desk Settlement"
                  description="Manage generated or uploaded invoices, track receivables, dispatch emailed statements, and settle Cash/Card/Bank front-desk requests."
                  docId="staff-billing"
                  context="staff"
                />
              </div>
              <h4 className="text-sm font-bold text-natural-dark-olive font-serif">Manual Billing & Settlement</h4>
              <p className="text-[10px] text-brand-secondary font-medium">Standard settlement via desk POS terminal or direct monthly billing.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Background due-date scan status bar */}
      <div className="bg-[#FAF9F6] p-4 rounded-2xl border border-brand-border flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start space-x-3">
          <div className="p-2 bg-brand-surface text-brand-primary border border-brand-border rounded-xl shrink-0">
            <ShieldCheck className="h-4.5 w-4.5 text-brand-primary" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h5 className="font-bold text-brand-dark text-xs font-serif">Automated Due-Date Monitor System</h5>
              <HelpTooltip
                title="Due-Date Monitor & Reminders"
                description="Scans open invoices every 15 seconds for nearing or overdue dates. Use Send Reminder buttons to alert residents individually or in batch."
                docId="staff-billing"
                context="staff"
              />
              <span className="text-[8px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-extrabold uppercase font-mono tracking-wider animate-pulse">
                Background Active (15s Polling)
              </span>
            </div>
            <p className="text-[10px] text-brand-stone font-semibold mt-0.5">
              {backgroundScanLog} <span className="text-brand-primary font-mono ml-1">Last scan: {lastCheckTime}</span>
            </p>
          </div>
        </div>

        {nearingInvoicesCount > 0 && (
          <button
            type="button"
            onClick={handleSendAllReminders}
            className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[10px] font-extrabold flex items-center space-x-1 transition-all shadow-xs cursor-pointer self-end md:self-auto"
          >
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>Auto-Send Reminders to All ({nearingInvoicesCount})</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        
        {/* Left Side: Invoice List Table - span 2 */}
        <div className="xl:col-span-2 space-y-4 min-w-0">
          
          {/* Controls Bar */}
          <div className="bg-white p-4 rounded-2xl border border-brand-border flex flex-col xl:flex-row xl:items-center justify-between gap-4 flex-wrap">
            <div className="flex space-x-1.5 overflow-x-auto">
              {['All', 'Generated', 'Desk Requested', 'Paid', 'Pending', 'Overdue'].map((status) => {
                const deskCount = invoices.filter(i => i.status === 'Desk Payment Requested').length;
                const genCount = invoices.filter(isGeneratedInvoice).length;
                return (
                  <button
                    key={status}
                    onClick={() => setFilterPaymentStatus(status)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 cursor-pointer flex items-center space-x-1.5 ${
                      filterPaymentStatus === status
                        ? 'bg-brand-primary text-white border border-brand-primary'
                        : 'bg-brand-surface text-brand-secondary border border-brand-border hover:bg-[#E5E0D8]'
                    }`}
                  >
                    <span>{status}</span>
                    {status === 'Generated' && genCount > 0 && (
                      <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
                        filterPaymentStatus === status ? 'bg-white text-brand-primary' : 'bg-purple-100 text-purple-800'
                      }`}>
                        {genCount}
                      </span>
                    )}
                    {status === 'Desk Requested' && deskCount > 0 && (
                      <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
                        filterPaymentStatus === status ? 'bg-white text-brand-primary' : 'bg-amber-200 text-amber-900'
                      }`}>
                        {deskCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/dashboard/documents"
                className="px-3 py-1.5 bg-brand-surface hover:bg-[#E5E0D8] text-brand-primary border border-brand-border rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer"
                title="Create official invoices in Document Generator"
              >
                <FileText className="h-3.5 w-3.5 text-brand-primary" />
                <span>Document Generator</span>
              </a>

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
                onClick={() => {
                  setExportModalDataset('invoices');
                  setShowExportModal(true);
                }}
                className="px-3 py-1.5 bg-brand-surface hover:bg-[#E5E0D8] text-brand-primary border border-brand-border rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer"
                title="Export financial report with timeline filter (Monthly, Custom, All-Time)"
              >
                <Download className="h-3.5 w-3.5 text-natural-orange" />
                <span>Export Financial CSV</span>
              </button>

              <button 
                onClick={openManualInvoiceModal}
                className="px-3 py-1.5 bg-brand-primary hover:bg-[#4E4E37] text-white border border-brand-primary rounded-lg text-xs font-bold flex items-center space-x-1 transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Raise Manual Invoice</span>
              </button>

              <button 
                onClick={() => setShowUploadInvoiceModal(true)}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1 transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Upload Monthly Rental Invoice</span>
              </button>
            </div>
          </div>

          {/* Sort Manager Panel */}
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
                        <option value="tenantName">Invoice / Resident</option>
                        <option value="date">Issue Date</option>
                        <option value="vatAmount">Tax / VAT</option>
                        <option value="totalAmount">Total Amount</option>
                        <option value="status">Status</option>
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

                      {/* Rule movement */}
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

              <div className="flex items-center justify-between pt-1">
                {sortRules.length < 5 ? (
                  <div className="flex items-center space-x-2">
                    <span className="text-[11px] text-brand-stone font-semibold">Add Sorting Level:</span>
                    {(['tenantName', 'date', 'vatAmount', 'totalAmount', 'status'] as SortColumn[])
                      .filter(col => !sortRules.some(r => r.column === col))
                      .map(col => {
                        const label = col === 'tenantName' ? 'Invoice/Resident' : col === 'date' ? 'Issue Date' : col === 'vatAmount' ? 'Tax' : col === 'totalAmount' ? 'Total Amount' : 'Status';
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
                    setSortRules([{ column: 'date', direction: 'desc' }]);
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

          {/* Table */}
          <div className="bg-white rounded-2xl border border-brand-border overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-brand-surface border-b border-brand-border">
                  {renderSortableHeader('tenantName', 'Invoice / Resident')}
                  {renderSortableHeader('date', 'Issue Date')}
                  {renderSortableHeader('vatAmount', 'Tax / VAT')}
                  {renderSortableHeader('totalAmount', 'Total Amount')}
                  {renderSortableHeader('status', 'Status')}
                  <th className="px-6 py-4 whitespace-nowrap text-right text-xs font-bold text-brand-stone uppercase tracking-wider">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border text-xs">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-12 text-brand-stone italic">
                      No invoices found.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => {
                    const isSelected = inv.id === selectedInvoiceId;
                    return (
                      <tr 
                        key={inv.id}
                        onClick={() => setSelectedInvoiceId(inv.id)}
                        className={`hover:bg-brand-surface/40 cursor-pointer transition-colors ${
                          isSelected ? 'bg-brand-surface' : ''
                        }`}
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center space-x-3">
                            <div className={`p-2 rounded-lg border ${
                              isSelected 
                                ? 'bg-brand-primary text-white border-brand-primary' 
                                : 'bg-brand-bg text-brand-secondary border-brand-border'
                            }`}>
                              <Receipt className="h-4 w-4" />
                            </div>
                            <div>
                              <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
                                <p className="font-bold text-brand-dark font-mono">{getInvoiceDisplayNumber(inv)}</p>
                                {isGeneratedInvoice(inv) && (
                                  <span className="px-1.5 py-0.2 rounded text-[8.5px] font-extrabold uppercase tracking-wide bg-purple-50 text-purple-700 border border-purple-200" title="Generated via Document Generator">
                                    Generated
                                  </span>
                                )}
                                {inv.sentToTenant ? (
                                  <span className="px-1.5 py-0.2 rounded text-[8.5px] font-extrabold uppercase tracking-wide bg-emerald-50 text-emerald-800 border border-emerald-200" title={`Sent to tenant on ${inv.sentToTenantAt || 'Yes'}`}>
                                    Sent
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.2 rounded text-[8.5px] font-extrabold uppercase tracking-wide bg-slate-100 text-slate-600 border border-slate-200" title="Not yet dispatched to tenant">
                                    Not Sent
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-brand-stone">{inv.tenantName} ({inv.roomNumber})</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-brand-stone font-mono">
                          {inv.date}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-brand-secondary font-medium font-mono">
                          €{(inv.vatAmount ?? 0).toFixed(2)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap font-bold text-brand-dark font-mono">
                          €{(inv.totalAmount ?? 0).toFixed(2)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex flex-col space-y-1">
                            <span className={`inline-flex items-center w-max px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                              inv.status === 'Paid' 
                                ? 'bg-brand-surface text-brand-primary border-brand-border'
                                : inv.status === 'Desk Payment Requested'
                                ? 'bg-amber-100 text-amber-900 border-amber-300 font-bold'
                                : inv.status === 'Pending'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-rose-50 text-rose-800 border-rose-200'
                            }`}>
                              {inv.status === 'Desk Payment Requested' ? 'Desk Requested' : inv.status}
                            </span>
                            {inv.status === 'Pending' && getDaysRemaining(inv.dueDate) >= 0 && getDaysRemaining(inv.dueDate) <= 3 && (
                              <span className="inline-flex items-center gap-1 text-[9px] text-amber-600 font-extrabold animate-pulse">
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                <span>Nearing Due ({getDaysRemaining(inv.dueDate)}d)</span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end space-x-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPreviewingInvoice(inv);
                                setShowInvoicePdfModal(true);
                              }}
                              title="View / Download Official Invoice PDF"
                              className="p-1.5 text-brand-stone hover:text-brand-primary hover:bg-brand-surface rounded-lg border border-transparent hover:border-brand-border transition-colors cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isSendingInvoiceEmail}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSendInvoice(inv);
                              }}
                              title={inv.sentToTenant ? `Dispatched to tenant on ${inv.sentToTenantAt || 'Yes'}. Click to re-send.` : "Send Invoice to Tenant"}
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                inv.sentToTenant
                                  ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                                  : 'text-brand-stone hover:text-brand-primary hover:bg-brand-surface border-transparent hover:border-brand-border'
                              }`}
                            >
                              <Send className="h-3.5 w-3.5" />
                            </button>
                            {inv.status !== 'Paid' && onAddNotification && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSendReminder(inv);
                                }}
                                title="Auto-Send Reminder"
                                className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-lg border border-transparent hover:border-amber-200 transition-colors cursor-pointer"
                              >
                                <Clock className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedInvoiceId(inv.id);
                              }}
                              className={`px-2.5 py-1 text-[10px] font-bold rounded cursor-pointer border ${
                                isSelected 
                                  ? 'bg-brand-primary text-white border-brand-primary' 
                                  : 'bg-brand-surface border-brand-border text-brand-secondary hover:bg-brand-bg'
                              }`}
                            >
                              Breakdown
                            </button>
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

          {/* Dedicated Desk Settlement Log Section */}
          <div className="bg-white rounded-2xl border border-brand-border p-6 shadow-xs space-y-5">
            {/* Header & Main Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-brand-surface pb-4">
              <div className="space-y-1">
                <div className="flex items-center space-x-2">
                  <span className="p-1.5 bg-brand-primary text-white rounded-lg">
                    <Building className="h-4 w-4" />
                  </span>
                  <h4 className="font-bold text-brand-dark text-base font-serif">Desk Settlement Log</h4>
                  <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold rounded-full">
                    Desk Settle Active
                  </span>
                </div>
                <p className="text-xs text-brand-stone">
                  Audit log of all physical payments (cash, card terminal, or manual receipts) processed by desk staff
                </p>
              </div>

              <div className="flex items-center space-x-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openDeskSettlementModal()}
                  className="px-3 py-1.5 bg-brand-primary hover:bg-[#4E4E37] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-brand flex items-center space-x-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Log Desk Payment</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportModalDataset('desk_settlement');
                    setShowExportModal(true);
                  }}
                  className="px-3 py-1.5 bg-brand-surface hover:bg-brand-bg border border-brand-border text-brand-secondary text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center space-x-1.5"
                  title="Export Desk Settlement Log with timeline filter to CSV"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {/* Desk Settlement Summary Metrics Row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3.5 bg-brand-surface/60 border border-brand-border rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-brand-stone uppercase tracking-wider block">Total Desk Revenue</span>
                <div className="flex items-baseline space-x-1">
                  <span className="text-lg font-mono font-extrabold text-brand-primary">€{deskCollected.toFixed(2)}</span>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">100% Desk</span>
                </div>
              </div>
              <div className="p-3.5 bg-brand-surface/60 border border-brand-border rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-brand-stone uppercase tracking-wider block">Total Desk Transactions</span>
                <div className="flex items-baseline space-x-1">
                  <span className="text-lg font-mono font-extrabold text-brand-dark">{deskSettledInvoices.length}</span>
                  <span className="text-[10px] text-brand-stone">Receipts Logged</span>
                </div>
              </div>
              <div className="p-3.5 bg-brand-surface/60 border border-brand-border rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-brand-stone uppercase tracking-wider block">Latest Desk Settle</span>
                <div className="text-xs font-mono font-bold text-brand-dark truncate">
                  {deskSettledInvoices[0]?.paymentDate || deskSettledInvoices[0]?.date || 'Today'}
                </div>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
              {/* Search input */}
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-brand-stone" />
                <input
                  type="text"
                  placeholder="Search desk settlements (Invoice #, Resident, Suite)..."
                  value={deskSearchTerm}
                  onChange={(e) => setDeskSearchTerm(e.target.value)}
                  className="w-full bg-brand-surface/50 border border-brand-border rounded-xl pl-9 pr-3 py-1.5 text-xs text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary placeholder-brand-stone/60"
                />
              </div>

              {/* Method filter buttons */}
              <div className="flex items-center space-x-1 bg-brand-surface p-1 rounded-xl border border-brand-border shrink-0">
                <button
                  type="button"
                  onClick={() => setDeskFilterMethod('All')}
                  className={`px-2.5 py-1 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
                    deskFilterMethod === 'All' ? 'bg-brand-primary text-white' : 'text-brand-secondary hover:text-brand-dark'
                  }`}
                >
                  All Methods
                </button>
                <button
                  type="button"
                  onClick={() => setDeskFilterMethod('Cash')}
                  className={`px-2.5 py-1 text-[10px] font-bold rounded-lg transition-all cursor-pointer flex items-center space-x-1 ${
                    deskFilterMethod === 'Cash' ? 'bg-emerald-700 text-white shadow-xs' : 'text-brand-secondary hover:text-brand-dark'
                  }`}
                >
                  <Banknote className="h-3 w-3" />
                  <span>Cash</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeskFilterMethod('Card (POS Terminal)')}
                  className={`px-2.5 py-1 text-[10px] font-bold rounded-lg transition-all cursor-pointer flex items-center space-x-1 ${
                    deskFilterMethod === 'Card (POS Terminal)' ? 'bg-blue-700 text-white shadow-xs' : 'text-brand-secondary hover:text-brand-dark'
                  }`}
                >
                  <CreditCard className="h-3 w-3" />
                  <span>Card (POS Terminal)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeskFilterMethod('Bank Transfer')}
                  className={`px-2.5 py-1 text-[10px] font-bold rounded-lg transition-all cursor-pointer flex items-center space-x-1 ${
                    deskFilterMethod === 'Bank Transfer' ? 'bg-purple-700 text-white shadow-xs' : 'text-brand-secondary hover:text-brand-dark'
                  }`}
                >
                  <Landmark className="h-3 w-3" />
                  <span>Bank Transfer</span>
                </button>
              </div>
            </div>

            {/* List of Desk Settlements */}
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {filteredDeskLogs.length === 0 ? (
                <div className="text-center py-8 bg-brand-surface/30 rounded-xl border border-dashed border-brand-border space-y-2">
                  <Building className="h-8 w-8 text-brand-stone/40 mx-auto" />
                  <p className="text-xs font-bold text-brand-dark">No desk settlements match filters</p>
                  <p className="text-[10px] text-brand-stone">Record a desk payment or adjust your search filter</p>
                  <button
                    type="button"
                    onClick={() => openDeskSettlementModal()}
                    className="mt-2 inline-flex items-center space-x-1 px-3 py-1.5 bg-brand-primary text-white text-[10.5px] font-bold rounded-lg cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Process Desk Payment</span>
                  </button>
                </div>
              ) : (
                filteredDeskLogs.map((pLog) => (
                  <div 
                    key={`desk-log-${pLog.id}`}
                    onClick={() => setSelectedInvoiceId(pLog.id)}
                    className={`p-3.5 bg-brand-surface/40 hover:bg-brand-surface rounded-xl border transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      selectedInvoiceId === pLog.id ? 'border-brand-primary bg-brand-surface ring-1 ring-brand-primary' : 'border-brand-border'
                    }`}
                  >
                    <div className="flex items-center space-x-3">
                      <div className="p-2.5 bg-white text-brand-primary border border-brand-border rounded-xl shadow-2xs shrink-0">
                        <Building className="h-4 w-4" />
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-brand-dark text-xs">{getInvoiceDisplayNumber(pLog)}</span>
                          {isGeneratedInvoice(pLog) && (
                            <span className="px-1.5 py-0.2 rounded text-[8.5px] font-extrabold uppercase tracking-wide bg-purple-50 text-purple-700 border border-purple-200">
                              Generated
                            </span>
                          )}
                          {(() => {
                            const pm = (pLog.paymentMethod || '').toLowerCase();
                            if (pm.includes('cash')) {
                              return (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-300 text-[9px] font-extrabold rounded">
                                  <Banknote className="h-2.5 w-2.5 text-emerald-700" />
                                  <span>Cash</span>
                                </span>
                              );
                            }
                            if (pm.includes('card') || pm.includes('terminal') || pm.includes('pos')) {
                              return (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-800 border border-blue-300 text-[9px] font-extrabold rounded">
                                  <CreditCard className="h-2.5 w-2.5 text-blue-700" />
                                  <span>Card (POS Terminal)</span>
                                </span>
                              );
                            }
                            if (pm.includes('bank') || pm.includes('wire') || pm.includes('transfer')) {
                              return (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-50 text-purple-800 border border-purple-300 text-[9px] font-extrabold rounded">
                                  <Landmark className="h-2.5 w-2.5 text-purple-700" />
                                  <span>Bank Transfer</span>
                                </span>
                              );
                            }
                            return (
                              <span className="px-2 py-0.5 bg-slate-100 text-slate-800 border border-slate-300 text-[9px] font-extrabold rounded">
                                {pLog.paymentMethod || 'Desk Settlement'}
                              </span>
                            );
                          })()}
                        </div>
                        <p className="text-[11px] text-brand-secondary font-medium">
                          {pLog.tenantName} • <span className="font-semibold text-brand-dark">{pLog.roomNumber}</span> ({pLog.building || 'Main Building'})
                        </p>
                        <p className="text-[9.5px] text-brand-stone flex items-center space-x-1">
                          <ShieldCheck className="h-3 w-3 text-emerald-600 inline" />
                          <span>Physically processed at desk by staff</span>
                        </p>
                        {pLog.notes && (
                          <div className="text-[10px] text-brand-dark bg-amber-50/80 border border-amber-200/80 px-2 py-0.5 rounded-md inline-block font-medium mt-1">
                            <span className="font-bold text-amber-900">Paper Trail:</span> {pLog.notes}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="text-right sm:self-center shrink-0 border-t sm:border-t-0 border-brand-border/60 pt-2 sm:pt-0">
                      <span className="font-bold font-mono text-brand-primary text-sm block">+€{(pLog.totalAmount ?? 0).toFixed(2)}</span>
                      <span className="block text-[10px] text-brand-stone font-mono">{pLog.paymentDate || pLog.date}</span>
                      <div className="flex items-center justify-end space-x-2 mt-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewingInvoice(pLog);
                            setShowInvoicePdfModal(true);
                          }}
                          className="text-[9.5px] text-brand-primary hover:underline font-bold flex items-center space-x-1 cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          <span>View PDF</span>
                        </button>
                        <span className="text-brand-stone/40">•</span>
                        <span className="text-[9.5px] text-brand-secondary font-bold hover:underline inline-block">
                          Breakdown &rarr;
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>

        {/* Right Side Detail Invoice Receipt Breakdown Column */}
        <div className="xl:col-span-1">
          {selectedInvoice ? (
            <div className="bg-white rounded-2xl border border-brand-border p-6 shadow-xs space-y-5 sticky top-4 animate-scale-up">
              
              {/* Receipt Header */}
              <div className="border-b border-brand-border pb-4 space-y-2 text-center">
                <p className="text-[10px] uppercase font-bold text-brand-stone tracking-wider">Invoice Statement Breakdown</p>
                <div className="flex items-center justify-center space-x-2">
                  <h4 className="text-lg font-extrabold text-brand-dark font-mono">{getInvoiceDisplayNumber(selectedInvoice)}</h4>
                  {isGeneratedInvoice(selectedInvoice) && (
                    <span className="px-2 py-0.5 rounded text-[9px] font-extrabold uppercase bg-purple-100 text-purple-800 border border-purple-200">
                      Official Generated
                    </span>
                  )}
                </div>
                <div className="inline-flex items-center justify-center">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border uppercase ${
                    selectedInvoice.status === 'Paid' 
                      ? 'bg-brand-surface text-brand-primary border-brand-border'
                      : selectedInvoice.status === 'Pending'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200 animate-pulse'
                  }`}>
                    {selectedInvoice.status} Statement
                  </span>
                </div>
              </div>

              {/* Resident details */}
              <div className="text-xs space-y-1 bg-brand-surface p-3 rounded-xl border border-brand-border">
                <div className="flex justify-between">
                  <span className="text-brand-stone font-semibold">Leaseholder:</span>
                  <strong className="text-brand-dark">{selectedInvoice.tenantName}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-brand-stone font-semibold">Suite:</span>
                  <span className="text-brand-dark font-mono">{selectedInvoice.roomNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-brand-stone font-semibold">Building:</span>
                  <span className="text-brand-secondary font-medium truncate max-w-[150px]">{selectedInvoice.building}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-brand-stone font-semibold">Due Date:</span>
                  <span className="text-brand-secondary font-mono">{selectedInvoice.dueDate}</span>
                </div>
                {selectedInvoice.invoiceFileName && (
                  <div className="flex justify-between items-center pt-1.5 border-t border-brand-border/60">
                    <span className="text-brand-stone font-semibold">Attached Invoice:</span>
                    <button
                      onClick={() => showToast(`File preview: ${selectedInvoice.invoiceFileName}`, 'info')}
                      className="text-[10px] text-emerald-700 hover:text-emerald-800 font-bold underline flex items-center gap-1 cursor-pointer"
                    >
                      <Receipt className="h-3 w-3 shrink-0" />
                      <span className="truncate max-w-[120px]">{selectedInvoice.invoiceFileName}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Official Generated Invoice Action Card */}
              <div className={`p-3.5 rounded-xl border space-y-2 text-xs ${
                isGeneratedInvoice(selectedInvoice)
                  ? 'bg-purple-50/70 border-purple-200 text-purple-950'
                  : 'bg-brand-surface border-brand-border text-brand-dark'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-1.5 font-bold">
                    <FileText className={`h-4 w-4 ${isGeneratedInvoice(selectedInvoice) ? 'text-purple-700' : 'text-brand-primary'}`} />
                    <span>{isGeneratedInvoice(selectedInvoice) ? 'Official Generated Document' : 'Invoice Statement Document'}</span>
                  </div>
                  {isGeneratedInvoice(selectedInvoice) && (
                    <span className="text-[8.5px] bg-purple-200 text-purple-900 font-mono font-bold px-1.5 py-0.2 rounded uppercase">
                      Template Verified
                    </span>
                  )}
                </div>
                <p className="text-[10.5px] leading-relaxed text-brand-stone">
                  {isGeneratedInvoice(selectedInvoice)
                    ? 'Generated with official Seven Rocks GmbH banking credentials, line items, and VAT breakdown.'
                    : 'View, print, or download the full-fidelity Seven Rocks invoice statement as a PDF.'}
                </p>
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewingInvoice(selectedInvoice);
                      setShowInvoicePdfModal(true);
                    }}
                    className="flex-1 py-2 bg-brand-primary hover:bg-[#4E4E37] text-white text-[11px] font-bold rounded-lg transition-colors flex items-center justify-center space-x-1.5 cursor-pointer shadow-xs"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>View / Print PDF</span>
                  </button>
                  <a
                    href="/dashboard/documents"
                    className="px-3 py-2 bg-white hover:bg-brand-surface border border-brand-border text-brand-primary text-[11px] font-bold rounded-lg transition-colors flex items-center space-x-1 cursor-pointer"
                    title="Open Document Generator"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Generator</span>
                  </a>
                </div>
              </div>

              {/* Itemized pricing items */}
              <div className="space-y-2">
                <h5 className="text-[10px] uppercase font-bold text-brand-stone tracking-wider font-sans">Itemized Rents & Services</h5>
                
                <div className="divide-y divide-brand-border text-xs">
                  {/* Base Rent */}
                  <div className="flex justify-between py-2">
                    <span className="text-brand-secondary">Monthly Base rent</span>
                    <span className="font-bold text-brand-dark font-mono">€{(selectedInvoice.rentAmount ?? 0).toFixed(2)}</span>
                  </div>

                  {/* Extra Person Surcharge */}
                  {selectedInvoice.extraPersonSurcharge > 0 && (
                    <div className="flex justify-between py-2">
                      <span className="text-brand-secondary">Co-occupant Extra Surcharge</span>
                      <span className="font-bold text-brand-dark font-mono">€{(selectedInvoice.extraPersonSurcharge ?? 0).toFixed(2)}</span>
                    </div>
                  )}

                  {/* Addon Subscriptions */}
                  {selectedInvoice.addOnTotal > 0 && (
                    <div className="flex justify-between py-2">
                      <span className="text-brand-secondary">Add-on service bundle</span>
                      <span className="font-bold text-brand-dark font-mono">€{(selectedInvoice.addOnTotal ?? 0).toFixed(2)}</span>
                    </div>
                  )}

                  {/* One-Time Admin Fee */}
                  {selectedInvoice.adminFee > 0 && (
                    <div className="flex justify-between py-2">
                      <span className="text-brand-secondary">One-time administrative fee</span>
                      <span className="font-bold text-brand-dark font-mono">€{(selectedInvoice.adminFee ?? 0).toFixed(2)}</span>
                    </div>
                  )}

                  {/* Security deposit */}
                  {selectedInvoice.depositAmount > 0 && (
                    <div className="flex justify-between py-2">
                      <span className="text-brand-secondary">Security Escrow Deposit</span>
                      <span className="font-bold text-brand-dark font-mono">€{(selectedInvoice.depositAmount ?? 0).toFixed(2)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Financial calculations */}
              {(() => {
                const componentSum = Number(
                  (
                    (selectedInvoice.rentAmount ?? 0) +
                    (selectedInvoice.extraPersonSurcharge ?? 0) +
                    (selectedInvoice.addOnTotal ?? 0) +
                    (selectedInvoice.adminFee ?? 0) +
                    (selectedInvoice.depositAmount ?? 0)
                  ).toFixed(2)
                );
                const displaySubtotal = componentSum > 0 ? componentSum : (selectedInvoice.subtotal ?? 0);
                const displayVat = selectedInvoice.vatAmount ?? 0;
                const displayTotal = Number((displaySubtotal + displayVat).toFixed(2));
                const finalTotal =
                  Math.abs(displayTotal - (selectedInvoice.totalAmount ?? 0)) > 0.05 && componentSum > 0
                    ? displayTotal
                    : (selectedInvoice.totalAmount ?? displayTotal);

                return (
                  <div className="pt-3 border-t border-brand-border space-y-1.5 text-xs bg-brand-surface p-3 rounded-xl border border-brand-border">
                    <div className="flex justify-between">
                      <span className="text-brand-secondary font-semibold">Subtotal</span>
                      <span className="font-bold text-brand-dark font-mono">€{displaySubtotal.toFixed(2)}</span>
                    </div>
                    {displayVat > 0 && (
                      <div className="flex justify-between text-brand-secondary">
                        <span>Tax / VAT {selectedInvoice.vatRate ? `(${selectedInvoice.vatRate}%)` : ''}</span>
                        <span className="font-semibold font-mono">€{displayVat.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="pt-2 border-t border-brand-border flex justify-between font-extrabold text-brand-dark text-[13px]">
                      <span>Total Due</span>
                      <span className="font-mono">€{finalTotal.toFixed(2)}</span>
                    </div>
                  </div>
                );
              })()}

              {/* Tenant Email Dispatch */}
              <div className="pt-2 border-t border-brand-border space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] text-brand-stone font-bold uppercase font-sans">Tenant Delivery</span>
                  <span className={`px-2 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                    selectedInvoice.sentToTenant
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-amber-100 text-amber-900 border border-amber-300'
                  }`}>
                    {selectedInvoice.sentToTenant ? `Sent (${selectedInvoice.sentToTenantAt || 'Dispatched'})` : 'Not Sent Yet'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isSendingInvoiceEmail}
                  onClick={() => handleSendInvoice(selectedInvoice)}
                  className={`w-full py-2.5 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer ${
                    selectedInvoice.sentToTenant
                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300'
                      : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-emerald-700/20'
                  }`}
                >
                  {isSendingInvoiceEmail ? (
                    <>
                      <div className="h-4 w-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      <span>Sending to Tenant...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 shrink-0" />
                      <span>{selectedInvoice.sentToTenant ? 'Re-Send Invoice to Tenant' : 'Send Invoice to Tenant'}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Auto-Send Reminder Action */}
              {selectedInvoice.status !== 'Paid' && onAddNotification && (
                <div className="pt-2 border-t border-brand-border space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] text-brand-stone font-bold uppercase font-sans">Resident Notification</span>
                    {getDaysRemaining(selectedInvoice.dueDate) >= 0 && getDaysRemaining(selectedInvoice.dueDate) <= 3 && (
                      <span className="text-[9px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full uppercase tracking-wider animate-pulse">
                        Nearing Due
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSendReminder(selectedInvoice)}
                    className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl transition-all shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer"
                  >
                    <Clock className="h-4 w-4 shrink-0" />
                    <span>Auto-Send Reminder</span>
                  </button>
                </div>
              )}

              {/* Front Desk Settlement Review & Confirmation */}
              {selectedInvoice.status === 'Desk Payment Requested' && (
                <div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl space-y-2.5 text-xs shadow-xs">
                  <div className="flex items-center justify-between gap-2 text-amber-950 font-bold">
                    <div className="flex items-center space-x-2">
                      <Clock className="h-4 w-4 text-amber-700 shrink-0" />
                      <span>Front Desk Settlement Review</span>
                    </div>
                    <HelpTooltip
                      title="Confirming Desk Payments"
                      description="Verify the resident paid at reception, choose Cash, Card, or Bank Transfer, and enter a receipt reference to record it in the Desk Settlement Log."
                      docId="staff-billing"
                      context="staff"
                    />
                  </div>
                  <p className="text-[11px] text-amber-900 leading-relaxed">
                    Resident has requested to settle this invoice at reception. Select payment method and record paper trail reference:
                  </p>
                  <button
                    onClick={() => openDeskSettlementModal(selectedInvoice.id, 'Verified & settled at reception')}
                    className="w-full py-2.5 bg-brand-primary hover:bg-[#4E4E37] text-white text-[11px] font-bold rounded-xl transition-colors text-center cursor-pointer flex items-center justify-center space-x-1.5 shadow-sm"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Settle Payment at Desk (Cash / Card / Bank)</span>
                  </button>
                  <button
                    onClick={() => onUpdateInvoiceStatus(selectedInvoice.id, 'Pending')}
                    className="w-full py-1.5 bg-white hover:bg-amber-100/50 border border-amber-300 text-amber-900 text-[10px] font-semibold rounded-lg transition-colors text-center cursor-pointer"
                  >
                    Revert to Pending
                  </button>
                </div>
              )}

              {/* Standard Desk Settlement for Pending / Overdue Invoices */}
              {selectedInvoice.status !== 'Paid' && selectedInvoice.status !== 'Desk Payment Requested' && (
                <div className="space-y-2.5 pt-2">
                  <p className="text-[10px] text-brand-stone font-bold uppercase text-center font-sans">Settle Account balance</p>
                  <button
                    onClick={() => openDeskSettlementModal(selectedInvoice.id)}
                    className="w-full py-2.5 bg-brand-surface hover:bg-[#E5E0D8] border border-brand-border text-brand-primary text-[11px] font-bold rounded-xl transition-colors text-center cursor-pointer flex items-center justify-center space-x-1.5 shadow-xs"
                  >
                    <Building className="h-4 w-4" />
                    <span>Settle Paid at Desk (Cash / Card / Bank)</span>
                  </button>
                </div>
              )}

              {selectedInvoice.status === 'Paid' && (
                <div className="pt-2 bg-brand-surface text-brand-primary border border-brand-border p-3 rounded-xl text-[11px] font-bold space-y-1 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                    <span>Settled via {selectedInvoice.paymentMethod || 'Desk Settlement'}</span>
                  </div>
                  {selectedInvoice.notes && (
                    <p className="text-[10px] font-normal text-brand-stone italic border-t border-brand-border/60 pt-1 mt-1">
                      Paper Trail: {selectedInvoice.notes}
                    </p>
                  )}
                </div>
              )}

            </div>
          ) : (
            <div className="bg-brand-surface border-2 border-dashed border-brand-border rounded-2xl p-12 text-center text-brand-stone text-xs">
              Select an invoice to review itemized charges, surcharge, one-time admin fees, and settle accounts.
            </div>
          )}
        </div>

      </div>

      {/* Manual Invoice Raise Dialog */}
      {showAddInvoiceModal && (
        <div className="fixed inset-0 bg-slate-950/60 flex items-center justify-center p-4 z-50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl border border-brand-border max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl animate-scale-up">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-bold text-brand-dark text-base font-serif">Generate Special Statement</h3>
                <p className="text-xs text-brand-stone">Raise manually configured invoice for billing</p>
              </div>
              <button 
                onClick={() => setShowAddInvoiceModal(false)}
                className="text-brand-stone hover:text-brand-dark cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateInvoice} className="space-y-4 text-xs">
              
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block font-bold text-brand-stone">Leaseholder Recipient</label>
                  {formTenantId === 'none' && (
                    <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                      Null / Manual Entry
                    </span>
                  )}
                </div>
                <select
                  value={formTenantId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormTenantId(val);
                    const t = tenants.find(item => item.id === val);
                    if (t) {
                      setFormRentAmount(t.monthlyRent ?? getDefaultMonthlyRentForPropertyType(t.propertyType));
                      setManualTenantName(t.name);
                      setManualRoomNumber(t.roomNumber || '');
                      setManualBuilding(t.building || 'Seven Rocks');
                    } else {
                      setFormRentAmount(0);
                      setManualTenantName('');
                      setManualRoomNumber('');
                      setManualBuilding('Seven Rocks');
                    }
                  }}
                  className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-medium text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                >
                  <option value="none">-- None / Manual Entry (Manual Resident &amp; Values) --</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>{t.name} ({t.roomNumber})</option>
                  ))}
                </select>
              </div>

              {/* Invoice Number & Due Date (Always visible for both resident and manual invoices) */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-bold text-brand-stone">Invoice Number</label>
                  <input
                    type="text"
                    value={manualCustomInvoiceNo}
                    onChange={(e) => setManualCustomInvoiceNo(e.target.value)}
                    placeholder="Auto-generated if empty"
                    className="w-full bg-brand-surface border border-brand-border rounded-lg p-2 font-mono text-xs font-semibold text-brand-dark focus:ring-1 focus:ring-brand-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-bold text-brand-stone">Payment Due Date</label>
                  <input
                    type="date"
                    value={manualDueDate}
                    onChange={(e) => setManualDueDate(e.target.value)}
                    className="w-full bg-brand-surface border border-brand-border rounded-lg p-2 font-medium text-brand-dark text-xs focus:ring-1 focus:ring-brand-primary focus:outline-none"
                  />
                </div>
              </div>

              {/* Manual Resident & Premises Inputs when formTenantId is 'none' */}
              {formTenantId === 'none' && (
                <div className="p-3 bg-amber-50/80 rounded-xl border border-amber-200 space-y-3">
                  <div className="space-y-1">
                    <label className="block font-bold text-amber-900">
                      Resident / Guest Name <span className="text-amber-700">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={manualTenantName}
                      onChange={(e) => setManualTenantName(e.target.value)}
                      placeholder="Full resident or company name"
                      className="w-full bg-white border border-amber-300 rounded-lg p-2 font-semibold text-brand-dark text-xs focus:ring-1 focus:ring-amber-500 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block font-bold text-amber-900">Unit / Room</label>
                      <input
                        type="text"
                        value={manualRoomNumber}
                        onChange={(e) => setManualRoomNumber(e.target.value)}
                        placeholder="e.g. 312"
                        className="w-full bg-white border border-amber-300 rounded-lg p-2 font-medium text-brand-dark text-xs focus:ring-1 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block font-bold text-amber-900">Building / Location</label>
                      <input
                        type="text"
                        value={manualBuilding}
                        onChange={(e) => setManualBuilding(e.target.value)}
                        placeholder="e.g. Seven Rocks"
                        className="w-full bg-white border border-amber-300 rounded-lg p-2 font-medium text-brand-dark text-xs focus:ring-1 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block font-bold text-brand-stone">Base Rent (€)</label>
                  <input
                    type="number"
                    value={formRentAmount}
                    onChange={(e) => setFormRentAmount(Number(e.target.value))}
                    className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-semibold font-mono text-brand-dark focus:ring-1 focus:ring-brand-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block font-bold text-brand-stone">Add-on Bundle Total (€)</label>
                  <input
                    type="number"
                    value={formAddonTotal}
                    onChange={(e) => setFormAddonTotal(Number(e.target.value))}
                    className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-semibold font-mono text-brand-dark focus:ring-1 focus:ring-brand-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block font-bold text-brand-stone">One-Time Admin Fee (€)</label>
                    <button
                      type="button"
                      onClick={() => setFormAdminFee(90)}
                      className="text-[10px] font-bold text-brand-primary hover:underline cursor-pointer"
                    >
                      +€90
                    </button>
                  </div>
                  <input
                    type="number"
                    value={formAdminFee}
                    onChange={(e) => setFormAdminFee(Number(e.target.value))}
                    placeholder="€90 if initial move-in"
                    className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-semibold font-mono text-brand-dark focus:ring-1 focus:ring-brand-primary focus:outline-none placeholder-brand-stone/50"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block font-bold text-brand-stone">Escrow Security Deposit (€)</label>
                    {formTenantId !== 'none' && (
                      <button
                        type="button"
                        onClick={() => {
                          const t = tenants.find(item => item.id === formTenantId);
                          if (t) setFormDepositAmount(t.depositAmount || 0);
                        }}
                        className="text-[10px] font-bold text-brand-primary hover:underline cursor-pointer"
                      >
                        Pre-fill
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    value={formDepositAmount}
                    onChange={(e) => setFormDepositAmount(Number(e.target.value))}
                    className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-semibold font-mono text-brand-dark focus:ring-1 focus:ring-brand-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block font-bold text-brand-stone">Tax / VAT (€) <span className="font-normal text-brand-stone/70">(Optional, manual entry)</span></label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={formVatAmount || ''}
                  onChange={(e) => setFormVatAmount(parseFloat(e.target.value) || 0)}
                  placeholder="0.00"
                  className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-semibold font-mono text-brand-dark focus:ring-1 focus:ring-brand-primary focus:outline-none placeholder-brand-stone/50"
                />
              </div>

              <div className="bg-brand-surface p-3 rounded-xl border border-brand-border space-y-1 text-brand-secondary leading-normal">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-brand-dark font-serif">Total Statement Amount:</span>
                  <span className="font-extrabold text-brand-dark font-mono text-sm">
                    €{(formRentAmount + (formTenantId !== 'none' && tenants.find(t => t.id === formTenantId)?.hasExtraPerson ? 100 : 0) + Number(formAddonTotal) + Number(formDepositAmount) + Number(formAdminFee) + Number(formVatAmount)).toFixed(2)}
                  </span>
                </div>
                <p className="text-[11px] text-brand-stone mt-1">
                  Co-occupant surcharge (€100.00/mo) is added automatically if enabled on the selected resident.
                </p>
              </div>

              <div className="flex space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddInvoiceModal(false)}
                  className="flex-1 py-2.5 bg-brand-surface hover:bg-brand-bg border border-brand-border text-brand-secondary rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Dismiss
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-brand-primary hover:bg-[#4E4E37] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Raise Invoice
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* Monthly Rental Invoice Upload Dialog */}
      {showUploadInvoiceModal && (
        <div className="fixed inset-0 bg-slate-950/60 flex items-center justify-center p-4 z-50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl border border-brand-border max-w-md w-full p-6 space-y-6 shadow-2xl animate-scale-up">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-bold text-brand-dark text-base font-serif">Upload Monthly Rental Invoice</h3>
                <p className="text-xs text-brand-stone">Record monthly rental billing receipt & file attachment</p>
              </div>
              <button 
                type="button"
                onClick={() => setShowUploadInvoiceModal(false)}
                className="text-brand-stone hover:text-brand-dark cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUploadInvoice} className="space-y-4 text-xs">
              
              <div className="space-y-1.5">
                <label className="block font-bold text-brand-stone">Leaseholder Recipient</label>
                <select
                  value={uploadTenantId}
                  onChange={(e) => setUploadTenantId(e.target.value)}
                  className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-medium text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>{t.name} ({t.roomNumber})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="block font-bold text-brand-stone">Monthly Invoice # *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. RNT-2026-07"
                    value={uploadInvoiceNumber}
                    onChange={(e) => setUploadInvoiceNumber(e.target.value)}
                    className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-semibold font-mono text-brand-dark focus:ring-1 focus:ring-brand-primary focus:outline-none placeholder-brand-stone/55"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block font-bold text-brand-stone">Gross Amount (€) *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="e.g. 1450.00"
                    value={uploadPrice}
                    onChange={(e) => setUploadPrice(e.target.value)}
                    className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-semibold font-mono text-brand-dark focus:ring-1 focus:ring-brand-primary focus:outline-none placeholder-brand-stone/55"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block font-bold text-brand-stone">VAT Rate (%)</label>
                  <select
                    value={uploadVatRate}
                    onChange={(e) => setUploadVatRate(Number(e.target.value))}
                    className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-semibold font-mono text-brand-dark focus:ring-1 focus:ring-brand-primary focus:outline-none"
                  >
                    <option value={10}>10%</option>
                    <option value={20}>20%</option>
                    <option value={0}>0%</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block font-bold text-brand-stone mb-1 uppercase tracking-wider">Upload Rental Agreement / Invoice PDF *</label>
                <div className="relative">
                  <input
                    type="file"
                    required
                    accept=".pdf,.doc,.docx,image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setUploadedFileName(file.name);
                      }
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                  />
                  <div className="w-full bg-[#FAF9F6] hover:bg-brand-surface border-2 border-dashed border-brand-border rounded-xl p-6 flex flex-col items-center justify-center space-y-1 text-center cursor-pointer transition-colors">
                    <Receipt className="h-6 w-6 text-brand-primary" />
                    <span className="text-xs font-bold text-brand-dark">
                      {uploadedFileName ? `Selected: ${uploadedFileName}` : "Drag & Drop or click to browse files"}
                    </span>
                    <span className="text-[10px] text-brand-stone">Accepts PDF, DOCX, PNG, JPG</span>
                  </div>
                </div>
              </div>

              <div className="flex space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUploadInvoiceModal(false)}
                  className="flex-1 py-2.5 bg-brand-surface hover:bg-brand-bg border border-brand-border text-brand-secondary rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Dismiss
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Save & Upload
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* Front Desk Settlement Process Modal (Cash / Card / Bank Transfer with Paper Trail) */}
      {showDeskSettlementModal && (
        <div className="fixed inset-0 bg-slate-950/60 flex items-center justify-center p-4 z-50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl border border-brand-border max-w-lg w-full p-6 space-y-5 shadow-2xl animate-scale-up">
            <div className="flex justify-between items-start border-b border-brand-surface pb-3">
              <div>
                <h3 className="font-bold text-brand-dark text-base font-serif">Front Desk Payment Settlement</h3>
                <p className="text-xs text-brand-stone">Select exact payment method and record paper trail reference</p>
              </div>
              <button 
                type="button"
                onClick={() => setShowDeskSettlementModal(false)}
                className="text-brand-stone hover:text-brand-dark cursor-pointer p-1 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleDeskSettlementSubmit} className="space-y-4 text-xs">
              {/* Selected Invoice Banner or Dropdown */}
              {settlementInvoiceId ? (
                (() => {
                  const targetInv = invoices.find(inv => inv.id === settlementInvoiceId);
                  return (
                    <div className="p-3 bg-brand-surface rounded-xl border border-brand-border space-y-1">
                      <div className="flex justify-between items-center">
                        <span className="font-mono font-bold text-brand-dark text-xs">
                          {targetInv ? getInvoiceDisplayNumber(targetInv) : settlementInvoiceId}
                        </span>
                        <span className="font-mono font-bold text-brand-primary text-sm">
                          €{(targetInv?.totalAmount ?? 0).toFixed(2)}
                        </span>
                      </div>
                      <p className="text-[11px] text-brand-secondary font-medium">
                        Resident: <strong className="text-brand-dark">{targetInv?.tenantName || 'Resident'}</strong> • Unit {targetInv?.roomNumber || '—'} ({targetInv?.building || 'Seven Rocks'})
                      </p>
                      <div className="flex items-center justify-between pt-1 text-[10px] text-brand-stone border-t border-brand-border/60">
                        <span>Current Status: <strong className="text-amber-800">{targetInv?.status}</strong></span>
                        <button
                          type="button"
                          onClick={() => setSettlementInvoiceId('')}
                          className="text-brand-primary hover:underline font-semibold cursor-pointer"
                        >
                          Change Invoice
                        </button>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="space-y-1.5">
                  <label className="block font-bold text-brand-stone">Select Pending Invoice *</label>
                  <select
                    value={settlementInvoiceId}
                    onChange={(e) => setSettlementInvoiceId(e.target.value)}
                    className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-medium text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    required
                  >
                    <option value="">-- Choose Pending / Overdue Invoice --</option>
                    {invoices.filter(inv => inv.status !== 'Paid').map(inv => (
                      <option key={inv.id} value={inv.id}>
                        {getInvoiceDisplayNumber(inv)} - {inv.tenantName} (Unit {inv.roomNumber}) - €{(inv.totalAmount ?? 0).toFixed(2)} [{inv.status}]
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Exact Payment Method Selection: Cash | Card (POS Terminal) | Bank Transfer */}
              <div className="space-y-2">
                <label className="block font-bold text-brand-dark text-xs">
                  Exact Payment Method <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {/* Cash */}
                  <div
                    onClick={() => setSettlementMethod('Cash')}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-all space-y-1 flex flex-col justify-between ${
                      settlementMethod === 'Cash'
                        ? 'bg-emerald-50/80 border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs'
                        : 'bg-brand-surface/40 hover:bg-brand-surface border-brand-border'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className={`p-2 rounded-lg ${settlementMethod === 'Cash' ? 'bg-emerald-600 text-white' : 'bg-white text-emerald-700 border border-emerald-200'}`}>
                        <Banknote className="h-4 w-4" />
                      </div>
                      {settlementMethod === 'Cash' && (
                        <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                      )}
                    </div>
                    <div>
                      <p className="font-bold text-slate-900 text-xs mt-1">Cash</p>
                      <p className="text-[10px] text-slate-600 leading-tight">Physical cash received at front desk</p>
                    </div>
                  </div>

                  {/* Card (POS Terminal) */}
                  <div
                    onClick={() => setSettlementMethod('Card (POS Terminal)')}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-all space-y-1 flex flex-col justify-between ${
                      settlementMethod === 'Card (POS Terminal)'
                        ? 'bg-blue-50/80 border-blue-500 ring-2 ring-blue-500/20 shadow-xs'
                        : 'bg-brand-surface/40 hover:bg-brand-surface border-brand-border'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className={`p-2 rounded-lg ${settlementMethod === 'Card (POS Terminal)' ? 'bg-blue-600 text-white' : 'bg-white text-blue-700 border border-blue-200'}`}>
                        <CreditCard className="h-4 w-4" />
                      </div>
                      {settlementMethod === 'Card (POS Terminal)' && (
                        <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                      )}
                    </div>
                    <div>
                      <p className="font-bold text-slate-900 text-xs mt-1">Card (POS Terminal)</p>
                      <p className="text-[10px] text-slate-600 leading-tight">Physical card / PIN / terminal slip</p>
                    </div>
                  </div>

                  {/* Bank Transfer */}
                  <div
                    onClick={() => setSettlementMethod('Bank Transfer')}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-all space-y-1 flex flex-col justify-between ${
                      settlementMethod === 'Bank Transfer'
                        ? 'bg-purple-50/80 border-purple-500 ring-2 ring-purple-500/20 shadow-xs'
                        : 'bg-brand-surface/40 hover:bg-brand-surface border-brand-border'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className={`p-2 rounded-lg ${settlementMethod === 'Bank Transfer' ? 'bg-purple-600 text-white' : 'bg-white text-purple-700 border border-purple-200'}`}>
                        <Landmark className="h-4 w-4" />
                      </div>
                      {settlementMethod === 'Bank Transfer' && (
                        <span className="w-2 h-2 rounded-full bg-purple-600"></span>
                      )}
                    </div>
                    <div>
                      <p className="font-bold text-slate-900 text-xs mt-1">Bank Transfer</p>
                      <p className="text-[10px] text-slate-600 leading-tight">SEPA wire / transfer verified by desk</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Paper Trail Reference / Audit Note */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="block font-bold text-brand-dark text-xs">Paper Trail Reference / Audit Note</label>
                  <span className="text-[10px] text-brand-stone">Recommended for audit</span>
                </div>
                <input
                  type="text"
                  placeholder={
                    settlementMethod === 'Cash'
                      ? 'e.g. Cash Receipt #CR-2024-88, Handed over to Desk'
                      : settlementMethod === 'Card (POS Terminal)'
                      ? 'e.g. Terminal Auth #673901, Slip #42, Terminal 1'
                      : 'e.g. SEPA Transfer Ref #TXN-90412, Verified on account'
                  }
                  value={settlementNotes}
                  onChange={(e) => setSettlementNotes(e.target.value)}
                  className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-medium text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary placeholder-brand-stone/40"
                />
                <p className="text-[10.5px] text-brand-stone">
                  This reference will be saved to the paper trail on the resident invoice and the desk settlement ledger.
                </p>
              </div>

              {/* Audit Notice */}
              <div className="p-3 bg-brand-surface/60 border border-brand-border rounded-xl text-[11px] text-brand-secondary leading-relaxed flex items-start space-x-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-brand-dark">Paper Trail Confirmation:</span> Logging settlement as <strong>{settlementMethod}</strong> will immediately mark the invoice as <strong>Paid</strong>, record the settlement date, and update the invoice print view.
                </div>
              </div>

              {/* Modal Buttons */}
              <div className="flex space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDeskSettlementModal(false)}
                  className="flex-1 py-2.5 bg-brand-surface hover:bg-brand-bg border border-brand-border text-brand-secondary rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!settlementInvoiceId}
                  className="flex-1 py-2.5 bg-brand-primary hover:bg-[#4E4E37] disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-brand flex items-center justify-center space-x-1.5"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Confirm Settlement</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Official Seven Rocks Invoice PDF Preview Modal */}
      {showInvoicePdfModal && previewingInvoice && (
        <div className="fixed inset-0 bg-slate-950/75 flex items-center justify-center p-3 sm:p-6 z-50 backdrop-blur-xs animate-fade-in overflow-y-auto">
          <div className="bg-white rounded-2xl border border-brand-border max-w-4xl w-full max-h-[94vh] flex flex-col shadow-2xl animate-scale-up overflow-hidden my-auto">
            {/* Modal Top Bar */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-brand-border bg-[#FAF9F6] shrink-0">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-brand-primary text-white rounded-xl shadow-xs">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="font-bold text-brand-dark text-base font-serif">
                      Invoice #{getInvoiceDisplayNumber(previewingInvoice)}
                    </h3>
                    {isGeneratedInvoice(previewingInvoice) && (
                      <span className="px-2 py-0.5 rounded text-[9.5px] font-extrabold uppercase bg-purple-100 text-purple-800 border border-purple-200">
                        Official Generated
                      </span>
                    )}
                    <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold border uppercase ${
                      previewingInvoice.status === 'Paid'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : previewingInvoice.status === 'Pending'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-rose-50 text-rose-800 border-rose-200'
                    }`}>
                      {previewingInvoice.status}
                    </span>
                  </div>
                  <p className="text-xs text-brand-stone mt-0.5">
                    Official Seven Rocks GmbH Serviced Residence Statement • {previewingInvoice.tenantName} ({previewingInvoice.roomNumber})
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  disabled={isSendingInvoiceEmail}
                  onClick={() => handleSendInvoice(previewingInvoice)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer shadow-xs ${
                    previewingInvoice.sentToTenant
                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-emerald-700/20'
                  }`}
                  title={previewingInvoice.sentToTenant ? `Dispatched to tenant on ${previewingInvoice.sentToTenantAt || 'Yes'}. Click to re-send.` : "Send invoice notification email to tenant"}
                >
                  {isSendingInvoiceEmail ? (
                    <>
                      <div className="h-3.5 w-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>{previewingInvoice.sentToTenant ? 'Re-Send to Tenant' : 'Send to Tenant'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={isDownloadingPdf}
                  onClick={handleDownloadModalPdf}
                  className="px-4 py-2 bg-brand-primary hover:bg-[#4E4E37] text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer disabled:opacity-50 shadow-xs"
                >
                  {isDownloadingPdf ? (
                    <>
                      <div className="h-3.5 w-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Generating PDF...</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" />
                      <span>Download PDF</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handlePrintModalInvoice}
                  className="px-3.5 py-2 bg-white hover:bg-brand-surface border border-brand-border text-brand-dark rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer shadow-2xs"
                  title="Print official invoice"
                >
                  <Printer className="h-3.5 w-3.5 text-brand-stone" />
                  <span>Print</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowInvoicePdfModal(false)}
                  className="p-2 text-brand-stone hover:text-brand-dark rounded-xl hover:bg-brand-surface cursor-pointer transition-colors"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Modal Body - Printable A4 Document Preview */}
            <div className="flex-1 overflow-y-auto p-4 md:p-8 bg-slate-100 flex justify-center">
              <div
                id="billing-invoice-printable-template"
                className="bg-white p-8 md:p-12 rounded-xl shadow-lg w-full max-w-[794px] min-h-[750px] text-slate-900 text-xs font-sans space-y-6"
                style={{ width: '794px', boxSizing: 'border-box' }}
              >
                {/* Top Section: Brand & Company Info (Left) + Invoice Metadata (Right) */}
                <div className="flex justify-between items-start gap-4">
                  {/* Left: Logo & Company Address */}
                  <div className="space-y-4 max-w-[280px]">
                    <div className="flex items-center space-x-2.5">
                      <SevenRocksLogo className="h-10 w-10 text-[#A4854E]" />
                      <div className="flex flex-col">
                        <span className="font-serif text-lg tracking-[0.18em] font-bold text-[#A4854E] uppercase leading-tight">
                          Seven Rocks
                        </span>
                        <span className="text-[7.5px] tracking-[0.25em] text-[#8C733E] uppercase font-sans font-semibold">
                          Serviced Residences
                        </span>
                      </div>
                    </div>

                    <div className="text-[11px] leading-relaxed text-slate-800 space-y-0.5">
                      <p className="font-bold text-slate-900">{OFFICIAL_COMPANY_DETAILS.name}</p>
                      <p>{OFFICIAL_COMPANY_DETAILS.addressLine1}</p>
                      <p>{OFFICIAL_COMPANY_DETAILS.addressCity}</p>
                      <p><span className="font-semibold text-slate-700">E:</span> {OFFICIAL_COMPANY_DETAILS.email}</p>
                      <p><span className="font-semibold text-slate-700">T:</span> {OFFICIAL_COMPANY_DETAILS.phone}</p>
                      <p><span className="font-semibold text-slate-700">UID-Nr.:</span> {OFFICIAL_COMPANY_DETAILS.uidNr}</p>
                    </div>

                    {/* Recipient "To" Section */}
                    <div className="pt-2 text-[11px] leading-relaxed text-slate-800 space-y-0.5">
                      <p className="font-bold text-slate-900">To</p>
                      <p className="font-semibold text-slate-900">{previewingInvoice.tenantName || 'Resident'}</p>
                      <p><span className="font-semibold text-slate-700">Accommodation:</span> Unit {previewingInvoice.roomNumber}, {previewingInvoice.building}</p>
                      {previewingInvoice.paymentMethod && (
                        <p><span className="font-semibold text-slate-700">Payment:</span> {previewingInvoice.paymentMethod}</p>
                      )}
                    </div>
                  </div>

                  {/* Right: "Invoice" Title & Metadata Grid */}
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
                            <td className="font-bold font-mono text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{getInvoiceDisplayNumber(previewingInvoice)}</td>
                          </tr>
                          <tr>
                            <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Inv. Date</td>
                            <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                            <td className="text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{previewingInvoice.date}</td>
                          </tr>
                          <tr>
                            <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Due Date</td>
                            <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                            <td className="text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{previewingInvoice.dueDate}</td>
                          </tr>
                          <tr>
                            <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Status</td>
                            <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                            <td className="font-semibold text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{previewingInvoice.status}</td>
                          </tr>
                          {previewingInvoice.status === 'Paid' && (
                            <>
                              <tr>
                                <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Payment Mode</td>
                                <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                                <td className="font-bold text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{previewingInvoice.paymentMethod || 'Desk Settlement'}</td>
                              </tr>
                              <tr>
                                <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Payment Date</td>
                                <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                                <td className="font-mono text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{previewingInvoice.paymentDate || previewingInvoice.date}</td>
                              </tr>
                            </>
                          )}
                          <tr>
                            <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Tenant Name</td>
                            <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                            <td className="font-semibold text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{previewingInvoice.tenantName}</td>
                          </tr>
                          <tr>
                            <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Accommodation</td>
                            <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                            <td className="text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>Unit {previewingInvoice.roomNumber}, {previewingInvoice.building}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Line Items Table */}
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
                      <tr className="text-slate-800">
                        <td className="py-2 px-2 border border-slate-900 text-center font-mono">1</td>
                        <td className="py-2 px-3 border border-slate-900 font-medium">{previewingInvoice.description || 'Monthly Serviced Residence Fee'}</td>
                        <td className="py-2 px-3 border border-slate-900 text-right font-mono">€{(previewingInvoice.rentAmount ?? previewingInvoice.subtotal ?? 0).toFixed(2)}</td>
                        <td className="py-2 px-2 border border-slate-900 text-center font-mono">{previewingInvoice.vatRate ? `${previewingInvoice.vatRate}%` : '—'}</td>
                        <td className="py-2 px-3 border border-slate-900 text-right font-mono">€{(previewingInvoice.vatAmount ?? 0).toFixed(2)}</td>
                        <td className="py-2 px-3 border border-slate-900 text-right font-mono">€0.00</td>
                        <td className="py-2 px-3 border border-slate-900 text-right font-mono font-bold text-slate-900">
                          €{(((previewingInvoice.extraPersonSurcharge ?? 0) > 0 || (previewingInvoice.addOnTotal ?? 0) > 0 || (previewingInvoice.adminFee ?? 0) > 0 || (previewingInvoice.depositAmount ?? 0) > 0)
                            ? ((previewingInvoice.rentAmount ?? previewingInvoice.subtotal ?? 0) + (previewingInvoice.vatAmount ?? 0))
                            : (previewingInvoice.totalAmount ?? 0)
                          ).toFixed(2)}
                        </td>
                      </tr>

                      {previewingInvoice.extraPersonSurcharge > 0 && (
                        <tr className="text-slate-800">
                          <td className="py-2 px-2 border border-slate-900 text-center font-mono">2</td>
                          <td className="py-2 px-3 border border-slate-900 font-medium">Co-occupant Extra Surcharge</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono">€{previewingInvoice.extraPersonSurcharge.toFixed(2)}</td>
                          <td className="py-2 px-2 border border-slate-900 text-center font-mono">—</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono">€0.00</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono">€0.00</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono font-bold text-slate-900">€{previewingInvoice.extraPersonSurcharge.toFixed(2)}</td>
                        </tr>
                      )}

                      {previewingInvoice.addOnTotal > 0 && (
                        <tr className="text-slate-800">
                          <td className="py-2 px-2 border border-slate-900 text-center font-mono">•</td>
                          <td className="py-2 px-3 border border-slate-900 font-medium">Add-on Service Bundle</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono">€{previewingInvoice.addOnTotal.toFixed(2)}</td>
                          <td className="py-2 px-2 border border-slate-900 text-center font-mono">—</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono">€0.00</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono">€0.00</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono font-bold text-slate-900">€{previewingInvoice.addOnTotal.toFixed(2)}</td>
                        </tr>
                      )}

                      {previewingInvoice.adminFee > 0 && (
                        <tr className="text-slate-800">
                          <td className="py-2 px-2 border border-slate-900 text-center font-mono">•</td>
                          <td className="py-2 px-3 border border-slate-900 font-medium">One-Time Admin Fee</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono">€{previewingInvoice.adminFee.toFixed(2)}</td>
                          <td className="py-2 px-2 border border-slate-900 text-center font-mono">—</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono">€0.00</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono">€0.00</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono font-bold text-slate-900">€{previewingInvoice.adminFee.toFixed(2)}</td>
                        </tr>
                      )}

                      {previewingInvoice.depositAmount > 0 && (
                        <tr className="text-slate-800">
                          <td className="py-2 px-2 border border-slate-900 text-center font-mono">•</td>
                          <td className="py-2 px-3 border border-slate-900 font-medium">Security Escrow Deposit</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono">€{previewingInvoice.depositAmount.toFixed(2)}</td>
                          <td className="py-2 px-2 border border-slate-900 text-center font-mono">—</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono">€0.00</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono">€0.00</td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono font-bold text-slate-900">€{previewingInvoice.depositAmount.toFixed(2)}</td>
                        </tr>
                      )}

                      {/* Total Row */}
                      <tr className="bg-slate-50 font-bold text-slate-900">
                        <td colSpan={2} className="py-2.5 px-3 border border-slate-900 text-right font-serif">
                          Total (EUR):
                        </td>
                        <td className="py-2.5 px-3 border border-slate-900 text-right font-mono">
                          €{(previewingInvoice.subtotal ?? previewingInvoice.rentAmount ?? 0).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-2 border border-slate-900 text-center font-mono">-</td>
                        <td className="py-2.5 px-3 border border-slate-900 text-right font-mono">
                          €{(previewingInvoice.vatAmount ?? 0).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 border border-slate-900 text-right font-mono">
                          €0.00
                        </td>
                        <td className="py-2.5 px-3 border border-slate-900 text-right font-mono text-emerald-900 text-xs">
                          €{(previewingInvoice.totalAmount ?? 0).toFixed(2)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Official Paper Trail / Settlement Section */}
                {previewingInvoice.status === 'Paid' && (
                  <div className="mt-5 p-3.5 bg-slate-50 border border-slate-300 rounded-lg text-[11px] text-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                      <span className="font-bold text-slate-900 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                        <span className="inline-block w-2 h-2 rounded-full bg-emerald-600"></span>
                        Official Settlement Paper Trail / Zahlungsbeleg
                      </span>
                      <span className="font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded text-[9.5px]">
                        PAID &amp; SETTLED
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-[10.5px]">
                      <div>
                        <p className="text-[9px] text-slate-500 uppercase font-bold">Mode of Payment</p>
                        <p className="font-bold text-slate-900">{previewingInvoice.paymentMethod || 'Desk Settlement'}</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-slate-500 uppercase font-bold">Settlement Channel</p>
                        <p className="font-semibold text-slate-800">{previewingInvoice.paymentChannel === 'Desk' ? 'Front Desk / Reception' : (previewingInvoice.paymentChannel || 'Front Desk')}</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-slate-500 uppercase font-bold">Settlement Date</p>
                        <p className="font-mono text-slate-900">{previewingInvoice.paymentDate || previewingInvoice.date}</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-slate-500 uppercase font-bold">Paper Trail Reference</p>
                        <p className="font-mono text-slate-900 truncate" title={previewingInvoice.notes || 'Settled at reception desk'}>
                          {previewingInvoice.notes || 'Verified & Settled at Reception'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Bank Details Section */}
                <div className="pt-6 space-y-2 text-[11px] text-slate-800">
                  <h3 className="font-bold text-slate-900 text-xs">Bank Details</h3>
                  <table className="invoice-bank-table" style={{ borderCollapse: 'collapse', border: 'none', width: 'auto' }}>
                    <tbody>
                      <tr>
                        <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Bank</td>
                        <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                        <td className="font-semibold text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{OFFICIAL_COMPANY_DETAILS.bank}</td>
                      </tr>
                      <tr>
                        <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>Account Name</td>
                        <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                        <td className="font-semibold text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{OFFICIAL_COMPANY_DETAILS.accountName}</td>
                      </tr>
                      <tr>
                        <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>IBAN</td>
                        <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                        <td className="font-mono font-bold text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{OFFICIAL_COMPANY_DETAILS.iban}</td>
                      </tr>
                      <tr>
                        <td className="font-medium text-slate-700" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none', width: '105px', whiteSpace: 'nowrap' }}>BIC</td>
                        <td className="text-slate-700 text-center" style={{ padding: '1.5px 4px', verticalAlign: 'top', border: 'none', width: '12px' }}>:</td>
                        <td className="font-mono font-bold text-slate-900" style={{ padding: '1.5px 0', verticalAlign: 'top', border: 'none' }}>{OFFICIAL_COMPANY_DETAILS.bic}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Footer Section */}
                <div className="pt-8 space-y-3">
                  <p className="text-center text-xs font-semibold text-slate-900 italic">
                    {OFFICIAL_COMPANY_DETAILS.tagline}
                  </p>

                  <div className="grid grid-cols-3 gap-4 text-[9.5px] leading-relaxed text-slate-600 border-t border-slate-200 pt-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                    <div>
                      <p className="font-bold text-slate-900">{OFFICIAL_COMPANY_DETAILS.name}</p>
                      <p>{OFFICIAL_COMPANY_DETAILS.fullAddress}</p>
                      <p>{OFFICIAL_COMPANY_DETAILS.infoEmail}</p>
                    </div>

                    <div>
                      <p><span className="font-medium text-slate-700">USt:</span> {OFFICIAL_COMPANY_DETAILS.uidNr}</p>
                      <p className="font-semibold text-slate-800">{OFFICIAL_COMPANY_DETAILS.bank}</p>
                      <p>{OFFICIAL_COMPANY_DETAILS.accountName}</p>
                    </div>

                    <div>
                      <p><span className="font-medium text-slate-700">IBAN:</span> {OFFICIAL_COMPANY_DETAILS.iban}</p>
                      <p><span className="font-medium text-slate-700">BIC:</span> {OFFICIAL_COMPANY_DETAILS.bic}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Seven Rocks CSV Export Center */}
      <CsvExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        initialDataset={exportModalDataset}
        invoices={invoices}
        filteredInvoices={filteredInvoices}
        filteredDeskLogs={filteredDeskLogs}
        tenants={tenants}
        onAddActivity={onAddActivity}
      />

    </div>
  );
}
