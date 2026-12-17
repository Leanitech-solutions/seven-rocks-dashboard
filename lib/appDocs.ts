export type DocAudience = 'all' | 'resident' | 'staff';

export type DocPortalContext = 'staff' | 'resident' | 'public';

export interface AppDocSection {
  id: string;
  audience: DocAudience;
  category: string;
  title: string;
  shortSummary: string;
  roles: string[];
  locationLabel: string;
  staffHref?: string;
  residentHref?: string;
  steps: string[];
  notes: string[];
}

export const APP_DOC_SECTIONS: AppDocSection[] = [
  {
    id: 'getting-started-login',
    audience: 'all',
    category: 'Getting Started',
    title: 'Portal Login, Registration & Password Recovery',
    shortSummary:
      'Sign in as a resident or staff member, submit a new resident application, activate an invitation link, or recover a forgotten password.',
    roles: ['Residents', 'Staff & Admins', 'New Applicants'],
    locationLabel: 'Resident Login (/), Staff Login (/staff-login), Onboarding (/onboard), Password Reset (/reset-password)',
    residentHref: '/',
    staffHref: '/staff-login',
    steps: [
      'Residents sign in on the Resident Portal Login page (/) using email/password or "Continue with Google" to open /portal.',
      'Staff and Admins sign in exclusively on the dedicated Staff Portal Login page (/staff-login) with their staff email and password to launch /dashboard.',
      'New resident applicants without credentials click "New Resident? Sign Up & Apply Online" on / and can click "Sign up with Google (no password needed)" (or Continue with Google) to verify and pre-fill their Name and Email without setting a password, then complete the stay details.',
      'Users who received an onboarding email link should open /onboard?token=... to set a password meeting the platform password policy.',
      'If you forget your password, click "Forgot Password?" on either / or /staff-login, enter your registered email under "Password Recovery", and use the emailed reset link at /reset-password?token=....',
    ],
    notes: [
      'Google OAuth2 is available exclusively for the Resident Portal (Sign-Up and returning Google resident sign-in); Staff and Admin accounts always sign in with email and password on /staff-login.',
      'Visiting /dashboard/* without an active staff session redirects automatically to /staff-login.',
      'If an account already has an active session in the browser, visiting / redirects residents to /portal and staff to /dashboard; visiting /staff-login while signed in as staff redirects to /dashboard.',
      'Passwords must meet the complexity rules validated on both /onboard and /reset-password.',
    ],
  },
  {
    id: 'roles-and-access',
    audience: 'all',
    category: 'Getting Started',
    title: 'Account Roles & Department Permissions',
    shortSummary:
      'Understand how access differs across Resident, Limited Staff, Operations, Finance, Department Admin, and Super Admin accounts.',
    roles: ['Super Admin', 'Operations', 'Finance', 'Admin', 'Staff', 'Resident'],
    locationLabel: 'Enforced across /portal and /dashboard/*',
    staffHref: '/dashboard',
    residentHref: '/portal',
    steps: [
      'Residents (role: tenant) only access /portal and see either the 4-Step Onboarding Journey (while Pending) or the full Resident Portal (once Checked-In).',
      'Super Admins (super_admin) have unrestricted access to all dashboard sections including Billing & Invoices, Staff & Admins, and Settings & Policies.',
      'Operations accounts (operations or department operations) manage Residents, Notifications, Add-on Services, Housekeeping & Tickets, Staff Verification, Document Generator, Staff & Admins, and Settings—excluding Billing & Invoices unless Finance/Billing is also granted.',
      'Finance accounts (finance or finance/billing department) access Overview, Billing & Invoices, Document Generator, Staff Verification, and Staff & Admins.',
      'Limited Staff accounts (staff) only see Overview Dashboard, Add-on Services, Housekeeping & Tickets, and Usage Guide & Docs.',
      'Custom Admin accounts (admin) only access routes matching their assigned department permissions (e.g., tenants, notifications, addons, housekeeping/maintenance, billing/finance, operations).',
    ],
    notes: [
      'All staff roles always retain access to the Overview Dashboard (/dashboard) and App Usage Documentation (/dashboard/docs).',
      'Access controls are enforced server-side in middleware as well as hidden in the Sidebar navigation.',
    ],
  },
  {
    id: 'resident-onboarding-journey',
    audience: 'resident',
    category: 'Resident Portal',
    title: '4-Step Onboarding Journey & Step 2 ID Upload',
    shortSummary:
      'Track your move-in progress while Pending, upload your passport or government ID under the 48-hour GDPR erasure policy, and unlock the full portal at check-in.',
    roles: ['Pending Resident'],
    locationLabel: 'Resident Portal (/portal) -> Pending Onboarding View',
    residentHref: '/portal',
    steps: [
      'Step 1 — Apply Online: Marked Completed automatically once your application credentials are registered in the system.',
      'Step 2 — Identity & PII Review: Click "Upload ID / Passport" to attach a clear PDF, JPG, PNG, or WEBP scan (up to 25 MB). Once uploaded, the badge shows "Under Review" with the remaining countdown in the 48-hour erasure window.',
      'Step 3 — Unit Assignment: Operations allocates your specific building and suite/room number after reviewing your onboarding file.',
      'Step 4 — Check-in Verification: Front desk completes final check-in clearance (or escrow settlement when billing is enabled) to switch your account to Checked-In and unlock all Resident Portal tabs.',
    ],
    notes: [
      'All uploaded identity/passport files are automatically scheduled for erasure within 48 hours of upload (or upon staff marking the document reviewed) in compliance with Austrian GDPR/DSG policy.',
      'While awaiting check-in, you can already preview the Seven Rocks Add-on Services catalog and Terms & Policies sections at the bottom of the onboarding page.',
    ],
  },
  {
    id: 'resident-overview',
    audience: 'resident',
    category: 'Resident Portal',
    title: 'Resident Dashboard Overview, Stay Extensions & Documents',
    shortSummary:
      'View your check-in and contract end dates, request a stay extension or early departure, inspect active add-ons, and preview lease and inventory records.',
    roles: ['Checked-In Resident'],
    locationLabel: 'Resident Portal (/portal) -> Dashboard Tab',
    residentHref: '/portal',
    steps: [
      'Check the hero header to confirm your building, Checked-In Date, and current Contract End date.',
      'Review "Resident Lease Details" for monthly base rent, lease length, escrow deposit status, and co-occupancy surcharge information.',
      'Use "Stay Extension Request" to submit a proposed extension duration and optional notes. If a request is already queued, a "Stay Extension Request Pending" badge appears while management reviews it.',
      'When needed, submit an "Early Departure Request" from the dashboard actions to notify operations of a planned early move-out date.',
      'Inspect "Your Signed Lease Agreement & Documents", "Active Add-on Services", "Property Handover & Suite Inventory", and recent "Seven Rocks Announcements" directly from the Overview cards.',
    ],
    notes: [
      'Once staff approve a stay extension in the Staff Dashboard or Staff Verification Checklist, your Contract End date, lease length, and stay history update automatically on your Resident Overview.',
      'If a staff member uploaded your ID copy on your behalf, the document card displays either the review window or a "PII Record Securely Wiped" notice once the 48-hour GDPR purge completes.',
    ],
  },
  {
    id: 'resident-addons',
    audience: 'resident',
    category: 'Resident Portal',
    title: 'Add-on Services Directory & Requests',
    shortSummary:
      'Browse optional living packages, mobility rentals, and equipment kits, submit service requests, and monitor approval and billing status.',
    roles: ['Checked-In Resident'],
    locationLabel: 'Resident Portal (/portal) -> Add-ons Tab',
    residentHref: '/portal',
    steps: [
      'Open the "Add-ons" tab in the top navigation bar.',
      'Filter the "Seven Rocks Add-on Services Directory" by category: All Services, Fitness & Wellness, Equipment Kits, Bike & Mobility, Utilities & Laundry, or Specialty / Others.',
      'Select any active service package and submit a request (choosing duration or billing preference where applicable).',
      'Track requested services in your request history card until operations approves and activates them.',
    ],
    notes: [
      'Subscription Activation Window: Newly requested add-on services or packages require 24 hours to 48 hours for operational activation.',
      'Approved recurring services appear in your active add-on subscriptions list and are reflected in billing records.',
    ],
  },
  {
    id: 'resident-housekeeping',
    audience: 'resident',
    category: 'Resident Portal',
    title: 'Booking & Tracking Housekeeping Services',
    shortSummary:
      'Schedule single-use, bi-monthly, or monthly suite cleanings and observe the 24–48 hour advance booking notice window.',
    roles: ['Checked-In Resident'],
    locationLabel: 'Resident Portal (/portal) -> Housekeeping Tab',
    residentHref: '/portal',
    steps: [
      'Navigate to the "Housekeeping" tab and locate the "Book Professional Clean" form.',
      'Select the desired Frequency ("Single Use", "Bi-Monthly", or "Monthly"), choose a preferred service date, and include any room instructions.',
      'Submit the booking request to add it to your scheduled housekeeping list.',
      'Review upcoming or past cleanings and check their status (Pending, Scheduled, In Progress, Completed, or Cancelled) alongside the form.',
    ],
    notes: [
      'Advance Notice Rule: Requests made with less than 24–48 hours notice may be flagged by the operations team or require a 24–48 hour activation window.',
    ],
  },
  {
    id: 'resident-invoices',
    audience: 'resident',
    category: 'Resident Portal',
    title: 'Rent Invoices Ledger & Front Desk Settlement',
    shortSummary:
      'Inspect monthly rent, VAT (10%), and service surcharges, print/view itemized PDF invoices, and request front desk settlement.',
    roles: ['Checked-In Resident'],
    locationLabel: 'Resident Portal (/portal) -> Invoices Tab (when resident billing is enabled)',
    residentHref: '/portal',
    steps: [
      'Open the "Invoices" tab (visible when resident billing is active for your portal) to review "Total Surcharges Outstanding".',
      'Browse the "Rent Invoices Ledger" for issue dates, due dates, itemized rent/deposit/service lines, 10% residential VAT, total due, and payment status.',
      'Open any invoice row to view the full printable invoice summary and Seven Rocks bank details.',
      'To pay at reception by Cash, Card, or Bank verification, trigger a front desk settlement request; status changes to "Desk Payment Requested" until finance/front desk confirms payment.',
    ],
    notes: [
      'Depending on active portal configuration (resident billing flag), billing ledgers may be managed exclusively by the reception & finance team rather than exposed inside the resident navigation bar.',
    ],
  },
  {
    id: 'resident-support-gdpr',
    audience: 'resident',
    category: 'Resident Portal',
    title: 'Support Tickets, Terms & GDPR Data Export / Retention',
    shortSummary:
      'Submit categorized maintenance or account tickets, search community guidelines, download your personal data (GDPR Art. 15/20), and manage post-checkout retention.',
    roles: ['Checked-In Resident', 'Checked-Out Resident'],
    locationLabel: 'Resident Portal (/portal) -> Support Tickets & Terms & Policies Tabs, Retention (/retention)',
    residentHref: '/portal',
    steps: [
      'In "Support Tickets", fill out "Open Support Ticket" by choosing a Category (Plumbing, Electrical, Heating, Internet/Wi-Fi, Appliance, Key/Access, Payment/Billing, Cleaning, Pests, Noise, Lease/Extension, Check-out, or Other), setting Priority, and describing the issue.',
      'Monitor staff progress on open tickets as they move from Open to In Progress and Resolved.',
      'In "Terms & Policies", use "Search Guidelines" or category filters to read community conduct, deposit, and house rules.',
      'Click "Download My Data (GDPR Art. 15/20)" (available in Resident Lease Details or Terms & Policies) to export a machine-readable JSON copy of your profile, tickets, invoices, and history.',
      'After check-out, use the secure /retention link provided by staff to review your scheduled deletion date and choose between the 30-day or 90-day post-checkout retention window.',
    ],
    notes: [
      'Statutory tax/accounting invoices remain archived for 7 years under Austrian BAO § 132 even after personal operational logs and uploaded identity files are purged or anonymized.',
    ],
  },
  {
    id: 'staff-overview',
    audience: 'staff',
    category: 'Staff Operations',
    title: 'Staff Overview Dashboard, Search, Policies Drawer & CSV Exports',
    shortSummary:
      'Monitor live resident occupancy KPIs, verification completion, activity logs, global header search, Policies & FAQ quick drawer, and timeline CSV exports.',
    roles: ['All Staff Roles'],
    locationLabel: 'Staff Dashboard (/dashboard)',
    staffHref: '/dashboard',
    steps: [
      'Inspect top KPI summary cards showing Active Checked-In residents, Pending check-ins/allocations, Open maintenance tickets, and Pending Add-on requests.',
      'Check "Staff Verification Overview" and "Key Policy Reminders" to prioritize onboarding clearances and policy locks.',
      'Review the real-time "System Activity Feed" for recent bookings, approvals, and status updates.',
      'Use the top Header Search bar to filter tables across dashboard views, "Export CSV" to download Monthly, Custom-Range, or All-Time CSV datasets, or "Policies & FAQ" to open the quick summary drawer.',
    ],
    notes: [
      'The CSV Export Center and Policies & FAQ slide-over drawer are accessible from the top Header bar on every /dashboard page.',
    ],
  },
  {
    id: 'staff-tenants',
    audience: 'staff',
    category: 'Staff Operations',
    title: 'Resident Directory, Stay Extension Requests & Suite Inventory',
    shortSummary:
      'Filter residents by stay status or check-in/out calendar dates, approve resident stay extension requests, allocate pending units, manage documents, and sign handover inventories.',
    roles: ['Super Admin', 'Operations', 'Tenants Dept Admin'],
    locationLabel: 'Staff Dashboard -> Tenants (/dashboard/tenants)',
    staffHref: '/dashboard/tenants',
    steps: [
      'At the top of Tenants, check the "Stay Extension Requests" queue (when open requests exist) to Approve (syncing dates/stay history) or Decline with a reason.',
      'Use status pills (All, Checked-In, Pending, Ended Leases, Checked-Out), the "Check-In & Check-Out Calendar Filter", or "Multi-Column Sort Manager" to narrow down residents.',
      'Click any resident row to expand their full profile drawer: "Resident Profile", "Uploaded Documents" / "Document & Contract Vault", "Stay & Extension History", "Active Add-on Subscriptions", "Handover & Suite Inventory Manager", "Invoice History", and "Support Tickets".',
      'For Pending applicants, complete "Pending Suite Allocation" by assigning Building and Suite/Room number before final check-in.',
      'In the Document Vault, review or upload lease contracts or resident ID scans (ID files auto-wipe after 48h of upload).',
    ],
    notes: [
      'Direct Lease Changes Restricted: Direct lease term editing is locked inside the Tenants directory. To directly modify or extend a resident lease/checkout period without a resident request, use Staff Verification (/dashboard/verification) or Document Generator (/dashboard/documents).',
    ],
  },
  {
    id: 'staff-verification',
    audience: 'staff',
    category: 'Staff Operations',
    title: 'Staff Verification Checklist, Direct Lease Extensions & GDPR TTL Purge',
    shortSummary:
      'Approve the 5 onboarding & departure checkpoints, directly extend lease terms and checkout dates, check out departing residents with 30/90d retention, and run TTL data purges.',
    roles: ['Super Admin', 'Operations', 'Finance', 'Tenants Dept Admin'],
    locationLabel: 'Staff Dashboard -> Staff Verification (/dashboard/verification)',
    staffHref: '/dashboard/verification',
    steps: [
      'Filter the Verification Matrix by "All", "Needs Action", "Fully Approved", "Checked-In", "Pending Check-In", or "Checked-Out".',
      'Verify each resident across the 5 checkpoints: Rent Received, Security Deposit, Admin Setup Fee, Handover Inspected, and Departure Clearance. Approvals record reviewer name and timestamp.',
      'To extend a resident lease directly, click the extend/edit lease action on the row to open "Resident Lease Extension", adjust duration, monthly/total rent, recalculated end date, or deposit, and save. Both the lease dates and Stay History update cleanly.',
      'To process a departure, click Check Out to open "Resident Departure & Check-Out", pick the resident retention policy (30 days or 90 days), confirm departure, and share/copy the /retention link if needed.',
      'Click "Run TTL Purge" in the toolbar to immediately execute scheduled GDPR deletion/anonymization for checked-out residents whose retention TTL has expired.',
    ],
    notes: [
      'Zero-Calculation Verification Policy: Staff Verification enforces manual confirmation against external banking or PMS records rather than performing automated payment charges.',
      'Always use Staff Verification (or Document Generator) to extend a resident checkout period directly.',
    ],
  },
  {
    id: 'staff-housekeeping-tickets',
    audience: 'staff',
    category: 'Staff Operations',
    title: 'Housekeeping Schedule & Kanban Maintenance Tickets',
    shortSummary:
      'Switch between Housekeeping List and interactive Calendar views, monitor 24–48h notice compliance, assign staff to work orders, and manage tickets in Kanban lanes or analytics charts.',
    roles: ['Super Admin', 'Operations', 'Staff', 'Housekeeping/Maintenance Admin'],
    locationLabel: 'Staff Dashboard -> Housekeeping & Tickets (/dashboard/housekeeping)',
    staffHref: '/dashboard/housekeeping',
    steps: [
      'On the "Housekeeping Schedule" sub-tab, toggle between "List View" and "Calendar View" (showing Busy days and clickable daily tasks).',
      'Click "Book Cleaning Service" to schedule a suite clean directly on behalf of a resident, or edit/update existing cleaning statuses (Pending, Scheduled, In Progress, Completed, Cancelled) and notice checks (24–48h Rule).',
      'Switch to the "Maintenance Tickets Board" sub-tab to manage incidents across Kanban lanes ("Unassigned / Open", "Active Progress", "Resolved logs") or view the "Status Dashboard" and "Unresolved Incident Visualizer".',
      'Click "New Ticket" to log an internal issue, assign tickets to staff members, and track resolution notes.',
    ],
    notes: [
      'Both Housekeeping Schedules and Support Tickets support filtered timeline CSV exports directly from the header action bar.',
    ],
  },
  {
    id: 'staff-addons',
    audience: 'staff',
    category: 'Staff Operations',
    title: 'Add-on Requests Approval & Service Catalog Management',
    shortSummary:
      'Approve or reject incoming resident add-on requests and create, pause, activate, edit, or delete services in the catalog directory.',
    roles: ['Super Admin', 'Operations', 'Staff', 'Addons Dept Admin'],
    locationLabel: 'Staff Dashboard -> Add-on Services (/dashboard/addons)',
    staffHref: '/dashboard/addons',
    steps: [
      'In the "Incoming Services Request Queue", switch between Pending, Approved, Rejected, and All tabs.',
      'Review resident room, requested service, and billing notes, then Approve or Reject the request. Approvals update resident records automatically.',
      'Scroll to "Seven Rocks Add-on Services Directory" and filter by category tabs to inspect rates and billing cycles (one-time or recurring).',
      'Click "Add New Service" to create a catalog item, or use Pause / Activate, Edit, and Delete controls on individual cards to manage what residents see in their portal.',
    ],
    notes: [
      'Pausing a catalog item hides it from the resident ordering catalog without deleting historical bookings or invoices.',
    ],
  },
  {
    id: 'staff-billing',
    audience: 'staff',
    category: 'Billing & Compliance',
    title: 'Financials, Invoicing, Due-Date Monitor & Desk Settlements',
    shortSummary:
      'Track collected online/desk revenue, raise manual or monthly invoices, inspect the 15s automated due-date monitor, settle Desk Payment Requests, and email invoices.',
    roles: ['Super Admin', 'Finance', 'Billing/Finance Dept Admin'],
    locationLabel: 'Staff Dashboard -> Billing & Invoices (/dashboard/billing)',
    staffHref: '/dashboard/billing',
    steps: [
      'Review top KPI cards for Total Revenue Collected (Online vs Paid at Desk) and Total Active Receivables.',
      'Monitor the "Automated Due-Date Monitor System" (polls every 15s) and click "Auto-Send Reminders to All" or "Auto-Send Reminder" on an individual invoice nearing due date.',
      'Filter the ledger by All, Generated, Desk Requested, Paid, Pending, or Overdue, and hold Shift while clicking column headers (or click "Sort") for multi-column sorting.',
      'Use "Raise Manual Invoice" or "Upload Monthly Rental Invoice" to add statements, or click "Document Generator" to generate PDF-standard official invoices.',
      'Select any invoice to inspect line items + VAT, click "Send Invoice to Tenant" to dispatch via email, or—for "Desk Payment Requested" rows—click "Settle Payment at Desk" to log Cash/Card/Bank method and paper-trail reference.',
    ],
    notes: [
      'Completed desk settlements are permanently archived in the "Desk Settlement Log" below the invoice table.',
      'Billing routes require Finance or Super Admin privileges (Operations roles without Finance permission do not see Billing).',
    ],
  },
  {
    id: 'staff-documents',
    audience: 'staff',
    category: 'Billing & Compliance',
    title: 'Internal Document Generator (Official Invoices & Extension Addendums)',
    shortSummary:
      'Produce official PDF-ready invoices and contract extension addendums using approved company templates, preview them live, print/download PDFs, and send to residents.',
    roles: ['Super Admin', 'Operations', 'Finance', 'Tenants/Addons Dept Admin'],
    locationLabel: 'Staff Dashboard -> Document Generator (/dashboard/documents)',
    staffHref: '/dashboard/documents',
    steps: [
      'Choose between "Official Invoice Generator" (Finance/Super Admin) and "Contract Extension Addendum".',
      'Select the target resident, verify company & legal details on the live right-hand document preview, and enter line items, dates, rent adjustments, VAT rates, or addendum terms.',
      'Review the auto-calculated totals and official template badge ("PDF Standard").',
      'Print/Download the formatted PDF or submit & save the generated record so it attaches cleanly to Billing or the Resident Stay History and notifies the tenant.',
    ],
    notes: [
      'Only Finance-authorized accounts can switch into Official Invoice Generator mode; Operations and Tenants admins see the Contract Extension Addendum mode.',
    ],
  },
  {
    id: 'staff-notifications',
    audience: 'staff',
    category: 'Staff Operations',
    title: 'Notification Center & Cloud Storage Audit',
    shortSummary:
      'Broadcast portal alerts and emails to all residents, specific buildings, individuals, or bulk selections, and audit database/email/cloud storage footprint.',
    roles: ['Super Admin', 'Operations', 'Notifications Dept Admin'],
    locationLabel: 'Staff Dashboard -> Notification Center (/dashboard/notifications)',
    staffHref: '/dashboard/notifications',
    steps: [
      'On the "Email Broadcast Center" tab, choose your recipient audience (All Tenants, Specific Building, Specific Tenant, or Bulk Tenants checklist).',
      'Optionally select a "Quick Message Template", enter a Notification Title and Message Body, then click "Dispatch Notification & Email".',
      'Monitor past announcements and delivery status under "Dispatched Email Broadcast History".',
      'Switch to "Cloud Storage & Email Audit" to review Neon Postgres database size, table record counts, Cloudinary document storage health, and SMTP delivery posture.',
    ],
    notes: [
      'If SMTP credentials are unavailable or email delivery warns, the in-app portal notification still saves and warns the sender in the dispatch toast.',
    ],
  },
  {
    id: 'staff-admins',
    audience: 'staff',
    category: 'Staff Operations',
    title: 'Staff & Admin Accounts, Departments & Task Assignment',
    shortSummary:
      'Filter the internal team directory, invite new staff members with role and department permissions, toggle account access, and assign operational tasks.',
    roles: ['Super Admin', 'Operations', 'Finance'],
    locationLabel: 'Staff Dashboard -> Staff & Admins (/dashboard/admins)',
    staffHref: '/dashboard/admins',
    steps: [
      'Filter team members across "All Team", "Staff", and "Admins & Finance" tabs.',
      'Super Admins can invite or create new staff/admin accounts via onboarding links, choosing a role (super_admin, operations, finance, admin, or staff) and explicit department permissions.',
      'Edit role/department grants or deactivate/reactivate existing staff profiles from row actions.',
      'Super Admins can click "Assign Task to Staff" to allocate operational follow-ups and view open task counts next to each team member.',
    ],
    notes: [
      'Newly invited team members complete setup securely via the tokenized /onboard link rather than receiving plaintext passwords in email.',
    ],
  },
  {
    id: 'staff-settings',
    audience: 'staff',
    category: 'Billing & Compliance',
    title: 'Property Settings, Operational Rule Locks & Policy CMS',
    shortSummary:
      'Configure long-stay 6M–1Y lease locks, housekeeping 24–48h notice enforcement, pricing tiers, mandatory GDPR/DSG rules, and resident/staff Policy FAQs.',
    roles: ['Super Admin', 'Operations'],
    locationLabel: 'Staff Dashboard -> Settings & Policies (/dashboard/settings)',
    staffHref: '/dashboard/settings',
    steps: [
      'Under "Property Operations Rule Locking", toggle "Enforce Long-Stay Focus Lock (6M - 1Y)" to restrict short sub-6-month lease creation in templates, and "Enforce Housekeeping 24-48h Advance Window Notice" to flag late cleaning bookings.',
      'Review the two "Mandatory Active" compliance cards covering Austrian GDPR/DSG Check-Out Erasure & Anonymization (preserving 7-year BAO § 132 invoices) and § 50 DSG Audit Logging.',
      'Update configurable service pricing tiers (such as housekeeping frequencies and co-occupancy surcharge).',
      'Use the Policy FAQ CMS manager to add, edit, or remove guidelines for either "resident" (visible on Resident Portal) or "staff" (visible in Header Policies & FAQ drawer) audiences.',
    ],
    notes: [
      'Mandatory Austrian GDPR/DSG erasure and § 50 DSG audit locks remain permanently active and cannot be disabled from Settings.',
    ],
  },
];

export type DocSectionId = (typeof APP_DOC_SECTIONS)[number]['id'];

export const APP_DOC_IDS = new Set<string>(APP_DOC_SECTIONS.map((s) => s.id));

/**
 * Resolves the canonical documentation link for a given feature anchor and portal context.
 * Staff users stay inside `/dashboard/docs#<id>` so they keep the staff sidebar & header.
 * Residents and unauthenticated visitors go to `/docs#<id>`.
 */
export function getDocHref(id: DocSectionId, context: DocPortalContext = 'public'): string {
  const base = context === 'staff' ? '/dashboard/docs' : '/docs';
  return `${base}#${id}`;
}

export function getDocSectionById(id: string): AppDocSection | undefined {
  return APP_DOC_SECTIONS.find((section) => section.id === id);
}
