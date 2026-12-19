import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LockFaceStatusLogo, LockFaceState } from './LockFaceStatusLogo';
import { BetweenInputsLottieBadge } from './BetweenInputsLottieBadge';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BarChart3,
  BellRing,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Copy,
  CreditCard,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  FileUp,
  History,
  Home,
  IndianRupee,
  KeyRound,
  LayoutGrid,
  Link2,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageCircle,
  PackageCheck,
  Phone,
  Power,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Truck,
  User,
  UserCog,
  UserPlus,
  Users,
  Wifi,
  Wrench,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  COMPANY_INFO,
  computeBillTotals,
  formatPlanDurationLabel,
} from '../data/ispData';
import {
  BillRecord,
  BookingUploadedDocument,
  ComplaintRecord,
  ComplaintStatus,
  ConnectionRequest,
  CustomerAccount,
  CustomerPaymentRecord,
  ManagedPlanConfig,
  PrePaymentLeadRecord,
  WebsiteSettingsConfig,
} from '../types/isp';
import {
  buildBillWhatsAppShareUrl,
  buildBookingInvoiceBill,
  downloadBookingReceiptFile,
  downloadInvoiceFile,
  formatINR,
  formatPaymentMethodLabel,
  formatSpeedLabel,
} from '../utils/invoiceDownload';
import {
  buildBookingDispatchLinks,
  extractUtrAndRefFromText,
  fetchOperatorAllPayments,
  fetchPaytmLinksConfig,
  saveOperatorPaytmLinks,
  verifyOperatorPaymentStatus,
} from '../utils/paymentGateway';
import {
  isOfficialPaytmPaymentUrl,
  PAYTM_LINK_CATALOG,
} from '../data/paytmCatalog';
import {
  fetchOperatorAllBookings,
  updateServerBookingStatus,
} from '../utils/kycScanner';
import {
  DEFAULT_MANAGED_PLANS_CLIENT,
  DEFAULT_WEBSITE_SETTINGS_CLIENT,
  fetchManagedPlans,
  fetchWebsiteSettings,
  useLiveBroadbandPlans,
} from '../utils/adminApi';
import {
  authenticateOperatorWithFirestore,
  fetchAllFirestoreBookings,
  fetchAllOperatorsFromFirestore,
  fetchFirestoreBookingsByQuery,
  fetchAdminSyncUpdateFromFirestoreRest,
  AdminSyncUpdateConfig,
  FirestoreBookingRecord,
  FirestoreBookingType,
  getCachedFirestoreBookings,
  isFirestoreConfigured,
  OperatorLocalSession,
  readSavedOperatorSession,
  setupOperatorCredentialsFirstRun,
  subscribeToFirestoreBookings,
  updateFirestoreBookingStatus,
  updateFirestorePaymentDecision,
} from '../firestoreDb';
import { hasLocalOperatorClaim } from '../utils/operatorLocalAuth';
import {
  matchesTrackingQuery,
  normalizeBookingWorkflowStatus,
  normalizeRenewalWorkflowStatus,
} from '../utils/trackingIdGenerator';
import {
  BankSmsLogRecord,
  decideAdminZeroFeeUpiPayment,
  fetchAdminZeroFeeUpiQueue,
  getCachedAdminZeroFeeUpiQueue,
  subscribeToUpiPaymentUpdates,
  ZeroFeeUpiPaymentRecord,
  ZeroFeeUpiStatus,
} from '../utils/upiGateway';
import { OneClickLogo, OneClickLogoIcon } from './OneClickLogo';
import { ErrorBoundary } from './ErrorBoundary';
import { OperatorLogsTab } from './OperatorLogsTab';
import {
  DEFAULT_TECHNICIANS,
  OperatorSmartToolsTab,
  SmartToolSection,
} from './OperatorSmartToolsTab';
import { AdminOverviewTab, OverviewNavigateOptions } from './admin/AdminOverviewTab';
import { AdminPlansTab } from './admin/AdminPlansTab';
import { AdminReportsTab } from './admin/AdminReportsTab';
import { AdminSettingsTab } from './admin/AdminSettingsTab';
import { AdminExtraBillTab } from './admin/AdminExtraBillTab';
import { AdminPaytmSettingsTab } from './admin/AdminPaytmSettingsTab';
import { AdminPrePaymentLeadsTab } from './admin/AdminPrePaymentLeadsTab';
import { AdminNetworkAlertTab } from './admin/AdminNetworkAlertTab';
import { AdminOperatorsTab } from './admin/AdminOperatorsTab';
import { OwnerVerificationProfilePanel } from './admin/OwnerVerificationProfilePanel';
import {
  KycDocumentLightboxModal,
  KycLightboxDocument,
} from './admin/KycDocumentLightboxModal';
import {
  extractNormalizedGps,
  extractNormalizedKycItems,
  isImageDataUrl,
  kycDocsMapToBookingDocuments,
} from '../utils/kycMediaUtils';
import { fetchOperatorExtraBills } from '../utils/extraBillsApi';
import { logActivity } from '../utils/activityLogger';
import {
  fetchOperatorPrePaymentLeads,
  getLocalCachedPrePaymentLeads,
  mergePrePaymentLeads,
} from '../utils/prePaymentLeads';
import { LiveClockBadge } from './LiveClockBadge';
import { ForgotOperatorCredentialsModal } from './ForgotOperatorCredentialsModal';
import { ChangeOperatorPasswordModal } from './ChangeOperatorPasswordModal';
import { AdminVisitorLogsTab } from './admin/AdminVisitorLogsTab';
import { EditableCustomerImportRow } from '../utils/customerPlanHelpers';
import {
  BulkCustomerImportResult,
  FirestoreCustomersSyncState,
} from '../hooks/useISPStore';
import { sanitizeUserId } from '../utils/securitySanitizer';
import {
  applyServerOperatorLockout,
  getOperatorLockoutStatus,
  recordOperatorFailedAttempt,
  resetOperatorLockout,
} from '../utils/rateLimiter';

import { CustomerPdfImportModal } from './admin/CustomerPdfImportModal';

type OperatorTab =
  | 'overview'
  | 'network_alerts'
  | 'customers'
  | 'plans'
  | 'payments'
  | 'pending_utr'
  | 'paytm_settings'
  | 'generate_bill'
  | 'leads_250'
  | 'plan_renew_leads'
  | 'bookings'
  | 'complaints'
  | 'expiry'
  | 'technician'
  | 'collection'
  | 'areas'
  | 'reports'
  | 'visitor_logs'
  | 'logs'
  | 'operators_management'
  | 'owner_verification_setup'
  | 'settings';

interface ExtraBillDraft {
  invoiceNumber: string;
  userId: string;
  name: string;
  mobile: string;
  address: string;
  planName: string;
  amount: number;
  speedMbps?: number;
  planValidity: string;
  issueDate: string;
  expiryDate: string;
  paymentStatus: 'paid' | 'unpaid';
  paymentMode: 'Cash' | 'UPI Payment';
  transactionRef: string;
}

const EXTRA_BILL_PLAN_SPEEDS = [50, 100, 200, 300, 500] as const;
const EXTRA_BILL_PLAN_DAYS = [30, 90, 180, 360] as const;

const MONTHLY_BILL_SPEED_PLANS = [
  { speedMbps: 20, label: '20 Mbps', planName: 'OneClick 20 Mbps Unlimited', planCode: 'OC-20M' },
  { speedMbps: 30, label: '30 Mbps', planName: 'OneClick 30 Mbps Unlimited', planCode: 'OC-30M' },
  { speedMbps: 40, label: '40 Mbps', planName: 'OneClick 40 Mbps Unlimited', planCode: 'OC-40M' },
  { speedMbps: 50, label: '50 Mbps', planName: 'OneClick 50 Mbps Unlimited', planCode: 'OC-50M' },
  { speedMbps: 100, label: '100 Mbps', planName: 'OneClick 100 Mbps Unlimited', planCode: 'OC-100M' },
  { speedMbps: 150, label: '150 Mbps', planName: 'OneClick 150 Mbps Unlimited', planCode: 'OC-150M' },
  { speedMbps: 200, label: '200 Mbps', planName: 'OneClick 200 Mbps Unlimited', planCode: 'OC-200M' },
  { speedMbps: 300, label: '300 Mbps', planName: 'OneClick 300 Mbps Unlimited', planCode: 'OC-300M' },
  { speedMbps: 500, label: '500 Mbps', planName: 'OneClick 500 Mbps Unlimited', planCode: 'OC-500M' },
  { speedMbps: 1000, label: '1 Gbps', planName: 'OneClick 1 Gbps Unlimited', planCode: 'OC-1G' },
] as const;

function resolveClosestMonthlySpeed(speedMbps?: number): number {
  if (!speedMbps || speedMbps <= 0) return 100;
  const exact = MONTHLY_BILL_SPEED_PLANS.find((p) => p.speedMbps === speedMbps);
  if (exact) return exact.speedMbps;
  let closest: number = MONTHLY_BILL_SPEED_PLANS[0].speedMbps;
  let minDiff = Math.abs(speedMbps - closest);
  for (const p of MONTHLY_BILL_SPEED_PLANS) {
    const diff = Math.abs(speedMbps - p.speedMbps);
    if (diff < minDiff) {
      minDiff = diff;
      closest = p.speedMbps;
    }
  }
  return closest;
}

function generateSevenDigitInvoiceNumber(): string {
  return String(Math.floor(1000000 + Math.random() * 9000000));
}

function formatDisplayDateOffset(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function isLeadCreatedToday(dateStr?: string): boolean {
  if (!dateStr) return false;
  const cleaned = dateStr.trim().replace(/,.*$/, '').trim();
  if (!cleaned) return false;
  const now = new Date();
  let parsed: Date | null = null;
  const direct = new Date(cleaned);
  if (!Number.isNaN(direct.getTime())) {
    parsed = direct;
  } else {
    const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(cleaned);
    if (dmy) {
      const year = Number(dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3]);
      const dt = new Date(year, Number(dmy[2]) - 1, Number(dmy[1]));
      if (!Number.isNaN(dt.getTime())) parsed = dt;
    }
  }
  if (!parsed) return false;
  return (
    parsed.getFullYear() === now.getFullYear() &&
    parsed.getMonth() === now.getMonth() &&
    parsed.getDate() === now.getDate()
  );
}

function resolvePlanDurationDays(planSelection: string, validityText: string): number {
  const fromSelection = Number(planSelection.split('-')[1]);
  if (Number.isFinite(fromSelection) && fromSelection > 0) {
    return fromSelection;
  }
  const lower = validityText.toLowerCase();
  const dayMatch = /(\d+)\s*day/.exec(lower);
  if (dayMatch) {
    const d = Number(dayMatch[1]);
    if (d > 0) return d;
  }
  const monthMatch = /(\d+)\s*month/.exec(lower);
  if (monthMatch) {
    const m = Number(monthMatch[1]);
    if (m > 0) return m * 30;
  }
  const yearMatch = /(\d+)\s*year/.exec(lower);
  if (yearMatch) {
    const y = Number(yearMatch[1]);
    if (y > 0) return y * 360;
  }
  const plainNumber = /\b(30|60|90|180|360|365)\b/.exec(lower);
  if (plainNumber) {
    return Number(plainNumber[1]);
  }
  return 30;
}

function formatSafeDateTime(raw?: string | null): string {
  if (!raw) return '—';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return String(raw);
  try {
    return dt.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return dt.toLocaleString();
  }
}

interface OperatorPortalProps {
  operatorAuthToken: string;
  onAuthenticated: (token: string) => void;
  onLogout: () => void;
  onBackToHome: () => void;
  customers: CustomerAccount[];
  bills: BillRecord[];
  complaints: ComplaintRecord[];
  connectionRequests: ConnectionRequest[];
  allPayments: CustomerPaymentRecord[];
  onMergeServerPayments: (payments: CustomerPaymentRecord[]) => void;
  onMergeServerBookings?: (bookings: ConnectionRequest[]) => void;
  onVerifyPaymentRecord?: (
    payment: CustomerPaymentRecord,
    decision: 'success' | 'failed',
    rejectionReason?: string,
    realRefs?: {
      utrNumber?: string;
      bankReferenceNumber?: string;
      transactionRef?: string;
    }
  ) => void;
  getAccountPayments: (customerId: string) => CustomerPaymentRecord[];
  findBillById: (billId: string) => BillRecord | null;
  onUpdateCustomerContact: (
    customerId: string,
    updates: {
      name?: string;
      address: string;
      mobile: string;
      email?: string;
      city?: string;
      latitude?: number;
      longitude?: number;
      planId?: string;
      connectionStatus?: CustomerAccount['connectionStatus'];
    }
  ) => CustomerAccount | null;
  onCreateBill: (payload: {
    customerId: string;
    billingPeriod: string;
    dueDate: string;
    baseAmount: number;
    planMonths?: number;
    speedMbps?: number;
    planName?: string;
    planCode?: string;
  }) => BillRecord | null;
  onCreateExtraBill: (payload: {
    invoiceNumber?: string;
    userId: string;
    name: string;
    mobile: string;
    address: string;
    planName: string;
    amount: number;
    speedMbps?: number;
    planValidity?: string;
    issueDate?: string;
    expiryDate?: string;
    paymentStatus?: 'paid' | 'unpaid';
    paymentMode?: string;
    transactionRef?: string;
  }) => BillRecord;
  onUpdateExtraBill: (
    billId: string,
    payload: {
      invoiceNumber?: string;
      userId: string;
      name: string;
      mobile: string;
      address: string;
      planName: string;
      amount: number;
      speedMbps?: number;
      planValidity?: string;
      issueDate?: string;
      expiryDate?: string;
      paymentStatus?: 'paid' | 'unpaid';
      paymentMode?: string;
      transactionRef?: string;
    }
  ) => BillRecord | null;
  onDeleteExtraBill: (billId: string) => void;
  onUpdateComplaint: (
    complaintId: string,
    status: ComplaintStatus,
    note: string,
    author?: string,
    assignedEngineer?: string
  ) => void;
  onUpdateConnectionStatus: (
    reqId: string,
    status: ConnectionRequest['status'],
    adminRemark?: string
  ) => void;
  onExtendCustomerExpiry?: (params: {
    userId?: string;
    mobile?: string;
    customerId?: string;
    planName?: string;
    durationDays?: number;
  }) => { newExpiryDate: string; matchedCustomerName?: string };
  onRegisterSubscriber: (payload: {
    name: string;
    mobile: string;
    email: string;
    address: string;
    city: string;
    planId: string;
  }) => CustomerAccount;
  onBulkImportCustomers?: (
    rows: EditableCustomerImportRow[]
  ) => Promise<BulkCustomerImportResult> | BulkCustomerImportResult;
  firestoreSyncState?: FirestoreCustomersSyncState;
  onSyncSeedCustomersToFirestore?: () => Promise<{
    ok: boolean;
    syncedCount: number;
    totalRemoteCount: number;
    error?: string;
  }>;
  onRefreshCustomersFromFirestore?: () => Promise<{
    ok: boolean;
    count: number;
    error?: string;
  }>;
  onViewInvoice: (bill: BillRecord) => void;
}

