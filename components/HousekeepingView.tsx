import { useState, useEffect, useMemo, FormEvent } from 'react';
import HelpTooltip from './HelpTooltip';
import { useToast } from '../lib/useToast';
import { formatId, formatSuiteLabel } from '../lib/formatId';
import { formatDisplayDate, getTodayIsoDate } from '../lib/dates';
import { 
  Brush, 
  Wrench, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  Plus, 
  Trash2,
  Play,
  Check,
  User,
  MapPin,
  Menu,
  ShieldCheck,
  ArrowRight,
  X,
  BarChart3,
  Layers,
  Filter,
  Building,
  Activity,
  ChevronLeft,
  ChevronRight,
  List,
  Download,
  RotateCcw,
  MoreVertical
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend 
} from 'recharts';
import { AppSettings, HousekeepingRequest, SupportTicket, Tenant, TicketStatus } from '../types';
import CsvExportModal, { ExportDatasetType } from './CsvExportModal';

interface HousekeepingViewProps {
  housekeepings: HousekeepingRequest[];
  tickets: SupportTicket[];
  tenants: Tenant[];
  settings?: AppSettings;
  onAddHousekeeping: (req: HousekeepingRequest) => Promise<any> | void;
  onUpdateHousekeeping: (id: string, updates: Partial<HousekeepingRequest> | HousekeepingRequest['status']) => Promise<any> | void;
  onAddTicket: (req: SupportTicket) => Promise<any> | void;
  onUpdateTicketStatus: (id: string, status: TicketStatus, assignedToId?: string, assignedToName?: string) => void;
  onAssignTicket?: (ticketId: string, assignedToId: string, assignedToName: string) => Promise<void>;
  onAddActivity: (type: 'tenant' | 'billing' | 'addon' | 'ticket' | 'notification', action: string, details: string) => void;
}

