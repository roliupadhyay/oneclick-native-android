import type { CustomerAccount } from '../types/isp';

export interface DailyStatusPdfRow {
  userId: string;
  fullName: string;
  mobile: string;
  planCode: string;
  expiryDateRaw: string;
  activationDateRaw: string;
  registrationDateRaw: string;
  address: string;
  status?: 'Active' | 'Expired' | string;
}

export interface EditableCustomerImportRow {
  rowKey: string;
  selected: boolean;
  userId: string;
  fullName: string;
  name?: string;
  mobile: string;
  planCode: string;
  expiryDate: string;
  activationDate: string;
  registrationDate?: string;
  expiryDateRaw?: string;
  activationDateRaw?: string;
  registrationDateRaw?: string;
  address: string;
  status: 'Active' | 'Expired' | 'active' | 'expiring_soon' | 'expired' | 'suspended' | string;
  isExisting: boolean;
  speedMbps?: number;
  planMonths?: number;
  monthlyTariff?: number;
}

export function parseFlexibleDate(raw?: string | null): Date | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    const y = Number(slashMatch[3]);
    const month = a <= 12 ? a - 1 : b - 1;
    const day = a <= 12 ? b : a;
    const d = new Date(y, month, day);
    if (!Number.isNaN(d.getTime())) return d;
  }
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (isoMatch) {
    const d = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
    if (!Number.isNaN(d.getTime())) return d;
  }
  const parsed = Date.parse(s);
  return Number.isFinite(parsed) ? new Date(parsed) : null;
}

export function formatShortDateIndia(date?: Date | string | null): string {
  const dt = date instanceof Date ? date : parseFlexibleDate(date || '');
  if (!dt || Number.isNaN(dt.getTime())) return String(date || '—');
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function computeStatusFromExpiry(expiryRaw?: string | null): 'Active' | 'Expired' {
  const dt = parseFlexibleDate(expiryRaw);
  if (!dt) return 'Active';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return dt.getTime() >= today.getTime() ? 'Active' : 'Expired';
}

export function parseOneOttPlanDetails(planCode?: string): {
  speedMbps: number;
  planMonths: number;
  validityDays: number;
  planName: string;
  tenureLabel: string;
  monthlyTariff: number;
} {
  const code = String(planCode || '').trim();
  const speedMatch = /(\d+)\s*Mbps/i.exec(code);
  const speedMbps = speedMatch ? Number(speedMatch[1]) : 50;
  const suffix = code.slice(-1).toUpperCase();
  const planMonths =
    suffix === 'Y' ? 12 : suffix === 'H' ? 6 : suffix === 'Q' ? 3 : suffix === 'B' ? 24 : 1;
  const tenureLabel =
    planMonths === 24
      ? '2 Years'
      : planMonths === 12
        ? '1 Year'
        : planMonths === 6
          ? '6 Months'
          : planMonths === 3
            ? '3 Months'
            : '1 Month';
  const baseMap: Record<number, Record<number, number>> = {
    20: { 1: 450, 3: 1200, 6: 2000, 12: 3600, 24: 6800 },
    50: { 1: 500, 3: 1400, 6: 2200, 12: 4100, 24: 7600 },
    100: { 1: 650, 3: 1800, 6: 2400, 12: 4500, 24: 8400 },
    150: { 1: 750, 3: 2100, 6: 2800, 12: 5200, 24: 9200 },
    200: { 1: 800, 3: 2200, 6: 3000, 12: 5700, 24: 9600 },
    300: { 1: 1000, 3: 2800, 6: 4800, 12: 7200, 24: 12000 },
    500: { 1: 1500, 3: 4200, 6: 6000, 12: 9600, 24: 14400 },
  };
  const tier = baseMap[speedMbps] || baseMap[50];
  const monthlyTariff = tier[planMonths] || tier[1];
  return {
    speedMbps,
    planMonths,
    validityDays: planMonths * 30,
    planName: `${speedMbps} Mbps Fiber`,
    tenureLabel,
    monthlyTariff,
  };
}

export function buildCustomerAccountFromPdfRow(
  row: Partial<DailyStatusPdfRow & EditableCustomerImportRow> & { userId: string },
  index = 0
): CustomerAccount {
  const plan = parseOneOttPlanDetails(row.planCode);
  const expRaw = row.expiryDateRaw || row.expiryDate || '';
  const actRaw = row.activationDateRaw || row.activationDate || '';
  const regRaw = row.registrationDateRaw || actRaw;
  const status = row.status || computeStatusFromExpiry(expRaw);
  const expStr = formatShortDateIndia(expRaw);
  const startStr = formatShortDateIndia(actRaw);
  const regStr = formatShortDateIndia(regRaw);
  const cleanUser = row.userId.trim();
  const displayName = (row.fullName || row.name || cleanUser).trim();
  return {
    id: `cust-${cleanUser.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}-${index}`,
    userId: cleanUser,
    accountNumber: `OC-${1000 + index}`,
    name: displayName,
    mobile: (row.mobile || '').replace(/\D/g, '').slice(-10),
    email: `${cleanUser.toLowerCase().replace(/[^a-z0-9]/g, '')}@oneclickinternet.in`,
    address: (row.address || 'Kalyan East 421306').trim(),
    area: 'Kalyan East',
    pincode: '421306',
    status,
    connectionStatus: status === 'Expired' ? 'expired' : 'active',
    planName: plan.planName,
    planCode: row.planCode,
    speedMbps: plan.speedMbps,
    planValidityDays: plan.validityDays,
    planMonths: plan.planMonths,
    monthlyTariff: plan.monthlyTariff,
    planStartDate: startStr,
    expiryDate: expStr,
    registrationDate: regStr,
    installationDate: regStr,
    ontDevice: 'Syrotech Fiber ONT',
  };
}