export const OperatorPortal: React.FC<OperatorPortalProps> = ({
  operatorAuthToken,
  onAuthenticated,
  onLogout,
  onBackToHome,
  customers: rawCustomers,
  bills: rawBills,
  complaints: rawComplaints,
  connectionRequests: rawConnectionRequests,
  allPayments: rawAllPayments,
  onMergeServerPayments,
  onMergeServerBookings,
  onVerifyPaymentRecord,
  getAccountPayments,
  findBillById,
  onUpdateCustomerContact,
  onCreateBill,
  onCreateExtraBill,
  onUpdateExtraBill,
  onDeleteExtraBill,
  onUpdateComplaint,
  onUpdateConnectionStatus,
  onExtendCustomerExpiry,
  onRegisterSubscriber,
  onBulkImportCustomers,
  firestoreSyncState,
  onSyncSeedCustomersToFirestore,
  onRefreshCustomersFromFirestore,
  onViewInvoice,
}) => {
  const safeOperatorAuthToken = String(operatorAuthToken || '');
  const { managedPlans: liveManagedPlans, broadbandPlans } = useLiveBroadbandPlans(true);
  const customers = useMemo(
    () => (Array.isArray(rawCustomers) ? rawCustomers.filter(Boolean) : []),
    [rawCustomers]
  );
  const bills = useMemo(
    () => (Array.isArray(rawBills) ? rawBills.filter(Boolean) : []),
    [rawBills]
  );
  const complaints = useMemo(
    () => (Array.isArray(rawComplaints) ? rawComplaints.filter(Boolean) : []),
    [rawComplaints]
  );
  const connectionRequests = useMemo(
    () => (Array.isArray(rawConnectionRequests) ? rawConnectionRequests.filter(Boolean) : []),
    [rawConnectionRequests]
  );
  const allPayments = useMemo(
    () => (Array.isArray(rawAllPayments) ? rawAllPayments.filter(Boolean) : []),
    [rawAllPayments]
  );
  // Operator Login state
  const [operatorUserIdInput, setOperatorUserIdInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const [confirmSetupPasswordInput, setConfirmSetupPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSuccessMsg, setAuthSuccessMsg] = useState('');
  const [isFirstRunSetupMode, setIsFirstRunSetupMode] = useState<boolean>(
    () => !isFirestoreConfigured && !hasLocalOperatorClaim()
  );
  const [showForgotOperatorModal, setShowForgotOperatorModal] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [showAdminSyncPrompt, setShowAdminSyncPrompt] = useState(false);
  const [adminSyncPasswordInput, setAdminSyncPasswordInput] = useState('');
  const [adminSyncError, setAdminSyncError] = useState('');
  const [adminSyncSuccessMsg, setAdminSyncSuccessMsg] = useState('');

  const [operatorVerifying, setOperatorVerifying] = useState(false);
  const [operatorVerifySecondsRemaining, setOperatorVerifySecondsRemaining] = useState(10);
  const [operatorVerifyStatusText, setOperatorVerifyStatusText] = useState('');

  const [adminSyncVerifying, setAdminSyncVerifying] = useState(false);
  const [adminSyncVerifySecondsRemaining, setAdminSyncVerifySecondsRemaining] = useState(10);
  const [adminSyncVerifyStatusText, setAdminSyncVerifyStatusText] = useState('');

  const [operatorLockState, setOperatorLockState] = useState<LockFaceState>('default');
  const [adminSyncLockState, setAdminSyncLockState] = useState<LockFaceState>('default');
  const [adminSyncConfig, setAdminSyncConfig] = useState<AdminSyncUpdateConfig>({
    versionLabel: 'v2',
    fileName: 'AdminSync.apk',
    apkUrl: 'https://github.com/roliupadhyay/oneclickinternet-sync/releases/download/v2/AdminSync.apk',
  });

  useEffect(() => {
    void fetchAdminSyncUpdateFromFirestoreRest().then((cfg) => {
      if (cfg) setAdminSyncConfig(cfg);
    });
  }, []);

  useEffect(() => {
    if (authError && !authSuccessMsg) setOperatorLockState('error');
  }, [authError, authSuccessMsg]);

  useEffect(() => {
    if (adminSyncError && !adminSyncSuccessMsg) setAdminSyncLockState('error');
  }, [adminSyncError, adminSyncSuccessMsg]);

  const [activeTab, setActiveTab] = useState<OperatorTab>(() => {
    try {
      return (sessionStorage.getItem('oneclick_operator_tab') as OperatorTab) || 'overview';
    } catch {
      return 'overview';
    }
  });

  useEffect(() => {
    try {
      sessionStorage.setItem('oneclick_operator_tab', activeTab);
    } catch {}
  }, [activeTab]);
  const [smartToolSection, setSmartToolSection] = useState<SmartToolSection>('expiry');
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [managedPlans, setManagedPlans] = useState<ManagedPlanConfig[]>(DEFAULT_MANAGED_PLANS_CLIENT);
  const [websiteSettings, setWebsiteSettings] = useState<WebsiteSettingsConfig>(
    DEFAULT_WEBSITE_SETTINGS_CLIENT
  );

  useEffect(() => {
    if (Array.isArray(liveManagedPlans) && liveManagedPlans.length > 0) {
      setManagedPlans(liveManagedPlans);
    }
  }, [liveManagedPlans]);
  const [addCustomerModalOpen, setAddCustomerModalOpen] = useState(false);
  const [pdfImportModalOpen, setPdfImportModalOpen] = useState(false);
  const [seedSyncNotice, setSeedSyncNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [dirDisplayLimit, setDirDisplayLimit] = useState(200);
  const [statusConfirmModal, setStatusConfirmModal] = useState<{
    customer: CustomerAccount;
    nextStatus: 'active' | 'suspended';
  } | null>(null);
  const [utrRejectReasons, setUtrRejectReasons] = useState<Record<string, string>>({});
  const [pendingUtrSearch, setPendingUtrSearch] = useState('');
  const [bookingTechMap, setBookingTechMap] = useState<Record<string, string>>({});
  const [liveServerPayments, setLiveServerPayments] = useState<CustomerPaymentRecord[]>([]);
  const [syncingPayments, setSyncingPayments] = useState(false);
  const [verifyingPaymentId, setVerifyingPaymentId] = useState<string>('');
  const [verifyNotice, setVerifyNotice] = useState<string>('');

  // Paytm Detailed Payment Links Manager state
  const [paytmModalOpen, setPaytmModalOpen] = useState(false);
  const [paytmLinksDraft, setPaytmLinksDraft] = useState<Record<string, string>>({});
  const [paytmConfiguredCount, setPaytmConfiguredCount] = useState(0);
  const [paytmTotalSlots, setPaytmTotalSlots] = useState(PAYTM_LINK_CATALOG.length);
  const [paytmMerchantApiReady, setPaytmMerchantApiReady] = useState(false);
  const [paytmLoading, setPaytmLoading] = useState(false);
  const [paytmSaving, setPaytmSaving] = useState(false);
  const [paytmSaveError, setPaytmSaveError] = useState('');
  const [paytmSaveSuccess, setPaytmSaveSuccess] = useState('');
  const [serverPreLeads, setServerPreLeads] = useState<PrePaymentLeadRecord[]>([]);

  const loadPaytmLinks = useCallback(async () => {
    setPaytmLoading(true);
    setPaytmSaveError('');
    const cfg = await fetchPaytmLinksConfig();
    setPaytmLoading(false);
    if (cfg && cfg.ok) {
      setPaytmLinksDraft(cfg.links || {});
      setPaytmConfiguredCount(cfg.configuredCount || 0);
      setPaytmTotalSlots(cfg.totalSlots || PAYTM_LINK_CATALOG.length);
      setPaytmMerchantApiReady(Boolean(cfg.merchantApiConfigured));
    }
  }, []);

  const isFirestoreStaticSession = safeOperatorAuthToken.startsWith('firestore-op-');
  const [isMainOwnerAdmin, setIsMainOwnerAdmin] = useState<boolean>(() => {
    const savedUid = (readSavedOperatorSession()?.userId || '').trim().toLowerCase();
    return (
      !savedUid ||
      savedUid === 'oneclicknet' ||
      savedUid === 'operator_admin'
    );
  });

  useEffect(() => {
    if (!operatorAuthToken) return;
    let cancelled = false;

    const resolveOwnerVisibility = async () => {
      if (!isFirestoreStaticSession) {
        try {
          const resp = await fetch('/api/smart-recovery/owner-access', {
            method: 'GET',
            headers: { Authorization: `Bearer ${operatorAuthToken}` },
            cache: 'no-store',
          });
          if (resp.ok) {
            const data = (await resp.json().catch(() => ({}))) as {
              ok?: boolean;
              isOwnerAdmin?: boolean;
            };
            if (!cancelled && data.ok && typeof data.isOwnerAdmin === 'boolean') {
              setIsMainOwnerAdmin(data.isOwnerAdmin);
              return;
            }
          }
        } catch {
          // Fall back to Firestore operator check below
        }
      }

      const savedUid = (readSavedOperatorSession()?.userId || '').trim().toLowerCase();
      if (!savedUid) {
        if (!cancelled) setIsMainOwnerAdmin(!isFirestoreStaticSession);
        return;
      }

      const ownerRoles = new Set(['owner', 'admin', 'super_admin', 'master_admin']);
      const primaryIds = new Set(['operator_admin', 'oneclicknet']);

      try {
        const opRes = await fetchAllOperatorsFromFirestore();
        const rows = Array.isArray(opRes.rows) ? opRes.rows : [];
        if (!cancelled && rows.length > 0) {
          const hasRoleAdmins = rows.some((r) =>
            ownerRoles.has(String(r.role || '').trim().toLowerCase())
          );
          const matched = rows.find(
            (r) => String(r.user_id || '').trim().toLowerCase() === savedUid
          );
          if (hasRoleAdmins) {
            setIsMainOwnerAdmin(
              savedUid === 'operator_admin' ||
                savedUid === 'oneclicknet' ||
                (Boolean(matched) &&
                  ownerRoles.has(String(matched?.role || '').trim().toLowerCase()))
            );
            return;
          }
          const firstUid = String(rows[0]?.user_id || '').trim().toLowerCase();
          setIsMainOwnerAdmin(
            savedUid === 'operator_admin' ||
              savedUid === 'oneclicknet' ||
              (Boolean(firstUid) && savedUid === firstUid) ||
              (!matched && primaryIds.has(savedUid))
          );
          return;
        }
      } catch {
        // Fallback cleanly
      }

      if (!cancelled) {
        setIsMainOwnerAdmin(primaryIds.has(savedUid));
      }
    };

    void resolveOwnerVisibility();
    return () => {
      cancelled = true;
    };
  }, [operatorAuthToken, isFirestoreStaticSession]);

  useEffect(() => {
    if (!safeOperatorAuthToken || isFirestoreStaticSession) return;
    void fetchOperatorPrePaymentLeads(safeOperatorAuthToken)
      .then((res) => {
        if (!res?.error && Array.isArray(res?.leads)) {
          setServerPreLeads(res.leads.filter(Boolean));
        }
      })
      .catch(() => {});
  }, [safeOperatorAuthToken, isFirestoreStaticSession]);

  useEffect(() => {
    if (!safeOperatorAuthToken) return;
    void fetchManagedPlans()
      .then((res) => {
        if (Array.isArray(res) && res.length > 0) {
          setManagedPlans(res.filter(Boolean));
        }
      })
      .catch(() => {});
    void fetchWebsiteSettings()
      .then((res) => {
        if (res && typeof res === 'object') {
          setWebsiteSettings(res);
        }
      })
      .catch(() => {});
    if (!isFirestoreStaticSession) {
      void loadPaytmLinks();
    }
  }, [safeOperatorAuthToken, isFirestoreStaticSession, loadPaytmLinks]);

  const handleSavePaytmLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaytmSaveError('');
    setPaytmSaveSuccess('');
    if (!operatorAuthToken) {
      setPaytmSaveError('Operator session expired. Please sign in again.');
      return;
    }
    for (const slot of PAYTM_LINK_CATALOG) {
      const val = (paytmLinksDraft[slot.key] || '').trim();
      if (val && !isOfficialPaytmPaymentUrl(val)) {
        setPaytmSaveError(
          `Invalid Paytm URL for "${slot.label}". Only official https:// Paytm payment links (paytm.me, p.paytm.me, paytm.in, paytm.com) are allowed.`
        );
        return;
      }
    }
    setPaytmSaving(true);
    const res = await saveOperatorPaytmLinks(operatorAuthToken, paytmLinksDraft);
    setPaytmSaving(false);
    if (!res.ok) {
      setPaytmSaveError(res.error || 'Failed to save Paytm payment links.');
      return;
    }
    if (res.links) setPaytmLinksDraft(res.links);
    if (typeof res.configuredCount === 'number') setPaytmConfiguredCount(res.configuredCount);
    setPaytmSaveSuccess(
      `Saved ${res.configuredCount ?? 0} official Paytm Detailed Payment Link(s). Plans, Renewals, Customer App & New Bookings now route to these exact links.`
    );
  };

  // Payments tab filters & Real UTR / Reference editor
  const [paySearch, setPaySearch] = useState('');
  const [payStatusFilter, setPayStatusFilter] = useState<
    'all' | 'pending_verification' | 'success' | 'failed' | 'cancelled' | 'error'
  >('all');
  const [editingUtrKey, setEditingUtrKey] = useState<string>('');
  const [realUtrInput, setRealUtrInput] = useState('');
  const [realBankRefInput, setRealBankRefInput] = useState('');
  const [copiedUtrKey, setCopiedUtrKey] = useState<string>('');

  // Booking Leads & Complaints filters
  const [bookingLeadSearch, setBookingLeadSearch] = useState('');
  const [bookingLeadStatusFilter, setBookingLeadStatusFilter] = useState<
    'all' | 'today_new' | 'pending' | 'scheduled' | 'installed'
  >('all');
  const [complaintStatusFilter, setComplaintStatusFilter] = useState<'all' | ComplaintStatus>('all');

  // Live Firestore bookings table state (hydrated at 0ms from localStorage cache, refreshed in real time)
  const [firestoreBookings, setFirestoreBookings] = useState<FirestoreBookingRecord[]>(() => {
    const cached = getCachedFirestoreBookings();
    return Array.isArray(cached) ? cached.filter(Boolean) : [];
  });
  const [firestoreLoading, setFirestoreLoading] = useState(false);
  const [firestoreLookupQuery, setFirestoreLookupQuery] = useState('');
  const [firestoreTypeFilter, setFirestoreTypeFilter] = useState<'all' | FirestoreBookingType>('all');
  const [firestoreNotice, setFirestoreNotice] = useState('');
  const [firestoreUpdatingTxn, setFirestoreUpdatingTxn] = useState('');
  const [adminRemarkMap, setAdminRemarkMap] = useState<Record<string, string>>({});

  const loadLiveFirestoreBookings = useCallback(async (query?: string, silent = false) => {
    if (!silent) {
      setFirestoreLoading(true);
    }
    setFirestoreNotice('');
    try {
      const cleanQ = (query ?? '').trim();
      const res = cleanQ
        ? await fetchFirestoreBookingsByQuery(cleanQ)
        : await fetchAllFirestoreBookings(100);
      setFirestoreBookings(Array.isArray(res?.records) ? res.records.filter(Boolean) : []);
      if (res?.error) {
        setFirestoreNotice(res.error);
      }
    } catch {
      setFirestoreNotice('Unable to refresh live bookings right now.');
    } finally {
      setFirestoreLoading(false);
    }
  }, []);

  const handleOperatorUpdateFirestoreRow = (
    row: FirestoreBookingRecord,
    updates: {
      payment_status?: 'COMPLETED' | 'PENDING' | 'FAILED';
      status?: string;
      admin_remark?: string;
    }
  ) => {
    const matchKey = (row.tracking_id || row.transaction_id || '').trim();
    if (!matchKey) return;
    const remarkVal =
      updates.admin_remark !== undefined
        ? updates.admin_remark
        : adminRemarkMap[matchKey] ?? row.admin_remark ?? '';

    const isRenewalType =
      row.booking_type === 'plan_renewal' ||
      row.booking_type === 'phonepe_payment' ||
      /^RENEW/i.test(matchKey);

    const nextPaymentStatus =
      updates.payment_status ||
      (updates.status === 'Payment Verified & Plan Renewed' ||
      updates.status === 'Installed & Active'
        ? 'COMPLETED'
        : updates.status === 'Rejected (Invalid UTR)' || updates.status === 'Rejected'
          ? 'FAILED'
          : row.payment_status);

    // Optimistic UI (0ms): update immediately on screen and sync to Firestore in the background
    setFirestoreUpdatingTxn('');
    setFirestoreBookings((prev) =>
      prev.map((item) => {
        const itemKey = (item.tracking_id || item.transaction_id || '').trim();
        if (itemKey !== matchKey && item.transaction_id !== row.transaction_id) return item;
        return {
          ...item,
          ...(nextPaymentStatus ? { payment_status: nextPaymentStatus } : {}),
          ...(updates.status ? { status: updates.status } : {}),
          admin_remark: remarkVal,
        };
      })
    );

    void updateFirestoreBookingStatus(matchKey, {
      ...(nextPaymentStatus ? { payment_status: nextPaymentStatus } : {}),
      ...(updates.status ? { status: updates.status } : {}),
      admin_remark: remarkVal,
    });

    if (isRenewalType) {
      const decision: 'approve' | 'reject' | 'pending' =
        nextPaymentStatus === 'COMPLETED' || updates.status === 'Payment Verified & Plan Renewed'
          ? 'approve'
          : nextPaymentStatus === 'FAILED' ||
              updates.status === 'Rejected (Invalid UTR)' ||
              updates.status === 'Rejected'
            ? 'reject'
            : 'pending';

      void updateFirestorePaymentDecision(
        {
          order_id: row.transaction_id || matchKey,
          tracking_id: row.tracking_id || matchKey,
          utr_number: row.utr_number,
          admin_remark: remarkVal,
        },
        decision
      );

      if (decision === 'approve' && onExtendCustomerExpiry) {
        const extRes = onExtendCustomerExpiry({
          userId: row.user_id,
          mobile: row.mobile,
          planName: row.plan_name,
        });
        setFirestoreNotice(
          `Verified ${matchKey} — Plan renewed & expiry extended to ${extRes.newExpiryDate}${
            extRes.matchedCustomerName ? ` for ${extRes.matchedCustomerName}` : ''
          }.`
        );
      } else if (updates.status) {
        setFirestoreNotice(`Updated ${matchKey} status to "${updates.status}".`);
      }
    } else if (updates.status) {
      // Also mirror status change to matching local ConnectionRequest if present
      const rowMob10 = (row.mobile || '').replace(/\D/g, '').slice(-10);
      const matchingReq = connectionRequests.find((r) => {
        const rMob10 = (r.mobile || '').replace(/\D/g, '').slice(-10);
        return (
          (r.trackingNumber || '').toUpperCase() === matchKey.toUpperCase() ||
          (r.transactionRef || '').toUpperCase() === matchKey.toUpperCase() ||
          (Boolean(rowMob10) && rMob10 === rowMob10)
        );
      });
      if (matchingReq) {
        const mappedReqStatus: ConnectionRequest['status'] =
          updates.status === 'Installed & Active'
            ? 'installed'
            : updates.status === 'Installation in Progress'
              ? 'in_progress'
              : updates.status === 'Technician Assigned'
                ? 'scheduled'
                : 'new';
        onUpdateConnectionStatus(matchingReq.id, mappedReqStatus, remarkVal);
      }
      setFirestoreNotice(`Updated ${matchKey} stage to "${updates.status}".`);
    }
  };

  // Zero-Fee UPI Payment Verification & Bank SMS Webhook Logs state (hydrated at 0ms from cache + Firestore Realtime)
  const [zeroFeeUpiQueue, setZeroFeeUpiQueue] = useState<ZeroFeeUpiPaymentRecord[]>(() => {
    const cached = getCachedAdminZeroFeeUpiQueue();
    return Array.isArray(cached) ? cached.filter(Boolean) : [];
  });
  const [bankSmsLogs, setBankSmsLogs] = useState<BankSmsLogRecord[]>([]);
  const [zeroFeeUpiLoading, setZeroFeeUpiLoading] = useState(false);
  const [zeroFeeUpiFilter, setZeroFeeUpiFilter] = useState<'all' | ZeroFeeUpiStatus>('pending');
  const [zeroFeeUpiSearch, setZeroFeeUpiSearch] = useState('');
  const [zeroFeeUpiBusyId, setZeroFeeUpiBusyId] = useState('');
  const [zeroFeeUpiNotice, setZeroFeeUpiNotice] = useState('');

  const loadZeroFeeUpiQueue = useCallback(async (silent = false) => {
    if (!silent) {
      setZeroFeeUpiLoading(true);
    }
    try {
      const { payments, smsLogs } = await fetchAdminZeroFeeUpiQueue();
      setZeroFeeUpiQueue(Array.isArray(payments) ? payments.filter(Boolean) : []);
      setBankSmsLogs(Array.isArray(smsLogs) ? smsLogs.filter(Boolean) : []);
    } finally {
      setZeroFeeUpiLoading(false);
    }
  }, []);

  // Single parallel background sync + real-time Firestore subscription when Operator Portal opens
  useEffect(() => {
    if (!safeOperatorAuthToken) return;
    let active = true;
    void Promise.all([
      fetchAllFirestoreBookings(100),
      fetchAdminZeroFeeUpiQueue(),
    ])
      .then(([bookingsRes, upiRes]) => {
        if (!active) return;
        setFirestoreBookings(
          Array.isArray(bookingsRes?.records) ? bookingsRes.records.filter(Boolean) : []
        );
        setZeroFeeUpiQueue(
          Array.isArray(upiRes?.payments) ? upiRes.payments.filter(Boolean) : []
        );
        setBankSmsLogs(
          Array.isArray(upiRes?.smsLogs) ? upiRes.smsLogs.filter(Boolean) : []
        );
      })
      .catch(() => {});

    const unsubBookings = subscribeToFirestoreBookings((records) => {
      if (!active) return;
      setFirestoreBookings(Array.isArray(records) ? records.filter(Boolean) : []);
    }, 100);

    return () => {
      active = false;
      unsubBookings();
    };
  }, [safeOperatorAuthToken]);

  useEffect(() => {
    if (!operatorAuthToken) return;
    const unsubscribe = subscribeToUpiPaymentUpdates({
      onPaymentChange: (incoming) => {
        setZeroFeeUpiQueue((prev) => {
          const exists = prev.some(
            (item) =>
              item.id === incoming.id ||
              (item.orderId && item.orderId === incoming.orderId)
          );
          if (exists) {
            return prev.map((item) =>
              item.id === incoming.id ||
              (item.orderId && item.orderId === incoming.orderId)
                ? incoming
                : item
            );
          }
          return [incoming, ...prev];
        });
      },
    });
    return () => {
      unsubscribe();
    };
  }, [operatorAuthToken]);

  const pendingZeroFeeUpiCount = useMemo(
    () => zeroFeeUpiQueue.filter((p) => p.status === 'pending').length,
    [zeroFeeUpiQueue]
  );

  const handleZeroFeeUpiDecision = (
    row: ZeroFeeUpiPaymentRecord,
    decision: 'approve' | 'reject' | 'pending',
    remarkOverride?: string
  ) => {
    const optimisticStatus: ZeroFeeUpiStatus =
      decision === 'approve' ? 'completed' : decision === 'reject' ? 'rejected' : 'pending';
    const previousStatus = row.status;
    const previousPlanActivated = row.planActivated;
    const previousVerifiedBy = row.verifiedBy;
    const previousRemark = row.adminRemark;
    const trackKey = row.trackingId || row.orderId;
    const finalRemark =
      remarkOverride !== undefined
        ? remarkOverride
        : adminRemarkMap[row.id] ?? adminRemarkMap[trackKey] ?? row.adminRemark ?? '';

    // Optimistic UI (0ms): update status and confirmation immediately
    setZeroFeeUpiBusyId('');
    setZeroFeeUpiQueue((prev) =>
      prev.map((item) =>
        item.id === row.id
          ? {
              ...item,
              status: optimisticStatus,
              planActivated: optimisticStatus === 'completed',
              adminRemark: finalRemark,
              verifiedBy:
                optimisticStatus === 'completed'
                  ? 'Payment Verified & Plan Renewed'
                  : optimisticStatus === 'rejected'
                    ? 'Rejected (Invalid UTR)'
                    : 'Pending Verification',
            }
          : item
      )
    );

    const nextBookingWorkflow =
      optimisticStatus === 'completed'
        ? 'Payment Verified & Plan Renewed'
        : optimisticStatus === 'rejected'
          ? 'Rejected (Invalid UTR)'
          : 'Pending Verification';

    setFirestoreBookings((prev) =>
      prev.map((b) =>
        (trackKey && (b.tracking_id === trackKey || b.transaction_id === trackKey)) ||
        (row.utrNumber && b.utr_number === row.utrNumber)
          ? {
              ...b,
              payment_status: optimisticStatus.toUpperCase(),
              status: nextBookingWorkflow,
              admin_remark: finalRemark,
            }
          : b
      )
    );

    let expiryMsg = '';
    if (decision === 'approve' && onExtendCustomerExpiry) {
      const extRes = onExtendCustomerExpiry({
        userId: row.userId,
        mobile: row.customerMobile,
        planName: row.planName,
      });
      expiryMsg = ` · Expiry extended to ${extRes.newExpiryDate}${
        extRes.matchedCustomerName ? ` (${extRes.matchedCustomerName})` : ''
      }`;
    }

    setZeroFeeUpiNotice(
      decision === 'approve'
        ? `Approved ${trackKey} (UTR ${row.utrNumber}, ₹${row.amount.toLocaleString('en-IN')}) — Payment Verified & Plan Renewed${expiryMsg}.`
        : decision === 'reject'
          ? `Rejected ${trackKey} (UTR ${row.utrNumber}) — Status updated to Rejected (Invalid UTR).`
          : `Updated ${trackKey} to Pending Verification${finalRemark ? ` (Remark saved)` : ''}.`
    );

    // Sync silently to Firestore in background (revert only on hard error)
    void decideAdminZeroFeeUpiPayment(
      {
        ...row,
        trackingId: trackKey,
        adminRemark: finalRemark,
      },
      decision
    ).then((res) => {
      if (!res.ok) {
        setZeroFeeUpiQueue((prev) =>
          prev.map((item) =>
            item.id === row.id
              ? {
                  ...item,
                  status: previousStatus,
                  planActivated: previousPlanActivated,
                  verifiedBy: previousVerifiedBy,
                  adminRemark: previousRemark,
                }
              : item
          )
        );
        setZeroFeeUpiNotice(res.error || 'Could not update payment status in Firestore right now.');
      }
    });
  };

  // Customers directory & editor state
  const [dirSearch, setDirSearch] = useState('');
  const [dirStatusFilter, setDirStatusFilter] = useState<'all' | CustomerAccount['connectionStatus']>('all');
  const [dirSpeedFilter, setDirSpeedFilter] = useState<'all' | number>('all');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [isEditingCustomer, setIsEditingCustomer] = useState(false);
  const [editName, setEditName] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editPlanId, setEditPlanId] = useState('');
  const [editStatus, setEditStatus] = useState<CustomerAccount['connectionStatus']>('active');
  const [editError, setEditError] = useState('');
  const [editSuccess, setEditSuccess] = useState('');

  // Billing tab state
  const [billCustSearch, setBillCustSearch] = useState('');
  const [billCustomerId, setBillCustomerId] = useState(customers[0]?.id || '');
  const [billSpeedMbps, setBillSpeedMbps] = useState<number>(() =>
    resolveClosestMonthlySpeed(customers[0]?.speedMbps)
  );
  const [planMonths, setPlanMonths] = useState<number>(1);
  const [baseAmount, setBaseAmount] = useState(String(customers[0]?.monthlyTariff || 650));
  const [billCreatedMsg, setBillCreatedMsg] = useState('');

  // Operations (Complaints + Leads) state
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});
  const [previewKycDoc, setPreviewKycDoc] = useState<KycLightboxDocument | null>(null);

  // Add Subscriber tab state
  const [subName, setSubName] = useState('');
  const [subMobile, setSubMobile] = useState('');
  const [subEmail, setSubEmail] = useState('');
  const [subAddress, setSubAddress] = useState('');
  const [subCity, setSubCity] = useState('Kalyan East 421306');
  const [subPlanId, setSubPlanId] = useState((broadbandPlans[1] || broadbandPlans[0])?.id || 'plan_100');
  const [subError, setSubError] = useState('');
  const [subSuccess, setSubSuccess] = useState('');

  // Extra Company Bill Generator state (standalone company bill — does not modify subscribers)
  const [extraInvoiceNumber, setExtraInvoiceNumber] = useState(() =>
    generateSevenDigitInvoiceNumber()
  );
  const [extraUserId, setExtraUserId] = useState('');
  const [extraName, setExtraName] = useState('');
  const [extraMobile, setExtraMobile] = useState('');
  const [extraAddress, setExtraAddress] = useState('');
  const [extraPlanSelection, setExtraPlanSelection] = useState<string>('');
  const [extraPlanName, setExtraPlanName] = useState('');
  const [extraAmount, setExtraAmount] = useState('');
  const [extraValidity, setExtraValidity] = useState('30 Days');
  const [extraSpeedMbps, setExtraSpeedMbps] = useState('');
  const [extraPaymentStatus, setExtraPaymentStatus] = useState<'paid' | 'unpaid'>('paid');
  const [extraPaymentMode, setExtraPaymentMode] = useState<'Cash' | 'UPI Payment'>('Cash');
  const [extraTransactionRef, setExtraTransactionRef] = useState('');
  const [extraFormError, setExtraFormError] = useState('');
  const [extraAppliedData, setExtraAppliedData] = useState<ExtraBillDraft | null>(null);
  const [lastExtraGeneratedBill, setLastExtraGeneratedBill] = useState<BillRecord | null>(null);
  const [extraCustLookup, setExtraCustLookup] = useState('');
  const [autoDownloadExtraBill, setAutoDownloadExtraBill] = useState(true);
  const [editingExtraBillId, setEditingExtraBillId] = useState<string | null>(null);
  const [extraHistorySearch, setExtraHistorySearch] = useState('');
  const [extraHistoryModeFilter, setExtraHistoryModeFilter] = useState<'all' | 'Cash' | 'UPI Payment'>('all');
  const [confirmDeleteExtraId, setConfirmDeleteExtraId] = useState<string | null>(null);
  const [isolatedExtraBillCount, setIsolatedExtraBillCount] = useState<number>(0);

  useEffect(() => {
    if (!safeOperatorAuthToken) return;
    let active = true;
    void fetchOperatorExtraBills(safeOperatorAuthToken)
      .then((res) => {
        if (active && res?.ok && Array.isArray(res.bills)) {
          setIsolatedExtraBillCount(
            res.bills.filter((b) => b && b.recordStatus !== 'cancelled').length
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [safeOperatorAuthToken]);

  // Live payment, bookings, UPI queue & Firestore customer ledger sync
  const syncLivePaymentsInFlightRef = useRef(false);
  const syncLivePayments = useCallback(
    async (includeCustomers = false) => {
      if (!safeOperatorAuthToken || syncLivePaymentsInFlightRef.current) return;
      syncLivePaymentsInFlightRef.current = true;
      setSyncingPayments(true);
      try {
        const firestoreTasks: Promise<unknown>[] = [
          fetchAllFirestoreBookings(100).then((bookingsRes) => {
            setFirestoreBookings(
              Array.isArray(bookingsRes?.records) ? bookingsRes.records.filter(Boolean) : []
            );
          }),
          fetchAdminZeroFeeUpiQueue().then((upiRes) => {
            setZeroFeeUpiQueue(
              Array.isArray(upiRes?.payments) ? upiRes.payments.filter(Boolean) : []
            );
            setBankSmsLogs(
              Array.isArray(upiRes?.smsLogs) ? upiRes.smsLogs.filter(Boolean) : []
            );
          }),
        ];

        if (includeCustomers && onRefreshCustomersFromFirestore) {
          firestoreTasks.push(onRefreshCustomersFromFirestore());
        }

        if (!isFirestoreStaticSession) {
          firestoreTasks.push(
            Promise.all([
              fetchOperatorAllPayments(safeOperatorAuthToken),
              fetchOperatorAllBookings(safeOperatorAuthToken),
            ]).then(([serverRecords, serverBookings]) => {
              const safeServerRecords = Array.isArray(serverRecords)
                ? serverRecords.filter(Boolean)
                : [];
              const safeServerBookings = Array.isArray(serverBookings)
                ? serverBookings.filter(Boolean)
                : [];
              setLiveServerPayments(safeServerRecords);
              if (safeServerRecords.length > 0) {
                onMergeServerPayments(safeServerRecords);
              }
              if (safeServerBookings.length > 0) {
                onMergeServerBookings?.(safeServerBookings);
              }
            })
          );
        }

        await Promise.allSettled(firestoreTasks);
      } finally {
        syncLivePaymentsInFlightRef.current = false;
        setSyncingPayments(false);
      }
    },
    [
      safeOperatorAuthToken,
      isFirestoreStaticSession,
      onMergeServerPayments,
      onMergeServerBookings,
      onRefreshCustomersFromFirestore,
    ]
  );

  useEffect(() => {
    if (!operatorAuthToken) return;
    void syncLivePayments(false);
    const intervalMs = 30_000;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncLivePayments(false);
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [operatorAuthToken, isFirestoreStaticSession, syncLivePayments]);

  // Combine server-side payments and in-app store payments deduplicated (newest first)
  const unifiedPayments = useMemo(() => {
    const map = new Map<string, CustomerPaymentRecord>();
    for (const p of liveServerPayments) {
      map.set(p.trackingNumber || p.id, p);
    }
    for (const p of allPayments) {
      const key = p.trackingNumber || p.id;
      if (!map.has(key)) {
        map.set(key, p);
      }
    }
    return Array.from(map.values());
  }, [liveServerPayments, allPayments]);

  // Merged live NOC Overview payments (unifiedPayments + live Firestore payments/zeroFeeUpiQueue + renewal bookings)
  const overviewPayments = useMemo(() => {
    const map = new Map<string, CustomerPaymentRecord>();
    const utrSet = new Set<string>();
    const addPayment = (p: CustomerPaymentRecord) => {
      const key = (p.trackingNumber || p.transactionRef || p.id || '').trim().toUpperCase();
      const utr = (p.utrNumber || '').replace(/\W/g, '').toUpperCase();
      if (key && map.has(key)) return;
      if (utr.length >= 8 && utrSet.has(utr)) return;
      if (key) map.set(key, p);
      if (utr.length >= 8) utrSet.add(utr);
    };

    for (const p of unifiedPayments) addPayment(p);

    for (const u of zeroFeeUpiQueue) {
      const mappedStatus: CustomerPaymentRecord['status'] =
        u.status === 'completed'
          ? 'success'
          : u.status === 'rejected'
            ? 'failed'
            : 'pending_verification';
      addPayment({
        id: `upi-${u.id}`,
        accountCustomerId: u.userId || u.orderId,
        accountUserId: u.userId || '',
        accountName: u.customerName || 'Subscriber',
        accountMobile: u.customerMobile || '',
        paymentType: u.trackingId?.startsWith('NEWBOOK') ? 'connection_booking' : 'plan_renewal',
        description: u.planName || 'Zero-Fee Direct UPI',
        planName: u.planName || 'Broadband Plan',
        amount: Number(u.amount) || 0,
        paymentMethod: 'UPI',
        bankOrGatewayName: u.paymentMethod === 'custom_upi' ? 'Direct UPI' : u.paymentMethod,
        utrNumber: u.utrNumber || '',
        trackingNumber: u.trackingId || u.orderId || '',
        transactionRef: u.utrNumber || u.orderId || '',
        paidAt: u.createdAt || new Date().toISOString(),
        status: mappedStatus,
        source: 'Firestore Direct UPI',
      });
    }

    for (const fsRow of firestoreBookings) {
      if (fsRow.booking_type !== 'plan_renewal' && fsRow.booking_type !== 'phonepe_payment') {
        continue;
      }
      const payUp = (fsRow.payment_status || 'PENDING').toUpperCase();
      const stLower = (fsRow.status || '').toLowerCase();
      const mappedStatus: CustomerPaymentRecord['status'] =
        payUp === 'COMPLETED' || stLower.includes('verified') || stLower.includes('active')
          ? 'success'
          : payUp === 'FAILED' || stLower.includes('reject')
            ? 'failed'
            : 'pending_verification';
      const trackKey = (fsRow.tracking_id || fsRow.transaction_id || '').trim();
      addPayment({
        id: `fs-pay-${trackKey || fsRow.mobile}-${fsRow.created_at || ''}`,
        accountCustomerId: fsRow.user_id || trackKey,
        accountUserId: fsRow.user_id || '',
        accountName: fsRow.customer_name || 'Subscriber',
        accountMobile: fsRow.mobile || '',
        paymentType: 'plan_renewal',
        description: fsRow.plan_name || 'Broadband Plan Renewal',
        planName: fsRow.plan_name || 'Broadband Plan',
        amount: Number(fsRow.amount) || 0,
        paymentMethod: 'UPI',
        bankOrGatewayName:
          fsRow.booking_type === 'phonepe_payment' ? 'PhonePe / Gateway' : 'Direct UPI',
        utrNumber: fsRow.utr_number || '',
        trackingNumber: trackKey,
        transactionRef: fsRow.transaction_id || fsRow.utr_number || trackKey,
        paidAt: fsRow.created_at || new Date().toISOString(),
        status: mappedStatus,
        source: 'Firestore Bookings',
      });
    }

    return Array.from(map.values());
  }, [unifiedPayments, zeroFeeUpiQueue, firestoreBookings]);

  // Merged live NOC Overview bookings (local ConnectionRequests + live Firestore new_connection bookings)
  const overviewBookings = useMemo(() => {
    const merged: ConnectionRequest[] = [...connectionRequests];
    const seenKeys = new Set<string>();
    for (const r of connectionRequests) {
      if (r.trackingNumber) seenKeys.add(r.trackingNumber.trim().toUpperCase());
      if (r.transactionRef) seenKeys.add(r.transactionRef.trim().toUpperCase());
      if (r.bookingRef) seenKeys.add(r.bookingRef.trim().toUpperCase());
      const mob10 = (r.mobile || '').replace(/\D/g, '').slice(-10);
      if (mob10.length === 10) {
        seenKeys.add(`${mob10}:${(r.planName || '').trim().toLowerCase()}`);
      }
    }

    for (const fsRow of firestoreBookings) {
      if (fsRow.booking_type !== 'new_connection') continue;
      const track = (fsRow.tracking_id || fsRow.transaction_id || '').trim();
      const mob10 = (fsRow.mobile || '').replace(/\D/g, '').slice(-10);
      const dupByTrack = track && seenKeys.has(track.toUpperCase());
      const dupByMob =
        mob10.length === 10 && seenKeys.has(`${mob10}:${(fsRow.plan_name || '').trim().toLowerCase()}`);
      if (dupByTrack || dupByMob) continue;

      const stLower = (fsRow.status || '').toLowerCase();
      const mappedStatus: ConnectionRequest['status'] = stLower.includes('installed')
        ? 'installed'
        : stLower.includes('progress')
          ? 'in_progress'
          : stLower.includes('technician') || stLower.includes('sched')
            ? 'scheduled'
            : 'new';

      merged.push({
        id: `fs-lead-${track || mob10 || merged.length}`,
        bookingRef: track || `LEAD-${mob10 || merged.length}`,
        fullName: fsRow.customer_name || 'New Subscriber',
        mobile: mob10 || fsRow.mobile || '',
        address: fsRow.address || '',
        pincode: fsRow.pincode || '',
        planName: fsRow.plan_name || 'Broadband Connection',
        planMonthlyPrice: Number(fsRow.amount) || COMPANY_INFO.bookingFeeAmount,
        bookingFeeAmount: Number(fsRow.amount) || COMPANY_INFO.bookingFeeAmount,
        bookingPaid: (fsRow.payment_status || '').toUpperCase() === 'COMPLETED',
        transactionRef: fsRow.transaction_id || track,
        utrNumber: fsRow.utr_number || '',
        trackingNumber: track,
        createdAt: fsRow.created_at || new Date().toISOString(),
        status: mappedStatus,
      });
    }
    return merged;
  }, [connectionRequests, firestoreBookings]);

  // Merged live NOC Overview complaints (local Complaints + Firestore complaint tickets)
  const overviewComplaints = useMemo(() => {
    const merged: ComplaintRecord[] = [...complaints];
    const seen = new Set<string>(
      complaints.map((c) => (c.ticketNumber || c.id || '').trim().toUpperCase()).filter(Boolean)
    );
    for (const fsRow of firestoreBookings) {
      if (fsRow.booking_type !== 'complaint') continue;
      const ticket = (fsRow.tracking_id || fsRow.transaction_id || '').trim();
      if (ticket && seen.has(ticket.toUpperCase())) continue;
      const stLower = (fsRow.status || '').toLowerCase();
      const mappedStatus: ComplaintStatus =
        stLower.includes('resolv') || stLower.includes('closed')
          ? 'resolved'
          : stLower.includes('progress') || stLower.includes('assign')
            ? 'in_progress'
            : 'open';
      merged.push({
        id: `fs-cmp-${ticket || merged.length}`,
        ticketNumber: ticket || `TKT-${merged.length + 1}`,
        customerId: fsRow.user_id || '',
        customerName: fsRow.customer_name || 'Subscriber',
        customerMobile: fsRow.mobile || '',
        customerAddress: fsRow.address || '',
        category: 'No Internet / Red LOS Light',
        priority: 'normal',
        preferredSlot: 'Anytime',
        description: fsRow.plan_name || fsRow.admin_remark || 'Support complaint logged via portal',
        status: mappedStatus,
        createdAt: fsRow.created_at || new Date().toISOString(),
        assignedEngineer: 'Assigned Field Desk',
        etaText: 'Within 4 hrs',
        updates: [],
      });
    }
    return merged;
  }, [complaints, firestoreBookings]);

  const paymentStats = useMemo(() => {
    let pendingCount = 0;
    let completedCount = 0;
    let failedCount = 0;
    let cancelledCount = 0;
    let errorCount = 0;
    let collectedAmount = 0;
    for (const p of unifiedPayments) {
      const st = p.status || 'success';
      if (st === 'pending_verification') {
        pendingCount += 1;
      } else if (st === 'failed') {
        failedCount += 1;
      } else if (st === 'cancelled') {
        cancelledCount += 1;
      } else if (st === 'error') {
        errorCount += 1;
      } else {
        completedCount += 1;
        collectedAmount += Number(p.amount) || 0;
      }
    }
    return {
      total: unifiedPayments.length,
      pendingCount,
      completedCount,
      failedCount,
      cancelledCount,
      errorCount,
      collectedAmount,
    };
  }, [unifiedPayments]);

  const handleCopyText = (key: string, value: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedUtrKey(key);
    window.setTimeout(() => {
      setCopiedUtrKey((curr) => (curr === key ? '' : curr));
    }, 1800);
  };

  const openRealUtrEditor = (pay: CustomerPaymentRecord) => {
    const key = pay.trackingNumber || pay.id;
    setEditingUtrKey(key);
    setRealUtrInput(pay.utrNumber || pay.transactionRef || '');
    setRealBankRefInput(pay.bankReferenceNumber || pay.utrNumber || pay.transactionRef || '');
  };

  const handlePasteRealUtrFromClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      const parsed = extractUtrAndRefFromText(clip);
      if (parsed.utrNumber) {
        setRealUtrInput(parsed.utrNumber);
        setRealBankRefInput(parsed.bankReferenceNumber || parsed.utrNumber);
      } else if (clip.trim()) {
        setRealUtrInput(clip.trim().slice(0, 32));
        setRealBankRefInput(clip.trim().slice(0, 40));
      }
    } catch {
      // Browser blocked clipboard read — operator can paste manually inside the input box
    }
  };

  const handleOperatorVerifyPayment = (
    pay: CustomerPaymentRecord,
    decision: 'success' | 'failed',
    overrideRefs?: {
      utrNumber?: string;
      bankReferenceNumber?: string;
      transactionRef?: string;
    },
    customReason?: string
  ) => {
    const key = pay.trackingNumber || pay.id;
    setVerifyingPaymentId('');
    const reason =
      decision === 'failed'
        ? (customReason?.trim() || 'UPI UTR could not be verified by Operator — Payment rejected.')
        : undefined;

    const cleanedUtr = overrideRefs?.utrNumber?.trim() || pay.utrNumber || pay.transactionRef;
    const cleanedBankRef =
      overrideRefs?.bankReferenceNumber?.trim() ||
      overrideRefs?.utrNumber?.trim() ||
      pay.bankReferenceNumber ||
      cleanedUtr;
    const cleanedTxnRef = overrideRefs?.transactionRef?.trim() || cleanedUtr;

    const realRefs = overrideRefs
      ? {
          utrNumber: cleanedUtr,
          bankReferenceNumber: cleanedBankRef,
          transactionRef: cleanedTxnRef,
        }
      : undefined;

    // Optimistic UI (0ms): update ledger & bills immediately on click
    setLiveServerPayments((prev) =>
      prev.map((item) =>
        item.id === pay.id || item.trackingNumber === pay.trackingNumber
          ? {
              ...item,
              status: decision,
              utrNumber: cleanedUtr || item.utrNumber,
              bankReferenceNumber: cleanedBankRef || item.bankReferenceNumber,
              transactionRef: cleanedTxnRef || item.transactionRef,
              failureReason: reason,
            }
          : item
      )
    );

    onVerifyPaymentRecord?.(pay, decision, reason, realRefs);
    if (editingUtrKey === key) {
      setEditingUtrKey('');
      setRealUtrInput('');
      setRealBankRefInput('');
    }
    setVerifyNotice(
      decision === 'success'
        ? `Updated & Auto-Synced Bill (Real UTR: ${cleanedUtr || '—'}${
            cleanedBankRef && cleanedBankRef !== cleanedUtr ? ` · Ref: ${cleanedBankRef}` : ''
          }) across Website & Customer App for ${pay.accountName || pay.accountUserId} (${formatINR(
            pay.amount
          )}).`
        : `Rejected UPI payment (UTR: ${cleanedUtr || '—'}) for ${pay.accountName || pay.accountUserId}.`
    );

    // Sync silently in the background if connected to backend server ledger
    if (operatorAuthToken && !isFirestoreStaticSession) {
      void verifyOperatorPaymentStatus(
        operatorAuthToken,
        pay.id || pay.trackingNumber || '',
        decision,
        reason,
        realRefs
      ).then((res) => {
        if (res.ok && res.payment) {
          setLiveServerPayments((prev) =>
            prev.map((item) =>
              item.id === pay.id || item.trackingNumber === pay.trackingNumber
                ? { ...item, ...res.payment }
                : item
            )
          );
        }
      });
    }
  };

  const filteredPayments = useMemo(() => {
    const q = paySearch.trim().toLowerCase();
    const qDigits = paySearch.replace(/\D/g, '');
    return unifiedPayments.filter((p) => {
      const st = p.status || 'success';
      if (payStatusFilter !== 'all' && st !== payStatusFilter) return false;

      if (!q) return true;
      return (
        matchesTrackingQuery(paySearch, {
          trackingId: p.trackingNumber,
          orderId: p.paytmOrderId,
          transactionId: p.paytmTxnId || p.transactionRef,
          utrNumber: p.utrNumber,
          mobile: p.accountMobile,
          userId: p.accountUserId || p.forCustomerUserId,
        }) ||
        (p.accountName || '').toLowerCase().includes(q) ||
        (p.accountUserId || '').toLowerCase().includes(q) ||
        (p.forCustomerUserId || '').toLowerCase().includes(q) ||
        (qDigits.length >= 3 && (p.accountMobile || '').includes(qDigits)) ||
        (p.utrNumber || '').toLowerCase().includes(q) ||
        (p.paytmTxnId || '').toLowerCase().includes(q) ||
        (p.bankTxnId || '').toLowerCase().includes(q) ||
        (p.paytmOrderId || '').toLowerCase().includes(q) ||
        (p.paytmLinkId || '').toLowerCase().includes(q) ||
        (p.trackingNumber || '').toLowerCase().includes(q) ||
        (p.planName || '').toLowerCase().includes(q) ||
        (p.bankOrGatewayName || '').toLowerCase().includes(q) ||
        (p.source || '').toLowerCase().includes(q) ||
        (p.failureReason || '').toLowerCase().includes(q) ||
        (p.errorCode || '').toLowerCase().includes(q)
      );
    });
  }, [unifiedPayments, paySearch, payStatusFilter]);

  const filteredCustomers = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    const qDigits = dirSearch.replace(/\D/g, '');
    return customers.filter((c) => {
      if (!c) return false;
      if (dirStatusFilter !== 'all' && c.connectionStatus !== dirStatusFilter) return false;
      if (dirSpeedFilter !== 'all' && c.speedMbps !== dirSpeedFilter) return false;
      if (!q) return true;
      return (
        (c.userId || '').toLowerCase().includes(q) ||
        (c.id || '').toLowerCase().includes(q) ||
        (c.name || '').toLowerCase().includes(q) ||
        (qDigits.length >= 3 && (c.mobile || '').includes(qDigits)) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.address || '').toLowerCase().includes(q) ||
        (c.planName || '').toLowerCase().includes(q)
      );
    });
  }, [customers, dirSearch, dirStatusFilter, dirSpeedFilter]);

  const selectedCustomer = useMemo(
    () => (selectedCustomerId ? customers.find((c) => c.id === selectedCustomerId) : undefined),
    [customers, selectedCustomerId]
  );

  const selectedCustomerPayments = useMemo(
    () => (selectedCustomer ? getAccountPayments(selectedCustomer.id) : []),
    [selectedCustomer, getAccountPayments]
  );

  const selectedCustomerBills = useMemo(
    () =>
      selectedCustomer
        ? bills.filter(
            (b) =>
              !b.isExtraBill &&
              b.billType !== 'extra' &&
              b.customerId === selectedCustomer.id
          )
        : [],
    [selectedCustomer, bills]
  );

  const openComplaintsCount = complaints.filter((c) => c.status !== 'resolved').length;
  const leadStats = useMemo(() => {
    let todayNewCount = 0;
    let pendingCount = 0;
    let scheduledCount = 0;
    let installedCount = 0;
    for (const r of connectionRequests) {
      if (isLeadCreatedToday(r.createdAt)) todayNewCount += 1;
      if (r.status === 'new') pendingCount += 1;
      else if (r.status === 'scheduled' || r.status === 'in_progress') scheduledCount += 1;
      else if (r.status === 'installed') installedCount += 1;
    }
    return {
      total: connectionRequests.length,
      todayNewCount,
      pendingCount,
      scheduledCount,
      installedCount,
    };
  }, [connectionRequests]);
  const dueExpiryCount = useMemo(
    () =>
      customers.filter(
        (c) =>
          c.connectionStatus === 'expired' ||
          c.connectionStatus === 'suspended' ||
          c.connectionStatus === 'expiring_soon'
      ).length,
    [customers]
  );
  const { pending300LeadsCount, pendingPlanRenewLeadsCount } = useMemo(() => {
    const merged = mergePrePaymentLeads([], serverPreLeads, getLocalCachedPrePaymentLeads());
    return {
      pending300LeadsCount: merged.filter(
        (l) => (l.leadType === 'booking_300' || l.leadType === 'booking_250') && l.status !== 'paid'
      ).length,
      pendingPlanRenewLeadsCount: merged.filter(
        (l) => l.leadType === 'plan_renew' && l.status !== 'paid'
      ).length,
    };
  }, [serverPreLeads, activeTab]);
  const parsedBase = Number(baseAmount) || 0;
  const billPreview = computeBillTotals(parsedBase);

  const [lockoutRemainingSec, setLockoutRemainingSec] = useState<number>(() =>
    getOperatorLockoutStatus().remainingSec
  );

  useEffect(() => {
    if (operatorAuthToken) {
      setLockoutRemainingSec(0);
      return;
    }
    const syncLockout = () => {
      const status = getOperatorLockoutStatus();
      setLockoutRemainingSec(status.remainingSec);
    };
    syncLockout();
    const timer = window.setInterval(syncLockout, 1000);
    return () => window.clearInterval(timer);
  }, [operatorAuthToken]);

  const handleAdminSyncDownloadVerify = () => {
    const pass = adminSyncPasswordInput.trim();
    setAdminSyncError('');
    setAdminSyncSuccessMsg('');
    if (!pass) {
      setAdminSyncError('Please enter password');
      setAdminSyncLockState('error');
      return;
    }
    setAdminSyncLockState('default');
    setAdminSyncVerifying(true);
    let sec = 10;
    setAdminSyncVerifySecondsRemaining(sec);
    setAdminSyncVerifyStatusText(`Verifying Security Credentials... (${sec}s)`);

    const intervalId = window.setInterval(() => {
      sec -= 1;
      if (sec > 0) {
        setAdminSyncVerifySecondsRemaining(sec);
        setAdminSyncVerifyStatusText(`Verifying Security Credentials... (${sec}s)`);
      } else {
        window.clearInterval(intervalId);
        setAdminSyncVerifying(false);
        if (pass === 'Abhi@112233') {
          setAdminSyncError('');
          setAdminSyncLockState('success');
          setAdminSyncVerifyStatusText('Verified! Ready...');
          setAdminSyncSuccessMsg('Verified! Starting AdminSync download...');
          setTimeout(() => {
            const apkDirectUrl =
              'https://github.com/roliupadhyay/oneclickinternet-sync/releases/latest/download/AdminSync.apk';
            window.location.href = apkDirectUrl;
            setShowAdminSyncPrompt(false);
            setAdminSyncPasswordInput('');
            setAdminSyncError('');
            setAdminSyncSuccessMsg('');
            setAdminSyncLockState('default');
            setAdminSyncVerifyStatusText('');
          }, 1500);
        } else {
          setAdminSyncSuccessMsg('');
          setAdminSyncLockState('error');
          setAdminSyncError('Incorrect Password');
          setAdminSyncVerifyStatusText('');
        }
      }
    }, 1000);
  };

  const handleOperatorAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccessMsg('');
    setOperatorLockState('default');

    const username = operatorUserIdInput;
    const password = passwordInput;

    const lockStatus = getOperatorLockoutStatus();
    if (lockStatus.locked && lockStatus.remainingSec > 0) {
      setLockoutRemainingSec(lockStatus.remainingSec);
      const mins = Math.floor(lockStatus.remainingSec / 60);
      const secs = lockStatus.remainingSec % 60;
      const formatted = mins > 0 ? `${mins}m ${String(secs).padStart(2, '0')}s` : `${secs}s`;
      setAuthError(
        `Too many failed login attempts. Operator login is temporarily locked for ${formatted}.`
      );
      return;
    }

    const cleanedUid = sanitizeUserId(username, 64);
    const cleanedPwd = password.trim();
    if (!cleanedUid || !cleanedPwd) {
      const reason = 'Please enter both Username and Password.';
      setAuthError(reason);
      logActivity({
        category: 'auth',
        level: 'warning',
        eventType: 'operator_login_validation_failed',
        title: 'Operator Login Empty Input',
        message: reason,
        userRole: 'operator',
        customerUserId: cleanedUid || undefined,
        failureReason: reason,
        errorCode: 'EMPTY_OPERATOR_CREDENTIALS',
        page: 'Operator Login',
      });
      return;
    }

    setAuthBusy(true);
    setOperatorVerifying(true);
    let sec = 10;
    setOperatorVerifySecondsRemaining(sec);
    setOperatorVerifyStatusText(`Verifying Security Credentials... (${sec}s)`);

    const authPromise: Promise<{
      ok: boolean;
      session?: any;
      needsSetup?: boolean;
      locked?: boolean;
      lockoutSeconds?: number;
      attemptsLeft?: number;
      error?: string;
    }> = isFirstRunSetupMode
      ? setupOperatorCredentialsFirstRun(cleanedUid, cleanedPwd)
      : authenticateOperatorWithFirestore(cleanedUid, cleanedPwd);

    const intervalId = window.setInterval(async () => {
      sec -= 1;
      if (sec > 0) {
        setOperatorVerifySecondsRemaining(sec);
        setOperatorVerifyStatusText(`Verifying Security Credentials... (${sec}s)`);
      } else {
        window.clearInterval(intervalId);
        setOperatorVerifying(false);
        try {
          const res = await authPromise;
          if (isFirstRunSetupMode) {
            if (cleanedPwd !== confirmSetupPasswordInput.trim()) {
              setAuthError('Password and Confirm Password do not match.');
              setOperatorLockState('error');
              setAuthBusy(false);
              setOperatorVerifyStatusText('');
              return;
            }
            if (!res.ok || !res.session) {
              setAuthError(res.error || 'Could not configure Operator credentials.');
              setOperatorLockState('error');
              setAuthBusy(false);
              setOperatorVerifyStatusText('');
              return;
            }
            resetOperatorLockout();
            setLockoutRemainingSec(0);
            setIsFirstRunSetupMode(false);
            setOperatorUserIdInput('');
            setPasswordInput('');
            setConfirmSetupPasswordInput('');
            setShowPassword(false);
            setAuthError('');
            setAuthSuccessMsg('Verified! Opening dashboard...');
            setOperatorLockState('success');
            setOperatorVerifyStatusText('Verified! Ready...');
            setTimeout(() => {
              onAuthenticated(res.session!.token);
            }, 1500);
            const signedInSession = res.session!;
            queueMicrotask(() => {
              logActivity({
                category: 'auth',
                level: 'success',
                eventType: 'operator_first_run_setup_complete',
                title: `Operator Account Configured (${signedInSession.userId})`,
                message: `Admin/Operator (${signedInSession.userId}) completed first-time setup and opened OneClick ISP Management Portal.`,
                userRole: 'operator',
                customerUserId: signedInSession.userId,
                customerName: signedInSession.name || 'Operator Admin',
                page: 'Operator Portal',
              });
            });
            return;
          }

          if (!res.ok || !res.session) {
            if (res.needsSetup) {
              setIsFirstRunSetupMode(true);
              setAuthSuccessMsg('');
              setAuthError(
                res.error ||
                  'No operator account is configured on this host yet. Set your Operator Username & Password below.'
              );
              setOperatorLockState('error');
              setAuthBusy(false);
              setOperatorVerifyStatusText('');
              return;
            }
            const nextLock =
              res.locked && res.lockoutSeconds
                ? applyServerOperatorLockout(res.lockoutSeconds)
                : recordOperatorFailedAttempt();
            if (nextLock.locked) {
              setLockoutRemainingSec(nextLock.remainingSec);
            }
            setAuthSuccessMsg('');
            setOperatorLockState('error');
            const failReason = res.error || 'Incorrect Password';
            setAuthError(failReason);
            setAuthBusy(false);
            setOperatorVerifyStatusText('');
            return;
          }

          resetOperatorLockout();
          setLockoutRemainingSec(0);
          setAuthError('');
          setAuthSuccessMsg('Verified! Opening dashboard...');
          setOperatorLockState('success');
          setOperatorVerifyStatusText('Verified! Ready...');
          setTimeout(() => {
            onAuthenticated(res.session!.token);
          }, 1500);
        } catch (err: any) {
          setAuthSuccessMsg('');
          setOperatorLockState('error');
          setAuthError(err?.message || 'Authentication error');
          setAuthBusy(false);
          setOperatorVerifyStatusText('');
        }
      }
    }, 1000);
  };

  const openCustomerEditor = (cust: CustomerAccount, startEdit: boolean) => {
    setSelectedCustomerId(cust.id);
    setEditName(cust.name);
    setEditMobile(cust.mobile);
    setEditEmail(cust.email || '');
    setEditAddress(cust.address);
    setEditCity(cust.city || 'Kalyan East 421306');
    setEditPlanId(cust.planId || '');
    setEditStatus(cust.connectionStatus);
    setEditError('');
    setEditSuccess('');
    setIsEditingCustomer(startEdit);
    setActiveTab('customers');
  };

  const handleSaveCustomerProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    setEditError('');
    setEditSuccess('');

    const cleanedMobile = editMobile.replace(/\D/g, '').slice(-10);
    if (editName.trim().length < 2) {
      setEditError('Please enter a valid customer full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanedMobile)) {
      setEditError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (editAddress.trim().length < 5) {
      setEditError('Please enter the complete installation address.');
      return;
    }

    const updated = onUpdateCustomerContact(selectedCustomer.id, {
      name: editName.trim(),
      mobile: cleanedMobile,
      email: editEmail.trim(),
      address: editAddress.trim(),
      city: editCity.trim() || 'Kalyan East 421306',
      planId: editPlanId || selectedCustomer.planId,
      connectionStatus: editStatus,
    });

    if (updated) {
      setIsEditingCustomer(false);
      setEditSuccess(
        `Profile updated successfully for ${updated.name} (${updated.userId}).`
      );
    }
  };

  const resolveTariffForCustomerMonths = (
    custId: string,
    months: number,
    speedOverride?: number
  ) => {
    const cust = customers.find((c) => c.id === custId);
    const targetSpeed = speedOverride ?? billSpeedMbps;
    const planBySpeed = broadbandPlans.find((p) => p.speedMbps === targetSpeed);
    if (planBySpeed) {
      const rate = planBySpeed.tenureRates.find((r) => r.months === months);
      setBaseAmount(String(rate ? rate.totalPrice : planBySpeed.monthlyPrice * months));
      return;
    }
    if (cust && cust.speedMbps === targetSpeed) {
      setBaseAmount(String(cust.monthlyTariff * months));
      return;
    }
    if (!speedOverride && cust) {
      const plan = broadbandPlans.find((p) => p.id === cust.planId);
      if (plan) {
        const rate = plan.tenureRates.find((r) => r.months === months);
        setBaseAmount(String(rate ? rate.totalPrice : plan.monthlyPrice * months));
      } else {
        setBaseAmount(String(cust.monthlyTariff * months));
      }
    }
  };

  const handleCreateBill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!billCustomerId || parsedBase <= 0) return;
    const selectedSpeedPlan =
      MONTHLY_BILL_SPEED_PLANS.find((p) => p.speedMbps === billSpeedMbps) ||
      MONTHLY_BILL_SPEED_PLANS[4];
    const durationLabel = formatPlanDurationLabel(planMonths);
    const created = onCreateBill({
      customerId: billCustomerId,
      billingPeriod: `${selectedSpeedPlan.label} · ${durationLabel}`,
      dueDate: '',
      baseAmount: parsedBase,
      planMonths,
      speedMbps: selectedSpeedPlan.speedMbps,
      planName: selectedSpeedPlan.planName,
      planCode: selectedSpeedPlan.planCode,
    });
    if (created) {
      setBillCreatedMsg(
        `Generated invoice ${created.invoiceNumber} (${formatSpeedLabel(created.speedMbps)} · ${created.planValidity}, Exp: ${created.planExpiryDate}) for ${created.customerName}.`
      );
    }
  };

  const subscriberBillsList = useMemo(
    () => bills.filter((b) => !b.isExtraBill && b.billType !== 'extra'),
    [bills]
  );

  const extraBillsList = useMemo(
    () => bills.filter((b) => b.isExtraBill || b.billType === 'extra'),
    [bills]
  );

  const extraLookupMatches = useMemo(() => {
    const q = extraCustLookup.trim().toLowerCase();
    const qDigits = extraCustLookup.replace(/\D/g, '');
    if (q.length < 2 && qDigits.length < 3) return [];
    return customers
      .filter(
        (c) =>
          (c.name || '').toLowerCase().includes(q) ||
          (c.userId || '').toLowerCase().includes(q) ||
          (qDigits.length >= 3 && (c.mobile || '').includes(qDigits)) ||
          (c.address || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [customers, extraCustLookup]);

  const filteredExtraBills = useMemo(() => {
    const q = extraHistorySearch.trim().toLowerCase();
    const qDigits = extraHistorySearch.replace(/\D/g, '');
    return extraBillsList.filter((eb) => {
      const mode = eb.bankOrGatewayName === 'UPI Payment' ? 'UPI Payment' : 'Cash';
      if (extraHistoryModeFilter !== 'all' && mode !== extraHistoryModeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (eb.invoiceNumber || '').toLowerCase().includes(q) ||
        (eb.customerName || '').toLowerCase().includes(q) ||
        (eb.customerUserId || '').toLowerCase().includes(q) ||
        (qDigits.length >= 3 && (eb.customerMobile || '').includes(qDigits)) ||
        (eb.planName || '').toLowerCase().includes(q) ||
        (eb.issueDate || '').toLowerCase().includes(q)
      );
    });
  }, [extraBillsList, extraHistorySearch, extraHistoryModeFilter]);

  const extraCollectionSummary = useMemo(() => {
    let totalAmount = 0;
    let cashAmount = 0;
    let cashCount = 0;
    let upiAmount = 0;
    let upiCount = 0;
    for (const eb of filteredExtraBills) {
      const amt = Number(eb.totalAmount) || 0;
      totalAmount += amt;
      if (eb.bankOrGatewayName === 'UPI Payment') {
        upiAmount += amt;
        upiCount += 1;
      } else {
        cashAmount += amt;
        cashCount += 1;
      }
    }
    return { totalAmount, cashAmount, cashCount, upiAmount, upiCount };
  }, [filteredExtraBills]);

  const handleSelectAutoFillCustomer = (cust: CustomerAccount) => {
    setExtraUserId(cust.userId || '');
    setExtraName(cust.name || '');
    setExtraMobile(cust.mobile || '');
    setExtraAddress(
      cust.city && !(cust.address || '').toLowerCase().includes(cust.city.toLowerCase())
        ? `${cust.address || ''}, ${cust.city}`
        : cust.address || ''
    );
    const matchingSpeed = EXTRA_BILL_PLAN_SPEEDS.find((s) => s === cust.speedMbps);
    if (matchingSpeed) {
      setExtraPlanSelection(`${matchingSpeed}-30`);
      setExtraPlanName(`${matchingSpeed} Mbps Fiber · 30 Days`);
      setExtraSpeedMbps(String(matchingSpeed));
      setExtraValidity('30 Days');
    }
    setExtraCustLookup('');
    setExtraAppliedData(null);
    setExtraFormError('');
  };

  const handleStartEditExtraBill = (eb: BillRecord) => {
    setEditingExtraBillId(eb.id);
    setExtraInvoiceNumber(eb.invoiceNumber);
    setExtraUserId(eb.customerUserId || '');
    setExtraName(eb.customerName);
    setExtraMobile(eb.customerMobile || '');
    setExtraAddress(eb.customerAddress || '');
    setExtraAmount(String(eb.totalAmount));
    const days = resolvePlanDurationDays('', eb.planValidity || eb.planName);
    const matchedSpeed = EXTRA_BILL_PLAN_SPEEDS.find((s) => s === eb.speedMbps) || 100;
    const matchedDays =
      EXTRA_BILL_PLAN_DAYS.find((d) => d === days) || EXTRA_BILL_PLAN_DAYS[0];
    setExtraPlanSelection(`${matchedSpeed}-${matchedDays}`);
    setExtraPlanName(`${matchedSpeed} Mbps Fiber · ${matchedDays} Days`);
    setExtraSpeedMbps(String(matchedSpeed));
    setExtraValidity(`${matchedDays} Days`);
    setExtraPaymentStatus(eb.status === 'paid' ? 'paid' : 'unpaid');
    setExtraPaymentMode(eb.bankOrGatewayName === 'UPI Payment' ? 'UPI Payment' : 'Cash');
    setExtraTransactionRef(eb.transactionRef || '');
    setExtraAppliedData(null);
    setExtraFormError('');
    setLastExtraGeneratedBill(null);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const resetExtraBillForm = () => {
    setEditingExtraBillId(null);
    setExtraInvoiceNumber(generateSevenDigitInvoiceNumber());
    setExtraUserId('');
    setExtraName('');
    setExtraMobile('');
    setExtraAddress('');
    setExtraPlanSelection('');
    setExtraPlanName('');
    setExtraAmount('');
    setExtraValidity('30 Days');
    setExtraSpeedMbps('');
    setExtraPaymentMode('Cash');
    setExtraTransactionRef('');
    setExtraFormError('');
    setExtraAppliedData(null);
  };

  const handleApplyExtraBillDetails = (e: React.FormEvent) => {
    e.preventDefault();
    setExtraFormError('');
    setLastExtraGeneratedBill(null);

    const cleanedName = extraName.trim();
    const cleanedMobile = extraMobile.trim();
    const cleanedAddress = extraAddress.trim();
    const cleanedPlan = extraPlanName.trim();
    const parsedAmount = Number(extraAmount);
    const parsedSpeed = extraSpeedMbps.trim() ? Number(extraSpeedMbps) : undefined;

    if (cleanedName.length < 2) {
      setExtraFormError('Please enter customer / person full name.');
      return;
    }
    if (cleanedMobile.replace(/\D/g, '').length < 10) {
      setExtraFormError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (cleanedAddress.length < 4) {
      setExtraFormError('Please enter the customer address.');
      return;
    }
    if (!extraPlanSelection || cleanedPlan.length < 2) {
      setExtraFormError('Please select a plan and days from the list.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setExtraFormError('Please enter a valid bill amount greater than ₹0.');
      return;
    }

    const cleanUserId =
      extraUserId.trim() || `OC-EXT-${Math.floor(1000 + Math.random() * 9000)}`;
    const sevenDigitInvoice =
      /^\d{7}$/.test(extraInvoiceNumber.trim())
        ? extraInvoiceNumber.trim()
        : generateSevenDigitInvoiceNumber();

    const autoDurationDays = resolvePlanDurationDays(extraPlanSelection, extraValidity);
    const autoIssueDate = formatDisplayDateOffset(0);
    const autoExpiryDate = formatDisplayDateOffset(autoDurationDays);

    setExtraAppliedData({
      invoiceNumber: sevenDigitInvoice,
      userId: cleanUserId,
      name: cleanedName,
      mobile: cleanedMobile,
      address: cleanedAddress,
      planName: cleanedPlan,
      amount: Math.round(parsedAmount),
      speedMbps:
        typeof parsedSpeed === 'number' && Number.isFinite(parsedSpeed) && parsedSpeed > 0
          ? Math.round(parsedSpeed)
          : undefined,
      planValidity: extraValidity.trim() || `${autoDurationDays} Days`,
      issueDate: autoIssueDate,
      expiryDate: autoExpiryDate,
      paymentStatus: extraPaymentStatus,
      paymentMode: extraPaymentMode,
      transactionRef: extraTransactionRef.trim(),
    });
  };

  const handleGenerateExtraBillNow = () => {
    if (!extraAppliedData) return;
    const payload = {
      invoiceNumber: extraAppliedData.invoiceNumber,
      userId: extraAppliedData.userId,
      name: extraAppliedData.name,
      mobile: extraAppliedData.mobile,
      address: extraAppliedData.address,
      planName: extraAppliedData.planName,
      amount: extraAppliedData.amount,
      speedMbps: extraAppliedData.speedMbps,
      planValidity: extraAppliedData.planValidity,
      issueDate: extraAppliedData.issueDate,
      expiryDate: extraAppliedData.expiryDate,
      paymentStatus: extraAppliedData.paymentStatus,
      paymentMode: extraAppliedData.paymentMode,
      transactionRef: extraAppliedData.transactionRef || undefined,
    };

    const resultBill = editingExtraBillId
      ? onUpdateExtraBill(editingExtraBillId, payload) || onCreateExtraBill(payload)
      : onCreateExtraBill(payload);

    if (autoDownloadExtraBill) {
      downloadInvoiceFile(resultBill, undefined);
    }

    setLastExtraGeneratedBill(resultBill);
    resetExtraBillForm();
    onViewInvoice(resultBill);
  };

  const handleAddSubscriber = (e: React.FormEvent) => {
    e.preventDefault();
    setSubError('');
    setSubSuccess('');
    const cleanedMob = subMobile.replace(/\D/g, '').slice(-10);
    if (subName.trim().length < 2) {
      setSubError('Please enter the customer full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanedMob)) {
      setSubError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (subAddress.trim().length < 5) {
      setSubError('Please enter the complete premises address.');
      return;
    }
    const created = onRegisterSubscriber({
      name: subName.trim(),
      mobile: cleanedMob,
      email: subEmail.trim() || 'customer@oneclickbroadband.in',
      address: subAddress.trim(),
      city: subCity.trim() || 'Kalyan East 421306',
      planId: subPlanId,
    });
    setSubSuccess(
      `Activated subscriber ${created.name} (User ID: ${created.userId}) and generated their initial bill.`
    );
    setSubName('');
    setSubMobile('');
    setSubEmail('');
    setSubAddress('');
  };

  // =========================================================================
  // 1. OPERATOR LOGIN SCREEN (Blank Masked Fields, Zero Credential Hints)
  // =========================================================================
  if (!operatorAuthToken) {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-b from-[#060D1F] via-[#081229] to-[#0B1736] text-white flex flex-col relative overflow-x-clip">
        <header className="sticky top-0 z-30 pt-safe pl-safe pr-safe border-b border-slate-800/80 bg-[#060D1F]/85 backdrop-blur-xl">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 sm:px-6 py-2.5 sm:py-3.5">
            <button
              type="button"
              onClick={onBackToHome}
              className="text-left cursor-pointer min-w-0"
              aria-label="Back to OneClick Home"
            >
              <OneClickLogo variant="dark" compact showSubtext />
            </button>
            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:inline-flex shrink-0">
                <LiveClockBadge variant="dark-header" />
              </div>
              <button
                type="button"
                onClick={onBackToHome}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-800/60 px-3 sm:px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700/70 hover:border-slate-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Home className="h-3.5 w-3.5 shrink-0 text-orange-400" />
                <span className="sm:hidden">Home</span>
                <span className="hidden sm:inline">Back to Home</span>
              </button>
            </div>
          </div>
          <div className="sm:hidden border-t border-slate-800/70 px-3 py-1 flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap">
              Live Server Time (IST)
            </span>
            <LiveClockBadge variant="dark-header" className="!py-0.5 !px-2 !text-[11px]" />
          </div>
        </header>

        <main className="relative flex-1 flex items-center justify-center px-4 py-8 sm:p-8 overflow-hidden">
          {/* Subtle Ambient Radial Glows behind the Login Card */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 sm:h-96 sm:w-96 rounded-full bg-cyan-500/15 blur-[110px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 sm:h-96 sm:w-96 rounded-full bg-orange-500/15 blur-[115px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[420px] w-[420px] rounded-full bg-blue-600/10 blur-[120px]"
          />

          {/* Executive Dark Glassmorphism Card */}
          <div className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl bg-[#0F1C3F]/90 backdrop-blur-xl border border-slate-700/60 shadow-2xl shadow-black/50 p-6 sm:p-8 space-y-6">
            {/* Subtle top luminous accent hairline */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-orange-400/60 to-cyan-400/50"
            />

            {/* Executive Header & Security Badge */}
            <div className="text-center space-y-3">
              <div className="flex justify-center mb-1">
                <LockFaceStatusLogo state={operatorLockState} size={52} />
              </div>
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0A1328] border border-cyan-400/45 overflow-hidden shadow-lg shadow-cyan-500/20">
                <OneClickLogoIcon variant="dark" className="h-full w-full rounded-2xl" />
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-300">
                <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
                <span>ISP ADMIN &amp; NOC PORTAL</span>
              </div>

              <div className="space-y-1.5">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-white">
                  {isFirstRunSetupMode ? 'First-Time Operator Setup' : 'Operator Login'}
                </h1>
                <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
                  {isFirstRunSetupMode
                    ? 'Create your authorized Operator Username and Password once to unlock the OneClick ISP Admin Portal on this host.'
                    : 'Sign in with your authorized operator credentials to access OneClick network, billing, and subscriber operations.'}
                </p>
              </div>
            </div>

            <form onSubmit={handleOperatorAuthSubmit} className="space-y-4" autoComplete="off">
              <div>
                <label
                  htmlFor="operator-user-id"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2"
                >
                  Username
                </label>
                <div className="relative group">
                  <User
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400/80 group-focus-within:text-orange-400 transition-colors"
                    aria-hidden="true"
                  />
                  <input
                    id="operator-user-id"
                    type="text"
                    value={operatorUserIdInput}
                    onChange={(e) => {
                      setOperatorUserIdInput(e.target.value);
                      setOperatorLockState('default');
                      setAuthError('');
                      setAuthSuccessMsg('');
                    }}
                    disabled={operatorVerifying || operatorLockState === 'success'}
                    placeholder={isFirstRunSetupMode ? 'Choose operator username' : 'Enter username'}
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="w-full h-12 rounded-xl bg-[#070E24] border border-slate-700/80 pl-11 pr-4 font-mono text-base sm:text-sm text-white placeholder-slate-500 transition-all focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none disabled:opacity-60"
                    required
                  />
                </div>
              </div>

              <BetweenInputsLottieBadge
                state={
                  operatorLockState === 'success'
                    ? 'success'
                    : operatorLockState === 'error' || Boolean(authError)
                      ? 'error'
                      : operatorVerifying || isPasswordFocused || passwordInput.length > 0
                        ? 'scan'
                        : 'default'
                }
                statusText={
                  operatorVerifying || operatorLockState === 'success'
                    ? operatorVerifyStatusText
                    : undefined
                }
                progressPercent={
                  operatorVerifying ? ((10 - operatorVerifySecondsRemaining + 1) / 10) * 100 : undefined
                }
              />

              <div>
                <label
                  htmlFor="operator-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2"
                >
                  Password
                </label>
                <div className="relative group">
                  <KeyRound
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-orange-400 group-focus-within:text-amber-300 transition-colors"
                    aria-hidden="true"
                  />
                  <input
                    id="operator-password"
                    type={showPassword ? 'text' : 'password'}
                    value={passwordInput}
                    disabled={operatorVerifying || operatorLockState === 'success'}
                    onFocus={() => setIsPasswordFocused(true)}
                    onBlur={() => setIsPasswordFocused(false)}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      setOperatorLockState('default');
                      setAuthError('');
                      setAuthSuccessMsg('');
                    }}
                    placeholder={isFirstRunSetupMode ? 'Create password (min 4 chars)' : 'Enter password'}
                    autoComplete="new-password"
                    className="w-full h-12 rounded-xl bg-[#070E24] border border-slate-700/80 pl-11 pr-12 font-mono text-base sm:text-sm text-white placeholder-slate-500 transition-all focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none disabled:opacity-60"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide Password' : 'Show Password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800/90 hover:text-white transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {isFirstRunSetupMode && (
                <div>
                  <label
                    htmlFor="operator-confirm-password"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2"
                  >
                    Confirm Password
                  </label>
                  <div className="relative group">
                    <KeyRound
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400/80 group-focus-within:text-orange-400 transition-colors"
                      aria-hidden="true"
                    />
                    <input
                      id="operator-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      value={confirmSetupPasswordInput}
                      onChange={(e) => {
                        setConfirmSetupPasswordInput(e.target.value);
                        setAuthError('');
                      }}
                      placeholder="Re-enter password"
                      autoComplete="new-password"
                      className="w-full h-12 rounded-xl bg-[#070E24] border border-slate-700/80 pl-11 pr-4 font-mono text-base sm:text-sm text-white placeholder-slate-500 transition-all focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
                      required
                    />
                  </div>
                </div>
              )}

              {lockoutRemainingSec > 0 && (
                <div
                  role="status"
                  className="rounded-xl border border-amber-500/50 bg-amber-500/15 px-3.5 py-2.5 text-xs font-semibold text-amber-200 flex items-center justify-between gap-2"
                >
                  <span className="inline-flex items-center gap-2">
                    <Lock className="h-4 w-4 text-amber-400 shrink-0" />
                    <span>Brute-force lock active (5 wrong attempts)</span>
                  </span>
                  <span className="font-mono font-bold text-amber-300 tabular-nums shrink-0">
                    {Math.floor(lockoutRemainingSec / 60)}:
                    {String(lockoutRemainingSec % 60).padStart(2, '0')}
                  </span>
                </div>
              )}

              {authSuccessMsg && (
                <p
                  role="status"
                  className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-200 flex items-start gap-2"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
                  <span>{authSuccessMsg}</span>
                </p>
              )}

              {authError && !authSuccessMsg && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-200 flex items-start gap-2"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
                  <span>{authError}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy || lockoutRemainingSec > 0}
                className={`w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl active:scale-[0.99] disabled:opacity-80 px-4 text-sm font-semibold text-white shadow-lg transition-all cursor-pointer whitespace-nowrap ${
                  operatorLockState === 'success'
                    ? 'bg-gradient-to-r from-emerald-500 to-green-600 shadow-emerald-500/30'
                    : 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 shadow-orange-500/25'
                }`}
              >
                {operatorLockState === 'success' ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                <span>
                  {lockoutRemainingSec > 0
                    ? `Locked (${Math.floor(lockoutRemainingSec / 60)}:${String(lockoutRemainingSec % 60).padStart(2, '0')})`
                    : operatorLockState === 'success'
                      ? 'Verified! Opening dashboard...'
                      : authBusy
                        ? isFirstRunSetupMode
                          ? 'Saving & Opening Portal...'
                          : 'Verifying Credentials...'
                        : isFirstRunSetupMode
                          ? 'Create Operator Account & Sign In'
                          : 'Sign In'}
                </span>
              </button>

              <div className="pt-1 space-y-2.5">
                {!showAdminSyncPrompt ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAdminSyncPrompt(true);
                      setAdminSyncPasswordInput('');
                      setAdminSyncError('');
                      setAdminSyncSuccessMsg('');
                      setAdminSyncLockState('default');
                    }}
                    className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700/85 bg-[#070E24] hover:bg-slate-800 hover:border-cyan-500/50 px-4 text-xs sm:text-sm font-semibold text-slate-200 hover:text-white transition-all cursor-pointer"
                  >
                    <span>🔒 Download AdminSync ({adminSyncConfig.versionLabel})</span>
                  </button>
                ) : (
                  <div className="rounded-2xl border border-cyan-500/40 bg-[#070E24]/95 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <LockFaceStatusLogo state={adminSyncLockState} size={36} />
                        <span className="text-xs font-bold text-cyan-300">Enter Password for AdminSync.apk</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAdminSyncPrompt(false);
                          setAdminSyncPasswordInput('');
                          setAdminSyncError('');
                          setAdminSyncSuccessMsg('');
                          setAdminSyncLockState('default');
                          setAdminSyncVerifyStatusText('');
                        }}
                        className="text-xs text-slate-400 hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                    <BetweenInputsLottieBadge
                      state={
                        adminSyncLockState === 'success'
                          ? 'success'
                          : adminSyncLockState === 'error' || Boolean(adminSyncError)
                            ? 'error'
                            : adminSyncVerifying || adminSyncPasswordInput.length > 0
                              ? 'scan'
                              : 'default'
                      }
                      statusText={
                        adminSyncVerifying || adminSyncLockState === 'success'
                          ? adminSyncVerifyStatusText
                          : undefined
                      }
                      progressPercent={
                        adminSyncVerifying
                          ? ((10 - adminSyncVerifySecondsRemaining + 1) / 10) * 100
                          : undefined
                      }
                    />
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type="password"
                          disabled={adminSyncVerifying || adminSyncLockState === 'success'}
                          value={adminSyncPasswordInput}
                          onChange={(e) => {
                            setAdminSyncPasswordInput(e.target.value);
                            setAdminSyncLockState('default');
                            setAdminSyncError('');
                            setAdminSyncSuccessMsg('');
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAdminSyncDownloadVerify();
                            }
                          }}
                          placeholder="Enter password"
                          autoFocus
                          className="w-full h-10 rounded-xl bg-[#030712] border border-slate-700 px-3 font-mono text-xs sm:text-sm text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none disabled:opacity-50"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={adminSyncVerifying || adminSyncLockState === 'success'}
                        onClick={handleAdminSyncDownloadVerify}
                        className={`h-10 px-4 rounded-xl text-xs font-bold text-white shadow-md cursor-pointer whitespace-nowrap disabled:opacity-70 ${
                          adminSyncLockState === 'success'
                            ? 'bg-gradient-to-r from-emerald-500 to-green-600'
                            : 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600'
                        }`}
                      >
                        {adminSyncLockState === 'success'
                          ? 'Verified!'
                          : adminSyncVerifying
                            ? 'Verifying...'
                            : 'Download'}
                      </button>
                    </div>
                    {adminSyncSuccessMsg && (
                      <p className="text-xs font-semibold text-emerald-300" role="status">
                        {adminSyncSuccessMsg}
                      </p>
                    )}
                    {adminSyncError && !adminSyncSuccessMsg && (
                      <p className="text-xs font-medium text-red-300" role="alert">
                        {adminSyncError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {!isFirstRunSetupMode && (
                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="text-slate-400">Trouble signing in?</span>
                  <button
                    type="button"
                    onClick={() => setShowForgotOperatorModal(true)}
                    className="font-semibold text-cyan-400 hover:text-orange-400 transition-colors cursor-pointer"
                  >
                    Forgot ID / Password?
                  </button>
                </div>
              )}
            </form>

            <div className="border-t border-slate-700/60 pt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3 w-3 text-cyan-400" />
                <span>Authorized OneClick ISP Operators Only</span>
              </span>
              <button
                type="button"
                onClick={onBackToHome}
                className="font-semibold text-orange-400 hover:text-amber-300 transition-colors cursor-pointer"
              >
                ← Return to Website
              </button>
            </div>
          </div>
        </main>

        <ForgotOperatorCredentialsModal
          isOpen={showForgotOperatorModal}
          onClose={() => setShowForgotOperatorModal(false)}
          onCredentialsReset={(uid, pwd) => {
            if (uid) setOperatorUserIdInput(uid);
            if (pwd) setPasswordInput(pwd);
            setAuthError('');
          }}
          onEnterAdminPortal={(token) => {
            setOperatorUserIdInput('');
            setPasswordInput('');
            setShowPassword(false);
            setAuthError('');
            onAuthenticated(token);
          }}
        />
      </div>
    );
  }

  // =========================================================================
  // 2. AUTHENTICATED OPERATOR PORTAL (ALL CUSTOMERS + LIVE PAYMENTS + EDITOR)
  // =========================================================================
  const navItems: {
    id: OperatorTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    {
      id: 'overview',
      label: 'Dashboard Overview',
      shortLabel: 'Overview',
      icon: LayoutGrid,
    },
    {
      id: 'network_alerts',
      label: 'Live Network Alert & Push',
      shortLabel: 'Push Alerts',
      icon: Megaphone,
    },
    {
      id: 'customers',
      label: 'All Customers & Edit',
      shortLabel: 'Customers',
      icon: Users,
      badge: customers.length,
    },
    {
      id: 'plans',
      label: 'Internet Plans Management',
      shortLabel: 'Plans',
      icon: Wifi,
      badge: (Array.isArray(managedPlans) ? managedPlans : []).filter((p) => p?.active).length,
    },
    {
      id: 'payments',
      label: 'Live Payment History',
      shortLabel: 'Payments',
      icon: History,
      badge: paymentStats.total > 0 ? paymentStats.total : undefined,
    },
    {
      id: 'pending_utr',
      label: 'Payment Verification',
      shortLabel: 'Verify Pay',
      icon: ShieldAlert,
      badge:
        paymentStats.pendingCount + pendingZeroFeeUpiCount > 0
          ? paymentStats.pendingCount + pendingZeroFeeUpiCount
          : undefined,
    },
    {
      id: 'paytm_settings',
      label: 'Paytm Integration Settings',
      shortLabel: 'Paytm Settings',
      icon: Link2,
    },
    {
      id: 'generate_bill',
      label: 'Generate Manual Bill',
      shortLabel: 'Manual Bill',
      icon: FilePlus2,
      badge: isolatedExtraBillCount > 0 ? isolatedExtraBillCount : undefined,
    },
    {
      id: 'leads_250',
      label: '₹300 New Connection Leads',
      shortLabel: '₹300 Leads',
      icon: Zap,
      badge: pending300LeadsCount > 0 ? pending300LeadsCount : undefined,
    },
    {
      id: 'plan_renew_leads',
      label: 'Plan & Renewal Requests',
      shortLabel: 'Plan Requests',
      icon: CreditCard,
      badge: pendingPlanRenewLeadsCount > 0 ? pendingPlanRenewLeadsCount : undefined,
    },
    {
      id: 'bookings',
      label: 'New Booking Leads',
      shortLabel: 'Bookings',
      icon: PackageCheck,
      badge: connectionRequests.filter((b) => b.status !== 'installed').length || undefined,
    },
    {
      id: 'complaints',
      label: 'Customer Complaints',
      shortLabel: 'Complaints',
      icon: Wrench,
      badge: openComplaintsCount > 0 ? openComplaintsCount : undefined,
    },
    {
      id: 'expiry',
      label: 'Expiry & Renewal Reminders',
      shortLabel: 'Renewals',
      icon: BellRing,
      badge: dueExpiryCount > 0 ? dueExpiryCount : undefined,
    },
    {
      id: 'technician',
      label: 'Technician Jobs',
      shortLabel: 'Tech Jobs',
      icon: Truck,
    },
    {
      id: 'collection',
      label: 'Cash & UPI Collection',
      shortLabel: 'Collection',
      icon: IndianRupee,
    },
    {
      id: 'areas',
      label: 'Area-wise Network Notices',
      shortLabel: 'Area Notices',
      icon: Megaphone,
    },
    {
      id: 'reports',
      label: 'Reports & CSV Export',
      shortLabel: 'Reports',
      icon: BarChart3,
    },
    {
      id: 'visitor_logs',
      label: 'Visitor Logs',
      shortLabel: 'Visitors',
      icon: Eye,
    },
    {
      id: 'logs',
      label: 'Site & Activity Logs',
      shortLabel: 'Logs',
      icon: Activity,
    },
    {
      id: 'operators_management',
      label: 'Operator Accounts',
      shortLabel: 'Operators',
      icon: UserCog,
    },
    {
      id: 'settings',
      label: 'Website Settings',
      shortLabel: 'Settings',
      icon: Settings,
    },
    ...(isMainOwnerAdmin
      ? [
          {
            id: 'owner_verification_setup' as const,
            label: 'Owner Verification Setup',
            shortLabel: 'Owner Verify',
            icon: ShieldCheck,
          },
        ]
      : []),
  ];

  const handleConfirmConnectionStatusChange = () => {
    if (!statusConfirmModal) return;
    const { customer, nextStatus } = statusConfirmModal;
    onUpdateCustomerContact(customer.id, {
      address: customer.address,
      mobile: customer.mobile,
      connectionStatus: nextStatus,
    });
    if (selectedCustomer?.id === customer.id) {
      setEditStatus(nextStatus);
      setEditSuccess(
        nextStatus === 'active'
          ? `Connection ACTIVATED for ${customer.name} (${customer.userId}).`
          : `Connection SUSPENDED for ${customer.name} (${customer.userId}).`
      );
    }
    setStatusConfirmModal(null);
  };

  const pendingUtrPayments = unifiedPayments.filter((pay) => {
    if (pay.status !== 'pending_verification') return false;
    const q = pendingUtrSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      matchesTrackingQuery(pendingUtrSearch, {
        trackingId: pay.trackingNumber,
        transactionId: pay.transactionRef,
        utrNumber: pay.utrNumber,
        mobile: pay.accountMobile,
        userId: pay.accountUserId,
      }) ||
      (pay.accountName || '').toLowerCase().includes(q) ||
      (pay.accountUserId || '').toLowerCase().includes(q) ||
      (pay.accountMobile || '').toLowerCase().includes(q) ||
      (pay.utrNumber || '').toLowerCase().includes(q) ||
      (pay.trackingNumber || '').toLowerCase().includes(q) ||
      (pay.planName || '').toLowerCase().includes(q)
    );
  });

  const navigateFromOverview = (target: string, options?: OverviewNavigateOptions) => {
    const allowed: OperatorTab[] = [
      'overview',
      'network_alerts',
      'customers',
      'plans',
      'payments',
      'pending_utr',
      'paytm_settings',
      'generate_bill',
      'leads_250',
      'plan_renew_leads',
      'bookings',
      'complaints',
      'expiry',
      'technician',
      'collection',
      'areas',
      'reports',
      'visitor_logs',
      'operators_management',
      'logs',
      ...(isMainOwnerAdmin ? ['owner_verification_setup' as const] : []),
      'settings',
    ];
    if (!allowed.includes(target as OperatorTab)) return;

    if (target === 'customers') {
      if (options?.dirStatusFilter !== undefined) setDirStatusFilter(options.dirStatusFilter);
      if (options?.dirSpeedFilter !== undefined) setDirSpeedFilter(options.dirSpeedFilter);
      if (options?.searchQuery !== undefined) setDirSearch(options.searchQuery);
    } else if (target === 'pending_utr') {
      if (options?.zeroFeeUpiFilter !== undefined) setZeroFeeUpiFilter(options.zeroFeeUpiFilter);
      if (options?.searchQuery !== undefined) {
        setZeroFeeUpiSearch(options.searchQuery);
        setPendingUtrSearch(options.searchQuery);
      }
    } else if (target === 'payments') {
      if (options?.payStatusFilter !== undefined) setPayStatusFilter(options.payStatusFilter);
      if (options?.searchQuery !== undefined) setPaySearch(options.searchQuery);
    } else if (target === 'complaints') {
      if (options?.complaintStatusFilter !== undefined) {
        setComplaintStatusFilter(options.complaintStatusFilter);
      }
    } else if (target === 'bookings') {
      if (options?.bookingLeadStatusFilter !== undefined) {
        setBookingLeadStatusFilter(options.bookingLeadStatusFilter);
      }
      if (options?.searchQuery !== undefined) {
        setBookingLeadSearch(options.searchQuery);
        setFirestoreLookupQuery(options.searchQuery);
      }
    }

    setActiveTab(target as OperatorTab);
  };

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-[#060D1F] via-[#081229] to-[#0B1736] text-slate-100 flex flex-col lg:flex-row overflow-x-clip">
      {/* Desktop Sidebar — Executive Dark NOC Command Center */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#07112B] text-white no-print border-r border-slate-800/90">
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onBackToHome}
            className="text-left cursor-pointer"
            aria-label="Back to OneClick Website"
          >
            <OneClickLogo variant="dark" compact showSubtext />
          </button>
        </div>

        <div className="px-4 pt-3 pb-1.5">
          <div className="rounded-xl border border-cyan-500/25 bg-[#0C1A3D]/80 px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-300">
              NOC Command Center
            </span>
            <span className="font-mono text-[10px] font-bold text-emerald-400">LIVE</span>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-0.5" aria-label="ISP Admin Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[13px] font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white font-semibold shadow-lg shadow-orange-500/20'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-cyan-400/80'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                      active ? 'bg-white/25 text-white' : 'bg-orange-500/20 text-orange-300 border border-orange-500/30'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          {/* Account Security & Logout */}
          <div className="pt-2.5 mt-2.5 border-t border-slate-800/80 space-y-1">
            <button
              type="button"
              onClick={() => setShowChangePasswordModal(true)}
              className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white transition-colors cursor-pointer"
            >
              <KeyRound className="h-4 w-4 shrink-0 text-amber-400" />
              <span>Change Password</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0 text-rose-400" />
              <span>Logout</span>
            </button>
          </div>
        </nav>

        <div className="px-3 py-3 border-t border-slate-800/80 shrink-0">
          <button
            type="button"
            onClick={onBackToHome}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-700/80 bg-[#0F1C3F]/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Website</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-[100dvh] pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] lg:pb-0 min-w-0">
        <header className="sticky top-0 z-30 pt-safe pl-safe pr-safe border-b border-slate-800/80 bg-[#060D1F]/90 backdrop-blur-xl no-print">
          <div className="mx-auto flex min-h-[60px] max-w-6xl items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileMoreOpen(true)}
                aria-label="Open Admin Menu"
                className="lg:hidden inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700/80 bg-[#0F1C3F] text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <Menu className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={onBackToHome}
                aria-label="Back to Home"
                className="hidden sm:inline-flex h-9 px-3 items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-[#0F1C3F]/80 text-slate-200 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <Home className="h-3.5 w-3.5 text-cyan-400" />
                <span className="text-xs font-semibold whitespace-nowrap">Website</span>
              </button>
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm sm:text-base font-bold text-white truncate leading-tight">
                  {navItems.find((n) => n.id === activeTab)?.label || 'OneClick ISP Admin'}
                </p>
                <p className="text-[11px] text-slate-400 font-medium truncate leading-tight">
                  {websiteSettings?.companyName || DEFAULT_WEBSITE_SETTINGS_CLIENT.companyName} · NOC Portal
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="hidden md:inline-flex shrink-0">
                <LiveClockBadge variant="dark-header" />
              </div>
              {paymentStats.pendingCount > 0 && activeTab !== 'pending_utr' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('pending_utr')}
                  className="hidden md:inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-3 py-2 text-xs font-bold text-white shadow-lg shadow-orange-500/20 transition-all cursor-pointer"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>{paymentStats.pendingCount} Pending UTR</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void syncLivePayments(true)}
                disabled={syncingPayments}
                aria-label="Refresh live data"
                className="inline-flex h-11 w-11 sm:h-9 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-[#0F1C3F]/80 text-slate-200 hover:bg-slate-800 hover:text-white disabled:opacity-60 transition-colors cursor-pointer"
              >
                <RefreshCw
                  className={`h-4 w-4 sm:h-3.5 sm:w-3.5 text-cyan-400 ${syncingPayments ? 'animate-spin' : ''}`}
                />
                <span className="hidden md:inline text-xs font-semibold whitespace-nowrap">
                  Refresh
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowChangePasswordModal(true)}
                aria-label="Change Password"
                className="inline-flex h-11 w-11 sm:h-9 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-[#0F1C3F]/80 text-slate-200 hover:border-amber-500/50 hover:bg-amber-500/10 transition-colors cursor-pointer"
              >
                <KeyRound className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-amber-400" />
                <span className="hidden sm:inline text-xs font-semibold whitespace-nowrap">
                  Password
                </span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Logout Admin"
                className="inline-flex h-11 w-11 sm:h-9 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20 hover:text-white transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                <span className="hidden sm:inline text-xs font-semibold whitespace-nowrap">
                  Logout
                </span>
              </button>
            </div>
          </div>
          <div className="md:hidden border-t border-slate-800/80 bg-[#07112B]/90 px-3 sm:px-6 py-1.5 flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap">
              Live Server Time (IST)
            </span>
            <LiveClockBadge variant="dark-header" className="!py-0.5 !px-2 !text-[11px]" />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
          {/* 1. DASHBOARD OVERVIEW (EXECUTIVE DARK NOC) */}
          {activeTab === 'overview' && (
            <ErrorBoundary
              compact
              sectionTitle="Dashboard Overview"
              resetKeys={[activeTab]}
              onReset={() => setActiveTab('overview')}
              onBackToHome={onBackToHome}
            >
              <AdminOverviewTab
                operatorToken={safeOperatorAuthToken}
                customers={customers}
                bills={bills}
                payments={overviewPayments}
                bookings={overviewBookings}
                complaints={overviewComplaints}
                onNavigate={navigateFromOverview}
              />
            </ErrorBoundary>
          )}

          {activeTab === 'network_alerts' && (
            <ErrorBoundary
              compact
              sectionTitle="Service Alert & Push Notification Console"
              resetKeys={[activeTab]}
              onReset={() => setActiveTab('overview')}
              onBackToHome={onBackToHome}
            >
              <AdminNetworkAlertTab operatorToken={safeOperatorAuthToken} customers={customers} />
            </ErrorBoundary>
          )}

          {/* Secondary Admin Modules (Block A) — Contrast-Safe Elevated Panel */}
          {(
            [
              'plans',
              'pending_utr',
              'expiry',
              'technician',
              'collection',
              'areas',
              'reports',
              'settings',
              'paytm_settings',
              'payments',
            ] as OperatorTab[]
          ).includes(activeTab) && (
            <div className="rounded-3xl border border-slate-700/60 bg-[#F8FAFC] text-[#0F172A] p-3.5 sm:p-6 shadow-2xl space-y-5">
              <ErrorBoundary
                compact
                sectionTitle="Admin Management Module"
                resetKeys={[activeTab]}
                onReset={() => setActiveTab('overview')}
                onBackToHome={onBackToHome}
              >
          {/* 3. INTERNET PLANS MANAGEMENT (BASIC / STANDARD / PREMIUM) */}
          {activeTab === 'plans' && (
            <AdminPlansTab
              operatorToken={operatorAuthToken}
              plans={managedPlans}
              customers={customers}
              onPlansSaved={setManagedPlans}
              onOpenPaytmLinks={() => {
                setPaytmSaveError('');
                setPaytmSaveSuccess('');
                setPaytmModalOpen(true);
                void loadPaytmLinks();
              }}
            />
          )}

          {/* 5. PAYMENT VERIFICATION (ZERO-FEE UPI AUTO-SMS + MANUAL OVERRIDE & LEGACY UTR QUEUE) */}
          {activeTab === 'pending_utr' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#0A1E46] tracking-tight">
                    Payment Verification
                  </h2>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Review Zero-Fee UPI UTR submissions and Bank SMS webhook credits. Approve or
                    reject pending payments in one click if SMS is delayed.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void loadZeroFeeUpiQueue()}
                    disabled={zeroFeeUpiLoading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#0A1E46] cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${zeroFeeUpiLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh Queue</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('payments')}
                    className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#0A1E46] cursor-pointer"
                  >
                    View All Payments ({paymentStats.total})
                  </button>
                </div>
              </div>

              {/* Zero-Fee UPI Payment Verification Panel */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#0D63C9]">
                      Zero-Fee Direct UPI · 7208749934@upi
                    </p>
                    <h3 className="mt-0.5 font-display text-base sm:text-lg font-bold text-[#0A1E46]">
                      UPI UTR Verification Queue ({pendingZeroFeeUpiCount} pending)
                    </h3>
                  </div>
                  <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                    {(
                      [
                        { id: 'pending', label: `Pending (${pendingZeroFeeUpiCount})` },
                        {
                          id: 'completed',
                          label: `Completed (${zeroFeeUpiQueue.filter((p) => p.status === 'completed').length})`,
                        },
                        {
                          id: 'rejected',
                          label: `Rejected (${zeroFeeUpiQueue.filter((p) => p.status === 'rejected').length})`,
                        },
                        { id: 'all', label: `All (${zeroFeeUpiQueue.length})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setZeroFeeUpiFilter(tab.id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                          zeroFeeUpiFilter === tab.id
                            ? 'bg-white text-[#0A1E46] shadow-2xs'
                            : 'text-slate-600 hover:text-[#0A1E46]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {zeroFeeUpiNotice && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>{zeroFeeUpiNotice}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setZeroFeeUpiNotice('')}
                      aria-label="Dismiss UPI notice"
                      className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={zeroFeeUpiSearch}
                    onChange={(e) => setZeroFeeUpiSearch(e.target.value)}
                    placeholder="Filter by Tracking ID (RENEW/742918 / NEWBOOK300/849210), 12-digit UTR, Mobile, or Customer..."
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:bg-white focus:outline-none"
                  />
                </div>

                {(() => {
                  const q = zeroFeeUpiSearch.trim().toLowerCase();
                  const visibleUpi = zeroFeeUpiQueue.filter((row) => {
                    if (zeroFeeUpiFilter !== 'all' && row.status !== zeroFeeUpiFilter) return false;
                    if (!q) return true;
                    return (
                      matchesTrackingQuery(zeroFeeUpiSearch, {
                        trackingId: row.trackingId,
                        orderId: row.orderId,
                        utrNumber: row.utrNumber,
                        mobile: row.customerMobile,
                        userId: row.userId,
                      }) ||
                      [
                        row.trackingId,
                        row.utrNumber,
                        row.customerName,
                        row.userId,
                        row.userEmail,
                        row.customerMobile,
                        row.planName,
                        row.adminRemark,
                      ]
                        .filter(Boolean)
                        .join(' ')
                        .toLowerCase()
                        .includes(q)
                    );
                  });

                  if (visibleUpi.length === 0) {
                    return (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                        No Zero-Fee UPI payments in the &ldquo;{zeroFeeUpiFilter}&rdquo; view.
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-3">
                      {visibleUpi.map((row) => {
                        const isBusy = zeroFeeUpiBusyId === row.id;
                        const trackId = row.trackingId || row.orderId;
                        const remarkDraft =
                          adminRemarkMap[row.id] ?? adminRemarkMap[trackId] ?? row.adminRemark ?? '';
                        const workflowLabel = normalizeRenewalWorkflowStatus(row.status);
                        return (
                          <div
                            key={row.id}
                            className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                          >
                            <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded-md bg-[#0B1F51] px-2 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                                    {trackId}
                                  </span>
                                  <span className="text-sm font-bold text-[#0A1E46]">
                                    {row.customerName}
                                  </span>
                                  {row.userId && (
                                    <span className="font-mono text-xs text-slate-600">
                                      {row.userId}
                                    </span>
                                  )}
                                  {row.customerMobile && (
                                    <span className="font-mono text-xs text-slate-600">
                                      · {row.customerMobile}
                                    </span>
                                  )}
                                  <span
                                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                                      row.status === 'completed'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : row.status === 'rejected'
                                          ? 'bg-red-100 text-red-800'
                                          : 'bg-amber-100 text-amber-900'
                                    }`}
                                  >
                                    {workflowLabel}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-700">
                                  <strong>Plan:</strong> {row.planName}
                                  {row.address ? ` · ${row.address}` : ''}
                                  {row.userEmail ? ` · ${row.userEmail}` : ''}
                                </p>
                                <p className="font-mono text-xs text-[#0A1E46]">
                                  <strong>12-Digit UTR:</strong>{' '}
                                  <span className="font-bold text-[#0D63C9]">{row.utrNumber}</span>{' '}
                                  ·{' '}
                                  <span className="text-slate-600">Order: {row.orderId}</span> ·{' '}
                                  <span className="text-slate-500">
                                    {formatSafeDateTime(row.createdAt)}
                                  </span>
                                </p>
                                {(row.adminRemark || row.verifiedBy) && (
                                  <p className="text-[11px] text-slate-600">
                                    {row.adminRemark ? `Admin Remark: ${row.adminRemark}` : `Status Note: ${row.verifiedBy}`}
                                  </p>
                                )}
                              </div>

                              <div className="text-left md:text-right shrink-0">
                                <p className="font-mono text-lg font-extrabold text-[#0A1E46] tabular-nums">
                                  {formatINR(row.amount)}
                                </p>
                                <p className="text-[11px] text-emerald-700 font-semibold">
                                  {row.paymentMethod === 'custom_upi' ? 'Custom UPI (₹0 Fee)' : row.paymentMethod}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-200">
                              <div className="flex-1 flex items-center gap-2">
                                <input
                                  type="text"
                                  value={remarkDraft}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setAdminRemarkMap((prev) => ({
                                      ...prev,
                                      [row.id]: val,
                                      [trackId]: val,
                                    }));
                                  }}
                                  placeholder="Optional Admin Remark (shown on customer Track Booking page)..."
                                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[16px] sm:text-xs text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleZeroFeeUpiDecision(
                                      row,
                                      row.status === 'completed'
                                        ? 'approve'
                                        : row.status === 'rejected'
                                          ? 'reject'
                                          : 'pending',
                                      remarkDraft
                                    )
                                  }
                                  className="shrink-0 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B1F51] cursor-pointer"
                                >
                                  Save Note
                                </button>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {row.status !== 'completed' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleZeroFeeUpiDecision(row, 'approve', remarkDraft)
                                    }
                                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    <span>{isBusy ? 'Saving...' : 'Verify & Renew Plan'}</span>
                                  </button>
                                )}
                                {row.status !== 'pending' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleZeroFeeUpiDecision(row, 'pending', remarkDraft)
                                    }
                                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-amber-900 cursor-pointer"
                                  >
                                    <span>Pending</span>
                                  </button>
                                )}
                                {row.status !== 'rejected' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleZeroFeeUpiDecision(row, 'reject', remarkDraft)
                                    }
                                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    <span>Reject (Invalid UTR)</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* Incoming Bank SMS Logs (Firestore bank_sms_logs) */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#0A1E46]">
                      Firestore Bank SMS Logs ({bankSmsLogs.length})
                    </p>
                    <span className="font-mono text-[11px] text-slate-600">
                      Collection: bank_sms_logs · Auto-matches UTR + Amount
                    </span>
                  </div>
                  {bankSmsLogs.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      No bank SMS credits logged in Firestore yet. Any matching{' '}
                      <span className="font-mono font-semibold">utr_number</span> +{' '}
                      <span className="font-semibold font-mono">amount</span> in{' '}
                      <span className="font-mono font-semibold">bank_sms_logs</span> automatically
                      approves the customer payment.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white max-h-48 overflow-y-auto">
                      {bankSmsLogs.slice(0, 15).map((log) => (
                        <div
                          key={log.id}
                          className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-mono font-bold text-[#0A1E46]">
                              UTR {log.utrNumber || log.utr_number} · {formatINR(log.amount)}{' '}
                              <span className="font-normal text-slate-500">({log.sender})</span>
                            </p>
                            <p className="text-[11px] text-slate-500 truncate max-w-md">
                              {log.message}
                            </p>
                          </div>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                              log.matched
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {log.matched ? 'Auto-Matched' : 'Waiting for Customer UTR'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {verifyNotice && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                    <span>{verifyNotice}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setVerifyNotice('')}
                    className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
                    aria-label="Dismiss notification"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={pendingUtrSearch}
                    onChange={(e) => setPendingUtrSearch(e.target.value)}
                    placeholder="Search pending UTR by Customer Name, User ID, Mobile, or 12-Digit UTR..."
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-[#F96302] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="text-xs font-semibold text-[#0A1E46] tabular-nums px-2">
                  {pendingUtrPayments.length} pending verification
                </div>
              </div>

              {pendingUtrPayments.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-2">
                  <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
                  <h3 className="text-base font-bold text-[#0A1E46]">No Pending UTR Payments</h3>
                  <p className="text-sm text-slate-500">
                    All submitted customer payments have been verified or processed.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingUtrPayments.map((pay) => {
                    const rowKey = pay.trackingNumber || pay.id;
                    const isBusy = verifyingPaymentId === rowKey;
                    const rejectReason = utrRejectReasons[rowKey] || '';
                    return (
                      <div
                        key={rowKey}
                        className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-3"
                      >
                        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-base font-bold text-[#0A1E46]">
                                {pay.accountName}
                              </span>
                              <span className="font-mono text-xs font-semibold text-slate-600">
                                {pay.accountUserId}
                                {pay.accountMobile ? ` · ${pay.accountMobile}` : ''}
                              </span>
                              <span className="rounded-md bg-orange-50 border border-orange-200 px-2 py-0.5 text-[11px] font-bold text-[#F96302]">
                                PENDING UTR
                              </span>
                            </div>
                            <p className="text-xs text-slate-600">
                              {pay.planName || pay.description} ·{' '}
                              {pay.bankOrGatewayName || formatPaymentMethodLabel(pay.paymentMethod)} ·{' '}
                              {pay.paidAt}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-[#0A1E46] pt-1">
                              {pay.paytmTxnId && (
                                <span>
                                  <strong>TXNID:</strong> {pay.paytmTxnId}
                                </span>
                              )}
                              {pay.bankTxnId && (
                                <span className="text-[#0D63C9]">
                                  <strong>BANKTXNID:</strong> {pay.bankTxnId}
                                </span>
                              )}
                              <span>
                                <strong>UTR:</strong>{' '}
                                {pay.utrAvailable === false ||
                                (pay.paymentMethod === 'Paytm' && !pay.utrNumber?.trim()) ? (
                                  <span className="inline-flex items-center rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-sans font-bold text-amber-800">
                                    UTR Not Available
                                  </span>
                                ) : (
                                  pay.utrNumber || pay.transactionRef || '—'
                                )}
                              </span>
                              <span className="text-slate-500">
                                Tracking: {pay.trackingNumber}
                              </span>
                            </div>
                          </div>

                          <div className="text-left md:text-right shrink-0">
                            <p className="text-xl font-bold text-[#0A1E46] tabular-nums">
                              {formatINR(pay.amount)}
                            </p>
                            <p className="text-[11px] text-slate-500 capitalize">
                              {(pay.paymentType || 'payment').replace(/_/g, ' ')}
                            </p>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center justify-between">
                          <input
                            type="text"
                            value={rejectReason}
                            onChange={(e) =>
                              setUtrRejectReasons((prev) => ({
                                ...prev,
                                [rowKey]: e.target.value,
                              }))
                            }
                            placeholder="Optional rejection reason (e.g. UTR not found in Paytm merchant settlement)..."
                            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-[#F96302] focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleOperatorVerifyPayment(pay, 'success')}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{isBusy ? 'Verifying...' : 'Verify & Activate Plan'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleOperatorVerifyPayment(
                                  pay,
                                  'failed',
                                  undefined,
                                  rejectReason
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-rose-700 cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Reject UTR</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 9, 10, 11, 12: EXPIRY REMINDERS, TECHNICIAN JOBS, CASH/UPI COLLECTION, AREA NOTICES */}
          {(activeTab === 'expiry' ||
            activeTab === 'technician' ||
            activeTab === 'collection' ||
            activeTab === 'areas') && (
            <OperatorSmartToolsTab
              activeSection={activeTab}
              hideHeaderTabs
              onSectionChange={(sec) => {
                setSmartToolSection(sec);
                setActiveTab(sec);
              }}
              customers={customers}
              unifiedPayments={unifiedPayments}
              extraBills={extraBillsList}
              connectionRequests={connectionRequests}
              complaints={complaints}
              onOpenCustomer={(cust) => openCustomerEditor(cust, false)}
              onUpdateBookingStatus={(reqId, nextStatus) => {
                onUpdateConnectionStatus(reqId, nextStatus);
                if (operatorAuthToken) {
                  void updateServerBookingStatus(operatorAuthToken, reqId, nextStatus);
                }
              }}
              onUpdateComplaint={onUpdateComplaint}
            />
          )}

          {/* 13. REPORTS & CSV EXPORT */}
          {activeTab === 'reports' && (
            <AdminReportsTab
              operatorToken={operatorAuthToken}
              customers={customers}
              bills={bills}
              payments={unifiedPayments}
              bookings={connectionRequests}
              complaints={complaints}
            />
          )}

          {/* 15. WEBSITE SETTINGS */}
          {activeTab === 'settings' && (
            <AdminSettingsTab
              operatorToken={operatorAuthToken}
              settings={websiteSettings}
              customers={customers}
              bills={bills}
              complaints={complaints}
              onSettingsSaved={setWebsiteSettings}
              onOperatorTokenUpdated={onAuthenticated}
              isOwnerAdmin={isMainOwnerAdmin}
              onOpenOwnerVerification={() => setActiveTab('owner_verification_setup')}
            />
          )}

          {/* PAYTM PAYMENT INTEGRATION SETTINGS & RECONCILIATION */}
          {activeTab === 'paytm_settings' && (
            <AdminPaytmSettingsTab
              operatorAuthToken={operatorAuthToken}
              customers={customers}
              onOpenPaytmLinks={() => {
                setPaytmSaveError('');
                setPaytmSaveSuccess('');
                setPaytmModalOpen(true);
                void loadPaytmLinks();
              }}
              onReconciled={() => void syncLivePayments()}
              onNotify={(msg) => setVerifyNotice(msg)}
            />
          )}

          {/* TAB 1: ALL CUSTOMERS LIVE PAYMENT HISTORY (UPI ONLY — PENDING VERIFICATION, COMPLETED, FAILED, ERROR) */}
          {activeTab === 'payments' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#0B1F51]">
                    All Customers Live Payment History
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600">
                    Every customer payment record updates here live with separate TXNID, BANKTXNID, UTR
                    (or UTR Not Available), and 14-digit Tracking ID.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('paytm_settings')}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#F96302] hover:bg-orange-600 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>Paytm Integration &amp; Reconcile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaytmSaveError('');
                      setPaytmSaveSuccess('');
                      setPaytmModalOpen(true);
                      void loadPaytmLinks();
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#002970] hover:bg-[#001D52] px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Link2 className="h-4 w-4 text-[#00BAF2]" />
                    <span>
                      Paytm Payment Links ({paytmConfiguredCount}/{paytmTotalSlots})
                    </span>
                  </button>
                </div>
              </div>

              {verifyNotice && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                    <span>{verifyNotice}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setVerifyNotice('')}
                    className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
                    aria-label="Dismiss notification"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                  <div className="md:col-span-5 relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={paySearch}
                      onChange={(e) => setPaySearch(e.target.value)}
                      placeholder="Search by Customer Name, User ID, Mobile, 12-Digit UTR, or 14-Digit ID..."
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-7 flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                    {(
                      [
                        { id: 'all', label: `All (${paymentStats.total})` },
                        {
                          id: 'pending_verification',
                          label: `Pending Verification (${paymentStats.pendingCount})`,
                        },
                        { id: 'success', label: `Verified (${paymentStats.completedCount})` },
                        { id: 'failed', label: `Failed (${paymentStats.failedCount})` },
                        { id: 'cancelled', label: `Cancelled (${paymentStats.cancelledCount})` },
                        { id: 'error', label: `Error (${paymentStats.errorCount})` },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setPayStatusFilter(st.id)}
                        className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                          payStatusFilter === st.id
                            ? 'bg-white text-[#0B1F51] shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                {filteredPayments.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <CreditCard className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="font-display text-sm font-bold text-[#0B1F51]">
                      No payment records match the current filter
                    </p>
                    <p className="text-xs text-slate-500">
                      As soon as any customer submits a 12-digit UPI Reference / UTR proof (or logs
                      a failed UPI attempt), it will appear here immediately.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Mobile Card List (Easy touch view, zero horizontal scroll) */}
                    <div className="md:hidden divide-y divide-slate-100">
                      {filteredPayments.map((pay) => {
                        const st = pay.status || 'success';
                        const rowKey = pay.trackingNumber || pay.id;
                        const isBusy = verifyingPaymentId === rowKey;
                        const matchedBill = pay.billId ? findBillById(pay.billId) : null;
                        const matchedCustomer = customers.find(
                          (c) =>
                            c.id === pay.accountCustomerId ||
                            (pay.accountUserId &&
                              (c.userId || '').toLowerCase() === pay.accountUserId.toLowerCase()) ||
                            (pay.accountMobile &&
                              (c.mobile || '').replace(/\D/g, '').slice(-10) ===
                                (pay.accountMobile || '').replace(/\D/g, '').slice(-10))
                        );

                        return (
                          <div
                            key={`mob-${pay.id}-${pay.trackingNumber}`}
                            className={`p-3.5 space-y-2.5 ${
                              st === 'pending_verification' ? 'bg-amber-50/40' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-[#0B1F51] truncate">
                                  {pay.accountName || matchedCustomer?.name || 'Customer'}
                                </p>
                                <p className="font-mono text-[11px] text-slate-600 truncate">
                                  {pay.accountUserId || matchedCustomer?.userId || 'Guest'}
                                  {(pay.accountMobile || matchedCustomer?.mobile)
                                    ? ` · ${pay.accountMobile || matchedCustomer?.mobile}`
                                    : ''}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                                  {formatINR(pay.amount)}
                                </p>
                                <p
                                  className={`text-[11px] font-bold ${
                                    st === 'pending_verification'
                                      ? 'text-amber-700'
                                      : st === 'success'
                                        ? 'text-emerald-700'
                                        : st === 'cancelled'
                                          ? 'text-slate-600'
                                          : 'text-red-700'
                                  }`}
                                >
                                  {st === 'pending_verification'
                                    ? 'Pending UTR'
                                    : st === 'success'
                                      ? 'Verified Paid'
                                      : st === 'cancelled'
                                        ? 'Cancelled'
                                        : st === 'failed'
                                          ? 'Failed'
                                          : 'Error'}
                                </p>
                                {st === 'success' && pay.planActivated && (
                                  <span className="mt-0.5 inline-flex items-center rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">
                                    Plan Activated
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2 text-[11px] space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 space-y-0.5">
                                  {pay.paytmTxnId && (
                                    <p className="font-mono font-bold text-[#0A1E46] break-all">
                                      TXNID: {pay.paytmTxnId}
                                    </p>
                                  )}
                                  {(pay.bankTxnId ||
                                    (pay.bankReferenceNumber &&
                                      pay.bankReferenceNumber !== pay.utrNumber &&
                                      pay.bankReferenceNumber !== pay.paytmTxnId)) && (
                                    <p className="font-mono text-[10px] font-semibold text-[#0D63C9] break-all">
                                      BANKTXNID: {pay.bankTxnId || pay.bankReferenceNumber}
                                    </p>
                                  )}
                                  <p className="font-mono font-bold text-slate-900 break-all">
                                    UTR:{' '}
                                    {pay.utrAvailable === false ||
                                    (pay.paymentMethod === 'Paytm' && !pay.utrNumber?.trim()) ? (
                                      <span className="inline-flex items-center rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-sans font-bold text-amber-800">
                                        UTR Not Available
                                      </span>
                                    ) : (
                                      pay.utrNumber || pay.transactionRef || '—'
                                    )}
                                  </p>
                                  {pay.paytmOrderId && (
                                    <p className="font-mono text-[10px] text-slate-500 break-all">
                                      ORDERID: {pay.paytmOrderId}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopyText(
                                      `mob-utr-${rowKey}`,
                                      (pay.utrAvailable !== false && pay.utrNumber) ||
                                        pay.paytmTxnId ||
                                        pay.bankTxnId ||
                                        pay.bankReferenceNumber ||
                                        pay.transactionRef ||
                                        ''
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-[#0B1F51] shrink-0 cursor-pointer"
                                >
                                  {copiedUtrKey === `mob-utr-${rowKey}` ? (
                                    <>
                                      <Check className="h-3 w-3 text-emerald-600" />
                                      <span>Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="h-3 w-3" />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>
                              </div>
                              <p className="text-slate-600 truncate">
                                {pay.planName || pay.description} ·{' '}
                                {pay.bankOrGatewayName || formatPaymentMethodLabel(pay.paymentMethod)}
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-mono text-[10px] text-slate-500">{pay.paidAt}</p>
                                {pay.reconciliationSource && (
                                  <span className="rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#0A1E46]">
                                    {pay.reconciliationSource === 'webhook'
                                      ? 'Paytm Webhook'
                                      : pay.reconciliationSource === 'fetch_api'
                                        ? 'Fetch API'
                                        : pay.reconciliationSource === 'order_status_api'
                                          ? 'Status API'
                                          : pay.reconciliationSource === 'manual_reconcile'
                                            ? 'Manual Reconcile'
                                            : pay.reconciliationSource.replace(/_/g, ' ')}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Operator Inline Real UTR & Bank Reference Paste / Auto-Update Editor */}
                            {editingUtrKey === rowKey && (
                              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-[11px] font-bold text-[#0B1F51]">
                                    Paste Real UTR &amp; Ref (Auto-Updates Bill Everywhere)
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => void handlePasteRealUtrFromClipboard()}
                                    className="inline-flex items-center gap-1 rounded-md bg-[#0B1F51] px-2 py-1 text-[10px] font-bold text-white cursor-pointer"
                                  >
                                    <ClipboardPaste className="h-3 w-3" />
                                    <span>Paste</span>
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  value={realUtrInput}
                                  onPaste={(e) => {
                                    const txt = e.clipboardData.getData('text');
                                    if (txt && txt.length > 12) {
                                      e.preventDefault();
                                      const parsed = extractUtrAndRefFromText(txt);
                                      if (parsed.utrNumber) {
                                        setRealUtrInput(parsed.utrNumber);
                                        setRealBankRefInput(parsed.bankReferenceNumber);
                                      }
                                    }
                                  }}
                                  onChange={(e) => setRealUtrInput(e.target.value)}
                                  placeholder="Real 12-Digit UTR Number"
                                  className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                                />
                                <input
                                  type="text"
                                  value={realBankRefInput}
                                  onChange={(e) => setRealBankRefInput(e.target.value)}
                                  placeholder="Bank / UPI Reference Number (Optional)"
                                  className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                                />
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy || !realUtrInput.trim()}
                                    onClick={() =>
                                      void handleOperatorVerifyPayment(pay, 'success', {
                                        utrNumber: realUtrInput.trim(),
                                        bankReferenceNumber:
                                          realBankRefInput.trim() || realUtrInput.trim(),
                                        transactionRef: realUtrInput.trim(),
                                      })
                                    }
                                    className="flex-1 min-h-[40px] rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60 cursor-pointer"
                                  >
                                    {isBusy ? 'Syncing...' : 'Save & Update Bill'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingUtrKey('')}
                                    className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            )}

                            {(st === 'failed' || st === 'error') &&
                              (pay.failureReason || pay.errorCode) && (
                                <p className="rounded-md bg-red-50 border border-red-100 px-2.5 py-1.5 text-[11px] text-red-700">
                                  {pay.failureReason || 'Transaction did not complete'}
                                </p>
                              )}

                            <div className="flex flex-wrap gap-2 pt-0.5">
                              {st === 'pending_verification' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleOperatorVerifyPayment(pay, 'success')}
                                    className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-60 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    <span>{isBusy ? 'Saving...' : 'Approve'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleOperatorVerifyPayment(pay, 'failed')}
                                    className="min-h-[42px] inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-60 cursor-pointer"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    <span>Reject</span>
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => openRealUtrEditor(pay)}
                                className="min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#0B1F51] cursor-pointer"
                              >
                                <ClipboardPaste className="h-3.5 w-3.5" />
                                <span>Update UTR</span>
                              </button>
                              {matchedBill && (st === 'success' || st === 'pending_verification') && (
                                <button
                                  type="button"
                                  onClick={() => onViewInvoice(matchedBill)}
                                  className="min-h-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0D63C9] cursor-pointer"
                                >
                                  View Bill
                                </button>
                              )}
                              {matchedCustomer && (
                                <button
                                  type="button"
                                  onClick={() => openCustomerEditor(matchedCustomer, false)}
                                  className="min-h-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F51] cursor-pointer"
                                >
                                  Profile
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto scroll-touch-x">
                      <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4">Customer / User ID / Mobile</th>
                          <th className="py-3 px-4">TXNID / BANKTXNID / UTR</th>
                          <th className="py-3 px-4">Plan, Source &amp; Notes</th>
                          <th className="py-3 px-4">Mode</th>
                          <th className="py-3 px-4 text-right">Amount</th>
                          <th className="py-3 px-4 text-right">Verify / Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredPayments.map((pay) => {
                          const st = pay.status || 'success';
                          const rowKey = pay.trackingNumber || pay.id;
                          const isBusy = verifyingPaymentId === rowKey;
                          const matchedBill = pay.billId ? findBillById(pay.billId) : null;
                          const matchedCustomer = customers.find(
                            (c) =>
                              c.id === pay.accountCustomerId ||
                              (pay.accountUserId &&
                                (c.userId || '').toLowerCase() === pay.accountUserId.toLowerCase()) ||
                              (pay.accountMobile &&
                                (c.mobile || '').replace(/\D/g, '').slice(-10) ===
                                  (pay.accountMobile || '').replace(/\D/g, '').slice(-10))
                          );
                          return (
                            <tr
                              key={`${pay.id}-${pay.trackingNumber}`}
                              className={`align-top ${
                                st === 'pending_verification'
                                  ? 'bg-amber-50/40 hover:bg-amber-50/70'
                                  : 'hover:bg-slate-50/70'
                              }`}
                            >
                              <td className="py-3 px-4 whitespace-nowrap">
                                {st === 'pending_verification' ? (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 border border-amber-300 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                                    <Clock className="h-3 w-3" />
                                    Pending Verification
                                  </span>
                                ) : st === 'success' ? (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Completed
                                  </span>
                                ) : st === 'cancelled' ? (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 border border-slate-300 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                                    <XCircle className="h-3 w-3" />
                                    Cancelled
                                  </span>
                                ) : st === 'failed' ? (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-red-50 border border-red-200 px-2 py-0.5 text-[11px] font-bold text-red-700">
                                    <XCircle className="h-3 w-3" />
                                    Failed
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                                    <AlertCircle className="h-3 w-3" />
                                    Error
                                  </span>
                                )}
                                {st === 'success' && pay.planActivated && (
                                  <div className="mt-1">
                                    <span className="inline-flex items-center rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                                      Plan Activated
                                      {pay.activatedExpiryDate ? ` · Exp ${pay.activatedExpiryDate}` : ''}
                                    </span>
                                  </div>
                                )}
                                <p className="mt-1 font-mono text-[10px] text-slate-500">
                                  {pay.txnDate || pay.paidAt}
                                </p>
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-semibold text-slate-900">
                                  {pay.accountName || matchedCustomer?.name || 'Customer'}
                                </p>
                                <p className="font-mono text-[11px] text-[#0B1F51] font-semibold">
                                  ID: {pay.accountUserId || matchedCustomer?.userId || 'Guest'}
                                </p>
                                {(pay.accountMobile || matchedCustomer?.mobile) && (
                                  <p className="font-mono text-[11px] text-slate-600">
                                    Mob: {pay.accountMobile || matchedCustomer?.mobile}
                                  </p>
                                )}
                              </td>
                              <td className="py-3 px-4 font-mono text-[11px] space-y-1">
                                {pay.paytmTxnId && (
                                  <p className="font-bold text-[#0A1E46] break-all">
                                    TXNID: {pay.paytmTxnId}
                                  </p>
                                )}
                                {(pay.bankTxnId ||
                                  (pay.bankReferenceNumber &&
                                    pay.bankReferenceNumber !== pay.utrNumber &&
                                    pay.bankReferenceNumber !== pay.paytmTxnId)) && (
                                  <p className="text-[10px] font-semibold text-[#0D63C9] break-all">
                                    BANKTXNID: {pay.bankTxnId || pay.bankReferenceNumber}
                                  </p>
                                )}
                                <div className="flex items-center gap-1.5">
                                  <p className="font-bold text-slate-900 break-all">
                                    UTR:{' '}
                                    {pay.utrAvailable === false ||
                                    (pay.paymentMethod === 'Paytm' && !pay.utrNumber?.trim()) ? (
                                      <span className="inline-flex items-center rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-sans font-bold text-amber-800">
                                        UTR Not Available
                                      </span>
                                    ) : (
                                      pay.utrNumber || pay.transactionRef || '—'
                                    )}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopyText(
                                        `desk-utr-${rowKey}`,
                                        (pay.utrAvailable !== false && pay.utrNumber) ||
                                          pay.paytmTxnId ||
                                          pay.bankTxnId ||
                                          pay.bankReferenceNumber ||
                                          pay.transactionRef ||
                                          ''
                                      )
                                    }
                                    className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#0B1F51] hover:bg-slate-100 shrink-0 cursor-pointer"
                                    title="Copy UTR / Transaction ID"
                                  >
                                    {copiedUtrKey === `desk-utr-${rowKey}` ? (
                                      <Check className="h-3 w-3 text-emerald-600" />
                                    ) : (
                                      <Copy className="h-3 w-3" />
                                    )}
                                  </button>
                                </div>
                                {pay.paytmOrderId && (
                                  <p className="text-[10px] text-slate-500 break-all">
                                    ORDERID: {pay.paytmOrderId}
                                  </p>
                                )}
                                <p className="text-slate-500">
                                  {/^\d{14}$/.test(pay.trackingNumber || '')
                                    ? `14-Digit Code: ${pay.trackingNumber}`
                                    : `Attempt Ref: ${pay.trackingNumber || '—'}`}
                                </p>
                                {editingUtrKey === rowKey ? (
                                  <div className="mt-1.5 rounded-lg border border-blue-200 bg-blue-50/80 p-2 space-y-1.5 font-sans">
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="text-[10px] font-bold text-[#0B1F51]">
                                        Paste Real UTR / Ref
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => void handlePasteRealUtrFromClipboard()}
                                        className="inline-flex items-center gap-1 rounded bg-[#0B1F51] px-1.5 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                                      >
                                        <ClipboardPaste className="h-2.5 w-2.5" />
                                        <span>Paste</span>
                                      </button>
                                    </div>
                                    <input
                                      type="text"
                                      value={realUtrInput}
                                      onPaste={(e) => {
                                        const txt = e.clipboardData.getData('text');
                                        if (txt && txt.length > 12) {
                                          e.preventDefault();
                                          const parsed = extractUtrAndRefFromText(txt);
                                          if (parsed.utrNumber) {
                                            setRealUtrInput(parsed.utrNumber);
                                            setRealBankRefInput(parsed.bankReferenceNumber);
                                          }
                                        }
                                      }}
                                      onChange={(e) => setRealUtrInput(e.target.value)}
                                      placeholder="12-Digit Real UTR"
                                      className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900"
                                    />
                                    <input
                                      type="text"
                                      value={realBankRefInput}
                                      onChange={(e) => setRealBankRefInput(e.target.value)}
                                      placeholder="Bank / UPI Ref (Optional)"
                                      className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900"
                                    />
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={isBusy || !realUtrInput.trim()}
                                        onClick={() =>
                                          void handleOperatorVerifyPayment(pay, 'success', {
                                            utrNumber: realUtrInput.trim(),
                                            bankReferenceNumber:
                                              realBankRefInput.trim() || realUtrInput.trim(),
                                            transactionRef: realUtrInput.trim(),
                                          })
                                        }
                                        className="rounded bg-emerald-600 hover:bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white disabled:opacity-60 cursor-pointer"
                                      >
                                        Save &amp; Sync Bill
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingUtrKey('')}
                                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openRealUtrEditor(pay)}
                                    className="font-sans inline-flex items-center gap-1 text-[10px] font-bold text-[#0D63C9] hover:underline cursor-pointer"
                                  >
                                    <ClipboardPaste className="h-3 w-3" />
                                    <span>Paste / Update Real UTR to Bill</span>
                                  </button>
                                )}
                              </td>
                              <td className="py-3 px-4 max-w-xs">
                                <p className="font-medium text-slate-900 text-xs">
                                  {pay.planName || pay.description}
                                </p>
                                {pay.source && (
                                  <p className="text-[11px] text-[#0D63C9] font-medium mt-0.5">
                                    Source: {pay.source}
                                  </p>
                                )}
                                {pay.reconciliationSource && (
                                  <span className="mt-1 inline-flex items-center rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[10px] font-bold text-[#0A1E46]">
                                    {pay.reconciliationSource === 'webhook'
                                      ? 'Paytm Signed Webhook'
                                      : pay.reconciliationSource === 'fetch_api'
                                        ? 'Paytm Fetch API'
                                        : pay.reconciliationSource === 'order_status_api'
                                          ? 'Paytm Order Status API'
                                          : pay.reconciliationSource === 'manual_reconcile'
                                            ? 'Admin Manual Reconcile'
                                            : pay.reconciliationSource.replace(/_/g, ' ')}
                                  </span>
                                )}
                                {pay.verifiedAt && st === 'success' && (
                                  <p className="text-[11px] text-emerald-700 font-medium mt-0.5">
                                    Verified at {pay.verifiedAt}
                                  </p>
                                )}
                                {(st === 'failed' || st === 'error') &&
                                  (pay.failureReason || pay.errorCode) && (
                                    <p className="mt-1 rounded-md bg-red-50 border border-red-100 px-2 py-1 text-[11px] text-red-700 leading-snug">
                                      {pay.failureReason || 'Transaction did not complete'}
                                      {pay.errorCode && (
                                        <span className="ml-1 font-mono font-bold">
                                          [{pay.errorCode}]
                                        </span>
                                      )}
                                    </p>
                                  )}
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                                <p className="font-semibold text-slate-900">
                                  {pay.bankOrGatewayName || formatPaymentMethodLabel(pay.paymentMethod)}
                                </p>
                                <p className="text-[11px] text-slate-500 capitalize">
                                  {(pay.paymentType || 'payment').replace(/_/g, ' ')}
                                </p>
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                                {formatINR(pay.amount)}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap space-y-1.5">
                                {st === 'pending_verification' && (
                                  <div className="flex flex-col items-end gap-1.5">
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleOperatorVerifyPayment(pay, 'success')}
                                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-60 cursor-pointer"
                                    >
                                      <CheckCircle2 className="h-3 w-3" />
                                      <span>{isBusy ? 'Saving...' : 'Verify & Approve'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleOperatorVerifyPayment(pay, 'failed')}
                                      className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 hover:bg-red-100 px-2.5 py-1 text-[11px] font-semibold text-red-700 disabled:opacity-60 cursor-pointer"
                                    >
                                      <XCircle className="h-3 w-3" />
                                      <span>Reject</span>
                                    </button>
                                  </div>
                                )}
                                {matchedBill && (st === 'success' || st === 'pending_verification') && (
                                  <div className="flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => onViewInvoice(matchedBill)}
                                      className="text-xs font-semibold text-[#0D63C9] hover:underline cursor-pointer"
                                    >
                                      View Bill
                                    </button>
                                    <a
                                      href={buildBillWhatsAppShareUrl(matchedBill, matchedCustomer, {
                                        recipientPhone:
                                          pay.accountMobile ||
                                          matchedCustomer?.mobile ||
                                          matchedBill.customerMobile,
                                      })}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                                    >
                                      <MessageCircle className="h-3 w-3" />
                                      <span>WhatsApp</span>
                                    </a>
                                  </div>
                                )}
                                {matchedCustomer && (
                                  <button
                                    type="button"
                                    onClick={() => openCustomerEditor(matchedCustomer, false)}
                                    className="block ml-auto text-xs font-semibold text-[#0B1F51] hover:underline cursor-pointer"
                                  >
                                    Open Profile
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  </>
                )}
              </div>
            </div>
          )}
              </ErrorBoundary>
            </div>
          )}

          {/* TAB 2: ALL CUSTOMERS DIRECTORY + SEARCH + FULL PROFILE EDITOR (EXECUTIVE DARK GLASS NOC) */}
          {activeTab === 'customers' && (
            <ErrorBoundary
              compact
              sectionTitle="Customer Directory"
              resetKeys={[activeTab, selectedCustomerId]}
              onReset={() => {
                setSelectedCustomerId('');
                setActiveTab('overview');
              }}
              onBackToHome={onBackToHome}
            >
            <div className="space-y-5">
              {/* Top NOC Directory Header & Primary Actions */}
              <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3.5">
                <div>
                  <p className="text-xs font-semibold text-cyan-300">Subscriber Directory</p>
                  <h2 className="mt-0.5 font-display text-lg sm:text-xl font-bold text-white tracking-tight">
                    Customer Directory &amp; PDF Import
                  </h2>
                  <p className="mt-0.5 text-xs sm:text-sm text-slate-400">
                    Search subscribers, import PDF ledgers, export CSV backups, or send WhatsApp renewal reminders.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const csvEscape = (val: unknown) => {
                        const str = String(val ?? '').replace(/\r?\n/g, ' ');
                        return /[",]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
                      };
                      const headers = [
                        'User ID',
                        'Customer Name',
                        'Mobile Number',
                        'Email',
                        'Plan Name',
                        'Speed (Mbps)',
                        'Monthly Tariff (INR)',
                        'Expiry Date',
                        'Status',
                        'Address',
                        'City',
                        'Account Number',
                      ];
                      const rows = customers.map((c) => [
                        c.userId,
                        c.name,
                        c.mobile,
                        c.email || '',
                        c.planName,
                        c.speedMbps,
                        c.monthlyTariff,
                        c.expiryDate,
                        c.connectionStatus,
                        c.address || '',
                        c.city || '',
                        c.accountNumber || '',
                      ]);
                      const csvContent =
                        '\uFEFF' +
                        [headers, ...rows]
                          .map((r) => r.map(csvEscape).join(','))
                          .join('\r\n');
                      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
                      const url = URL.createObjectURL(blob);
                      const todayTag = new Date().toISOString().slice(0, 10);
                      const link = document.createElement('a');
                      link.href = url;
                      link.download = `oneclick_customers_backup_${todayTag}.csv`;
                      document.body.appendChild(link);
                      link.click();
                      document.body.removeChild(link);
                      URL.revokeObjectURL(url);
                      setSeedSyncNotice({
                        type: 'success',
                        text: `Exported ${customers.length} customers to oneclick_customers_backup_${todayTag}.csv.`,
                      });
                      logActivity({
                        category: 'action',
                        level: 'success',
                        eventType: 'operator_export_customers_csv',
                        title: `Exported Customer Backup CSV (${customers.length} rows)`,
                        message: `Downloaded full CSV backup of ${customers.length} OneClick Internet subscribers.`,
                        userRole: 'operator',
                        page: 'ISP Admin Portal — Customers',
                      });
                    }}
                    className="inline-flex h-10 sm:h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3.5 text-xs sm:text-sm font-semibold text-emerald-200 transition-colors cursor-pointer"
                  >
                    <Download className="h-4 w-4 shrink-0 text-emerald-400" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfImportModalOpen(true)}
                    className="inline-flex h-10 sm:h-11 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 px-3.5 text-xs sm:text-sm font-bold text-white shadow-md shadow-cyan-500/20 transition-all cursor-pointer"
                  >
                    <FileUp className="h-4 w-4 shrink-0" />
                    <span>Upload Customer PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSubError('');
                      setSubSuccess('');
                      setAddCustomerModalOpen(true);
                    }}
                    className="inline-flex h-10 sm:h-11 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-3.5 text-xs sm:text-sm font-bold text-white shadow-md shadow-orange-500/25 transition-all cursor-pointer"
                  >
                    <UserPlus className="h-4 w-4 shrink-0" />
                    <span>Add New Customer</span>
                  </button>
                </div>
              </div>

              {/* Secondary Firestore Sync Utility Strip */}
              <div className="flex flex-wrap items-center gap-2">
                {onSyncSeedCustomersToFirestore && (
                  <button
                    type="button"
                    disabled={Boolean(firestoreSyncState?.syncing)}
                    onClick={async () => {
                      setSeedSyncNotice(null);
                      const res = await onSyncSeedCustomersToFirestore();
                      if (res.ok) {
                        setSeedSyncNotice({
                          type: 'success',
                          text: `Synced ${res.syncedCount} PDF customer records into Firestore customers collection (${res.totalRemoteCount} total docs live in Firestore).`,
                        });
                        logActivity({
                          category: 'action',
                          level: 'success',
                          eventType: 'operator_firestore_seed_sync',
                          title: `Synced Seed Data to Firestore (${res.syncedCount} rows)`,
                          message: `Upserted ${res.syncedCount} customer records from 10-page PDF into Firestore customers collection.`,
                          userRole: 'operator',
                          page: 'ISP Admin Portal — Customers',
                        });
                      } else {
                        setSeedSyncNotice({
                          type: 'error',
                          text: res.error || 'Could not sync seed customers to Firestore right now.',
                        });
                      }
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {firestoreSyncState?.syncing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Database className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {firestoreSyncState?.syncing ? 'Syncing to Firestore...' : 'Sync Seed Data'}
                    </span>
                  </button>
                )}
                {onRefreshCustomersFromFirestore && (
                  <button
                    type="button"
                    disabled={Boolean(firestoreSyncState?.loading)}
                    onClick={async () => {
                      setSeedSyncNotice(null);
                      const res = await onRefreshCustomersFromFirestore();
                      if (res.ok) {
                        setSeedSyncNotice({
                          type: 'success',
                          text: `Refreshed ${res.count} live customer records from Firestore.`,
                        });
                      } else if (res.error) {
                        setSeedSyncNotice({
                          type: 'error',
                          text: res.error,
                        });
                      }
                    }}
                    title="Refresh live customers from Firebase Firestore"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-700/80 bg-[#0F1C3F]/80 hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 text-cyan-400 ${firestoreSyncState?.loading ? 'animate-spin' : ''}`}
                    />
                    <span>Refresh Firestore</span>
                  </button>
                )}
              </div>

              {seedSyncNotice && (
                <div
                  className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold ${
                    seedSyncNotice.type === 'success'
                      ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200'
                      : 'border-rose-500/35 bg-rose-500/15 text-rose-200'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {seedSyncNotice.type === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                    )}
                    <span>{seedSyncNotice.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSeedSyncNotice(null)}
                    className="rounded-lg p-1 hover:bg-white/10 cursor-pointer"
                    aria-label="Dismiss notice"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {firestoreSyncState?.lastError && !seedSyncNotice && (
                <div className="flex items-center gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    Firestore customers sync notice: {firestoreSyncState.lastError} (Showing {customers.length} local fallback customers — click <strong>Sync Seed Data</strong> to retry.)
                  </span>
                </div>
              )}

              {/* Dark-Glass Search Bar & Filter Pills */}
              <div className="rounded-2xl border border-slate-700/60 bg-[#0F1C3F] p-3.5 shadow-lg flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={dirSearch}
                    onChange={(e) => setDirSearch(e.target.value)}
                    placeholder="Find customer by User ID, Full Name, 10-Digit Mobile, or Address..."
                    className="w-full h-11 rounded-xl border border-slate-700/80 bg-[#070E24] pl-10 pr-4 text-[16px] text-white placeholder-slate-500 focus:border-cyan-400/70 focus:ring-2 focus:ring-cyan-500/20 focus:outline-none transition-all"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#070E24] border border-slate-800 p-1.5">
                  {(
                    [
                      { id: 'all', label: `All (${customers.length})` },
                      { id: 'active', label: 'Active' },
                      { id: 'expired', label: 'Expired' },
                      { id: 'expiring_soon', label: 'Expiring' },
                      { id: 'suspended', label: 'Suspended' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setDirStatusFilter(st.id)}
                      className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                        dirStatusFilter === st.id
                          ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/20'
                          : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                  <select
                    aria-label="Filter by speed tier"
                    value={dirSpeedFilter === 'all' ? 'all' : String(dirSpeedFilter)}
                    onChange={(e) =>
                      setDirSpeedFilter(
                        e.target.value === 'all' ? 'all' : Number(e.target.value)
                      )
                    }
                    className="min-h-[36px] rounded-lg border border-slate-700 bg-[#0F1C3F] px-2.5 py-1.5 text-xs font-semibold text-cyan-300 focus:border-cyan-400 focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Speeds</option>
                    <option value="50">50 Mbps</option>
                    <option value="100">100 Mbps</option>
                    <option value="200">200 Mbps</option>
                    <option value="300">300 Mbps</option>
                    <option value="500">500 Mbps</option>
                  </select>
                </div>
              </div>

              {/* Selected Customer Profile Inspector & Editor (Dark-Glass Panel) */}
              {selectedCustomer && (
                <div className="rounded-2xl border border-cyan-500/35 bg-[#0F1C3F]/95 backdrop-blur-xl p-4 sm:p-6 shadow-2xl space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-cyan-300">
                          {selectedCustomer.userId} · {selectedCustomer.id}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
                            selectedCustomer.connectionStatus === 'active'
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                              : selectedCustomer.connectionStatus === 'expiring_soon'
                                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {(selectedCustomer.connectionStatus || 'active').replace(/_/g, ' ')}
                        </span>
                      </div>
                      <h3 className="mt-1 font-display text-lg sm:text-xl font-bold text-white">
                        {selectedCustomer.name}
                      </h3>
                      <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
                        {selectedCustomer.planName} · {selectedCustomer.speedMbps} Mbps ·{' '}
                        {formatINR(selectedCustomer.monthlyTariff)}/mo · Exp: {selectedCustomer.expiryDate}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setStatusConfirmModal({
                            customer: selectedCustomer,
                            nextStatus:
                              selectedCustomer.connectionStatus === 'suspended'
                                ? 'active'
                                : 'suspended',
                          })
                        }
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                          selectedCustomer.connectionStatus === 'suspended'
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                            : 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" />
                        <span>
                          {selectedCustomer.connectionStatus === 'suspended'
                            ? 'Activate Connection'
                            : 'Suspend Connection'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditingCustomer) {
                            setIsEditingCustomer(false);
                          } else {
                            openCustomerEditor(selectedCustomer, true);
                          }
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-3.5 py-1.5 text-xs font-bold text-white shadow-md shadow-orange-500/20 cursor-pointer"
                      >
                        {isEditingCustomer ? (
                          <>
                            <X className="h-3.5 w-3.5" />
                            <span>Cancel Edit</span>
                          </>
                        ) : (
                          <>
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Edit Profile</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingCustomer(false);
                          setSelectedCustomerId('');
                        }}
                        aria-label="Close customer inspector"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/80 bg-[#070E24] text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {editSuccess && (
                    <p className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-200 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>{editSuccess}</span>
                    </p>
                  )}

                  {isEditingCustomer ? (
                    <form onSubmit={handleSaveCustomerProfile} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                            Full Name *
                          </label>
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full min-h-[46px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white focus:border-cyan-400 focus:outline-none"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                            10-Digit Mobile Number *
                          </label>
                          <input
                            type="tel"
                            inputMode="numeric"
                            maxLength={10}
                            value={editMobile}
                            onChange={(e) =>
                              setEditMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
                            }
                            className="w-full min-h-[46px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 font-mono text-[16px] sm:text-sm text-white focus:border-cyan-400 focus:outline-none"
                            required
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                            Email Address
                          </label>
                          <input
                            type="email"
                            value={editEmail}
                            onChange={(e) => setEditEmail(e.target.value)}
                            className="w-full min-h-[46px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white focus:border-cyan-400 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                            Account Status
                          </label>
                          <select
                            value={editStatus}
                            onChange={(e) =>
                              setEditStatus(
                                e.target.value as CustomerAccount['connectionStatus']
                              )
                            }
                            className="w-full min-h-[46px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white focus:border-cyan-400 focus:outline-none"
                          >
                            <option value="active">Active</option>
                            <option value="expiring_soon">Expiring Soon</option>
                            <option value="expired">Expired</option>
                            <option value="suspended">Suspended</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                            Broadband Plan
                          </label>
                          <select
                            value={editPlanId}
                            onChange={(e) => setEditPlanId(e.target.value)}
                            className="w-full min-h-[46px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white focus:border-cyan-400 focus:outline-none"
                          >
                            {broadbandPlans.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.speedMbps} Mbps · ₹{p.monthlyPrice}/mo)
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                            City / PIN
                          </label>
                          <input
                            type="text"
                            value={editCity}
                            onChange={(e) => setEditCity(e.target.value)}
                            className="w-full min-h-[46px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white focus:border-cyan-400 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                          Full Installation Address *
                        </label>
                        <textarea
                          rows={2}
                          value={editAddress}
                          onChange={(e) => setEditAddress(e.target.value)}
                          className="w-full rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white focus:border-cyan-400 focus:outline-none"
                          required
                        />
                      </div>

                      {editError && (
                        <p role="alert" className="text-xs font-semibold text-rose-300">
                          {editError}
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
                        <button
                          type="button"
                          onClick={() => setIsEditingCustomer(false)}
                          className="min-h-[44px] rounded-xl border border-slate-700 bg-[#070E24] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 px-5 py-2 text-xs font-bold text-white shadow-lg shadow-emerald-500/20 cursor-pointer"
                        >
                          <Save className="h-4 w-4" />
                          <span>Save Customer Profile</span>
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="rounded-xl bg-[#070E24] border border-slate-800 p-3.5">
                        <p className="text-[11px] text-slate-400">Mobile Number</p>
                        <p className="mt-1 font-mono font-bold text-white flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-cyan-400" />
                          {selectedCustomer.mobile}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#070E24] border border-slate-800 p-3.5">
                        <p className="text-[11px] text-slate-400">Email</p>
                        <p className="mt-1 font-medium text-slate-200 break-all">
                          {selectedCustomer.email || 'Not set'}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#070E24] border border-slate-800 p-3.5">
                        <p className="text-[11px] text-slate-400">Installation Address</p>
                        <p className="mt-1 font-medium text-slate-200">
                          {selectedCustomer.address} ({selectedCustomer.city})
                        </p>
                        {typeof selectedCustomer.latitude === 'number' &&
                          typeof selectedCustomer.longitude === 'number' && (
                            <p className="mt-1 font-mono text-[11px] text-emerald-400">
                              GPS: {selectedCustomer.latitude.toFixed(5)},{' '}
                              {selectedCustomer.longitude.toFixed(5)}
                            </p>
                          )}
                      </div>
                    </div>
                  )}

                  {/* Customer's Own Payment History & Recent Invoices */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 border-t border-slate-800 pt-4">
                    <div className="space-y-2.5">
                      <h4 className="font-display text-sm font-bold text-white">
                        Payment History ({selectedCustomerPayments.length})
                      </h4>
                      {selectedCustomerPayments.length === 0 ? (
                        <p className="rounded-xl border border-slate-800 bg-[#070E24] p-3.5 text-xs text-slate-400">
                          No payment transactions recorded for this customer yet.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                          {selectedCustomerPayments.map((p) => {
                            const st = p.status || 'success';
                            return (
                              <div
                                key={`${p.id}-${p.trackingNumber}`}
                                className="rounded-xl border border-slate-800 bg-[#070E24] p-3 text-xs flex flex-wrap items-start justify-between gap-2"
                              >
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`font-bold ${
                                        st === 'pending_verification'
                                          ? 'text-amber-300'
                                          : st === 'success'
                                            ? 'text-emerald-400'
                                            : 'text-rose-400'
                                      }`}
                                    >
                                      {st === 'pending_verification'
                                        ? 'Pending Verification'
                                        : st === 'success'
                                          ? 'Completed'
                                          : st === 'failed'
                                            ? 'Failed'
                                            : 'Error'}
                                    </span>
                                    <span className="text-slate-600">·</span>
                                    <span className="font-mono text-slate-400">{p.paidAt}</span>
                                  </div>
                                  <p className="font-medium text-slate-200">{p.planName}</p>
                                  <p className="font-mono text-[11px] text-slate-400">
                                    UTR: {p.utrNumber || '—'} ·{' '}
                                    {p.bankOrGatewayName || formatPaymentMethodLabel(p.paymentMethod)}
                                  </p>
                                  {st !== 'success' && st !== 'pending_verification' && p.failureReason && (
                                    <p className="text-[11px] text-rose-300">{p.failureReason}</p>
                                  )}
                                </div>
                                <span className="font-mono font-bold text-white tabular-nums">
                                  {formatINR(p.amount)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <h4 className="font-display text-sm font-bold text-white">
                        Recent Invoices ({selectedCustomerBills.length})
                      </h4>
                      {selectedCustomerBills.length === 0 ? (
                        <p className="rounded-xl border border-slate-800 bg-[#070E24] p-3.5 text-xs text-slate-400">
                          No invoices generated for this customer yet.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                          {selectedCustomerBills.slice(0, 6).map((b) => (
                            <div
                              key={b.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#070E24] px-3.5 py-2.5 text-xs"
                            >
                              <div className="tabular-nums">
                                <span className="font-mono font-semibold text-white">
                                  {b.invoiceNumber}
                                </span>{' '}
                                <span className="text-slate-400">· {formatINR(b.totalAmount)} ·</span>{' '}
                                <span
                                  className={
                                    b.status === 'paid'
                                      ? 'text-emerald-400 font-semibold'
                                      : 'text-amber-300 font-semibold'
                                  }
                                >
                                  {b.status === 'pending_verification'
                                    ? 'PENDING VERIFY'
                                    : b.status.toUpperCase()}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onViewInvoice(b)}
                                  className="font-semibold text-cyan-300 hover:text-cyan-200 hover:underline cursor-pointer"
                                >
                                  View PDF
                                </button>
                                <a
                                  href={buildBillWhatsAppShareUrl(b, selectedCustomer, {
                                    recipientPhone: selectedCustomer?.mobile || b.customerMobile,
                                  })}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                                >
                                  <MessageCircle className="h-3 w-3" />
                                  <span>WhatsApp</span>
                                </a>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Responsive Customer List: Mobile/Tablet Dark-Glass Cards + Desktop Sharp Dark Table */}
              <div className="rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/90 backdrop-blur-xl overflow-hidden shadow-2xl">
                <div className="border-b border-slate-800 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 bg-[#09132E]/80">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-cyan-400" />
                    <h3 className="font-display text-sm font-bold text-white tabular-nums">
                      Subscribers ({filteredCustomers.length})
                    </h3>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Tap any subscriber to inspect profile, edit details, or send WhatsApp reminder
                  </span>
                </div>

                {filteredCustomers.length === 0 ? (
                  <div className="p-10 text-center space-y-1.5">
                    <p className="text-sm font-semibold text-slate-200">
                      No subscribers matched &ldquo;{dirSearch}&rdquo;
                    </p>
                    <p className="text-xs text-slate-400">
                      Try searching by a different User ID, 10-digit mobile number, or status filter.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Mobile & Tablet Dark-Glass Subscriber Cards */}
                    <div className="lg:hidden divide-y divide-slate-800/80">
                      {filteredCustomers.slice(0, dirDisplayLimit).map((cust) => {
                        const isSelected = selectedCustomer?.id === cust.id;
                        const mobile10 = (cust.mobile || '').replace(/\D/g, '').slice(-10);
                        const waReminderMsg = encodeURIComponent(
                          `Namaste ${cust.name} ji, OneClick Internet Broadband ki taraf se polite renewal reminder hai.\n\nUser ID: ${cust.userId}\nPlan: ${cust.planName} (${cust.speedMbps} Mbps)\nExpiry Date: ${cust.expiryDate}\n\nBina rukawat high-speed internet ke liye abhi online renew karein:\nhttps://oneclickinternetbroadbandservices.com\n\nHelpdesk: 7208749934`
                        );
                        return (
                          <div
                            key={cust.id}
                            className={`p-4 space-y-3 transition-colors ${
                              isSelected ? 'bg-cyan-500/10' : 'hover:bg-white/[0.03]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => openCustomerEditor(cust, false)}
                              className="w-full text-left space-y-1.5 cursor-pointer"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-semibold text-sm text-white truncate">
                                    {cust.name}
                                  </p>
                                  <p className="font-mono text-xs text-cyan-300 font-semibold tabular-nums">
                                    {cust.userId} · {cust.mobile}
                                  </p>
                                </div>
                                <span
                                  className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide border ${
                                    cust.connectionStatus === 'active'
                                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                      : cust.connectionStatus === 'expiring_soon'
                                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                        : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                                  }`}
                                >
                                  {(cust.connectionStatus || 'active').replace(/_/g, ' ')}
                                </span>
                              </div>
                              <p className="text-xs text-slate-300 tabular-nums">
                                {cust.planName} ({cust.planCode || `${cust.speedMbps} Mbps`}) · Exp:{' '}
                                <span className="text-white font-medium">{cust.expiryDate}</span>
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">{cust.address}</p>
                            </button>

                            <div className="grid grid-cols-3 gap-2 pt-1">
                              {mobile10.length === 10 ? (
                                <a
                                  href={`https://wa.me/91${mobile10}?text=${waReminderMsg}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Send WhatsApp Renewal Reminder"
                                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/45 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 text-xs font-semibold transition-colors"
                                >
                                  <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                                  <span>WhatsApp</span>
                                </a>
                              ) : (
                                <span className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-800 bg-slate-900/50 text-[11px] text-slate-500">
                                  No Mobile
                                </span>
                              )}
                              {mobile10.length === 10 ? (
                                <a
                                  href={`tel:${mobile10}`}
                                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25 text-xs font-semibold transition-colors"
                                >
                                  <Phone className="h-3.5 w-3.5 shrink-0" />
                                  <span>Call</span>
                                </a>
                              ) : (
                                <span className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-800 bg-slate-900/50 text-[11px] text-slate-500">
                                  No Phone
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => openCustomerEditor(cust, true)}
                                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-orange-500/35 bg-orange-500/15 text-orange-300 hover:bg-orange-500/25 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5 shrink-0" />
                                <span>Edit</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Sharp Dark Table */}
                    <div className="hidden lg:block overflow-x-auto max-h-[680px] overflow-y-auto">
                      <table className="w-full text-left border-collapse">
                        <thead className="sticky top-0 z-10 bg-[#09132E] border-b border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          <tr>
                            <th className="px-5 py-3">Subscriber</th>
                            <th className="px-4 py-3">User ID &amp; Mobile</th>
                            <th className="px-4 py-3">Plan &amp; Expiry</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-5 py-3 text-right">Quick Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/80 text-xs">
                          {filteredCustomers.slice(0, dirDisplayLimit).map((cust) => {
                            const isSelected = selectedCustomer?.id === cust.id;
                            const mobile10 = (cust.mobile || '').replace(/\D/g, '').slice(-10);
                            const waReminderMsg = encodeURIComponent(
                              `Namaste ${cust.name} ji, OneClick Internet Broadband ki taraf se polite renewal reminder hai.\n\nUser ID: ${cust.userId}\nPlan: ${cust.planName} (${cust.speedMbps} Mbps)\nExpiry Date: ${cust.expiryDate}\n\nBina rukawat high-speed internet ke liye abhi online renew karein:\nhttps://oneclickinternetbroadbandservices.com\n\nHelpdesk: 7208749934`
                            );
                            return (
                              <tr
                                key={cust.id}
                                onClick={() => openCustomerEditor(cust, false)}
                                className={`transition-colors cursor-pointer ${
                                  isSelected ? 'bg-cyan-500/10' : 'hover:bg-white/[0.04]'
                                }`}
                              >
                                <td className="px-5 py-3 max-w-[260px]">
                                  <p className="font-semibold text-xs sm:text-sm text-white truncate">
                                    {cust.name}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-slate-400 truncate">
                                    {cust.address}
                                  </p>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                                  <p className="font-mono text-xs font-semibold text-cyan-300">
                                    {cust.userId}
                                  </p>
                                  <p className="mt-0.5 font-mono text-[11px] text-slate-300">
                                    {cust.mobile}
                                  </p>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                                  <p className="font-medium text-slate-200">
                                    {cust.planName}{' '}
                                    <span className="text-slate-400">
                                      ({cust.planCode || `${cust.speedMbps} Mbps`})
                                    </span>
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-slate-400">
                                    Exp: <span className="text-slate-200 font-medium">{cust.expiryDate}</span>
                                  </p>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <span
                                    className={`inline-flex rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide border ${
                                      cust.connectionStatus === 'active'
                                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                        : cust.connectionStatus === 'expiring_soon'
                                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                          : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                                    }`}
                                  >
                                    {(cust.connectionStatus || 'active').replace(/_/g, ' ')}
                                  </span>
                                </td>
                                <td
                                  className="px-5 py-3 whitespace-nowrap text-right"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex items-center gap-1.5">
                                    {mobile10.length === 10 && (
                                      <a
                                        href={`https://wa.me/91${mobile10}?text=${waReminderMsg}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title="Send WhatsApp Renewal Reminder"
                                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/45 bg-emerald-500/20 px-2.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/30 transition-colors"
                                      >
                                        <MessageCircle className="h-3.5 w-3.5" />
                                        <span>WhatsApp</span>
                                      </a>
                                    )}
                                    {mobile10.length === 10 && (
                                      <a
                                        href={`tel:${mobile10}`}
                                        title={`Call ${cust.name}`}
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/35 bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25 transition-colors"
                                      >
                                        <Phone className="h-3.5 w-3.5" />
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => openCustomerEditor(cust, true)}
                                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-orange-500/35 bg-orange-500/15 px-2.5 text-[11px] font-semibold text-orange-300 hover:bg-orange-500/25 transition-colors cursor-pointer"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                      <span>Edit</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {filteredCustomers.length > dirDisplayLimit && (
                      <div className="border-t border-slate-800 p-3.5 text-center bg-[#09132E]/70">
                        <button
                          type="button"
                          onClick={() => setDirDisplayLimit((prev) => prev + 200)}
                          className="min-h-[40px] rounded-xl border border-slate-700/80 bg-[#0F1C3F] px-5 py-2 text-xs font-semibold text-cyan-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
                        >
                          Show More ({filteredCustomers.length - dirDisplayLimit} remaining)
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
            </ErrorBoundary>
          )}

          {/* Secondary Admin Modules (Block B) — Contrast-Safe Elevated Panel */}
          {(
            [
              'generate_bill',
              'bookings',
              'complaints',
              'leads_250',
              'plan_renew_leads',
              'visitor_logs',
              'operators_management',
              'logs',
            ] as OperatorTab[]
          ).includes(activeTab) && (
            <div className="rounded-3xl border border-slate-700/60 bg-[#F8FAFC] text-[#0F172A] p-3.5 sm:p-6 shadow-2xl space-y-5">
              <ErrorBoundary
                compact
                sectionTitle="Operations & Activity Module"
                resetKeys={[activeTab]}
                onReset={() => setActiveTab('overview')}
                onBackToHome={onBackToHome}
              >
          {/* TAB 3B: GENERATE EXTRA CUSTOMER BILL (STRICTLY ISOLATED extra_customer_bills COLLECTION) */}
          {activeTab === 'generate_bill' && (
            <AdminExtraBillTab
              operatorToken={operatorAuthToken}
              customers={customers}
              onCountChange={setIsolatedExtraBillCount}
            />
          )}

          {/* TAB 4: NEW CUSTOMER BOOKING LEADS (DEDICATED) */}
          {activeTab === 'bookings' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 border border-blue-200 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0D63C9]">
                    <PackageCheck className="h-3.5 w-3.5" />
                    <span>New Connection Booking Leads</span>
                  </span>
                  <h1 className="mt-2 font-display text-xl sm:text-2xl font-bold text-[#0B1F51]">
                    New Customer Booking Leads ({leadStats.total})
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600">
                    Today New Leads, Pending Leads, Scheduled aur Installed connections yahan clear
                    status ke saath track karein — saath hi live Firestore bookings &amp; receipts.
                  </p>
                </div>
              </div>

              {/* Live Firestore Bookings, Renewals & Payment Receipts Lookup Panel */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#0D63C9]">
                      Live Bookings &amp; Payment Ledger ({isFirestoreConfigured ? 'Firebase Firestore' : 'Browser Fallback'})
                    </p>
                    <h2 className="mt-0.5 font-display text-base sm:text-lg font-bold text-[#0B1F51]">
                      Permanent Customer Bookings, Renewals &amp; Receipts ({firestoreBookings.length})
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadLiveFirestoreBookings(firestoreLookupQuery)}
                    disabled={firestoreLoading}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B1F51] hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${firestoreLoading ? 'animate-spin' : ''}`} />
                    <span>{firestoreLoading ? 'Refreshing...' : 'Refresh Live Records'}</span>
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void loadLiveFirestoreBookings(firestoreLookupQuery);
                  }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center"
                >
                  <div className="lg:col-span-6 relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={firestoreLookupQuery}
                      onChange={(e) => setFirestoreLookupQuery(e.target.value)}
                      placeholder="Search by NEWBOOK300/849210, RENEW/742918, UTR, or 10-digit Mobile..."
                      className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 font-mono text-[16px] sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="lg:col-span-3 flex gap-2">
                    <button
                      type="submit"
                      disabled={firestoreLoading}
                      className="flex-1 min-h-[40px] rounded-lg bg-[#0B1F51] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#13337D] disabled:opacity-60 cursor-pointer"
                    >
                      Search Live
                    </button>
                    {firestoreLookupQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setFirestoreLookupQuery('');
                          void loadLiveFirestoreBookings('');
                        }}
                        className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <div className="lg:col-span-3">
                    <select
                      value={firestoreTypeFilter}
                      onChange={(e) =>
                        setFirestoreTypeFilter(e.target.value as 'all' | FirestoreBookingType)
                      }
                      aria-label="Filter live bookings by type"
                      className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#0D63C9] focus:outline-none"
                    >
                      <option value="all">All Record Types</option>
                      <option value="new_connection">New Connection</option>
                      <option value="plan_renewal">Plan Renewal</option>
                      <option value="phonepe_payment">PhonePe Payment</option>
                      <option value="complaint">Complaint Ticket</option>
                    </select>
                  </div>
                </form>

                {firestoreNotice && (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 flex items-center justify-between gap-2">
                    <span>{firestoreNotice}</span>
                    <button
                      type="button"
                      onClick={() => setFirestoreNotice('')}
                      aria-label="Dismiss ledger notice"
                      className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </p>
                )}

                {(() => {
                  const qTrim = firestoreLookupQuery.trim().toLowerCase();
                  const visibleRows = firestoreBookings.filter((row) => {
                    if (firestoreTypeFilter !== 'all' && row.booking_type !== firestoreTypeFilter) {
                      return false;
                    }
                    if (!qTrim) return true;
                    return (
                      matchesTrackingQuery(firestoreLookupQuery, {
                        trackingId: row.tracking_id,
                        transactionId: row.transaction_id,
                        utrNumber: row.utr_number,
                        mobile: row.mobile,
                        userId: row.user_id,
                      }) ||
                      (row.customer_name || '').toLowerCase().includes(qTrim) ||
                      (row.plan_name || '').toLowerCase().includes(qTrim) ||
                      (row.address || '').toLowerCase().includes(qTrim)
                    );
                  });
                  if (firestoreLoading && visibleRows.length === 0) {
                    return (
                      <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-[#0D63C9]" />
                        <span>Fetching live records...</span>
                      </div>
                    );
                  }
                  if (visibleRows.length === 0) {
                    return (
                      <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">
                        No records found for this lookup. New connection bookings, plan renewals,
                        complaints, and PhonePe orders automatically appear here.
                      </p>
                    );
                  }
                  return (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                        <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          <tr>
                            <th className="px-3.5 py-2.5">Customer &amp; Remark</th>
                            <th className="px-3.5 py-2.5">GPS &amp; KYC Docs</th>
                            <th className="px-3.5 py-2.5">Plan &amp; Type</th>
                            <th className="px-3.5 py-2.5">Tracking ID / Ref</th>
                            <th className="px-3.5 py-2.5 text-right">Net Price</th>
                            <th className="px-3.5 py-2.5">Workflow Stage</th>
                            <th className="px-3.5 py-2.5 text-right">1-Tap Controls</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {visibleRows.slice(0, 40).map((row, idx) => {
                            const trackKey = (row.tracking_id || row.transaction_id || '').trim();
                            const statusUpper = (row.payment_status || 'PENDING').toUpperCase();
                            const isNewConn =
                              row.booking_type === 'new_connection' || /^NEWBOOK/i.test(trackKey);
                            const workflowStage = isNewConn
                              ? normalizeBookingWorkflowStatus(
                                  row.status || (statusUpper === 'COMPLETED' ? 'installed' : 'new')
                                )
                              : normalizeRenewalWorkflowStatus(row.status || statusUpper);
                            const isDoneStage =
                              workflowStage === 'Installed & Active' ||
                              workflowStage === 'Payment Verified & Plan Renewed';
                            const isMidStage =
                              workflowStage === 'Technician Assigned' ||
                              workflowStage === 'Installation in Progress';
                            const isRejectedStage =
                              workflowStage === 'Rejected (Invalid UTR)';
                            const remarkValue = adminRemarkMap[trackKey] ?? row.admin_remark ?? '';
                            const rowGps = extractNormalizedGps(row);
                            const rowKycItems = extractNormalizedKycItems(row);

                            return (
                              <tr key={`${trackKey}-${idx}`} className="hover:bg-slate-50/70">
                                <td className="px-3.5 py-3 align-top space-y-1.5 min-w-[210px]">
                                  <div>
                                    <p className="font-bold text-slate-900">{row.customer_name}</p>
                                    <p className="font-mono text-[11px] text-slate-600">{row.mobile}</p>
                                    <p className="text-[11px] text-slate-500 max-w-[230px] truncate">
                                      {row.address} ({row.pincode})
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="text"
                                      value={remarkValue}
                                      onChange={(e) =>
                                        setAdminRemarkMap((prev) => ({
                                          ...prev,
                                          [trackKey]: e.target.value,
                                        }))
                                      }
                                      placeholder="Admin remark..."
                                      className="w-full rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] text-slate-800 focus:border-[#0D63C9] focus:bg-white focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleOperatorUpdateFirestoreRow(row, {
                                          admin_remark: remarkValue,
                                        })
                                      }
                                      className="rounded border border-slate-300 bg-white hover:bg-slate-100 px-2 py-1 text-[10px] font-semibold text-[#0B1F51] cursor-pointer shrink-0"
                                    >
                                      Save
                                    </button>
                                  </div>
                                </td>
                                <td className="px-3.5 py-3 align-top space-y-2 min-w-[210px]">
                                  {rowGps.mapsUrl ? (
                                    <div className="space-y-0.5">
                                      <a
                                        href={rowGps.mapsUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs transition-colors"
                                      >
                                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                                        <span>Open Customer GPS Location on Map</span>
                                        <ExternalLink className="h-3 w-3 shrink-0" />
                                      </a>
                                      {rowGps.coordLabel && (
                                        <p className="font-mono text-[10px] text-slate-500">
                                          GPS: {rowGps.coordLabel}
                                        </p>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">No GPS pin</span>
                                  )}

                                  {rowKycItems.length > 0 ? (
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                      {rowKycItems.map((item) => (
                                        <button
                                          key={item.key}
                                          type="button"
                                          onClick={() =>
                                            setPreviewKycDoc({
                                              customerName: row.customer_name || 'Customer',
                                              label: item.label,
                                              dataUrl: item.dataUrl,
                                              fileName: item.fileName,
                                              fileType: item.fileType,
                                              fileSizeKb: item.fileSizeKb,
                                              uploadedAt: item.uploadedAt,
                                            })
                                          }
                                          className="group flex flex-col items-center rounded-md border border-slate-200 bg-slate-50 p-1 hover:border-[#0D63C9] hover:bg-blue-50/50 transition-colors cursor-pointer"
                                          title={`View ${item.label}`}
                                        >
                                          {isImageDataUrl(item.dataUrl, item.fileType) ? (
                                            <img
                                              src={item.dataUrl}
                                              alt={`${row.customer_name} ${item.label}`}
                                              className="h-10 w-14 rounded object-cover border border-slate-200 bg-white"
                                            />
                                          ) : (
                                            <div className="h-10 w-14 rounded border border-dashed border-slate-300 bg-white flex items-center justify-center text-[#0D63C9]">
                                              <FileText className="h-4 w-4" />
                                            </div>
                                          )}
                                          <span className="mt-0.5 text-[9px] font-bold text-[#0B1F51] max-w-[60px] truncate">
                                            {item.label.replace(' (Electricity Bill)', '')}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="text-[10px] text-slate-400">No KYC photos</p>
                                  )}
                                </td>
                                <td className="px-3.5 py-3 align-top">
                                  <p className="font-semibold text-slate-900 max-w-[200px] truncate">
                                    {row.plan_name}
                                  </p>
                                  <p className="text-[11px] font-medium text-[#0D63C9] capitalize">
                                    {(row.booking_type || 'booking').replace(/_/g, ' ')}
                                  </p>
                                  {row.utr_number && (
                                    <p className="font-mono text-[10px] text-slate-600 mt-0.5">
                                      UTR: {row.utr_number}
                                    </p>
                                  )}
                                </td>
                                <td className="px-3.5 py-3 align-top">
                                  <span className="inline-flex rounded bg-[#0B1F51] px-2 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                                    {trackKey}
                                  </span>
                                  {row.transaction_id && row.transaction_id !== trackKey && (
                                    <p className="font-mono text-[10px] text-slate-500 mt-0.5">
                                      Txn: {row.transaction_id}
                                    </p>
                                  )}
                                  {row.created_at && (
                                    <p className="text-[10px] text-slate-500 mt-0.5">
                                      {formatSafeDateTime(row.created_at)}
                                    </p>
                                  )}
                                </td>
                                <td className="px-3.5 py-3 align-top text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                                  ₹{Number(row.amount || 0).toLocaleString('en-IN')}
                                </td>
                                <td className="px-3.5 py-3 align-top">
                                  <span
                                    className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                                      isDoneStage
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : isMidStage
                                          ? 'bg-blue-100 text-blue-800'
                                          : isRejectedStage
                                            ? 'bg-red-100 text-red-800'
                                            : 'bg-amber-100 text-amber-900'
                                    }`}
                                  >
                                    {workflowStage}
                                  </span>
                                </td>
                                <td className="px-3.5 py-3 align-top text-right whitespace-nowrap">
                                  {isNewConn ? (
                                    <div className="inline-flex flex-wrap justify-end gap-1">
                                      {workflowStage !== 'Order Received' && (
                                        <button
                                          type="button"
                                          disabled={firestoreUpdatingTxn === trackKey}
                                          onClick={() =>
                                            handleOperatorUpdateFirestoreRow(row, {
                                              status: 'Order Received',
                                              payment_status: 'PENDING',
                                            })
                                          }
                                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                        >
                                          Order Received
                                        </button>
                                      )}
                                      {workflowStage !== 'Technician Assigned' && (
                                        <button
                                          type="button"
                                          disabled={firestoreUpdatingTxn === trackKey}
                                          onClick={() =>
                                            handleOperatorUpdateFirestoreRow(row, {
                                              status: 'Technician Assigned',
                                              payment_status: 'PENDING',
                                            })
                                          }
                                          className="rounded-md bg-[#0D63C9] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-blue-700 cursor-pointer"
                                        >
                                          Technician Assigned
                                        </button>
                                      )}
                                      {workflowStage !== 'Installation in Progress' && (
                                        <button
                                          type="button"
                                          disabled={firestoreUpdatingTxn === trackKey}
                                          onClick={() =>
                                            handleOperatorUpdateFirestoreRow(row, {
                                              status: 'Installation in Progress',
                                              payment_status: 'PENDING',
                                            })
                                          }
                                          className="rounded-md bg-indigo-600 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                                        >
                                          Installation in Progress
                                        </button>
                                      )}
                                      {workflowStage !== 'Installed & Active' && (
                                        <button
                                          type="button"
                                          disabled={firestoreUpdatingTxn === trackKey}
                                          onClick={() =>
                                            handleOperatorUpdateFirestoreRow(row, {
                                              status: 'Installed & Active',
                                              payment_status: 'COMPLETED',
                                            })
                                          }
                                          className="rounded-md bg-emerald-600 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                                        >
                                          Installed &amp; Active
                                        </button>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                                      {workflowStage !== 'Payment Verified & Plan Renewed' && (
                                        <button
                                          type="button"
                                          disabled={firestoreUpdatingTxn === trackKey}
                                          onClick={() =>
                                            handleOperatorUpdateFirestoreRow(row, {
                                              status: 'Payment Verified & Plan Renewed',
                                              payment_status: 'COMPLETED',
                                            })
                                          }
                                          className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                        >
                                          Verify &amp; Renew Plan
                                        </button>
                                      )}
                                      {workflowStage !== 'Pending Verification' && (
                                        <button
                                          type="button"
                                          disabled={firestoreUpdatingTxn === trackKey}
                                          onClick={() =>
                                            handleOperatorUpdateFirestoreRow(row, {
                                              status: 'Pending Verification',
                                              payment_status: 'PENDING',
                                            })
                                          }
                                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                                        >
                                          Pending
                                        </button>
                                      )}
                                      {workflowStage !== 'Rejected (Invalid UTR)' && (
                                        <button
                                          type="button"
                                          disabled={firestoreUpdatingTxn === trackKey}
                                          onClick={() =>
                                            handleOperatorUpdateFirestoreRow(row, {
                                              status: 'Rejected (Invalid UTR)',
                                              payment_status: 'FAILED',
                                            })
                                          }
                                          className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                                        >
                                          Reject (Invalid UTR)
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>

              {/* Crisp 4-Card Lead Status Counter Bar (2x2 on mobile, 4-col on desktop) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                {(
                  [
                    {
                      id: 'today_new' as const,
                      label: 'Today New Leads',
                      sub: 'Aaj aaye naye leads',
                      count: leadStats.todayNewCount,
                      tone: 'text-[#F96302]',
                      border: 'border-orange-200 bg-orange-50/60',
                    },
                    {
                      id: 'pending' as const,
                      label: 'Pending Leads',
                      sub: 'Schedule / Call pending',
                      count: leadStats.pendingCount,
                      tone: 'text-amber-800',
                      border: 'border-amber-200 bg-amber-50/60',
                    },
                    {
                      id: 'scheduled' as const,
                      label: 'Scheduled Leads',
                      sub: 'Installation planned',
                      count: leadStats.scheduledCount,
                      tone: 'text-[#0D63C9]',
                      border: 'border-blue-200 bg-blue-50/50',
                    },
                    {
                      id: 'installed' as const,
                      label: 'Installed Leads',
                      sub: 'Connection completed',
                      count: leadStats.installedCount,
                      tone: 'text-emerald-700',
                      border: 'border-emerald-200 bg-emerald-50/50',
                    },
                  ] as const
                ).map((box) => {
                  const active = bookingLeadStatusFilter === box.id;
                  return (
                    <button
                      key={box.id}
                      type="button"
                      onClick={() =>
                        setBookingLeadStatusFilter(active ? 'all' : box.id)
                      }
                      className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer active:scale-[0.98] ${
                        active
                          ? 'border-[#0B1F51] bg-[#0B1F51] text-white shadow-sm'
                          : `${box.border} hover:border-slate-300`
                      }`}
                    >
                      <p
                        className={`text-xs font-bold ${
                          active ? 'text-blue-100' : box.tone
                        }`}
                      >
                        {box.label}
                      </p>
                      <p
                        className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                          active ? 'text-white' : 'text-[#0B1F51]'
                        }`}
                      >
                        {box.count}
                      </p>
                      <p
                        className={`mt-0.5 text-[11px] ${
                          active ? 'text-blue-200' : 'text-slate-600'
                        }`}
                      >
                        {box.sub}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                <div className="lg:col-span-5 relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={bookingLeadSearch}
                    onChange={(e) => setBookingLeadSearch(e.target.value)}
                    placeholder="Search customer name, mobile, tracking ID, booking ref, address, UTR..."
                    className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="lg:col-span-7 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      { id: 'all', label: `All (${leadStats.total})` },
                      { id: 'today_new', label: `Today New (${leadStats.todayNewCount})` },
                      { id: 'pending', label: `Pending Lead (${leadStats.pendingCount})` },
                      { id: 'scheduled', label: `Scheduled (${leadStats.scheduledCount})` },
                      { id: 'installed', label: `Installed (${leadStats.installedCount})` },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setBookingLeadStatusFilter(st.id)}
                      className={`flex-1 min-h-[36px] rounded-md px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        bookingLeadStatusFilter === st.id
                          ? 'bg-white text-[#0B1F51] shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                {(() => {
                  const q = bookingLeadSearch.trim().toLowerCase();
                  // Merge local/server connectionRequests with live Firestore `new_connection` bookings
                  // so bookings submitted from either the website OR the Android app always show GPS + KYC docs.
                  const mergedRequests: ConnectionRequest[] = connectionRequests.map((req) => {
                    const matchedFs = firestoreBookings.find((fsRow) => {
                      const fsKey = (fsRow.tracking_id || fsRow.transaction_id || '').trim().toUpperCase();
                      const reqKeys = [req.trackingNumber, req.transactionRef, req.bookingRef]
                        .map((k) => (k || '').trim().toUpperCase())
                        .filter(Boolean);
                      if (fsKey && reqKeys.includes(fsKey)) return true;
                      const fsMob = (fsRow.mobile || '').replace(/\D/g, '').slice(-10);
                      const reqMob = (req.mobile || '').replace(/\D/g, '').slice(-10);
                      return Boolean(
                        fsMob &&
                          fsMob === reqMob &&
                          (fsRow.booking_type === 'new_connection' || /^NEWBOOK/i.test(fsKey)) &&
                          (fsRow.kycDocs || fsRow.mapsUrl || fsRow.gpsLocation)
                      );
                    });
                    if (!matchedFs) return req;
                    const mergedKycDocs = {
                      ...(matchedFs.kycDocs || {}),
                      ...(req.kycDocs || {}),
                    };
                    return {
                      ...req,
                      latitude: req.latitude ?? matchedFs.latitude ?? matchedFs.gpsLocation?.lat,
                      longitude: req.longitude ?? matchedFs.longitude ?? matchedFs.gpsLocation?.lng,
                      gpsLocation: req.gpsLocation || matchedFs.gpsLocation,
                      mapsUrl: req.mapsUrl || matchedFs.mapsUrl,
                      kycDocs: Object.keys(mergedKycDocs).length > 0 ? mergedKycDocs : req.kycDocs,
                      kycDocuments:
                        kycDocsMapToBookingDocuments(
                          Object.keys(mergedKycDocs).length > 0 ? mergedKycDocs : undefined,
                          req.kycDocuments,
                          req.createdAt
                        ) || req.kycDocuments,
                    };
                  });

                  // Also append Android / cross-device Firestore `new_connection` bookings not in local store
                  const existingKeys = new Set(
                    mergedRequests.flatMap((r) =>
                      [r.trackingNumber, r.transactionRef, r.bookingRef]
                        .map((k) => (k || '').trim().toUpperCase())
                        .filter(Boolean)
                    )
                  );
                  for (const fsRow of firestoreBookings) {
                    const trackKey = (fsRow.tracking_id || fsRow.transaction_id || '').trim();
                    const isNewConn =
                      fsRow.booking_type === 'new_connection' || /^NEWBOOK/i.test(trackKey);
                    if (!isNewConn) continue;
                    const normKey = trackKey.toUpperCase();
                    if (normKey && existingKeys.has(normKey)) continue;
                    const statusLower = (fsRow.status || '').toLowerCase();
                    const mappedStatus: ConnectionRequest['status'] =
                      statusLower.includes('install') && statusLower.includes('active')
                        ? 'installed'
                        : statusLower.includes('progress')
                          ? 'in_progress'
                          : statusLower.includes('tech') || statusLower.includes('sched')
                            ? 'scheduled'
                            : 'new';
                    mergedRequests.push({
                      id: `fs-${fsRow.id || trackKey || Math.random().toString(36).slice(2)}`,
                      bookingRef: trackKey || `BK-${fsRow.mobile.slice(-4)}`,
                      trackingNumber: trackKey || undefined,
                      fullName: fsRow.customer_name || 'Customer',
                      mobile: fsRow.mobile || '',
                      address: fsRow.address || 'Kalyan East',
                      pincode: fsRow.pincode || '421306',
                      planName: fsRow.plan_name || 'New Fiber Connection @ ₹300',
                      planMonthlyPrice: Number(fsRow.amount || 300),
                      bookingFeeAmount: Number(fsRow.amount || 300),
                      bookingPaid: true,
                      paymentMethod: 'UPI',
                      transactionRef: fsRow.transaction_id || trackKey,
                      utrNumber: fsRow.utr_number,
                      bankOrGatewayName: fsRow.source ? `${fsRow.source} · Firestore` : 'Firestore Live',
                      createdAt: formatSafeDateTime(fsRow.created_at),
                      status: mappedStatus,
                      latitude: fsRow.latitude ?? fsRow.gpsLocation?.lat,
                      longitude: fsRow.longitude ?? fsRow.gpsLocation?.lng,
                      gpsLocation: fsRow.gpsLocation,
                      mapsUrl: fsRow.mapsUrl,
                      kycDocs: fsRow.kycDocs,
                      kycDocuments: kycDocsMapToBookingDocuments(
                        fsRow.kycDocs,
                        undefined,
                        formatSafeDateTime(fsRow.created_at)
                      ),
                    });
                    if (normKey) existingKeys.add(normKey);
                  }

                  const filteredLeads = mergedRequests.filter((req) => {
                    if (bookingLeadStatusFilter === 'today_new' && !isLeadCreatedToday(req.createdAt)) {
                      return false;
                    }
                    if (bookingLeadStatusFilter === 'pending' && req.status !== 'new') {
                      return false;
                    }
                    if (
                      bookingLeadStatusFilter === 'scheduled' &&
                      req.status !== 'scheduled' &&
                      req.status !== 'in_progress'
                    ) {
                      return false;
                    }
                    if (
                      bookingLeadStatusFilter === 'installed' &&
                      req.status !== 'installed'
                    ) {
                      return false;
                    }
                    if (!q) return true;
                    return (
                      matchesTrackingQuery(bookingLeadSearch, {
                        trackingId: req.trackingNumber,
                        transactionId: req.transactionRef,
                        bookingRef: req.bookingRef,
                        utrNumber: req.utrNumber,
                        mobile: req.mobile,
                      }) ||
                      [
                        req.fullName,
                        req.mobile,
                        req.bookingRef,
                        req.trackingNumber,
                        req.utrNumber,
                        req.bankReferenceNumber,
                        req.address,
                        req.pincode,
                        req.planName,
                      ]
                        .filter(Boolean)
                        .join(' ')
                        .toLowerCase()
                        .includes(q)
                    );
                  });

                  if (filteredLeads.length === 0) {
                    return (
                      <p className="p-8 text-center text-sm text-slate-500">
                        {mergedRequests.length === 0
                          ? 'No new customer booking leads submitted yet.'
                          : 'No booking leads match the selected Today New / Pending filter.'}
                      </p>
                    );
                  }

                  return (
                    <div className="divide-y divide-slate-200">
                      {filteredLeads.map((req) => {
                        const scanned = req.kycDocuments?.scannedDetails;
                        const dispatch = buildBookingDispatchLinks(req);
                        const isTodayLead = isLeadCreatedToday(req.createdAt);
                        const leadStageText = normalizeBookingWorkflowStatus(req.status);
                        const leadStageTone =
                          req.status === 'new'
                            ? 'text-amber-800'
                            : req.status === 'scheduled' || req.status === 'in_progress'
                              ? 'text-[#0D63C9]'
                              : 'text-emerald-700';
                        const linkedBill =
                          (req.generatedBillId
                            ? bills.find((b) => b.id === req.generatedBillId)
                            : undefined) || buildBookingInvoiceBill(req);
                        const leadUtr =
                          req.utrNumber || req.bankReferenceNumber || req.transactionRef || '';
                        const leadTracking = req.trackingNumber || req.transactionRef || req.bookingRef;
                        const leadGps = extractNormalizedGps(req);
                        const docSlots = extractNormalizedKycItems(req);

                        return (
                          <div key={req.id} className="p-4 sm:p-5 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                              <div className="space-y-1.5 min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                  <span className="rounded-md bg-[#0B1F51] px-2 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                                    {leadTracking}
                                  </span>
                                  {isTodayLead && (
                                    <span className="font-bold text-[#F96302]">
                                      Today New Lead
                                    </span>
                                  )}
                                  {isTodayLead && <span aria-hidden="true" className="text-slate-300">·</span>}
                                  <span className={`font-bold ${leadStageTone}`}>
                                    {leadStageText}
                                  </span>
                                  <span aria-hidden="true" className="text-slate-300">·</span>
                                  <span className="font-mono text-slate-600">
                                    {req.bookingRef}
                                  </span>
                                  <span aria-hidden="true" className="text-slate-300">·</span>
                                  <span className="text-slate-500">{req.createdAt}</span>
                                </div>
                                <p className="font-semibold text-base text-[#0B1F51]">
                                  {req.fullName}{' '}
                                  <span className="font-mono text-xs text-slate-600 font-normal">
                                    · +91 {req.mobile}
                                  </span>
                                </p>
                                <p className="text-xs text-slate-600">
                                  {req.planName} · {req.address} (PIN {req.pincode})
                                </p>
                                {leadGps.mapsUrl && (
                                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                    <a
                                      href={leadGps.mapsUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-colors"
                                    >
                                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                                      <span>Open Customer GPS Location on Map</span>
                                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                                    </a>
                                    {leadGps.coordLabel && (
                                      <span className="font-mono text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-1">
                                        GPS: {leadGps.coordLabel}
                                      </span>
                                    )}
                                  </div>
                                )}
                                <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-700 font-medium">
                                  <span>
                                    Real UTR / Ref:{' '}
                                    <span className="font-mono font-bold text-emerald-800">
                                      {leadUtr || '—'}
                                    </span>{' '}
                                    · ₹{req.bookingFeeAmount} ({req.bankOrGatewayName || req.paymentMethod})
                                  </span>
                                  {leadUtr && (
                                    <button
                                      type="button"
                                      onClick={() => handleCopyText(`lead-utr-${req.id}`, leadUtr)}
                                      className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-white px-2 py-0.5 text-[10px] font-bold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                                    >
                                      {copiedUtrKey === `lead-utr-${req.id}` ? (
                                        <>
                                          <Check className="h-3 w-3" />
                                          <span>Copied</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="h-3 w-3" />
                                          <span>Copy UTR</span>
                                        </>
                                      )}
                                    </button>
                                  )}
                                </div>
                                <p className="font-mono text-[11px] text-slate-500">
                                  Tracking ID: {leadTracking} · Invoice: {linkedBill.invoiceNumber}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <select
                                  aria-label={`Assign technician for ${req.fullName}`}
                                  value={bookingTechMap[req.id] ?? req.assignedTechnician ?? ''}
                                  onChange={(e) => {
                                    const tech = e.target.value;
                                    setBookingTechMap((prev) => ({ ...prev, [req.id]: tech }));
                                    const nextSt =
                                      tech && req.status === 'new' ? 'scheduled' : req.status;
                                    if (nextSt !== req.status) {
                                      onUpdateConnectionStatus(req.id, nextSt);
                                    }
                                    void updateServerBookingStatus(
                                      operatorAuthToken,
                                      req.id,
                                      nextSt,
                                      tech
                                    );
                                  }}
                                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0A1E46]"
                                >
                                  <option value="">Assign Technician...</option>
                                  {DEFAULT_TECHNICIANS.map((t) => (
                                    <option key={t.name} value={t.name}>
                                      Tech: {t.name}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  aria-label={`Status for ${req.fullName}`}
                                  value={req.status}
                                  onChange={(e) => {
                                    const nextStatus = e.target.value as ConnectionRequest['status'];
                                    onUpdateConnectionStatus(req.id, nextStatus);
                                    void updateServerBookingStatus(
                                      operatorAuthToken,
                                      req.id,
                                      nextStatus,
                                      bookingTechMap[req.id] ?? req.assignedTechnician
                                    );
                                  }}
                                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shrink-0"
                                >
                                  <option value="new">Order Received (New)</option>
                                  <option value="scheduled">Technician Assigned</option>
                                  <option value="in_progress">Installation in Progress</option>
                                  <option value="installed">Installed &amp; Active</option>
                                </select>
                              </div>
                            </div>

                            {/* Auto-Generated Invoice PDF, Booking Receipt & Owner/Customer Phone Dispatch */}
                            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-2.5">
                              <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-900">
                                Booking Receipt Text Msg &amp; Auto-Generated Invoice PDF (Owner &amp; Customer)
                              </p>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => onViewInvoice(linkedBill)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F51] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#13337D] cursor-pointer"
                                >
                                  <FileText className="h-3.5 w-3.5" />
                                  <span>View Invoice PDF</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => downloadInvoiceFile(linkedBill, undefined)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F96302] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#EA580C] cursor-pointer"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span>Download Invoice PDF</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => downloadBookingReceiptFile(req)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span>Booking Receipt PDF</span>
                                </button>
                              </div>

                              <div className="flex flex-wrap gap-2 pt-1 border-t border-emerald-200/70">
                                <a
                                  href={dispatch.ownerWhatsappUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#15803D]"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                  <span>WhatsApp Owner</span>
                                </a>
                                <a
                                  href={dispatch.ownerSmsUrl}
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-50"
                                >
                                  <Phone className="h-3.5 w-3.5" />
                                  <span>SMS Owner</span>
                                </a>
                                <a
                                  href={dispatch.customerWhatsappUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#0D63C9] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#0B4FA3]"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                  <span>WhatsApp Customer</span>
                                </a>
                                <a
                                  href={dispatch.customerSmsUrl}
                                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0B1F51] hover:bg-blue-50"
                                >
                                  <Phone className="h-3.5 w-3.5" />
                                  <span>SMS Customer</span>
                                </a>
                              </div>
                            </div>

                            {/* Scanned Customer KYC Details Panel */}
                            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-bold text-[#0B1F51] flex items-center gap-1.5">
                                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                                  <span>Customer KYC Scanned Details &amp; Documents</span>
                                </p>
                                {scanned?.sourceDocuments && scanned.sourceDocuments.length > 0 && (
                                  <span className="text-[11px] font-semibold text-emerald-700">
                                    Auto-Scanned from {scanned.sourceDocuments.join(', ')}
                                    {scanned.scannedAt ? ` (${scanned.scannedAt})` : ''}
                                  </span>
                                )}
                              </div>

                              {scanned &&
                              (scanned.fullName ||
                                scanned.aadharNumber ||
                                scanned.panNumber ||
                                scanned.consumerNumber ||
                                scanned.fatherOrHusbandName ||
                                scanned.dateOfBirth ||
                                scanned.address) ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs bg-white rounded-lg border border-slate-200 p-3">
                                  {scanned.fullName && (
                                    <div>
                                      <p className="text-[10px] font-semibold uppercase text-slate-400">
                                        KYC Full Name
                                      </p>
                                      <p className="font-semibold text-slate-900">{scanned.fullName}</p>
                                    </div>
                                  )}
                                  {scanned.aadharNumber && (
                                    <div>
                                      <p className="text-[10px] font-semibold uppercase text-slate-400">
                                        Aadhaar Number
                                      </p>
                                      <p className="font-mono font-bold text-[#0B1F51]">
                                        {scanned.aadharNumber}
                                      </p>
                                    </div>
                                  )}
                                  {scanned.panNumber && (
                                    <div>
                                      <p className="text-[10px] font-semibold uppercase text-slate-400">
                                        PAN Number
                                      </p>
                                      <p className="font-mono font-bold text-[#0B1F51]">
                                        {scanned.panNumber}
                                      </p>
                                    </div>
                                  )}
                                  {scanned.fatherOrHusbandName && (
                                    <div>
                                      <p className="text-[10px] font-semibold uppercase text-slate-400">
                                        Father / Husband Name
                                      </p>
                                      <p className="font-medium text-slate-800">
                                        {scanned.fatherOrHusbandName}
                                      </p>
                                    </div>
                                  )}
                                  {(scanned.dateOfBirth || scanned.gender) && (
                                    <div>
                                      <p className="text-[10px] font-semibold uppercase text-slate-400">
                                        DOB / Gender
                                      </p>
                                      <p className="font-mono text-slate-800">
                                        {[scanned.dateOfBirth, scanned.gender].filter(Boolean).join(' · ')}
                                      </p>
                                    </div>
                                  )}
                                  {scanned.consumerNumber && (
                                    <div>
                                      <p className="text-[10px] font-semibold uppercase text-slate-400">
                                        Light Bill Consumer No.
                                      </p>
                                      <p className="font-mono font-bold text-slate-900">
                                        {scanned.consumerNumber}
                                      </p>
                                    </div>
                                  )}
                                  {scanned.address && (
                                    <div className="sm:col-span-2">
                                      <p className="text-[10px] font-semibold uppercase text-slate-400">
                                        KYC Address
                                      </p>
                                      <p className="text-slate-700">
                                        {scanned.address}
                                        {scanned.pincode ? ` (PIN ${scanned.pincode})` : ''}
                                      </p>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <p className="text-[11px] text-slate-500">
                                  {docSlots.length > 0
                                    ? 'Documents uploaded below (manual verification ready).'
                                    : 'No KYC document attached on this record.'}
                                </p>
                              )}

                              {/* Uploaded Customer Document Images & PDFs (Aadhaar, PAN, Light Bill, Voter ID) */}
                              {docSlots.length > 0 && (
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                  {docSlots.map((slot) => (
                                    <button
                                      key={slot.key}
                                      type="button"
                                      onClick={() =>
                                        setPreviewKycDoc({
                                          customerName: req.fullName,
                                          label: slot.label,
                                          dataUrl: slot.dataUrl,
                                          fileName: slot.fileName,
                                          fileType: slot.fileType,
                                          fileSizeKb: slot.fileSizeKb,
                                          uploadedAt: slot.uploadedAt,
                                        })
                                      }
                                      className="rounded-lg border border-slate-200 bg-white p-2 text-left hover:border-blue-300 hover:shadow-xs transition-all cursor-pointer space-y-1.5"
                                    >
                                      <div className="flex items-center justify-between gap-1 text-[11px]">
                                        <span className="font-bold text-[#0B1F51] truncate">
                                          {slot.label}
                                        </span>
                                        <span className="inline-flex items-center gap-0.5 text-[#0D63C9] font-semibold shrink-0">
                                          <Eye className="h-3 w-3" />
                                          <span>Zoom</span>
                                        </span>
                                      </div>
                                      {isImageDataUrl(slot.dataUrl, slot.fileType) ? (
                                        <img
                                          src={slot.dataUrl}
                                          alt={`${req.fullName} — ${slot.label}`}
                                          className="h-24 w-full rounded border border-slate-100 object-cover bg-slate-50"
                                        />
                                      ) : (
                                        <div className="h-24 w-full rounded border border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center text-[11px] text-slate-500">
                                          <FileText className="h-5 w-5 text-[#0D63C9] mb-1" />
                                          <span className="truncate max-w-[140px] px-1">
                                            {slot.fileName}
                                          </span>
                                        </div>
                                      )}
                                      <p className="text-[10px] text-slate-500 truncate">
                                        {slot.fileName} ({slot.fileSizeKb || 1} KB)
                                      </p>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* TAB 5: CUSTOMER COMPLAINTS / SUPPORT TICKETS (DEDICATED) */}
          {activeTab === 'complaints' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                    <Wrench className="h-3.5 w-3.5" />
                    <span>Customer Support Complaints</span>
                  </span>
                  <h1 className="mt-2 font-display text-2xl font-bold text-[#0B1F51]">
                    Customer Complaints ({complaints.length})
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600">
                    Sabhi broadband complaints, field technician remarks aur resolution status alag
                    se track karein.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      { id: 'all', label: `All (${complaints.length})` },
                      {
                        id: 'open',
                        label: `Open (${complaints.filter((c) => c.status === 'open').length})`,
                      },
                      {
                        id: 'in_progress',
                        label: `In Progress (${complaints.filter((c) => c.status === 'in_progress').length})`,
                      },
                      {
                        id: 'resolved',
                        label: `Resolved (${complaints.filter((c) => c.status === 'resolved').length})`,
                      },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setComplaintStatusFilter(st.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        complaintStatusFilter === st.id
                          ? 'bg-white text-[#0B1F51] shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const filteredComplaints = complaints.filter((cmp) =>
                  complaintStatusFilter === 'all' ? true : cmp.status === complaintStatusFilter
                );
                if (filteredComplaints.length === 0) {
                  return (
                    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-2 shadow-xs">
                      <Wrench className="mx-auto h-8 w-8 text-slate-300" />
                      <p className="text-sm font-semibold text-[#0B1F51]">
                        No complaints found in this status.
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    {filteredComplaints.map((cmp) => {
                      const cleanPhone = (cmp.customerMobile || '').replace(/\D/g, '').slice(-10);
                      return (
                        <div
                          key={cmp.id}
                          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                            <div>
                              <p className="text-xs text-slate-500">
                                <span className="font-mono font-semibold text-slate-900">
                                  {cmp.ticketNumber}
                                </span>{' '}
                                · {cmp.customerName} (<span className="font-mono">{cmp.customerId}</span>) ·{' '}
                                <span className="font-mono">{cmp.customerMobile}</span>
                              </p>
                              <h3 className="mt-1 font-display text-base font-bold text-[#0B1F51]">
                                {cmp.category}
                              </h3>
                              <p className="mt-1 text-sm text-slate-600">{cmp.description}</p>
                              <p className="mt-1 text-xs text-slate-500">
                                Address: {cmp.customerAddress} · Assigned: {cmp.assignedEngineer}
                              </p>
                            </div>
                            <div className="flex flex-col items-end gap-2">
                              <span
                                className={`rounded-md border px-2 py-0.5 text-xs font-bold ${
                                  cmp.status === 'resolved'
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    : cmp.status === 'in_progress'
                                      ? 'border-amber-200 bg-amber-50 text-amber-700'
                                      : 'border-red-200 bg-red-50 text-red-700'
                                }`}
                              >
                                {cmp.status === 'resolved'
                                  ? 'Resolved'
                                  : cmp.status === 'in_progress'
                                    ? 'In Progress'
                                    : 'Open'}
                              </span>
                              {cleanPhone.length === 10 && (
                                <div className="flex items-center gap-1.5">
                                  <a
                                    href={`tel:+91${cleanPhone}`}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                                  >
                                    <Phone className="h-3 w-3" />
                                    <span>Call</span>
                                  </a>
                                  <a
                                    href={`https://wa.me/91${cleanPhone}?text=${encodeURIComponent(
                                      `Hello ${cmp.customerName}, update regarding your OneClick Broadband ticket ${cmp.ticketNumber} (${cmp.category}): `
                                    )}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                                  >
                                    <MessageCircle className="h-3 w-3" />
                                    <span>WhatsApp</span>
                                  </a>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="mt-4 flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center">
                            <select
                              aria-label={`Assign technician for ticket ${cmp.ticketNumber}`}
                              value={
                                DEFAULT_TECHNICIANS.some((t) => t.name === cmp.assignedEngineer)
                                  ? cmp.assignedEngineer
                                  : ''
                              }
                              onChange={(e) => {
                                const techName = e.target.value;
                                if (!techName) return;
                                onUpdateComplaint(
                                  cmp.id,
                                  cmp.status === 'open' ? 'in_progress' : cmp.status,
                                  `Assigned field technician: ${techName}.`,
                                  'Operator Admin',
                                  techName
                                );
                              }}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0A1E46] focus:border-[#F96302] focus:outline-none"
                            >
                              <option value="">
                                {cmp.assignedEngineer
                                  ? `Assigned: ${cmp.assignedEngineer}`
                                  : 'Assign Technician...'}
                              </option>
                              {DEFAULT_TECHNICIANS.map((t) => (
                                <option key={t.name} value={t.name}>
                                  {t.name} ({t.zone})
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={resolutionNotes[cmp.id] || ''}
                              onChange={(e) =>
                                setResolutionNotes((prev) => ({ ...prev, [cmp.id]: e.target.value }))
                              }
                              placeholder="Add technician remark or optical power reading..."
                              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#F96302] focus:outline-none"
                            />
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateComplaint(
                                    cmp.id,
                                    'in_progress',
                                    resolutionNotes[cmp.id] ||
                                      'Field technician dispatched to customer premises.'
                                  );
                                  setResolutionNotes((prev) => ({ ...prev, [cmp.id]: '' }));
                                }}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                              >
                                Mark In Progress
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateComplaint(
                                    cmp.id,
                                    'resolved',
                                    resolutionNotes[cmp.id] ||
                                      'Fiber line verified and speed restored.'
                                  );
                                  setResolutionNotes((prev) => ({ ...prev, [cmp.id]: '' }));
                                }}
                                className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                              >
                                Resolve Ticket
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {activeTab === 'leads_250' && (
            <AdminPrePaymentLeadsTab
              mode="booking_300"
              operatorAuthToken={operatorAuthToken}
            />
          )}

          {activeTab === 'plan_renew_leads' && (
            <AdminPrePaymentLeadsTab
              mode="plan_renew"
              operatorAuthToken={operatorAuthToken}
            />
          )}

          {/* VISITOR LOGS (FIRESTORE LIVE DEVICE & LOCATION TRACKING) */}
          {activeTab === 'visitor_logs' && <AdminVisitorLogsTab />}

          {/* OPERATOR ACCOUNTS MANAGEMENT */}
          {activeTab === 'operators_management' && (
            <AdminOperatorsTab operatorToken={operatorAuthToken} isOwnerAdmin={isMainOwnerAdmin} />
          )}

          {/* TAB 6: LIVE SITE, VISITOR & PAYMENT ACTIVITY LOGS */}
          {activeTab === 'logs' && (
            <OperatorLogsTab operatorAuthToken={operatorAuthToken} />
          )}
              </ErrorBoundary>
            </div>
          )}

          {/* OWNER VERIFICATION SETUP (ADMIN SECURITY — MAIN OWNER ACCOUNT ONLY) */}
          {activeTab === 'owner_verification_setup' &&
            (isMainOwnerAdmin ? (
              <ErrorBoundary
                compact
                sectionTitle="Owner Verification Setup"
                resetKeys={[activeTab]}
                onReset={() => setActiveTab('overview')}
                onBackToHome={onBackToHome}
              >
                <OwnerVerificationProfilePanel operatorToken={safeOperatorAuthToken} />
              </ErrorBoundary>
            ) : (
              <div className="rounded-2xl border border-rose-500/35 bg-[#0A1430] p-6 text-white max-w-xl mx-auto space-y-2">
                <div className="flex items-center gap-2 text-rose-300 font-bold text-sm">
                  <ShieldAlert className="h-5 w-5" />
                  <span>Restricted Access · Main Owner / Admin Only</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Owner Verification Setup is restricted exclusively to the main Owner/Admin
                  account. Secondary operator accounts cannot view or modify verified owner PAN,
                  contact verification, or recovery codes.
                </p>
              </div>
            ))}
        </main>
      </div>

      {/* Mobile Bottom Nav — Executive Dark NOC 5-Column Thumb Bar */}
      <nav
        aria-label="Admin mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 pl-safe pr-safe min-h-[64px] pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom,0px))] border-t border-slate-800 bg-[#060D1F]/95 backdrop-blur-xl grid grid-cols-5 no-print"
      >
        {(
          [
            {
              id: 'overview' as const,
              shortLabel: 'Overview',
              icon: LayoutGrid,
              badge: 0,
            },
            {
              id: 'customers' as const,
              shortLabel: 'Customers',
              icon: Users,
              badge: 0,
            },
            {
              id: 'pending_utr' as const,
              shortLabel: 'Verify Pay',
              icon: ShieldAlert,
              badge: paymentStats.pendingCount + pendingZeroFeeUpiCount,
            },
            {
              id: 'payments' as const,
              shortLabel: 'Payments',
              icon: History,
              badge: 0,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = !mobileMoreOpen && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMobileMoreOpen(false);
                setActiveTab(item.id);
              }}
              className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                active ? 'text-orange-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-7 rounded-full bg-gradient-to-r from-orange-500 to-amber-400"
                />
              )}
              <span
                className={`relative flex h-7 w-9 items-center justify-center rounded-lg transition-colors ${
                  active ? 'bg-orange-500/15' : ''
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                {item.badge > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 rounded-full bg-orange-500 px-1 text-[9px] font-bold text-white flex items-center justify-center leading-none">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full leading-none">{item.shortLabel}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMoreOpen((v) => !v)}
          aria-expanded={mobileMoreOpen}
          className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold transition-colors cursor-pointer ${
            mobileMoreOpen ? 'text-orange-400' : 'text-slate-400 hover:text-white'
          }`}
        >
          <span
            className={`relative flex h-7 w-9 items-center justify-center rounded-lg transition-colors ${
              mobileMoreOpen ? 'bg-orange-500/15' : ''
            }`}
          >
            <Menu className="h-[18px] w-[18px]" />
          </span>
          <span className="truncate max-w-full leading-none">All Menu</span>
        </button>
      </nav>

      {/* Mobile Full 16-Item Admin Menu Drawer */}
      {mobileMoreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex justify-start bg-slate-950/75 backdrop-blur-xs no-print"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-[85vw] max-w-[300px] h-full pt-safe pb-safe bg-[#07112B] border-r border-slate-800 text-white flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
              <OneClickLogo variant="dark" compact showSubtext />
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="h-11 w-11 inline-flex items-center justify-center rounded-xl border border-slate-700/80 bg-[#0F1C3F] text-white hover:bg-slate-800 cursor-pointer shrink-0"
                aria-label="Close Admin Menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMoreOpen(false);
                    }}
                    className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white font-semibold shadow-lg shadow-orange-500/20'
                        : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-cyan-400/80'}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold bg-white/20 tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
              <div className="pt-2.5 mt-2.5 border-t border-slate-800 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    onBackToHome();
                  }}
                  className="w-full min-h-[44px] flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/[0.06] hover:text-white cursor-pointer"
                >
                  <Home className="h-4 w-4 text-cyan-400" />
                  <span>Back to Website</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    setShowChangePasswordModal(true);
                  }}
                  className="w-full min-h-[44px] flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/[0.06] hover:text-white cursor-pointer"
                >
                  <KeyRound className="h-4 w-4 text-amber-400" />
                  <span>Change Password</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    onLogout();
                  }}
                  className="w-full min-h-[44px] flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 cursor-pointer"
                >
                  <LogOut className="h-4 w-4 text-rose-400" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <ChangeOperatorPasswordModal
        isOpen={showChangePasswordModal}
        onClose={() => setShowChangePasswordModal(false)}
        onTokenUpdated={onAuthenticated}
      />
      {/* Paytm Merchant Detailed Payment Links Manager Modal */}
      {paytmModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Paytm Detailed Payment Links Manager"
        >
          <form
            onSubmit={handleSavePaytmLinks}
            className="my-auto w-full max-w-4xl max-h-[90dvh] flex flex-col rounded-2xl bg-white text-[#0F172A] shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="bg-gradient-to-r from-[#002970] via-[#0B3B8C] to-[#00BAF2] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-100">
                  Paytm Merchant Payment Configuration
                </p>
                <h3 className="font-display text-base sm:text-lg font-bold">
                  Map Your Paytm Detailed Payment Links (50–500 Mbps + ₹300 Booking)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPaytmModalOpen(false)}
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white cursor-pointer"
                aria-label="Close Paytm links manager"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-5 flex-1">
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-bold text-[#002970]">
                    Exact Plan &amp; Amount Routing Active ({paytmConfiguredCount}/{paytmTotalSlots} mapped)
                  </p>
                  <p>
                    Paste your official <span className="font-mono font-semibold">https://paytm.me/...</span> or{' '}
                    <span className="font-mono font-semibold">https://p.paytm.me/...</span> Detailed Payment Links
                    below. Each plan and validity automatically opens its exact mapped link so customers
                    never land on a wrong amount.
                  </p>
                </div>
                <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
                  <span
                    className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                      paytmMerchantApiReady
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {paytmMerchantApiReady
                      ? 'Paytm Server API & Webhook Active'
                      : 'Detailed Payment Link Mode (Operator / Webhook Verify)'}
                  </span>
                  <span className="font-mono text-[10px] text-slate-600">
                    Webhook URL: /api/paytm/webhook
                  </span>
                </div>
              </div>

              {paytmLoading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs font-medium text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin text-[#002970]" />
                  <span>Loading saved Paytm payment links...</span>
                </div>
              ) : (
                <>
                  {([50, 100, 200, 300, 500] as const).map((speed) => {
                    const speedSlots = PAYTM_LINK_CATALOG.filter(
                      (s) => s.category === 'fiber' && s.speedMbps === speed
                    );
                    return (
                      <div
                        key={`paytm-speed-${speed}`}
                        className="rounded-xl border border-slate-200 overflow-hidden"
                      >
                        <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
                          <h4 className="font-display text-sm font-bold text-[#0B1F51]">
                            {speed} Mbps Fiber Broadband Plans
                          </h4>
                          <span className="text-[11px] font-semibold text-slate-500">
                            1, 6, 12 &amp; 24 Months Fixed-Amount Links
                          </span>
                        </div>
                        <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3">
                          {speedSlots.map((slot) => {
                            const val = paytmLinksDraft[slot.key] || '';
                            const trimmed = val.trim();
                            const isInvalid = Boolean(trimmed && !isOfficialPaytmPaymentUrl(trimmed));
                            return (
                              <div key={slot.key} className="space-y-1">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <label
                                    htmlFor={`paytm-slot-${slot.key}`}
                                    className="font-semibold text-slate-800"
                                  >
                                    {slot.months} {slot.months === 1 ? 'Month' : 'Months'}
                                  </label>
                                  <span className="font-mono font-bold text-[#002970]">
                                    ₹{(slot.amount || 0).toLocaleString('en-IN')}
                                  </span>
                                </div>
                                <div className="relative">
                                  <input
                                    id={`paytm-slot-${slot.key}`}
                                    type="url"
                                    value={val}
                                    onChange={(e) => {
                                      setPaytmLinksDraft((prev) => ({
                                        ...prev,
                                        [slot.key]: e.target.value,
                                      }));
                                      setPaytmSaveError('');
                                      setPaytmSaveSuccess('');
                                    }}
                                    placeholder={`https://p.paytm.me/... (₹${slot.amount ?? ''})`}
                                    className={`w-full rounded-lg border px-3 py-2 pr-8 font-mono text-xs text-slate-900 focus:outline-none ${
                                      isInvalid
                                        ? 'border-red-400 bg-red-50/40 focus:border-red-500'
                                        : 'border-slate-300 bg-white focus:border-[#002970]'
                                    }`}
                                  />
                                  {trimmed && !isInvalid && (
                                    <CheckCircle2 className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-600" />
                                  )}
                                </div>
                                {isInvalid && (
                                  <p className="text-[10px] font-medium text-red-600">
                                    Must be an official https:// Paytm URL (paytm.me / p.paytm.me / paytm.in).
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {/* Booking ₹300 & Variable Bill Fallback Links */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5">
                      <h4 className="font-display text-sm font-bold text-[#0B1F51]">
                        New Connection Booking (₹300) &amp; Pending Custom Bills
                      </h4>
                    </div>
                    <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3">
                      {PAYTM_LINK_CATALOG.filter((s) => s.category !== 'fiber').map((slot) => {
                        const val = paytmLinksDraft[slot.key] || '';
                        const trimmed = val.trim();
                        const isInvalid = Boolean(trimmed && !isOfficialPaytmPaymentUrl(trimmed));
                        return (
                          <div key={slot.key} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <label
                                htmlFor={`paytm-slot-${slot.key}`}
                                className="font-semibold text-slate-800"
                              >
                                {slot.label}
                              </label>
                              <span className="font-mono font-bold text-[#002970]">
                                {slot.amount ? `₹${slot.amount}` : 'Variable'}
                              </span>
                            </div>
                            <div className="relative">
                              <input
                                id={`paytm-slot-${slot.key}`}
                                type="url"
                                value={val}
                                onChange={(e) => {
                                  setPaytmLinksDraft((prev) => ({
                                    ...prev,
                                    [slot.key]: e.target.value,
                                  }));
                                  setPaytmSaveError('');
                                  setPaytmSaveSuccess('');
                                }}
                                placeholder="https://p.paytm.me/..."
                                className={`w-full rounded-lg border px-3 py-2 pr-8 font-mono text-xs text-slate-900 focus:outline-none ${
                                  isInvalid
                                    ? 'border-red-400 bg-red-50/40 focus:border-red-500'
                                    : 'border-slate-300 bg-white focus:border-[#002970]'
                                }`}
                              />
                              {trimmed && !isInvalid && (
                                <CheckCircle2 className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-600" />
                              )}
                            </div>
                            <p className="text-[10px] text-slate-500">
                              {slot.category === 'booking'
                                ? 'Fixed ₹300 Paytm payment link for New Fiber Connection Booking.'
                                : 'Optional variable-amount Paytm link used for custom pending bills or IPTV packs.'}
                            </p>
                            {isInvalid && (
                              <p className="text-[10px] font-medium text-red-600">
                                Must be an official https:// Paytm URL.
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {paytmSaveError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 flex items-start gap-2"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{paytmSaveError}</span>
                </div>
              )}
              {paytmSaveSuccess && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{paytmSaveSuccess}</span>
                </div>
              )}
            </div>

            <div className="border-t border-slate-200 bg-slate-50 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Saved securely on server · Only official https:// Paytm links accepted</span>
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setPaytmModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={paytmSaving || paytmLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#002970] hover:bg-[#001D52] disabled:opacity-60 px-5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                >
                  {paytmSaving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Saving Links...</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5 text-[#00BAF2]" />
                      <span>Save Paytm Payment Links</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Full-Screen Zoom & Download KYC Document Modal */}
      <KycDocumentLightboxModal
        doc={previewKycDoc}
        onClose={() => setPreviewKycDoc(null)}
      />

      {/* Add New Customer Modal — Executive Dark Glassmorphism */}
      {addCustomerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Add New Customer"
        >
          <form
            onSubmit={handleAddSubscriber}
            className="my-auto w-full max-w-lg max-h-[90dvh] flex flex-col rounded-3xl bg-[#0F1C3F]/95 backdrop-blur-xl text-white shadow-2xl border border-slate-700/70 overflow-hidden"
          >
            <div className="bg-gradient-to-r from-[#0B1736] to-[#132B63] border-b border-slate-700/60 text-white px-5 py-4 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-orange-500/40 bg-orange-500/15 text-orange-400 shrink-0">
                  <UserPlus className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                    New Subscriber Provisioning
                  </p>
                  <h3 className="font-display text-sm sm:text-base font-bold truncate">
                    Add New Broadband Customer
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAddCustomerModalOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/80 bg-[#070E24] text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer shrink-0"
                aria-label="Close add customer dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={subName}
                    onChange={(e) => setSubName(e.target.value)}
                    placeholder="Customer Full Name"
                    className="w-full min-h-[46px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    10-Digit Mobile *
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={10}
                    value={subMobile}
                    onChange={(e) => setSubMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="98XXXXXXXX"
                    className="w-full min-h-[46px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 font-mono text-[16px] sm:text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={subEmail}
                    onChange={(e) => setSubEmail(e.target.value)}
                    placeholder="customer@email.com"
                    className="w-full min-h-[46px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Broadband Plan
                  </label>
                  <select
                    value={subPlanId}
                    onChange={(e) => setSubPlanId(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white focus:border-cyan-400 focus:outline-none"
                  >
                    {broadbandPlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.speedMbps} Mbps · ₹{p.monthlyPrice}/mo
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  City / PIN
                </label>
                <input
                  type="text"
                  value={subCity}
                  onChange={(e) => setSubCity(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Installation Address *
                </label>
                <textarea
                  rows={2}
                  required
                  value={subAddress}
                  onChange={(e) => setSubAddress(e.target.value)}
                  placeholder="Flat / Chawl, Building, Landmark, Kalyan East 421306"
                  className="w-full rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
              {subError && (
                <p role="alert" className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                  {subError}
                </p>
              )}
              {subSuccess && (
                <p className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-3.5 py-2.5 text-xs font-semibold text-emerald-200">
                  {subSuccess}
                </p>
              )}
            </div>
            <div className="border-t border-slate-800 bg-[#09132E]/90 px-4 sm:px-5 py-3.5 pb-safe flex flex-wrap items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setAddCustomerModalOpen(false)}
                className="min-h-[44px] rounded-xl border border-slate-700 bg-[#070E24] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                className="inline-flex min-h-[48px] sm:min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-5 py-2 text-xs font-bold text-white shadow-lg shadow-orange-500/25 cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
                <span>Create Customer Account</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Activate / Suspend Connection Confirmation Dialog */}
      {statusConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Connection Status Change"
        >
          <div className="my-auto w-full max-w-md max-h-[90dvh] flex flex-col rounded-2xl bg-white text-[#0F172A] shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-[#0A1E46] text-white px-4 sm:px-5 py-3 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Power className="h-4 w-4 text-[#F96302] shrink-0" />
                <h3 className="text-sm font-bold truncate">
                  {statusConfirmModal.nextStatus === 'active'
                    ? 'Confirm Connection Activation'
                    : 'Confirm Connection Suspension'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setStatusConfirmModal(null)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
                aria-label="Close confirmation dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4 sm:p-5 space-y-3 text-sm text-slate-700 overflow-y-auto">
              <p>
                Are you sure you want to{' '}
                <strong
                  className={
                    statusConfirmModal.nextStatus === 'active'
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }
                >
                  {statusConfirmModal.nextStatus === 'active' ? 'ACTIVATE' : 'SUSPEND'}
                </strong>{' '}
                the broadband connection for{' '}
                <strong className="text-[#0A1E46]">{statusConfirmModal.customer.name}</strong>?
              </p>
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                <p>
                  <span className="text-slate-500">User ID:</span>{' '}
                  <strong className="font-mono text-[#0A1E46]">
                    {statusConfirmModal.customer.userId}
                  </strong>
                </p>
                <p>
                  <span className="text-slate-500">Current Plan:</span>{' '}
                  <strong>
                    {statusConfirmModal.customer.planName} ({statusConfirmModal.customer.speedMbps}{' '}
                    Mbps)
                  </strong>
                </p>
                <p>
                  <span className="text-slate-500">Mobile:</span>{' '}
                  <strong className="font-mono">{statusConfirmModal.customer.mobile}</strong>
                </p>
              </div>
            </div>
            <div className="border-t border-slate-200 bg-slate-50 px-4 sm:px-5 py-3 pb-safe flex flex-wrap items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setStatusConfirmModal(null)}
                className="min-h-[44px] sm:min-h-[38px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmConnectionStatusChange}
                className={`min-h-[44px] sm:min-h-[38px] rounded-lg px-4 py-2 text-xs font-bold text-white cursor-pointer ${
                  statusConfirmModal.nextStatus === 'active'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {statusConfirmModal.nextStatus === 'active'
                  ? 'Yes, Activate Connection'
                  : 'Yes, Suspend Connection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {pdfImportModalOpen && (
        <React.Suspense fallback={null}>
          <CustomerPdfImportModal
            isOpen={pdfImportModalOpen}
            existingCustomers={customers}
            onClose={() => setPdfImportModalOpen(false)}
            onImportRows={async (rows) => {
              const result: BulkCustomerImportResult = onBulkImportCustomers
                ? await onBulkImportCustomers(rows)
                : {
                    addedCount: 0,
                    updatedCount: 0,
                    skippedCount: rows.length,
                    firestoreSynced: false,
                    firestoreCount: 0,
                  };
              if (result.addedCount > 0 || result.updatedCount > 0) {
                logActivity({
                  category: 'action',
                  level: 'success',
                  eventType: 'operator_pdf_customer_import',
                  title: `Bulk Customer PDF Import (${result.addedCount} added, ${result.updatedCount} updated)`,
                  message: `Operator imported ${result.addedCount} new and updated ${result.updatedCount} existing customer records via Upload Customer PDF${result.firestoreSynced ? ` (synced ${result.firestoreCount} rows to Firestore)` : ''}.`,
                  userRole: 'operator',
                  page: 'ISP Admin Portal — Customers',
                });
              }
              return result;
            }}
          />
        </React.Suspense>
      )}
    </div>
  );
};
