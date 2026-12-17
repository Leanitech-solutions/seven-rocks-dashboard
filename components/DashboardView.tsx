import { useState, useEffect } from 'react';
import HelpTooltip from './HelpTooltip';
import { 
  Users, 
  DoorOpen, 
  Wrench, 
  Sparkles, 
  TrendingUp, 
  ArrowRight,
  PlusCircle,
  BellRing,
  ShieldAlert,
  ClipboardCheck,
  Receipt
} from 'lucide-react';
import Link from 'next/link';
import { Tenant, SupportTicket, AddOnRequest, Invoice, ActivityLog } from '../types';
import { FEATURES } from '../lib/features';

interface DashboardViewProps {
  tenants: Tenant[];
  tickets: SupportTicket[];
  addOnRequests: AddOnRequest[];
  invoices: Invoice[];
  activityLogs: ActivityLog[];
  onNavigateToTab: (tab: string) => void;
  onOpenQuickAddOn: () => void;
}

export default function DashboardView({ 
  tenants, 
  tickets, 
  addOnRequests, 
  invoices, 
  activityLogs,
  onNavigateToTab,
  onOpenQuickAddOn
}: DashboardViewProps) {
  
  // Calculate stats
  const activeTenants = tenants.filter(t => t.status === 'Checked-In');
  const pendingCheckins = tenants.filter(t => t.status === 'Pending');
  const checkedOutCount = tenants.filter(t => t.status === 'Checked-Out').length;
  
  const openTickets = tickets.filter(t => t.status !== 'Resolved');
  const pendingAddOns = addOnRequests.filter(r => r.status === 'Pending');
  const pendingDeskInvoices = invoices.filter(i => i.status === 'Desk Payment Requested');

  const [canAccessFinancing, setCanAccessFinancing] = useState(true);

  useEffect(() => {
    fetch('/api/me')
      .then(r => r.json())
      .then(data => {
        if (data.user) {
          const role = data.user.role;
          const depts = Array.isArray(data.user.department) ? data.user.department : [];
          const isSuperAdmin = role === 'super_admin';
          const isFinance = role === 'finance' || depts.includes('finance') || depts.includes('billing');
          setCanAccessFinancing(isSuperAdmin || isFinance);
        }
      })
      .catch(() => {});
  }, []);
  
  // Financial numbers
  const totalRent = activeTenants.reduce((sum, t) => sum + t.monthlyRent, 0);
  const totalAddonRevenue = activeTenants.reduce((sum, t) => {
    // Add active add-on pricing from string patterns (e.g. "€30", "€15", "€68")
    let addonSum = 0;
    t.activeAddOns.forEach(addon => {
      const match = addon.match(/€(\d+)/);
      if (match) addonSum += parseInt(match[1], 10);
    });
    return sum + addonSum;
  }, 0);
  
  // Count total occupancy (assuming 100 rooms capacity)
  const totalRooms = 100;
  const occupiedRooms = activeTenants.length;
  const occupancyPercentage = Math.round((occupiedRooms / totalRooms) * 100);

  // Real-time Property type capacity configuration
  const propertyTypesList = [
    {
      id: 'small_studio',
      name: 'Small Studio 29m2',
      capacity: 25,
      filter: (t: Tenant) => (t.propertyType || '').toLowerCase().includes('small studio') || (t.propertyType || '').toLowerCase().includes('29m2'),
    },
    {
      id: 'standard_studio',
      name: 'Standard Studio 33m2',
      capacity: 35,
      filter: (t: Tenant) => (t.propertyType || '').toLowerCase().includes('standard studio') || (t.propertyType || '').toLowerCase().includes('33m2') || (!t.propertyType && (t.roomNumber || '').toLowerCase().includes('studio')),
    },
    {
      id: 'large_studio',
      name: 'Large Studio 38m2',
      capacity: 20,
      filter: (t: Tenant) => (t.propertyType || '').toLowerCase().includes('large studio') || (t.propertyType || '').toLowerCase().includes('38m2'),
    },
    {
      id: '1br_suite',
      name: '1BR Suite 44m2',
      capacity: 15,
      filter: (t: Tenant) => (t.propertyType || '').toLowerCase().includes('1br') || (t.propertyType || '').toLowerCase().includes('44m2') || ((t.propertyType || '').toLowerCase().includes('suite') && !(t.propertyType || '').toLowerCase().includes('family')),
    },
    {
      id: '2br_family_suite',
      name: '2BR Family Suite 64m2',
      capacity: 10,
      filter: (t: Tenant) => (t.propertyType || '').toLowerCase().includes('2br') || (t.propertyType || '').toLowerCase().includes('family') || (t.propertyType || '').toLowerCase().includes('64m2') || (t.propertyType || '').toLowerCase().includes('penthouse'),
    },
  ];

  const occupancyByType = propertyTypesList.map(pt => {
    const activeInType = activeTenants.filter(pt.filter).length;
    const percentage = pt.capacity > 0 ? Math.round((activeInType / pt.capacity) * 100) : 0;
    return {
      ...pt,
      occupied: activeInType,
      percentage: Math.min(percentage, 100),
    };
  });

  // Activity icon mapping
  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'tenant': return <Users className="h-4 w-4 text-brand-primary" />;
      case 'billing': return <TrendingUp className="h-4 w-4 text-brand-primary" />;
      case 'ticket': return <Wrench className="h-4 w-4 text-brand-secondary" />;
      case 'notification': return <BellRing className="h-4 w-4 text-brand-stone" />;
      case 'addon': return <Sparkles className="h-4 w-4 text-brand-primary" />;
      default: return <PlusCircle className="h-4 w-4 text-brand-stone" />;
    }
  };

  const getActivityColorClass = (type: string) => {
    return 'bg-brand-surface border-brand-border';
  };

  return (
    <div className="space-y-8 animate-fade-in">
      
      {/* Intro Welcome & Quick Status Banner */}
      <div className="bg-[#5A5A40] rounded-2xl p-6 text-white flex flex-col md:flex-row md:items-center justify-between shadow-brand border border-[#4A4A33]">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="text-xl font-bold font-serif tracking-tight !text-white">Welcome back, Property Team</h3>
            <HelpTooltip
              title="Staff Overview Dashboard"
              description="Monitor live portfolio occupancy, verification readiness, recent resident actions, and launch CSV exports or quick policy summaries."
              docId="staff-overview"
              context="staff"
              variant="onDark"
            />
          </div>
          <p className="text-xs text-[#E5E0D8]/80 font-medium">
            {(() => {
              const uniqueComplexes = new Set(
                tenants.map(t => (t.building || '').trim()).filter(b => b && b !== 'Unknown')
              );
              const count = Math.max(1, uniqueComplexes.size);
              return (
                <>
                  Seven Rocks Portfolio: <span className="font-semibold text-white">{count} {count === 1 ? 'active complex' : 'active complexes'}</span>. Currently managing {tenants.length} leaseholders.
                </>
              );
            })()}
          </p>
        </div>
        <div className="mt-4 md:mt-0 flex space-x-3">
          <button 
            onClick={() => onNavigateToTab('notifications')}
            className="px-4 py-2 bg-[#4E4E37]/80 hover:bg-[#4E4E37] text-white rounded-xl text-xs font-semibold flex items-center space-x-2 border border-[#E5E0D8]/20 transition-colors"
          >
            <BellRing className="h-3.5 w-3.5 text-white/90" />
            <span>Broadcast Alert</span>
          </button>
          <button 
            onClick={onOpenQuickAddOn}
            className="px-4 py-2 bg-white text-[#5A5A40] hover:bg-[#F5F5F0] rounded-xl text-xs font-bold flex items-center space-x-2 shadow-xs transition-colors border border-[#E5E0D8]"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Process New Request</span>
          </button>
        </div>
      </div>

      {/* Front Desk Settlement Review Alert Banner */}
      {pendingDeskInvoices.length > 0 && canAccessFinancing && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs animate-fade-in">
          <div className="flex items-center space-x-3.5">
            <div className="p-3 bg-amber-100 text-amber-900 rounded-xl shrink-0 border border-amber-300">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-bold text-amber-950 text-sm font-serif">
                {pendingDeskInvoices.length} Front Desk Settlement Request{pendingDeskInvoices.length > 1 ? 's' : ''} Awaiting Review
              </h4>
              <p className="text-xs text-amber-900/80 mt-0.5">
                Resident{pendingDeskInvoices.length > 1 ? 's have' : ' has'} requested in-person settlement at reception. Review payment and confirm in Billing.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigateToTab('billing')}
            className="px-4 py-2 bg-amber-800 hover:bg-amber-900 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shrink-0 shadow-xs flex items-center space-x-1.5"
          >
            <span>Review at Desk ({pendingDeskInvoices.length})</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Metric 1: Active Tenants */}
        <div 
          onClick={() => onNavigateToTab('tenants')}
          className="bg-white p-6 rounded-2xl border border-natural-border hover:border-natural-orange shadow-xs hover:shadow-lg hover:shadow-natural-orange/5 cursor-pointer transition-all duration-300 ease-in-out hover:-translate-y-1 group"
        >
          <div className="flex justify-between items-start">
            <div className="p-3 rounded-xl bg-brand-surface text-brand-primary group-hover:bg-[#E5E0D8] transition-colors border border-brand-border">
              <Users className="h-5 w-5" />
            </div>
            <span className="text-[10px] bg-brand-surface text-brand-secondary px-2 py-0.5 rounded-full font-bold border border-brand-border">Leases</span>
          </div>
          <div className="mt-4 space-y-1">
            <h4 className="text-3xl font-serif text-brand-primary">{activeTenants.length}</h4>
            <p className="text-xs text-brand-secondary font-medium">Active checked-in tenants</p>
          </div>
          <div className="mt-4 pt-4 border-t border-brand-border flex items-center justify-between text-[11px] text-brand-primary font-semibold">
            <span>Manage directory</span>
            <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        {/* Metric 2: Pending Actions */}
        <div 
          onClick={() => onNavigateToTab('tenants')}
          className="bg-white p-6 rounded-2xl border border-natural-border hover:border-natural-orange shadow-xs hover:shadow-lg hover:shadow-natural-orange/5 cursor-pointer transition-all duration-300 ease-in-out hover:-translate-y-1 group"
        >
          <div className="flex justify-between items-start">
            <div className="p-3 rounded-xl bg-brand-surface text-brand-secondary group-hover:bg-[#E5E0D8] transition-colors border border-brand-border">
              <DoorOpen className="h-5 w-5" />
            </div>
            <span className="text-[10px] bg-brand-surface text-brand-stone px-2 py-0.5 rounded-full font-bold border border-brand-border">Transitions</span>
          </div>
          <div className="mt-4 space-y-1">
            <h4 className="text-3xl font-serif text-brand-primary">{pendingCheckins.length}</h4>
            <p className="text-xs text-brand-secondary font-medium">Pending Check-in requests</p>
          </div>
          <div className="mt-4 pt-4 border-t border-brand-border flex items-center justify-between text-[11px] text-brand-secondary font-semibold">
            <span>Review checklist</span>
            <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        {/* Metric 3: Support Tickets */}
        <div 
          onClick={() => onNavigateToTab('housekeeping')}
          className="bg-white p-6 rounded-2xl border border-natural-border hover:border-natural-orange shadow-xs hover:shadow-lg hover:shadow-natural-orange/5 cursor-pointer transition-all duration-300 ease-in-out hover:-translate-y-1 group"
        >
          <div className="flex justify-between items-start">
            <div className="p-3 rounded-xl bg-brand-surface text-brand-stone group-hover:bg-[#E5E0D8] transition-colors border border-brand-border">
              <Wrench className="h-5 w-5" />
            </div>
            {openTickets.length > 0 ? (
              <span className="text-[10px] bg-rose-50 text-rose-700 border border-rose-100 px-2 py-0.5 rounded-full font-bold flex items-center gap-1 animate-pulse">
                <ShieldAlert className="h-3 w-3" /> Urgent
              </span>
            ) : (
              <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full font-bold">All Clear</span>
            )}
          </div>
          <div className="mt-4 space-y-1">
            <h4 className="text-3xl font-serif text-brand-primary">{openTickets.length}</h4>
            <p className="text-xs text-brand-secondary font-medium">Open maintenance tickets</p>
          </div>
          <div className="mt-4 pt-4 border-t border-brand-border flex items-center justify-between text-[11px] text-brand-primary font-semibold">
            <span>Dispatch engineer</span>
            <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        {/* Metric 4: Add-on Requests */}
        <div 
          onClick={() => onNavigateToTab('addons')}
          className="bg-white p-6 rounded-2xl border border-natural-border hover:border-natural-orange shadow-xs hover:shadow-lg hover:shadow-natural-orange/5 cursor-pointer transition-all duration-300 ease-in-out hover:-translate-y-1 group"
        >
          <div className="flex justify-between items-start">
            <div className="p-3 rounded-xl bg-brand-surface text-brand-primary group-hover:bg-[#E5E0D8] transition-colors border border-brand-border">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="text-[10px] bg-brand-surface text-brand-secondary px-2 py-0.5 rounded-full font-bold border border-brand-border">Upsells</span>
          </div>
          <div className="mt-4 space-y-1">
            <h4 className="text-3xl font-serif text-brand-primary">{pendingAddOns.length}</h4>
            <p className="text-xs text-brand-secondary font-medium">Pending service requests</p>
          </div>
          <div className="mt-4 pt-4 border-t border-brand-border flex items-center justify-between text-[11px] text-brand-primary font-semibold">
            <span>Approve services</span>
            <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>
      </div>

      {/* Main Section Grid: Occupancy Profile & Recent Activity Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left Column: Occupancy Breakdown & Quick Stats */}
        <div className="lg:col-span-1 space-y-6">
          {(FEATURES.pmsOccupancyControls || FEATURES.financialMetrics) && (
            <div className="bg-white p-6 rounded-2xl border border-brand-border shadow-xs">
              <h4 className="font-bold text-brand-dark text-sm mb-4 font-serif">Portfolio Analytics</h4>
              
              {/* Occupancy Radial Indicator */}
              {FEATURES.pmsOccupancyControls && (
                <div className="flex flex-col items-center justify-center p-4 bg-brand-surface border border-brand-border rounded-xl mb-6">
                  <div className="relative flex items-center justify-center">
                    {/* Simulated circle with simple ring styling */}
                    <svg className="w-32 h-32 transform -rotate-90">
                      <circle cx="64" cy="64" r="50" strokeWidth="8" stroke="#E5E0D8" fill="transparent" />
                      <circle 
                        cx="64" 
                        cy="64" 
                        r="50" 
                        strokeWidth="8" 
                        stroke="#5A5A40" 
                        fill="transparent" 
                        strokeDasharray="314"
                        strokeDashoffset={314 - (314 * occupancyPercentage) / 100}
                        className="transition-all duration-1000 ease-out"
                      />
                    </svg>
                    <div className="absolute flex flex-col items-center">
                      <span className="text-2xl font-extrabold text-brand-dark font-mono">{occupancyPercentage}%</span>
                      <span className="text-[10px] font-bold text-brand-stone uppercase tracking-wider">Occupancy</span>
                    </div>
                  </div>
                  <p className="text-xs text-brand-secondary font-medium mt-4 text-center">
                    {occupiedRooms} of {totalRooms} rooms allocated. 
                  </p>
                </div>
              )}

              {/* Real-time Property Type Utilization Visualizer */}
              {FEATURES.pmsOccupancyControls && (
                <div className="mb-6 space-y-3.5 border-t border-brand-border/60 pt-5">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-bold text-brand-stone uppercase tracking-wider">Utilization by Category</span>
                    <span className="inline-flex items-center space-x-1 text-[10px] text-natural-orange font-bold font-mono">
                      <span className="h-1.5 w-1.5 rounded-full bg-natural-orange animate-pulse" />
                      <span>Real-time</span>
                    </span>
                  </div>
                  
                  <div className="space-y-3">
                    {occupancyByType.map((type) => (
                      <div 
                        key={type.id} 
                        className="space-y-1.5 bg-brand-bg p-2.5 rounded-xl border border-brand-border hover:border-natural-orange/30 transition-all duration-300 ease-in-out group"
                      >
                        <div className="flex justify-between items-center text-xs">
                          <span className="font-semibold text-brand-dark group-hover:text-natural-orange transition-colors">{type.name}</span>
                          <span className="font-bold text-brand-stone font-mono text-[11px]">
                            {type.occupied} <span className="text-brand-secondary/70 font-normal">/ {type.capacity}</span> <span className="text-[10px] text-brand-primary px-1 bg-brand-surface rounded font-bold">{type.percentage}%</span>
                          </span>
                        </div>
                        {/* Progress Bar with modern sleekness */}
                        <div className="w-full bg-brand-surface rounded-full h-1.5 overflow-hidden relative border border-brand-border/40">
                          <div 
                            className={`h-full rounded-full transition-all duration-1000 ease-out ${
                              type.id === 'small_studio' ? 'bg-natural-olive' : 
                              type.id === 'standard_studio' ? 'bg-emerald-600' : 
                              type.id === 'large_studio' ? 'bg-amber-600' : 
                              type.id === '1br_suite' ? 'bg-natural-orange' : 'bg-purple-600'
                            }`}
                            style={{ width: `${type.percentage}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick Financial Overview mini panel */}
              {FEATURES.financialMetrics && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-2.5 rounded-lg border border-brand-border text-xs">
                    <span className="text-brand-secondary font-medium">Contracted Monthly Rent</span>
                    <span className="font-bold text-brand-dark font-mono">€{totalRent.toLocaleString('en-IE', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-lg border border-brand-border text-xs">
                    <span className="text-brand-secondary font-medium">Add-on Contract Revenue</span>
                    <span className="font-bold text-brand-primary font-mono">+€{totalAddonRevenue.toLocaleString('en-IE', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-brand-surface text-xs border border-brand-border text-brand-dark">
                    <span className="font-semibold">Gross Run-Rate</span>
                    <span className="font-extrabold text-brand-primary font-mono">€{(totalRent + totalAddonRevenue).toLocaleString('en-IE', { minimumFractionDigits: 2 })} /mo</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Replacement for Financial Dashboard: Staff Verification Checklist Overview Widget */}
          {!FEATURES.financialMetrics && (
            <div className="bg-white p-6 rounded-2xl border border-brand-border shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="p-1.5 bg-emerald-50 text-emerald-800 rounded-lg border border-emerald-200">
                    <ClipboardCheck className="h-4 w-4" />
                  </div>
                  <h4 className="font-bold text-brand-dark text-sm font-serif">Staff Verification Overview</h4>
                  <HelpTooltip
                    title="Staff Verification Checklist"
                    description="Tracks manual sign-off for rent, deposit, setup fee, handover inspection, and departure clearance. Open the Matrix to approve items or extend leases."
                    docId="staff-verification"
                    context="staff"
                  />
                </div>
                <Link
                  href="/dashboard/verification"
                  className="text-[11px] font-bold text-brand-primary hover:underline flex items-center space-x-1"
                >
                  <span>Open Matrix</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              <p className="text-[11px] text-brand-secondary font-medium leading-relaxed">
                Operational check-in &amp; move-out clearances verified by staff against PMS &amp; bank statements. Zero automatic financial calculations.
              </p>

              {/* Verification KPI metrics */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 bg-brand-surface rounded-xl border border-brand-border space-y-0.5">
                  <span className="text-[10px] text-brand-stone font-bold uppercase">Rent Verified</span>
                  <p className="text-base font-serif font-bold text-brand-dark">
                    {tenants.filter(t => t.verificationChecklist?.rentReceived?.status === 'Approved').length} <span className="text-xs font-normal text-brand-stone font-sans">/ {tenants.length}</span>
                  </p>
                </div>
                <div className="p-2.5 bg-brand-surface rounded-xl border border-brand-border space-y-0.5">
                  <span className="text-[10px] text-brand-stone font-bold uppercase">Deposit Verified</span>
                  <p className="text-base font-serif font-bold text-brand-dark">
                    {tenants.filter(t => t.verificationChecklist?.securityDeposit?.status === 'Approved' && t.depositStatus === 'Paid').length} <span className="text-xs font-normal text-brand-stone font-sans">/ {tenants.length}</span>
                  </p>
                </div>
                <div className="p-2.5 bg-brand-surface rounded-xl border border-brand-border space-y-0.5">
                  <span className="text-[10px] text-brand-stone font-bold uppercase">One-Time Admin Fee</span>
                  <p className="text-base font-serif font-bold text-brand-dark">
                    {tenants.filter(t => t.verificationChecklist?.adminFee?.status === 'Approved').length} <span className="text-xs font-normal text-brand-stone font-sans">/ {tenants.length}</span>
                  </p>
                </div>
                <div className="p-2.5 bg-brand-surface rounded-xl border border-brand-border space-y-0.5">
                  <span className="text-[10px] text-brand-stone font-bold uppercase">Departures</span>
                  <p className="text-base font-serif font-bold text-brand-dark">
                    {tenants.filter(t => t.verificationChecklist?.finalDeparture?.status === 'Approved').length}
                  </p>
                </div>
              </div>

              {/* Action Link button */}
              <Link
                href="/dashboard/verification"
                className="w-full py-2.5 bg-brand-surface hover:bg-brand-bg text-brand-primary text-xs font-bold rounded-xl border border-brand-border flex items-center justify-center space-x-1.5 transition-colors"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                <span>Review Full Verification Checklist</span>
              </Link>
            </div>
          )}

          {/* Quick Admin Policy Tips card */}
          <div className="bg-gradient-to-br from-[#5A5A40] to-[#3C3C2A] text-emerald-100 p-6 rounded-2xl border border-[#4A4A33] shadow-xs relative overflow-hidden">
            <div className="absolute right-0 bottom-0 translate-x-4 translate-y-4 opacity-10">
              <ShieldAlert className="h-32 w-32 text-white" />
            </div>
            <h5 className="font-bold text-white text-xs uppercase tracking-wider mb-2 font-serif">Key Policy Reminders</h5>
            <div className="space-y-3 text-xs leading-relaxed text-[#E5E0D8]/90">
              <p>
                <strong className="text-white">One-Time Admin Fee:</strong> Enforce one-time <strong className="text-white">€90.00</strong> on move-in invoices.
              </p>
              <p>
                <strong className="text-white">Notice Rule:</strong> All housekeepings need <strong className="text-white">24-48 hours</strong> notice. Double-check timestamp of requests.
              </p>
              <p>
                <strong className="text-white">Deposit Rule:</strong> 1.5 months for stays &lt;6mo. 2 months for stays &gt;=6mo. Automatically set in contract extension drawer.
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Activity Feed (Span 2) */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-2xl border border-brand-border p-6 shadow-xs h-full flex flex-col">
            <div className="flex items-center justify-between mb-6">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-brand-dark text-sm font-serif">System Activity Feed</h4>
                  <HelpTooltip
                    title="Live Activity Stream"
                    description="Chronological operational log of bookings, extensions, invoices, and ticket actions across residents and staff."
                    docId="staff-overview"
                    context="staff"
                  />
                </div>
                <p className="text-[11px] text-brand-secondary font-medium">Real-time action log of tenants and staff</p>
              </div>
              <span className="text-[10px] font-bold text-brand-primary bg-brand-surface border border-brand-border px-2.5 py-1 rounded-md">Live Stream Active</span>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto max-h-[380px] pr-2">
              {activityLogs
                .filter((log) => !(log.details || '').startsWith('DSG § 50 audit:'))
                .map((log) => (
                <div 
                  key={log.id} 
                  className="flex items-start space-x-3.5 p-3 rounded-xl bg-natural-cream/40 border border-natural-border hover:bg-natural-stone/50 hover:border-natural-orange/30 transition-all duration-300 ease-in-out animate-[fadeIn_0.6s_cubic-bezier(0.16,1,0.3,1)_both]"
                >
                  <div className={`p-2 rounded-lg border shrink-0 ${getActivityColorClass(log.type)}`}>
                    {getActivityIcon(log.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <p className="text-xs font-semibold text-brand-dark">{log.action}</p>
                      <span className="text-[10px] text-brand-stone font-mono font-medium">
                        {new Date(log.timestamp).toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-[11px] text-brand-secondary font-medium">{log.details}</p>
                    <div className="flex items-center space-x-2 mt-1">
                      <span className="text-[10px] text-brand-stone font-medium">Triggered by:</span>
                      <span className="text-[10px] bg-brand-surface text-brand-primary border border-brand-border font-semibold px-1.5 py-0.5 rounded font-mono">
                        {log.user}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 pt-4 border-t border-brand-border flex justify-end">
              <button 
                onClick={() => onNavigateToTab('tenants')} 
                className="text-xs font-bold text-brand-secondary hover:text-brand-primary flex items-center space-x-1"
              >
                <span>Audit lease directory</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
}
