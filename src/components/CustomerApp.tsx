import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  BellRing,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Gauge,
  HelpCircle,
  History,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  MessageSquarePlus,
  MoreVertical,
  Phone,
  QrCode,
  Receipt,
  RefreshCw,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Smartphone,
  User,
  Wifi,
  X,
} from 'lucide-react';
import {
  BROADBAND_PLANS,
  COMPANY_INFO,
  getTomorrowDateString,
} from '../data/ispData';
import {
  BillRecord,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintRecord,
  ComplaintStatus,
  ConnectionRequest,
  CustomerAccount,
  CustomerPaymentRecord,
} from '../types/isp';
import {
  buildBillWhatsAppShareUrl,
  downloadBookingReceiptFile,
  downloadInvoiceFile,
  formatINR,
  formatPaymentMethodLabel,
} from '../utils/invoiceDownload';
import { GoogleAccountProfile } from '../utils/paymentGateway';
import { verifyCustomerSessionWithPassword } from '../utils/customerAuth';
import { OneClickLogo, OneClickLogoIcon } from './OneClickLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { openAppPermissionsModal } from './AppPermissionsModal';
import { isValidUserIdFormat, validateUserIdInputChange } from '../utils/userIdValidation';
import { logActivity, setActivityLoggerPage } from '../utils/activityLogger';
import {
  detectIsAppMode,
  getNativeExternalLinkProps,
  NATIVE_BACK_BUTTON_EVENT,
  shareAppAndReferFriend,
  triggerHapticFeedback,
} from '../utils/nativeAppBridge';
import {
  autoCopyAndLogPaymentFill,
  buildOwnerDirectWhatsAppUrl,
  OWNER_WHATSAPP_NUMBER,
  submitPrePaymentLead,
} from '../utils/prePaymentLeads';
import { LiveClockBadge } from './LiveClockBadge';
import { BetweenInputsLottieBadge } from './BetweenInputsLottieBadge';
import { CustomerNotificationCenter } from './CustomerNotificationCenter';
import { ForgotCustomerUserIdModal } from './ForgotCustomerUserIdModal';
import { ZeroFeeUpiModal } from './ZeroFeeUpiModal';
import { trackFirebasePlanSelection } from '../firebase';
import {
  LiveFiberSpeedTestWidget,
  RedLosDiagnosticCard,
  ReferNeighborWhatsAppCard,
} from './CustomerDelightPack';
import {
  clearPhoneRecaptchaVerifier,
  PhoneOtpConfirmation,
} from '../utils/firebasePhoneOtp';
import {
  CustomerOtpChannel,
  dispatchDualCustomerOtp,
  verifyDualCustomerOtp,
} from '../utils/dualCustomerOtp';
import {
  fetchZeroFeeUpiPaymentsForCustomer,
  subscribeToUpiPaymentUpdates,
  ZeroFeeUpiPaymentRecord,
} from '../utils/upiGateway';
import { parseFlexibleDate } from '../utils/customerPlanHelpers';
import { useLiveBroadbandPlans } from '../utils/adminApi';
import {
  fetchFirestoreBookingsByQuery,
  FirestoreBookingRecord,
  insertFirestoreBooking,
} from '../firestoreDb';
import {
  readCachedCustomerHistory,
  saveCachedCustomerHistory,
  saveCachedCustomerProfile,
} from '../utils/customerSessionCache';
import {
  clearActionCooldown,
  DEFAULT_ACTION_COOLDOWN_SEC,
  getActionCooldownRemainingSec,
  startActionCooldown,
} from '../utils/rateLimiter';
import {
  sanitizeAddress,
  sanitizeEmail,
  sanitizeFreeText,
  sanitizeMobile10,
  sanitizeOtpCode,
  sanitizePersonName,
  sanitizeUserId,
} from '../utils/securitySanitizer';

export type AppTab =
  | 'overview'
  | 'plan'
  | 'renew'
  | 'bills'
  | 'history'
  | 'complaints';

interface CustomerAppProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  activeCustomerId: string;
  loggedInCustomerProfile?: CustomerAccount;
  onSelectCustomerId: (id: string) => void;
  onAuthenticatedSession?: (customer: CustomerAccount, authToken?: string) => void;
  customers: CustomerAccount[];
  bills: BillRecord[];
  complaints: ComplaintRecord[];
  connectionRequests: ConnectionRequest[];
  latestGeneratedBill?: BillRecord | null;
  getCustomerLastTwoBills: (customerId: string) => BillRecord[];
  getCustomerPaymentHistory: (customerId: string) => BillRecord[];
  getAccountPayments: (accountCustomerId: string) => CustomerPaymentRecord[];
  findCustomerByCredentials: (
    userIdInput: string,
    mobileInput: string,
    requireBoth?: boolean
  ) => { customer?: CustomerAccount; error?: string };
  lookupCustomerWithFirestore?: (
    userIdInput: string,
    mobileInput: string
  ) => Promise<{ customer?: CustomerAccount; error?: string; fromFirestore?: boolean }>;
  lookupCustomerBySmartInput?: (
    rawInput: string
  ) => Promise<{ customer?: CustomerAccount; error?: string; fromFirestore?: boolean }>;
  findCustomerByEmail?: (email: string) => CustomerAccount | undefined;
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
    }
  ) => CustomerAccount | null;
  onBackToWebsite: () => void;
  onStartPayBill: (bill: BillRecord) => void;
  onRenewPlan: (customerId: string, overridePlanId?: string, durationMonths?: number) => void;
  onViewInvoice: (bill: BillRecord) => void;
  onRegisterComplaint: (payload: {
    customerId: string;
    category: ComplaintCategory;
    priority: ComplaintPriority;
    preferredSlot: string;
    description: string;
  }) => ComplaintRecord | null;
  onUpdateComplaint: (
    complaintId: string,
    status: ComplaintStatus,
    note: string,
    author?: string,
    assignedEngineer?: string
  ) => void;
  onSignInWithGoogle: (
    profile: GoogleAccountProfile,
    prefill?: { name?: string; mobile?: string; area?: string; address?: string; planId?: string }
  ) => CustomerAccount;
  onRequestNewConnection?: () => void;
}

const COMPLAINT_CATEGORIES: ComplaintCategory[] = [
  'No Internet / Red LOS Light',
  'Slow Speed / High Latency',
  'Frequent Disconnection',
  'Wi-Fi Router Issue',
  'Billing & Invoice Query',
  'Connection Shifting',
];

const VISIT_SLOTS = [
  'Today, 11:00 AM – 1:00 PM',
  'Today, 2:00 PM – 4:00 PM',
  'Today, 4:00 PM – 6:00 PM',
  'Tomorrow, 10:00 AM – 12:00 PM',
];

const RENEWAL_VALIDITIES = [
  { months: 1, label: '1 Month', days: '30 Days' },
  { months: 6, label: '6 Months', days: '180 Days' },
  { months: 12, label: '12 Months', days: '360 Days' },
  { months: 24, label: '24 Months', days: '720 Days' },
] as const;

