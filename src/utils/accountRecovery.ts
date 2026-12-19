import { CustomerAccount } from '../types/isp';
import { upsertSingleFirestoreCustomer } from '../firestoreDb';
import { sanitizeEmail, sanitizeMobile10, sanitizePersonName } from './securitySanitizer';

export interface CustomerRecoveryMatch {
  id: string;
  customer: CustomerAccount;
  userId: string;
  name: string;
  mobile: string;
  email: string;
  planName: string;
  maskedMobile: string;
}

export function isValidEmailAddress(raw: string): boolean {
  const clean = raw.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

export function isValidIndianMobile10(raw: string): boolean {
  return /^[6-9]\d{9}$/.test(sanitizeMobile10(raw));
}

export function normalizeEmailInput(raw: string): string {
  return sanitizeEmail(raw);
}

export function normalizeIndianMobile10(raw: string): string {
  return sanitizeMobile10(raw);
}

export function normalizePersonName(raw: string): string {
  return sanitizePersonName(raw, 100);
}

function toMatch(c: CustomerAccount): CustomerRecoveryMatch {
  const mob = sanitizeMobile10(c.mobile);
  const masked = mob.length >= 10 ? `${mob.slice(0, 2)}XXXXXX${mob.slice(-2)}` : c.mobile;
  return {
    id: c.id,
    customer: c,
    userId: c.userId,
    name: c.name,
    mobile: mob || c.mobile,
    email: c.email || '',
    planName: c.planName || 'OneClick Fiber Plan',
    maskedMobile: masked,
  };
}

export async function lookupCustomersByEmail(params: {
  email: string;
  localCustomers: CustomerAccount[];
}): Promise<{ ok: boolean; matches: CustomerRecoveryMatch[]; error?: string }> {
  const target = normalizeEmailInput(params.email).toLowerCase();
  if (!target) return { ok: true, matches: [] };
  const matches = (params.localCustomers || [])
    .filter((c) => (c.email || '').trim().toLowerCase() === target)
    .map(toMatch);
  return { ok: true, matches };
}

export async function lookupCustomersByMobileAndName(params: {
  mobile10: string;
  fullName: string;
  localCustomers: CustomerAccount[];
}): Promise<{ ok: boolean; matches: CustomerRecoveryMatch[]; error?: string }> {
  const targetMob = normalizeIndianMobile10(params.mobile10);
  const targetName = normalizePersonName(params.fullName).toLowerCase();
  if (!targetMob) return { ok: true, matches: [] };
  const matches = (params.localCustomers || [])
    .filter((c) => {
      const m = sanitizeMobile10(c.mobile);
      if (m !== targetMob) return false;
      if (!targetName) return true;
      const cn = c.name.trim().toLowerCase();
      return (
        cn.includes(targetName) ||
        targetName.split(/\s+/).some((tok) => tok.length >= 2 && cn.includes(tok))
      );
    })
    .map(toMatch);
  return { ok: true, matches };
}

export async function updateCustomerPasswordInline(params: {
  customerId?: string;
  userId: string;
  name?: string;
  fullName?: string;
  mobile?: string;
  email?: string;
  planName?: string;
  verificationMethod?: string;
  newPassword: string;
  customers?: CustomerAccount[];
}): Promise<{ ok: boolean; error?: string }> {
  const cleanPwd = params.newPassword.trim();
  if (cleanPwd.length < 4) {
    return { ok: false, error: 'Password must be at least 4 characters.' };
  }
  const matched = params.customers?.find(
    (c) =>
      c.id === params.customerId ||
      c.userId.toLowerCase() === params.userId.trim().toLowerCase()
  );
  if (matched || params.userId) {
    await upsertSingleFirestoreCustomer({
      user_id: matched?.userId || params.userId,
      customer_name: matched?.name || params.fullName || params.name || params.userId,
      mobile: matched?.mobile || params.mobile || '',
      address: matched?.address || 'Kalyan East 421306',
      plan_name: matched?.planName || params.planName || '50 Mbps Fiber',
      expiry_date: matched?.expiryDate || '',
      status: 'active',
    }).catch(() => {});
  }
  return { ok: true };
}
