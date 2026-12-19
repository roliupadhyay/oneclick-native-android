export type BillingCycle = '1m' | '6m' | '12m' | '24m';

export interface PlanTenureRate {
  cycle: BillingCycle;
  label: string;
  months: number;
  monthlyPrice: number;
  totalPrice: number;
  savePercent?: number;
}

export interface BroadbandPlan {
  id: string;
  name: string;
  audience: string;
  speedMbps: number;
  uploadMbps: number;
  monthlyPrice: number;
  tierColor: 'teal' | 'blue' | 'emerald' | 'orange' | 'purple' | string;
  tenureRates: PlanTenureRate[];
  dataPolicy: string;
  routerIncluded: string;
  installationNote: string;
  recommended?: boolean;
}

export type BroadbandPlanTier = 'BASIC' | 'STANDARD' | 'PREMIUM';

export interface ManagedPlanConfig {
  id: string;
  tier: BroadbandPlanTier;
  name: string;
  speedMbps: number;
  active: boolean;
  prices: {
    1: number;
    6: number;
    12: number;
    24: number;
  };
  updatedAt?: string;
}

export interface CustomerAccount {
  id: string;
  userId: string;
  password?: string;
  accountNumber: string;
  name: string;
  mobile: string;
  email: string;
  address: string;
  area: string;
  zone?: string;
  pincode?: string;
  status: 'Active' | 'Expired' | 'Suspended' | string;
  connectionStatus: 'active' | 'expiring_soon' | 'expired' | 'suspended' | 'Active' | 'Expired' | 'Suspended' | string;
  connectionType?: string;
  routerModel?: string;
  staticIp?: string;
  photoUrl?: string;
  planName: string;
  planCode?: string;
  planId?: string;
  speedMbps: number;
  planValidityDays: number;
  planMonths?: number;
  monthlyTariff: number;
  planStartDate: string;
  expiryDate: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  registrationDate?: string;
  installationDate?: string;
  dataUsedGb?: number;
  ontDevice?: string;
  lastPaymentMethod?: string;
  lastPaymentUtr?: string;
  notes?: string;
}

export type PaymentMethod =
  | 'UPI_QR'
  | 'UPI'
  | 'PHONEPE'
  | 'PAYTM'
  | 'CASH'
  | 'BANK_TRANSFER'
  | string;

export interface BillRecord {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerUserId?: string;
  customerName: string;
  customerMobile?: string;
  customerAddress?: string;
  planName: string;
  planCode?: string;
  planMonths?: number;
  validityDays?: number;
  planValidity?: string;
  planStartDate?: string;
  planExpiryDate?: string;
  speedMbps: number;
  billingPeriod: string;
  issueDate: string;
  dueDate: string;
  baseAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  totalAmount: number;
  status: 'paid' | 'pending' | 'unpaid' | 'overdue' | 'partial' | string;
  billType?: 'renewal' | 'new_connection' | 'manual' | 'iptv' | 'extra' | string;
  paidDate?: string;
  paymentMethod?: PaymentMethod;
  bankOrGatewayName?: string;
  transactionRef?: string;
  utrNumber?: string;
  bankReferenceNumber?: string;
  trackingNumber?: string;
  isExtraBill?: boolean;
  notes?: string;
}

export type CustomerPaymentStatus =
  | 'pending'
  | 'pending_verification'
  | 'completed'
  | 'success'
  | 'failed'
  | 'error'
  | 'cancelled'
  | 'rejected'
  | 'verified';

export type CustomerPaymentType = 'renewal' | 'new_connection' | 'iptv' | 'extra_bill' | string;

