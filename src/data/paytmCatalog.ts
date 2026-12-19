export interface PaytmLinkCatalogItem {
  key: string;
  category: 'fiber' | 'booking' | 'custom';
  label: string;
  speedMbps?: number;
  months?: number;
  amount: number | null;
  envVar: string;
}

/**
 * Authoritative OneClick Internet Broadband Paytm Detailed Payment Link Catalog.
 * Maps every exact Fiber Speed (50/100/200/300/500 Mbps) × Validity (1/6/12/24 Months),
 * New Connection Booking Charge (₹300), and Variable-Amount Pending Bill Link.
 */
export const PAYTM_LINK_CATALOG: PaytmLinkCatalogItem[] = [
  // 50 Mbps Fiber
  { key: 'fiber_50_1m', category: 'fiber', label: '50 Mbps · 1 Month', speedMbps: 50, months: 1, amount: 500, envVar: 'PAYTM_LINK_50_1M' },
  { key: 'fiber_50_6m', category: 'fiber', label: '50 Mbps · 6 Months', speedMbps: 50, months: 6, amount: 2200, envVar: 'PAYTM_LINK_50_6M' },
  { key: 'fiber_50_12m', category: 'fiber', label: '50 Mbps · 12 Months', speedMbps: 50, months: 12, amount: 4100, envVar: 'PAYTM_LINK_50_12M' },
  { key: 'fiber_50_24m', category: 'fiber', label: '50 Mbps · 24 Months', speedMbps: 50, months: 24, amount: 7600, envVar: 'PAYTM_LINK_50_24M' },

  // 100 Mbps Fiber
  { key: 'fiber_100_1m', category: 'fiber', label: '100 Mbps · 1 Month', speedMbps: 100, months: 1, amount: 650, envVar: 'PAYTM_LINK_100_1M' },
  { key: 'fiber_100_6m', category: 'fiber', label: '100 Mbps · 6 Months', speedMbps: 100, months: 6, amount: 2400, envVar: 'PAYTM_LINK_100_6M' },
  { key: 'fiber_100_12m', category: 'fiber', label: '100 Mbps · 12 Months', speedMbps: 100, months: 12, amount: 4500, envVar: 'PAYTM_LINK_100_12M' },
  { key: 'fiber_100_24m', category: 'fiber', label: '100 Mbps · 24 Months', speedMbps: 100, months: 24, amount: 8400, envVar: 'PAYTM_LINK_100_24M' },

  // 200 Mbps Fiber
  { key: 'fiber_200_1m', category: 'fiber', label: '200 Mbps · 1 Month', speedMbps: 200, months: 1, amount: 800, envVar: 'PAYTM_LINK_200_1M' },
  { key: 'fiber_200_6m', category: 'fiber', label: '200 Mbps · 6 Months', speedMbps: 200, months: 6, amount: 3000, envVar: 'PAYTM_LINK_200_6M' },
  { key: 'fiber_200_12m', category: 'fiber', label: '200 Mbps · 12 Months', speedMbps: 200, months: 12, amount: 5700, envVar: 'PAYTM_LINK_200_12M' },
  { key: 'fiber_200_24m', category: 'fiber', label: '200 Mbps · 24 Months', speedMbps: 200, months: 24, amount: 9600, envVar: 'PAYTM_LINK_200_24M' },

  // 300 Mbps Fiber
  { key: 'fiber_300_1m', category: 'fiber', label: '300 Mbps · 1 Month', speedMbps: 300, months: 1, amount: 1000, envVar: 'PAYTM_LINK_300_1M' },
  { key: 'fiber_300_6m', category: 'fiber', label: '300 Mbps · 6 Months', speedMbps: 300, months: 6, amount: 4800, envVar: 'PAYTM_LINK_300_6M' },
  { key: 'fiber_300_12m', category: 'fiber', label: '300 Mbps · 12 Months', speedMbps: 300, months: 12, amount: 7200, envVar: 'PAYTM_LINK_300_12M' },
  { key: 'fiber_300_24m', category: 'fiber', label: '300 Mbps · 24 Months', speedMbps: 300, months: 24, amount: 12000, envVar: 'PAYTM_LINK_300_24M' },

  // 500 Mbps Fiber
  { key: 'fiber_500_1m', category: 'fiber', label: '500 Mbps · 1 Month', speedMbps: 500, months: 1, amount: 1500, envVar: 'PAYTM_LINK_500_1M' },
  { key: 'fiber_500_6m', category: 'fiber', label: '500 Mbps · 6 Months', speedMbps: 500, months: 6, amount: 6000, envVar: 'PAYTM_LINK_500_6M' },
  { key: 'fiber_500_12m', category: 'fiber', label: '500 Mbps · 12 Months', speedMbps: 500, months: 12, amount: 9600, envVar: 'PAYTM_LINK_500_12M' },
  { key: 'fiber_500_24m', category: 'fiber', label: '500 Mbps · 24 Months', speedMbps: 500, months: 24, amount: 14400, envVar: 'PAYTM_LINK_500_24M' },

  // New Connection Booking / Installation Charge
  { key: 'booking_250', category: 'booking', label: 'New Connection Booking / Installation Charge (₹300)', amount: 300, envVar: 'PAYTM_LINK_BOOKING_250' },

  // Variable-Amount Fallback for Custom Pending Bills / IPTV Packs
  { key: 'custom_variable', category: 'custom', label: 'Custom / Variable Amount Pending Bill Link', amount: null, envVar: 'PAYTM_DEFAULT_PAYMENT_LINK' },
];

export const PAYTM_CATALOG_BY_KEY: Record<string, PaytmLinkCatalogItem> = Object.fromEntries(
  PAYTM_LINK_CATALOG.map((item) => [item.key, item])
);

export function getPaytmPlanSlotKey(speedMbps?: number, months?: number): string | null {
  if (!speedMbps || !months) return null;
  const key = `fiber_${Math.round(speedMbps)}_${Math.round(months)}m`;
  return PAYTM_CATALOG_BY_KEY[key] ? key : null;
}

export function getAuthoritativeFiberPlanPrice(speedMbps?: number, months?: number): number | null {
  const key = getPaytmPlanSlotKey(speedMbps, months);
  if (!key) return null;
  return PAYTM_CATALOG_BY_KEY[key]?.amount ?? null;
}

export function isOfficialPaytmPaymentUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'paytm.me' ||
      host === 'p.paytm.me' ||
      host.endsWith('.paytm.me') ||
      host === 'securegw.paytm.in' ||
      host === 'securegw-stage.paytm.in' ||
      host === 'paytm.in' ||
      host.endsWith('.paytm.in') ||
      host === 'paytm.com' ||
      host === 'www.paytm.com' ||
      host === 'business.paytm.com' ||
      host.endsWith('.paytm.com')
    );
  } catch {
    return false;
  }
}
