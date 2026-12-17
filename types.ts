export const PROPERTY_TYPES = [
  'Small Studio 29m2',
  'Standard Studio 33m2',
  'Large Studio 38m2',
  '1BR Suite 44m2',
  '2BR Family Suite 64m2',
] as const;

export type PropertyType = typeof PROPERTY_TYPES[number];

export type TenantStatus = 'Checked-In' | 'Pending' | 'Checked-Out';

export interface InventoryItem {
  name: string;
  quantity: number;
  condition: 'Good' | 'Fair' | 'Needs Replacement';
}

export interface Tenant {
  id: string;
  name: string;
  email: string;
  password?: string;
  phone: string;
  roomNumber: string;
  building: string;
  status: TenantStatus;
  contractStartDate: string;
  contractEndDate: string;
  contractLengthMonths: number; // calculated contract length
  idDocumentUrl: string; // document URL or filename
  idDocumentDownloadUrl?: string; // Cloudinary fl_attachment URL for download
  idUploadedAt?: string; // ISO timestamp when government ID/PII document was uploaded
  contractFileName?: string; // uploaded contract file display name
  contractUrl?: string; // uploaded contract file URL or data URL
  contractDownloadUrl?: string; // Cloudinary fl_attachment URL for download
  hasExtraPerson: boolean; // extra person surcharge (€100/mo)
  extraPersonName?: string;
  depositStatus: 'Paid' | 'Unpaid' | 'Refunded' | 'Pending';
  depositAmount: number; // 1.5 months rent for <6mo, 2 months for >6mo
  monthlyRent: number;
  oneTimeAdminFee: number; // €90.00
  activeAddOns: string[]; // list of add-on names
  idDocumentVerified?: boolean;
  idVerificationStatus?: 'pending' | 'verified' | 'reviewed' | 'rejected';
  idRejectionReason?: string;
  piiReviewed?: boolean;
  piiReviewedAt?: string;
  piiWipedAt?: string;
  isPiiWiped?: boolean;
  contractVerified?: boolean;
  contractVerificationStatus?: 'pending' | 'verified' | 'rejected';
  contractRejectionReason?: string;
  stayHistory?: Array<{
    type: string;
    fromEnd?: string;
    toEnd?: string;
    months?: number;
    roomNumber?: string;
    updatedBy?: string;
    updatedAt?: string;
    notes?: string;
  }>;
  additionalDocs?: { name: string; uploadedAt: string; uploadedAtIso?: string; size?: string; url?: string; downloadUrl?: string; fileType?: string; wiped?: boolean; status?: string }[];
  propertyType?: PropertyType | string;
  propertyLocation?: string;
  checkInImages?: string[]; // check-in inspection images (data URLs or remote URLs)
  checkOutImages?: string[]; // check-out inspection images (data URLs or remote URLs)
  inventoryItems?: InventoryItem[]; // list of inventory items
  verificationChecklist?: TenantVerificationChecklist;
  checkedOutAt?: string;
  dataRetentionDays?: number;
  scheduledDataPurgeDate?: string;
  retentionPreferenceToken?: string;
  dataPurgedAt?: string;
  createdAt?: string;
}

export interface VerificationCheckpoint {
  status: 'Pending' | 'Approved';
  approvedBy?: string;
  approvedAt?: string;
}

export interface TenantVerificationChecklist {
  rentReceived: VerificationCheckpoint;
  securityDeposit: VerificationCheckpoint;
  adminFee: VerificationCheckpoint;
  handoverInspected?: VerificationCheckpoint;
  finalDeparture: VerificationCheckpoint;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  targetAudience: 'All Tenants' | 'Specific Building' | 'Specific Tenant' | 'Bulk Tenants';
  targetValue?: string; // building name or tenant name/id
  sentAt: string;
  readCount: number;
  deliveredCount: number;
  isRead?: boolean;
}

export interface AddOnRequest {
  id: string;
  tenantId: string;
  serviceId?: string;  // DB foreign key to add_on_services
  tenantName: string;
  roomNumber: string;
  building: string;
  category: 'Fitness & Wellness' | 'Equipment Kits' | 'Utilities' | 'Bike & Mobility' | 'Other' | 'Hotel Booking';
  serviceName: string;
  priceDetails: string;
  priceValue: number;
  requestDate: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  paymentOption?: 'Pay at Desk' | 'Request Invoice (Pay at Desk)' | 'Monthly Statement Billing';
  paymentStatus?: 'Paid' | 'Unpaid';
  paymentMethod?: string;
  paymentDate?: string;
  paymentChannel?: 'Online' | 'Desk';
  recurring?: 'daily' | 'weekly' | 'monthly' | 'none';
}

export type HousekeepingStatus = 'Pending' | 'Approved' | 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled';

