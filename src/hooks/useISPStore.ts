import { useCallback, useState } from 'react';
import {
  BROADBAND_PLANS,
  COMPANY_INFO,
  ONE_IPTV_PACKS,
} from '../data/ispData';
import { DAILY_STATUS_PDF_CUSTOMERS } from '../data/dailyStatusPdfCustomers';
import {
  computeExtendedExpiryIso,
  extendCustomerExpiryInFirestore,
  fetchAllFirestoreCustomers,
  findFirestoreCustomerByIdentifier,
  findFirestoreCustomerByLogin,
  FirestoreCustomerRow,
  FirestoreCustomerUpsertPayload,
  insertFirestoreBooking,
  submitCustomUpiPaymentToFirestore,
  updateFirestoreBookingStatus,
  updateFirestorePaymentDecision,
  upsertFirestoreCustomers,
  upsertSingleFirestoreCustomer,
} from '../firestoreDb';
import {
  BillRecord,
  BookingDocuments,
  BookingGpsLocation,
  BookingKycDocs,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintRecord,
  ComplaintStatus,
  ConnectionRequest,
  CustomerAccount,
  CustomerPaymentRecord,
  CustomerPaymentStatus,
  CustomerPaymentType,
  PaymentMethod,
} from '../types/isp';
import {
  buildCustomerAccountFromPdfRow,
  EditableCustomerImportRow,
  formatShortDateIndia,
} from '../utils/customerPlanHelpers';
import { GoogleAccountProfile, PaytmVerificationProof } from '../utils/paymentGateway';
import { sanitizeMobile10, sanitizeUserId } from '../utils/securitySanitizer';
import {
  generateNewBookTrackingId,
  generateRenewTrackingId,
} from '../utils/trackingIdGenerator';
import { buildBookingInvoiceBill } from '../utils/invoiceDownload';

export interface BulkCustomerImportResult {
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  totalCount?: number;
  syncedToFirestore?: boolean;
  firestoreSynced: boolean;
  firestoreCount: number;
  firestoreError?: string;
  error?: string;
}

export interface FirestoreCustomersSyncState {
  loading: boolean;
  syncing: boolean;
  lastSyncedAt?: string;
  lastError?: string;
  source: 'firestore' | 'local';
}

const CUSTOMERS_STORAGE_KEY = 'oneclick_isp_customers_v2';
const BILLS_STORAGE_KEY = 'oneclick_isp_bills_v2';
const COMPLAINTS_STORAGE_KEY = 'oneclick_isp_complaints_v2';
const REQUESTS_STORAGE_KEY = 'oneclick_isp_requests_v2';
const PAYMENTS_STORAGE_KEY = 'oneclick_isp_payments_v2';

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function mapFirestoreRowToAccount(row: FirestoreCustomerRow): CustomerAccount {
  const speedMatch = row.plan_name.match(/(\d+)\s*Mbps/i);
  const speedMbps = speedMatch ? Number(speedMatch[1]) : 50;
  return {
    id: String(row.id || row.user_id),
    userId: row.user_id,
    accountNumber: `OC-${row.user_id.toUpperCase()}`,
    name: row.customer_name || row.user_id,
    mobile: row.mobile || '',
    email: row.email || row.registered_email || '',
    address: row.address || 'Kalyan East, Maharashtra 421306',
    area: 'Kalyan East',
    pincode: '421306',
    status: row.status === 'expired' ? 'Expired' : 'Active',
    connectionStatus: row.status === 'expired' ? 'expired' : 'active',
    planName: row.plan_name || '50 Mbps Unlimited Fiber',
    speedMbps,
    planValidityDays: 30,
    monthlyTariff: 500,
    planStartDate: formatShortDateIndia(row.created_at || new Date()),
    expiryDate: formatShortDateIndia(row.expiry_date || new Date()),
  };
}

function mapAccountToFirestorePayload(acc: CustomerAccount): FirestoreCustomerUpsertPayload {
  return {
    user_id: acc.userId,
    customer_name: acc.name,
    mobile: acc.mobile,
    address: acc.address,
    plan_name: acc.planName,
    expiry_date: acc.expiryDate,
    status:
      acc.status?.toLowerCase() === 'expired'
        ? 'expired'
        : acc.status?.toLowerCase() === 'suspended'
          ? 'suspended'
          : 'active',
  };
}