export default function HousekeepingView({ 
  housekeepings, 
  tickets, 
  tenants, 
  settings,
  onAddHousekeeping,
  onUpdateHousekeeping,
  onAddTicket,
  onUpdateTicketStatus,
  onAssignTicket,
  onAddActivity
}: HousekeepingViewProps) {
  const { showToast, ToastElement } = useToast();
  const [activeSubTab, setActiveSubTab] = useState<'housekeeping' | 'tickets'>('housekeeping');
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportDataset, setExportDataset] = useState<ExportDatasetType>('housekeeping');

  // Support Tickets view mode & filter states
  const [ticketsViewMode, setTicketsViewMode] = useState<'kanban' | 'chart'>('kanban');
  const [groupByOption, setGroupByOption] = useState<'priority' | 'status'>('priority');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('All');
  const [selectedPriorityFilter, setSelectedPriorityFilter] = useState<string>('All');
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>('All');
  const [staffList, setStaffList] = useState<{ id: string; fullName: string; email: string; role: string }[]>([]);
  const [showUnresolvedChart, setShowUnresolvedChart] = useState(false);

  useEffect(() => {
    fetch('/api/admins')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          setStaffList(data.map((a: any) => ({
            id: a.id,
            fullName: a.fullName || a.email?.split('@')[0] || 'Staff Member',
            email: a.email || '',
            role: a.role || 'staff',
          })));
        }
      })
      .catch(() => {});
  }, []);

  // New Housekeeping scheduling states
  const [housekeepingViewMode, setHousekeepingViewMode] = useState<'list' | 'calendar'>('list');
  const [calendarYear, setCalendarYear] = useState(() => new Date().getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(() => new Date().getMonth());
  const [activeCalendarDate, setActiveCalendarDate] = useState<string>(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  });
  const [selectedCalendarTask, setSelectedCalendarTask] = useState<{ type: 'hk' | 'ticket'; data: any } | null>(null);
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [newTenantId, setNewTenantId] = useState('');
  const [newFrequency, setNewFrequency] = useState<'Monthly' | 'Bi-Monthly' | 'Single Use'>('Single Use');
  const [newTimeSlot, setNewTimeSlot] = useState<'Morning' | 'Midday' | 'Afternoon'>('Morning');
  const [newCleaningType, setNewCleaningType] = useState<string>('Standard Clean');
  const [repeatVisitCount, setRepeatVisitCount] = useState<number>(3);
  const [newDate, setNewDate] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [editingHkp, setEditingHkp] = useState<HousekeepingRequest | null>(null);
  const [editHkpDate, setEditHkpDate] = useState('');
  const [editHkpFreq, setEditHkpFreq] = useState<'Monthly' | 'Bi-Monthly' | 'Single Use'>('Single Use');
  const [editHkpSlot, setEditHkpSlot] = useState<'Morning' | 'Midday' | 'Afternoon'>('Morning');
  const [editHkpType, setEditHkpType] = useState('Standard Clean');
  const [editHkpNotes, setEditHkpNotes] = useState('');

  // Action dropdown state for housekeeping list
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);

  useEffect(() => {
    const handleClickOutside = () => setOpenActionMenuId(null);
    if (openActionMenuId) {
      document.addEventListener('click', handleClickOutside);
      return () => document.removeEventListener('click', handleClickOutside);
    }
  }, [openActionMenuId]);

  // Dynamic current date in local YYYY-MM-DD
  const TODAY_STR = useMemo(() => getTodayIsoDate(), []);

  const [showAddTicketForm, setShowAddTicketForm] = useState(false);
  const [newTicketSubject, setNewTicketSubject] = useState('');
  const [newTicketDesc, setNewTicketDesc] = useState('');
  const [newTicketCategory, setNewTicketCategory] = useState('Other');
  const [newTicketPriority, setNewTicketPriority] = useState<'Low' | 'Medium' | 'High'>('Low');
  const [newTicketAssignedTo, setNewTicketAssignedTo] = useState('');

  const handleAssignTicketDirect = async (ticketId: string, staffId: string) => {
    const staff = staffList.find(s => s.id === staffId);
    const assignedName = staff ? staff.fullName : '';
    const currentTicket = tickets.find(t => t.id === ticketId);
    if (onAssignTicket) {
      await onAssignTicket(ticketId, staffId, assignedName);
    } else if (currentTicket) {
      onUpdateTicketStatus(ticketId, currentTicket.status, staffId, assignedName);
    }
    showToast(staffId ? `Assigned to ${assignedName}` : 'Ticket unassigned', 'success');
    if (onAddActivity) {
      onAddActivity(
        'ticket',
        'Assigned Support Ticket',
        `Superadmin assigned ticket ${ticketId} (${currentTicket?.subject || ''}) to ${assignedName || 'Unassigned'}.`
      );
    }
  };

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    const tenant = tenants.find(t => t.id === newTenantId);
    if (!tenant) return;

    const assignedStaff = staffList.find(s => s.id === newTicketAssignedTo);

    const newTicket: SupportTicket = {
      id: `TCK-${Math.floor(1000 + Math.random() * 9000)}`,
      tenantId: tenant.id,
      tenantName: tenant.name,
      roomNumber: tenant.roomNumber,
      building: tenant.building,
      subject: newTicketSubject,
      description: newTicketDesc,
      category: newTicketCategory as any,
      priority: newTicketPriority,
      status: 'Open',
      createdAt: new Date().toISOString().split('T')[0],
      assignedToId: assignedStaff ? assignedStaff.id : undefined,
      assignedToName: assignedStaff ? assignedStaff.fullName : undefined,
    };
    onAddTicket(newTicket);
    onAddActivity(
      'ticket', 
      'Created Ticket', 
      `Admin created a new ${newTicketPriority} priority ticket for ${tenant.name}${assignedStaff ? ` (assigned to ${assignedStaff.fullName})` : ''}.`
    );
    
    setShowAddTicketForm(false);
    setNewTicketSubject('');
    setNewTicketDesc('');
    setNewTicketPriority('Low');
    setNewTicketAssignedTo('');
    showToast('Support ticket created successfully.', 'success');
  };

  const handleDownloadHousekeepingCSV = () => {
    const headers = [
      'ID',
      'Resident Name',
      'Room/Suite',
      'Building/Location',
      'Scheduled Date',
      'Requested On',
      'Frequency',
      'Rate/Price (€)',
      'Status',
      'Notes'
    ];

    const rows = housekeepings.map(h => [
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

    const csvContent = [
      headers.join(','),
      ...rows.map(r => r.map(val => {
        const strVal = val === undefined || val === null ? '' : String(val);
        const escaped = strVal.replace(/"/g, '""');
        return /[,\n"]/.test(escaped) ? `"${escaped}"` : escaped;
      }).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `housekeeping_cleaning_schedule_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    onAddActivity(
      'addon',
      'Exported Housekeeping Schedule',
      `Admin exported ${housekeepings.length} housekeeping cleaning schedules to a CSV spreadsheet.`
    );
  };

  const handleDownloadTicketsCSV = () => {
    const headers = [
      'ID',
      'Resident Name',
      'Room/Suite',
      'Building/Location',
      'Subject',
      'Description',
      'Category',
      'Priority',
      'Status',
      'Assigned Staff',
      'Created Date'
    ];

    const rows = tickets.map(t => [
      t.id,
      t.tenantName,
      t.roomNumber,
      t.building || '',
      t.subject,
      t.description,
      t.category,
      t.priority,
      t.status,
      t.assignedToName || 'Unassigned',
      t.createdAt
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(r => r.map(val => {
        const strVal = val === undefined || val === null ? '' : String(val);
        const escaped = strVal.replace(/"/g, '""');
        return /[,\n"]/.test(escaped) ? `"${escaped}"` : escaped;
      }).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `maintenance_support_tickets_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    onAddActivity(
      'ticket',
      'Exported Support Tickets',
      `Admin exported ${tickets.length} maintenance support tickets to a CSV spreadsheet.`
    );
  };

  // Helper to calculate hours notice
  const getHoursNotice = (requestedAtStr: string, scheduledDateStr: string): number => {
    const req = new Date(requestedAtStr + "T00:00:00");
    const sch = new Date(scheduledDateStr + "T00:00:00");
    const diffMs = sch.getTime() - req.getTime();
    return Math.floor(diffMs / (1000 * 60 * 60));
  };

  const getNoticeLevelBadge = (requestedAtStr: string, scheduledDateStr: string) => {
    const hours = getHoursNotice(requestedAtStr, scheduledDateStr);
    if (hours >= 48) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] bg-brand-surface text-brand-primary border border-brand-border px-2 py-0.5 rounded-full font-bold">
          <ShieldCheck className="h-3 w-3" /> OK (&gt;48h notice)
        </span>
      );
    } else if (hours >= 24) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] bg-brand-surface text-brand-stone border border-brand-border px-2 py-0.5 rounded-full font-bold">
          <ShieldCheck className="h-3 w-3" /> OK (24-48h notice)
        </span>
      );
    } else {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] bg-rose-50 text-rose-800 border border-rose-200 px-2 py-0.5 rounded-full font-bold animate-pulse">
          <AlertTriangle className="h-3 w-3 text-rose-600" /> Violates 24h Policy
        </span>
      );
    }
  };

  // Calendar variables & helpers
  const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const getDaysInMonth = (y: number, m: number) => {
    return new Date(y, m + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (y: number, m: number) => {
    return new Date(y, m, 1).getDay();
  };

  const getDayDateString = (day: number) => {
    const m = String(calendarMonth + 1).padStart(2, '0');
    const d = String(day).padStart(2, '0');
    return `${calendarYear}-${m}-${d}`;
  };

  const handlePrevMonth = () => {
    if (calendarMonth === 0) {
      setCalendarMonth(11);
      setCalendarYear(prev => prev - 1);
    } else {
      setCalendarMonth(prev => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (calendarMonth === 11) {
      setCalendarMonth(0);
      setCalendarYear(prev => prev + 1);
    } else {
      setCalendarMonth(prev => prev + 1);
    }
  };

  const getCalendarCells = () => {
    const cells = [];
    
    // Days from previous month
    const prevMonthYear = calendarMonth === 0 ? calendarYear - 1 : calendarYear;
    const prevMonth = calendarMonth === 0 ? 11 : calendarMonth - 1;
    const prevMonthDays = getDaysInMonth(prevMonthYear, prevMonth);
    const firstDayIdx = getFirstDayOfMonth(calendarYear, calendarMonth);
    
    for (let i = firstDayIdx - 1; i >= 0; i--) {
      const dayNum = prevMonthDays - i;
      const mStr = String(prevMonth + 1).padStart(2, '0');
      const dStr = String(dayNum).padStart(2, '0');
      cells.push({
        day: dayNum,
        dateString: `${prevMonthYear}-${mStr}-${dStr}`,
        isCurrentMonth: false,
      });
    }
    
    // Days from current month
    const daysInCurrMonth = getDaysInMonth(calendarYear, calendarMonth);
    for (let i = 1; i <= daysInCurrMonth; i++) {
      const mStr = String(calendarMonth + 1).padStart(2, '0');
      const dStr = String(i).padStart(2, '0');
      cells.push({
        day: i,
        dateString: `${calendarYear}-${mStr}-${dStr}`,
        isCurrentMonth: true,
      });
    }
    
    // Days from next month
    const nextMonthYear = calendarMonth === 11 ? calendarYear + 1 : calendarYear;
    const nextMonth = calendarMonth === 11 ? 0 : calendarMonth + 1;
    const remainingCells = 42 - cells.length;
    for (let i = 1; i <= remainingCells; i++) {
      const mStr = String(nextMonth + 1).padStart(2, '0');
      const dStr = String(i).padStart(2, '0');
      cells.push({
        day: i,
        dateString: `${nextMonthYear}-${mStr}-${dStr}`,
        isCurrentMonth: false,
      });
    }
    
    return cells;
  };

  // Pricing helper
  const getCleaningPrice = (freq: 'Monthly' | 'Bi-Monthly' | 'Bi-Weekly' | 'Single Use') => {
    if (freq === 'Monthly') return settings?.pricingTiers?.housekeepingMonthly ?? 140;
    if (freq === 'Bi-Monthly' || freq === 'Bi-Weekly') return settings?.pricingTiers?.housekeepingBiWeekly ?? 120;
    return settings?.pricingTiers?.housekeepingSingle ?? 40;
  };

  // Submit new cleaning schedule
  const handleScheduleCleaning = async (e: FormEvent) => {
    e.preventDefault();
    if (!newDate) {
      showToast('Please select a clean date.', 'error');
      return;
    }
    if (newDate < TODAY_STR) {
      showToast('Housekeeping cannot be scheduled on a past date.', 'error');
      return;
    }

    const tenant = tenants.find(t => t.id === newTenantId);
    if (!tenant) return;
    if (tenant.status === 'Checked-Out') {
      showToast('Cannot schedule housekeeping for a Checked-Out resident.', 'error');
      return;
    }

    // Warn if tenant already has a scheduled visit within 8 days
    const chosenMs = Date.parse(`${newDate}T00:00:00Z`);
    const nearbyExisting = housekeepings.find(h => {
      if (h.tenantId !== tenant.id || h.status === 'Cancelled' || !h.scheduleDate) return false;
      const diffDays = Math.abs((Date.parse(`${h.scheduleDate}T00:00:00Z`) - chosenMs) / (1000 * 60 * 60 * 24));
      return diffDays < 8;
    });

    const hours = getHoursNotice(TODAY_STR, newDate);
    const price = getCleaningPrice(newFrequency);

    const newRequest: HousekeepingRequest & { generateRecurringCount?: number } = {
      id: `HKP-${Math.floor(300 + Math.random() * 900)}`,
      tenantId: tenant.id,
      tenantName: tenant.name,
      roomNumber: tenant.roomNumber,
      building: tenant.building,
      scheduleDate: newDate,
      requestedAt: TODAY_STR,
      frequency: newFrequency,
      timeSlot: newTimeSlot,
      cleaningType: newCleaningType,
      priceValue: price,
      status: 'Scheduled',
      notes: newNotes,
      ...(newFrequency !== 'Single Use' && repeatVisitCount > 1 ? { generateRecurringCount: repeatVisitCount } : {}),
    };

    const result: any = await onAddHousekeeping(newRequest);
    if (result && result.success === false) {
      showToast(result.error || 'Failed to save housekeeping schedule.', 'error');
      return;
    }

    const createdCount = Array.isArray(result?.items) ? result.items.length : 1;
    onAddActivity(
      'addon',
      'Scheduled Housekeeping Service',
      `Booked ${createdCount}x ${newFrequency} ${newCleaningType} (${newTimeSlot}, €${price}) for ${tenant.name} starting ${newDate}.`
    );

    setShowScheduleForm(false);
    setNewFrequency('Single Use');
    setNewTimeSlot('Morning');
    setNewCleaningType('Standard Clean');
    setRepeatVisitCount(3);
    setNewDate('');
    setNewNotes('');
    showToast(
      createdCount > 1
        ? `Scheduled ${createdCount} recurring cleaning visits for ${tenant.name}.`
        : 'Cleaning session scheduled.',
      'success'
    );

    if (nearbyExisting) {
      showToast(`Notice: ${tenant.name} already has a booking on ${nearbyExisting.scheduleDate} (within 8 days).`, 'warning');
    } else if (hours < 24) {
      showToast('Policy Note: Less than 24 hours advance notice provided. Flagged for notice override.', 'warning');
    }
  };

  const openEditHousekeepingModal = (h: HousekeepingRequest) => {
    setOpenActionMenuId(null);
    setEditingHkp(h);
    setEditHkpDate(h.scheduleDate);
    setEditHkpFreq(h.frequency === 'Bi-Weekly' ? 'Bi-Monthly' : (h.frequency || 'Single Use'));
    setEditHkpSlot((h.timeSlot as any) || 'Morning');
    setEditHkpType(h.cleaningType || 'Standard Clean');
    setEditHkpNotes(h.notes || '');
  };

  const handleSaveEditHousekeeping = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingHkp || !editHkpDate) return;
    if (editHkpDate < TODAY_STR && editHkpDate !== editingHkp.scheduleDate) {
      showToast('Cannot move housekeeping to a past date.', 'error');
      return;
    }
    const newPrice = getCleaningPrice(editHkpFreq);
    await onUpdateHousekeeping(editingHkp.id, {
      scheduleDate: editHkpDate,
      frequency: editHkpFreq,
      timeSlot: editHkpSlot,
      cleaningType: editHkpType,
      priceValue: newPrice,
      notes: editHkpNotes,
    });
    showToast(`Updated schedule for ${editingHkp.tenantName} (${editHkpFreq} - €${newPrice}).`, 'success');
    setEditingHkp(null);
  };

  // Support ticket priority badges
  const getPriorityBadge = (priority: 'Low' | 'Medium' | 'High') => {
    switch (priority) {
      case 'High': return 'bg-rose-50 text-rose-800 border-rose-200 font-extrabold';
      case 'Medium': return 'bg-amber-50 text-amber-800 border-amber-200';
      default: return 'bg-brand-bg text-brand-secondary border-brand-border';
    }
  };

  // Filter tickets by selected staff member
  const filteredTickets = useMemo(() => {
    return tickets.filter(t => {
      if (selectedStaffFilter === 'All') return true;
      if (selectedStaffFilter === 'unassigned') return !t.assignedToId;
      return t.assignedToId === selectedStaffFilter;
    });
  }, [tickets, selectedStaffFilter]);

  // Filter lists
  const kanbanOpen = filteredTickets.filter(t => t.status === 'Open');
  const kanbanProgress = filteredTickets.filter(t => t.status === 'In Progress');
  const kanbanResolved = filteredTickets.filter(t => t.status === 'Resolved');

  // Support Tickets visualizer calculations
  const unresolvedTickets = tickets.filter(t => t.status !== 'Resolved');

  const totalUnresolved = unresolvedTickets.length;
  const resolvedTicketsCount = tickets.filter(t => t.status === 'Resolved').length;
  const totalTicketsCount = tickets.length;
  const highPriorityCount = unresolvedTickets.filter(t => t.priority === 'High').length;
  const openCount = unresolvedTickets.filter(t => t.status === 'Open').length;
  const inProgressCount = unresolvedTickets.filter(t => t.status === 'In Progress').length;

  const categoriesList = [
    'Plumbing',
    'Electrical',
    'Heating',
    'Internet/Wi-Fi',
    'Appliance',
    'Key/Access',
    'Payment/Billing',
    'Cleaning',
    'Pests',
    'Noise',
    'Lease/Extension',
    'Check-out',
    'Other',
  ];

  const chartData = categoriesList.map(cat => {
    const catTickets = unresolvedTickets.filter(t => t.category === cat);
    
    const filteredCatTickets = catTickets.filter(t => {
      const matchPriority = selectedPriorityFilter === 'All' || t.priority === selectedPriorityFilter;
      const matchStaff = selectedStaffFilter === 'All' 
        ? true 
        : selectedStaffFilter === 'unassigned' 
        ? !t.assignedToId 
        : t.assignedToId === selectedStaffFilter;
      return matchPriority && matchStaff;
    });

    const dataObj: any = {
      category: cat,
      shortCategory: cat.length > 12 ? cat.substring(0, 10) + '...' : cat,
      total: filteredCatTickets.length,
    };

    if (groupByOption === 'status') {
      dataObj.Open = filteredCatTickets.filter(t => t.status === 'Open').length;
      dataObj['In Progress'] = filteredCatTickets.filter(t => t.status === 'In Progress').length;
    } else {
      dataObj.High = filteredCatTickets.filter(t => t.priority === 'High').length;
      dataObj.Medium = filteredCatTickets.filter(t => t.priority === 'Medium').length;
      dataObj.Low = filteredCatTickets.filter(t => t.priority === 'Low').length;
    }

    return dataObj;
  });

  const detailedTickets = unresolvedTickets.filter(t => {
    const matchCategory = selectedCategoryFilter === 'All' || t.category === selectedCategoryFilter;
    const matchPriority = selectedPriorityFilter === 'All' || t.priority === selectedPriorityFilter;
    const matchStaff = selectedStaffFilter === 'All' 
      ? true 
      : selectedStaffFilter === 'unassigned' 
      ? !t.assignedToId 
      : t.assignedToId === selectedStaffFilter;
    return matchCategory && matchPriority && matchStaff;
  });

  const categoryCounts = categoriesList.reduce((acc, cat) => {
    acc[cat] = unresolvedTickets.filter(t => t.category === cat).length;
    return acc;
  }, {} as Record<string, number>);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-slate-900 text-white p-3 rounded-xl border border-slate-700 shadow-xl text-[11px] font-medium space-y-1.5">
          <p className="font-bold text-xs text-[#E5E0D8] font-serif italic">{label}</p>
          <div className="space-y-1">
            {payload.map((entry: any, index: number) => (
              <div key={index} className="flex items-center space-x-2">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                <span className="text-slate-300 font-semibold">{entry.name}:</span>
                <span className="text-white font-bold">{entry.value}</span>
              </div>
            ))}
          </div>
          <div className="pt-1.5 border-t border-slate-700 text-slate-400 font-bold flex justify-between gap-4">
            <span>Total:</span>
            <span className="text-[#F9F8F6]">
              {payload.reduce((acc: number, entry: any) => acc + (entry.value || 0), 0)}
            </span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {ToastElement}
      
      {/* Navigation Subtabs */}
      <div className="bg-white p-4 rounded-2xl border border-brand-border flex items-center justify-between">
        <div className="flex space-x-1.5">
          <button
            onClick={() => setActiveSubTab('housekeeping')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition-all cursor-pointer ${
              activeSubTab === 'housekeeping'
                ? 'bg-brand-primary text-white shadow-xs'
                : 'bg-brand-surface text-brand-secondary border border-brand-border hover:bg-[#E5E0D8]'
            }`}
          >
            <Brush className="h-4 w-4" />
            <span>Housekeeping Schedule</span>
          </button>
          <button
            onClick={() => setActiveSubTab('tickets')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition-all cursor-pointer ${
              activeSubTab === 'tickets'
                ? 'bg-brand-primary text-white shadow-xs'
                : 'bg-brand-surface text-brand-secondary border border-brand-border hover:bg-[#E5E0D8]'
            }`}
          >
            <Wrench className="h-4 w-4" />
            <span>Maintenance Tickets Board</span>
          </button>
          <HelpTooltip
            title="Housekeeping & Maintenance Guide"
            description="Switch between scheduled suite cleanings and the Kanban work-order board. Assign technicians, track 24-48h notice checks, and export CSV logs."
            docId="staff-housekeeping-tickets"
            context="staff"
          />
        </div>

        {activeSubTab === 'housekeeping' && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setExportDataset('housekeeping');
                setShowExportModal(true);
              }}
              className="px-3 py-1.5 bg-brand-surface hover:bg-[#E5E0D8] text-brand-primary border border-brand-border rounded-xl text-xs font-bold flex items-center space-x-1 transition-colors cursor-pointer"
              title="Export housekeeping schedule with timeline filter (Monthly, Custom, All-Time)"
            >
              <Download className="h-3.5 w-3.5 text-natural-orange" />
              <span>Export CSV</span>
            </button>
            <button
              onClick={() => setShowScheduleForm(true)}
              className="px-3 py-1.5 bg-brand-primary hover:bg-[#4E4E37] text-white text-xs font-bold rounded-xl flex items-center space-x-1 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Book Cleaning Service</span>
            </button>
          </div>
        )}

        {activeSubTab === 'tickets' && (
          <button
            onClick={() => {
              setExportDataset('tickets');
              setShowExportModal(true);
            }}
            className="px-3 py-1.5 bg-brand-surface hover:bg-[#E5E0D8] text-brand-primary border border-brand-border rounded-xl text-xs font-bold flex items-center space-x-1 transition-colors cursor-pointer"
            title="Export support tickets with timeline filter (Monthly, Custom, All-Time)"
          >
            <Download className="h-3.5 w-3.5 text-natural-orange" />
            <span>Export CSV</span>
          </button>
        )}
      </div>

      {/* SUB-MODULE 1: Housekeeping Schedule */}
      {activeSubTab === 'housekeeping' && (
        <div className="space-y-6 animate-fade-in">
          <div className="bg-white rounded-2xl border border-brand-border overflow-hidden shadow-xs">
            <div className="p-6 border-b border-brand-border flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-brand-surface">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-brand-dark text-sm font-serif italic">Room Cleaning & Maintenance</h4>
                  <HelpTooltip
                    title="List & Calendar Dispatch"
                    description="Toggle Calendar View to spot Busy days and click individual tasks. Notice Check flags resident cleanings booked with under 24-48h lead time."
                    docId="staff-housekeeping-tickets"
                    context="staff"
                  />
                </div>
                <p className="text-[10px] text-brand-stone font-medium">Tracking professional housekeeping requests and facility tasks</p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-brand-secondary">
                <div className="flex gap-3 text-[10px] font-bold text-brand-secondary">
                  <div className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-brand-stone" />
                    <span>Monthly: €{settings?.pricingTiers?.housekeepingMonthly ?? 140}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-brand-stone" />
                    <span>Bi-Monthly: €{settings?.pricingTiers?.housekeepingBiWeekly ?? 120}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-brand-stone" />
                    <span>Single Clean: €{settings?.pricingTiers?.housekeepingSingle ?? 40}</span>
                  </div>
                </div>

                <div className="flex p-0.5 bg-white border border-brand-border rounded-lg shadow-2xs">
                  <button
                    onClick={() => setHousekeepingViewMode('list')}
                    className={`px-3 py-1 text-xs font-bold rounded-md flex items-center space-x-1.5 transition-all cursor-pointer ${
                      housekeepingViewMode === 'list'
                        ? 'bg-brand-primary text-white shadow-xs'
                        : 'text-brand-stone hover:text-brand-secondary hover:bg-brand-surface'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    <span>List View</span>
                  </button>
                  <button
                    onClick={() => {
                      setHousekeepingViewMode('calendar');
                      const now = new Date();
                      setCalendarYear(now.getFullYear());
                      setCalendarMonth(now.getMonth());
                      setActiveCalendarDate(TODAY_STR);
                    }}
                    className={`px-3 py-1 text-xs font-bold rounded-md flex items-center space-x-1.5 transition-all cursor-pointer ${
                      housekeepingViewMode === 'calendar'
                        ? 'bg-brand-primary text-white shadow-xs'
                        : 'text-brand-stone hover:text-brand-secondary hover:bg-brand-surface'
                    }`}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    <span>Calendar View</span>
                  </button>
                </div>
              </div>
            </div>

            {housekeepingViewMode === 'list' ? (
              <div className="overflow-x-auto min-h-[320px]">
                <table className="w-full text-left border-collapse min-w-[750px]">
                  <thead>
                    <tr className="bg-brand-surface border-b border-brand-border">
                      <th className="px-6 py-4 text-xs font-bold text-brand-stone uppercase tracking-wider font-serif italic">Resident / Suite</th>
                      <th className="px-6 py-4 text-xs font-bold text-brand-stone uppercase tracking-wider font-serif italic">Scheduled Date</th>
                      <th className="px-6 py-4 text-xs font-bold text-brand-stone uppercase tracking-wider font-serif italic">Requested On</th>
                      <th className="px-6 py-4 text-xs font-bold text-brand-stone uppercase tracking-wider font-serif italic">Notice Check (24-48h Rule)</th>
                      <th className="px-6 py-4 text-xs font-bold text-brand-stone uppercase tracking-wider font-serif italic">Frequency / Rate</th>
                      <th className="px-6 py-4 text-xs font-bold text-brand-stone uppercase tracking-wider font-serif italic">Status</th>
                      <th className="px-6 py-4 text-right text-xs font-bold text-brand-stone uppercase tracking-wider font-serif italic">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border text-xs">
                    {housekeepings.map((h, idx) => {
                      const isNearBottom = idx >= housekeepings.length - 2 && housekeepings.length > 2;

                      return (
                      <tr key={h.id} className="hover:bg-brand-surface/40 transition-colors">
                        <td className="px-6 py-4">
                          <p className="font-bold text-brand-dark">{h.tenantName}</p>
                          <p className="text-[10px] text-brand-stone font-semibold">{formatSuiteLabel(h.roomNumber)} ({h.building})</p>
                        </td>
                        <td className="px-6 py-4 font-bold text-brand-dark font-mono">
                          {formatDisplayDate(h.scheduleDate)}
                        </td>
                        <td className="px-6 py-4 text-brand-stone font-mono">
                          {formatDisplayDate(h.requestedAt)}
                        </td>
                        <td className="px-6 py-4">
                          {getNoticeLevelBadge(h.requestedAt, h.scheduleDate)}
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-bold text-brand-dark">
                            {h.frequency === 'Bi-Weekly' ? 'Bi-Monthly' : h.frequency}
                            {h.cleaningType ? ` · ${h.cleaningType}` : ''}
                          </p>
                          <p className="text-[10px] text-brand-stone font-semibold tracking-wider font-mono">
                            €{h.priceValue}{h.timeSlot ? ` · ${h.timeSlot}` : ''}
                          </p>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            h.status === 'Pending'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : (h.status === 'Scheduled' || h.status === 'Approved')
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : h.status === 'In Progress'
                              ? 'bg-purple-50 text-purple-700 border-purple-200'
                              : h.status === 'Completed'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}>
                            {h.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right relative">
                          <div className="flex justify-end items-center relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenActionMenuId(openActionMenuId === h.id ? null : h.id);
                              }}
                              className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                                openActionMenuId === h.id
                                  ? 'bg-brand-primary text-white border-brand-primary shadow-xs'
                                  : 'text-brand-secondary hover:text-brand-dark bg-white hover:bg-brand-surface border-brand-border'
                              }`}
                              title="Task Actions"
                              aria-label="Actions"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </button>

                            {openActionMenuId === h.id && (
                              <div 
                                onClick={(e) => e.stopPropagation()}
                                className={`absolute right-0 ${
                                  isNearBottom ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                                } w-48 bg-white border border-brand-border rounded-xl shadow-xl z-30 py-1.5 text-xs text-left animate-scale-up divide-y divide-brand-surface`}
                              >
                                <div className="px-3 py-1 text-[9px] font-bold text-brand-stone uppercase tracking-wider font-mono">
                                  Status: <span className="text-brand-dark">{h.status}</span>
                                </div>

                                {h.status === 'Pending' && (
                                  <div className="py-0.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        onUpdateHousekeeping(h.id, 'Scheduled');
                                        onAddActivity('addon', 'Housekeeping Approved', `Cleaning scheduled for ${h.tenantName} in ${h.roomNumber}.`);
                                        showToast(`Cleaning for ${h.tenantName} approved & scheduled.`, 'success');
                                      }}
                                      className="w-full px-3 py-2 text-left font-semibold text-blue-700 hover:bg-blue-50 flex items-center space-x-2 transition-colors cursor-pointer"
                                    >
                                      <Check className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                                      <span>Approve & Schedule</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditHousekeepingModal(h)}
                                      className="w-full px-3 py-2 text-left font-semibold text-brand-dark hover:bg-brand-surface flex items-center space-x-2 transition-colors cursor-pointer"
                                    >
                                      <Calendar className="h-3.5 w-3.5 text-brand-primary shrink-0" />
                                      <span>Edit Schedule / Plan</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        if (h.scheduleDate > TODAY_STR) {
                                          showToast(`Cannot set In Progress for future visit (${formatDisplayDate(h.scheduleDate)}).`, 'warning');
                                          return;
                                        }
                                        onUpdateHousekeeping(h.id, 'In Progress');
                                        onAddActivity('addon', 'Housekeeping Started', `Cleaning started for ${h.tenantName} in ${formatSuiteLabel(h.roomNumber)}.`);
                                        showToast(`Cleaning started for ${h.tenantName}.`, 'info');
                                      }}
                                      className="w-full px-3 py-2 text-left font-semibold text-amber-700 hover:bg-amber-50 flex items-center space-x-2 transition-colors cursor-pointer"
                                    >
                                      <Play className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                                      <span>Start Cleaning</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        onUpdateHousekeeping(h.id, 'Cancelled');
                                        onAddActivity('addon', 'Housekeeping Cancelled', `Cleaning cancelled for ${h.tenantName}.`);
                                        showToast(`Cleaning cancelled for ${h.tenantName}.`, 'warning');
                                      }}
                                      className="w-full px-3 py-2 text-left font-semibold text-rose-700 hover:bg-rose-50 flex items-center space-x-2 transition-colors cursor-pointer"
                                    >
                                      <X className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                                      <span>Cancel Request</span>
                                    </button>
                                  </div>
                                )}

                                {(h.status === 'Scheduled' || h.status === 'Approved') && (
                                  <div className="py-0.5">
                                    <button
                                      type="button"
                                      onClick={() => openEditHousekeepingModal(h)}
                                      className="w-full px-3 py-2 text-left font-semibold text-brand-dark hover:bg-brand-surface flex items-center space-x-2 transition-colors cursor-pointer"
                                    >
                                      <Calendar className="h-3.5 w-3.5 text-brand-primary shrink-0" />
                                      <span>Edit Schedule / Plan</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        if (h.scheduleDate > TODAY_STR) {
                                          showToast(`Cannot set In Progress for future visit (${formatDisplayDate(h.scheduleDate)}).`, 'warning');
                                          return;
                                        }
                                        onUpdateHousekeeping(h.id, 'In Progress');
                                        onAddActivity('addon', 'Housekeeping Started', `Cleaning started for ${h.tenantName} in ${formatSuiteLabel(h.roomNumber)}.`);
                                        showToast(`Cleaning started for ${h.tenantName}.`, 'info');
                                      }}
                                      className="w-full px-3 py-2 text-left font-semibold text-amber-700 hover:bg-amber-50 flex items-center space-x-2 transition-colors cursor-pointer"
                                    >
                                      <Play className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                                      <span>Start Work</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        onUpdateHousekeeping(h.id, 'Completed');
                                        onAddActivity('addon', 'Housekeeping Complete', `Clean completed for ${h.tenantName} in ${h.roomNumber}.`);
                                        showToast(`Housekeeping for ${h.tenantName} marked completed.`, 'success');
                                      }}
                                      className="w-full px-3 py-2 text-left font-semibold text-emerald-700 hover:bg-emerald-50 flex items-center space-x-2 transition-colors cursor-pointer"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                      <span>Mark as Completed</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        onUpdateHousekeeping(h.id, 'Cancelled');
                                        onAddActivity('addon', 'Housekeeping Cancelled', `Cleaning cancelled for ${h.tenantName}.`);
                                        showToast(`Cleaning cancelled for ${h.tenantName}.`, 'warning');
                                      }}
                                      className="w-full px-3 py-2 text-left font-semibold text-rose-700 hover:bg-rose-50 flex items-center space-x-2 transition-colors cursor-pointer"
                                    >
                                      <X className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                                      <span>Cancel Job</span>
                                    </button>
                                  </div>
                                )}

                                {h.status === 'In Progress' && (
                                  <div className="py-0.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        onUpdateHousekeeping(h.id, 'Completed');
                                        onAddActivity('addon', 'Housekeeping Complete', `Clean completed for ${h.tenantName} in ${h.roomNumber}.`);
                                        showToast(`Housekeeping for ${h.tenantName} marked completed.`, 'success');
                                      }}
                                      className="w-full px-3 py-2 text-left font-semibold text-emerald-700 hover:bg-emerald-50 flex items-center space-x-2 transition-colors cursor-pointer"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                      <span>Mark as Completed</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        onUpdateHousekeeping(h.id, 'Cancelled');
                                        onAddActivity('addon', 'Housekeeping Cancelled', `Cleaning cancelled for ${h.tenantName}.`);
                                        showToast(`Cleaning cancelled for ${h.tenantName}.`, 'warning');
                                      }}
                                      className="w-full px-3 py-2 text-left font-semibold text-rose-700 hover:bg-rose-50 flex items-center space-x-2 transition-colors cursor-pointer"
                                    >
                                      <X className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                                      <span>Cancel Job</span>
                                    </button>
                                  </div>
                                )}

                                {(h.status === 'Completed' || h.status === 'Cancelled') && (
                                  <div className="py-0.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        onUpdateHousekeeping(h.id, 'Scheduled');
                                        onAddActivity('addon', 'Housekeeping Rescheduled', `Cleaning rescheduled for ${h.tenantName} in ${h.roomNumber}.`);
                                        showToast(`Cleaning for ${h.tenantName} reopened & scheduled.`, 'info');
                                      }}
                                      className="w-full px-3 py-2 text-left font-semibold text-brand-dark hover:bg-brand-surface flex items-center space-x-2 transition-colors cursor-pointer"
                                    >
                                      <RotateCcw className="h-3.5 w-3.5 text-brand-primary shrink-0" />
                                      <span>Reopen & Schedule</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4 space-y-4 overflow-x-auto">
                {/* Calendar Navigation & Month Indicator */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-brand-border pb-4 min-w-[750px]">
                  <div className="flex items-center space-x-3">
                    <button
                      onClick={handlePrevMonth}
                      className="p-1.5 hover:bg-brand-surface border border-brand-border rounded-lg transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4 text-brand-secondary" />
                    </button>
                    <h3 className="text-sm font-extrabold text-brand-dark font-serif italic min-w-[140px] text-center">
                      {MONTHS[calendarMonth]} {calendarYear}
                    </h3>
                    <button
                      onClick={handleNextMonth}
                      className="p-1.5 hover:bg-brand-surface border border-brand-border rounded-lg transition-colors cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4 text-brand-secondary" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[10px]">
                    <button
                      onClick={() => {
                        const now = new Date();
                        setCalendarYear(now.getFullYear());
                        setCalendarMonth(now.getMonth());
                        setActiveCalendarDate(TODAY_STR);
                      }}
                      className="px-2.5 py-1 bg-brand-surface border border-brand-border text-brand-primary font-bold rounded-md hover:bg-[#E5E0D8] cursor-pointer flex items-center space-x-1"
                      title="Jump to current date"
                    >
                      <Calendar className="h-3 w-3 text-brand-primary" />
                      <span>Today ({MONTHS[new Date().getMonth()]} {new Date().getDate()})</span>
                    </button>
                    <div className="flex items-center gap-3 font-semibold text-brand-secondary">
                      <div className="flex items-center space-x-1">
                        <span className="w-2.5 h-2.5 bg-emerald-100 border border-emerald-300 rounded" />
                        <span>Scheduled Cleanings</span>
                      </div>
                      <div className="flex items-center space-x-1">
                        <span className="w-2.5 h-2.5 bg-amber-100 border border-amber-300 rounded" />
                        <span>Maintenance Tickets</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Calendar Grid Header */}
                <div className="grid grid-cols-7 gap-1 text-center font-serif italic text-brand-stone text-xs font-bold py-1.5 bg-brand-surface rounded-lg border border-brand-border/40 min-w-[750px]">
                  <div>Sun</div>
                  <div>Mon</div>
                  <div>Tue</div>
                  <div>Wed</div>
                  <div>Thu</div>
                  <div>Fri</div>
                  <div>Sat</div>
                </div>

                {/* Calendar Days Grid */}
                <div className="grid grid-cols-7 gap-1.5 min-w-[750px]">
                  {getCalendarCells().map((cell, idx) => {
                    const cellHousekeeping = housekeepings.filter(h => h.scheduleDate === cell.dateString);
                    const cellTickets = tickets.filter(t => t.createdAt === cell.dateString);
                    const isToday = cell.dateString === TODAY_STR;
                    const isActive = cell.dateString === (activeCalendarDate || TODAY_STR);
                    const totalTasks = cellHousekeeping.length + cellTickets.length;
                    const isHighLoad = totalTasks >= 3;

                    return (
                      <div
                        key={idx}
                        onClick={() => setActiveCalendarDate(cell.dateString)}
                        className={`min-h-[110px] p-2 rounded-xl border flex flex-col justify-between transition-all cursor-pointer ${
                          cell.isCurrentMonth
                            ? isActive
                              ? 'bg-brand-surface border-brand-primary shadow-sm ring-2 ring-brand-primary/60 scale-[1.01]'
                              : isToday
                              ? 'bg-brand-surface/50 border-brand-primary/60 shadow-xs ring-1 ring-brand-primary/30'
                              : isHighLoad
                              ? 'bg-amber-50/20 border-amber-200 hover:bg-amber-50/40'
                              : 'bg-white border-brand-border hover:bg-brand-surface/20'
                            : 'bg-slate-50/40 border-slate-100 text-slate-300'
                        }`}
                      >
                        {/* Day number & Load indicator */}
                        <div className="flex items-center justify-between pb-1 border-b border-dashed border-brand-border/40">
                          <span className={`text-[11px] font-bold font-mono ${
                            cell.isCurrentMonth 
                              ? isActive || isToday 
                                ? 'text-brand-primary font-extrabold bg-white px-1.5 py-0.5 rounded-md border border-brand-border shadow-2xs' 
                                : 'text-brand-dark' 
                              : 'text-slate-300'
                          }`}>
                            {cell.day}
                          </span>
                          {cell.isCurrentMonth && isHighLoad && (
                            <span className="text-[8px] font-extrabold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded uppercase tracking-wider scale-95" title="High volume day">
                              Busy
                            </span>
                          )}
                          {cell.isCurrentMonth && isToday && (
                            <span className="text-[8px] font-extrabold text-brand-primary bg-white/80 border border-brand-border/60 px-1.5 py-0.5 rounded uppercase tracking-widest scale-95 shadow-2xs">
                              Today
                            </span>
                          )}
                        </div>

                        {/* Event Stack */}
                        <div className="flex-1 overflow-y-auto space-y-1 pt-1 max-h-[75px] scrollbar-thin">
                          {cellHousekeeping.map(hk => (
                            <div
                              key={hk.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedCalendarTask({ type: 'hk', data: hk });
                              }}
                              className={`p-1 text-[9px] rounded-lg border flex items-center justify-between font-medium cursor-pointer transition-colors ${
                                hk.status === 'Completed'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-100 hover:bg-emerald-100'
                                  : hk.status === 'Cancelled'
                                  ? 'bg-slate-50 text-slate-400 border-slate-200 line-through'
                                  : hk.status === 'In Progress'
                                  ? 'bg-purple-50 text-purple-800 border-purple-200 hover:bg-purple-100'
                                  : hk.status === 'Pending'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                                  : 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
                              }`}
                              title={`${hk.tenantName} (${hk.roomNumber}) - ${hk.frequency} [${hk.status}]`}
                            >
                              <span className="truncate max-w-[85%] font-semibold text-left">🧹 {hk.tenantName.split(' ')[0]} ({hk.roomNumber})</span>
                              <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                hk.status === 'Completed' ? 'bg-emerald-600' :
                                hk.status === 'In Progress' ? 'bg-purple-600' :
                                hk.status === 'Cancelled' ? 'bg-slate-400' :
                                hk.status === 'Pending' ? 'bg-amber-500' : 'bg-blue-500'
                              }`} />
                            </div>
                          ))}

                          {cellTickets.map(ticket => (
                            <div
                              key={ticket.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedCalendarTask({ type: 'ticket', data: ticket });
                              }}
                              className={`p-1 text-[9px] rounded-lg border flex items-center justify-between font-medium cursor-pointer transition-colors ${
                                ticket.status === 'Resolved'
                                  ? 'bg-slate-50 text-slate-400 border-slate-200 line-through'
                                  : ticket.priority === 'High'
                                  ? 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                              }`}
                              title={`🔧 [${ticket.priority}] ${ticket.subject} (${ticket.roomNumber})`}
                            >
                              <span className="truncate max-w-[85%] font-semibold text-left">🔧 {ticket.subject} ({ticket.roomNumber})</span>
                              <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                ticket.status === 'Resolved'
                                  ? 'bg-slate-400'
                                  : ticket.priority === 'High'
                                  ? 'bg-rose-600'
                                  : 'bg-amber-500'
                              }`} />
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Active Selected Date Status & Action Bar */}
                {activeCalendarDate && (
                  <div className="bg-brand-surface border border-brand-border rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs min-w-[750px]">
                    <div className="flex items-center space-x-2.5">
                      <div className="p-2 bg-white rounded-lg border border-brand-border text-brand-primary shadow-2xs">
                        <Calendar className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-brand-dark text-xs">
                            {new Date(activeCalendarDate + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}
                          </span>
                          {activeCalendarDate === TODAY_STR && (
                            <span className="px-1.5 py-0.5 bg-brand-primary text-white text-[9px] font-bold rounded shadow-2xs">
                              Current Date (Active)
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-brand-stone mt-0.5">
                          {housekeepings.filter(h => h.scheduleDate === activeCalendarDate).length} scheduled cleaning(s) &bull; {tickets.filter(t => t.createdAt === activeCalendarDate).length} maintenance ticket(s) on this date
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setNewDate(activeCalendarDate);
                          setShowScheduleForm(true);
                        }}
                        className="px-3 py-1.5 bg-brand-primary hover:bg-[#4E4E37] text-white rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center space-x-1 shadow-xs"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Schedule on This Date</span>
                      </button>
                      {activeCalendarDate !== TODAY_STR && (
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date();
                            setCalendarYear(now.getFullYear());
                            setCalendarMonth(now.getMonth());
                            setActiveCalendarDate(TODAY_STR);
                          }}
                          className="px-2.5 py-1.5 bg-white hover:bg-brand-surface border border-brand-border text-brand-stone hover:text-brand-dark rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Back to Today
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add New Ticket Modal */}
      {showAddTicketForm && (
        <div className="fixed inset-0 bg-slate-950/60 flex items-center justify-center p-4 z-50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl border border-slate-100 max-w-lg w-full overflow-hidden shadow-2xl animate-scale-up">
            <div className="p-6 border-b border-brand-border bg-brand-surface">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="font-bold text-brand-dark text-lg font-serif italic">New Support Ticket</h3>
                  <p className="text-[11px] text-brand-stone font-medium mt-1">Create a maintenance request for a resident</p>
                </div>
                <button 
                  onClick={() => setShowAddTicketForm(false)}
                  className="p-1.5 bg-white border border-brand-border text-brand-stone hover:text-brand-dark hover:border-brand-stone rounded-xl transition-all cursor-pointer shadow-xs"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <form onSubmit={handleCreateTicket} className="p-6 space-y-5">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-brand-stone uppercase tracking-wider">Select Resident / Suite</label>
                <select
                  value={newTenantId}
                  onChange={(e) => setNewTenantId(e.target.value)}
                  className="w-full p-2.5 bg-brand-surface border border-brand-border rounded-xl text-xs font-semibold focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 appearance-none transition-all cursor-pointer"
                >
                  <option value="" disabled>-- Select Resident --</option>
                  {tenants.map(t => (
                    <option key={t.id} value={t.id}>{t.name} - {formatSuiteLabel(t.roomNumber)} ({t.building})</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-brand-stone uppercase tracking-wider">Issue Category</label>
                <select
                  value={newTicketCategory}
                  onChange={(e) => setNewTicketCategory(e.target.value)}
                  className="w-full p-2.5 bg-brand-surface border border-brand-border rounded-xl text-xs font-semibold focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 appearance-none transition-all cursor-pointer"
                >
                  {categoriesList.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-brand-stone uppercase tracking-wider">Assign to Staff Member (Optional)</label>
                <select
                  value={newTicketAssignedTo}
                  onChange={(e) => setNewTicketAssignedTo(e.target.value)}
                  className="w-full p-2.5 bg-brand-surface border border-brand-border rounded-xl text-xs font-semibold focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 appearance-none transition-all cursor-pointer"
                >
                  <option value="">-- Unassigned (General Staff Queue) --</option>
                  {staffList.map(s => (
                    <option key={s.id} value={s.id}>👤 {s.fullName} ({s.email})</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex gap-3">
                  {['Low', 'Medium', 'High'].map(p => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setNewTicketPriority(p as any)}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        newTicketPriority === p 
                          ? p === 'High' ? 'bg-rose-600 text-white border-rose-600 shadow-md' : p === 'Medium' ? 'bg-amber-500 text-white border-amber-500 shadow-md' : 'bg-brand-primary text-white border-brand-primary shadow-md'
                          : 'bg-white text-brand-stone border-brand-border hover:border-brand-stone'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-brand-stone uppercase tracking-wider">Subject</label>
                <input
                  type="text"
                  required
                  placeholder="E.g. Leaking sink in bathroom"
                  value={newTicketSubject}
                  onChange={(e) => setNewTicketSubject(e.target.value)}
                  className="w-full p-2.5 bg-brand-surface border border-brand-border rounded-xl text-xs font-semibold focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 transition-all placeholder:text-brand-stone/60"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-brand-stone uppercase tracking-wider">Detailed Description</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Describe the issue in detail..."
                  value={newTicketDesc}
                  onChange={(e) => setNewTicketDesc(e.target.value)}
                  className="w-full p-2.5 bg-brand-surface border border-brand-border rounded-xl text-xs font-semibold focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 transition-all placeholder:text-brand-stone/60 resize-none"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-3 bg-brand-dark text-white rounded-xl text-xs font-bold hover:bg-black transition-colors shadow-md flex items-center justify-center space-x-2 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Create Ticket</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Task Details Popup Modal from Calendar */}
      {selectedCalendarTask && (
        <div className="fixed inset-0 bg-slate-950/60 flex items-center justify-center p-4 z-50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-100 max-w-md w-full p-6 space-y-6 shadow-2xl animate-scale-up">
            <div className="flex justify-between items-start">
              <div>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                  selectedCalendarTask.type === 'hk' 
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}>
                  {selectedCalendarTask.type === 'hk' ? 'Housekeeping Task' : 'Maintenance Ticket'}
                </span>
                <h3 className="font-bold text-brand-dark text-base mt-2 font-serif italic">
                  {selectedCalendarTask.type === 'hk' 
                    ? `Cleaning for ${formatSuiteLabel(selectedCalendarTask.data.roomNumber)}` 
                    : selectedCalendarTask.data.subject}
                </h3>
                <p className="text-[11px] text-brand-stone font-medium">{formatSuiteLabel(selectedCalendarTask.data.roomNumber)} ({selectedCalendarTask.data.building})</p>
              </div>
              <button 
                onClick={() => setSelectedCalendarTask(null)}
                className="p-1 text-brand-stone hover:text-brand-dark rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-brand-surface rounded-xl border border-brand-border">
                <div>
                  <p className="text-[10px] font-bold text-brand-stone uppercase tracking-wider">Resident</p>
                  <p className="font-semibold text-brand-dark">{selectedCalendarTask.data.tenantName}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-brand-stone uppercase tracking-wider">Date</p>
                  <p className="font-semibold text-brand-dark font-mono">
                    {selectedCalendarTask.type === 'hk' ? selectedCalendarTask.data.scheduleDate : selectedCalendarTask.data.createdAt}
                  </p>
                </div>
              </div>

              {selectedCalendarTask.type === 'hk' ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-[10px] text-brand-stone font-bold uppercase tracking-wider">Frequency</p>
                      <p className="font-semibold text-brand-dark">{selectedCalendarTask.data.frequency}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-brand-stone font-bold uppercase tracking-wider">Estimated Price</p>
                      <p className="font-bold text-brand-primary font-mono">€{selectedCalendarTask.data.priceValue.toFixed(2)}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-[10px] text-brand-stone font-bold uppercase tracking-wider">Notice Check</p>
                    <p className="mt-1">{getNoticeLevelBadge(selectedCalendarTask.data.requestedAt, selectedCalendarTask.data.scheduleDate)}</p>
                  </div>
                  {selectedCalendarTask.data.notes && (
                    <div className="p-2.5 bg-slate-50 rounded-lg text-slate-600 border border-slate-100">
                      <p className="text-[9px] font-bold text-slate-400 uppercase">Notes</p>
                      <p className="font-medium mt-0.5">{selectedCalendarTask.data.notes}</p>
                    </div>
                  )}

                  <div className="pt-4 border-t border-brand-border flex items-center justify-between">
                    <div>
                      <p className="text-[10px] text-brand-stone font-bold uppercase">Current Status</p>
                      <span className={`inline-block px-2 py-0.5 mt-0.5 rounded text-[10px] font-bold border ${
                        selectedCalendarTask.data.status === 'Pending'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : (selectedCalendarTask.data.status === 'Scheduled' || selectedCalendarTask.data.status === 'Approved')
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : selectedCalendarTask.data.status === 'In Progress'
                          ? 'bg-purple-50 text-purple-700 border-purple-200'
                          : selectedCalendarTask.data.status === 'Completed'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                      }`}>
                        {selectedCalendarTask.data.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {selectedCalendarTask.data.status === 'Pending' && (
                        <>
                          <button
                            onClick={() => {
                              onUpdateHousekeeping(selectedCalendarTask.data.id, 'Cancelled');
                              onAddActivity('addon', 'Housekeeping Cancelled', `Cleaning cancelled for ${selectedCalendarTask.data.tenantName}.`);
                              showToast(`Cleaning cancelled for ${selectedCalendarTask.data.tenantName}.`, 'warning');
                              setSelectedCalendarTask(null);
                            }}
                            className="px-3 py-1.5 border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-bold rounded-lg cursor-pointer transition-all"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => {
                              onUpdateHousekeeping(selectedCalendarTask.data.id, 'Scheduled');
                              onAddActivity('addon', 'Housekeeping Approved', `Cleaning scheduled for ${selectedCalendarTask.data.tenantName} in ${selectedCalendarTask.data.roomNumber}.`);
                              showToast(`Cleaning for ${selectedCalendarTask.data.tenantName} approved & scheduled.`, 'success');
                              setSelectedCalendarTask(null);
                            }}
                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-lg cursor-pointer transition-all"
                          >
                            Approve & Schedule
                          </button>
                          <button
                            onClick={() => {
                              if (selectedCalendarTask.data.scheduleDate > TODAY_STR) {
                                showToast(`Cannot set In Progress for future visit (${formatDisplayDate(selectedCalendarTask.data.scheduleDate)}).`, 'warning');
                                return;
                              }
                              onUpdateHousekeeping(selectedCalendarTask.data.id, 'In Progress');
                              onAddActivity('addon', 'Housekeeping Started', `Cleaning started for ${selectedCalendarTask.data.tenantName} in ${formatSuiteLabel(selectedCalendarTask.data.roomNumber)}.`);
                              showToast(`Cleaning started for ${selectedCalendarTask.data.tenantName}.`, 'info');
                              setSelectedCalendarTask(null);
                            }}
                            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold rounded-lg cursor-pointer transition-all"
                          >
                            Start Work
                          </button>
                        </>
                      )}

                      {(selectedCalendarTask.data.status === 'Scheduled' || selectedCalendarTask.data.status === 'Approved') && (
                        <>
                          <button
                            onClick={() => {
                              onUpdateHousekeeping(selectedCalendarTask.data.id, 'Cancelled');
                              onAddActivity('addon', 'Housekeeping Cancelled', `Cleaning cancelled for ${selectedCalendarTask.data.tenantName}.`);
                              showToast(`Cleaning cancelled for ${selectedCalendarTask.data.tenantName}.`, 'warning');
                              setSelectedCalendarTask(null);
                            }}
                            className="px-3 py-1.5 border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-bold rounded-lg cursor-pointer transition-all"
                          >
                            Cancel Cleaning
                          </button>
                          <button
                            onClick={() => {
                              if (selectedCalendarTask.data.scheduleDate > TODAY_STR) {
                                showToast(`Cannot set In Progress for future visit (${formatDisplayDate(selectedCalendarTask.data.scheduleDate)}).`, 'warning');
                                return;
                              }
                              onUpdateHousekeeping(selectedCalendarTask.data.id, 'In Progress');
                              onAddActivity('addon', 'Housekeeping Started', `Cleaning started for ${selectedCalendarTask.data.tenantName} in ${formatSuiteLabel(selectedCalendarTask.data.roomNumber)}.`);
                              showToast(`Cleaning started for ${selectedCalendarTask.data.tenantName}.`, 'info');
                              setSelectedCalendarTask(null);
                            }}
                            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold rounded-lg cursor-pointer transition-all"
                          >
                            Start Work
                          </button>
                          <button
                            onClick={() => {
                              onUpdateHousekeeping(selectedCalendarTask.data.id, 'Completed');
                              onAddActivity('addon', 'Housekeeping Complete', `Clean completed for ${selectedCalendarTask.data.tenantName} in ${selectedCalendarTask.data.roomNumber}.`);
                              showToast(`Housekeeping for ${selectedCalendarTask.data.tenantName} marked completed.`, 'success');
                              setSelectedCalendarTask(null);
                            }}
                            className="px-3 py-1.5 bg-brand-primary hover:bg-[#4E4E37] text-white text-[11px] font-bold rounded-lg cursor-pointer transition-all"
                          >
                            Complete Cleaning
                          </button>
                        </>
                      )}

                      {selectedCalendarTask.data.status === 'In Progress' && (
                        <>
                          <button
                            onClick={() => {
                              onUpdateHousekeeping(selectedCalendarTask.data.id, 'Cancelled');
                              onAddActivity('addon', 'Housekeeping Cancelled', `Cleaning cancelled for ${selectedCalendarTask.data.tenantName}.`);
                              showToast(`Cleaning cancelled for ${selectedCalendarTask.data.tenantName}.`, 'warning');
                              setSelectedCalendarTask(null);
                            }}
                            className="px-3 py-1.5 border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-bold rounded-lg cursor-pointer transition-all"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => {
                              onUpdateHousekeeping(selectedCalendarTask.data.id, 'Completed');
                              onAddActivity('addon', 'Housekeeping Complete', `Clean completed for ${selectedCalendarTask.data.tenantName} in ${selectedCalendarTask.data.roomNumber}.`);
                              showToast(`Housekeeping for ${selectedCalendarTask.data.tenantName} marked completed.`, 'success');
                              setSelectedCalendarTask(null);
                            }}
                            className="px-3 py-1.5 bg-brand-primary hover:bg-[#4E4E37] text-white text-[11px] font-bold rounded-lg cursor-pointer transition-all"
                          >
                            Complete Cleaning
                          </button>
                        </>
                      )}

                      {(selectedCalendarTask.data.status === 'Completed' || selectedCalendarTask.data.status === 'Cancelled') && (
                        <button
                          onClick={() => {
                            onUpdateHousekeeping(selectedCalendarTask.data.id, 'Scheduled');
                            onAddActivity('addon', 'Housekeeping Rescheduled', `Cleaning rescheduled for ${selectedCalendarTask.data.tenantName} in ${selectedCalendarTask.data.roomNumber}.`);
                            showToast(`Cleaning for ${selectedCalendarTask.data.tenantName} reopened & scheduled.`, 'info');
                            setSelectedCalendarTask(null);
                          }}
                          className="px-3 py-1.5 bg-brand-surface hover:bg-[#E5E0D8] border border-brand-border text-brand-secondary text-[11px] font-bold rounded-lg cursor-pointer transition-all flex items-center gap-1.5"
                        >
                          <RotateCcw className="h-3.5 w-3.5 text-brand-primary" />
                          <span>Reopen / Reschedule</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-[10px] text-brand-stone font-bold uppercase tracking-wider">Category</p>
                      <p className="font-semibold text-brand-dark">{selectedCalendarTask.data.category}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-brand-stone font-bold uppercase tracking-wider">Priority</p>
                      <span className={`inline-block px-2 py-0.5 mt-0.5 rounded text-[10px] font-bold ${
                        selectedCalendarTask.data.priority === 'High' 
                          ? 'bg-rose-100 text-rose-800' 
                          : selectedCalendarTask.data.priority === 'Medium' 
                          ? 'bg-amber-100 text-amber-800' 
                          : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {selectedCalendarTask.data.priority}
                      </span>
                    </div>
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded-lg text-slate-600 border border-slate-100">
                    <p className="text-[9px] font-bold text-slate-400 uppercase">Issue Description</p>
                    <p className="font-medium mt-0.5">{selectedCalendarTask.data.description}</p>
                  </div>

                  <div className="pt-4 border-t border-brand-border flex items-center justify-between">
                    <div>
                      <p className="text-[10px] text-brand-stone font-bold uppercase">Current Status</p>
                      <p className="font-bold text-brand-primary">{selectedCalendarTask.data.status}</p>
                    </div>
                    <div className="flex space-x-1.5">
                      {selectedCalendarTask.data.status !== 'Resolved' && (
                        <>
                          {selectedCalendarTask.data.status === 'Open' && (
                            <button
                              onClick={() => {
                                onUpdateTicketStatus(selectedCalendarTask.data.id, 'In Progress');
                                onAddActivity('ticket', 'Ticket Dispatch', `Ticket for ${selectedCalendarTask.data.tenantName} set to In Progress.`);
                                setSelectedCalendarTask(null);
                              }}
                              className="px-2.5 py-1.5 bg-amber-600 text-white text-[10px] font-bold rounded-lg hover:bg-amber-700 cursor-pointer"
                            >
                              Start Working
                            </button>
                          )}
                          <button
                            onClick={() => {
                              onUpdateTicketStatus(selectedCalendarTask.data.id, 'Resolved');
                              onAddActivity('ticket', 'Ticket Resolved', `Ticket for ${selectedCalendarTask.data.tenantName} successfully marked Resolved.`);
                              setSelectedCalendarTask(null);
                            }}
                            className="px-2.5 py-1.5 bg-brand-primary text-white text-[10px] font-bold rounded-lg hover:bg-[#4E4E37] cursor-pointer"
                          >
                            Resolve Ticket
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-MODULE 2: Support Tickets Board */}
      {activeSubTab === 'tickets' && (
        <div className="space-y-6">
          
          {/* Dashboard Header and View Switcher */}
          <div className="bg-white p-4 rounded-2xl border border-brand-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-bold text-brand-dark text-sm font-serif italic">Maintenance Analytics & Dispatch</h4>
                <HelpTooltip
                  title="Kanban Board & Status Charts"
                  description="Move support incidents across Open, Active Progress, and Resolved lanes, assign staff members, or switch to Status Dashboard analytics."
                  docId="staff-housekeeping-tickets"
                  context="staff"
                />
              </div>
              <p className="text-[10px] text-brand-stone font-medium">Manage and optimize property incidents via agile Kanban lanes or interactive density charts</p>
            </div>
            
            <div className="flex bg-brand-surface p-1 rounded-xl border border-brand-border self-start sm:self-auto flex-wrap gap-1">
              <button
                onClick={() => setTicketsViewMode('kanban')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                  ticketsViewMode === 'kanban'
                    ? 'bg-brand-primary text-white shadow-xs'
                    : 'bg-transparent text-brand-secondary hover:text-brand-dark'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Kanban Board</span>
              </button>

              <button
                onClick={() => setTicketsViewMode('chart')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                  ticketsViewMode === 'chart'
                    ? 'bg-brand-primary text-white shadow-xs'
                    : 'bg-transparent text-brand-secondary hover:text-brand-dark'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>Status Dashboard</span>
              </button>
              <button
                onClick={() => setShowAddTicketForm(true)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer bg-brand-primary text-white shadow-xs ml-2 hover:bg-[#4E4E37]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Ticket</span>
              </button>
            </div>
          </div>

          {/* Unresolved Tickets Location Chart Toggle Panel */}
          <div className="bg-[#FAF9F6] p-4 rounded-2xl border border-brand-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start space-x-3">
              <div className="p-2 bg-brand-surface text-brand-primary border border-brand-border rounded-xl shrink-0">
                <BarChart3 className="h-4 w-4" />
              </div>
              <div>
                <h5 className="font-bold text-brand-dark text-xs font-serif italic">Unresolved Incident Visualizer</h5>
                <p className="text-[10px] text-brand-stone font-medium">Toggle visual distribution of unresolved tickets by category</p>
              </div>
            </div>

            <div className="flex items-center space-x-3 self-end sm:self-auto">
              <span className={`text-[10px] font-bold uppercase tracking-wider transition-colors ${showUnresolvedChart ? 'text-brand-primary' : 'text-brand-stone'}`}>
                {showUnresolvedChart ? 'Visual Distribution ON' : 'Visual Distribution OFF'}
              </span>
              
              <button
                type="button"
                id="unresolved-tickets-toggle"
                onClick={() => setShowUnresolvedChart(!showUnresolvedChart)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  showUnresolvedChart ? 'bg-brand-primary' : 'bg-[#E5E0D8]'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                    showUnresolvedChart ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Category-based Distribution Chart */}
          {showUnresolvedChart && (
            <div className="bg-white p-5 rounded-2xl border border-brand-border shadow-xs space-y-4 animate-scale-up">
              <div className="flex items-center justify-between border-b border-brand-border pb-3">
                <div>
                  <h4 className="font-bold text-brand-dark text-xs uppercase tracking-wider font-serif italic">Unresolved Ticket Density by Category</h4>
                  <p className="text-[10px] text-[#8C857B]">Interactive utility breakdown of unresolved complaints across Seven Rocks</p>
                </div>
                
                <div className="flex items-center space-x-1.5 bg-brand-surface px-2.5 py-1 rounded-lg border border-brand-border text-[9px] font-bold text-brand-secondary font-mono">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                  <span>{totalUnresolved} Unresolved Tickets</span>
                </div>
              </div>

              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 10, left: -25, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E0D8" />
                    <XAxis 
                      dataKey="shortCategory" 
                      tick={{ fill: '#7C7C5A', fontSize: 9, fontWeight: 'bold' }}
                      axisLine={{ stroke: '#E5E0D8' }}
                      tickLine={false}
                    />
                    <YAxis 
                      tick={{ fill: '#7C7C5A', fontSize: 9, fontWeight: 'bold' }}
                      axisLine={{ stroke: '#E5E0D8' }}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip content={<CustomTooltip />} cursor={{ fill: '#F2EFE9', opacity: 0.4 }} />
                    <Legend 
                      verticalAlign="top" 
                      height={24} 
                      iconType="circle"
                      iconSize={6}
                      wrapperStyle={{ fontSize: '8px', fontWeight: 'bold', textTransform: 'capitalize' }}
                    />
                    <Bar dataKey="High" name="High Priority" stackId="unresolved" fill="#F43F5E" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Medium" name="Medium Priority" stackId="unresolved" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Low" name="Low Priority" stackId="unresolved" fill="#7C7C5A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {ticketsViewMode === 'kanban' ? (
            /* Kanban Agile Board View */
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Column 1: Open */}
              <div className="bg-brand-surface rounded-2xl border border-brand-border p-4 flex flex-col min-h-[480px]">
                <div className="flex justify-between items-center mb-4 pb-2 border-b border-brand-border">
                  <div className="flex items-center space-x-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
                    <h4 className="font-bold text-brand-dark text-xs uppercase tracking-wider font-serif italic">Unassigned / Open</h4>
                  </div>
                  <span className="text-[10px] bg-brand-bg text-brand-stone border border-brand-border font-extrabold px-2 py-0.5 rounded-full">
                    {kanbanOpen.length}
                  </span>
                </div>

                <div className="space-y-4 flex-1 overflow-y-auto max-h-[500px]">
                  {kanbanOpen.length === 0 ? (
                    <div className="text-center py-12 text-brand-stone text-xs italic">
                      No open tickets.
                    </div>
                  ) : (
                    kanbanOpen.map((ticket) => (
                      <div key={ticket.id} className="bg-white p-4 rounded-xl border border-brand-border shadow-xs space-y-3 hover:shadow-sm transition-all duration-200">
                        <div className="flex justify-between items-start">
                          <span className={`px-2 py-0.5 text-[9px] rounded-md font-extrabold border uppercase ${getPriorityBadge(ticket.priority)}`}>
                            {ticket.priority} priority
                          </span>
                          <span className="text-[9px] text-brand-stone font-mono font-bold">{formatId(ticket.id)}</span>
                        </div>

                        <div className="space-y-1">
                          <h5 className="text-xs font-bold text-brand-dark leading-normal font-serif italic">{ticket.subject}</h5>
                          <p className="text-[11px] text-brand-secondary leading-normal font-medium">{ticket.description}</p>
                        </div>

                        <div className="pt-2 border-t border-brand-border space-y-1.5 text-[10px] text-brand-stone font-medium">
                          <div className="flex items-center gap-1.5">
                            <User className="h-3 w-3 text-brand-stone" />
                            <span className="text-brand-dark font-semibold">{ticket.tenantName}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3 w-3 text-brand-stone" />
                            <span>{ticket.roomNumber} ({ticket.building})</span>
                          </div>
                        </div>

                        {/* Staff Assignment */}
                        <div className="pt-2 border-t border-brand-border/60 flex items-center justify-between gap-2">
                          <span className="text-[9px] font-bold text-brand-stone uppercase shrink-0">Staff:</span>
                          <select
                            value={ticket.assignedToId || ''}
                            onChange={(e) => handleAssignTicketDirect(ticket.id, e.target.value)}
                            className="w-full text-[10px] font-semibold bg-brand-surface border border-brand-border rounded-lg px-2 py-1 text-brand-dark focus:outline-none cursor-pointer"
                          >
                            <option value="">Unassigned</option>
                            {staffList.map(s => (
                              <option key={s.id} value={s.id}>👤 {s.fullName}</option>
                            ))}
                          </select>
                        </div>

                        <button
                          onClick={() => {
                            onUpdateTicketStatus(ticket.id, 'In Progress', ticket.assignedToId, ticket.assignedToName);
                            onAddActivity('ticket', 'Assigned Support Ticket', `Ticket ${ticket.id} set to In Progress${ticket.assignedToName ? ` (assigned to ${ticket.assignedToName})` : ''}.`);
                          }}
                          className="w-full py-1.5 bg-brand-surface hover:bg-[#E5E0D8] border border-brand-border text-brand-secondary font-bold rounded-lg text-[10px] flex items-center justify-center space-x-1 cursor-pointer"
                        >
                          <Play className="h-3 w-3 text-brand-primary animate-pulse" />
                          <span>Start Work / In Progress</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Column 2: In Progress */}
              <div className="bg-brand-surface rounded-2xl border border-brand-border p-4 flex flex-col min-h-[480px]">
                <div className="flex justify-between items-center mb-4 pb-2 border-b border-brand-border">
                  <div className="flex items-center space-x-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
                    <h4 className="font-bold text-brand-dark text-xs uppercase tracking-wider font-serif italic">Active Progress</h4>
                  </div>
                  <span className="text-[10px] bg-brand-bg text-brand-stone border border-brand-border font-extrabold px-2 py-0.5 rounded-full">
                    {kanbanProgress.length}
                  </span>
                </div>

                <div className="space-y-4 flex-1 overflow-y-auto max-h-[500px]">
                  {kanbanProgress.length === 0 ? (
                    <div className="text-center py-12 text-brand-stone text-xs italic">
                      No active work orders.
                    </div>
                  ) : (
                    kanbanProgress.map((ticket) => (
                      <div key={ticket.id} className="bg-white p-4 rounded-xl border border-brand-border shadow-xs space-y-3 hover:shadow-sm transition-all duration-200">
                        <div className="flex justify-between items-start">
                          <span className={`px-2 py-0.5 text-[9px] rounded-md font-extrabold border uppercase ${getPriorityBadge(ticket.priority)}`}>
                            {ticket.priority} priority
                          </span>
                          <span className="text-[9px] text-brand-stone font-mono font-bold">{formatId(ticket.id)}</span>
                        </div>

                        <div className="space-y-1">
                          <h5 className="text-xs font-bold text-brand-dark leading-normal font-serif italic">{ticket.subject}</h5>
                          <p className="text-[11px] text-brand-secondary leading-normal font-medium">{ticket.description}</p>
                        </div>

                        <div className="pt-2 border-t border-brand-border space-y-1.5 text-[10px] text-brand-stone font-medium">
                          <div className="flex items-center gap-1.5">
                            <User className="h-3 w-3 text-brand-stone" />
                            <span className="text-brand-dark font-semibold">{ticket.tenantName}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3 w-3 text-brand-stone" />
                            <span>{ticket.roomNumber} ({ticket.building})</span>
                          </div>
                        </div>

                        {/* Staff Assignment */}
                        <div className="pt-2 border-t border-brand-border/60 flex items-center justify-between gap-2">
                          <span className="text-[9px] font-bold text-brand-stone uppercase shrink-0">Staff:</span>
                          <select
                            value={ticket.assignedToId || ''}
                            onChange={(e) => handleAssignTicketDirect(ticket.id, e.target.value)}
                            className="w-full text-[10px] font-semibold bg-brand-surface border border-brand-border rounded-lg px-2 py-1 text-brand-dark focus:outline-none cursor-pointer"
                          >
                            <option value="">Unassigned</option>
                            {staffList.map(s => (
                              <option key={s.id} value={s.id}>👤 {s.fullName}</option>
                            ))}
                          </select>
                        </div>

                        <button
                          onClick={() => {
                            onUpdateTicketStatus(ticket.id, 'Resolved');
                            onAddActivity('ticket', 'Resolved Support Ticket', `Ticket ${ticket.id} set to Resolved.`);
                          }}
                          className="w-full py-1.5 bg-brand-primary hover:bg-[#4E4E37] text-white font-bold rounded-lg text-[10px] flex items-center justify-center space-x-1 cursor-pointer"
                        >
                          <Check className="h-3 w-3" />
                          <span>Complete & Resolve</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Column 3: Resolved */}
              <div className="bg-brand-surface rounded-2xl border border-brand-border p-4 flex flex-col min-h-[480px]">
                <div className="flex justify-between items-center mb-4 pb-2 border-b border-brand-border">
                  <div className="flex items-center space-x-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-brand-primary" />
                    <h4 className="font-bold text-brand-dark text-xs uppercase tracking-wider font-serif italic">Resolved logs</h4>
                  </div>
                  <span className="text-[10px] bg-brand-bg text-brand-stone border border-brand-border font-extrabold px-2 py-0.5 rounded-full">
                    {kanbanResolved.length}
                  </span>
                </div>

                <div className="space-y-4 flex-1 overflow-y-auto max-h-[500px]">
                  {kanbanResolved.length === 0 ? (
                    <div className="text-center py-12 text-brand-stone text-xs italic">
                      No resolved tickets recorded.
                    </div>
                  ) : (
                    kanbanResolved.map((ticket) => (
                      <div key={ticket.id} className="bg-white/80 p-4 rounded-xl border border-brand-border shadow-xs space-y-3 opacity-75">
                        <div className="flex justify-between items-start">
                          <span className="bg-brand-surface text-brand-primary border border-brand-border px-2 py-0.5 text-[9px] rounded font-bold uppercase">
                            Resolved
                          </span>
                          <span className="text-[9px] text-brand-stone font-mono font-bold">{formatId(ticket.id)}</span>
                        </div>

                        <div className="space-y-0.5">
                          <h5 className="text-xs font-bold text-brand-stone line-through leading-normal">{ticket.subject}</h5>
                          <p className="text-[10px] text-brand-stone leading-normal">{ticket.description}</p>
                        </div>

                        {ticket.assignedToName && (
                          <div className="text-[9px] text-brand-stone flex items-center gap-1 font-medium">
                            <span>Completed by:</span>
                            <span className="font-bold text-brand-dark">👤 {ticket.assignedToName}</span>
                          </div>
                        )}

                        <div className="pt-2 border-t border-brand-border flex items-center justify-between text-[10px] text-brand-stone font-medium">
                          <span>Resident: {ticket.tenantName}</span>
                          <span className="text-brand-primary flex items-center gap-0.5 font-bold">
                            <CheckCircle2 className="h-3 w-3" /> Closed
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>
          ) : (
            /* Status Dashboard */
            <div className="space-y-6">
              
              {/* Summary KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                
                <div className="bg-white p-4 rounded-2xl border border-brand-border shadow-xs flex items-center space-x-3.5">
                  <div className="p-2.5 bg-brand-surface text-brand-primary rounded-xl border border-brand-border">
                    <Layers className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-brand-stone font-bold uppercase tracking-wider">Total Tickets</p>
                    <h5 className="text-lg font-bold text-brand-dark font-mono">{totalTicketsCount}</h5>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-brand-border shadow-xs flex items-center space-x-3.5">
                  <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-100">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-brand-stone font-bold uppercase tracking-wider">Resolved Tickets</p>
                    <h5 className="text-lg font-bold text-brand-dark font-mono">{resolvedTicketsCount}</h5>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-brand-border shadow-xs flex items-center space-x-3.5">
                  <div className="p-2.5 bg-rose-50 text-rose-700 rounded-xl border border-rose-100">
                    <Activity className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-brand-stone font-bold uppercase tracking-wider">Unresolved Tickets</p>
                    <h5 className="text-lg font-bold text-brand-dark font-mono">{totalUnresolved}</h5>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-brand-border shadow-xs flex items-center space-x-3.5">
                  <div className="p-2.5 bg-amber-50 text-amber-700 rounded-xl border border-amber-100">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-brand-stone font-bold uppercase tracking-wider">Critical Tickets</p>
                    <h5 className="text-lg font-bold text-brand-dark font-mono">{highPriorityCount}</h5>
                  </div>
                </div>



              </div>

              {/* Main Workspace */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Visualizer & Listings (Left) */}
                <div className="lg:col-span-2 space-y-6">
                  
                  {/* Chart Card */}
                  <div className="bg-white p-5 rounded-2xl border border-brand-border shadow-xs space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-brand-border pb-3.5">
                      <div>
                        <h4 className="font-bold text-brand-dark text-xs uppercase tracking-wider font-sans">Incident Volume by Utility Category</h4>
                        <p className="text-[10px] text-brand-stone">Interactive utility breakdown for Seven Rocks. Click a category bar to filter tickets.</p>
                      </div>
                      
                      {/* Controls inside Chart header */}
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-brand-stone uppercase tracking-wider whitespace-nowrap">Stack by:</span>
                        <div className="bg-brand-surface p-0.5 rounded-lg border border-brand-border flex">
                          {['priority', 'status'].map((option) => (
                            <button
                              key={option}
                              onClick={() => setGroupByOption(option as any)}
                              className={`px-2 py-1 text-[9px] font-bold uppercase rounded-md transition-all cursor-pointer ${
                                groupByOption === option
                                  ? 'bg-brand-primary text-white'
                                  : 'text-brand-stone hover:text-brand-dark'
                              }`}
                            >
                              {option}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Interactive Filters Panel */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 bg-brand-surface/60 p-3 rounded-xl border border-brand-border">
                      <div className="flex items-center space-x-2">
                        <Filter className="h-3.5 w-3.5 text-brand-stone shrink-0" />
                        <span className="text-[10px] font-bold text-brand-stone uppercase tracking-wider shrink-0">Category:</span>
                        <select
                          value={selectedCategoryFilter}
                          onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                          className="w-full text-xs font-semibold text-brand-dark bg-white border border-brand-border rounded-lg p-1.5 focus:outline-none"
                        >
                          <option value="All">All Categories</option>
                          {categoriesList.map(cat => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center space-x-2">
                        <Filter className="h-3.5 w-3.5 text-brand-stone shrink-0" />
                        <span className="text-[10px] font-bold text-brand-stone uppercase tracking-wider shrink-0">Priority:</span>
                        <select
                          value={selectedPriorityFilter}
                          onChange={(e) => setSelectedPriorityFilter(e.target.value)}
                          className="w-full text-xs font-semibold text-brand-dark bg-white border border-brand-border rounded-lg p-1.5 focus:outline-none"
                        >
                          <option value="All">All Priorities</option>
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                        </select>
                      </div>

                      <div className="flex items-center space-x-2">
                        <User className="h-3.5 w-3.5 text-brand-stone shrink-0" />
                        <span className="text-[10px] font-bold text-brand-stone uppercase tracking-wider shrink-0">Staff:</span>
                        <select
                          value={selectedStaffFilter}
                          onChange={(e) => setSelectedStaffFilter(e.target.value)}
                          className="w-full text-xs font-semibold text-brand-dark bg-white border border-brand-border rounded-lg p-1.5 focus:outline-none cursor-pointer"
                        >
                          <option value="All">All Staff / All Tickets</option>
                          <option value="unassigned">⚠️ Unassigned Only</option>
                          {staffList.map(s => (
                            <option key={s.id} value={s.id}>👤 {s.fullName}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Chart Frame */}
                    <div className="pt-2">
                      {totalUnresolved === 0 ? (
                        <div className="h-[280px] flex flex-col items-center justify-center text-brand-stone italic space-y-2 bg-brand-surface rounded-xl border border-dashed border-brand-border">
                          <CheckCircle2 className="h-8 w-8 text-brand-primary" />
                          <p className="text-xs">All support tickets have been successfully resolved!</p>
                        </div>
                      ) : (
                        <div className="h-[285px] w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={chartData}
                              margin={{ top: 10, right: 10, left: -25, bottom: 5 }}
                              onClick={(state: any) => {
                                const s = state as any;
                                if (s && s.activePayload && s.activePayload.length > 0) {
                                  const clickedCat = s.activePayload[0].payload.category;
                                  setSelectedCategoryFilter(selectedCategoryFilter === clickedCat ? 'All' : clickedCat);
                                }
                              }}
                            >
                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E0D8" />
                              <XAxis 
                                dataKey="shortCategory" 
                                tick={{ fill: '#7C7C5A', fontSize: 9, fontWeight: 'bold' }}
                                axisLine={{ stroke: '#E5E0D8' }}
                                tickLine={false}
                              />
                              <YAxis 
                                tick={{ fill: '#7C7C5A', fontSize: 9, fontWeight: 'bold' }}
                                axisLine={{ stroke: '#E5E0D8' }}
                                tickLine={false}
                                allowDecimals={false}
                              />
                              <Tooltip content={<CustomTooltip />} cursor={{ fill: '#F2EFE9', opacity: 0.4 }} />
                              <Legend 
                                verticalAlign="top" 
                                height={36} 
                                iconType="circle"
                                iconSize={8}
                                wrapperStyle={{ fontSize: '9px', fontWeight: 'bold', textTransform: 'capitalize', color: '#5A5A40' }}
                              />
                              
                              {groupByOption === 'priority' && (
                                <>
                                  <Bar dataKey="High" name="High Priority" stackId="a" fill="#F43F5E" radius={[4, 4, 0, 0]} className="cursor-pointer" />
                                  <Bar dataKey="Medium" name="Medium Priority" stackId="a" fill="#F59E0B" radius={[4, 4, 0, 0]} className="cursor-pointer" />
                                  <Bar dataKey="Low" name="Low Priority" stackId="a" fill="#7C7C5A" radius={[4, 4, 0, 0]} className="cursor-pointer" />
                                </>
                              )}
                              {groupByOption === 'status' && (
                                <>
                                  <Bar dataKey="Open" name="Open / Unassigned" stackId="a" fill="#EF4444" radius={[4, 4, 0, 0]} className="cursor-pointer" />
                                  <Bar dataKey="In Progress" name="In Progress" stackId="a" fill="#3B82F6" radius={[4, 4, 0, 0]} className="cursor-pointer" />
                                </>
                              )}
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      )}
                    </div>

                    {/* Active Filters Display */}
                    {(selectedCategoryFilter !== 'All' || selectedPriorityFilter !== 'All' || selectedStaffFilter !== 'All') && (
                      <div className="flex flex-wrap items-center justify-between text-[11px] font-semibold text-brand-stone bg-brand-surface p-2.5 rounded-xl border border-brand-border">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] uppercase font-bold text-brand-stone">Active Filters:</span>
                          {selectedCategoryFilter !== 'All' && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-brand-primary text-white">
                              Category: {selectedCategoryFilter}
                            </span>
                          )}
                          {selectedPriorityFilter !== 'All' && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-600 text-white">
                              Priority: {selectedPriorityFilter}
                            </span>
                          )}
                          {selectedStaffFilter !== 'All' && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-600 text-white">
                              Staff: {selectedStaffFilter === 'unassigned' ? 'Unassigned' : staffList.find(s => s.id === selectedStaffFilter)?.fullName || 'Selected'}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCategoryFilter('All');
                            setSelectedPriorityFilter('All');
                            setSelectedStaffFilter('All');
                          }}
                          className="text-rose-700 hover:text-rose-900 font-extrabold uppercase tracking-wider text-[10px] cursor-pointer"
                        >
                          Clear All Filters
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Detailed Interactive Ticket Work Orders */}
                  <div className="bg-white p-5 rounded-2xl border border-brand-border shadow-xs space-y-4">
                    <div className="flex justify-between items-center border-b border-brand-border pb-3.5">
                      <div>
                        <h4 className="font-bold text-brand-dark text-xs uppercase tracking-wider font-sans">
                          Localized Work Order Queue
                        </h4>
                        <p className="text-[10px] text-brand-stone">Matching tickets with real-time status controls</p>
                      </div>
                      <span className="text-[10px] bg-brand-bg text-brand-stone border border-brand-border px-2 py-0.5 rounded-full font-bold">
                        {detailedTickets.length} matching
                      </span>
                    </div>

                    <div className="space-y-3.5 max-h-[480px] overflow-y-auto pr-1">
                      {detailedTickets.length === 0 ? (
                        <div className="text-center py-12 text-brand-stone text-xs italic">
                          No unresolved tickets match your active combination of location, category, and priority.
                        </div>
                      ) : (
                        detailedTickets.map((ticket) => (
                          <div key={ticket.id} className="bg-brand-surface/40 p-4 rounded-xl border border-brand-border shadow-2xs space-y-3 hover:bg-brand-surface/80 transition-colors">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border/60 pb-2">
                              <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                                <span className="text-[9px] text-brand-stone font-mono font-bold">{formatId(ticket.id)}</span>
                                <span className={`px-2 py-0.5 text-[9px] rounded-md font-extrabold border uppercase ${getPriorityBadge(ticket.priority)}`}>
                                  {ticket.priority} priority
                                </span>
                                <span className="bg-brand-bg text-brand-stone px-2 py-0.5 rounded text-[9px] border border-brand-border font-bold uppercase tracking-wider">
                                  {ticket.category}
                                </span>
                                {ticket.assignedToName ? (
                                  <span className="bg-brand-surface text-brand-dark px-2 py-0.5 rounded text-[9px] border border-brand-border font-bold flex items-center gap-1">
                                    <User className="h-2.5 w-2.5 text-brand-primary" /> {ticket.assignedToName}
                                  </span>
                                ) : (
                                  <span className="bg-slate-100 text-slate-500 px-2 py-0.5 rounded text-[9px] border border-slate-200 font-semibold">
                                    Unassigned
                                  </span>
                                )}
                              </div>
                              <span className={`px-2 py-0.5 text-[9px] rounded font-bold uppercase border ${
                                ticket.status === 'Open'
                                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}>
                                {ticket.status}
                              </span>
                            </div>

                            <div>
                              <h5 className="text-xs font-bold text-brand-dark leading-normal font-serif">{ticket.subject}</h5>
                              <p className="text-[11px] text-brand-secondary leading-normal font-medium mt-1">{ticket.description}</p>
                            </div>

                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-brand-border/60 text-[10px] text-brand-stone font-medium">
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1">
                                  <User className="h-3 w-3 text-brand-stone shrink-0" />
                                  <span className="text-brand-dark font-semibold">{ticket.tenantName}</span>
                                </div>
                                <div className="flex items-center gap-1">
                                  <MapPin className="h-3 w-3 text-brand-stone shrink-0" />
                                  <span>{formatSuiteLabel(ticket.roomNumber)} ({ticket.building})</span>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-3">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[9px] font-bold text-brand-stone uppercase shrink-0">Staff:</span>
                                  <select
                                    value={ticket.assignedToId || ''}
                                    onChange={(e) => handleAssignTicketDirect(ticket.id, e.target.value)}
                                    className="text-[10px] font-semibold bg-white border border-brand-border rounded-lg px-2 py-1 text-brand-dark focus:outline-none cursor-pointer"
                                  >
                                    <option value="">Unassigned</option>
                                    {staffList.map(s => (
                                      <option key={s.id} value={s.id}>👤 {s.fullName}</option>
                                    ))}
                                  </select>
                                </div>

                                <div className="shrink-0">
                                  {ticket.status === 'Open' ? (
                                    <button
                                      onClick={() => {
                                        onUpdateTicketStatus(ticket.id, 'In Progress', ticket.assignedToId, ticket.assignedToName);
                                        onAddActivity('ticket', 'Assigned Support Ticket', `Ticket ${ticket.id} set to In Progress${ticket.assignedToName ? ` (assigned to ${ticket.assignedToName})` : ''}.`);
                                      }}
                                      className="px-3 py-1.5 bg-brand-surface hover:bg-[#E5E0D8] border border-brand-border text-brand-secondary font-bold rounded-lg text-[10px] flex items-center space-x-1 cursor-pointer w-full sm:w-auto"
                                    >
                                      <Play className="h-3 w-3 text-brand-primary animate-pulse" />
                                      <span>Assign & Start Work</span>
                                    </button>
                                  ) : (
                                    <button
                                      onClick={() => {
                                        onUpdateTicketStatus(ticket.id, 'Resolved');
                                        onAddActivity('ticket', 'Resolved Support Ticket', `Ticket ${ticket.id} set to Resolved.`);
                                      }}
                                      className="px-3 py-1.5 bg-brand-primary hover:bg-[#4E4E37] text-white font-bold rounded-lg text-[10px] flex items-center space-x-1 cursor-pointer w-full sm:w-auto"
                                    >
                                      <Check className="h-3 w-3" />
                                      <span>Resolve Ticket</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                </div>

                {/* Sidebar Metrics and Filtering (Right) */}
                <div className="space-y-6">
                  
                  {/* Priority & Urgency Overview */}
                  <div className="bg-white p-5 rounded-2xl border border-brand-border shadow-xs space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-brand-dark text-xs uppercase tracking-wider font-sans">Priority &amp; Urgency</h4>
                        <p className="text-[10px] text-brand-stone">Active work orders by severity level</p>
                      </div>
                      <span className="font-mono bg-brand-surface px-2 py-0.5 rounded text-[10px] font-bold border border-brand-border text-brand-primary">
                        {unresolvedTickets.length} Active
                      </span>
                    </div>

                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setSelectedPriorityFilter('All')}
                        className={`w-full p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          selectedPriorityFilter === 'All'
                            ? 'bg-brand-surface border-brand-primary text-brand-dark font-bold shadow-xs'
                            : 'bg-white border-brand-border text-brand-stone hover:bg-brand-surface/40'
                        }`}
                      >
                        <div className="flex justify-between items-center text-xs">
                          <span className="font-semibold">All Priorities</span>
                          <span className="font-mono bg-brand-bg px-2 py-0.5 rounded text-[10px] font-bold border border-brand-border text-brand-secondary">
                            {unresolvedTickets.length}
                          </span>
                        </div>
                      </button>

                      {[
                        { level: 'High', label: 'High Priority (Urgent)', count: highPriorityCount, color: 'bg-rose-50 text-rose-800 border-rose-200' },
                        { level: 'Medium', label: 'Medium Priority', count: unresolvedTickets.filter(t => t.priority === 'Medium').length, color: 'bg-amber-50 text-amber-800 border-amber-200' },
                        { level: 'Low', label: 'Low Priority (Standard)', count: unresolvedTickets.filter(t => t.priority === 'Low').length, color: 'bg-slate-50 text-slate-800 border-slate-200' },
                      ].map(p => (
                        <button
                          key={p.level}
                          type="button"
                          onClick={() => setSelectedPriorityFilter(selectedPriorityFilter === p.level ? 'All' : (p.level as any))}
                          className={`w-full p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                            selectedPriorityFilter === p.level
                              ? 'bg-brand-surface border-brand-primary text-brand-dark font-bold shadow-xs'
                              : 'bg-white border-brand-border text-brand-stone hover:bg-brand-surface/40'
                          }`}
                        >
                          <div className="flex justify-between items-center text-xs">
                            <span className="font-semibold">{p.label}</span>
                            <span className={`font-mono px-2 py-0.5 rounded text-[10px] font-bold border ${p.color}`}>
                              {p.count}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Category density with miniature progress indicators */}
                  <div className="bg-white p-5 rounded-2xl border border-brand-border shadow-xs space-y-4">
                    <div>
                      <h4 className="font-bold text-brand-dark text-xs uppercase tracking-wider font-sans">Category Incidence</h4>
                      <p className="text-[10px] text-brand-stone">Breakdown of active incidents by utility classification</p>
                    </div>

                    <div className="space-y-3.5 pt-1.5">
                      {Object.entries(categoryCounts).map(([cat, count]) => {
                        const pct = totalUnresolved > 0 ? (count / totalUnresolved) * 100 : 0;
                        const isCatSelected = selectedCategoryFilter === cat;
                        return (
                          <div 
                            key={cat} 
                            onClick={() => setSelectedCategoryFilter(selectedCategoryFilter === cat ? 'All' : cat)}
                            className={`space-y-1.5 cursor-pointer p-1.5 rounded-lg transition-colors ${
                              isCatSelected ? 'bg-brand-surface' : 'hover:bg-brand-surface/20'
                            }`}
                            title={`Toggle filter for ${cat}`}
                          >
                            <div className="flex justify-between text-[11px] font-semibold text-brand-dark">
                              <span className={`flex items-center gap-1 ${isCatSelected ? 'text-brand-primary font-bold' : ''}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${
                                  cat === 'Plumbing' ? 'bg-blue-500' :
                                  cat === 'Electrical' ? 'bg-emerald-500' :
                                  cat === 'Internet/Wi-Fi' ? 'bg-violet-500' :
                                  cat === 'Appliance' ? 'bg-pink-500' :
                                  cat === 'Key/Access' ? 'bg-amber-500' : 'bg-gray-500'
                                }`} />
                                {cat}
                              </span>
                              <span className="font-mono text-[10px] text-brand-stone">
                                {count} ({Math.round(pct)}%)
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                              <div 
                                className={`h-full rounded-full transition-all duration-500 ${
                                  cat === 'Plumbing' ? 'bg-blue-500' :
                                  cat === 'Electrical' ? 'bg-emerald-500' :
                                  cat === 'Internet/Wi-Fi' ? 'bg-violet-500' :
                                  cat === 'Appliance' ? 'bg-pink-500' :
                                  cat === 'Key/Access' ? 'bg-amber-500' : 'bg-gray-500'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                </div>

              </div>

            </div>
          )}

        </div>
      )}

      {/* Housekeeping Scheduling Modal Dialog */}
      {showScheduleForm && (
        <div className="fixed inset-0 bg-slate-950/60 flex items-center justify-center p-4 z-50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl border border-brand-border max-w-md w-full p-6 space-y-6 shadow-2xl animate-scale-up">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-bold text-brand-dark text-base font-serif">Schedule Cleaning Dispatch</h3>
                <p className="text-xs text-brand-stone">Book in-house professional cleaning services</p>
              </div>
              <button 
                onClick={() => setShowScheduleForm(false)}
                className="text-brand-stone hover:text-brand-dark cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleScheduleCleaning} className="space-y-4 text-xs">
              
              {/* Resident selector */}
              <div className="space-y-1.5">
                <label className="block font-bold text-brand-stone">Select Room Leaseholder</label>
                <select
                  value={newTenantId}
                  onChange={(e) => setNewTenantId(e.target.value)}
                  className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-medium text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                >
                  <option value="" disabled>-- Select Active Resident --</option>
                  {tenants
                    .filter((t) => t.status !== 'Checked-Out')
                    .map((t) => (
                      <option key={t.id} value={t.id}>{t.name} ({formatSuiteLabel(t.roomNumber)} - {t.building})</option>
                    ))}
                </select>
              </div>

              {/* Pricing & Frequency */}
              <div className="space-y-1.5">
                <label className="block font-bold text-brand-stone">Cleaning Interval & Rates</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'Single Use', label: 'Single Use', desc: `€${settings?.pricingTiers?.housekeepingSingle ?? 40}.00/use` },
                    { id: 'Bi-Monthly', label: 'Bi-Monthly', desc: `€${settings?.pricingTiers?.housekeepingBiWeekly ?? 120}.00/Mo` },
                    { id: 'Monthly', label: 'Monthly', desc: `€${settings?.pricingTiers?.housekeepingMonthly ?? 140}.00/Mo` }
                  ].map((freq) => {
                    const isSelected = newFrequency === freq.id;
                    return (
                      <button
                        key={freq.id}
                        type="button"
                        onClick={() => setNewFrequency(freq.id as any)}
                        className={`py-2 px-1 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center space-y-1 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-brand-primary border-brand-primary text-white shadow-sm'
                            : 'bg-white border-brand-border text-brand-secondary hover:bg-brand-bg'
                        }`}
                      >
                        <span>{freq.label}</span>
                        <span className={`text-[10px] font-semibold font-mono ${isSelected ? 'text-brand-surface' : 'text-brand-primary'}`}>{freq.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="block font-bold text-brand-stone">Cleaning Type</label>
                  <select
                    value={newCleaningType}
                    onChange={(e) => setNewCleaningType(e.target.value)}
                    className="w-full bg-brand-surface border border-brand-border rounded-lg p-2 font-medium text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  >
                    <option value="Standard Clean">Standard Clean</option>
                    <option value="Deep Clean">Deep Clean</option>
                    <option value="Linen & Towel Change">Linen & Towel Change</option>
                    <option value="Turnover / Move-out Prep">Turnover / Move-out Prep</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block font-bold text-brand-stone">Preferred Time Slot</label>
                  <select
                    value={newTimeSlot}
                    onChange={(e) => setNewTimeSlot(e.target.value as any)}
                    className="w-full bg-brand-surface border border-brand-border rounded-lg p-2 font-medium text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  >
                    <option value="Morning">Morning (09:00-12:00)</option>
                    <option value="Midday">Midday (12:00-15:00)</option>
                    <option value="Afternoon">Afternoon (15:00-18:00)</option>
                  </select>
                </div>
              </div>

              {newFrequency !== 'Single Use' && (
                <div className="space-y-1">
                  <label className="block font-bold text-brand-stone">Repeat Visit Count</label>
                  <select
                    value={repeatVisitCount}
                    onChange={(e) => setRepeatVisitCount(Number(e.target.value))}
                    className="w-full bg-brand-surface border border-brand-border rounded-lg p-2 font-medium text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  >
                    <option value={1}>1 initial visit only</option>
                    <option value={3}>Generate 3 recurring scheduled visits</option>
                    <option value={6}>Generate 6 recurring scheduled visits</option>
                  </select>
                </div>
              )}

              {/* Cleaning Date */}
              <div className="space-y-1.5">
                <label className="block font-bold text-brand-stone">Cleaning Date</label>
                <input
                  type="date"
                  required
                  min={TODAY_STR}
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-medium text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                />
                
                {/* Notice warning verification */}
                {newDate && (
                  <div className="mt-2 text-[10px] leading-relaxed">
                    {getHoursNotice(TODAY_STR, newDate) < 24 ? (
                      <p className="text-rose-800 font-bold flex items-center gap-1 bg-rose-50 border border-rose-200 p-2 rounded-lg">
                        <AlertTriangle className="h-3.5 w-3.5" /> Notice is less than 24h! Rule requires 24 to 48 hours advance notice. This booking will trigger a compliance override.
                      </p>
                    ) : (
                      <p className="text-brand-primary font-bold flex items-center gap-1 bg-brand-surface border border-brand-border p-2 rounded-lg font-sans">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Notice rule satisfied. ({getHoursNotice(TODAY_STR, newDate)} hours notice given).
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label className="block font-bold text-brand-stone">Cleaning Instructions / Notes</label>
                <p className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                  <strong>GDPR Art. 9 Note:</strong> Operational instructions only — do not enter health, allergy, or medical info.
                </p>
                <textarea
                  rows={2}
                  placeholder="e.g., Focus on kitchen & bath, fragrance-neutral cleaning agent requested"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full bg-brand-surface border border-brand-border rounded-lg p-2.5 font-medium text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary leading-relaxed placeholder-brand-stone/60"
                />
              </div>

              <div className="flex space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowScheduleForm(false)}
                  className="flex-1 py-2.5 bg-brand-surface hover:bg-brand-bg border border-brand-border text-brand-secondary rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Dismiss
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-brand-primary hover:bg-[#4E4E37] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Authorize Schedule
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* Edit Existing Housekeeping Booking Modal */}
      {editingHkp && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-2xl border border-brand-border max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-brand-border pb-3">
              <div>
                <h4 className="font-bold text-brand-dark text-sm font-serif">Edit Housekeeping Schedule</h4>
                <p className="text-[10px] text-brand-stone">{editingHkp.tenantName} • {formatSuiteLabel(editingHkp.roomNumber)}</p>
              </div>
              <button type="button" onClick={() => setEditingHkp(null)} className="p-1 text-brand-stone hover:text-brand-dark cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditHousekeeping} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="block font-bold text-brand-stone">Frequency</label>
                <select
                  value={editHkpFreq}
                  onChange={e => setEditHkpFreq(e.target.value as any)}
                  className="w-full bg-brand-surface border border-brand-border rounded-lg p-2 font-semibold text-brand-dark"
                >
                  <option value="Single Use">Single Use (€{settings?.pricingTiers?.housekeepingSingle ?? 40})</option>
                  <option value="Bi-Monthly">Bi-Monthly (€{settings?.pricingTiers?.housekeepingBiWeekly ?? 120})</option>
                  <option value="Monthly">Monthly (€{settings?.pricingTiers?.housekeepingMonthly ?? 140})</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="block font-bold text-brand-stone">Scheduled Date</label>
                  <input
                    type="date"
                    required
                    min={TODAY_STR}
                    value={editHkpDate}
                    onChange={e => setEditHkpDate(e.target.value)}
                    className="w-full bg-brand-surface border border-brand-border rounded-lg p-2 font-mono font-bold text-brand-dark"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-bold text-brand-stone">Time Slot</label>
                  <select
                    value={editHkpSlot}
                    onChange={e => setEditHkpSlot(e.target.value as any)}
                    className="w-full bg-brand-surface border border-brand-border rounded-lg p-2 font-semibold text-brand-dark"
                  >
                    <option value="Morning">Morning (09:00-12:00)</option>
                    <option value="Midday">Midday (12:00-15:00)</option>
                    <option value="Afternoon">Afternoon (15:00-18:00)</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="block font-bold text-brand-stone">Cleaning Type</label>
                <select
                  value={editHkpType}
                  onChange={e => setEditHkpType(e.target.value)}
                  className="w-full bg-brand-surface border border-brand-border rounded-lg p-2 font-semibold text-brand-dark"
                >
                  <option value="Standard Clean">Standard Clean</option>
                  <option value="Deep Clean">Deep Clean</option>
                  <option value="Linen & Towel Change">Linen & Towel Change</option>
                  <option value="Turnover / Move-out Prep">Turnover / Move-out Prep</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="block font-bold text-brand-stone">Instructions</label>
                <textarea
                  rows={2}
                  value={editHkpNotes}
                  onChange={e => setEditHkpNotes(e.target.value)}
                  className="w-full bg-brand-surface border border-brand-border rounded-lg p-2 text-brand-dark"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setEditingHkp(null)} className="flex-1 py-2 border border-brand-border rounded-lg font-bold text-brand-secondary cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="flex-1 py-2 bg-brand-primary text-white rounded-lg font-bold cursor-pointer">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Seven Rocks CSV Export Center */}
      <CsvExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        initialDataset={exportDataset}
        housekeepings={housekeepings}
        tickets={tickets}
        tenants={tenants}
        onAddActivity={onAddActivity}
      />

    </div>
  );
}