export interface CustomerPaymentRecord {
  id: string;
  billId?: string;
  bookingId?: string;
  trackingId?: string;
  tracking_id?: string;
  trackingNumber?: string;
  orderId?: string;
  order_id?: string;
  paytmOrderId?: string;
  paytmTxnId?: string;
  paytmLinkId?: string;
  paytmPaymentMode?: string;
  bankTxnId?: string;
  reconciliationSource?: string;
  customerId?: string;
  accountCustomerId?: string;
  userId?: string;
  user_id?: string;
  accountUserId?: string;
  forCustomerUserId?: string;
  customerName?: string;
  customer_name?: string;
  accountName?: string;
  mobile?: string;
  accountMobile?: string;
  email?: string;
  address?: string;
  planName: string;
  plan_name?: string;
  speedMbps?: number;
  amount: number;
  paymentMethod: PaymentMethod;
  payment_method?: string;
  bankOrGatewayName?: string;
  utrNumber?: string;
  utr_number?: string;
  utrAvailable?: boolean;
  bankReferenceNumber?: string;
  transactionRef?: string;
  description?: string;
  status: CustomerPaymentStatus;
  paymentType?: CustomerPaymentType;
  adminRemark?: string;
  failureReason?: string;
  errorCode?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  planActivated?: boolean;
  activatedStartDate?: string;
  activatedExpiryDate?: string;
  txnDate?: string;
  paidAt?: string;
  createdAt?: string;
  createdAtMs?: number;
  updatedAt?: string;
  source?: string;
}

export type ComplaintCategory =
  | 'No Internet / Red LOS'
  | 'No Internet / Red LOS Light'
  | 'Slow Speed'
  | 'Slow Speed / High Latency'
  | 'Frequent Disconnection'
  | 'Router / Wi-Fi Range'
  | 'Wi-Fi Router Issue'
  | 'Billing & Renewal'
  | 'Billing & Invoice Query'
  | 'Shifting Request'
  | 'Connection Shifting'
  | 'Other'
  | string;

export type ComplaintPriority = 'Low' | 'Medium' | 'High' | 'Urgent' | string;
export type ComplaintStatus =
  | 'Open'
  | 'In Progress'
  | 'Assigned'
  | 'Resolved'
  | 'Closed'
  | 'resolved'
  | string;

export interface ComplaintUpdateEntry {
  time?: string;
  timestamp?: string;
  author?: string;
  note?: string;
  message?: string;
  status?: string;
}

export interface ComplaintRecord {
  id: string;
  ticketNumber: string;
  customerId: string;
  customerUserId?: string;
  customerName: string;
  mobile?: string;
  customerMobile?: string;
  address?: string;
  customerAddress?: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  preferredSlot?: string;
  etaText?: string;
  description: string;
  status: ComplaintStatus;
  assignedTechnician?: string;
  assignedEngineer?: string;
  resolutionNote?: string;
  notes?: string[];
  updates: ComplaintUpdateEntry[];
  createdAt: string;
  updatedAt?: string;
}

export interface BookingGpsLocation {
  lat?: number;
  lng?: number;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  accuracyMeters?: number;
  coordLabel?: string;
  address?: string;
  formattedAddress?: string;
  buildingName?: string;
  mapsUrl?: string;
  addressText?: string;
  capturedAt?: string;
}

export interface BookingUploadedDocument {
  slotKey?: string;
  label?: string;
  fileName?: string;
  fileType?: string;
  mimeType?: string;
  dataUrl: string;
  sizeBytes?: number;
  fileSizeKb?: number;
  uploadedAt?: string;
}

export interface BookingKycDocs {
  extractedDetails?: ScannedKycDetails;
  scannedDetails?: ScannedKycDetails;
  aadhaar?: BookingUploadedDocument | string;
  aadhaarBack?: BookingUploadedDocument | string;
  pan?: BookingUploadedDocument | string;
  lightBill?: BookingUploadedDocument | string;
  voterId?: BookingUploadedDocument | string;
  voterIdBack?: BookingUploadedDocument | string;
  aadharCard?: BookingUploadedDocument | string;
  panCard?: BookingUploadedDocument | string;
  voterIdCard?: BookingUploadedDocument | string;
  [slotKey: string]: BookingUploadedDocument | ScannedKycDetails | string | undefined;
}
export type BookingDocuments = BookingKycDocs;

export interface ScannedKycDetails {
  fullName?: string;
  address?: string;
  idNumber?: string;
  documentType?: string;
  pincode?: string;
  rawText?: string;
  aadharNumber?: string;
  panNumber?: string;
  consumerNumber?: string;
  fatherOrHusbandName?: string;
  dateOfBirth?: string;
  gender?: string;
  mobileNumber?: string;
  scannedAt?: string;
  scanError?: string;
  sourceDocuments?: string[];
}

