/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, useEffect, useRef, useState } from 'react';
import type { AppTab } from './components/CustomerApp';
import type { PaymentAuthPrefill } from './components/PaymentAuthModal';

const CustomerApp = React.lazy(() =>
  import('./components/CustomerApp').then((m) => ({ default: m.CustomerApp }))
);
const OperatorPortal = React.lazy(() =>
  import('./components/OperatorPortal').then((m) => ({ default: m.OperatorPortal }))
);
const InvoiceModal = React.lazy(() =>
  import('./components/InvoiceModal').then((m) => ({ default: m.InvoiceModal }))
);
const PaymentModal = React.lazy(() =>
  import('./components/PaymentModal').then((m) => ({ default: m.PaymentModal }))
);
const PaymentAuthModal = React.lazy(() =>
  import('./components/PaymentAuthModal').then((m) => ({ default: m.PaymentAuthModal }))
);
import { OfflineIndicator } from './components/PWAInstallButton';
import {
  AppSplashScreen,
  FloatingDownloadAppBanner,
  PullToRefreshLayer,
} from './components/NativeAppExperience';
import { NetworkAlertSystem } from './components/NetworkAlertSystem';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppPermissionsModal } from './components/AppPermissionsModal';
import { PublicWebsite, WebsiteView } from './components/PublicWebsite';
import { useISPStore } from './hooks/useISPStore';
import { usePWAInstall } from './hooks/usePWAInstall';
import { BillRecord, CustomerAccount } from './types/isp';
import {
  fetchServerPaymentsForAccount,
  launchExternalPaytmUrl,
  PaytmVerificationProof,
  requestCustomerSessionToken,
  signOutGoogleUser,
} from './utils/paymentGateway';
import {
  logActivity,
  setActivityLoggerActor,
  setActivityLoggerPage,
} from './utils/activityLogger';
import { getLiveLocationSnapshot, initAutoLiveLocation } from './utils/liveLocation';
import {
  clearSavedOperatorSession,
  logVisitorSessionOnceToFirestore,
  readSavedOperatorSession,
} from './firestoreDb';
import { initFirebaseAnalytics, trackFirebasePageView } from './firebase';
import { ensureMsg91HeadlessReady } from './utils/msg91OtpWidget';
import { initAutoPermissionsOnLaunch, logoutFcmSubscriberIdentity } from './utils/fcmBridge';
import {
  clearCustomerSessionCache,
  readCachedCustomerProfile,
  saveCachedCustomerProfile,
} from './utils/customerSessionCache';

const SESSION_STORAGE_KEY = 'oneclick_logged_in_customer_id_v1';
const CUSTOMER_INACTIVITY_TIMEOUT_MS = 4 * 60 * 1000; // 4 minutes (240,000 ms)
const OPERATOR_INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes (1,800,000 ms)
const CUSTOMER_INACTIVITY_LOGOUT_MESSAGE =
  'सुरक्षा कारणों से 4 मिनट तक कोई गतिविधि न होने के कारण आपको लॉगआउट कर दिया गया है।';
const OPERATOR_INACTIVITY_LOGOUT_MESSAGE =
  'For security, your Operator Admin session was automatically logged out after 30 minutes of inactivity.';

interface PaymentAuthPromptState {
  isOpen: boolean;
  paymentTitle?: string;
  paymentSubtitle?: string;
  prefill?: PaymentAuthPrefill;
}