export interface HousekeepingRequest {
  id: string;
  tenantId: string;
  tenantName: string;
  roomNumber: string;
  building: string;
  scheduleDate: string;
  timeSlot?: string;
  cleaningType?: string;
  requestedAt: string;
  frequency: 'Monthly' | 'Bi-Monthly' | 'Bi-Weekly' | 'Single Use';
  priceValue: number; // €140/mo, Bi-Monthly, or €40/use
  status: HousekeepingStatus;
  notes?: string;
  assignedToId?: string;
  assignedToName?: string;
  parentRequestId?: string;
}

export type TicketStatus = 'Open' | 'In Progress' | 'Resolved';
export type TicketPriority = 'Low' | 'Medium' | 'High';

export type SupportTicketCategory =
  | 'Plumbing'
  | 'Electrical'
  | 'Heating'
  | 'Internet/Wi-Fi'
  | 'Appliance'
  | 'Key/Access'
  | 'Payment/Billing'
  | 'Cleaning'
  | 'Pests'
  | 'Noise'
  | 'Lease/Extension'
  | 'Check-out'
  | 'Other';

export interface SupportTicket {
  id: string;
  tenantId: string;
  tenantName: string;
  roomNumber: string;
  building: string;
  category: SupportTicketCategory;
  subject: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  createdAt: string;
  assignedToId?: string;
  assignedToName?: string;
}

export type StaffTaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';
export type StaffTaskStatus = 'Pending' | 'In Progress' | 'Completed' | 'Cancelled';

export interface StaffTask {
  id: string;
  title: string;
  description?: string;
  department: string;
  priority: StaffTaskPriority;
  status: StaffTaskStatus;
  assignedToId?: string;
  assignedToName?: string;
  assignedToEmail?: string;
  assignedById?: string;
  assignedByName?: string;
  dueDate?: string;
  roomNumber?: string;
  building?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Invoice {
  id: string;
  invoiceNumber?: string; // Human-readable invoice number e.g. "SR202610002" or "INV-5001"
  isGenerated?: boolean; // Flag indicating if invoice was generated via Document Generator
  tenantId: string;
  tenantName: string;
  roomNumber: string;
  building: string;
  date: string;
  dueDate: string;
  rentAmount: number;
  extraPersonSurcharge: number; // €100 if hasExtraPerson is true
  addOnTotal: number;
  adminFee: number; // €90 if applicable (first month)
  depositAmount: number; // deposit amount if first month
  subtotal: number;
  vatRate: number; // standard e.g. 10% for housing, or 20% for services
  vatAmount: number;
  totalAmount: number;
  status: 'Paid' | 'Pending' | 'Overdue' | 'Desk Payment Requested';
  paymentMethod?: string;
  paymentDate?: string;
  paidBy?: string;
  invoiceFileName?: string; // uploaded invoice file
  invoiceFileUrl?: string; // URL to view invoice PDF
  downloadUrl?: string; // direct download URL
  paymentChannel?: 'Online' | 'Desk';
  type?: string;
  description?: string;
  notes?: string;
  sentToTenant?: boolean;
  sentToTenantAt?: string;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  type: 'tenant' | 'billing' | 'ticket' | 'notification' | 'addon';
  user: string;
  action: string;
  details?: string;
}

export interface PolicyFAQ {
  id: string;
  audience?: 'resident' | 'staff';
  category: string;
  question: string;
  answer: string;
}

export interface AppSettings {
  lockSingleUseTermsTo6Months: boolean;
  requiresNotice24To48Hours: boolean;
  enforceGdprAnonymization: boolean;
  enableTwoFactorAuthLock: boolean;
  pricingTiers: {
    extraPersonSurcharge: number;
    oneTimeAdminFee: number;
    housekeepingMonthly: number;
    housekeepingBiWeekly: number;
    housekeepingSingle: number;
  };
}

export interface AddOnService {
  id: string;
  category: 'fitness' | 'kits' | 'utilities' | 'mobility' | 'other';
  name: string;
  price: string;
  priceVal: number;
  type?: 'Subscription' | 'One-Time' | string;
  desc: string;
  options: string[];
  iconName: 'Dumbbell' | 'Sparkles' | 'CookingPot' | 'WashingMachine' | 'Compass' | 'ShoppingBag';
  badge?: string;
  recurring?: 'daily' | 'weekly' | 'monthly' | 'none';
  isActive?: boolean;
}

export interface ContractExtensionRequest {
  id: string;
  tenantId: string;
  tenantName: string;
  roomNumber: string;
  building: string;
  currentEndDate: string;
  requestedDurationMonths: number;
  newEndDate: string;
  requestDate: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  notes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNotes?: string;
}

