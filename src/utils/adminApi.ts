import { useEffect, useState } from 'react';
import { BROADBAND_PLANS } from '../data/ispData';
import { BroadbandPlan, ManagedPlanConfig, WebsiteSettingsConfig } from '../types/isp';
import {
  DEFAULT_MANAGED_PLANS,
  DEFAULT_WEBSITE_SETTINGS,
  fetchPlansFromFirestore,
  fetchWebsiteSettingsFromFirestore,
  savePlansToFirestore,
  saveWebsiteSettingsToFirestore,
  subscribePlansFromFirestore,
} from '../firestoreDb';

export const DEFAULT_MANAGED_PLANS_CLIENT = DEFAULT_MANAGED_PLANS;
export const DEFAULT_WEBSITE_SETTINGS_CLIENT = DEFAULT_WEBSITE_SETTINGS;

export function isSafeHttpUrl(raw?: string | null): boolean {
  const val = String(raw || '').trim();
  if (!val) return true;
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(val);
}

export function escapeCsvCell(val: string | number | undefined | null): string {
  const s = val === undefined || val === null ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function triggerFileDownload(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function fetchManagedPlans(): Promise<ManagedPlanConfig[]> {
  return fetchPlansFromFirestore();
}

export async function saveOperatorPlans(
  _operatorToken: string,
  plans: ManagedPlanConfig[]
): Promise<{ ok: boolean; plans?: ManagedPlanConfig[]; error?: string }> {
  return savePlansToFirestore(plans);
}

export async function fetchWebsiteSettings(): Promise<WebsiteSettingsConfig> {
  return fetchWebsiteSettingsFromFirestore();
}

export async function saveOperatorWebsiteSettings(
  _operatorToken: string,
  settings: WebsiteSettingsConfig
): Promise<{ ok: boolean; settings?: WebsiteSettingsConfig; error?: string }> {
  return saveWebsiteSettingsToFirestore(settings);
}

export async function fetchOperatorDatabaseBackup(_operatorToken: string): Promise<{
  ok: boolean;
  backup?: {
    exportedAt: string;
    plans: ManagedPlanConfig[];
    websiteSettings: WebsiteSettingsConfig;
  };
  error?: string;
}> {
  const [plans, websiteSettings] = await Promise.all([
    fetchPlansFromFirestore(),
    fetchWebsiteSettingsFromFirestore(),
  ]);
  return {
    ok: true,
    backup: {
      exportedAt: new Date().toISOString(),
      plans,
      websiteSettings,
    },
  };
}

function mapManagedToBroadbandPlans(managed: ManagedPlanConfig[]): BroadbandPlan[] {
  return BROADBAND_PLANS.map((base) => {
    const match = managed.find((m) => m.speedMbps === base.speedMbps || m.id === base.id);
    if (!match) return base;
    return {
      ...base,
      name: match.name || base.name,
      monthlyPrice: match.prices?.[1] || base.monthlyPrice,
      tenureRates: base.tenureRates.map((r) => {
        const overridden =
          match.prices?.[r.months as 1 | 6 | 12 | 24] ?? r.totalPrice;
        return {
          ...r,
          totalPrice: overridden,
          monthlyPrice: Math.round(overridden / Math.max(1, r.months)),
        };
      }),
    };
  });
}

export function useLiveBroadbandPlans(includeInactive = false): {
  plans: ManagedPlanConfig[];
  managedPlans: ManagedPlanConfig[];
  broadbandPlans: BroadbandPlan[];
  loading: boolean;
  refresh: () => Promise<void>;
} {
  const [plans, setPlans] = useState<ManagedPlanConfig[]>(DEFAULT_MANAGED_PLANS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = subscribePlansFromFirestore((next) => {
      if (Array.isArray(next) && next.length > 0) {
        setPlans(includeInactive ? next : next.filter((p) => p.active !== false));
      }
      setLoading(false);
    });
    return () => unsub();
  }, [includeInactive]);

  const refresh = async () => {
    const fresh = await fetchPlansFromFirestore();
    setPlans(includeInactive ? fresh : fresh.filter((p) => p.active !== false));
  };

  const broadbandPlans = mapManagedToBroadbandPlans(plans);

  return { plans, managedPlans: plans, broadbandPlans, loading, refresh };
}