export const CustomerApp: React.FC<CustomerAppProps> = ({
  activeTab,
  onTabChange,
  activeCustomerId,
  loggedInCustomerProfile,
  onSelectCustomerId,
  onAuthenticatedSession,
  customers,
  bills,
  complaints,
  connectionRequests,
  latestGeneratedBill,
  getCustomerLastTwoBills,
  getCustomerPaymentHistory,
  getAccountPayments,
  findCustomerByCredentials,
  lookupCustomerWithFirestore,
  lookupCustomerBySmartInput,
  onUpdateCustomerContact,
  onBackToWebsite,
  onStartPayBill,
  onRenewPlan,
  onViewInvoice,
  onRegisterComplaint,
  onUpdateComplaint,
  onSignInWithGoogle,
  onRequestNewConnection,
}) => {
  const { broadbandPlans } = useLiveBroadbandPlans();
  const customer = activeCustomerId
    ? customers.find((c) => c.id === activeCustomerId) ||
      (loggedInCustomerProfile?.id === activeCustomerId ? loggedInCustomerProfile : undefined)
    : undefined;
  const tomorrowDateStr = getTomorrowDateString();

  // Mobile navigation drawer state & Share feedback
  const isAppMode = detectIsAppMode();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [appMoreMenuOpen, setAppMoreMenuOpen] = useState(false);
  const [notificationDrawerOpen, setNotificationDrawerOpen] = useState(false);
  const [unreadAlertsCount, setUnreadAlertsCount] = useState(0);
  const [shareFeedback, setShareFeedback] = useState('');

  const handleNativeShareApp = async () => {
    const referralCode = customer
      ? `ONECLICK-${customer.userId.replace('OC-', '')}`
      : undefined;
    const res = await shareAppAndReferFriend({
      referralCode,
      customerName: customer?.name,
    });
    if (res.ok) {
      setShareFeedback(
        res.method === 'clipboard'
          ? 'Referral message copied!'
          : 'Shared successfully!'
      );
      window.setTimeout(() => setShareFeedback(''), 2500);
    }
  };

  const handleSwitchTab = (nextTab: AppTab) => {
    triggerHapticFeedback(10);
    setMobileNavOpen(false);
    if (nextTab === activeTab) return;
    setActivityLoggerPage(`Customer App · ${nextTab}`);
    logActivity({
      category: 'navigation',
      level: 'info',
      eventType: 'customer_app_tab_switch',
      title: `Customer App Tab: ${nextTab}`,
      message: `Switched inside Customer App from "${activeTab}" to "${nextTab}".`,
      page: `Customer App · ${nextTab}`,
    });
    onTabChange(nextTab);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const customerBackStateRef = useRef({
    notificationDrawerOpen,
    mobileNavOpen,
    appMoreMenuOpen,
    activeTab,
  });
  customerBackStateRef.current = {
    notificationDrawerOpen,
    mobileNavOpen,
    appMoreMenuOpen,
    activeTab,
  };

  useEffect(() => {
    const onNativeBack = (e: Event) => {
      const snap = customerBackStateRef.current;
      if (snap.notificationDrawerOpen) {
        e.preventDefault();
        setNotificationDrawerOpen(false);
        return;
      }
      if (snap.mobileNavOpen) {
        e.preventDefault();
        setMobileNavOpen(false);
        return;
      }
      if (snap.appMoreMenuOpen) {
        e.preventDefault();
        setAppMoreMenuOpen(false);
        return;
      }
      if (snap.activeTab !== 'overview') {
        e.preventDefault();
        onTabChange('overview');
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
    };
    window.addEventListener(NATIVE_BACK_BUTTON_EVENT, onNativeBack);
    return () => {
      window.removeEventListener(NATIVE_BACK_BUTTON_EVENT, onNativeBack);
    };
  }, [onTabChange]);

  // Authentication state (Dual OTP Channel: User ID (Both) | Mobile OTP | Email OTP)
  const PORTAL_RECAPTCHA_ID = 'customer-login-recaptcha-portal';
  const [loginOtpChannel, setLoginOtpChannel] = useState<CustomerOtpChannel>('both');
  const [smartLoginInput, setSmartLoginInput] = useState('');
  const [inlineRegisterEmail, setInlineRegisterEmail] = useState('');
  const [needsInlineEmail, setNeedsInlineEmail] = useState(false);
  const [matchedLoginAccount, setMatchedLoginAccount] = useState<CustomerAccount | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendingOtp, setResendingOtp] = useState(false);
  const [resendCooldownSec, setResendCooldownSec] = useState<number>(() =>
    getActionCooldownRemainingSec('otp_customer')
  );
  const [msg91OtpBusy, setMsg91OtpBusy] = useState(false);
  const [msg91OtpSuccessNotice, setMsg91OtpSuccessNotice] = useState('');
  const [msg91OtpError, setMsg91OtpError] = useState('');
  const [loginLottieState, setLoginLottieState] = useState<'default' | 'scan' | 'error' | 'success'>('default');
  const [isLoginFieldFocused, setIsLoginFieldFocused] = useState(false);
  const [showForgotUserId, setShowForgotUserId] = useState(false);
  const [smsConfirmation, setSmsConfirmation] = useState<PhoneOtpConfirmation | null>(null);
  const [maskedMobile, setMaskedMobile] = useState<string | undefined>(undefined);
  const [challengeToken, setChallengeToken] = useState<string | undefined>(undefined);
  const [maskedEmail, setMaskedEmail] = useState<string | undefined>(undefined);
  const [pendingInlineEmail, setPendingInlineEmail] = useState<string | undefined>(undefined);

  useEffect(() => {
    return () => {
      clearPhoneRecaptchaVerifier();
    };
  }, []);

  // 30-second resend cooldown ticker
  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldownSec]);

  // Payment History filter & search
  const [historyStatusFilter, setHistoryStatusFilter] = useState<
    'all' | 'success' | 'pending_verification' | 'failed' | 'cancelled'
  >('all');
  const [historySearch, setHistorySearch] = useState('');

  // Zero-Fee UPI QR Payment Modal & live customer Firestore payments + bookings records (hydrated instantly from sessionStorage)
  const [zeroFeeUpiTarget, setZeroFeeUpiTarget] = useState<{
    planName: string;
    amount: number;
  } | null>(null);
  const [liveUpiPayments, setLiveUpiPayments] = useState<ZeroFeeUpiPaymentRecord[]>(() =>
    activeCustomerId ? readCachedCustomerHistory(activeCustomerId)?.upiPayments || [] : []
  );
  const [liveFirestoreBookings, setLiveFirestoreBookings] = useState<FirestoreBookingRecord[]>(() =>
    activeCustomerId ? readCachedCustomerHistory(activeCustomerId)?.firestoreBookings || [] : []
  );
  const [loadingLiveUpi, setLoadingLiveUpi] = useState(false);

  // Quick Support / Shifting Request inline form state (Overview tab -> saves to Firestore bookings + support queue)
  const [quickSupportOpen, setQuickSupportOpen] = useState(false);
  const [quickSupportCategory, setQuickSupportCategory] =
    useState<ComplaintCategory>('Connection Shifting');
  const [quickSupportMessage, setQuickSupportMessage] = useState('');
  const [quickSupportSubmitting, setQuickSupportSubmitting] = useState(false);
  const [quickSupportSuccess, setQuickSupportSuccess] = useState('');
  const [quickSupportError, setQuickSupportError] = useState('');
  const [quickSupportLottieState, setQuickSupportLottieState] = useState<'default' | 'scan' | 'error' | 'success'>('default');
  const [isQuickSupportFocused, setIsQuickSupportFocused] = useState(false);

  const refreshLiveUpiPayments = useCallback(
    async (silentIfCached = false) => {
      if (!customer) {
        setLiveUpiPayments([]);
        setLiveFirestoreBookings([]);
        setLoadingLiveUpi(false);
        return;
      }
      const cached = readCachedCustomerHistory(customer.id);
      const hasCachedData = Boolean(
        cached && (cached.upiPayments.length > 0 || cached.firestoreBookings.length > 0)
      );
      if (!silentIfCached || !hasCachedData) {
        setLoadingLiveUpi(true);
      }

      const cleanMob = (customer.mobile || '').replace(/\D/g, '').slice(-10);
      const [records, bookingsRes] = await Promise.all([
        fetchZeroFeeUpiPaymentsForCustomer({
          userId: customer.userId,
          userEmail: customer.email,
          mobile: cleanMob,
        }),
        cleanMob.length === 10
          ? fetchFirestoreBookingsByQuery(cleanMob)
          : Promise.resolve({ ok: true, source: 'localStorage' as const, records: [] }),
      ]);
      // Filter strictly to ONLY this customer's registered 10-digit mobile number
      const ownBookings = (bookingsRes.records || []).filter((b) => {
        const bMob = String(b.mobile || '').replace(/\D/g, '').slice(-10);
        return cleanMob.length === 10 && bMob === cleanMob;
      });
      setLiveUpiPayments(records);
      setLiveFirestoreBookings(ownBookings);
      saveCachedCustomerHistory(customer.id, records, ownBookings);
      setLoadingLiveUpi(false);
    },
    [customer?.id, customer?.userId, customer?.email, customer?.mobile]
  );

  // Hydrate immediately from sessionStorage (0ms) and refresh history in parallel ONCE per logged-in customer (no network delay on tab switches!)
  useEffect(() => {
    if (!customer) {
      setLiveUpiPayments([]);
      setLiveFirestoreBookings([]);
      return;
    }
    saveCachedCustomerProfile(customer);
    const cached = readCachedCustomerHistory(customer.id);
    if (cached) {
      setLiveUpiPayments(cached.upiPayments);
      setLiveFirestoreBookings(cached.firestoreBookings);
    }
    void refreshLiveUpiPayments(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer?.id]);

  // Real-time Firestore subscription for customer's live payment status updates
  useEffect(() => {
    if (!customer) return;
    const unsubscribe = subscribeToUpiPaymentUpdates({
      userEmail: customer.email || undefined,
      onPaymentChange: (incoming) => {
        setLiveUpiPayments((prev) => {
          const exists = prev.some(
            (item) =>
              item.id === incoming.id ||
              (item.orderId && item.orderId === incoming.orderId)
          );
          const next = exists
            ? prev.map((item) =>
                item.id === incoming.id ||
                (item.orderId && item.orderId === incoming.orderId)
                  ? incoming
                  : item
              )
            : [incoming, ...prev];
          saveCachedCustomerHistory(customer.id, next, liveFirestoreBookings);
          return next;
        });
      },
    });
    return () => {
      unsubscribe();
    };
  }, [customer?.id, customer?.email, liveFirestoreBookings]);

  // Inline Customer Contact/Address edit state
  const [editingContact, setEditingContact] = useState(false);
  const [editNameVal, setEditNameVal] = useState('');
  const [editAddrVal, setEditAddrVal] = useState('');
  const [editMobVal, setEditMobVal] = useState('');
  const [editEmailVal, setEditEmailVal] = useState('');
  const [contactSavedNotice, setContactSavedNotice] = useState('');

  // Bills search & Plan Renewal selector (exact 5 plans × 4 validities)
  const [billSearch, setBillSearch] = useState('');
  const [selectedPlanId, setSelectedPlanId] = useState<string>('current');
  const [selectedMonths, setSelectedMonths] = useState<number>(1);

  // Help & Support ticket form & filter
  const [cmpCategory, setCmpCategory] = useState<ComplaintCategory>(COMPLAINT_CATEGORIES[0]);
  const [cmpPriority, setCmpPriority] = useState<ComplaintPriority>('normal');
  const [cmpSlot, setCmpSlot] = useState(VISIT_SLOTS[0]);
  const [cmpDesc, setCmpDesc] = useState('');
  const [cmpContactMobile, setCmpContactMobile] = useState('');
  const [cmpWhatsapp, setCmpWhatsapp] = useState('');
  const [cmpLottieState, setCmpLottieState] = useState<'default' | 'scan' | 'error' | 'success'>('default');
  const [cmpLottieStatus, setCmpLottieStatus] = useState('');
  const [cmpSubmitting, setCmpSubmitting] = useState(false);
  const [isCmpFieldFocused, setIsCmpFieldFocused] = useState(false);
  const [cmpError, setCmpError] = useState('');
  const [createdTicket, setCreatedTicket] = useState<ComplaintRecord | null>(null);
  const [cmpFilter, setCmpFilter] = useState<'all' | ComplaintStatus>('all');
  const [followUpNotes, setFollowUpNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!customer) return;
    const clean = (customer.mobile || '').replace(/\D/g, '').slice(-10);
    setCmpContactMobile(clean);
    setCmpWhatsapp(clean);
  }, [customer?.id, customer?.mobile]);

  // Customer bills & payment records
  const customerBills = useMemo(
    () => (customer ? getCustomerLastTwoBills(customer.id) : []),
    [getCustomerLastTwoBills, customer]
  );

  const myStoredPayments = useMemo(
    () => (customer ? getAccountPayments(customer.id) : []),
    [getAccountPayments, customer]
  );

  const pendingPaymentsCount = useMemo(
    () => myStoredPayments.filter((p) => p.status === 'pending_verification').length,
    [myStoredPayments]
  );

  const successPaymentsCount = useMemo(
    () => myStoredPayments.filter((p) => !p.status || p.status === 'success').length,
    [myStoredPayments]
  );

  const failedPaymentsCount = useMemo(
    () => myStoredPayments.filter((p) => p.status === 'failed' || p.status === 'error').length,
    [myStoredPayments]
  );

  const cancelledPaymentsCount = useMemo(
    () => myStoredPayments.filter((p) => p.status === 'cancelled').length,
    [myStoredPayments]
  );

  const filteredPaymentHistory = useMemo(() => {
    return myStoredPayments.filter((entry) => {
      const normalizedStatus = entry.status || 'success';
      if (historyStatusFilter === 'failed') {
        if (normalizedStatus !== 'failed' && normalizedStatus !== 'error') return false;
      } else if (historyStatusFilter !== 'all' && normalizedStatus !== historyStatusFilter) {
        return false;
      }
      if (historySearch.trim()) {
        const q = historySearch.trim().toLowerCase();
        return (
          (entry.trackingNumber || '').toLowerCase().includes(q) ||
          (entry.utrNumber || '').toLowerCase().includes(q) ||
          (entry.paytmTxnId || '').toLowerCase().includes(q) ||
          (entry.paytmOrderId || '').toLowerCase().includes(q) ||
          (entry.transactionRef || '').toLowerCase().includes(q) ||
          (entry.planName || '').toLowerCase().includes(q) ||
          (entry.description || '').toLowerCase().includes(q) ||
          (entry.failureReason || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [myStoredPayments, historyStatusFilter, historySearch]);

  // Selected plan & authoritative price calculation for Renew Plan
  const activeBroadbandPlan = useMemo(() => {
    const fallbackPlan = broadbandPlans[1] || broadbandPlans[0] || BROADBAND_PLANS[1];
    if (!customer) return fallbackPlan;
    return (
      broadbandPlans.find((p) => p.speedMbps === customer.speedMbps) || fallbackPlan
    );
  }, [customer, broadbandPlans]);

  const renewalTargetPlan = useMemo(() => {
    if (selectedPlanId !== 'current') {
      return broadbandPlans.find((p) => p.id === selectedPlanId) || activeBroadbandPlan;
    }
    return activeBroadbandPlan;
  }, [selectedPlanId, activeBroadbandPlan, broadbandPlans]);

  const renewalTotalAmount = useMemo(() => {
    const matchedTenure = renewalTargetPlan.tenureRates.find((r) => r.months === selectedMonths);
    return matchedTenure ? matchedTenure.totalPrice : renewalTargetPlan.monthlyPrice * selectedMonths;
  }, [renewalTargetPlan, selectedMonths]);

  const renewalPreviewExpiry = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1 + selectedMonths * 30);
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }, [selectedMonths]);

  // Unpaid bills & pending amount
  const customerUnpaidBills = useMemo(
    () =>
      customer
        ? bills.filter(
            (b) =>
              !b.isExtraBill &&
              b.billType !== 'extra' &&
              b.customerId === customer.id &&
              b.status !== 'paid'
          )
        : [],
    [bills, customer]
  );

  const totalPendingDueAmount = useMemo(
    () => customerUnpaidBills.reduce((sum, b) => sum + b.totalAmount, 0),
    [customerUnpaidBills]
  );

  const currentDueBill = customerUnpaidBills[0] || customerBills.find((b) => b.status !== 'paid');
  const lastPaidRenewalBill = customerBills.find((b) => b.status === 'paid');

  const filteredBills = useMemo(() => {
    if (!billSearch.trim()) return customerBills;
    const q = billSearch.toLowerCase();
    return customerBills.filter(
      (bill) =>
        bill.invoiceNumber.toLowerCase().includes(q) ||
        bill.billingPeriod.toLowerCase().includes(q) ||
        bill.planName.toLowerCase().includes(q)
    );
  }, [customerBills, billSearch]);

  const customerComplaints = useMemo(
    () => (customer ? complaints.filter((c) => c.customerId === customer.id) : []),
    [complaints, customer]
  );

  const filteredComplaints = useMemo(() => {
    if (cmpFilter === 'all') return customerComplaints;
    return customerComplaints.filter((c) => c.status === cmpFilter);
  }, [customerComplaints, cmpFilter]);

  const openTicketsCount = customerComplaints.filter((c) => c.status !== 'resolved').length;

  const customerDaysRemaining = useMemo<number | null>(() => {
    if (!customer?.expiryDate) return null;
    const parsed = parseFlexibleDate(customer.expiryDate);
    if (!parsed) return null;
    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const expiryMidnight = new Date(
      parsed.getFullYear(),
      parsed.getMonth(),
      parsed.getDate()
    ).getTime();
    return Math.round((expiryMidnight - todayMidnight) / (1000 * 60 * 60 * 24));
  }, [customer?.expiryDate]);

  const maskRegisteredMobile = (mobile?: string): string => {
    const digits = String(mobile || '').replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) return 'Registered Mobile';
    return `+91 ${digits.slice(0, 2)}****${digits.slice(-4)}`;
  };

  const resetPortalOtpState = () => {
    setOtpSent(false);
    setOtpCode('');
    setMatchedLoginAccount(null);
    setSmsConfirmation(null);
    setMaskedMobile(undefined);
    setChallengeToken(undefined);
    setMaskedEmail(undefined);
    setPendingInlineEmail(undefined);
    setNeedsInlineEmail(false);
    setInlineRegisterEmail('');
    setMsg91OtpSuccessNotice('');
    setMsg91OtpError('');
    setLoginLottieState('default');
    clearPhoneRecaptchaVerifier();
  };

  // Step 1: Lookup customer in Firestore (`customers` & `bookings`) -> Dispatch Mobile SMS OTP and/or Email OTP
  const handleSmartWhatsAppOtpLogin = async (
    e?: React.FormEvent,
    overrideChannel?: CustomerOtpChannel,
    overrideInlineEmail?: string
  ) => {
    if (e) e.preventDefault();
    setMsg91OtpError('');
    setMsg91OtpSuccessNotice('');

    const activeChannel = overrideChannel || loginOtpChannel;
    const cooldownLeft = getActionCooldownRemainingSec('otp_customer');
    if (cooldownLeft > 0) {
      setResendCooldownSec(cooldownLeft);
      setMsg91OtpError(`Please wait ${cooldownLeft} seconds before requesting another OTP.`);
      return;
    }

    const trimmedRaw = smartLoginInput.trim();
    if (!trimmedRaw) {
      setLoginLottieState('error');
      setMsg91OtpError('Please enter your Customer User ID, 10-digit Mobile Number, or Email.');
      return;
    }

    const emailToRegister =
      overrideInlineEmail !== undefined
        ? overrideInlineEmail.trim()
        : needsInlineEmail
          ? inlineRegisterEmail.trim()
          : '';

    if (needsInlineEmail && !overrideChannel && (!emailToRegister || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailToRegister))) {
      setLoginLottieState('error');
      setMsg91OtpError('Please enter a valid email address below to receive a 6-digit OTP.');
      return;
    }

    setLoginLottieState('scan');
    setMsg91OtpBusy(true);

    try {
      let lookedUpCustomer: CustomerAccount | undefined = matchedLoginAccount || undefined;
      if (!lookedUpCustomer && lookupCustomerBySmartInput) {
        const lookupRes = await lookupCustomerBySmartInput(trimmedRaw);
        if (lookupRes.customer) {
          lookedUpCustomer = lookupRes.customer;
        } else if (lookupRes.fromFirestore) {
          setMsg91OtpBusy(false);
          setLoginLottieState('error');
          setMsg91OtpError(
            lookupRes.error ||
              'This User ID, Mobile Number, or Email is not registered with OneClick Internet. Please book a new connection or contact 7208749934.'
          );
          return;
        }
      }
      if (!lookedUpCustomer) {
        const digits = sanitizeMobile10(trimmedRaw);
        const localRes = findCustomerByCredentials(digits ? '' : trimmedRaw, digits, false);
        if (localRes.customer) {
          lookedUpCustomer = localRes.customer;
        }
      }

      const dispatchRes = await dispatchDualCustomerOtp({
        channel: activeChannel,
        rawInput: trimmedRaw,
        lookedUpCustomer,
        inlineRegisterEmail: emailToRegister || undefined,
        recaptchaContainerId: PORTAL_RECAPTCHA_ID,
      });

      setMsg91OtpBusy(false);

      if (!dispatchRes.ok) {
        if (typeof dispatchRes.retryAfterSeconds === 'number') {
          setResendCooldownSec(dispatchRes.retryAfterSeconds);
        }
        if (dispatchRes.account) {
          setMatchedLoginAccount(dispatchRes.account);
        }
        if (dispatchRes.needsInlineEmail) {
          setNeedsInlineEmail(true);
          if (dispatchRes.notice) setMsg91OtpSuccessNotice(dispatchRes.notice);
          if (dispatchRes.error) {
            setLoginLottieState('error');
            setMsg91OtpError(dispatchRes.error);
          }
          return;
        }
        setLoginLottieState('error');
        setMsg91OtpError(dispatchRes.error || 'Unable to send OTP right now.');
        return;
      }

      const cooldownSec = startActionCooldown('otp_customer', DEFAULT_ACTION_COOLDOWN_SEC);
      if (dispatchRes.account) setMatchedLoginAccount(dispatchRes.account);
      setSmsConfirmation(dispatchRes.smsConfirmation || null);
      setMaskedMobile(dispatchRes.maskedMobile);
      setChallengeToken(dispatchRes.emailChallengeToken);
      setMaskedEmail(dispatchRes.maskedEmail);
      setPendingInlineEmail(dispatchRes.pendingInlineEmail);
      setNeedsInlineEmail(false);
      setOtpSent(true);
      setOtpCode('');
      setLoginLottieState('scan');
      setResendCooldownSec(cooldownSec);
      setMsg91OtpSuccessNotice(dispatchRes.notice || 'A 6-digit OTP has been sent.');
    } catch (err) {
      setMsg91OtpBusy(false);
      setLoginLottieState('error');
      setMsg91OtpError(err instanceof Error ? err.message : 'Network error while sending OTP.');
    }
  };

  // Step 2: Verify inline 6-digit OTP (Mobile SMS OTP, Email OTP, or BOTH)
  const handleVerifyInlineOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!matchedLoginAccount || (!smsConfirmation && !challengeToken)) return;

    setMsg91OtpError('');
    const cleanOtp = sanitizeOtpCode(otpCode, 6);
    if (cleanOtp.length !== 6) {
      setLoginLottieState('error');
      setMsg91OtpError('Please enter the 6-digit OTP code.');
      return;
    }

    setLoginLottieState('scan');
    setVerifyingOtp(true);
    try {
      const verifyRes = await verifyDualCustomerOtp({
        otpInput: cleanOtp,
        account: matchedLoginAccount,
        smsConfirmation,
        emailChallengeToken: challengeToken,
        pendingInlineEmail,
      });

      setVerifyingOtp(false);

      if (!verifyRes.ok) {
        setLoginLottieState('error');
        setMsg91OtpError(verifyRes.error || 'Invalid 6-digit OTP. Please try again.');
        return;
      }

      const viaText = verifyRes.verifiedVia === 'mobile_sms' ? 'Mobile SMS OTP' : 'Email OTP';
      const finalCustomer: CustomerAccount = verifyRes.verifiedEmail
        ? { ...matchedLoginAccount, email: verifyRes.verifiedEmail }
        : matchedLoginAccount;

      setLoginLottieState('success');
      setMsg91OtpSuccessNotice(
        `${viaText} verified for ${finalCustomer.name}! Opening your Customer Dashboard...`
      );

      logActivity({
        category: 'auth',
        level: 'success',
        eventType:
          verifyRes.verifiedVia === 'mobile_sms'
            ? 'customer_sms_otp_login'
            : 'customer_email_otp_login',
        title: `${viaText} Verified: ${finalCustomer.name}`,
        message: `${finalCustomer.name} (${finalCustomer.userId}) signed into Customer Dashboard via ${viaText}.`,
        userRole: 'customer',
        customerId: finalCustomer.id,
        customerUserId: finalCustomer.userId,
        customerName: finalCustomer.name,
        page: `Customer App Login (${viaText})`,
      });

      window.setTimeout(() => {
        if (onAuthenticatedSession) {
          onAuthenticatedSession(finalCustomer, verifyRes.authToken);
        } else {
          onSelectCustomerId(finalCustomer.id);
        }

        setSmartLoginInput('');
        resetPortalOtpState();
        setResendCooldownSec(0);
        setEditingContact(false);
        setContactSavedNotice('');
      }, 1500);
    } catch (err) {
      setVerifyingOtp(false);
      setLoginLottieState('error');
      setMsg91OtpError(err instanceof Error ? err.message : 'Network error during OTP verification.');
    }
  };

  // Step 3: Resend 6-digit OTP on active channel(s)
  const handleResendInlineOtp = async () => {
    const cooldownLeft = getActionCooldownRemainingSec('otp_customer');
    if (cooldownLeft > 0) {
      setResendCooldownSec(cooldownLeft);
      return;
    }
    if (!smartLoginInput.trim() || resendCooldownSec > 0 || resendingOtp) return;
    setMsg91OtpError('');
    setResendingOtp(true);
    clearPhoneRecaptchaVerifier();

    try {
      const dispatchRes = await dispatchDualCustomerOtp({
        channel: loginOtpChannel,
        rawInput: smartLoginInput.trim(),
        lookedUpCustomer: matchedLoginAccount || undefined,
        inlineRegisterEmail: pendingInlineEmail || undefined,
        recaptchaContainerId: PORTAL_RECAPTCHA_ID,
      });

      setResendingOtp(false);

      if (!dispatchRes.ok) {
        if (typeof dispatchRes.retryAfterSeconds === 'number') {
          setResendCooldownSec(dispatchRes.retryAfterSeconds);
        }
        setMsg91OtpError(dispatchRes.error || 'Could not resend OTP right now.');
        return;
      }

      const sec = startActionCooldown('otp_customer', DEFAULT_ACTION_COOLDOWN_SEC);
      setResendCooldownSec(sec);
      setSmsConfirmation(dispatchRes.smsConfirmation || null);
      setMaskedMobile(dispatchRes.maskedMobile);
      setChallengeToken(dispatchRes.emailChallengeToken);
      setMaskedEmail(dispatchRes.maskedEmail);
      setOtpCode('');
      setMsg91OtpSuccessNotice(
        dispatchRes.maskedMobile && dispatchRes.maskedEmail
          ? `Fresh 6-digit OTP resent to Mobile (${dispatchRes.maskedMobile}) and Email (${dispatchRes.maskedEmail}).`
          : dispatchRes.maskedMobile
            ? `Fresh 6-digit SMS OTP resent to ${dispatchRes.maskedMobile}.`
            : `Fresh 6-digit Email OTP resent to ${dispatchRes.maskedEmail}.`
      );
    } catch (err) {
      setResendingOtp(false);
      setMsg91OtpError(err instanceof Error ? err.message : 'Network error while resending OTP.');
    }
  };

  const handleSignOut = () => {
    setMobileNavOpen(false);
    onSelectCustomerId('');
    setEditingContact(false);
    setContactSavedNotice('');
  };

  // Profile / Contact edit handlers
  const handleOpenContactEdit = () => {
    if (!customer) return;
    setEditNameVal(customer.name);
    setEditAddrVal(customer.address);
    setEditMobVal(customer.mobile);
    setEditEmailVal(customer.email || '');
    setContactSavedNotice('');
    setEditingContact(true);
  };

  const handleSaveContactEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    const cleanName = sanitizePersonName(editNameVal, 100);
    const cleanAddr = sanitizeAddress(editAddrVal, 240);
    const cleanEmail = sanitizeEmail(editEmailVal, 160);
    const digits = sanitizeMobile10(editMobVal);
    if (cleanName.length < 2 || cleanAddr.length < 5) return;
    onUpdateCustomerContact(customer.id, {
      name: cleanName,
      address: cleanAddr,
      mobile: digits.length >= 10 ? digits : customer.mobile,
      email: cleanEmail,
    });
    logActivity({
      category: 'action',
      level: 'success',
      eventType: 'customer_profile_updated',
      title: 'Customer Updated Profile Details',
      message: `${cleanName} (${customer.userId}) updated their contact / address details.`,
      customerId: customer.id,
      customerUserId: customer.userId,
      customerName: cleanName,
      customerMobile: digits.length >= 10 ? digits : customer.mobile,
    });
    setEditingContact(false);
    setContactSavedNotice('Profile and installation address updated.');
  };

  // Complaint submit & follow-up handlers
  const handleComplaintSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer || cmpSubmitting) return;
    setCmpError('');
    const cleanMob = sanitizeMobile10(cmpContactMobile || customer.mobile);
    const cleanWa = sanitizeMobile10(cmpWhatsapp);
    if (cleanMob.length !== 10) {
      setCmpLottieState('error');
      setCmpError('Please enter a valid 10-digit Contact Mobile Number.');
      return;
    }
    if (cmpWhatsapp.trim().length > 0 && cleanWa.length !== 10) {
      setCmpLottieState('error');
      setCmpError('Please enter a valid 10-digit WhatsApp Number.');
      return;
    }
    const cleanCmpDesc = sanitizeFreeText(cmpDesc, 500);
    if (cleanCmpDesc.length < 10) {
      const reason = 'Please describe the issue in at least 10 characters.';
      setCmpLottieState('error');
      setCmpError(reason);
      logActivity({
        category: 'action',
        level: 'warning',
        eventType: 'complaint_validation_failed',
        title: `Complaint Validation Error (${customer.name})`,
        message: `${customer.name} (${cleanMob}) tried submitting an incomplete complaint (${cmpCategory}).`,
        customerId: customer.id,
        customerUserId: customer.userId,
        customerName: customer.name,
        customerMobile: cleanMob,
        failureReason: reason,
        page: 'Customer App · complaints',
      });
      return;
    }

    setCmpSubmitting(true);
    setCmpLottieState('success');
    setCmpLottieStatus('Verified! Registering support ticket...');

    window.setTimeout(() => {
      setCmpSubmitting(false);
      setCmpLottieStatus('');
      const created = onRegisterComplaint({
        customerId: customer.id,
        category: cmpCategory,
        priority: cmpPriority,
        preferredSlot: cmpSlot,
        description: cleanCmpDesc,
      });
      if (created) {
        logActivity({
          category: 'action',
          level: 'success',
          eventType: 'complaint_submitted',
          title: `Complaint Submitted: ${created.ticketNumber} (${cmpCategory})`,
          message: `${customer.name} (${customer.userId} · ${cleanMob}${cleanWa ? ` · WA ${cleanWa}` : ''}) raised ticket ${created.ticketNumber} [${cmpPriority}]: ${cleanCmpDesc.slice(0, 120)}`,
          customerId: customer.id,
          customerUserId: customer.userId,
          customerName: customer.name,
          customerMobile: cleanMob,
          trackingNumber: created.ticketNumber,
          page: 'Customer App · complaints',
          metadata: {
            category: cmpCategory,
            priority: cmpPriority,
            preferredSlot: cmpSlot,
            ticketNumber: created.ticketNumber,
          },
        });
        void insertFirestoreBooking({
          customer_name: customer.name,
          mobile: cleanMob,
          address: customer.address || customer.city || 'Kalyan East, Maharashtra',
          pincode: (customer.city || '').match(/\d{6}/)?.[0] || '421306',
          plan_name: `[Support: ${cmpCategory}] ${cleanCmpDesc.slice(0, 95)}`,
          amount: 0,
          booking_type: 'complaint',
          transaction_id: created.ticketNumber,
          payment_status: 'OPEN',
        });
        setCreatedTicket(created);
        setCmpDesc('');
        setCmpPriority('normal');
      }
    }, 1500);
  };

  const handleQuickSupportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer || quickSupportSubmitting) return;
    setQuickSupportError('');
    setQuickSupportSuccess('');
    const cleanMsg = sanitizeFreeText(quickSupportMessage, 500);
    if (cleanMsg.length < 5) {
      setQuickSupportLottieState('error');
      setQuickSupportError('Please describe your Wi-Fi or shifting request briefly (at least 5 characters).');
      return;
    }

    setQuickSupportSubmitting(true);
    setQuickSupportLottieState('success');

    window.setTimeout(() => {
      setQuickSupportSubmitting(false);
      const created = onRegisterComplaint({
        customerId: customer.id,
        category: quickSupportCategory,
        priority: 'normal',
        preferredSlot: VISIT_SLOTS[0],
        description: cleanMsg,
      });
      const ticketId = created?.ticketNumber || `SUP-${Date.now().toString().slice(-6)}`;
      const bookingPayload = {
        customer_name: customer.name,
        mobile: customer.mobile,
        address: customer.address || customer.city || 'Kalyan East, Maharashtra',
        pincode: (customer.city || '').match(/\d{6}/)?.[0] || '421306',
        plan_name: `[${quickSupportCategory}] ${cleanMsg.slice(0, 100)}`,
        amount: 0,
        booking_type: 'complaint' as const,
        transaction_id: ticketId,
        payment_status: 'OPEN',
      };

      setLiveFirestoreBookings((prev) => [
        { ...bookingPayload, id: `local-${ticketId}`, created_at: new Date().toISOString() },
        ...prev,
      ]);
      setQuickSupportMessage('');
      setQuickSupportSuccess(
        `Request #${ticketId} (${quickSupportCategory}) submitted! Our OneClick engineer team has received it.`
      );

      void insertFirestoreBooking(bookingPayload).then(() => {
        void refreshLiveUpiPayments();
      });
      queueMicrotask(() => {
        logActivity({
          category: 'action',
          level: 'success',
          eventType: 'quick_support_shifting_submitted',
          title: `Support / Shifting Request: ${ticketId} (${quickSupportCategory})`,
          message: `${customer.name} (${customer.userId} · ${customer.mobile}) submitted quick request: ${cleanMsg.slice(0, 120)}`,
          customerId: customer.id,
          customerUserId: customer.userId,
          customerName: customer.name,
          customerMobile: customer.mobile,
          trackingNumber: ticketId,
          page: 'Customer Dashboard · Quick Support Form',
        });
      });
    }, 1500);
  };

  const handleAddFollowUp = (complaint: ComplaintRecord) => {
    if (!customer) return;
    const text = (followUpNotes[complaint.id] || '').trim();
    if (!text) return;
    onUpdateComplaint(complaint.id, complaint.status, text, customer.name);
    setFollowUpNotes((prev) => ({ ...prev, [complaint.id]: '' }));
  };

  // Strictly 6 Menu Options
  const navItems: {
    id: AppTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'overview', label: 'Account Overview', icon: LayoutDashboard },
    { id: 'plan', label: 'My Current Plan', icon: Wifi },
    { id: 'renew', label: 'Renew Plan', icon: RefreshCw },
    { id: 'bills', label: 'Bills & Invoices', icon: Receipt },
    { id: 'history', label: 'Payment History', icon: History },
    { id: 'complaints', label: 'Help & Support', icon: HelpCircle },
  ];

  const pageTitleMap: Record<AppTab, string> = {
    overview: 'Account Overview',
    plan: 'My Current Plan',
    renew: 'Renew Plan',
    bills: 'Bills & Invoices',
    history: 'Payment History',
    complaints: 'Help & Support',
  };

  const getPaymentTypeLabel = (type: CustomerPaymentRecord['paymentType']) => {
    switch (type) {
      case 'connection_booking':
        return 'New Connection';
      case 'iptv_plan':
        return 'One IPTV';
      case 'plan_upgrade':
        return 'Plan Upgrade';
      case 'plan_renewal':
        return 'Plan Renewal';
      default:
        return 'Bill Payment';
    }
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-[#07112B] border-r border-slate-800/90 text-white pt-safe pb-safe">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 sm:px-5 py-4 sm:py-5 border-b border-slate-800/80">
        <button
          type="button"
          onClick={onBackToWebsite}
          className="text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-md"
          aria-label="Return to OneClick Internet Website"
        >
          <OneClickLogo variant="dark" compact />
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden flex h-11 w-11 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/60 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Signed-In Subscriber Identity */}
      {customer && (
        <div className="px-4 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-3 rounded-2xl border border-slate-800/90 bg-[#0B1736]/90 p-3">
            {customer.photoUrl ? (
              <img
                src={customer.photoUrl}
                alt={customer.name}
                referrerPolicy="no-referrer"
                className="h-10 w-10 rounded-xl object-cover border border-cyan-500/35 shrink-0"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-sm font-bold text-white shadow-md shadow-orange-500/25 shrink-0">
                {(customer.name || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white truncate">{customer.name}</p>
              <p className="font-mono text-xs text-cyan-300/90 truncate">{customer.userId}</p>
            </div>
          </div>
        </div>
      )}

      {/* Strictly 6 Menu Options */}
      <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto" aria-label="Customer dashboard menu">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSwitchTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`w-full min-h-[46px] flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white font-semibold shadow-lg shadow-orange-500/20'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-cyan-400/80'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Quiet Footer Utilities + Share & PWA Install */}
      <div className="px-4 py-4 border-t border-slate-800/80 space-y-2">
        <button
          type="button"
          onClick={() => void handleNativeShareApp()}
          className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10 hover:bg-cyan-500/20 active:scale-95 px-3 py-2 text-xs font-semibold text-cyan-200 transition-all cursor-pointer"
        >
          <Share2 className="h-4 w-4 shrink-0 text-orange-400" />
          <span>{shareFeedback || 'Share App & Refer Friend'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            openAppPermissionsModal();
          }}
          className="w-full min-h-[44px] flex items-center gap-2.5 rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 hover:bg-[#10B981]/20 px-3.5 py-2 text-xs font-semibold text-emerald-200 transition-colors cursor-pointer"
        >
          <BellRing className="h-4 w-4 shrink-0 text-[#10B981]" />
          <span>App Permissions</span>
        </button>
        <PWAInstallButton variant="sidebar" />
        {customer && (
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full min-h-[46px] flex items-center gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        )}
        <button
          type="button"
          onClick={onBackToWebsite}
          className="w-full min-h-[46px] flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800/70 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>Back to Website</span>
        </button>
      </div>
    </div>
  );

  // Reusable Contact Edit Form (used cleanly inside Overview or My Current Plan)
  const renderContactEditForm = () => (
    <form
      onSubmit={handleSaveContactEdit}
      className="rounded-2xl border border-slate-700/70 bg-[#0F1C3F]/90 backdrop-blur-xl p-5 sm:p-6 space-y-4 shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <h3 className="font-display text-sm sm:text-base font-bold text-white">
          Update Contact &amp; Installation Address
        </h3>
        <button
          type="button"
          onClick={() => setEditingContact(false)}
          className="text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
        >
          Cancel
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label htmlFor="dash-edit-name" className="block text-xs font-semibold text-slate-300 mb-1.5">
            Full Name
          </label>
          <input
            id="dash-edit-name"
            type="text"
            value={editNameVal}
            onChange={(e) => setEditNameVal(e.target.value)}
            className="w-full min-h-[48px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 focus:outline-none"
            required
          />
        </div>
        <div>
          <label htmlFor="dash-edit-mob" className="block text-xs font-semibold text-slate-300 mb-1.5">
            Mobile Number
          </label>
          <input
            id="dash-edit-mob"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={editMobVal}
            onChange={(e) => setEditMobVal(e.target.value.replace(/\D/g, '').slice(0, 10))}
            placeholder="10-digit Mobile Number"
            className="w-full min-h-[48px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 font-mono text-[16px] sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="dash-edit-email" className="block text-xs font-semibold text-slate-300 mb-1.5">
            Email Address
          </label>
          <input
            id="dash-edit-email"
            type="email"
            value={editEmailVal}
            onChange={(e) => setEditEmailVal(e.target.value)}
            className="w-full min-h-[48px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 focus:outline-none"
          />
        </div>
      </div>
      <div>
        <label htmlFor="dash-edit-addr" className="block text-xs font-semibold text-slate-300 mb-1.5">
          Installation Address
        </label>
        <input
          id="dash-edit-addr"
          type="text"
          value={editAddrVal}
          onChange={(e) => setEditAddrVal(e.target.value)}
          placeholder="Flat / Building, Road, Locality"
          className="w-full min-h-[48px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 focus:outline-none"
          required
        />
      </div>
      <div className="flex items-center justify-end gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => setEditingContact(false)}
          className="min-h-[48px] rounded-xl border border-slate-700 bg-slate-900/70 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="min-h-[48px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-5 py-2 text-xs sm:text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition-all cursor-pointer"
        >
          <Save className="h-4 w-4" />
          <span>Save Changes</span>
        </button>
      </div>
    </form>
  );

  const logCustomerPayClick = (bill: BillRecord, sourceLabel: string) => {
    if (!customer) return;
    logActivity({
      category: 'payment',
      level: 'info',
      eventType: 'customer_pay_button_click',
      title: `Customer Clicked Pay: ${customer.name} · ${bill.invoiceNumber} (₹${bill.totalAmount})`,
      message: `${customer.name} (${customer.userId} · ${customer.mobile}) clicked "${sourceLabel}" for ${bill.planName} (₹${bill.totalAmount}).`,
      customerId: customer.id,
      customerUserId: customer.userId,
      customerName: customer.name,
      customerMobile: customer.mobile,
      locationArea: customer.address,
      planName: bill.planName,
      paymentAmount: bill.totalAmount,
      paymentStatus: 'started',
      paymentMethod: 'Paytm Checkout',
      page: `Customer App · ${sourceLabel}`,
      metadata: {
        invoiceNumber: bill.invoiceNumber,
        fullName: customer.name,
        mobile: customer.mobile,
        userId: customer.userId,
        address: customer.address,
        planName: bill.planName,
        amount: bill.totalAmount,
        sourceOption: sourceLabel,
      },
    });
  };

  const isExpiredStatus =
    customer &&
    (customer.connectionStatus === 'expired' ||
      (customerDaysRemaining !== null && customerDaysRemaining < 0));
  const isExpiringSoonStatus =
    customer &&
    !isExpiredStatus &&
    (customer.connectionStatus === 'expiring_soon' ||
      (customerDaysRemaining !== null && customerDaysRemaining <= 5));

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-[#060D1F] via-[#081229] to-[#0B1736] text-slate-100 flex flex-col lg:flex-row overflow-x-clip">
      {/* Desktop Left Sidebar (256px) — Deep Navy */}
      <aside className="hidden lg:block lg:w-64 lg:fixed lg:inset-y-0 z-30 no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Drawer (Exact same 6 Menu Options) */}
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex no-print" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-[#020617]/75 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[84vw] h-full shadow-2xl">
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-[100dvh] relative">
        {/* Ambient radial accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-0 right-0 h-80 w-80 rounded-full bg-cyan-500/8 blur-3xl -z-0"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none fixed bottom-0 left-64 h-80 w-80 rounded-full bg-orange-500/8 blur-3xl -z-0"
        />

        {/* Top Bar — Clean Single Row */}
        <header className="sticky top-0 z-20 pt-safe pl-safe pr-safe border-b border-slate-800/80 bg-[#060D1F]/90 backdrop-blur-xl no-print">
          <div className="mx-auto flex min-h-[58px] sm:h-16 max-w-6xl items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700/80 bg-[#0F1C3F]/80 text-slate-200 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer shrink-0"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-sm sm:text-lg font-bold text-white truncate">
                  {customer ? pageTitleMap[activeTab] : 'Customer Portal'}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:inline-flex shrink-0">
                <LiveClockBadge variant="dark-header" />
              </div>
              {customer && (
                <button
                  type="button"
                  onClick={() => setNotificationDrawerOpen(true)}
                  aria-label="Open Notification Center"
                  title="Service Alerts & Notification Center"
                  className="relative inline-flex h-11 w-11 sm:h-[42px] sm:w-[42px] items-center justify-center rounded-xl border border-slate-700/80 bg-[#0F1C3F]/80 text-slate-200 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer shrink-0"
                >
                  <Bell className="h-4 w-4 text-amber-300" />
                  {unreadAlertsCount > 0 && (
                    <span className="absolute -top-1 -right-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold text-white tabular-nums shadow">
                      {unreadAlertsCount}
                    </span>
                  )}
                </button>
              )}
              {customer ? (
                currentDueBill && totalPendingDueAmount > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      logCustomerPayClick(currentDueBill, 'Top Bar Pay Due');
                      onStartPayBill(currentDueBill);
                    }}
                    className="inline-flex min-h-[44px] sm:min-h-[42px] items-center gap-1.5 sm:gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-lg shadow-orange-500/20 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <CreditCard className="h-4 w-4 shrink-0" />
                    <span>Pay {formatINR(totalPendingDueAmount)}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSwitchTab('renew')}
                    className="inline-flex min-h-[44px] sm:min-h-[42px] items-center gap-1.5 sm:gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-lg shadow-orange-500/20 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                    <span>Renew Plan</span>
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={onBackToWebsite}
                  className="inline-flex min-h-[44px] sm:min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-700/80 bg-[#0F1C3F]/80 hover:bg-slate-800 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" />
                  <span>Website</span>
                </button>
              )}

              {/* Top 3-Dot Menu -> App Permissions */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAppMoreMenuOpen((prev) => !prev)}
                  aria-label="App options"
                  aria-haspopup="menu"
                  aria-expanded={appMoreMenuOpen}
                  title="App options"
                  className="inline-flex h-11 w-11 sm:h-[42px] sm:w-[42px] items-center justify-center rounded-xl border border-slate-700/80 bg-[#0F1C3F]/80 text-slate-200 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
                {appMoreMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setAppMoreMenuOpen(false)}
                    />
                    <div
                      role="menu"
                      aria-label="App options menu"
                      className="absolute right-0 mt-2 w-52 rounded-2xl border border-slate-700/80 bg-[#0B1736]/95 p-1.5 shadow-2xl backdrop-blur-xl z-50 space-y-1"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAppMoreMenuOpen(false);
                          openAppPermissionsModal();
                        }}
                        className="w-full min-h-[44px] flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-white hover:bg-[#10B981]/15 transition-colors cursor-pointer"
                      >
                        <BellRing className="h-4 w-4 text-[#10B981] shrink-0" />
                        <span>App Permissions</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAppMoreMenuOpen(false);
                          onBackToWebsite();
                        }}
                        className="w-full min-h-[44px] flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="h-4 w-4 text-cyan-400 shrink-0" />
                        <span>Back to Website</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Mobile Live Clock Strip (non-sticky so sticky header stays compact) */}
        <div className="sm:hidden border-b border-slate-800/80 bg-[#07112B]/90 px-3 py-1.5 pl-safe pr-safe flex items-center justify-between gap-2 no-print">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap">
            Live Server Time (IST)
          </span>
          <LiveClockBadge variant="dark-header" className="!py-0.5 !px-2 !text-[11px]" />
        </div>

        {/* Main Viewport Content */}
        <main
          className={`relative z-10 mx-auto w-full max-w-6xl flex-1 px-3 sm:px-6 lg:px-8 py-5 sm:py-8 ${
            customer ? 'pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] md:pb-8' : 'pb-safe'
          }`}
        >
          {/* AUTHENTICATION SCREEN — SINGLE SMART INPUT (USER ID OR MOBILE) + INLINE HEADLESS WHATSAPP OTP */}
          {!customer && (
            <div className="mx-auto max-w-md py-4 sm:py-10 relative">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 h-52 w-52 rounded-full bg-cyan-500/15 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-12 -left-12 h-52 w-52 rounded-full bg-orange-500/15 blur-3xl"
              />
              <div className="relative rounded-3xl border border-slate-700/60 bg-[#0F1C3F]/95 backdrop-blur-xl p-6 sm:p-8 space-y-6 shadow-[0_24px_80px_rgba(2,6,23,0.7)]">
                <div className="text-center space-y-2.5">
                  <div id={PORTAL_RECAPTCHA_ID} className="hidden" />
                  <div className="mx-auto flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-[#0A1328] border border-cyan-400/45 overflow-hidden shadow-md shadow-cyan-500/20">
                    <OneClickLogoIcon variant="dark" className="h-full w-full rounded-xl object-contain" />
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                    <span>OneClick Subscriber Portal</span>
                  </div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white tracking-tight">
                    Customer Login
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    Sign in securely with Mobile SMS OTP or Email OTP using your Customer User ID, Mobile, or Email.
                  </p>
                </div>

                {/* Dual OTP Channel Selector Pills */}
                <div
                  role="tablist"
                  aria-label="Customer OTP Verification Channel"
                  className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-700/80 bg-[#070E24] p-1.5"
                >
                  {(
                    [
                      { id: 'both', label: 'User ID (Both)' },
                      { id: 'mobile', label: 'Mobile OTP' },
                      { id: 'email', label: 'Email OTP' },
                    ] as const
                  ).map((tab) => {
                    const active = loginOtpChannel === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        disabled={msg91OtpBusy || verifyingOtp}
                        onClick={() => {
                          if (loginOtpChannel === tab.id) return;
                          setLoginOtpChannel(tab.id);
                          resetPortalOtpState();
                        }}
                        className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/25'
                            : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                        }`}
                      >
                        {tab.id === 'both' ? (
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                        ) : tab.id === 'mobile' ? (
                          <Smartphone className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Mail className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="truncate">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                <form
                  onSubmit={otpSent ? handleVerifyInlineOtp : (e) => handleSmartWhatsAppOtpLogin(e)}
                  className="space-y-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="portal-smart-identifier"
                        className="block text-xs sm:text-sm font-semibold text-slate-200"
                      >
                        {loginOtpChannel === 'mobile'
                          ? 'Mobile Number or Customer User ID'
                          : 'Customer User ID, Mobile, or Email'}
                      </label>
                      {(otpSent || needsInlineEmail) && (
                        <button
                          type="button"
                          onClick={() => {
                            resetPortalOtpState();
                            setResendCooldownSec(0);
                          }}
                          className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 hover:underline cursor-pointer shrink-0"
                        >
                          Change
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      {loginOtpChannel === 'mobile' ? (
                        <Smartphone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      ) : loginOtpChannel === 'email' ? (
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      ) : (
                        <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      )}
                      <input
                        id="portal-smart-identifier"
                        type="text"
                        value={smartLoginInput}
                        disabled={otpSent}
                        onFocus={() => setIsLoginFieldFocused(true)}
                        onBlur={() => setIsLoginFieldFocused(false)}
                        onChange={(e) => {
                          setSmartLoginInput(e.target.value);
                          setMsg91OtpError('');
                          setLoginLottieState('default');
                          setMsg91OtpSuccessNotice('');
                          setMatchedLoginAccount(null);
                          setNeedsInlineEmail(false);
                          setInlineRegisterEmail('');
                          setOtpSent(false);
                          setOtpCode('');
                        }}
                        placeholder={
                          loginOtpChannel === 'mobile'
                            ? 'Enter 10-Digit Mobile or User ID'
                            : 'Enter User ID, Mobile, or Email'
                        }
                        autoComplete="username"
                        className="w-full h-11 rounded-xl border border-slate-700/80 bg-[#070E24] disabled:opacity-70 pl-10 pr-3.5 font-mono text-[16px] text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 focus:outline-none transition-all"
                      />
                    </div>
                    <BetweenInputsLottieBadge
                      state={
                        loginLottieState === 'success'
                          ? 'success'
                          : loginLottieState === 'error' || Boolean(msg91OtpError)
                            ? 'error'
                            : msg91OtpBusy ||
                                verifyingOtp ||
                                isLoginFieldFocused ||
                                smartLoginInput.length > 0 ||
                                inlineRegisterEmail.length > 0 ||
                                otpCode.length > 0
                              ? 'scan'
                              : 'default'
                      }
                      statusText={
                        loginLottieState === 'success'
                          ? 'Verified! Opening dashboard...'
                          : verifyingOtp
                            ? 'Verifying OTP...'
                            : undefined
                      }
                    />
                    {!otpSent && !needsInlineEmail && (
                      <p className="mt-1 text-xs text-slate-400">
                        Example: <span className="font-mono text-slate-200">roshandemo</span> or{' '}
                        <span className="font-mono text-slate-200">7208749934</span>
                      </p>
                    )}
                  </div>

                  {needsInlineEmail && !otpSent && (
                    <div className="rounded-2xl border border-cyan-500/35 bg-cyan-500/10 p-4 space-y-3">
                      <div className="space-y-1">
                        <p className="text-xs sm:text-sm font-bold text-cyan-200 flex items-center gap-2">
                          <Mail className="h-4 w-4 text-cyan-400 shrink-0" />
                          <span>Add &amp; Verify Email for {matchedLoginAccount?.userId || smartLoginInput}</span>
                        </p>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          No email is stored on your account yet. Enter your email below to receive a
                          6-digit OTP and link it to your profile.
                        </p>
                      </div>
                      <input
                        id="portal-inline-register-email"
                        type="email"
                        value={inlineRegisterEmail}
                        autoFocus
                        onFocus={() => setIsLoginFieldFocused(true)}
                        onBlur={() => setIsLoginFieldFocused(false)}
                        onChange={(e) => {
                          setInlineRegisterEmail(e.target.value);
                          setMsg91OtpError('');
                          setLoginLottieState('default');
                        }}
                        placeholder="Enter your email (e.g. name@gmail.com)"
                        autoComplete="email"
                        className="w-full h-11 rounded-xl border border-cyan-500/40 bg-[#070E24] px-3.5 text-[15px] text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 focus:outline-none"
                      />
                      {matchedLoginAccount?.mobile &&
                        sanitizeMobile10(matchedLoginAccount.mobile).length === 10 && (
                          <button
                            type="button"
                            disabled={msg91OtpBusy}
                            onClick={() => {
                              setLoginOtpChannel('mobile');
                              setNeedsInlineEmail(false);
                              void handleSmartWhatsAppOtpLogin(undefined, 'mobile', '');
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-300 hover:text-orange-200 hover:underline cursor-pointer"
                          >
                            <Smartphone className="h-3.5 w-3.5" />
                            <span>Or verify instantly via Mobile SMS OTP instead →</span>
                          </button>
                        )}
                    </div>
                  )}

                  {matchedLoginAccount && msg91OtpSuccessNotice && !needsInlineEmail && (
                    <div
                      role="status"
                      className="rounded-2xl border border-emerald-500/35 bg-emerald-500/12 px-4 py-3 text-xs sm:text-sm text-emerald-200 space-y-1.5"
                    >
                      <div className="flex items-start gap-2 font-semibold">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                        <span>{msg91OtpSuccessNotice}</span>
                      </div>
                      <div className="pl-6 flex flex-wrap items-center gap-2 text-[11px]">
                        {maskedMobile && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-white">
                            <Smartphone className="h-3 w-3 text-emerald-300" />
                            <span>SMS: {maskedMobile}</span>
                          </span>
                        )}
                        {maskedEmail && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-2 py-0.5 font-mono text-white">
                            <Mail className="h-3 w-3 text-cyan-300" />
                            <span>Email: {maskedEmail}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* INLINE 6-DIGIT DUAL OTP BOX */}
                  {otpSent && matchedLoginAccount && (
                    <div className="rounded-2xl border border-cyan-500/30 bg-[#070E24]/90 p-4 space-y-3.5">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <label
                            htmlFor="portal-inline-dual-otp"
                            className="block text-xs sm:text-sm font-semibold text-white"
                          >
                            {maskedMobile && maskedEmail
                              ? 'Enter 6-Digit SMS or Email OTP'
                              : maskedMobile
                                ? 'Enter 6-Digit Mobile SMS OTP'
                                : 'Enter 6-Digit Email OTP'}
                          </label>
                        </div>
                        <input
                          id="portal-inline-dual-otp"
                          type="tel"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={6}
                          autoComplete="one-time-code"
                          autoFocus
                          value={otpCode}
                          onFocus={() => setIsLoginFieldFocused(true)}
                          onBlur={() => setIsLoginFieldFocused(false)}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                            setOtpCode(digits);
                            setMsg91OtpError('');
                            setLoginLottieState('default');
                          }}
                          placeholder="• • • • • •"
                          className="w-full min-h-[54px] rounded-xl border-2 border-slate-700 bg-[#0B1736] px-4 py-2.5 text-center font-mono text-2xl font-bold tracking-[0.45em] text-white placeholder:tracking-[0.25em] placeholder:text-slate-600 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 focus:outline-none tabular-nums transition-all"
                        />
                        <p className="mt-2 text-center text-xs text-slate-400">
                          {maskedMobile && maskedEmail ? (
                            <>
                              Verify using the 6-digit code sent to SMS (
                              <span className="font-mono font-semibold text-emerald-300">{maskedMobile}</span>
                              ) or Email (
                              <span className="font-mono font-semibold text-cyan-300">{maskedEmail}</span>).
                            </>
                          ) : maskedMobile ? (
                            <>
                              Check your SMS inbox on{' '}
                              <span className="font-mono font-semibold text-emerald-300">{maskedMobile}</span>{' '}
                              for your 6-digit OTP.
                            </>
                          ) : (
                            <>
                              Check your email on{' '}
                              <span className="font-mono font-semibold text-cyan-300">
                                {maskedEmail || 'registered email'}
                              </span>{' '}
                              for your 6-digit OTP.
                            </>
                          )}
                        </p>
                      </div>

                      <button
                        type="submit"
                        disabled={verifyingOtp || otpCode.length !== 6}
                        className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 active:scale-[0.99] disabled:opacity-50 px-4 py-3 text-sm sm:text-base font-bold text-white shadow-lg shadow-orange-500/25 transition-all cursor-pointer"
                      >
                        {verifyingOtp ? (
                          <>
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                            <span>Verifying...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            <span>Verify &amp; Login</span>
                          </>
                        )}
                      </button>

                      <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                        <span className="text-slate-400">Didn&apos;t receive OTP?</span>
                        <button
                          type="button"
                          disabled={resendCooldownSec > 0 || resendingOtp}
                          onClick={handleResendInlineOtp}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-2 font-semibold text-cyan-400 hover:text-cyan-300 hover:underline disabled:text-slate-500 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${resendingOtp ? 'animate-spin' : ''}`} />
                          <span>
                            {resendingOtp
                              ? 'Resending...'
                              : resendCooldownSec > 0
                                ? `Resend OTP (${resendCooldownSec}s)`
                                : 'Resend OTP'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {msg91OtpError && (
                    <div
                      role="alert"
                      className="rounded-2xl border border-rose-500/40 bg-rose-500/12 px-4 py-3 text-xs sm:text-sm font-medium text-rose-200 space-y-2"
                    >
                      <div className="flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                        <span className="break-words">{msg91OtpError}</span>
                      </div>
                      {msg91OtpError.includes('7208749934') && (
                        <div className="pl-6 flex flex-wrap items-center gap-3 pt-0.5">
                          <a
                            href="tel:7208749934"
                            className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-cyan-300 hover:underline"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            <span>Call 7208749934</span>
                          </a>
                          <button
                            type="button"
                            onClick={onBackToWebsite}
                            className="min-h-[44px] inline-flex items-center font-semibold text-orange-400 hover:underline cursor-pointer"
                          >
                            Book a New Connection →
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {!otpSent && (
                    <button
                      type="submit"
                      disabled={msg91OtpBusy || resendCooldownSec > 0}
                      className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 active:scale-[0.99] disabled:opacity-60 px-4 py-3 text-sm sm:text-base font-bold text-white shadow-lg shadow-orange-500/25 transition-all cursor-pointer whitespace-nowrap"
                    >
                      {msg91OtpBusy ? (
                        <>
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                          <span>Sending OTP...</span>
                        </>
                      ) : resendCooldownSec > 0 ? (
                        <>
                          <ShieldCheck className="h-4 w-4 shrink-0" />
                          <span>Wait {resendCooldownSec}s before next OTP</span>
                        </>
                      ) : (
                        <>
                          {loginOtpChannel === 'mobile' ? (
                            <Smartphone className="h-4 w-4 shrink-0" />
                          ) : loginOtpChannel === 'email' || needsInlineEmail ? (
                            <Mail className="h-4 w-4 shrink-0" />
                          ) : (
                            <ShieldCheck className="h-4 w-4 shrink-0" />
                          )}
                          <span>
                            {needsInlineEmail
                              ? 'Send Email OTP & Link Account'
                              : loginOtpChannel === 'mobile'
                                ? 'Send Mobile SMS OTP'
                                : loginOtpChannel === 'email'
                                  ? 'Send Email OTP'
                                  : 'Send Verification OTP'}
                          </span>
                        </>
                      )}
                    </button>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-0.5 text-xs sm:text-sm">
                    <span className="text-slate-400">Forgot your Customer User ID?</span>
                    <button
                      type="button"
                      onClick={() => setShowForgotUserId(true)}
                      className="min-h-[44px] inline-flex items-center px-1 font-semibold text-cyan-400 hover:text-cyan-300 hover:underline cursor-pointer shrink-0"
                    >
                      Find User ID
                    </button>
                  </div>
                </form>

                <div className="rounded-2xl border border-slate-800 bg-[#070E24]/80 px-4 py-3 text-[11px] text-slate-400 space-y-1">
                  <p className="flex items-center gap-2 font-semibold text-slate-200 text-xs">
                    <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span>Private Personal Dashboard</span>
                  </p>
                  <p className="pl-6 leading-relaxed">
                    Verify securely with Mobile SMS OTP (+91) or Email OTP. Your dashboard displays
                    strictly your own plan, expiry date, and payment history.
                  </p>
                </div>

                <ForgotCustomerUserIdModal
                  isOpen={showForgotUserId}
                  initialMobile={
                    !/[A-Za-z]/.test(smartLoginInput)
                      ? smartLoginInput.replace(/\D/g, '').slice(-10)
                      : ''
                  }
                  customers={customers}
                  onClose={() => setShowForgotUserId(false)}
                  onUseRecoveredUserId={(uid, mob) => {
                    setSmartLoginInput(uid || mob || '');
                    setMsg91OtpError('');
                    setMsg91OtpSuccessNotice('');
                    setMatchedLoginAccount(null);
                    setOtpSent(false);
                    setOtpCode('');
                    setResendCooldownSec(0);
                  }}
                />
              </div>
            </div>
          )}

          {/* LOGGED-IN DASHBOARD */}
          {customer && (
            <div className="space-y-6 sm:space-y-7">
              {/* VIP FIBER CONNECTION CARD — Compact Executive Dark Gradient */}
              <section aria-label="Fiber subscription hero summary">
                <div className="relative overflow-hidden rounded-2xl border border-slate-700/60 bg-gradient-to-br from-[#0F2352] via-[#132B63] to-[#0A1633] p-4 sm:p-5 shadow-xl">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-20 -right-20 h-48 w-48 rounded-full bg-cyan-400/12 blur-3xl"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-20 -left-12 h-44 w-44 rounded-full bg-orange-500/12 blur-3xl"
                  />

                  <div className="relative space-y-4">
                    {/* Top Row: Identity + Days Left Badge + Instant Renew CTA */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3.5">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-cyan-300 font-semibold">
                          <span className="inline-flex items-center gap-1">
                            <Wifi className="h-3.5 w-3.5 shrink-0" />
                            <span>{customer.speedMbps} Mbps · {customer.planName}</span>
                          </span>
                          <span className="text-slate-500" aria-hidden="true">·</span>
                          <span className="font-mono text-slate-300">
                            {customer.connectionType || 'FTTH'} Unlimited
                          </span>
                        </div>
                        <h2 className="font-display text-lg sm:text-xl font-bold text-white tracking-tight truncate">
                          {customer.name}
                        </h2>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-300">
                          <span className="inline-flex items-center gap-1 font-mono text-cyan-300 font-semibold">
                            <User className="h-3.5 w-3.5 shrink-0" />
                            {customer.userId}
                          </span>
                          <span className="text-slate-500" aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-200">
                            <Phone className="h-3.5 w-3.5 text-orange-400 shrink-0" />
                            {customer.mobile ? `+91 ${customer.mobile}` : 'Mobile not added'}
                          </span>
                        </div>
                      </div>

                      {/* Days Left Badge & Instant Renew via UPI */}
                      <div className="flex flex-wrap sm:flex-col items-center sm:items-end justify-between gap-2.5 shrink-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold tabular-nums ${
                              isExpiredStatus
                                ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                                : isExpiringSoonStatus
                                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                                  : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {customerDaysRemaining === null
                                ? isExpiredStatus
                                  ? 'Expired'
                                  : isExpiringSoonStatus
                                    ? 'Expiring Soon'
                                    : 'Active'
                                : customerDaysRemaining < 0
                                  ? `Expired (${Math.abs(customerDaysRemaining)}d ago)`
                                  : customerDaysRemaining === 0
                                    ? 'Expires Today'
                                    : `${customerDaysRemaining} ${customerDaysRemaining === 1 ? 'Day' : 'Days'} Left`}
                            </span>
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setZeroFeeUpiTarget({
                              planName: `${customer.planName} (${customer.speedMbps} Mbps · 1 Month Renewal)`,
                              amount: currentDueBill?.totalAmount || customer.monthlyTariff || 499,
                            })
                          }
                          className="inline-flex h-10 sm:h-10 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-4 text-xs sm:text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition-all whitespace-nowrap cursor-pointer"
                        >
                          <QrCode className="h-4 w-4 shrink-0" />
                          <span>Instant Renew via UPI</span>
                        </button>
                      </div>
                    </div>

                    {/* Compact Metric Strip inside Hero Card */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-3 border-t border-white/10">
                      <div className="rounded-xl border border-slate-700/50 bg-[#060D1F]/60 px-3.5 py-2.5">
                        <p className="text-[11px] font-medium text-slate-400">Current Plan</p>
                        <p className="mt-0.5 font-mono text-base sm:text-lg font-semibold text-cyan-300 tabular-nums">
                          {customer.speedMbps} Mbps
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">{customer.planName}</p>
                      </div>
                      <div className="rounded-xl border border-slate-700/50 bg-[#060D1F]/60 px-3.5 py-2.5">
                        <p className="text-[11px] font-medium text-slate-400">Monthly Tariff</p>
                        <p className="mt-0.5 font-mono text-base sm:text-lg font-semibold text-white tabular-nums">
                          {formatINR(customer.monthlyTariff)}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {customer.planValidityDays || 30} Days Cycle
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-700/50 bg-[#060D1F]/60 px-3.5 py-2.5">
                        <p className="text-[11px] font-medium text-slate-400">Expiry Date</p>
                        <p className="mt-0.5 font-mono text-base sm:text-lg font-semibold text-white tabular-nums">
                          {customer.expiryDate}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          Acc: {customer.accountNumber}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-700/50 bg-[#060D1F]/60 px-3.5 py-2.5 flex flex-col justify-between">
                        <div>
                          <p className="text-[11px] font-medium text-slate-400">Pending Dues</p>
                          <p
                            className={`mt-0.5 font-mono text-base sm:text-lg font-semibold tabular-nums ${
                              totalPendingDueAmount > 0 ? 'text-orange-400' : 'text-emerald-400'
                            }`}
                          >
                            {formatINR(totalPendingDueAmount)}
                          </p>
                        </div>
                        {totalPendingDueAmount > 0 && currentDueBill ? (
                          <button
                            type="button"
                            onClick={() => {
                              logCustomerPayClick(currentDueBill, 'Overview KPI Pay Now');
                              onStartPayBill(currentDueBill);
                            }}
                            className="mt-0.5 text-left text-[11px] font-bold text-orange-400 hover:text-orange-300 hover:underline cursor-pointer"
                          >
                            Pay Now →
                          </button>
                        ) : (
                          <p className="text-[11px] text-emerald-300/90">All bills settled</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* 1. ACCOUNT OVERVIEW */}
              {activeTab === 'overview' && (
                <div className="space-y-5">
                  <CustomerNotificationCenter
                    customer={customer}
                    mode="inline"
                    onUnreadCountChange={setUnreadAlertsCount}
                  />
                  {/* HELPFUL CUSTOMER TOOLS — Compact 4-Tile Action Grid */}
                  <section aria-label="Helpful customer tools" className="space-y-3.5">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      <a
                        href="https://fast.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group min-h-[72px] rounded-2xl border border-cyan-500/35 bg-[#0F1C3F] hover:border-cyan-400/70 hover:bg-[#13234E] p-3.5 text-left transition-all flex flex-col justify-between gap-2 shadow-md"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-500/35 bg-cyan-500/15 text-cyan-300">
                            <Gauge className="h-4 w-4" />
                          </span>
                          <ExternalLink className="h-3.5 w-3.5 text-slate-400 group-hover:text-cyan-300 transition-colors" />
                        </div>
                        <div>
                          <p className="font-display text-xs sm:text-sm font-semibold text-white group-hover:text-cyan-200 transition-colors">
                            Check Internet Speed
                          </p>
                          <p className="text-[11px] text-slate-400">Live test on Fast.com</p>
                        </div>
                      </a>

                      <button
                        type="button"
                        onClick={() => {
                          setQuickSupportOpen((prev) => !prev);
                          setQuickSupportError('');
                        }}
                        aria-expanded={quickSupportOpen}
                        className={`group min-h-[72px] rounded-2xl border p-3.5 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 shadow-md ${
                          quickSupportOpen
                            ? 'border-orange-500/60 bg-orange-500/15'
                            : 'border-slate-700/60 bg-[#0F1C3F] hover:border-orange-400/60 hover:bg-[#13234E]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-orange-500/35 bg-orange-500/15 text-orange-300">
                            <HelpCircle className="h-4 w-4" />
                          </span>
                          {openTicketsCount > 0 && (
                            <span className="text-[11px] font-semibold text-amber-300 tabular-nums">
                              {openTicketsCount} Open
                            </span>
                          )}
                        </div>
                        <div>
                          <p className="font-display text-xs sm:text-sm font-semibold text-white group-hover:text-orange-200 transition-colors">
                            Raise Support / Shifting
                          </p>
                          <p className="text-[11px] text-slate-400">Quick engineer request</p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (customerBills[0]) {
                            downloadInvoiceFile(customerBills[0], customer);
                          } else {
                            handleSwitchTab('bills');
                          }
                        }}
                        className="group min-h-[72px] rounded-2xl border border-slate-700/60 bg-[#0F1C3F] hover:border-emerald-400/60 hover:bg-[#13234E] p-3.5 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 shadow-md"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
                            <Download className="h-4 w-4" />
                          </span>
                          <span className="text-[11px] font-semibold text-emerald-300">PDF</span>
                        </div>
                        <div>
                          <p className="font-display text-xs sm:text-sm font-semibold text-white group-hover:text-emerald-200 transition-colors">
                            Download GST Invoice
                          </p>
                          <p className="text-[11px] text-slate-400">Latest billing receipt</p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="group min-h-[72px] rounded-2xl border border-rose-500/30 bg-[#0F1C3F] hover:border-rose-400/60 hover:bg-rose-950/35 active:scale-95 p-3.5 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 shadow-md"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/15 text-rose-300">
                            <LogOut className="h-4 w-4" />
                          </span>
                          <span className="text-[11px] font-semibold text-rose-300">Exit</span>
                        </div>
                        <div>
                          <p className="font-display text-xs sm:text-sm font-semibold text-white group-hover:text-rose-200 transition-colors">
                            Logout
                          </p>
                          <p className="text-[11px] text-slate-400">End session safely</p>
                        </div>
                      </button>
                    </div>

                    {/* One-Tap Native Share App & Refer Friend Card */}
                    <button
                      type="button"
                      onClick={() => void handleNativeShareApp()}
                      className="w-full rounded-2xl border border-cyan-500/35 bg-gradient-to-r from-[#0F2352]/90 via-[#13295E]/90 to-[#0B1736]/95 hover:border-orange-400/60 active:scale-[0.98] px-4 py-3 text-left transition-all shadow-md flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-orange-500/40 bg-gradient-to-br from-orange-500/20 to-cyan-500/20 text-orange-400 shrink-0">
                          <Share2 className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="font-display text-xs sm:text-sm font-bold text-white truncate">
                            {shareFeedback || 'Share App & Refer Friend'}
                          </p>
                          <p className="text-[11px] text-slate-300 truncate">
                            Code <span className="font-mono font-semibold text-cyan-300">ONECLICK-{customer.userId.replace('OC-', '')}</span> · Get 1 Month Free Internet
                          </p>
                        </div>
                      </div>
                      <span className="rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm shrink-0">
                        Share
                      </span>
                    </button>

                    {/* Quick Inline Raise Support / Shifting Request Form (Saves directly to Firestore bookings) */}
                    {quickSupportOpen && (
                      <form
                        onSubmit={handleQuickSupportSubmit}
                        className="rounded-2xl border border-orange-500/35 bg-[#0F1C3F] p-4 sm:p-5 space-y-3.5 shadow-xl"
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-slate-700/60 pb-3">
                          <div>
                            <h3 className="font-display text-base sm:text-lg font-semibold text-white">
                              Raise Support / Shifting Request
                            </h3>
                            <p className="text-xs text-slate-400">
                              Sent directly to OneClick Internet operators for immediate engineer assignment.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setQuickSupportOpen(false)}
                            aria-label="Close quick support form"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-[#070E24] text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer shrink-0"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label
                              htmlFor="quick-support-category"
                              className="block text-xs font-semibold text-slate-300 mb-1.5"
                            >
                              Request Type
                            </label>
                            <select
                              id="quick-support-category"
                              value={quickSupportCategory}
                              onChange={(e) =>
                                setQuickSupportCategory(e.target.value as ComplaintCategory)
                              }
                              className="w-full h-11 rounded-xl border border-slate-700/80 bg-[#070E24] px-3 text-[16px] text-white focus:border-cyan-400 focus:outline-none"
                            >
                              {COMPLAINT_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label
                              htmlFor="quick-support-message"
                              className="block text-xs font-semibold text-slate-300 mb-1.5"
                            >
                              Issue / New Shifting Address
                            </label>
                            <input
                              id="quick-support-message"
                              type="text"
                              value={quickSupportMessage}
                              onFocus={() => setIsQuickSupportFocused(true)}
                              onBlur={() => setIsQuickSupportFocused(false)}
                              onChange={(e) => {
                                setQuickSupportMessage(e.target.value);
                                setQuickSupportError('');
                                setQuickSupportLottieState('default');
                              }}
                              placeholder="e.g. Shift Wi-Fi to Flat 304 or Red light blinking"
                              className="w-full h-11 rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 text-[16px] text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                              required
                            />
                          </div>
                        </div>

                        <BetweenInputsLottieBadge
                          state={
                            quickSupportLottieState === 'success'
                              ? 'success'
                              : quickSupportLottieState === 'error' || Boolean(quickSupportError)
                                ? 'error'
                                : isQuickSupportFocused || quickSupportMessage.length > 0
                                  ? 'scan'
                                  : 'default'
                          }
                          statusText={
                            quickSupportLottieState === 'success'
                              ? 'Verified! Submitting request...'
                              : undefined
                          }
                        />

                        {quickSupportError && (
                          <p role="alert" className="text-xs font-semibold text-rose-300">
                            {quickSupportError}
                          </p>
                        )}
                        {quickSupportSuccess && (
                          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-200">
                            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                            <span>{quickSupportSuccess}</span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleSwitchTab('complaints')}
                            className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 hover:underline cursor-pointer"
                          >
                            View all my tickets ({customerComplaints.length}) →
                          </button>
                          <button
                            type="submit"
                            disabled={quickSupportSubmitting}
                            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 disabled:opacity-60 px-5 text-xs sm:text-sm font-bold text-white shadow-lg shadow-orange-500/20 cursor-pointer"
                          >
                            <MessageSquarePlus className="h-4 w-4" />
                            <span>{quickSupportSubmitting ? 'Submitting...' : 'Submit Request'}</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </section>

                  {/* Compact Installation Address & Edit Profile Strip */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-700/60 bg-[#0F1C3F] px-4 sm:px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-slate-400">
                        Installation Address
                      </p>
                      <p className="mt-0.5 text-xs sm:text-sm text-slate-200 leading-snug">
                        {customer.address
                          ? `${customer.address}, ${customer.city}`
                          : customer.city}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleOpenContactEdit}
                        className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#070E24] hover:bg-slate-800 px-3.5 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                        <span>Edit Profile</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSwitchTab('renew')}
                        className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-4 text-xs font-bold text-white shadow-md shadow-orange-500/20 transition-all whitespace-nowrap cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                        <span>All Renewal Plans</span>
                      </button>
                    </div>
                  </div>

                  {contactSavedNotice && (
                    <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/12 px-4 py-3 text-xs font-medium text-emerald-200">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>{contactSavedNotice}</span>
                    </div>
                  )}

                  {editingContact && renderContactEditForm()}

                  {/* Newly Generated Bill Notice (if paid in this session) */}
                  {latestGeneratedBill && latestGeneratedBill.customerId === customer.id && (
                    <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/12 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold text-emerald-300">
                          Latest Payment Receipt Generated
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-white">
                          Invoice <span className="font-mono text-cyan-300">{latestGeneratedBill.invoiceNumber}</span> ·{' '}
                          <span className="font-mono">{formatINR(latestGeneratedBill.totalAmount)}</span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onViewInvoice(latestGeneratedBill)}
                          className="min-h-[44px] rounded-xl border border-slate-600 bg-[#070E24] hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
                        >
                          View Invoice
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadInvoiceFile(latestGeneratedBill, customer)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-bold text-slate-950 transition-colors cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Clean Two-Column Overview */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Left: Latest Bill & Account Details */}
                    <div className="lg:col-span-7 rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/85 backdrop-blur-md p-5 sm:p-6 space-y-5 shadow-xl">
                      <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
                        <h3 className="font-display text-base font-bold text-white">
                          Latest Bill &amp; Statement
                        </h3>
                        <button
                          type="button"
                          onClick={() => handleSwitchTab('bills')}
                          className="text-xs font-semibold text-orange-400 hover:text-orange-300 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          View All Bills →
                        </button>
                      </div>

                      {customerBills[0] ? (
                        <div className="space-y-4">
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <p className="font-mono text-xs text-cyan-300 tabular-nums">
                                {customerBills[0].invoiceNumber}
                              </p>
                              <p className="mt-1 text-sm sm:text-base font-bold text-white">
                                {customerBills[0].planName} · {customerBills[0].speedMbps} Mbps
                              </p>
                              <p className="mt-0.5 text-xs text-slate-400">
                                {customerBills[0].planValidity || '1 Month (30 Days)'} · Expiry{' '}
                                <span className="font-mono text-slate-200">
                                  {customerBills[0].planExpiryDate || customerBills[0].dueDate}
                                </span>
                              </p>
                            </div>
                            <div className="sm:text-right">
                              <p className="font-mono text-2xl font-bold text-white tabular-nums">
                                {formatINR(customerBills[0].totalAmount)}
                              </p>
                              <p
                                className={`mt-1 text-xs font-semibold ${
                                  customerBills[0].status === 'paid'
                                    ? 'text-emerald-400'
                                    : customerBills[0].status === 'overdue'
                                      ? 'text-rose-400'
                                      : 'text-amber-300'
                                }`}
                              >
                                {customerBills[0].status === 'paid'
                                  ? `Paid on ${customerBills[0].paidDate}`
                                  : customerBills[0].status === 'overdue'
                                    ? 'Overdue'
                                    : `Due ${customerBills[0].dueDate}`}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 pt-1">
                            {customerBills[0].status !== 'paid' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  logCustomerPayClick(customerBills[0], 'Overview Latest Bill Paytm');
                                  onStartPayBill(customerBills[0]);
                                }}
                                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-4 py-2 text-xs font-bold text-white shadow-md shadow-orange-500/20 transition-all whitespace-nowrap cursor-pointer"
                              >
                                <CreditCard className="h-3.5 w-3.5" />
                                <span>Pay via Paytm</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSwitchTab('renew')}
                                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-4 py-2 text-xs font-bold text-white shadow-md shadow-orange-500/20 transition-all whitespace-nowrap cursor-pointer"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                <span>Renew Plan</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onViewInvoice(customerBills[0])}
                              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#070E24] hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <FileText className="h-3.5 w-3.5 text-cyan-400" />
                              <span>View Invoice</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadInvoiceFile(customerBills[0], customer)}
                              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#070E24] hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5 text-emerald-400" />
                              <span>Download</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-slate-400">No bills issued yet for this account.</p>
                      )}

                      {/* Compact Installation Details */}
                      <div className="border-t border-slate-800 pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                        <div className="rounded-xl border border-slate-800 bg-[#070E24]/70 p-3">
                          <p className="text-slate-400">Account Number</p>
                          <p className="mt-0.5 font-mono font-semibold text-cyan-300">
                            {customer.accountNumber}
                          </p>
                        </div>
                        <div className="rounded-xl border border-slate-800 bg-[#070E24]/70 p-3">
                          <p className="text-slate-400">ONT / Router Device</p>
                          <p className="mt-0.5 font-medium text-slate-200 truncate">
                            {customer.routerModel || 'High-Speed Fiber ONT Router'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Right: Recent Payments & Support Status */}
                    <div className="lg:col-span-5 rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/85 backdrop-blur-md p-5 sm:p-6 space-y-5 shadow-xl">
                      <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
                        <h3 className="font-display text-base font-bold text-white">
                          Recent Payments
                        </h3>
                        <button
                          type="button"
                          onClick={() => handleSwitchTab('history')}
                          className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Full History →
                        </button>
                      </div>

                      {myStoredPayments.length === 0 ? (
                        <p className="text-xs text-slate-400 py-2">
                          No Paytm or online payment transactions recorded yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-800/80">
                          {myStoredPayments.slice(0, 3).map((entry) => {
                            const isPending = entry.status === 'pending_verification';
                            const isCancelled = entry.status === 'cancelled';
                            const isFailed = entry.status === 'failed' || entry.status === 'error';
                            return (
                              <div
                                key={`ov-${entry.id}`}
                                className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-white truncate">
                                    {entry.description}
                                  </p>
                                  <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                                    {entry.txnDate || entry.paidAt} ·{' '}
                                    <span
                                      className={
                                        isPending
                                          ? 'font-semibold text-amber-300'
                                          : isCancelled
                                            ? 'font-semibold text-slate-400'
                                            : isFailed
                                              ? 'font-semibold text-rose-400'
                                              : 'font-semibold text-emerald-400'
                                      }
                                    >
                                      {isPending
                                        ? 'PENDING'
                                        : isCancelled
                                          ? 'CANCELLED'
                                          : isFailed
                                            ? 'FAILED'
                                            : 'SUCCESS'}
                                    </span>
                                  </p>
                                </div>
                                <span
                                  className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                                    isFailed || isCancelled
                                      ? 'text-slate-500 line-through'
                                      : isPending
                                        ? 'text-amber-300'
                                        : 'text-white'
                                  }`}
                                >
                                  {formatINR(entry.amount)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="border-t border-slate-800 pt-4 flex items-center justify-between gap-3">
                        <div className="text-xs text-slate-300">
                          <p className="font-semibold text-white">Help &amp; Support</p>
                          <p className="mt-0.5 text-slate-400">
                            {openTicketsCount === 0
                              ? 'No open support tickets'
                              : `${openTicketsCount} active support ${
                                  openTicketsCount === 1 ? 'ticket' : 'tickets'
                                }`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSwitchTab('complaints')}
                          className="min-h-[40px] rounded-xl border border-slate-700 bg-[#070E24] hover:bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-cyan-300 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Get Help
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Customer Delight Pack: Refer a Neighbor (1 Month FREE) + Built-in Live Fiber Speed Test */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                    <ReferNeighborWhatsAppCard loggedInCustomer={customer} />
                    <LiveFiberSpeedTestWidget
                      variant="dark"
                      planSpeedMbps={customer.speedMbps}
                    />
                  </div>
                </div>
              )}

              {/* 2. MY CURRENT PLAN */}
              {activeTab === 'plan' && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/85 backdrop-blur-md p-5 sm:p-8 space-y-6 shadow-xl">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
                      <div className="space-y-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                          Current Broadband Subscription
                        </p>
                        <h2 className="font-display text-2xl font-bold text-white">
                          {customer.planName} · {customer.speedMbps} Mbps
                        </h2>
                        <p className="text-sm text-slate-300">
                          Truly Unlimited Fiber Data · {customer.connectionType || 'FTTH'} Connection
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSwitchTab('renew')}
                          className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition-all whitespace-nowrap cursor-pointer"
                        >
                          <RefreshCw className="h-4 w-4" />
                          <span>Renew or Upgrade Plan</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                      <div className="rounded-xl border border-slate-800 bg-[#070E24]/75 p-4">
                        <p className="text-xs text-slate-400">Speed Tier</p>
                        <p className="mt-1 font-mono font-bold text-cyan-300 tabular-nums">
                          {customer.speedMbps} Mbps Download / Upload
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-[#070E24]/75 p-4">
                        <p className="text-xs text-slate-400">Base Monthly Tariff</p>
                        <p className="mt-1 font-mono font-bold text-white tabular-nums">
                          {formatINR(customer.monthlyTariff)} / month
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-[#070E24]/75 p-4">
                        <p className="text-xs text-slate-400">Connection Status</p>
                        <p
                          className={`mt-1 font-bold ${
                            customer.connectionStatus === 'expired'
                              ? 'text-rose-400'
                              : customer.connectionStatus === 'expiring_soon'
                                ? 'text-amber-300'
                                : 'text-emerald-400'
                          }`}
                        >
                          {customer.connectionStatus === 'expired'
                            ? 'Expired'
                            : customer.connectionStatus === 'expiring_soon'
                              ? 'Expiring Soon'
                              : 'Active'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-[#070E24]/75 p-4">
                        <p className="text-xs text-slate-400">Plan Start Date</p>
                        <p className="mt-1 font-mono font-semibold text-slate-100 tabular-nums">
                          {customer.planStartDate}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-[#070E24]/75 p-4">
                        <p className="text-xs text-slate-400">Plan Expiry Date</p>
                        <p className="mt-1 font-mono font-bold text-white tabular-nums">
                          {customer.expiryDate} ({customer.planValidityDays || 30} Days)
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-[#070E24]/75 p-4">
                        <p className="text-xs text-slate-400">ONT / Router Device</p>
                        <p className="mt-1 font-semibold text-slate-100">
                          {customer.routerModel || 'High-Speed Fiber ONT Router'}
                        </p>
                      </div>
                      {customer.staticIp && (
                        <div className="rounded-xl border border-slate-800 bg-[#070E24]/75 p-4">
                          <p className="text-xs text-slate-400">Static IP</p>
                          <p className="mt-1 font-mono font-semibold text-cyan-300">
                            {customer.staticIp}
                          </p>
                        </div>
                      )}
                      <div className="sm:col-span-2 rounded-xl border border-slate-800 bg-[#070E24]/75 p-4">
                        <p className="text-xs text-slate-400">Installation Address</p>
                        <p className="mt-1 font-medium text-slate-100">
                          {customer.address
                            ? `${customer.address}, ${customer.city}`
                            : `Not added (${customer.city})`}
                        </p>
                      </div>
                    </div>

                    <div className="border-t border-slate-800 pt-5 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={handleOpenContactEdit}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#070E24] hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5 text-cyan-400" />
                        <span>Update Installation Address</span>
                      </button>
                      {onRequestNewConnection && (
                        <button
                          type="button"
                          onClick={onRequestNewConnection}
                          className="text-xs font-semibold text-cyan-400 hover:text-orange-400 transition-colors cursor-pointer"
                        >
                          Need a second connection? Book New Connection →
                        </button>
                      )}
                    </div>
                  </div>

                  {contactSavedNotice && (
                    <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/12 px-4 py-3 text-xs font-medium text-emerald-200">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>{contactSavedNotice}</span>
                    </div>
                  )}

                  {editingContact && renderContactEditForm()}
                </div>
              )}

              {/* 3. RENEW PLAN */}
              {activeTab === 'renew' && (
                <div className="space-y-6">
                  {/* Validity Selector */}
                  <div className="rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/85 backdrop-blur-md p-5 sm:p-6 space-y-5 shadow-xl">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                          Choose Validity &amp; Fiber Speed
                        </h2>
                        <p className="mt-0.5 text-xs sm:text-sm text-slate-400">
                          Renew your current plan or switch speed. Pay via Zero-Fee UPI or Paytm.
                        </p>
                      </div>

                      {/* Segmented Validity Tabs */}
                      <div
                        className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-700/80 bg-[#070E24] p-1 self-start sm:self-auto"
                        role="group"
                        aria-label="Select plan validity"
                      >
                        {RENEWAL_VALIDITIES.map((val) => {
                          const isSelected = selectedMonths === val.months;
                          return (
                            <button
                              key={val.months}
                              type="button"
                              onClick={() => setSelectedMonths(val.months)}
                              className={`min-h-[38px] rounded-lg px-3.5 py-2 text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                                isSelected
                                  ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/20'
                                  : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              {val.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Exact Fiber Speed Plans */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
                      {broadbandPlans.map((plan) => {
                        const rate =
                          plan.tenureRates.find((r) => r.months === selectedMonths) ||
                          plan.tenureRates[0];
                        const isCurrentUserSpeed = plan.speedMbps === customer.speedMbps;
                        const isSelected = renewalTargetPlan.id === plan.id;

                        return (
                          <button
                            key={plan.id}
                            type="button"
                            onClick={() => {
                              setSelectedPlanId(plan.id);
                              trackFirebasePlanSelection({
                                planId: plan.id,
                                planName: plan.name,
                                speedMbps: plan.speedMbps,
                                priceInr: rate.totalPrice,
                                billingCycle: rate.label,
                                source: 'customer_dashboard_renew',
                              });
                            }}
                            className={`text-left rounded-2xl border p-4 transition-all duration-150 cursor-pointer flex flex-col justify-between gap-3 ${
                              isSelected
                                ? 'border-orange-500 bg-gradient-to-br from-orange-500/20 via-[#132452] to-[#0B1736] ring-1 ring-orange-400 shadow-lg shadow-orange-500/15'
                                : 'border-slate-700/80 bg-[#070E24]/85 hover:border-cyan-400/50 hover:-translate-y-0.5'
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 font-mono text-base font-bold text-white tabular-nums">
                                  <Gauge className="h-4 w-4 text-orange-400" />
                                  {plan.speedMbps} Mbps
                                </span>
                                {isSelected && (
                                  <CheckCircle2 className="h-4 w-4 text-orange-400 shrink-0" />
                                )}
                              </div>
                              <p className="text-xs text-slate-400">
                                {isCurrentUserSpeed ? 'Your current speed' : plan.audience}
                              </p>
                            </div>

                            <div className="pt-2.5 border-t border-slate-800">
                              <p className="font-mono text-xl font-bold text-cyan-300 tabular-nums">
                                {formatINR(rate.totalPrice)}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                                {rate.label} · ₹{rate.monthlyPrice}/mo
                                {rate.savePercent ? ` · Save ${rate.savePercent}%` : ''}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Checkout Summary Bar */}
                  <div className="rounded-3xl border border-cyan-500/35 bg-gradient-to-br from-[#0F2352] via-[#132B63] to-[#0A1633] p-5 sm:p-6 text-white flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-2xl">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                        Selected Renewal Summary
                      </p>
                      <h3 className="font-display text-xl font-bold text-white">
                        {renewalTargetPlan.speedMbps} Mbps Fiber · {selectedMonths}{' '}
                        {selectedMonths === 1 ? 'Month' : 'Months'}
                      </h3>
                      <p className="text-xs text-slate-300 tabular-nums">
                        Starts {tomorrowDateStr} · New Expiry {renewalPreviewExpiry}
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
                      <div className="sm:text-right">
                        <p className="text-xs text-slate-300">Total Payable</p>
                        <p className="font-mono text-2xl font-bold text-white tabular-nums">
                          {formatINR(renewalTotalAmount)}
                        </p>
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <a
                          href={buildOwnerDirectWhatsAppUrl({
                            flowTitle: 'Fiber Plan Renewal Request',
                            fullName: customer.name,
                            mobile: customer.mobile,
                            userId: customer.userId,
                            areaOrAddress: `${customer.address}${customer.city ? `, ${customer.city}` : ''}`,
                            planName: `${renewalTargetPlan.speedMbps} Mbps Fiber`,
                            durationLabel: `${selectedMonths} ${selectedMonths === 1 ? 'Month' : 'Months'}`,
                            amount: renewalTotalAmount,
                            sourceLabel: 'Customer Portal — Renew Plan',
                            notes: `Starts ${tomorrowDateStr}, Expiry ${renewalPreviewExpiry}`,
                          })}
                          {...getNativeExternalLinkProps(isAppMode)}
                          onClick={() =>
                            logActivity({
                              category: 'action',
                              level: 'success',
                              eventType: 'whatsapp_owner_shared',
                              title: `Renewal Plan Shared on Owner WhatsApp: ${customer.name}`,
                              message: `${customer.name} (${customer.userId}) shared ${renewalTargetPlan.speedMbps} Mbps (${selectedMonths} Months · ₹${renewalTotalAmount}) directly to Owner WhatsApp (+${OWNER_WHATSAPP_NUMBER}).`,
                              customerId: customer.id,
                              customerUserId: customer.userId,
                              customerName: customer.name,
                              customerMobile: customer.mobile,
                              planName: `${renewalTargetPlan.speedMbps} Mbps · ${selectedMonths} Months`,
                              paymentAmount: renewalTotalAmount,
                              paymentMethod: 'WhatsApp to Owner',
                              page: 'Customer App · renew',
                            })
                          }
                          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs sm:text-sm font-bold text-white transition-colors whitespace-nowrap"
                        >
                          <MessageCircle className="h-4 w-4 shrink-0" />
                          <span>Owner WhatsApp</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            const planLabel = `${renewalTargetPlan.speedMbps} Mbps Fiber · ${selectedMonths} ${selectedMonths === 1 ? 'Month' : 'Months'} (${renewalPreviewExpiry})`;
                            submitPrePaymentLead({
                              leadType: 'plan_renew',
                              fullName: customer.name,
                              mobile: customer.mobile,
                              userId: customer.userId,
                              planId: renewalTargetPlan.id,
                              planName: planLabel,
                              speedMbps: renewalTargetPlan.speedMbps,
                              durationLabel: `${selectedMonths} ${selectedMonths === 1 ? 'Month' : 'Months'}`,
                              amount: renewalTotalAmount,
                              paytmUrl: '/api/phonepe-pay',
                              sourceLabel: 'Customer App — Renew Plan',
                            });
                            autoCopyAndLogPaymentFill({
                              flowTitle: 'Broadband Plan / Renewal Request',
                              fullName: customer.name,
                              mobile: customer.mobile,
                              userId: customer.userId,
                              areaOrAddress: `${customer.address}${customer.city ? `, ${customer.city}` : ''}`,
                              planName: planLabel,
                              durationLabel: `${selectedMonths} ${selectedMonths === 1 ? 'Month' : 'Months'}`,
                              amount: renewalTotalAmount,
                              sourceLabel: 'Customer App — Renew Plan',
                              eventSource: 'Customer App Renew Plan Submit',
                            });
                            logActivity({
                              category: 'action',
                              level: 'info',
                              eventType: 'customer_renew_plan_click',
                              title: `Clicked Renew Plan: ${renewalTargetPlan.speedMbps} Mbps (${selectedMonths} Months)`,
                              message: `${customer.name} (${customer.userId}) clicked Pay Online via PhonePe for ${renewalTargetPlan.name} (${selectedMonths} Months · ₹${renewalTotalAmount}).`,
                              customerId: customer.id,
                              customerUserId: customer.userId,
                              customerName: customer.name,
                              customerMobile: customer.mobile,
                              locationArea: customer.address,
                              planName: `${renewalTargetPlan.speedMbps} Mbps · ${selectedMonths} Month${selectedMonths > 1 ? 's' : ''}`,
                              paymentAmount: renewalTotalAmount,
                              page: 'Customer App · renew',
                            });
                            onRenewPlan(
                              customer.id,
                              selectedPlanId === 'current' ? undefined : renewalTargetPlan.id,
                              selectedMonths
                            );
                          }}
                          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition-all whitespace-nowrap cursor-pointer"
                        >
                          <CreditCard className="h-4 w-4" />
                          <span>Pay via Paytm</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setZeroFeeUpiTarget({
                              planName: `${renewalTargetPlan.speedMbps} Mbps · ${selectedMonths} Month${selectedMonths > 1 ? 's' : ''}`,
                              amount: renewalTotalAmount,
                            })
                          }
                          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-400/50 bg-cyan-500/15 hover:bg-cyan-500/25 px-5 py-2.5 text-sm font-bold text-cyan-200 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <QrCode className="h-4 w-4" />
                          <span>Zero-Fee UPI (QR)</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 4. BILLS & INVOICES */}
              {activeTab === 'bills' && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                        Bills &amp; Invoices
                      </h2>
                      <p className="mt-0.5 text-xs sm:text-sm text-slate-400">
                        View statements, download GST invoices, or pay pending bills securely.
                      </p>
                    </div>
                    <div className="relative w-full sm:w-72 shrink-0">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={billSearch}
                        onChange={(e) => setBillSearch(e.target.value)}
                        placeholder="Search invoice or plan..."
                        className="w-full min-h-[48px] rounded-xl border border-slate-700/80 bg-[#070E24] py-2.5 pl-10 pr-3.5 text-[16px] sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Bills Table / Mobile Cards */}
                  <div className="rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/85 backdrop-blur-md overflow-hidden shadow-xl">
                    {filteredBills.length === 0 ? (
                      <div className="p-10 text-center space-y-2">
                        <p className="font-display text-sm font-bold text-white">
                          No invoices found
                        </p>
                        <p className="text-xs text-slate-400">
                          {billSearch
                            ? 'Try clearing your search query.'
                            : 'Your broadband bills and invoices will appear here.'}
                        </p>
                      </div>
                    ) : (
                      <>
                        {/* Mobile Responsive Dark-Glass Cards (320px - 767px) */}
                        <div className="md:hidden divide-y divide-slate-800/80">
                          {filteredBills.map((bill) => (
                            <div key={bill.id} className="p-4 space-y-3">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="font-mono text-xs font-bold text-cyan-300 truncate">
                                    {bill.invoiceNumber}
                                  </p>
                                  <p className="mt-0.5 text-sm font-bold text-white">
                                    {bill.planName} · {bill.speedMbps} Mbps
                                  </p>
                                  <p className="text-xs text-slate-400">
                                    {bill.planValidity || '1 Month (30 Days)'} · Exp:{' '}
                                    <span className="font-mono text-slate-200">{bill.planExpiryDate || bill.dueDate}</span>
                                  </p>
                                </div>
                                <div className="text-right shrink-0">
                                  <p className="font-mono text-sm font-bold text-white tabular-nums">
                                    {formatINR(bill.totalAmount)}
                                  </p>
                                  <span
                                    className={`inline-block mt-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                      bill.status === 'paid'
                                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                        : bill.status === 'overdue'
                                          ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                                          : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                    }`}
                                  >
                                    {bill.status === 'paid'
                                      ? 'Paid'
                                      : bill.status === 'overdue'
                                        ? 'Overdue'
                                        : 'Pending'}
                                  </span>
                                </div>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                {bill.status !== 'paid' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setZeroFeeUpiTarget({
                                          planName: `${bill.planName} (${bill.invoiceNumber})`,
                                          amount: bill.totalAmount,
                                        })
                                      }
                                      className="col-span-2 min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-3 py-2 text-xs font-bold text-white shadow-md shadow-orange-500/20 transition-all cursor-pointer"
                                    >
                                      <QrCode className="h-3.5 w-3.5" />
                                      <span>Pay Now (Zero-Fee UPI)</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        logCustomerPayClick(bill, 'Mobile Bills Card Pay Now');
                                        onStartPayBill(bill);
                                      }}
                                      className="col-span-2 min-h-[44px] rounded-xl border border-slate-700 bg-[#070E24] hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
                                    >
                                      Pay via Paytm / Card
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onViewInvoice(bill)}
                                  className="min-h-[44px] rounded-xl border border-slate-700 bg-[#070E24] hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
                                >
                                  View Invoice
                                </button>
                                <button
                                  type="button"
                                  onClick={() => downloadInvoiceFile(bill, customer)}
                                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#070E24] hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-cyan-300 transition-colors cursor-pointer"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span>Download</span>
                                </button>
                                <a
                                  href={buildBillWhatsAppShareUrl(bill, customer)}
                                  {...getNativeExternalLinkProps(isAppMode)}
                                  className="col-span-2 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 hover:bg-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-300 transition-colors"
                                >
                                  <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                                  <span>Share Invoice on WhatsApp</span>
                                </a>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Tablet & Desktop Dark Table */}
                        <div className="hidden md:block overflow-x-auto scroll-touch-x">
                          <table className="w-full text-left border-collapse text-sm">
                            <thead>
                              <tr className="border-b border-slate-800 bg-[#09132E] text-xs font-semibold uppercase tracking-wider text-slate-400">
                                <th className="py-3.5 px-4">Invoice No.</th>
                                <th className="py-3.5 px-4">Plan &amp; Validity</th>
                                <th className="py-3.5 px-4">Expiry Date</th>
                                <th className="py-3.5 px-4">Status</th>
                                <th className="py-3.5 px-4 text-right">Amount</th>
                                <th className="py-3.5 px-4 text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                              {filteredBills.map((bill) => (
                                <tr key={bill.id} className="hover:bg-slate-800/35 transition-colors">
                                  <td className="py-3.5 px-4 font-mono text-xs font-bold text-cyan-300 tabular-nums whitespace-nowrap">
                                    {bill.invoiceNumber}
                                  </td>
                                  <td className="py-3.5 px-4">
                                    <p className="font-semibold text-white whitespace-nowrap">
                                      {bill.planName} · {bill.speedMbps} Mbps
                                    </p>
                                    <p className="text-xs text-slate-400">
                                      {bill.planValidity || '1 Month (30 Days)'}
                                    </p>
                                  </td>
                                  <td className="py-3.5 px-4 font-mono text-xs text-slate-300 tabular-nums whitespace-nowrap">
                                    {bill.planExpiryDate || bill.dueDate}
                                  </td>
                                  <td className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">
                                    <span
                                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                        bill.status === 'paid'
                                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                          : bill.status === 'overdue'
                                            ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                                            : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                      }`}
                                    >
                                      {bill.status === 'paid'
                                        ? 'Paid'
                                        : bill.status === 'overdue'
                                          ? 'Overdue'
                                          : 'Pending'}
                                    </span>
                                  </td>
                                  <td className="py-3.5 px-4 text-right font-mono font-bold text-white tabular-nums whitespace-nowrap">
                                    {formatINR(bill.totalAmount)}
                                  </td>
                                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-2">
                                      {bill.status !== 'paid' && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setZeroFeeUpiTarget({
                                                planName: `${bill.planName} (${bill.invoiceNumber})`,
                                                amount: bill.totalAmount,
                                              })
                                            }
                                            className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-3 py-1.5 text-xs font-bold text-white transition-all cursor-pointer"
                                          >
                                            <QrCode className="h-3.5 w-3.5" />
                                            <span>Pay Now (UPI)</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              logCustomerPayClick(bill, 'Desktop Bills Table Pay Now');
                                              onStartPayBill(bill);
                                            }}
                                            className="rounded-lg border border-slate-700 bg-[#070E24] hover:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
                                          >
                                            Paytm
                                          </button>
                                        </>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => onViewInvoice(bill)}
                                        className="rounded-lg border border-slate-700 bg-[#070E24] hover:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                                      >
                                        View
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => downloadInvoiceFile(bill, customer)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#070E24] hover:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-cyan-300 transition-colors cursor-pointer"
                                        title="Download Invoice"
                                      >
                                        <Download className="h-3.5 w-3.5" />
                                        <span>Download</span>
                                      </button>
                                      <a
                                        href={buildBillWhatsAppShareUrl(bill, customer)}
                                        {...getNativeExternalLinkProps(isAppMode)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition-colors"
                                        title="Share Invoice on WhatsApp"
                                      >
                                        <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                                        <span className="hidden lg:inline">WhatsApp</span>
                                      </a>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>

                  {lastPaidRenewalBill && (
                    <div className="rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/85 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-slate-300">
                        <span className="font-semibold text-white">Last Paid Receipt:</span>{' '}
                        <span className="font-mono text-cyan-300">{lastPaidRenewalBill.invoiceNumber}</span> ·{' '}
                        <span className="font-mono font-bold text-white tabular-nums">
                          {formatINR(lastPaidRenewalBill.totalAmount)}
                        </span>{' '}
                        on <span className="font-mono text-slate-300">{lastPaidRenewalBill.paidDate}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadInvoiceFile(lastPaidRenewalBill, customer)}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-4 py-2 text-xs font-bold text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download Last Receipt</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 5. PAYMENT HISTORY */}
              {activeTab === 'history' && (
                <div className="space-y-5">
                  {/* Live Firestore Bookings & Renewals (Filtered Strictly by Own Mobile) */}
                  {liveFirestoreBookings.length > 0 && (
                    <div className="rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/85 backdrop-blur-md overflow-hidden shadow-xl">
                      <div className="border-b border-slate-800 bg-[#09132E] px-4 py-3.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-sm font-bold text-white">
                            Bookings &amp; Renewal Orders ({liveFirestoreBookings.length})
                          </h3>
                          <p className="text-[11px] text-slate-400">
                            Synced strictly for your registered mobile (+91 {customer.mobile}).
                          </p>
                        </div>
                      </div>
                      <div className="divide-y divide-slate-800/80">
                        {liveFirestoreBookings.map((b, idx) => (
                          <div
                            key={`sb-book-${b.id ?? b.transaction_id ?? idx}`}
                            className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-white truncate">
                                {b.plan_name}
                              </p>
                              <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                                Ref: {b.transaction_id} · {b.booking_type.replace(/_/g, ' ')}
                                {b.created_at
                                  ? ` · ${new Date(b.created_at).toLocaleDateString('en-IN')}`
                                  : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="font-mono font-bold text-white tabular-nums">
                                {formatINR(Number(b.amount) || 0)}
                              </span>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                  /COMPLETED|SUCCESS|PAID/i.test(b.payment_status)
                                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                    : /FAILED|REJECTED|CANCELLED/i.test(b.payment_status)
                                      ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                                      : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                }`}
                              >
                                {b.payment_status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Live Zero-Fee UPI Payments Status Table */}
                  <div className="rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/85 backdrop-blur-md overflow-hidden shadow-xl">
                    <div className="border-b border-slate-800 bg-[#09132E] px-4 py-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-bold text-white">
                          Zero-Fee UPI Payments ({liveUpiPayments.length})
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Auto-updates as soon as bank SMS credit is matched or verified by Admin.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void refreshLiveUpiPayments()}
                        disabled={loadingLiveUpi}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#070E24] hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-cyan-300 cursor-pointer"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${loadingLiveUpi ? 'animate-spin' : ''}`} />
                        <span>Refresh Status</span>
                      </button>
                    </div>

                    {liveUpiPayments.length === 0 ? (
                      <p className="px-4 py-6 text-xs text-slate-400 text-center">
                        No Zero-Fee UPI UTR submissions yet. Click &ldquo;Instant UPI Renew&rdquo; on any
                        bill or renewal plan to pay with ₹0 gateway fee.
                      </p>
                    ) : (
                      <div className="overflow-x-auto scroll-touch-x">
                        <table className="w-full text-left border-collapse text-xs sm:text-sm">
                          <thead>
                            <tr className="border-b border-slate-800 bg-[#09132E]/70 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                              <th className="py-3 px-4">Status</th>
                              <th className="py-3 px-4">Plan</th>
                              <th className="py-3 px-4">12-Digit UTR</th>
                              <th className="py-3 px-4 text-right">Amount</th>
                              <th className="py-3 px-4">Submitted</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/80">
                            {liveUpiPayments.map((uPay) => (
                              <tr key={uPay.id} className="hover:bg-slate-800/35">
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span
                                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                      uPay.status === 'completed'
                                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                        : uPay.status === 'rejected'
                                          ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                                          : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                    }`}
                                  >
                                    {uPay.status === 'completed'
                                      ? 'Completed'
                                      : uPay.status === 'rejected'
                                        ? 'Rejected'
                                        : 'Pending'}
                                  </span>
                                </td>
                                <td className="py-3 px-4">
                                  <p className="font-semibold text-white">{uPay.planName}</p>
                                  <p className="font-mono text-[11px] text-slate-400">
                                    Order: {uPay.orderId}
                                  </p>
                                  {uPay.planActivated && (
                                    <p className="text-[11px] font-medium text-emerald-400">
                                      Payment Successful · Plan Activated
                                    </p>
                                  )}
                                  {uPay.status === 'rejected' && uPay.rejectionReason && (
                                    <p className="text-[11px] text-rose-400">{uPay.rejectionReason}</p>
                                  )}
                                </td>
                                <td className="py-3 px-4 font-mono text-xs font-bold text-cyan-300 whitespace-nowrap">
                                  {uPay.utrNumber}
                                </td>
                                <td className="py-3 px-4 text-right font-mono font-bold text-white tabular-nums whitespace-nowrap">
                                  {formatINR(uPay.amount)}
                                </td>
                                <td className="py-3 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                                  {new Date(uPay.createdAt).toLocaleString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: true,
                                  })}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div
                      className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#070E24] p-1 self-start"
                      role="group"
                      aria-label="Filter payments by status"
                    >
                      {(
                        [
                          { id: 'all', label: `All (${myStoredPayments.length})` },
                          { id: 'success', label: `Success (${successPaymentsCount})` },
                          { id: 'pending_verification', label: `Pending (${pendingPaymentsCount})` },
                          { id: 'failed', label: `Failed (${failedPaymentsCount})` },
                          { id: 'cancelled', label: `Cancelled (${cancelledPaymentsCount})` },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setHistoryStatusFilter(f.id)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                            historyStatusFilter === f.id
                              ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <div className="relative w-full md:w-72 shrink-0">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={historySearch}
                        onChange={(e) => setHistorySearch(e.target.value)}
                        placeholder="Search UTR, Order ID, or plan..."
                        className="w-full min-h-[48px] rounded-xl border border-slate-700/80 bg-[#070E24] py-2.5 pl-10 pr-3.5 text-[16px] sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/85 backdrop-blur-md overflow-hidden shadow-xl">
                    {filteredPaymentHistory.length === 0 ? (
                      <div className="p-10 text-center space-y-2">
                        <p className="font-display text-sm font-bold text-white">
                          No payment records found
                        </p>
                        <p className="text-xs text-slate-400">
                          Completed, pending, and failed transactions for your account appear here.
                        </p>
                      </div>
                    ) : (
                      <>
                        {/* Mobile Responsive Dark-Glass Payment History Cards */}
                        <div className="md:hidden divide-y divide-slate-800/80">
                          {filteredPaymentHistory.map((entry) => {
                            const isPending = entry.status === 'pending_verification';
                            const isCancelled = entry.status === 'cancelled';
                            const isFailed = entry.status === 'failed' || entry.status === 'error';
                            const linkedBill = entry.billId
                              ? bills.find((b) => b.id === entry.billId) ||
                                getCustomerPaymentHistory(customer.id).find(
                                  (b) => b.id === entry.billId
                                )
                              : undefined;
                            const linkedBooking = entry.bookingId
                              ? connectionRequests.find((r) => r.id === entry.bookingId)
                              : undefined;
                            const refDisplay =
                              (entry.utrAvailable !== false && entry.utrNumber) ||
                              entry.paytmTxnId ||
                              entry.bankReferenceNumber ||
                              entry.transactionRef ||
                              entry.paytmOrderId ||
                              '—';

                            return (
                              <div key={entry.id} className="p-4 space-y-3">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <span
                                      className={`inline-block rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${
                                        isPending
                                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                          : isCancelled
                                            ? 'border-slate-600 bg-slate-800 text-slate-300'
                                            : isFailed
                                              ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                                              : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                      }`}
                                    >
                                      {isPending
                                        ? 'PENDING'
                                        : isCancelled
                                          ? 'CANCELLED'
                                          : isFailed
                                            ? 'FAILED'
                                            : 'SUCCESS'}
                                    </span>
                                    <p className="mt-1 text-sm font-bold text-white">
                                      {entry.description}
                                    </p>
                                    <p className="font-mono text-[11px] text-slate-400">
                                      {entry.txnDate || entry.paidAt}
                                    </p>
                                  </div>
                                  <p
                                    className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                                      isFailed || isCancelled
                                        ? 'text-slate-500 line-through'
                                        : isPending
                                          ? 'text-amber-300'
                                          : 'text-white'
                                    }`}
                                  >
                                    {formatINR(entry.amount)}
                                  </p>
                                </div>

                                <div className="rounded-xl border border-slate-800 bg-[#070E24]/85 px-3 py-2.5 text-[11px] text-slate-300 space-y-0.5">
                                  <p className="font-mono break-all text-cyan-300/90">
                                    {getPaymentTypeLabel(entry.paymentType)} · Ref: {refDisplay}
                                  </p>
                                  <p className="text-slate-400">
                                    Method:{' '}
                                    <strong className="text-slate-200">
                                      {entry.bankOrGatewayName ||
                                        formatPaymentMethodLabel(entry.paymentMethod)}
                                    </strong>
                                  </p>
                                  {(isFailed || isCancelled) && entry.failureReason && (
                                    <p className={isCancelled ? 'text-slate-400 font-medium' : 'text-rose-400 font-medium'}>
                                      {entry.failureReason}
                                    </p>
                                  )}
                                </div>

                                <div className="flex flex-wrap gap-2 pt-0.5">
                                  {(isFailed || isCancelled) && linkedBill && linkedBill.status !== 'paid' ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        logCustomerPayClick(linkedBill, 'Mobile History Retry Pay');
                                        onStartPayBill(linkedBill);
                                      }}
                                      className="flex-1 min-h-[48px] rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-3 py-2 text-xs font-bold text-white transition-all cursor-pointer"
                                    >
                                      Retry Pay
                                    </button>
                                  ) : linkedBill ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => onViewInvoice(linkedBill)}
                                        className="flex-1 min-h-[44px] rounded-xl border border-slate-700 bg-[#070E24] hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
                                      >
                                        View
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => downloadInvoiceFile(linkedBill, customer)}
                                        className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-3 py-2 text-xs font-semibold text-cyan-200 cursor-pointer"
                                      >
                                        <Download className="h-3.5 w-3.5" />
                                        <span>Invoice</span>
                                      </button>
                                    </>
                                  ) : linkedBooking ? (
                                    <button
                                      type="button"
                                      onClick={() => downloadBookingReceiptFile(linkedBooking)}
                                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-3 py-2 text-xs font-semibold text-cyan-200 cursor-pointer"
                                    >
                                      <Download className="h-3.5 w-3.5" />
                                      <span>Download Receipt</span>
                                    </button>
                                  ) : (
                                    <span className="font-mono text-[11px] text-slate-500">
                                      Tracking: {entry.trackingNumber}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Tablet & Desktop Dark Table */}
                        <div className="hidden md:block overflow-x-auto scroll-touch-x">
                          <table className="w-full text-left border-collapse text-sm">
                            <thead>
                              <tr className="border-b border-slate-800 bg-[#09132E] text-xs font-semibold uppercase tracking-wider text-slate-400">
                                <th className="py-3.5 px-4">Status</th>
                                <th className="py-3.5 px-4">Date &amp; Time</th>
                                <th className="py-3.5 px-4">Details &amp; Reference</th>
                                <th className="py-3.5 px-4">Method</th>
                                <th className="py-3.5 px-4 text-right">Amount</th>
                                <th className="py-3.5 px-4 text-right">Receipt</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                              {filteredPaymentHistory.map((entry) => {
                                const isPending = entry.status === 'pending_verification';
                                const isCancelled = entry.status === 'cancelled';
                                const isFailed = entry.status === 'failed' || entry.status === 'error';
                                const linkedBill = entry.billId
                                  ? bills.find((b) => b.id === entry.billId) ||
                                    getCustomerPaymentHistory(customer.id).find(
                                      (b) => b.id === entry.billId
                                    )
                                  : undefined;
                                const linkedBooking = entry.bookingId
                                  ? connectionRequests.find((r) => r.id === entry.bookingId)
                                  : undefined;
                                const refDisplay =
                                  (entry.utrAvailable !== false && entry.utrNumber) ||
                                  entry.paytmTxnId ||
                                  entry.bankReferenceNumber ||
                                  entry.transactionRef ||
                                  entry.paytmOrderId ||
                                  '—';

                                return (
                                  <tr key={entry.id} className="hover:bg-slate-800/35 transition-colors">
                                    <td className="py-3.5 px-4 font-mono text-xs font-bold whitespace-nowrap">
                                      <span
                                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                                          isPending
                                            ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                            : isCancelled
                                              ? 'border-slate-600 bg-slate-800 text-slate-300'
                                              : isFailed
                                                ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                                                : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                        }`}
                                      >
                                        {isPending
                                          ? 'PENDING'
                                          : isCancelled
                                            ? 'CANCELLED'
                                            : isFailed
                                              ? 'FAILED'
                                              : 'SUCCESS'}
                                      </span>
                                    </td>
                                    <td className="py-3.5 px-4 font-mono text-xs text-slate-300 tabular-nums whitespace-nowrap">
                                      {entry.txnDate || entry.paidAt}
                                    </td>
                                    <td className="py-3.5 px-4 min-w-[220px]">
                                      <p className="font-semibold text-white text-xs sm:text-sm">
                                        {entry.description}
                                      </p>
                                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                                        {getPaymentTypeLabel(entry.paymentType)} · Ref: {refDisplay}
                                      </p>
                                      {(isFailed || isCancelled) && entry.failureReason && (
                                        <p className={`mt-0.5 text-[11px] ${isCancelled ? 'text-slate-400' : 'text-rose-400'}`}>
                                          {entry.failureReason}
                                        </p>
                                      )}
                                    </td>
                                    <td className="py-3.5 px-4 text-xs text-slate-300 whitespace-nowrap">
                                      {entry.bankOrGatewayName ||
                                        formatPaymentMethodLabel(entry.paymentMethod)}
                                    </td>
                                    <td
                                      className={`py-3.5 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                                        isFailed || isCancelled
                                          ? 'text-slate-500 line-through'
                                          : isPending
                                            ? 'text-amber-300'
                                            : 'text-white'
                                      }`}
                                    >
                                      {formatINR(entry.amount)}
                                    </td>
                                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                      {(isFailed || isCancelled) && linkedBill && linkedBill.status !== 'paid' ? (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            logCustomerPayClick(linkedBill, 'Desktop History Retry Pay');
                                            onStartPayBill(linkedBill);
                                          }}
                                          className="rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 px-3 py-1.5 text-xs font-bold text-white transition-all cursor-pointer"
                                        >
                                          Retry Pay
                                        </button>
                                      ) : linkedBill ? (
                                        <div className="inline-flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => onViewInvoice(linkedBill)}
                                            className="rounded-lg border border-slate-700 bg-[#070E24] hover:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                                          >
                                            View
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => downloadInvoiceFile(linkedBill, customer)}
                                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 transition-colors cursor-pointer"
                                          >
                                            <Download className="h-3 w-3" />
                                            <span>Invoice</span>
                                          </button>
                                        </div>
                                      ) : linkedBooking ? (
                                        <button
                                          type="button"
                                          onClick={() => downloadBookingReceiptFile(linkedBooking)}
                                          className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 transition-colors cursor-pointer"
                                        >
                                          <Download className="h-3 w-3" />
                                          <span>Receipt</span>
                                        </button>
                                      ) : (
                                        <span className="font-mono text-[11px] text-slate-500">
                                          {entry.trackingNumber}
                                        </span>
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

              {/* 6. HELP & SUPPORT */}
              {activeTab === 'complaints' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Raise a Support Ticket + 1-Tap Red LOS Diagnostic */}
                  <div className="lg:col-span-5 space-y-5">
                    <RedLosDiagnosticCard
                      variant="dark"
                      loggedInCustomer={customer}
                    />
                    <div className="rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/85 backdrop-blur-md p-5 sm:p-6 shadow-xl">
                      <h2 className="font-display text-base sm:text-lg font-bold text-white">
                        Raise a Support Ticket
                      </h2>
                      <p className="mt-1 text-xs text-slate-400">
                        Report connection issues, speed drops, shifting requests, router help, or billing queries.
                      </p>

                      {createdTicket && (
                        <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/12 p-3.5 text-xs text-emerald-200">
                          <div className="flex items-center gap-2 font-semibold">
                            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                            <span>Ticket {createdTicket.ticketNumber} created</span>
                          </div>
                          <p className="mt-1 text-emerald-300/90">
                            Assigned to <strong className="text-white">{createdTicket.assignedEngineer}</strong> ·{' '}
                            {createdTicket.etaText}
                          </p>
                        </div>
                      )}

                      <form onSubmit={handleComplaintSubmit} className="mt-5 space-y-4">
                        <div>
                          <label htmlFor="cmp-cat" className="block text-xs font-semibold text-slate-300 mb-1.5">
                            Issue Category
                          </label>
                          <select
                            id="cmp-cat"
                            value={cmpCategory}
                            onChange={(e) => setCmpCategory(e.target.value as ComplaintCategory)}
                            className="w-full min-h-[48px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white focus:border-cyan-400 focus:outline-none"
                          >
                            {COMPLAINT_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <span className="block text-xs font-semibold text-slate-300 mb-1.5">
                            Urgency
                          </span>
                          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-[#070E24] p-1">
                            {(
                              [
                                { id: 'normal', label: 'Standard' },
                                { id: 'urgent', label: 'Urgent Outage' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setCmpPriority(opt.id)}
                                className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                                  cmpPriority === opt.id
                                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label htmlFor="cmp-slot" className="block text-xs font-semibold text-slate-300 mb-1.5">
                            Preferred Visit Slot
                          </label>
                          <select
                            id="cmp-slot"
                            value={cmpSlot}
                            onChange={(e) => setCmpSlot(e.target.value)}
                            className="w-full min-h-[48px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white focus:border-cyan-400 focus:outline-none"
                          >
                            {VISIT_SLOTS.map((slot) => (
                              <option key={slot} value={slot}>
                                {slot}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label htmlFor="cmp-mobile" className="block text-xs font-semibold text-slate-300 mb-1.5">
                              Contact Mobile Number *
                            </label>
                            <input
                              id="cmp-mobile"
                              type="tel"
                              inputMode="numeric"
                              maxLength={10}
                              value={cmpContactMobile}
                              onFocus={() => setIsCmpFieldFocused(true)}
                              onBlur={() => setIsCmpFieldFocused(false)}
                              onChange={(e) => {
                                setCmpContactMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                                setCmpError('');
                                setCmpLottieState('default');
                              }}
                              placeholder="10-digit Mobile"
                              className="w-full min-h-[46px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2 font-mono text-[16px] sm:text-sm text-white focus:border-cyan-400 focus:outline-none"
                              required
                            />
                          </div>
                          <div>
                            <label htmlFor="cmp-whatsapp" className="block text-xs font-semibold text-slate-300 mb-1.5">
                              WhatsApp Number (Updates)
                            </label>
                            <input
                              id="cmp-whatsapp"
                              type="tel"
                              inputMode="numeric"
                              maxLength={10}
                              value={cmpWhatsapp}
                              onFocus={() => setIsCmpFieldFocused(true)}
                              onBlur={() => setIsCmpFieldFocused(false)}
                              onChange={(e) => {
                                setCmpWhatsapp(e.target.value.replace(/\D/g, '').slice(0, 10));
                                setCmpError('');
                                setCmpLottieState('default');
                              }}
                              placeholder="WhatsApp 10-digit"
                              className="w-full min-h-[46px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2 font-mono text-[16px] sm:text-sm text-white focus:border-cyan-400 focus:outline-none"
                            />
                          </div>
                        </div>

                        <BetweenInputsLottieBadge
                          state={
                            cmpLottieState === 'success'
                              ? 'success'
                              : cmpLottieState === 'error' || Boolean(cmpError)
                                ? 'error'
                                : isCmpFieldFocused || cmpDesc.length > 0
                                  ? 'scan'
                                  : 'default'
                          }
                          statusText={cmpLottieState === 'success' ? cmpLottieStatus : undefined}
                        />

                        <div>
                          <label htmlFor="cmp-desc" className="block text-xs font-semibold text-slate-300 mb-1.5">
                            Description
                          </label>
                          <textarea
                            id="cmp-desc"
                            rows={3}
                            value={cmpDesc}
                            onFocus={() => setIsCmpFieldFocused(true)}
                            onBlur={() => setIsCmpFieldFocused(false)}
                            onChange={(e) => {
                              setCmpDesc(e.target.value);
                              setCmpError('');
                              setCmpLottieState('default');
                            }}
                            placeholder="Briefly describe the issue or router indicator lights..."
                            className="w-full rounded-xl border border-slate-700/80 bg-[#070E24] px-3.5 py-2.5 text-[16px] sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                            required
                          />
                        </div>

                        {cmpError && (
                          <p role="alert" className="text-xs text-rose-400">
                            {cmpError}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={cmpSubmitting}
                          className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 disabled:opacity-60 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition-all cursor-pointer"
                        >
                          {cmpSubmitting ? 'Registering Ticket...' : 'Submit Support Ticket'}
                        </button>
                      </form>
                    </div>

                    {/* Direct Support Contact */}
                    <div className="rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/85 p-5 space-y-2 text-xs text-slate-300">
                      <p className="font-display text-sm font-bold text-white">
                        Direct Support Desk
                      </p>
                      <p>
                        24/7 Helpline:{' '}
                        <a
                          href={`tel:${COMPANY_INFO.supportPhone.replace(/\s+/g, '')}`}
                          className="font-mono font-bold text-cyan-300 hover:text-orange-400"
                        >
                          {COMPANY_INFO.supportPhone}
                        </a>
                      </p>
                      <p className="text-slate-400 leading-relaxed">
                        Office: {COMPANY_INFO.officeAddress}
                      </p>
                    </div>
                  </div>

                  {/* Ticket History */}
                  <div className="lg:col-span-7 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="font-display text-base sm:text-lg font-bold text-white">
                        Support Tickets ({customerComplaints.length})
                      </h2>
                      <div className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-[#070E24] p-1">
                        {(
                          [
                            { id: 'all', label: 'All' },
                            { id: 'open', label: 'Open' },
                            { id: 'in_progress', label: 'In Progress' },
                            { id: 'resolved', label: 'Resolved' },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setCmpFilter(tab.id)}
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                              cmpFilter === tab.id
                                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredComplaints.length === 0 ? (
                      <div className="rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/85 p-10 text-center space-y-1.5">
                        <p className="font-display text-sm font-bold text-white">
                          No support tickets
                        </p>
                        <p className="text-xs text-slate-400">
                          Tickets you submit will appear here with live engineer updates.
                        </p>
                      </div>
                    ) : (
                      filteredComplaints.map((cmp) => (
                        <div
                          key={cmp.id}
                          className="rounded-2xl border border-slate-800/90 bg-[#0F1C3F]/85 p-5 space-y-4 shadow-lg"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
                            <div>
                              <p className="text-xs text-slate-400">
                                <span className="font-mono font-bold text-cyan-300">
                                  {cmp.ticketNumber}
                                </span>{' '}
                                · {cmp.createdAt}
                                {cmp.priority === 'urgent' ? ' · Urgent' : ''}
                              </p>
                              <h3 className="mt-1 font-display text-sm font-bold text-white">
                                {cmp.category}
                              </h3>
                            </div>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                cmp.status === 'resolved'
                                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                  : cmp.status === 'in_progress'
                                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                    : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {cmp.status === 'resolved'
                                ? 'Resolved'
                                : cmp.status === 'in_progress'
                                  ? 'In Progress'
                                  : 'Open'}
                            </span>
                          </div>

                          <p className="text-sm text-slate-200 leading-relaxed">{cmp.description}</p>

                          <p className="text-xs text-slate-400">
                            Engineer: <strong className="text-white">{cmp.assignedEngineer}</strong> ·{' '}
                            {cmp.etaText}
                          </p>

                          {cmp.updates.length > 0 && (
                            <div className="border-t border-slate-800 pt-3.5 space-y-2">
                              {cmp.updates.map((upd, idx) => (
                                <div key={`${cmp.id}-upd-${idx}`} className="rounded-xl bg-[#070E24]/80 p-3 text-xs">
                                  <span className="font-semibold text-white">{upd.author}</span>
                                  <span className="mx-1.5 text-slate-500">·</span>
                                  <span className="font-mono text-slate-400">{upd.timestamp}</span>
                                  <p className="mt-1 text-slate-300">{upd.message}</p>
                                </div>
                              ))}
                            </div>
                          )}

                          {cmp.status !== 'resolved' && (
                            <div className="flex gap-2 pt-2 border-t border-slate-800">
                              <input
                                type="text"
                                value={followUpNotes[cmp.id] || ''}
                                onChange={(e) =>
                                  setFollowUpNotes((prev) => ({ ...prev, [cmp.id]: e.target.value }))
                                }
                                placeholder="Add a follow-up note..."
                                className="flex-1 min-h-[44px] rounded-xl border border-slate-700/80 bg-[#070E24] px-3 py-2 text-[16px] sm:text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddFollowUp(cmp)}
                                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-3.5 py-2 text-xs font-semibold text-cyan-200 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <MessageSquarePlus className="h-3.5 w-3.5" />
                                <span>Post</span>
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </main>

        {/* Native Frosted Dark-Glass Bottom App Dock (Glowing Active Pill + Haptic Tap Feedback) */}
        {customer && (
          <nav
            aria-label="Customer mobile navigation"
            className="md:hidden fixed bottom-0 inset-x-0 z-30 pl-safe pr-safe min-h-[66px] pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom,0px))] border-t border-slate-700/60 bg-[#060D1F]/92 backdrop-blur-xl shadow-[0_-10px_30px_rgba(0,0,0,0.45)] grid grid-cols-5 no-print"
          >
            {(
              [
                { id: 'overview', label: 'Overview', icon: LayoutDashboard },
                { id: 'plan', label: 'My Plan', icon: Wifi },
                { id: 'renew', label: 'Renew', icon: RefreshCw },
                { id: 'bills', label: 'Bills', icon: Receipt },
                { id: 'history', label: 'History', icon: History },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSwitchTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative min-h-[50px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-all duration-100 active:scale-95 cursor-pointer ${
                    active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 h-0.5 w-8 rounded-full bg-gradient-to-r from-orange-400 via-amber-400 to-cyan-400 shadow-[0_0_10px_rgba(249,99,2,0.85)]"
                    />
                  )}
                  <span
                    className={`flex h-7 w-11 items-center justify-center rounded-full transition-all ${
                      active
                        ? 'bg-gradient-to-r from-orange-500/25 to-cyan-500/20 border border-orange-400/40 text-orange-300 shadow-[0_0_14px_rgba(249,99,2,0.28)]'
                        : 'text-slate-400'
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                  </span>
                  <span className={`truncate ${active ? 'text-orange-300 font-bold' : ''}`}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Dynamic Zero-Fee UPI Payment Modal */}
        <ZeroFeeUpiModal
          isOpen={Boolean(zeroFeeUpiTarget)}
          onClose={() => setZeroFeeUpiTarget(null)}
          planName={zeroFeeUpiTarget?.planName || ''}
          amount={zeroFeeUpiTarget?.amount || 0}
          userId={customer?.userId || ''}
          userEmail={customer?.email || ''}
          customerName={customer?.name || ''}
          customerMobile={customer?.mobile || ''}
          onPaymentSubmitted={() => {
            void refreshLiveUpiPayments();
          }}
        />

        {/* Header Notification Center Drawer/Modal */}
        {notificationDrawerOpen && customer && (
          <div
            className="fixed inset-0 z-[94] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6 pb-safe no-print"
            role="dialog"
            aria-modal="true"
            onClick={() => setNotificationDrawerOpen(false)}
          >
            <div onClick={(e) => e.stopPropagation()} className="w-full max-w-3xl">
              <CustomerNotificationCenter
                customer={customer}
                mode="modal"
                onClose={() => setNotificationDrawerOpen(false)}
                onUnreadCountChange={setUnreadAlertsCount}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