export function useISPStore() {
  const [customers, setCustomers] = useState<CustomerAccount[]>(() => {
    const stored = loadJson<CustomerAccount[]>(CUSTOMERS_STORAGE_KEY, []);
    return stored.length > 0 ? stored : DAILY_STATUS_PDF_CUSTOMERS;
  });
  const [bills, setBills] = useState<BillRecord[]>(() =>
    loadJson<BillRecord[]>(BILLS_STORAGE_KEY, [])
  );
  const [complaints, setComplaints] = useState<ComplaintRecord[]>(() =>
    loadJson<ComplaintRecord[]>(COMPLAINTS_STORAGE_KEY, [])
  );
  const [connectionRequests, setConnectionRequests] = useState<ConnectionRequest[]>(() =>
    loadJson<ConnectionRequest[]>(REQUESTS_STORAGE_KEY, [])
  );
  const [allPayments, setAllPayments] = useState<CustomerPaymentRecord[]>(() =>
    loadJson<CustomerPaymentRecord[]>(PAYMENTS_STORAGE_KEY, [])
  );
  const [firestoreSyncState, setFirestoreSyncState] = useState<FirestoreCustomersSyncState>({
    loading: false,
    syncing: false,
    source: 'local',
  });

  const persistCustomers = useCallback((next: CustomerAccount[]) => {
    setCustomers(next);
    saveJson(CUSTOMERS_STORAGE_KEY, next);
  }, []);

  const persistBills = useCallback((next: BillRecord[]) => {
    setBills(next);
    saveJson(BILLS_STORAGE_KEY, next.slice(0, 300));
  }, []);

  const persistComplaints = useCallback((next: ComplaintRecord[]) => {
    setComplaints(next);
    saveJson(COMPLAINTS_STORAGE_KEY, next.slice(0, 200));
  }, []);

  const persistRequests = useCallback((next: ConnectionRequest[]) => {
    setConnectionRequests(next);
    saveJson(REQUESTS_STORAGE_KEY, next.slice(0, 200));
  }, []);

  const persistPayments = useCallback((next: CustomerPaymentRecord[]) => {
    setAllPayments(next);
    saveJson(PAYMENTS_STORAGE_KEY, next.slice(0, 300));
  }, []);

  const loadAllCustomersForOperator = useCallback(async () => {
    setFirestoreSyncState((prev) => ({ ...prev, loading: true, lastError: undefined }));
    const res = await fetchAllFirestoreCustomers();
    if (res.ok && res.rows.length > 0) {
      const mapped = res.rows.map(mapFirestoreRowToAccount);
      persistCustomers(mapped);
      setFirestoreSyncState({
        loading: false,
        syncing: false,
        lastSyncedAt: new Date().toISOString(),
        source: 'firestore',
      });
    } else {
      setFirestoreSyncState((prev) => ({
        ...prev,
        loading: false,
        lastError: res.error,
      }));
    }
  }, [persistCustomers]);

  const refreshCustomersFromFirestore = useCallback(
    async (_force = true): Promise<{ ok: boolean; count: number; error?: string }> => {
      setFirestoreSyncState((prev) => ({ ...prev, loading: true }));
      const res = await fetchAllFirestoreCustomers();
      if (res.ok && res.rows.length > 0) {
        const mapped = res.rows.map(mapFirestoreRowToAccount);
        persistCustomers(mapped);
        setFirestoreSyncState({
          loading: false,
          syncing: false,
          lastSyncedAt: new Date().toISOString(),
          source: 'firestore',
        });
        return { ok: true, count: mapped.length };
      }
      setFirestoreSyncState((prev) => ({ ...prev, loading: false, lastError: res.error }));
      return { ok: false, count: customers.length, error: res.error };
    },
    [customers.length, persistCustomers]
  );

  const syncSeedCustomersToFirestore = useCallback(async (): Promise<{
    ok: boolean;
    syncedCount: number;
    totalRemoteCount: number;
    error?: string;
  }> => {
    setFirestoreSyncState((prev) => ({ ...prev, syncing: true, lastError: undefined }));
    const res = await upsertFirestoreCustomers(customers.map(mapAccountToFirestorePayload));
    setFirestoreSyncState({
      loading: false,
      syncing: false,
      lastSyncedAt: res.ok ? new Date().toISOString() : undefined,
      lastError: res.error,
      source: res.ok ? 'firestore' : 'local',
    });
    return {
      ok: res.ok,
      syncedCount: res.upsertedCount || 0,
      totalRemoteCount: res.upsertedCount || customers.length,
      error: res.error,
    };
  }, [customers]);

  const findBillById = useCallback(
    (billId: string): BillRecord | null => bills.find((b) => b.id === billId) || null,
    [bills]
  );

  const getCustomerLastTwoBills = useCallback(
    (customerId: string): BillRecord[] =>
      bills.filter((b) => b.customerId === customerId).slice(0, 2),
    [bills]
  );

  const getCustomerPaymentHistory = useCallback(
    (customerId: string): BillRecord[] =>
      bills.filter((b) => b.customerId === customerId),
    [bills]
  );

  const getAccountPayments = useCallback(
    (accountCustomerId: string): CustomerPaymentRecord[] =>
      allPayments.filter(
        (p) =>
          p.customerId === accountCustomerId ||
          p.userId === accountCustomerId
      ),
    [allPayments]
  );

  const findCustomerByCredentials = useCallback(
    (
      userIdInput: string,
      mobileInput: string,
      requireBoth = false
    ): { customer?: CustomerAccount; error?: string } => {
      const uid = sanitizeUserId(userIdInput, 80).toLowerCase();
      const mob = sanitizeMobile10(mobileInput);
      const found = customers.find((c) => {
        const uidMatch = Boolean(uid && c.userId.toLowerCase() === uid);
        const mobMatch = Boolean(mob && sanitizeMobile10(c.mobile) === mob);
        return requireBoth ? uidMatch && mobMatch : uidMatch || mobMatch;
      });
      return found
        ? { customer: found }
        : { error: 'No subscriber found matching these credentials.' };
    },
    [customers]
  );

  const lookupCustomerWithFirestore = useCallback(
    async (
      userIdInput: string,
      mobileInput: string
    ): Promise<{ customer?: CustomerAccount; error?: string; fromFirestore?: boolean }> => {
      const local = findCustomerByCredentials(userIdInput, mobileInput, false);
      if (local.customer) return local;
      const remote = await findFirestoreCustomerByLogin({
        userId: userIdInput,
        mobile: mobileInput,
      });
      if (remote.row) {
        return { customer: mapFirestoreRowToAccount(remote.row), fromFirestore: true };
      }
      return { error: remote.error || local.error };
    },
    [findCustomerByCredentials]
  );

  const lookupCustomerBySmartInput = useCallback(
    async (
      rawInput: string
    ): Promise<{ customer?: CustomerAccount; error?: string; fromFirestore?: boolean }> => {
      const trim = rawInput.trim();
      const local = findCustomerByCredentials(trim, trim, false);
      if (local.customer) return local;
      const remote = await findFirestoreCustomerByIdentifier(trim);
      if (remote.row) {
        return { customer: mapFirestoreRowToAccount(remote.row), fromFirestore: true };
      }
      return { error: remote.error || 'Subscriber record not found.' };
    },
    [findCustomerByCredentials]
  );

  const findCustomerByEmail = useCallback(
    (email: string): CustomerAccount | undefined => {
      const clean = email.trim().toLowerCase();
      return clean
        ? customers.find((c) => (c.email || '').trim().toLowerCase() === clean)
        : undefined;
    },
    [customers]
  );

  const updateCustomerContact = useCallback(
    (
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
    ): CustomerAccount | null => {
      let updated: CustomerAccount | null = null;
      const next = customers.map((c) => {
        if (c.id !== customerId) return c;
        updated = {
          ...c,
          name: updates.name || c.name,
          address: updates.address || c.address,
          mobile: sanitizeMobile10(updates.mobile) || c.mobile,
          email: updates.email ?? c.email,
          area: updates.city || c.area,
          city: updates.city ?? c.city,
          latitude: updates.latitude ?? c.latitude,
          longitude: updates.longitude ?? c.longitude,
          planId: updates.planId ?? c.planId,
          status: updates.connectionStatus ?? c.status,
          connectionStatus: updates.connectionStatus ?? c.connectionStatus,
        };
        return updated;
      });
      if (updated) {
        persistCustomers(next);
        void upsertSingleFirestoreCustomer(mapAccountToFirestorePayload(updated)).catch(() => {});
      }
      return updated;
    },
    [customers, persistCustomers]
  );

  const createBillForCustomer = useCallback(
    (payload: {
      customerId: string;
      billingPeriod: string;
      dueDate: string;
      baseAmount: number;
      planMonths?: number;
      speedMbps?: number;
      planName?: string;
      planCode?: string;
    }): BillRecord | null => {
      const cust = customers.find((c) => c.id === payload.customerId);
      if (!cust) return null;
      const months = payload.planMonths || 1;
      const nowIso = new Date().toISOString().slice(0, 10);
      const newBill: BillRecord = {
        id: `bill-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        invoiceNumber: `INV-OC-${Date.now().toString().slice(-6)}`,
        customerId: cust.id,
        customerUserId: cust.userId,
        customerName: cust.name,
        customerMobile: cust.mobile,
        customerAddress: cust.address,
        planName: payload.planName || cust.planName,
        planCode: payload.planCode || cust.planCode,
        planMonths: months,
        validityDays: months * 30,
        speedMbps: payload.speedMbps || cust.speedMbps || 50,
        billingPeriod: payload.billingPeriod,
        issueDate: nowIso,
        dueDate: payload.dueDate || nowIso,
        baseAmount: payload.baseAmount,
        cgstAmount: 0,
        sgstAmount: 0,
        totalAmount: payload.baseAmount,
        status: 'pending',
        billType: 'manual',
      };
      persistBills([newBill, ...bills]);
      return newBill;
    },
    [bills, customers, persistBills]
  );

  const createRenewalBill = useCallback(
    (customerId: string, overridePlanId?: string, durationMonths = 1): BillRecord | null => {
      const cust = customers.find((c) => c.id === customerId);
      if (!cust) return null;
      const plan =
        BROADBAND_PLANS.find((p) => p.id === overridePlanId) ||
        BROADBAND_PLANS.find((p) => p.speedMbps === cust.speedMbps) ||
        BROADBAND_PLANS[1];
      const rate =
        plan.tenureRates.find((r) => r.months === durationMonths) || plan.tenureRates[0];
      const nowIso = new Date().toISOString().slice(0, 10);
      const bill: BillRecord = {
        id: `bill-ren-${Date.now()}`,
        invoiceNumber: `INV-REN-${Date.now().toString().slice(-6)}`,
        customerId: cust.id,
        customerUserId: cust.userId,
        customerName: cust.name,
        customerMobile: cust.mobile,
        customerAddress: cust.address,
        planName: `${plan.name} (${rate.label})`,
        planMonths: rate.months,
        validityDays: rate.months * 30,
        speedMbps: plan.speedMbps,
        billingPeriod: rate.label,
        issueDate: nowIso,
        dueDate: nowIso,
        baseAmount: rate.totalPrice,
        cgstAmount: 0,
        sgstAmount: 0,
        totalAmount: rate.totalPrice,
        status: 'pending',
        billType: 'renewal',
      };
      persistBills([bill, ...bills]);
      return bill;
    },
    [bills, customers, persistBills]
  );

  const createIptvBill = useCallback(
    (customerId: string, iptvPackId: string): BillRecord | null => {
      const cust = customers.find((c) => c.id === customerId);
      const pack = ONE_IPTV_PACKS.find((p) => p.id === iptvPackId) || ONE_IPTV_PACKS[0];
      if (!cust) return null;
      const nowIso = new Date().toISOString().slice(0, 10);
      const bill: BillRecord = {
        id: `bill-iptv-${Date.now()}`,
        invoiceNumber: `INV-IPTV-${Date.now().toString().slice(-6)}`,
        customerId: cust.id,
        customerUserId: cust.userId,
        customerName: cust.name,
        customerMobile: cust.mobile,
        customerAddress: cust.address,
        planName: `${pack.name} (${pack.durationLabel})`,
        speedMbps: cust.speedMbps || 50,
        billingPeriod: pack.durationLabel,
        issueDate: nowIso,
        dueDate: nowIso,
        baseAmount: pack.price,
        cgstAmount: 0,
        sgstAmount: 0,
        totalAmount: pack.price,
        status: 'pending',
        billType: 'iptv',
      };
      persistBills([bill, ...bills]);
      return bill;
    },
    [bills, customers, persistBills]
  );

  const createExtraCustomBill = useCallback(
    (payload: {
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
    }): BillRecord => {
      const nowIso = new Date().toISOString().slice(0, 10);
      const bill: BillRecord = {
        id: `extra-${Date.now()}`,
        invoiceNumber: payload.invoiceNumber || `INV-OC-${Date.now().toString().slice(-6)}`,
        customerId: payload.userId || payload.mobile,
        customerUserId: payload.userId,
        customerName: payload.name,
        customerMobile: payload.mobile,
        customerAddress: payload.address,
        planName: payload.planName,
        speedMbps: payload.speedMbps || 50,
        billingPeriod: payload.planValidity || 'Custom Bill',
        planValidity: payload.planValidity,
        planExpiryDate: payload.expiryDate,
        issueDate: payload.issueDate || nowIso,
        dueDate: payload.expiryDate || nowIso,
        baseAmount: payload.amount,
        cgstAmount: 0,
        sgstAmount: 0,
        totalAmount: payload.amount,
        status: payload.paymentStatus || 'paid',
        paymentMethod: payload.paymentMode || 'CASH',
        transactionRef: payload.transactionRef,
        utrNumber: payload.transactionRef,
        billType: 'manual',
        isExtraBill: true,
      };
      persistBills([bill, ...bills]);
      return bill;
    },
    [bills, persistBills]
  );

  const updateExtraCustomBill = useCallback(
    (
      billId: string,
      payload: Parameters<typeof createExtraCustomBill>[0]
    ): BillRecord | null => {
      let updated: BillRecord | null = null;
      const next = bills.map((b) => {
        if (b.id !== billId) return b;
        updated = {
          ...b,
          invoiceNumber: payload.invoiceNumber || b.invoiceNumber,
          customerUserId: payload.userId,
          customerName: payload.name,
          customerMobile: payload.mobile,
          customerAddress: payload.address,
          planName: payload.planName,
          speedMbps: payload.speedMbps || b.speedMbps,
          planValidity: payload.planValidity,
          planExpiryDate: payload.expiryDate,
          baseAmount: payload.amount,
          totalAmount: payload.amount,
          status: payload.paymentStatus || b.status,
          paymentMethod: payload.paymentMode || b.paymentMethod,
          transactionRef: payload.transactionRef,
        };
        return updated;
      });
      if (updated) persistBills(next);
      return updated;
    },
    [bills, persistBills]
  );

  const deleteExtraCustomBill = useCallback(
    (billId: string) => {
      persistBills(bills.filter((b) => b.id !== billId));
    },
    [bills, persistBills]
  );

  const payBill = useCallback(
    (
      billId: string,
      method: PaymentMethod,
      customRef?: string,
      paidByCustomerId?: string,
      _bankOrGatewayName?: string,
      _token?: string,
      source?: string,
      preGeneratedTrackingNumber?: string,
      paytmProof?: PaytmVerificationProof
    ): BillRecord | null => {
      const target = bills.find((b) => b.id === billId);
      if (!target) return null;
      const cust = customers.find(
        (c) => c.id === (paidByCustomerId || target.customerId)
      );
      const utr = paytmProof?.utrNumber || customRef || `UPI${Date.now().toString().slice(-8)}`;
      const tracking =
        preGeneratedTrackingNumber ||
        generateRenewTrackingId(cust?.mobile || target.customerMobile, [], cust?.userId);
      const nowIso = new Date().toISOString();

      const paidBill: BillRecord = {
        ...target,
        status: 'paid',
        paidDate: nowIso.slice(0, 10),
        paymentMethod: method,
        transactionRef: utr,
        utrNumber: utr,
        trackingNumber: tracking,
      };
      persistBills(bills.map((b) => (b.id === billId ? paidBill : b)));

      const payRow: CustomerPaymentRecord = {
        id: `pay-${Date.now()}`,
        trackingId: tracking,
        trackingNumber: tracking,
        orderId: paidBill.invoiceNumber,
        customerId: cust?.id || target.customerId,
        userId: cust?.userId || target.customerUserId,
        customerName: cust?.name || target.customerName,
        mobile: cust?.mobile || target.customerMobile || '',
        email: cust?.email || 'guest@oneclickbroadband.in',
        address: cust?.address || target.customerAddress || COMPANY_INFO.serviceRegion,
        planName: paidBill.planName,
        amount: paidBill.totalAmount,
        paymentMethod: method,
        utrNumber: utr,
        status: 'pending',
        paymentType: paidBill.billType || 'renewal',
        createdAt: nowIso,
        source,
      };
      persistPayments([payRow, ...allPayments]);

      if (/^\d{12}$/.test(utr.replace(/\D/g, ''))) {
        void submitCustomUpiPaymentToFirestore({
          orderId: paidBill.invoiceNumber,
          trackingId: tracking,
          orderType: 'plan_renewal',
          userId: payRow.userId,
          userEmail: payRow.email || 'guest@oneclickbroadband.in',
          customerName: payRow.customerName,
          customerMobile: payRow.mobile,
          address: payRow.address,
          planName: payRow.planName,
          amount: payRow.amount,
          utrNumber: utr.replace(/\D/g, ''),
        }).catch(() => {});
      }

      return paidBill;
    },
    [allPayments, bills, customers, persistBills, persistPayments]
  );

  const recordFailedPayment = useCallback(
    (
      billId: string,
      method: PaymentMethod,
      failureReason: string,
      customRef?: string,
      paidByCustomerId?: string,
      bankOrGatewayName?: string,
      _authToken?: string,
      status: 'failed' | 'error' = 'failed',
      errorCode?: string,
      source?: string,
      preGeneratedTrackingNumber?: string
    ): CustomerPaymentRecord | null => {
      const target = bills.find((b) => b.id === billId);
      const cust = customers.find(
        (c) => c.id === (paidByCustomerId || target?.customerId)
      );
      const rec: CustomerPaymentRecord = {
        id: `pay-fail-${Date.now()}`,
        billId,
        trackingId: preGeneratedTrackingNumber,
        trackingNumber: preGeneratedTrackingNumber,
        customerId: cust?.id || paidByCustomerId || target?.customerId,
        userId: cust?.userId || target?.customerUserId,
        customerName: cust?.name || target?.customerName || 'Customer',
        mobile: cust?.mobile || target?.customerMobile || '',
        planName: target?.planName || 'Broadband Payment',
        amount: target?.totalAmount || 0,
        paymentMethod: method,
        bankOrGatewayName,
        utrNumber: customRef,
        status,
        failureReason,
        errorCode,
        adminRemark: failureReason,
        source,
        createdAt: new Date().toISOString(),
      };
      persistPayments([rec, ...allPayments]);
      return rec;
    },
    [allPayments, bills, customers, persistPayments]
  );

  const recordStandalonePaymentEvent = useCallback(
    (payload: {
      customerId?: string;
      userId?: string;
      mobile?: string;
      name?: string;
      paymentType: CustomerPaymentType;
      description: string;
      planName: string;
      amount: number;
      paymentMethod: PaymentMethod;
      bankOrGatewayName?: string;
      customRef?: string;
      trackingNumber?: string;
      status: CustomerPaymentStatus;
      failureReason?: string;
      errorCode?: string;
      source?: string;
      authToken?: string;
    }): CustomerPaymentRecord => {
      const rec: CustomerPaymentRecord = {
        id: `pay-evt-${Date.now()}`,
        trackingId: payload.trackingNumber,
        trackingNumber: payload.trackingNumber,
        orderId: payload.trackingNumber,
        customerId: payload.customerId,
        userId: payload.userId,
        customerName: payload.name || 'Customer',
        mobile: payload.mobile || '',
        planName: payload.planName || payload.description,
        amount: payload.amount,
        paymentMethod: payload.paymentMethod,
        bankOrGatewayName: payload.bankOrGatewayName,
        utrNumber: payload.customRef,
        status: payload.status,
        paymentType: payload.paymentType,
        adminRemark: payload.failureReason,
        source: payload.source,
        createdAt: new Date().toISOString(),
      };
      persistPayments([rec, ...allPayments]);
      return rec;
    },
    [allPayments, persistPayments]
  );

  const submitConnectionRequest = useCallback(
    (payload: {
      fullName: string;
      mobile: string;
      email?: string;
      area?: string;
      address: string;
      pincode: string;
      latitude?: number;
      longitude?: number;
      gpsLocation?: BookingGpsLocation;
      mapsUrl?: string;
      planName: string;
      planMonthlyPrice: number;
      paymentMethod: PaymentMethod;
      customRef?: string;
      utrNumber?: string;
      trackingNumber?: string;
      bankOrGatewayName?: string;
      accountCustomerId?: string;
      kycDocuments?: BookingDocuments;
      kycDocs?: BookingKycDocs;
      authToken?: string;
      paytmProof?: PaytmVerificationProof;
    }): ConnectionRequest => {
      const cleanMob = sanitizeMobile10(payload.mobile);
      const tracking =
        payload.trackingNumber || generateNewBookTrackingId(cleanMob, []);
      const utr = payload.utrNumber || payload.customRef || payload.paytmProof?.utrNumber;
      const nowIso = new Date().toISOString();

      const invoiceBill = buildBookingInvoiceBill({
        id: tracking,
        trackingId: tracking,
        trackingNumber: tracking,
        customerName: payload.fullName,
        mobile: cleanMob || payload.mobile,
        address: payload.address,
        planName: payload.planName,
        amount: COMPANY_INFO.bookingFeeAmount,
        paymentMethod: payload.paymentMethod,
        utrNumber: utr,
      });
      persistBills([invoiceBill, ...bills]);

      const resolvedLat = payload.gpsLocation?.lat ?? payload.gpsLocation?.latitude ?? payload.latitude;
      const resolvedLng = payload.gpsLocation?.lng ?? payload.gpsLocation?.longitude ?? payload.longitude;

      const req: ConnectionRequest = {
        id: tracking,
        trackingId: tracking,
        trackingNumber: tracking,
        bookingRef: tracking,
        generatedBillId: invoiceBill.id,
        fullName: payload.fullName,
        mobile: cleanMob || payload.mobile,
        email: payload.email,
        address: payload.address,
        area: payload.area || 'Kalyan East',
        pincode: payload.pincode || '421306',
        planName: payload.planName,
        planMonthlyPrice: payload.planMonthlyPrice,
        monthlyTariff: payload.planMonthlyPrice,
        bookingFeeAmount: COMPANY_INFO.bookingFeeAmount,
        paymentStatus: utr ? 'Submitted' : 'Pending',
        utrNumber: utr,
        status: 'Pending',
        gpsLocation:
          payload.gpsLocation ||
          (resolvedLat !== undefined && resolvedLng !== undefined
            ? {
                lat: resolvedLat,
                lng: resolvedLng,
                latitude: resolvedLat,
                longitude: resolvedLng,
                mapsUrl: payload.mapsUrl,
              }
            : null),
        kycDocs: payload.kycDocs || payload.kycDocuments || null,
        documents: payload.kycDocuments || payload.kycDocs || null,
        kycDocuments: payload.kycDocuments || payload.kycDocs || null,
        createdAt: nowIso,
      };
      persistRequests([req, ...connectionRequests]);

      void insertFirestoreBooking({
        booking_type: 'new_connection',
        tracking_id: tracking,
        customer_name: req.fullName,
        mobile: req.mobile,
        address: req.address,
        pincode: req.pincode,
        plan_name: req.planName,
        amount: req.bookingFeeAmount,
        payment_status: req.paymentStatus || 'Pending',
        transaction_id: utr || tracking,
        status: 'Pending',
        latitude: resolvedLat,
        longitude: resolvedLng,
        mapsUrl: payload.mapsUrl,
        gpsLocation:
          resolvedLat !== undefined && resolvedLng !== undefined
            ? {
                lat: resolvedLat,
                lng: resolvedLng,
                address: req.address,
              }
            : undefined,
        kycDocs: (req.kycDocs || undefined) as never,
      }).catch(() => {});

      return req;
    },
    [bills, connectionRequests, persistBills, persistRequests]
  );

  const updateConnectionRequestStatus = useCallback(
    (reqId: string, status: ConnectionRequest['status'], adminRemark?: string) => {
      persistRequests(
        connectionRequests.map((r) =>
          r.id === reqId || r.trackingId === reqId
            ? { ...r, status, notes: adminRemark ?? r.notes, updatedAt: new Date().toISOString() }
            : r
        )
      );
      void updateFirestoreBookingStatus(reqId, { status, admin_remark: adminRemark }).catch(
        () => {}
      );
    },
    [connectionRequests, persistRequests]
  );

  const registerComplaint = useCallback(
    (payload: {
      customerId: string;
      category: ComplaintCategory;
      priority: ComplaintPriority;
      preferredSlot: string;
      description: string;
    }): ComplaintRecord | null => {
      const cust = customers.find((c) => c.id === payload.customerId);
      const nowIso = new Date().toISOString();
      const ticket: ComplaintRecord = {
        id: `tkt-${Date.now()}`,
        ticketNumber: `OC-TKT-${Date.now().toString().slice(-6)}`,
        customerId: payload.customerId,
        customerUserId: cust?.userId,
        customerName: cust?.name || 'Subscriber',
        mobile: cust?.mobile || '',
        address: cust?.address,
        category: payload.category,
        priority: payload.priority,
        preferredSlot: payload.preferredSlot,
        description: payload.description,
        status: 'Open',
        updates: [],
        createdAt: nowIso,
      };
      persistComplaints([ticket, ...complaints]);
      return ticket;
    },
    [complaints, customers, persistComplaints]
  );

  const updateComplaint = useCallback(
    (
      complaintId: string,
      status: ComplaintStatus,
      note: string,
      _author?: string,
      assignedEngineer?: string
    ) => {
      persistComplaints(
        complaints.map((c) =>
          c.id === complaintId
            ? {
                ...c,
                status,
                resolutionNote: note || c.resolutionNote,
                assignedTechnician: assignedEngineer || c.assignedTechnician,
                assignedEngineer: assignedEngineer || c.assignedEngineer,
                updatedAt: new Date().toISOString(),
              }
            : c
        )
      );
    },
    [complaints, persistComplaints]
  );

  const mergeServerPayments = useCallback(
    (incoming: CustomerPaymentRecord[]) => {
      if (!Array.isArray(incoming) || incoming.length === 0) return;
      const map = new Map<string, CustomerPaymentRecord>();
      for (const p of [...allPayments, ...incoming]) {
        map.set(p.id || p.orderId || `${p.mobile}-${p.createdAt}`, p);
      }
      persistPayments(Array.from(map.values()));
    },
    [allPayments, persistPayments]
  );

  const mergeServerBookings = useCallback(
    (incoming: ConnectionRequest[]) => {
      if (!Array.isArray(incoming) || incoming.length === 0) return;
      const map = new Map<string, ConnectionRequest>();
      for (const b of [...connectionRequests, ...incoming]) {
        map.set(b.id || b.trackingId || `${b.mobile}-${b.createdAt}`, b);
      }
      persistRequests(Array.from(map.values()));
    },
    [connectionRequests, persistRequests]
  );

  const verifyPaymentRecord = useCallback(
    (
      payment: CustomerPaymentRecord,
      decision: 'success' | 'failed',
      rejectionReason?: string,
      realRefs?: {
        utrNumber?: string;
        bankReferenceNumber?: string;
        transactionRef?: string;
      }
    ) => {
      const nextStatus: CustomerPaymentStatus = decision === 'success' ? 'completed' : 'rejected';
      persistPayments(
        allPayments.map((p) =>
          p.id === payment.id
            ? {
                ...p,
                status: nextStatus,
                utrNumber: realRefs?.utrNumber || p.utrNumber,
                adminRemark: rejectionReason ?? p.adminRemark,
                updatedAt: new Date().toISOString(),
              }
            : p
        )
      );
      void updateFirestorePaymentDecision(
        {
          id: payment.id,
          order_id: payment.orderId || payment.id,
          tracking_id: payment.trackingId,
          utr_number: realRefs?.utrNumber || payment.utrNumber,
          admin_remark: rejectionReason,
        },
        decision === 'success' ? 'approve' : 'reject'
      ).catch(() => {});
    },
    [allPayments, persistPayments]
  );

  const extendCustomerExpiryForRenewal = useCallback(
    (params: {
      userId?: string;
      mobile?: string;
      customerId?: string;
      planName?: string;
      durationDays?: number;
    }): { newExpiryDate: string; matchedCustomerName?: string } => {
      const days = params.durationDays || 30;
      const match = customers.find(
        (c) =>
          (params.customerId && c.id === params.customerId) ||
          (params.userId && c.userId.toLowerCase() === params.userId.toLowerCase()) ||
          (params.mobile && sanitizeMobile10(c.mobile) === sanitizeMobile10(params.mobile))
      );
      const nextIso = computeExtendedExpiryIso(match?.expiryDate, params.planName, days);
      const formatted = formatShortDateIndia(nextIso);
      if (match) {
        const updatedList = customers.map((c) =>
          c.id === match.id
            ? {
                ...c,
                expiryDate: formatted,
                status: 'Active',
                connectionStatus: 'active',
                planName: params.planName || c.planName,
              }
            : c
        );
        persistCustomers(updatedList);
      }
      void extendCustomerExpiryInFirestore(params).catch(() => {});
      return { newExpiryDate: formatted, matchedCustomerName: match?.name };
    },
    [customers, persistCustomers]
  );

  const registerSubscriber = useCallback(
    (payload: {
      name: string;
      mobile: string;
      email: string;
      address: string;
      city: string;
      planId: string;
    }): CustomerAccount => {
      const plan = BROADBAND_PLANS.find((p) => p.id === payload.planId) || BROADBAND_PLANS[1];
      const mob = sanitizeMobile10(payload.mobile);
      const uid = `${payload.name.split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9]/g, '')}${mob.slice(-3) || '001'}_click`;
      const now = new Date();
      const exp = new Date(now.getTime() + 30 * 86400_000);
      const acc: CustomerAccount = {
        id: `cust-${Date.now()}`,
        userId: uid,
        accountNumber: `OC${Date.now().toString().slice(-6)}`,
        name: payload.name,
        mobile: mob || payload.mobile,
        email: payload.email,
        address: payload.address,
        area: payload.city || 'Kalyan East',
        city: payload.city || 'Kalyan East',
        pincode: '421306',
        status: 'Active',
        connectionStatus: 'active',
        planId: plan.id,
        planName: plan.name,
        speedMbps: plan.speedMbps,
        planValidityDays: 30,
        monthlyTariff: plan.monthlyPrice,
        planStartDate: formatShortDateIndia(now),
        expiryDate: formatShortDateIndia(exp),
      };
      persistCustomers([acc, ...customers]);
      void upsertSingleFirestoreCustomer(mapAccountToFirestorePayload(acc)).catch(() => {});
      return acc;
    },
    [customers, persistCustomers]
  );

  const signUpCustomerAccount = useCallback(
    (payload: {
      name: string;
      mobile: string;
      email?: string;
      area?: string;
      address: string;
      planId: string;
      customUserId?: string;
    }): { customer?: CustomerAccount; error?: string } => {
      const created = registerSubscriber({
        name: payload.name,
        mobile: payload.mobile,
        email: payload.email || '',
        address: payload.address,
        city: payload.area || 'Kalyan East',
        planId: payload.planId,
      });
      if (payload.customUserId?.trim()) {
        created.userId = sanitizeUserId(payload.customUserId, 60) || created.userId;
      }
      return { customer: created };
    },
    [registerSubscriber]
  );

  const signInOrCreateGoogleCustomer = useCallback(
    (
      profile: GoogleAccountProfile,
      prefill?: { name?: string; mobile?: string; area?: string; address?: string; planId?: string }
    ): CustomerAccount => {
      const existing = customers.find(
        (c) =>
          (profile.email && c.email?.toLowerCase() === profile.email.toLowerCase()) ||
          (prefill?.mobile && sanitizeMobile10(c.mobile) === sanitizeMobile10(prefill.mobile))
      );
      if (existing) return existing;
      return registerSubscriber({
        name: prefill?.name || profile.name || 'OneClick Customer',
        mobile: prefill?.mobile || '7208749934',
        email: profile.email,
        address: prefill?.address || 'Kalyan East, Maharashtra 421306',
        city: prefill?.area || 'Kalyan East',
        planId: prefill?.planId || BROADBAND_PLANS[1].id,
      });
    },
    [customers, registerSubscriber]
  );

  const bulkImportCustomers = useCallback(
    async (rows: EditableCustomerImportRow[]): Promise<BulkCustomerImportResult> => {
      let addedCount = 0;
      let updatedCount = 0;
      let skippedCount = 0;
      const map = new Map(customers.map((c) => [c.userId.toLowerCase(), c]));
      rows.forEach((row, idx) => {
        const key = row.userId.trim().toLowerCase();
        if (!key) {
          skippedCount++;
          return;
        }
        const built = buildCustomerAccountFromPdfRow(row, idx);
        if (map.has(key)) {
          updatedCount++;
          map.set(key, { ...map.get(key)!, ...built, id: map.get(key)!.id });
        } else {
          addedCount++;
          map.set(key, built);
        }
      });
      const merged = Array.from(map.values());
      persistCustomers(merged);
      const syncRes = await upsertFirestoreCustomers(merged.map(mapAccountToFirestorePayload));
      return {
        addedCount,
        updatedCount,
        skippedCount,
        totalCount: merged.length,
        syncedToFirestore: syncRes.ok,
        firestoreSynced: syncRes.ok,
        firestoreCount: syncRes.upsertedCount || 0,
        firestoreError: syncRes.error,
        error: syncRes.error,
      };
    },
    [customers, persistCustomers]
  );

  return {
    customers,
    bills,
    complaints,
    connectionRequests,
    allPayments,
    firestoreSyncState,
    loadAllCustomersForOperator,
    refreshCustomersFromFirestore,
    syncSeedCustomersToFirestore,
    findBillById,
    getCustomerLastTwoBills,
    getCustomerPaymentHistory,
    getAccountPayments,
    findCustomerByCredentials,
    lookupCustomerWithFirestore,
    lookupCustomerBySmartInput,
    findCustomerByEmail,
    updateCustomerContact,
    createBillForCustomer,
    createRenewalBill,
    createIptvBill,
    createExtraCustomBill,
    updateExtraCustomBill,
    deleteExtraCustomBill,
    payBill,
    recordFailedPayment,
    recordStandalonePaymentEvent,
    submitConnectionRequest,
    updateConnectionRequestStatus,
    registerComplaint,
    updateComplaint,
    mergeServerPayments,
    mergeServerBookings,
    verifyPaymentRecord,
    extendCustomerExpiryForRenewal,
    registerSubscriber,
    signUpCustomerAccount,
    signInOrCreateGoogleCustomer,
    bulkImportCustomers,
  };
}
