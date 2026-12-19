import type { ConnectionRequest, CustomerAccount, CustomerPaymentRecord } from '../types/isp';
import type { ZeroFeeUpiPaymentRecord } from './upiGateway';
import type { FirestoreBookingRecord } from '../firestoreDb';

const PROFILE_KEY = 'oneclick_customer_profile_cache_v1';
const HISTORY_KEY = 'oneclick_customer_history_cache_v1';

export function saveCachedCustomerProfile(profile: CustomerAccount | null): void {
  try {
    if (!profile) {
      sessionStorage.removeItem(PROFILE_KEY);
      return;
    }
    sessionStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {}
}

export function readCachedCustomerProfile(): CustomerAccount | null {
  try {
    const raw = sessionStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CustomerAccount;
  } catch {
    return null;
  }
}

export function clearCustomerSessionCache(): void {
  try {
    sessionStorage.removeItem(PROFILE_KEY);
    sessionStorage.removeItem(HISTORY_KEY);
  } catch {}
}

export function saveCachedCustomerHistory(
  customerIdOrData:
    | string
    | {
        payments?: CustomerPaymentRecord[];
        bookings?: ConnectionRequest[];
      },
  upiPayments?: ZeroFeeUpiPaymentRecord[],
  firestoreBookings?: FirestoreBookingRecord[]
): void {
  try {
    if (typeof customerIdOrData === 'string') {
      sessionStorage.setItem(
        `${HISTORY_KEY}_${customerIdOrData}`,
        JSON.stringify({
          upiPayments: upiPayments || [],
          firestoreBookings: firestoreBookings || [],
        })
      );
      return;
    }
    sessionStorage.setItem(HISTORY_KEY, JSON.stringify(customerIdOrData));
  } catch {}
}

export function readCachedCustomerHistory(customerId?: string): {
  upiPayments: ZeroFeeUpiPaymentRecord[];
  firestoreBookings: FirestoreBookingRecord[];
  payments: CustomerPaymentRecord[];
  bookings: ConnectionRequest[];
} {
  try {
    const key = customerId ? `${HISTORY_KEY}_${customerId}` : HISTORY_KEY;
    const raw = sessionStorage.getItem(key);
    if (!raw) {
      return { upiPayments: [], firestoreBookings: [], payments: [], bookings: [] };
    }
    const parsed = JSON.parse(raw) as {
      upiPayments?: ZeroFeeUpiPaymentRecord[];
      firestoreBookings?: FirestoreBookingRecord[];
      payments?: CustomerPaymentRecord[];
      bookings?: ConnectionRequest[];
    };
    return {
      upiPayments: Array.isArray(parsed.upiPayments) ? parsed.upiPayments : [],
      firestoreBookings: Array.isArray(parsed.firestoreBookings) ? parsed.firestoreBookings : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
    };
  } catch {
    return { upiPayments: [], firestoreBookings: [], payments: [], bookings: [] };
  }
}