export interface ConnectionRequest {
  id: string;
  trackingId?: string;
  trackingNumber?: string;
  bookingRef: string;
  generatedBillId?: string;
  fullName: string;
  mobile: string;
  email?: string;
  address: string;
  area?: string;
  pincode: string;
  planId?: string;
  planName: string;
  planMonthlyPrice?: number;
  monthlyTariff?: number;
  bookingFeeAmount: number;
  paymentStatus?: string;
  bookingPaid?: boolean;
  paymentMethod?: PaymentMethod;
  bankOrGatewayName?: string;
  transactionRef?: string;
  bankReferenceNumber?: string;
  utrNumber?: string;
  status: 'Pending' | 'Approved' | 'Scheduled' | 'Installed' | 'Rejected' | 'installed' | string;
  assignedTechnician?: string;
  latitude?: number;
  longitude?: number;
  mapsUrl?: string;
  gpsLocation?: BookingGpsLocation | null;
  kycDocs?: BookingKycDocs | null;
  documents?: BookingDocuments | null;
  kycDocuments?: BookingDocuments | null;
  createdAt: string;
  updatedAt?: string;
  notes?: string;
}

export type PrePaymentLeadStatus =
  | 'Filled - Payment Pending'
  | 'UTR Submitted'
  | 'Converted / Paid'
  | 'Contacted'
  | 'Closed'
  | 'pending'
  | 'Pending'
  | 'paid';

export interface PrePaymentLeadRecord {
  id: string;
  leadType:
    | 'new_connection'
    | 'renewal'
    | 'iptv'
    | 'booking_300'
    | 'booking_250'
    | 'plan_renew'
    | string;
  customerName?: string;
  fullName: string;
  mobile: string;
  email?: string;
  userId?: string;
  address?: string;
  areaOrLandmark?: string;
  pincode?: string;
  planName: string;
  speedMbps?: number;
  durationLabel?: string;
  amount: number;
  status: PrePaymentLeadStatus;
  paytmUrl?: string;
  utrNumber?: string;
  screenshotDataUrl?: string;
  screenshotName?: string;
  timestampIst?: string;
  timestampIso?: string;
  sourceLabel?: string;
  deviceType?: string;
  ipAddress?: string;
  cityRegion?: string;
  kycDocs?: BookingKycDocs | null;
  latitude?: number;
  longitude?: number;
  gpsLocation?: BookingGpsLocation | null;
  mapsUrl?: string;
  source?: string;
  createdAt?: string;
  createdAtMs?: number;
  updatedAt?: string;
  notes?: string;
}

export interface WebsiteSettingsConfig {
  companyName: string;
  tagline: string;
  logoUrl: string;
  supportPhone: string;
  whatsappNumber: string;
  supportEmail: string;
  officeAddress: string;
  websiteUrl: string;
  facebookUrl: string;
  instagramUrl: string;
  youtubeUrl: string;
  twitterUrl: string;
  googleReviewUrl: string;
  upiId?: string;
  upiPayeeName?: string;
  bookingFeeAmount?: number;
  workingHours?: string;
  announcementText?: string;
  allowOnlinePayments?: boolean;
  latestApkUrl?: string;
}

export interface PaytmChecklistItem {
  id: string;
  label: string;
  title?: string;
  status: 'ready' | 'action_required' | 'optional' | string;
  detail?: string;
}

export interface PaytmRequiredEnvVarStatus {
  name: string;
  purpose: string;
  configured: boolean;
  required: boolean;
  currentDisplay?: string;
}

export interface PaytmWebhookEventRecord {
  id: string;
  receivedAtIst: string;
  signatureVerified: boolean;
  message: string;
  orderId?: string;
  txnId?: string;
  bankTxnId?: string;
  utrAvailable?: boolean;
  utrNumber?: string;
  status?: string;
  amount?: number;
  format?: string;
  outcome?: string;
  apiDoubleVerified?: boolean;
  planActivated?: boolean;
  matchedCustomerName?: string;
  planName?: string;
}