function parseAppRouteFromString(rawTarget: string): {
  mode: 'website' | 'app' | 'operator';
  webView: WebsiteView;
  appTab: AppTab;
} {
  const target = rawTarget.replace(/^#/, '').trim().toLowerCase();
  if (target === 'operator' || target.startsWith('operator') || target === 'dashboard') {
    return { mode: 'operator', webView: 'overview', appTab: 'overview' };
  }
  if (target === 'customer' || target.startsWith('customer') || target.startsWith('app')) {
    let storedTab: AppTab = 'overview';
    try {
      storedTab = (sessionStorage.getItem('oneclick_customer_tab') as AppTab) || 'overview';
    } catch {
      storedTab = 'overview';
    }
    return { mode: 'app', webView: 'overview', appTab: storedTab };
  }
  if (['plans', 'iptv', 'pay', 'book', 'track', 'wifi_shift', 'refer'].includes(target)) {
    return { mode: 'website', webView: target as WebsiteView, appTab: 'overview' };
  }
  return { mode: 'website', webView: 'overview', appTab: 'overview' };
}

function getInitialAppRoute(): {
  mode: 'website' | 'app' | 'operator';
  webView: WebsiteView;
  appTab: AppTab;
} {
  try {
    const hash = window.location.hash.replace(/^#/, '').trim();
    const stored = (sessionStorage.getItem('oneclick_active_view') || '').trim();
    const target = hash || stored || 'home';
    return parseAppRouteFromString(target);
  } catch {
    return { mode: 'website', webView: 'overview', appTab: 'overview' };
  }
}

export default function App() {
  const store = useISPStore();
  const { isAppMode } = usePWAInstall();

  const initialRoute = useRef(getInitialAppRoute());

  // Mode: 'website' for public OneClick ISP website, 'app' for Customer Portal, 'operator' for Operator Portal
  const [viewMode, setViewMode] = useState<'website' | 'app' | 'operator'>(initialRoute.current.mode);
  const [websiteInitialView, setWebsiteInitialView] = useState<WebsiteView>(initialRoute.current.webView);
  const [appTab, setAppTab] = useState<AppTab>(initialRoute.current.appTab);
  const [isRegisteredSession, setIsRegisteredSession] = useState(false);

  // Keep active view synced with browser Back/Forward hash navigation
  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.replace(/^#/, '').trim();
      const next = parseAppRouteFromString(hash || 'home');
      setViewMode(next.mode);
      setWebsiteInitialView(next.webView);
      if (next.mode === 'app') {
        setAppTab(next.appTab);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Sync active view and sub-tabs with URL hash and sessionStorage across browser refreshes
  useEffect(() => {
    let routeKey = 'home';
    if (viewMode === 'operator') {
      routeKey = 'operator';
    } else if (viewMode === 'app') {
      routeKey = 'customer';
      try {
        sessionStorage.setItem('oneclick_customer_tab', appTab);
      } catch {}
    } else {
      routeKey = !websiteInitialView || websiteInitialView === 'overview' ? 'home' : websiteInitialView;
    }

    try {
      sessionStorage.setItem('oneclick_active_view', routeKey);
      const hashVal = routeKey === 'home' ? '' : `#${routeKey}`;
      if (window.location.hash !== hashVal) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${hashVal}`);
      }
    } catch {}
  }, [viewMode, websiteInitialView, appTab]);

  const [operatorAuthToken, setOperatorAuthToken] = useState<string>(() => {
    const saved = readSavedOperatorSession();
    return saved?.token || '';
  });

  // Logged-in customer ID persisted for UX continuity; profile cached in sessionStorage for 0ms dashboard loads
  const [cachedCustomerProfile, setCachedCustomerProfile] = useState<CustomerAccount | null>(() =>
    readCachedCustomerProfile()
  );
  const [activeCustomerId, setActiveCustomerId] = useState<string>(() => {
    try {
      const fromCache = readCachedCustomerProfile()?.id;
      return window.localStorage.getItem(SESSION_STORAGE_KEY) || fromCache || '';
    } catch {
      return '';
    }
  });
  const [authToken, setAuthToken] = useState<string>('');

  // Active modals & latest auto-generated bill after current payment
  const [invoiceBillId, setInvoiceBillId] = useState<string | null>(null);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [paymentSource, setPaymentSource] = useState<string>('Customer Portal');
  const [latestGeneratedBillId, setLatestGeneratedBillId] = useState<string | null>(null);

  // Google Maps Platform Demo Key quota warning state (persists at top-level)
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // Auto-logout toast & home reset signal
  const [autoLogoutNotice, setAutoLogoutNotice] = useState('');
  const [homeResetSignal, setHomeResetSignal] = useState(0);

  useEffect(() => {
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Security: Never trust browser redirect query params (STATUS/TXNID/CHECKSUMHASH) as proof of payment
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const untrustedKeys = ['STATUS', 'status', 'TXNID', 'CHECKSUMHASH', 'RESPCODE', 'ORDERID'];
      if (untrustedKeys.some((k) => params.has(k))) {
        untrustedKeys.forEach((k) => params.delete(k));
        const cleanQuery = params.toString();
        const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    } catch {
      // Ignore history API restrictions
    }
  }, []);

  // Google-only Customer Login gate before payments / booking / Customer Login
  const [authPrompt, setAuthPrompt] = useState<PaymentAuthPromptState>({
    isOpen: false,
  });
  const pendingAuthCallbackRef = useRef<((customer: CustomerAccount, token?: string) => void) | null>(
    null
  );

  const loggedInCustomer = activeCustomerId
    ? store.customers.find((c) => c.id === activeCustomerId) ||
      (cachedCustomerProfile?.id === activeCustomerId ? cachedCustomerProfile : undefined)
    : undefined;
  const effectiveRegisteredSession = isRegisteredSession || Boolean(loggedInCustomer);

  // Pre-initialize Firebase Analytics & Firestore, MSG91 headless SDK, & web permissions
  useEffect(() => {
    void initFirebaseAnalytics();
    trackFirebasePageView('Website Home', window.location.pathname || '/');
    void ensureMsg91HeadlessReady();
    initAutoPermissionsOnLaunch();
  }, []);

  // Load full Firestore customer directory lazily ONLY when entering the Operator Portal
  useEffect(() => {
    if (viewMode === 'operator') {
      void store.loadAllCustomersForOperator();
    }
  }, [viewMode, store.loadAllCustomersForOperator]);

  // Keep sessionStorage profile cache synced whenever logged-in customer updates
  useEffect(() => {
    if (loggedInCustomer) {
      saveCachedCustomerProfile(loggedInCustomer);
    }
  }, [loggedInCustomer]);

  // Sync current actor (guest / customer / operator) into activity logger
  useEffect(() => {
    if (viewMode === 'operator' && operatorAuthToken) {
      setActivityLoggerActor({
        userRole: 'operator',
        customerUserId: 'OPERATOR_ADMIN',
        customerName: 'Operator Admin',
      });
    } else if (loggedInCustomer) {
      setActivityLoggerActor({
        userRole: 'customer',
        customerId: loggedInCustomer.id,
        customerUserId: loggedInCustomer.userId,
        customerName: loggedInCustomer.name,
        customerMobile: loggedInCustomer.mobile,
      });
    } else {
      setActivityLoggerActor({ userRole: 'guest' });
    }
  }, [viewMode, operatorAuthToken, loggedInCustomer]);

  // 30-minute Inactivity Auto-Logout for Operator Admin sessions; 4-minute for Customer sessions
  const isAnySessionActive = Boolean(loggedInCustomer || operatorAuthToken);
  const isOperatorActive = Boolean(operatorAuthToken && viewMode === 'operator');
  const activeInactivityTimeoutMs = isOperatorActive
    ? OPERATOR_INACTIVITY_TIMEOUT_MS
    : CUSTOMER_INACTIVITY_TIMEOUT_MS;
  const lastActivityAtRef = useRef<number>(Date.now());
  const sessionInfoRef = useRef({
    loggedInCustomer,
    operatorAuthToken,
    viewMode,
    activeInactivityTimeoutMs,
  });
  sessionInfoRef.current = {
    loggedInCustomer,
    operatorAuthToken,
    viewMode,
    activeInactivityTimeoutMs,
  };

  useEffect(() => {
    if (!isAnySessionActive) return;

    lastActivityAtRef.current = Date.now();
    let timeoutId = 0;

    const performInactivityAutoLogout = () => {
      const snap = sessionInfoRef.current;
      if (!snap.loggedInCustomer && !snap.operatorAuthToken) return;

      const isOpLogout = Boolean(snap.operatorAuthToken && snap.viewMode === 'operator');
      const timeoutMins = Math.round(snap.activeInactivityTimeoutMs / 60000);
      const roleLabel =
        snap.operatorAuthToken && snap.loggedInCustomer
          ? 'Operator & Customer'
          : snap.operatorAuthToken
            ? 'Operator Admin'
            : 'Customer';

      logActivity({
        category: 'auth',
        level: 'warning',
        eventType: 'inactivity_auto_logout',
        title: `${timeoutMins}-Minute Inactivity Auto-Logout (${roleLabel})`,
        message: `${roleLabel} session automatically logged out after ${timeoutMins} minutes of continuous inactivity and redirected to Website Home.`,
        userRole: snap.operatorAuthToken ? 'operator' : 'customer',
        customerId: snap.loggedInCustomer?.id,
        customerUserId:
          snap.loggedInCustomer?.userId ||
          (snap.operatorAuthToken ? 'OPERATOR_ADMIN' : undefined),
        customerName:
          snap.loggedInCustomer?.name ||
          (snap.operatorAuthToken ? 'Operator Admin' : undefined),
        customerMobile: snap.loggedInCustomer?.mobile,
        page: snap.viewMode === 'operator' ? 'Operator Portal' : 'Customer Portal / Website',
        metadata: {
          inactivityDurationSec: Math.round(snap.activeInactivityTimeoutMs / 1000),
          previousViewMode: snap.viewMode,
        },
      });

      // Sign out Customer session if active
      setActiveCustomerId('');
      setCachedCustomerProfile(null);
      clearCustomerSessionCache();
      setAuthToken('');
      setIsRegisteredSession(false);
      setPayingBillId(null);
      setInvoiceBillId(null);
      setAuthPrompt({ isOpen: false });
      pendingAuthCallbackRef.current = null;
      void signOutGoogleUser();
      void logoutFcmSubscriberIdentity();

      // Sign out Operator/Admin session if active
      setOperatorAuthToken('');
      clearSavedOperatorSession();

      // Redirect immediately to main Website Home Page
      setWebsiteInitialView('overview');
      setHomeResetSignal((n) => n + 1);
      setViewMode('website');
      setActivityLoggerPage('Website Home');
      setAutoLogoutNotice(
        isOpLogout ? OPERATOR_INACTIVITY_LOGOUT_MESSAGE : CUSTOMER_INACTIVITY_LOGOUT_MESSAGE
      );
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };

    const scheduleTimer = () => {
      if (timeoutId) window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(performInactivityAutoLogout, activeInactivityTimeoutMs);
    };

    let lastRecordedEvent = 0;
    const handleUserActivity = () => {
      const now = Date.now();
      if (now - lastRecordedEvent < 500) return;
      lastRecordedEvent = now;
      lastActivityAtRef.current = now;
      scheduleTimer();
    };

    const handleVisibilityOrFocus = () => {
      if (document.hidden) return;
      const elapsed = Date.now() - lastActivityAtRef.current;
      if (elapsed >= activeInactivityTimeoutMs) {
        performInactivityAutoLogout();
      } else {
        const remaining = activeInactivityTimeoutMs - elapsed;
        if (timeoutId) window.clearTimeout(timeoutId);
        timeoutId = window.setTimeout(performInactivityAutoLogout, remaining);
      }
    };

    scheduleTimer();
    const activityEvents: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'click',
      'keydown',
      'scroll',
      'touchstart',
      'touchmove',
    ];
    activityEvents.forEach((evt) => {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    });
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      if (timeoutId) window.clearTimeout(timeoutId);
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, handleUserActivity);
      });
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [isAnySessionActive, activeInactivityTimeoutMs]);

  useEffect(() => {
    if (!autoLogoutNotice) return;
    const timer = window.setTimeout(() => setAutoLogoutNotice(''), 12000);
    return () => window.clearTimeout(timer);
  }, [autoLogoutNotice]);

  // Log initial site visit once per page load + capture uncaught runtime errors
  const visitLoggedRef = useRef(false);
  useEffect(() => {
    initAutoLiveLocation();
    if (!visitLoggedRef.current) {
      visitLoggedRef.current = true;
      void logVisitorSessionOnceToFirestore(getLiveLocationSnapshot().locationLabel);
      setActivityLoggerPage('Website Home');
      logActivity({
        category: 'visit',
        level: 'info',
        eventType: 'site_visit',
        title: 'Visitor Opened OneClick Site',
        message: loggedInCustomer
          ? `Returning subscriber ${loggedInCustomer.name} (${loggedInCustomer.userId}) visited the portal.`
          : 'New visitor landed on OneClick Internet Broadband website.',
        page: 'Website Home',
      });
    }

    const handleRuntimeError = (ev: ErrorEvent) => {
      logActivity({
        category: 'error',
        level: 'error',
        eventType: 'runtime_js_error',
        title: 'App Runtime Error',
        message: ev.message || 'Unhandled browser error',
        failureReason: ev.message || 'Unhandled browser error',
        errorCode: 'JS_RUNTIME_ERROR',
        metadata: {
          filename: ev.filename || '',
          lineno: ev.lineno || 0,
        },
      });
    };

    const handleUnhandledRejection = (ev: PromiseRejectionEvent) => {
      const reasonStr =
        ev.reason instanceof Error
          ? ev.reason.message
          : typeof ev.reason === 'string'
            ? ev.reason
            : 'Unhandled async error';
      logActivity({
        category: 'error',
        level: 'error',
        eventType: 'unhandled_promise_rejection',
        title: 'Async Request Error',
        message: reasonStr,
        failureReason: reasonStr,
        errorCode: 'UNHANDLED_REJECTION',
      });
    };

    window.addEventListener('error', handleRuntimeError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () => {
      window.removeEventListener('error', handleRuntimeError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      if (activeCustomerId) {
        window.localStorage.setItem(SESSION_STORAGE_KEY, activeCustomerId);
      } else {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [activeCustomerId]);

  useEffect(() => {
    if (!loggedInCustomer || authToken) return;
    let cancelled = false;
    const hydrateSession = async () => {
      const token = await requestCustomerSessionToken({
        mobile: loggedInCustomer.mobile,
        customerId: loggedInCustomer.id,
        userId: loggedInCustomer.userId,
      });
      if (!cancelled && token) {
        setAuthToken(token);
        hydrateServerPayments(loggedInCustomer.id, token);
      }
    };
    void hydrateSession();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedInCustomer?.id]);

  const hydrateServerPayments = (customerId: string, token?: string) => {
    if (!customerId || !token) return;
    void fetchServerPaymentsForAccount(customerId, token).then((serverPayments) => {
      if (serverPayments.length > 0) {
        store.mergeServerPayments(serverPayments);
      }
    });
  };

  // Live auto-sync: pull updated real UTR, Bank Reference Number & Operator verification status across Website & Customer App
  useEffect(() => {
    if (!loggedInCustomer?.id || !authToken) return;
    let lastPullAt = 0;
    const pullNow = (force = false) => {
      if (!force && document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (!force && lastPullAt > 0 && now - lastPullAt < 8_000) return;
      lastPullAt = now;
      hydrateServerPayments(loggedInCustomer.id, authToken);
    };
    pullNow(true);
    const timer = window.setInterval(() => pullNow(false), 25_000);
    const onFocus = () => pullNow(false);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedInCustomer?.id, authToken]);

  const handleSelectCustomerId = (id: string) => {
    setActiveCustomerId(id);
    if (!id) {
      setCachedCustomerProfile(null);
      clearCustomerSessionCache();
      setIsRegisteredSession(false);
      setAuthToken('');
      void signOutGoogleUser();
    }
  };

  const handleAuthenticatedSession = (customer: CustomerAccount, token?: string) => {
    // 0ms instant profile hydration + sessionStorage cache before background sync
    saveCachedCustomerProfile(customer);
    setCachedCustomerProfile(customer);
    setActiveCustomerId(customer.id);
    setIsRegisteredSession(true);
    if (token) {
      setAuthToken(token);
      hydrateServerPayments(customer.id, token);
    }
  };

  const handleLogoutCustomer = () => {
    if (loggedInCustomer) {
      logActivity({
        category: 'auth',
        level: 'info',
        eventType: 'customer_logout',
        title: 'Customer Signed Out',
        message: `${loggedInCustomer.name} (${loggedInCustomer.userId}) logged out from Customer App.`,
        userRole: 'customer',
        customerId: loggedInCustomer.id,
        customerUserId: loggedInCustomer.userId,
        customerName: loggedInCustomer.name,
        customerMobile: loggedInCustomer.mobile,
      });
    }
    setActiveCustomerId('');
    setCachedCustomerProfile(null);
    clearCustomerSessionCache();
    try {
      sessionStorage.removeItem('oneclick_customer_tab');
      sessionStorage.setItem('oneclick_active_view', 'home');
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    } catch {}
    setAuthToken('');
    setIsRegisteredSession(false);
    setPayingBillId(null);
    setInvoiceBillId(null);
    setWebsiteInitialView('overview');
    setViewMode('website');
    void signOutGoogleUser();
    void logoutFcmSubscriberIdentity();
  };

  /**
   * Opens the Google-only Customer Login modal directly (e.g. from website "Customer Login" button).
   * Once Google Sign-In succeeds, immediately logs the user in and opens the Customer Dashboard.
   */
  const handleOpenLoginModal = () => {
    if (loggedInCustomer) {
      handleOpenCustomerApp('overview', loggedInCustomer.id);
      return;
    }
    pendingAuthCallbackRef.current = null;
    setAuthPrompt({
      isOpen: true,
      paymentTitle: undefined,
      paymentSubtitle: undefined,
      prefill: undefined,
    });
  };

  /**
   * Enforces Google Sign-In before booking/payment so every payment & UTR is stored
   * exclusively under the customer's Google login.
   */
  const requireAuthForPayment = (
    options: {
      paymentTitle?: string;
      paymentSubtitle?: string;
      prefill?: PaymentAuthPrefill;
    },
    onAuthenticatedAction: (customer: CustomerAccount, token?: string) => void
  ) => {
    if (loggedInCustomer) {
      onAuthenticatedAction(loggedInCustomer, authToken || undefined);
      return;
    }
    pendingAuthCallbackRef.current = onAuthenticatedAction;
    setAuthPrompt({
      isOpen: true,
      paymentTitle: options.paymentTitle,
      paymentSubtitle: options.paymentSubtitle,
      prefill: options.prefill,
    });
  };

  const handlePaymentAuthSuccess = (customer: CustomerAccount, token?: string) => {
    logActivity({
      category: 'auth',
      level: 'success',
      eventType: 'customer_login_success',
      title: `Customer Signed In: ${customer.name}`,
      message: `Verified login for ${customer.name} (ID: ${customer.userId}, Mobile: ${customer.mobile}).`,
      userRole: 'customer',
      customerId: customer.id,
      customerUserId: customer.userId,
      customerName: customer.name,
      customerMobile: customer.mobile,
    });
    handleAuthenticatedSession(customer, token);
    setAuthPrompt((prev) => ({ ...prev, isOpen: false }));
    const cb = pendingAuthCallbackRef.current;
    pendingAuthCallbackRef.current = null;
    if (cb) {
      cb(customer, token);
    } else {
      // Standalone Sign In / Sign Up -> redirect directly to Customer Dashboard on web
      handleOpenCustomerApp('overview', customer.id);
    }
  };

  const handleClosePaymentAuth = () => {
    if (authPrompt.paymentTitle) {
      logActivity({
        category: 'auth',
        level: 'warning',
        eventType: 'payment_auth_cancelled',
        title: 'Login Cancelled Before Payment',
        message: `User closed login modal before completing: ${authPrompt.paymentTitle}`,
        failureReason: 'User closed login prompt before payment',
        errorCode: 'AUTH_CANCELLED',
      });
    }
    pendingAuthCallbackRef.current = null;
    setAuthPrompt((prev) => ({ ...prev, isOpen: false }));
  };

  const invoiceBill = invoiceBillId ? store.findBillById(invoiceBillId) : null;
  const invoiceCustomer = invoiceBill
    ? store.customers.find((c) => c.id === invoiceBill.customerId)
    : undefined;
  const invoiceLastPaidBill = invoiceBill
    ? store
        .getCustomerLastTwoBills(invoiceBill.customerId)
        .find((b) => b.status === 'paid') || null
    : null;

  const payingBill = payingBillId ? store.findBillById(payingBillId) : null;
  const payingCustomer = payingBill
    ? store.customers.find((c) => c.id === payingBill.customerId) || loggedInCustomer
    : loggedInCustomer;

  const latestGeneratedBill = latestGeneratedBillId
    ? store.findBillById(latestGeneratedBillId)
    : null;

  const handleConfirmPaymentWithBill = (
    billId: string,
    method: Parameters<typeof store.payBill>[1],
    customRef?: string,
    paidByCustomerId?: string,
    bankOrGatewayName?: string,
    token?: string,
    source?: string,
    preGeneratedTrackingNumber?: string,
    paytmProof?: PaytmVerificationProof
  ) => {
    const paid = store.payBill(
      billId,
      method,
      customRef,
      paidByCustomerId,
      bankOrGatewayName,
      token,
      source || paymentSource,
      preGeneratedTrackingNumber,
      paytmProof
    );
    if (paid) {
      setLatestGeneratedBillId(paid.id);
    }
    return paid;
  };

  const handleSubmitConnectionRequestWithBill = (
    payload: Parameters<typeof store.submitConnectionRequest>[0]
  ) => {
    const req = store.submitConnectionRequest(payload);
    if (req.generatedBillId) {
      setLatestGeneratedBillId(req.generatedBillId);
    }
    return req;
  };

  const handleOpenCustomerApp = (tab: AppTab = 'overview', customerId?: string) => {
    if (customerId) {
      setActiveCustomerId(customerId);
      setIsRegisteredSession(true);
    }
    setAppTab(tab);
    setViewMode('app');
    setActivityLoggerPage(`Customer App · ${tab}`);
    logActivity({
      category: 'navigation',
      level: 'info',
      eventType: 'open_customer_app',
      title: `Opened Customer App (${tab})`,
      message: `Switched to Customer Portal tab: ${tab}.`,
      page: `Customer App · ${tab}`,
    });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleBackToWebsite = () => {
    setWebsiteInitialView('overview');
    setViewMode('website');
    try {
      sessionStorage.setItem('oneclick_active_view', 'home');
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    } catch {}
    setActivityLoggerPage('Website Home');
    logActivity({
      category: 'navigation',
      level: 'info',
      eventType: 'open_website_home',
      title: 'Returned to Public Website',
      message: 'Navigated back to OneClick public website home.',
      page: 'Website Home',
    });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleOpenOperatorPortal = () => {
    setViewMode('operator');
    setActivityLoggerPage('Operator Portal');
    logActivity({
      category: 'navigation',
      level: 'info',
      eventType: 'open_operator_portal',
      title: 'Opened Operator Portal',
      message: 'Visitor/Admin navigated to the Operator Login / Portal screen.',
      page: 'Operator Portal',
    });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleLogoutOperator = () => {
    setOperatorAuthToken('');
    clearSavedOperatorSession();
    try {
      sessionStorage.removeItem('oneclick_operator_tab');
      sessionStorage.setItem('oneclick_active_view', 'home');
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    } catch {}
    setWebsiteInitialView('overview');
    setViewMode('website');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleRequestNewConnection = () => {
    setWebsiteInitialView('book');
    setViewMode('website');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleStartPayBill = (bill: BillRecord) => {
    const src = viewMode === 'app' ? 'Customer Portal — Bill Payment' : 'Public Website — Bill Payment';
    const knownCustomer =
      loggedInCustomer || store.customers.find((c) => c.id === bill.customerId);
    logActivity({
      category: 'payment',
      level: 'info',
      eventType: 'pay_bill_initiated',
      title: `Initiated Bill Payment: ${knownCustomer?.name || bill.customerName} (₹${bill.totalAmount})`,
      message: `${knownCustomer?.name || bill.customerName} (${knownCustomer?.userId || bill.customerUserId || 'Guest'} · ${knownCustomer?.mobile || bill.customerMobile || 'No Mobile'}) initiated payment for Invoice ${bill.invoiceNumber} (${bill.planName}).`,
      customerId: knownCustomer?.id || bill.customerId,
      customerUserId: knownCustomer?.userId || bill.customerUserId,
      customerName: knownCustomer?.name || bill.customerName,
      customerMobile: knownCustomer?.mobile || bill.customerMobile,
      locationArea: knownCustomer?.address,
      planName: bill.planName,
      paymentAmount: bill.totalAmount,
      paymentStatus: 'started',
      paymentMethod: 'PhonePe Standard Checkout',
      page: src,
      metadata: {
        invoiceNumber: bill.invoiceNumber,
        fullName: knownCustomer?.name || bill.customerName,
        mobile: knownCustomer?.mobile || bill.customerMobile || '',
        userId: knownCustomer?.userId || bill.customerUserId || '',
        planName: bill.planName,
        amount: bill.totalAmount,
        sourceOption: src,
      },
    });
    setPaymentSource(src);
    setInvoiceBillId(null);
    setPayingBillId(bill.id);
  };

  const handleRenewPlan = (
    customerId: string,
    overridePlanId?: string,
    durationMonths?: number
  ) => {
    const src =
      viewMode === 'app'
        ? 'Customer Portal — Plan Renewal'
        : 'Public Website — Fiber Plan Renewal';
    const directCustomer =
      loggedInCustomer || (customerId ? store.customers.find((c) => c.id === customerId) : undefined);

    if (directCustomer && viewMode === 'app') {
      const renewalBill = store.createRenewalBill(
        directCustomer.id,
        overridePlanId,
        durationMonths
      );
      if (renewalBill) {
        logActivity({
          category: 'payment',
          level: 'info',
          eventType: 'plan_renewal_initiated',
          title: `Initiated Plan Renewal: ${directCustomer.name} · ${renewalBill.planName} (₹${renewalBill.totalAmount})`,
          message: `${directCustomer.name} (${directCustomer.userId} · ${directCustomer.mobile}) started plan renewal for ${renewalBill.planName} (₹${renewalBill.totalAmount}).`,
          customerId: directCustomer.id,
          customerUserId: directCustomer.userId,
          customerName: directCustomer.name,
          customerMobile: directCustomer.mobile,
          locationArea: directCustomer.address,
          planName: renewalBill.planName,
          paymentAmount: renewalBill.totalAmount,
          paymentStatus: 'started',
          paymentMethod: 'Paytm Checkout',
          page: src,
          metadata: {
            invoiceNumber: renewalBill.invoiceNumber,
            fullName: directCustomer.name,
            mobile: directCustomer.mobile,
            userId: directCustomer.userId,
            planName: renewalBill.planName,
            months: durationMonths || renewalBill.planMonths || 1,
            amount: renewalBill.totalAmount,
            sourceOption: src,
          },
        });
        setPaymentSource(src);
        setInvoiceBillId(null);
        setPayingBillId(renewalBill.id);
      }
      return;
    }

    setWebsiteInitialView('plans');
    setViewMode('website');
  };

  const handlePayIptvPack = (iptvPackId: string) => {
    const src = viewMode === 'app' ? 'Customer Portal — One IPTV' : 'Public Website — One IPTV';
    if (loggedInCustomer && viewMode === 'app') {
      const iptvBill = store.createIptvBill(loggedInCustomer.id, iptvPackId);
      if (iptvBill) {
        logActivity({
          category: 'payment',
          level: 'info',
          eventType: 'iptv_payment_initiated',
          title: `Initiated IPTV Pack: ${loggedInCustomer.name} · ${iptvBill.planName} (₹${iptvBill.totalAmount})`,
          message: `${loggedInCustomer.name} (${loggedInCustomer.userId} · ${loggedInCustomer.mobile}) initiated IPTV payment for ${iptvBill.planName} (₹${iptvBill.totalAmount}).`,
          customerId: loggedInCustomer.id,
          customerUserId: loggedInCustomer.userId,
          customerName: loggedInCustomer.name,
          customerMobile: loggedInCustomer.mobile,
          planName: iptvBill.planName,
          paymentAmount: iptvBill.totalAmount,
          paymentStatus: 'started',
          paymentMethod: 'Paytm Checkout',
          page: src,
          metadata: {
            invoiceNumber: iptvBill.invoiceNumber,
            iptvPackId,
            fullName: loggedInCustomer.name,
            mobile: loggedInCustomer.mobile,
            userId: loggedInCustomer.userId,
            planName: iptvBill.planName,
            amount: iptvBill.totalAmount,
            sourceOption: src,
          },
        });
        setPaymentSource(src);
        setInvoiceBillId(null);
        setPayingBillId(iptvBill.id);
      }
      return;
    }
    setWebsiteInitialView('iptv');
    setViewMode('website');
  };

  const handleViewInvoice = (bill: BillRecord) => {
    logActivity({
      category: 'action',
      level: 'info',
      eventType: 'invoice_viewed',
      title: `Viewed Invoice #${bill.invoiceNumber}`,
      message: `Opened PDF/invoice preview for ${bill.customerName} (${bill.planName} · ₹${bill.totalAmount}).`,
      planName: bill.planName,
      paymentAmount: bill.totalAmount,
      customerName: bill.customerName,
      customerUserId: bill.customerUserId,
    });
    setPayingBillId(null);
    setInvoiceBillId(bill.id);
  };

  const handlePullToRefresh = async () => {
    const tasks: Promise<unknown>[] = [];
    if (viewMode === 'operator') {
      tasks.push(store.refreshCustomersFromFirestore(true));
    } else if (loggedInCustomer?.id && authToken) {
      tasks.push(
        fetchServerPaymentsForAccount(loggedInCustomer.id, authToken).then((serverPayments) => {
          if (serverPayments.length > 0) {
            store.mergeServerPayments(serverPayments);
          }
        })
      );
    }
    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  };

  return (
    <>
      <AppSplashScreen isAppMode={isAppMode} />
      <PullToRefreshLayer onRefresh={handlePullToRefresh} />
      <NetworkAlertSystem
        isOperatorPortal={viewMode === 'operator'}
        isAppMode={isAppMode}
        loggedInCustomer={loggedInCustomer}
      />
      <AppPermissionsModal isOperatorPortal={viewMode === 'operator'} />
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm no-print">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {autoLogoutNotice && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed top-[calc(0.75rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-1.5rem)] max-w-xl rounded-xl border-2 border-[#F96302] bg-[#0B1F51] px-4 py-3 text-white shadow-2xl flex items-start justify-between gap-3 no-print"
        >
          <div className="space-y-0.5 text-xs sm:text-sm leading-snug">
            <p className="font-bold text-[#FF9A4D]">Auto-Logout Security Alert</p>
            <p className="font-medium text-white">{autoLogoutNotice}</p>
          </div>
          <button
            type="button"
            onClick={() => setAutoLogoutNotice('')}
            aria-label="Close security alert"
            className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-bold text-white hover:bg-white/20 shrink-0 cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {viewMode === 'website' ? (
        <ErrorBoundary
          sectionTitle="OneClick Website"
          resetKeys={[viewMode, websiteInitialView]}
          onReset={() => setWebsiteInitialView('overview')}
          onBackToHome={handleBackToWebsite}
        >
          <PublicWebsite
            initialView={websiteInitialView}
            homeResetSignal={homeResetSignal}
            customers={store.customers}
            bills={store.bills}
            connectionRequests={store.connectionRequests}
            loggedInCustomer={loggedInCustomer}
            authToken={authToken}
            isRegisteredSession={effectiveRegisteredSession}
            onSetRegisteredSession={setIsRegisteredSession}
            onLogoutCustomer={handleLogoutCustomer}
            onRequireAuthForPayment={requireAuthForPayment}
            getCustomerLastTwoBills={store.getCustomerLastTwoBills}
            findCustomerByCredentials={store.findCustomerByCredentials}
            lookupCustomerWithFirestore={store.lookupCustomerWithFirestore}
            findBillById={store.findBillById}
            onUpdateCustomerContact={store.updateCustomerContact}
            onOpenCustomerApp={handleOpenCustomerApp}
            onOpenOperatorPortal={handleOpenOperatorPortal}
            onOpenLoginModal={handleOpenLoginModal}
            onStartPayBill={handleStartPayBill}
            onRenewPlan={handleRenewPlan}
            onPayIptvPack={handlePayIptvPack}
            onViewInvoice={handleViewInvoice}
            onSubmitConnectionRequest={handleSubmitConnectionRequestWithBill}
            onRecordStandalonePayment={store.recordStandalonePaymentEvent}
            onRegisterComplaint={store.registerComplaint}
            onSignUpCustomer={store.signUpCustomerAccount}
          />
        </ErrorBoundary>
      ) : viewMode === 'operator' ? (
        <ErrorBoundary
          sectionTitle="Operator / ISP Admin Portal"
          resetKeys={[viewMode, operatorAuthToken]}
          onReset={() => setOperatorAuthToken('')}
          onBackToHome={handleBackToWebsite}
        >
          <Suspense
            fallback={
              <div className="min-h-screen bg-[#060D1F] flex items-center justify-center text-white text-sm font-semibold">
                Loading Operator Portal...
              </div>
            }
          >
            <OperatorPortal
              operatorAuthToken={operatorAuthToken}
              onAuthenticated={(token) => {
                setOperatorAuthToken(token);
              }}
              onLogout={handleLogoutOperator}
              onBackToHome={handleBackToWebsite}
              customers={store.customers}
              bills={store.bills}
              complaints={store.complaints}
              connectionRequests={store.connectionRequests}
              allPayments={store.allPayments}
              onMergeServerPayments={store.mergeServerPayments}
              onMergeServerBookings={store.mergeServerBookings}
              onVerifyPaymentRecord={store.verifyPaymentRecord}
              getAccountPayments={store.getAccountPayments}
              findBillById={store.findBillById}
              onUpdateCustomerContact={store.updateCustomerContact}
              onCreateBill={store.createBillForCustomer}
              onCreateExtraBill={store.createExtraCustomBill}
              onUpdateExtraBill={store.updateExtraCustomBill}
              onDeleteExtraBill={store.deleteExtraCustomBill}
              onUpdateComplaint={store.updateComplaint}
              onUpdateConnectionStatus={store.updateConnectionRequestStatus}
              onExtendCustomerExpiry={store.extendCustomerExpiryForRenewal}
              onRegisterSubscriber={store.registerSubscriber}
              onBulkImportCustomers={store.bulkImportCustomers}
              firestoreSyncState={store.firestoreSyncState}
              onSyncSeedCustomersToFirestore={store.syncSeedCustomersToFirestore}
              onRefreshCustomersFromFirestore={store.refreshCustomersFromFirestore}
              onViewInvoice={handleViewInvoice}
            />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <ErrorBoundary
          sectionTitle="Customer Portal"
          resetKeys={[viewMode, activeCustomerId]}
          onBackToHome={handleBackToWebsite}
        >
          <Suspense
            fallback={
              <div className="min-h-screen bg-[#060D1F] flex items-center justify-center text-white text-sm font-semibold">
                Loading Customer Portal...
              </div>
            }
          >
            <CustomerApp
              activeTab={appTab}
              onTabChange={setAppTab}
              activeCustomerId={activeCustomerId}
              loggedInCustomerProfile={loggedInCustomer}
              onSelectCustomerId={handleSelectCustomerId}
              onAuthenticatedSession={handleAuthenticatedSession}
              customers={store.customers}
              bills={store.bills}
              complaints={store.complaints}
              connectionRequests={store.connectionRequests}
              latestGeneratedBill={latestGeneratedBill}
              getCustomerLastTwoBills={store.getCustomerLastTwoBills}
              getCustomerPaymentHistory={store.getCustomerPaymentHistory}
              getAccountPayments={store.getAccountPayments}
              findCustomerByCredentials={store.findCustomerByCredentials}
              lookupCustomerWithFirestore={store.lookupCustomerWithFirestore}
              lookupCustomerBySmartInput={store.lookupCustomerBySmartInput}
              findCustomerByEmail={store.findCustomerByEmail}
              onUpdateCustomerContact={store.updateCustomerContact}
              onBackToWebsite={handleBackToWebsite}
              onStartPayBill={handleStartPayBill}
              onRenewPlan={handleRenewPlan}
              onViewInvoice={handleViewInvoice}
              onRegisterComplaint={store.registerComplaint}
              onUpdateComplaint={store.updateComplaint}
              onSignInWithGoogle={store.signInOrCreateGoogleCustomer}
              onRequestNewConnection={handleRequestNewConnection}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {authPrompt.isOpen && (
        <Suspense fallback={null}>
          <PaymentAuthModal
            isOpen={authPrompt.isOpen}
            paymentTitle={authPrompt.paymentTitle}
            paymentSubtitle={authPrompt.paymentSubtitle}
            prefill={authPrompt.prefill}
            customers={store.customers}
            findCustomerByCredentials={store.findCustomerByCredentials}
            lookupCustomerWithFirestore={store.lookupCustomerWithFirestore}
            lookupCustomerBySmartInput={store.lookupCustomerBySmartInput}
            onSignInWithGoogle={store.signInOrCreateGoogleCustomer}
            onAuthenticated={handlePaymentAuthSuccess}
            onClose={handleClosePaymentAuth}
          />
        </Suspense>
      )}

      {invoiceBill && (
        <Suspense fallback={null}>
          <InvoiceModal
            bill={invoiceBill}
            lastPaidBill={invoiceLastPaidBill}
            customer={invoiceCustomer}
            onClose={() => setInvoiceBillId(null)}
            onPayNow={handleStartPayBill}
          />
        </Suspense>
      )}

      {payingBill && (
        <Suspense fallback={null}>
          <PaymentModal
            bill={payingBill}
            customer={payingCustomer}
            loggedInCustomer={loggedInCustomer}
            authToken={authToken}
            paymentSource={paymentSource}
            onClose={() => setPayingBillId(null)}
            onConfirmPayment={handleConfirmPaymentWithBill}
            onRecordFailedPayment={store.recordFailedPayment}
            onViewInvoice={handleViewInvoice}
            onViewPaymentHistory={() =>
              handleOpenCustomerApp('history', payingCustomer?.id || loggedInCustomer?.id)
            }
          />
        </Suspense>
      )}

      <FloatingDownloadAppBanner />
      <OfflineIndicator />
    </>
  );
}
