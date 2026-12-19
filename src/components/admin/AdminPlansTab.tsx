import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Link2,
  Loader2,
  RotateCcw,
  Save,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import { BroadbandPlanTier, CustomerAccount, ManagedPlanConfig } from '../../types/isp';
import {
  DEFAULT_MANAGED_PLANS_CLIENT,
  saveOperatorPlans,
} from '../../utils/adminApi';

interface AdminPlansTabProps {
  operatorToken: string;
  plans: ManagedPlanConfig[];
  customers: CustomerAccount[];
  onPlansSaved: (updated: ManagedPlanConfig[]) => void;
  onOpenPaytmLinks: () => void;
}

const TIER_ORDER: BroadbandPlanTier[] = ['BASIC', 'STANDARD', 'PREMIUM'];

const TIER_META: Record<
  BroadbandPlanTier,
  { title: string; subtitle: string; badgeClass: string }
> = {
  BASIC: {
    title: 'BASIC Tier',
    subtitle: 'Entry unlimited fiber plan for everyday browsing, HD streaming, and WFH.',
    badgeClass: 'bg-slate-100 text-[#0A1E46] border-slate-200',
  },
  STANDARD: {
    title: 'STANDARD Tier',
    subtitle: 'High-demand household fiber plans for multi-device 4K streaming & office calls.',
    badgeClass: 'bg-blue-50 text-[#0A1E46] border-blue-200',
  },
  PREMIUM: {
    title: 'PREMIUM Tier',
    subtitle: 'Ultra-high-speed fiber plans for gamers, studios, and small businesses.',
    badgeClass: 'bg-orange-50 text-[#F96302] border-orange-200',
  },
};