export interface PaytmIntegrationSettingsStatus {
  enabled?: boolean;
  configured?: boolean;
  mode?: 'staging' | 'production' | string;
  env: 'staging' | 'production' | string;
  merchantIdMasked?: string;
  midMasked?: string;
  merchantKeyLast4?: string;
  websiteName?: string;
  upiId?: string;
  environment?: 'production' | 'staging';
  webhookUrl?: string;
  apiBaseUrl?: string;
  staticQrUrl?: string;
  linkIds?: Record<string, string>;
  links?: Record<string, string>;
  configuredLinksCount: number;
  totalLinkSlots?: number;
  requiredEnvVars: PaytmRequiredEnvVarStatus[];
  missingRequirements?: string[];
  checklist: PaytmChecklistItem[];
  stagingTestedAtIso?: string;
  recentWebhookEvents: PaytmWebhookEventRecord[];
  capabilities?: {
    serverChecksumReady?: boolean;
    officialLinkCreateReady?: boolean;
    fetchTransactionsReady?: boolean;
    orderStatusReady?: boolean;
  };
  lastTestedAt?: string;
}

export type ActivityLogLevel = 'info' | 'success' | 'warning' | 'error';
export type ActivityLogCategory =
  | 'auth'
  | 'payment'
  | 'booking'
  | 'billing'
  | 'support'
  | 'admin'
  | 'navigation'
  | 'visit'
  | 'action'
  | 'gps'
  | 'error'
  | 'system'
  | string;

export interface ActivityLogRecord {
  id: string;
  action: string;
  title?: string;
  message?: string;
  eventType?: string;
  category: ActivityLogCategory;
  level: ActivityLogLevel;
  actor?: string;
  userRole?: string;
  page?: string;
  path?: string;
  targetUrl?: string;
  details?: string;
  customerId?: string;
  customerUserId?: string;
  customerName?: string;
  customerMobile?: string;
  planName?: string;
  paymentAmount?: number;
  paymentStatus?: string;
  paymentMethod?: string;
  utrNumber?: string;
  trackingNumber?: string;
  failureReason?: string;
  errorCode?: string;
  ipAddress?: string;
  cityRegion?: string;
  locationArea?: string;
  pincode?: string;
  gpsLocation?: string;
  locationSource?: string;
  latitude?: number;
  longitude?: number;
  locationAccuracyMeters?: number;
  networkType?: string;
  timezone?: string;
  screenSize?: string;
  viewportSize?: string;
  deviceType?: string;
  os?: string;
  browser?: string;
  sessionId?: string;
  referrer?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  createdAtMs?: number;
  timestampIso?: string;
  timestampIst?: string;
  timestampMs: number;
}

export type ExtraBillPaymentStatus = 'paid' | 'partial' | 'unpaid';
export type ExtraBillPaymentMode = 'Cash' | 'UPI' | 'PhonePe' | 'Paytm' | 'Bank Transfer';

export interface ExtraChargeItem {
  id: string;
  category: string;
  description: string;
  quantity: number;
  rate: number;
  amount: number;
}

export interface ExtraCustomerBillPayload {
  billNumber?: string;
  billDate: string;
  activationDate?: string;
  customerName: string;
  customerRefId: string;
  mobileNumber: string;
  fullAddress: string;
  selectedPlanOption?: string;
  planNameRef: string;
  internetSpeedRef: string;
  planDurationRef: string;
  planExpiryDate?: string;
  items: ExtraChargeItem[];
  discount: number;
  paymentStatus: ExtraBillPaymentStatus;
  paymentMode: ExtraBillPaymentMode;
  amountPaid: number;
  paymentRefNumber: string;
  adminNotes: string;
}

export interface ExtraCustomerBillRecord extends ExtraCustomerBillPayload {
  id: string;
  billNumber: string;
  subtotal: number;
  finalAmount: number;
  remainingBalance: number;
  recordStatus: 'active' | 'cancelled';
  cancelReason?: string;
  createdAt: string;
  updatedAt?: string;
  createdBy?: string;
}
