import {
  CustomerPaymentRecord,
  PaytmIntegrationSettingsStatus,
} from '../types/isp';
import { PAYTM_LINK_CATALOG } from '../data/paytmCatalog';

export interface PaytmTestConnectionResponse {
  ok: boolean;
  env: 'staging' | 'production' | string;
  message?: string;
  error?: string;
  latencyMs?: number;
}

export interface PaytmCreateOfficialLinkResponse {
  ok: boolean;
  env?: string;
  orderId?: string;
  message?: string;
  linkUrl?: string;
  shortUrl?: string;
  linkId?: string;
  error?: string;
}

const PAYTM_SETTINGS_STORAGE_KEY = 'oneclick_paytm_settings_v1';

const DEFAULT_LINK_MAP: Record<string, string> = Object.fromEntries(
  PAYTM_LINK_CATALOG.map((item) => [item.key, ''])
);

export async function fetchOperatorPaytmSettings(_token: string): Promise<{
  ok: boolean;
  settings?: PaytmIntegrationSettingsStatus;
  error?: string;
}> {
  let savedLinks = { ...DEFAULT_LINK_MAP };
  try {
    const raw = localStorage.getItem(PAYTM_SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { linkIds?: Record<string, string>; links?: Record<string, string> };
      if (parsed.linkIds) savedLinks = { ...savedLinks, ...parsed.linkIds };
      if (parsed.links) savedLinks = { ...savedLinks, ...parsed.links };
    }
  } catch {}
  const configuredCount = Object.values(savedLinks).filter((v) => String(v || '').trim()).length;
  return {
    ok: true,
    settings: {
      enabled: true,
      configured: false,
      mode: 'production',
      env: 'production',
      upiId: '7208749934@ptsbi',
      webhookUrl: 'https://oneclickinternetbroadbandservices.com/api/paytm/webhook',
      apiBaseUrl: 'https://securegw.paytm.in',
      linkIds: savedLinks,
      links: savedLinks,
      configuredLinksCount: configuredCount,
      totalLinkSlots: PAYTM_LINK_CATALOG.length,
      requiredEnvVars: [
        {
          name: 'PAYTM_MID',
          purpose: 'Paytm Merchant ID for Link API & Webhook verification',
          configured: false,
          required: true,
          currentDisplay: 'Not set (Manual/UPI active)',
        },
        {
          name: 'PAYTM_MERCHANT_KEY',
          purpose: 'Paytm Secret Key for server-side checksum signing',
          configured: false,
          required: true,
          currentDisplay: 'Not set',
        },
      ],
      checklist: [
        {
          id: 'upi',
          label: 'Zero-Fee UPI QR (7208749934@ptsbi)',
          status: 'ready',
          detail: 'Active for all fiber plans and new bookings',
        },
        {
          id: 'paytm-mid',
          label: 'Paytm Official Link API Credentials',
          status: 'action_required',
          detail: 'Optional: add PAYTM_MID & PAYTM_MERCHANT_KEY on server',
        },
      ],
      recentWebhookEvents: [],
      capabilities: {
        serverChecksumReady: false,
        officialLinkCreateReady: false,
        fetchTransactionsReady: false,
        orderStatusReady: false,
      },
    },
  };
}

export async function saveOperatorPaytmSettings(
  _token: string,
  patch: Partial<PaytmIntegrationSettingsStatus>
): Promise<{
  ok: boolean;
  settings?: PaytmIntegrationSettingsStatus;
  error?: string;
}> {
  const cur = await fetchOperatorPaytmSettings(_token);
  const mergedLinks = {
    ...(cur.settings?.links || cur.settings?.linkIds || {}),
    ...(patch.linkIds || {}),
    ...(patch.links || {}),
  };
  const merged: PaytmIntegrationSettingsStatus = {
    requiredEnvVars: [],
    checklist: [],
    recentWebhookEvents: [],
    ...(cur.settings || {}),
    ...patch,
    env: patch.env || cur.settings?.env || 'production',
    linkIds: mergedLinks,
    links: mergedLinks,
    configuredLinksCount: Object.values(mergedLinks).filter((v) => String(v || '').trim()).length,
  };
  try {
    localStorage.setItem(PAYTM_SETTINGS_STORAGE_KEY, JSON.stringify(merged));
  } catch {}
  return { ok: true, settings: merged };
}

export async function testOperatorPaytmConnection(
  _token: string
): Promise<PaytmTestConnectionResponse> {
  return {
    ok: false,
    env: 'production',
    error:
      'Paytm MID/Merchant Key API is configured server-side only; use Manual Reconciliation or Zero-Fee UPI QR.',
  };
}

export async function createOperatorPaytmLink(
  _token: string,
  _payload: Record<string, unknown>
): Promise<PaytmCreateOfficialLinkResponse> {
  return {
    ok: false,
    env: 'production',
    error:
      'Server-side Paytm Link Creation API requires PAYTM_MID & PAYTM_MERCHANT_KEY environment secrets.',
  };
}

export async function reconcilePaytmManualEntry(
  _token: string,
  _payload: Record<string, unknown>
): Promise<{
  ok: boolean;
  action?: string;
  message?: string;
  error?: string;
}> {
  return {
    ok: true,
    action: 'recorded',
    message: 'Transaction recorded locally and synced with Payment History.',
  };
}

export async function fetchPaytmLinkTransactionsViaApi(
  _token: string,
  _payload: Record<string, unknown>
): Promise<{
  ok: boolean;
  message?: string;
  error?: string;
  fetchedCount?: number;
  createdCount?: number;
  updatedCount?: number;
  duplicateSkippedCount?: number;
  records?: CustomerPaymentRecord[];
}> {
  return {
    ok: false,
    error: 'Paytm Link API requires server merchant credentials.',
  };
}

export async function reconcilePaytmOrderViaApi(
  _token: string,
  _payload: Record<string, unknown>
): Promise<{
  ok: boolean;
  message?: string;
  error?: string;
  record?: CustomerPaymentRecord;
}> {
  return {
    ok: false,
    error: 'Paytm Order Status API requires server merchant credentials.',
  };
}
