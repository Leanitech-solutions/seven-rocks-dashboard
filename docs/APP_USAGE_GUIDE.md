# Seven Rocks GmbH — Application Usage Guide

Welcome to the official usage documentation for the **Seven Rocks Suite Operations Platform**. This guide covers login, role permissions, the **Resident Portal**, and the **Staff & Admin Dashboard**.

Interactive in-app versions are also available at:
- **Public & Resident Documentation:** `/docs`
- **Staff Dashboard Documentation (with Staff Sidebar):** `/dashboard/docs`

---

## Table of Contents

1. [Getting Started: Login, Registration & Password Recovery](#1-getting-started-login-registration--password-recovery)
2. [Account Roles & Department Permissions](#2-account-roles--department-permissions)
3. [Resident Portal Guide](#3-resident-portal-guide)
   - [3.1 4-Step Onboarding Journey & Step 2 ID Upload](#31-4-step-onboarding-journey--step-2-id-upload)
   - [3.2 Overview, Stay Extensions & Early Departure](#32-overview-stay-extensions--early-departure)
   - [3.3 Add-on Services](#33-add-on-services)
   - [3.4 Housekeeping Scheduling](#34-housekeeping-scheduling)
   - [3.5 Rent Invoices & Front Desk Settlement](#35-rent-invoices--front-desk-settlement)
   - [3.6 Support Tickets, Terms & GDPR Export / Retention](#36-support-tickets-terms--gdpr-export--retention)
4. [Staff & Admin Dashboard Guide](#4-staff--admin-dashboard-guide)
   - [4.1 Overview Dashboard, Header Tools & CSV Exports](#41-overview-dashboard-header-tools--csv-exports)
   - [4.2 Tenants Directory & Suite Inventory](#42-tenants-directory--suite-inventory)
   - [4.3 Staff Verification Checklist, Lease Extensions & Check-Out TTL](#43-staff-verification-checklist-lease-extensions--check-out-ttl)
   - [4.4 Housekeeping Calendar & Maintenance Kanban Board](#44-housekeeping-calendar--maintenance-kanban-board)
   - [4.5 Add-on Services Queue & Catalog](#45-add-on-services-queue--catalog)
   - [4.6 Billing & Invoices](#46-billing--invoices)
   - [4.7 Internal Document Generator](#47-internal-document-generator)
   - [4.8 Notification Center & Cloud Storage Audit](#48-notification-center--cloud-storage-audit)
   - [4.9 Staff & Admins + Task Assignment](#49-staff--admins--task-assignment)
   - [4.10 Property Settings, Operational Locks & Policy CMS](#410-property-settings-operational-locks--policy-cms)

---

## 1. Getting Started: Login, Registration & Password Recovery

- **Resident Portal Login (`/`):** Residents enter their registered email/password or click **Continue with Google** on `/` to open `/portal`. Authenticated sessions visiting `/` redirect automatically to `/portal` (or `/dashboard` for staff).
- **Staff Portal Login (`/staff-login`):** Team members (`super_admin`, `operations`, `finance`, `admin`, `staff`) sign in on the dedicated `/staff-login` page using their staff email and password (Google OAuth is disabled for staff accounts) to open `/dashboard`. Visiting `/dashboard/*` unauthenticated redirects to `/staff-login`.
- **New Resident Application (`/`):** Click **New Resident? Sign Up & Apply Online** on `/` and optionally use **Sign up with Google (no password needed)** (or continue with an unregistered Google email) to pre-fill your verified Name & Email without setting a password, then complete **Apply for Resident Portal**.
- **Invitation Onboarding (`/onboard?token=...`):** Invited residents and staff use their secure one-time token link to set an account password meeting password complexity requirements.
- **Password Recovery (`/reset-password?token=...`):** Click **Forgot Password?** on either `/` or `/staff-login`, enter your registered email address, and follow the emailed link to choose a new password.

---

## 2. Account Roles & Department Permissions

| Role / Tier | Accessible Screens | Restrictions |
| :--- | :--- | :--- |
| **Resident (`tenant`)** | `/portal` (Pending Onboarding or Full Portal), `/docs`, `/retention` | Cannot access `/dashboard/*`. |
| **Super Admin (`super_admin`)** | All `/dashboard/*` modules, Billing, Staff & Admins, Settings, Docs | Unrestricted staff access. |
| **Operations (`operations`)** | Overview, Tenants, Notifications, Add-ons, Housekeeping & Tickets, Verification, Document Generator, Staff & Admins, Settings, Docs | No Billing access unless `finance` or `billing` department is also assigned. |
| **Finance (`finance`)** | Overview, Billing & Invoices, Document Generator (Invoices & Addendums), Staff Verification, Staff & Admins, Docs | Operational settings/directory editing restricted. |
| **Limited Staff (`staff`)** | Overview Dashboard, Housekeeping & Tickets, Add-on Services, Usage Guide & Docs | Cannot access Tenants, Verification, Billing, Settings, or Admins. |
| **Department Admin (`admin`)** | Overview, Usage Guide & Docs, plus routes mapped to granted `departments[]` (`tenants`, `notifications`, `addons`, `housekeeping`/`maintenance`, `billing`/`finance`, `operations`) | All unassigned module routes redirect to `/dashboard`. |

---

## 3. Resident Portal Guide

### 3.1 4-Step Onboarding Journey & Step 2 ID Upload
While a resident's status is `Pending`, `/portal` shows a 4-step tracker:
1. **Apply Online:** Completed on application submission.
2. **Identity & PII Review:** Upload a clear **PDF, JPG, PNG, or WEBP** scan (max **25 MB**) of your passport or government ID using **Upload ID / Passport**. Documents are automatically wiped within **48 hours of upload** (or once reviewed by operations) under Austrian GDPR/DSG policy. If flagged, a rejection reason displays and you may re-upload.
3. **Unit Assignment:** Operations allocates your building and suite/room number.
4. **Check-in Verification:** Front desk verifies check-in (or escrow payment when billing is active) to transition the account to `Checked-In` and unlock all portal tabs.

### 3.2 Overview, Stay Extensions & Early Departure
- Check your **Checked-In Date**, **Contract End date**, **Monthly Base Rent**, **Lease Length**, **Escrow Deposit**, and **Co-Occupancy** status.
- **Stay Extension Request:** Propose extra months and optional notes. While awaiting approval, a **Stay Extension Request Pending** notice displays. Approved extensions automatically update your Contract End date, lease length, and stay history.
- **Early Departure Request:** Notify management if you plan to depart prior to your lease end date.
- Preview **Your Signed Lease Agreement & Documents**, **Active Add-on Services**, **Property Handover & Suite Inventory**, and **Seven Rocks Announcements**.

### 3.3 Add-on Services
- Browse **Seven Rocks Add-on Services Directory** across categories (*Fitness & Wellness*, *Equipment Kits*, *Bike & Mobility*, *Utilities & Laundry*, *Specialty / Others*).
- Submit requests and track status updates. Note the **24 hours to 48 hours** Subscription Activation Window.

### 3.4 Housekeeping Scheduling
- Book cleaning under **Book Professional Clean** choosing **Single Use**, **Bi-Monthly**, or **Monthly** frequency.
- Note the **24 hours to 48 hours** Housekeeping & Cleaning Activation Window; short-notice bookings may be flagged under advance notice rules.

### 3.5 Rent Invoices & Front Desk Settlement
- When resident billing is enabled (`FEATURES.residentBilling`), inspect the **Rent Invoices Ledger** with 10% residential rental VAT details, preview/print itemized PDFs, or submit a front desk settlement request (**Desk Payment Requested**).

### 3.6 Support Tickets, Terms & GDPR Export / Retention
- **Open Support Ticket:** Choose from 13 categories (*Plumbing*, *Electrical*, *Heating*, *Internet/Wi-Fi*, *Appliance*, *Key/Access*, *Payment/Billing*, *Cleaning*, *Pests*, *Noise*, *Lease/Extension*, *Check-out*, *Other*) and urgency level.
- **Terms & Policies:** Search house guidelines and FAQs.
- **Download My Data (GDPR Art. 15/20):** Export your structured JSON personal data archive directly from Overview or Terms & Policies.
- **Post-Checkout Retention (`/retention`):** Checked-out residents can open their retention link to verify their scheduled deletion date and toggle between **30-day** and **90-day** retention windows. (Invoices remain archived for 7 years per Austrian **BAO § 132**.)

---

## 4. Staff & Admin Dashboard Guide

### 4.1 Overview Dashboard, Header Tools & CSV Exports
- Monitor **Active Residents**, **Pending Check-Ins**, **Open Tickets**, and **Pending Add-ons**.
- Track verification readiness under **Staff Verification Overview**, read **Key Policy Reminders**, and review the **System Activity Feed**.
- Use top header controls on any `/dashboard` page to search globally, export CSV datasets (**Monthly**, **Custom Range**, or **All-Time**), open **Policies & FAQ**, or open **App Guide**.

### 4.2 Tenants Directory & Suite Inventory
- Approve or decline **Stay Extension Requests** directly from the top review queue.
- Filter by `All`, `Checked-In`, `Pending`, `Ended Leases`, `Checked-Out`, use the **Check-In & Check-Out Calendar Filter**, or configure **Multi-Column Sort Manager**.
- Expand any row for **Resident Profile**, **Pending Suite Allocation**, **Document & Contract Vault** (including 48h auto-wiped ID upload/review), **Stay & Extension History**, **Active Add-on Subscriptions**, and **Handover & Suite Inventory Manager**.
- Note: **Direct Lease Changes Restricted** inside Tenants — use **Staff Verification** or **Document Generator** to extend or adjust lease periods directly.

### 4.3 Staff Verification Checklist, Lease Extensions & Check-Out TTL
- Verify each resident across 5 checkpoints (**Rent Received**, **Security Deposit**, **Admin Setup Fee**, **Handover Inspected**, **Departure Clearance**), each recording reviewer identity and timestamp under the **Zero-Calculation Verification Policy**.
- Use **Resident Lease Extension** to directly modify/extend lease duration, monthly/total rent, recalculated end date, deposit, and stay history.
- Use **Resident Departure & Check-Out** to set a **30-day** or **90-day** GDPR retention period and generate the resident `/retention` link.
- Run **Run TTL Purge** anytime to process expired checked-out accounts immediately.

### 4.4 Housekeeping Calendar & Maintenance Kanban Board
- **Housekeeping Schedule:** Switch between **List View** (showing the 24–48h Notice Check) and **Calendar View** (highlighting **Busy** days and clickable daily tasks), or click **Book Cleaning Service**.
- **Maintenance Tickets Board:** Manage tickets across **Kanban Board** lanes (*Unassigned / Open*, *Active Progress*, *Resolved logs*) or toggle **Status Dashboard** and **Unresolved Incident Visualizer** charts. Create tickets and assign responsible staff members.

### 4.5 Add-on Services Queue & Catalog
- Approve or reject items in the **Incoming Services Request Queue** (`Pending`, `Approved`, `Rejected`, `All`).
- Manage the **Seven Rocks Add-on Services Directory**: add new items, **Pause**/**Activate** visibility to residents, edit pricing/descriptions, or delete items.

### 4.6 Billing & Invoices
- Track **Paid Online**, **Paid at Desk**, and **Total Active Receivables**.
- Use the **Automated Due-Date Monitor System** (15-second polling) to spot nearing due dates and dispatch reminders.
- Filter by `Generated`, `Desk Requested`, `Paid`, `Pending`, or `Overdue`; sort across multiple columns (`Shift`+click headers); **Raise Manual Invoice** or **Upload Monthly Rental Invoice**.
- Select an invoice to **Send Invoice to Tenant** via email or open **Front Desk Payment Settlement** to confirm Cash/Card/Bank settlement and log the reference in **Desk Settlement Log**.

### 4.7 Internal Document Generator
- Switch between **Official Invoice Generator** (Finance/Super Admin) and **Contract Extension Addendum**.
- Enter resident details, dates, amounts, and VAT, review the live print-ready preview, export/print PDF, and save/send to sync with resident records.

### 4.8 Notification Center & Cloud Storage Audit
- **Email Broadcast Center:** Target `All Tenants`, `Specific Building`, `Specific Tenant`, or `Bulk Tenants`, optionally apply a preset template, and dispatch both in-app alerts and emails.
- **Cloud Storage & Email Audit:** Inspect Neon Postgres DB footprint, record counts, Cloudinary status, and Google Workspace SMTP status.

### 4.9 Staff & Admins + Task Assignment
- Filter across `All Team`, `Staff`, and `Admins & Finance`.
- Super Admins can invite/manage staff roles and department arrays, toggle active status, and click **Assign Task to Staff** to track operational tasks.

### 4.10 Property Settings, Operational Locks & Policy CMS
- Configure **Enforce Long-Stay Focus Lock (6M - 1Y)** and **Enforce Housekeeping 24-48h Advance Window Notice**.
- Review mandatory active locks for **GDPR Check-Out Erasure & Anonymization** and **§ 50 DSG Audit Logging**.
- Update service pricing tiers and manage resident-visible vs internal staff Policy FAQs.