export const AdminPlansTab: React.FC<AdminPlansTabProps> = ({
  operatorToken,
  plans: rawPlans,
  customers: rawCustomers,
  onPlansSaved,
  onOpenPaytmLinks,
}) => {
  const plans = useMemo(
    () => (Array.isArray(rawPlans) ? rawPlans.filter(Boolean) : []),
    [rawPlans]
  );
  const customers = useMemo(
    () => (Array.isArray(rawCustomers) ? rawCustomers.filter(Boolean) : []),
    [rawCustomers]
  );
  const [draft, setDraft] = useState<ManagedPlanConfig[]>(() =>
    plans.map((p) => ({ ...p, prices: { ...p.prices } }))
  );
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraft(plans.map((p) => ({ ...p, prices: { ...p.prices } })));
  }, [plans]);

  const subscriberCountBySpeed = useMemo(() => {
    const map = new Map<number, number>();
    for (const c of customers) {
      map.set(c.speedMbps, (map.get(c.speedMbps) || 0) + 1);
    }
    return map;
  }, [customers]);

  const handlePriceChange = (
    planId: string,
    months: 1 | 6 | 12 | 24,
    rawValue: string
  ) => {
    const digits = rawValue.replace(/\D/g, '');
    const parsed = digits ? Number(digits) : 0;
    setDraft((prev) =>
      prev.map((p) =>
        p.id === planId
          ? { ...p, prices: { ...p.prices, [months]: parsed } }
          : p
      )
    );
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const handleToggleActive = (planId: string) => {
    setDraft((prev) =>
      prev.map((p) => (p.id === planId ? { ...p, active: !p.active } : p))
    );
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const handleResetDefaults = () => {
    setDraft(DEFAULT_MANAGED_PLANS_CLIENT.map((p) => ({ ...p, prices: { ...p.prices } })));
    setStatusMsg('Default tariff values loaded into form. Click "Save Plans" to persist.');
    setErrorMsg(null);
  };

  const handleSave = async () => {
    setErrorMsg(null);
    setStatusMsg(null);

    for (const p of draft) {
      for (const m of [1, 6, 12, 24] as const) {
        if (!Number.isFinite(p.prices[m]) || p.prices[m] < 100 || p.prices[m] > 500000) {
          setErrorMsg(
            `${p.speedMbps} Mbps (${m} Month${m > 1 ? 's' : ''}) price must be between ₹100 and ₹5,00,000.`
          );
          return;
        }
      }
    }

    // Optimistic UI (0ms): update plans immediately and sync in the background
    const snapshot = draft.map((p) => ({ ...p, prices: { ...p.prices } }));
    onPlansSaved(snapshot);
    setStatusMsg('Internet plans updated.');
    setSaving(false);

    void saveOperatorPlans(operatorToken, snapshot).then((result) => {
      if (result.ok && result.plans) {
        onPlansSaved(result.plans);
      } else if (!String(operatorToken || '').startsWith('firestore-op-')) {
        setErrorMsg(result.error || 'Saved locally; background server sync failed.');
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#0A1E46] tracking-tight">
            Internet Plans Management
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage BASIC, STANDARD, and PREMIUM broadband tariffs (1, 6, 12, and 24 Months) and plan availability.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenPaytmLinks}
            className="inline-flex min-h-[44px] sm:min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0A1E46] text-xs font-semibold px-3.5 py-2 transition-colors cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5 text-[#F96302]" />
            Paytm Payment Links
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex min-h-[44px] sm:min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold px-3 py-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Default Tariffs
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex min-h-[44px] sm:min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#F96302] hover:bg-[#e05800] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 transition-colors cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            {saving ? 'Saving...' : 'Save Plans'}
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {statusMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* Tier Sections */}
      <div className="space-y-5">
        {TIER_ORDER.map((tier) => {
          const tierPlans = draft.filter((p) => p.tier === tier);
          const meta = TIER_META[tier];
          return (
            <div
              key={tier}
              className="bg-white rounded-xl border border-slate-200 overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-200 bg-[#F7F9FC] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold border ${meta.badgeClass}`}
                  >
                    {tier}
                  </span>
                  <h3 className="text-sm font-bold text-[#0A1E46]">{meta.title}</h3>
                </div>
                <p className="text-xs text-slate-500">{meta.subtitle}</p>
              </div>

              {/* Mobile & Tablet Tariff Cards */}
              <div className="lg:hidden divide-y divide-slate-200">
                {tierPlans.map((plan) => {
                  const subCount = subscriberCountBySpeed.get(plan.speedMbps) || 0;
                  return (
                    <div
                      key={plan.id}
                      className={`p-4 space-y-3.5 ${plan.active ? 'bg-white' : 'bg-slate-50/80 opacity-85'}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-[#0A1E46] text-white flex items-center justify-center shrink-0">
                            <Wifi className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#0A1E46] tabular-nums">
                              {plan.speedMbps} Mbps
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {plan.name} · {subCount} subscriber{subCount === 1 ? '' : 's'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(plan.id)}
                          className={`inline-flex min-h-[44px] items-center justify-center rounded-lg px-3.5 py-2 text-xs font-semibold border transition-colors shrink-0 cursor-pointer ${
                            plan.active
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                          }`}
                        >
                          {plan.active ? 'Active' : 'Paused'}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        {([1, 6, 12, 24] as const).map((months) => (
                          <div key={months}>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              {months} Month{months > 1 ? 's' : ''} (₹)
                            </label>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                                ₹
                              </span>
                              <input
                                type="text"
                                inputMode="numeric"
                                aria-label={`${plan.speedMbps} Mbps ${months} month price mobile`}
                                value={plan.prices[months] || ''}
                                onChange={(e) =>
                                  handlePriceChange(plan.id, months, e.target.value)
                                }
                                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white pl-7 pr-2.5 py-2 text-sm font-semibold text-[#0A1E46] tabular-nums focus:outline-none focus:border-[#F96302] focus:ring-1 focus:ring-[#F96302]"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Tariff Table */}
              <div className="hidden lg:block overflow-x-auto scroll-touch-x">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-white">
                      <th className="py-3 px-5">Speed &amp; Plan</th>
                      <th className="py-3 px-4">1 Month (₹)</th>
                      <th className="py-3 px-4">6 Months (₹)</th>
                      <th className="py-3 px-4">12 Months (₹)</th>
                      <th className="py-3 px-4">24 Months (₹)</th>
                      <th className="py-3 px-4 text-center">Subscribers</th>
                      <th className="py-3 px-5 text-right">Availability</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tierPlans.map((plan) => {
                      const subCount = subscriberCountBySpeed.get(plan.speedMbps) || 0;
                      return (
                        <tr
                          key={plan.id}
                          className={plan.active ? 'bg-white' : 'bg-slate-50/80 opacity-80'}
                        >
                          <td className="py-4 px-5 whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <div className="w-9 h-9 rounded-lg bg-[#0A1E46] text-white flex items-center justify-center shrink-0">
                                <Wifi className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="text-sm font-bold text-[#0A1E46] tabular-nums">
                                  {plan.speedMbps} Mbps
                                </p>
                                <p className="text-xs text-slate-500">{plan.name}</p>
                              </div>
                            </div>
                          </td>
                          {([1, 6, 12, 24] as const).map((months) => (
                            <td key={months} className="py-3.5 px-4 whitespace-nowrap">
                              <div className="relative w-28">
                                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                                  ₹
                                </span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  aria-label={`${plan.speedMbps} Mbps ${months} month price`}
                                  value={plan.prices[months] || ''}
                                  onChange={(e) =>
                                    handlePriceChange(plan.id, months, e.target.value)
                                  }
                                  className="w-full rounded-lg border border-slate-300 bg-white pl-6 pr-2.5 py-1.5 text-sm font-semibold text-[#0A1E46] tabular-nums focus:outline-none focus:border-[#F96302] focus:ring-1 focus:ring-[#F96302]"
                                />
                              </div>
                            </td>
                          ))}
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className="text-sm font-bold text-[#0A1E46] tabular-nums">
                              {subCount}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleToggleActive(plan.id)}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                                plan.active
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                              }`}
                            >
                              {plan.active ? 'Active' : 'Paused'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>

      {/* Server Enforcement Notice */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#0A1E46] shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600 leading-relaxed">
          <p className="font-semibold text-[#0A1E46]">
            Authoritative Server-Side Pricing Sync
          </p>
          <p className="mt-0.5">
            Saving plans updates the server pricing catalog immediately. Customer Paytm payment sessions validate against these exact prices and reject tampered amounts or paused plans automatically.
          </p>
        </div>
      </div>
    </div>
  );
};
