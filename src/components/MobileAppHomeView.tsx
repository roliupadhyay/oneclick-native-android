import React, { useState } from 'react';
import {
  ArrowRight,
  Bell,
  Check,
  CreditCard,
  Gauge,
  Headphones,
  MapPin,
  MessageCircle,
  PackageCheck,
  Search,
  ShieldCheck,
  Sparkles,
  Table2,
  Tv,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import type { ServiceNoticeRecord } from '../../shared/serviceAlertsCore';
import { COMPANY_INFO, KALYAN_EAST_421306_AREAS } from '../data/ispData';
import type { BillingCycle, BroadbandPlan, CustomerAccount } from '../types/isp';
import { getNativeExternalLinkProps, triggerHapticFeedback } from '../utils/nativeAppBridge';
import { LiveFiberSpeedTestWidget } from './CustomerDelightPack';
import type { CompliancePageId } from './LegalComplianceModals';
import { openAppPermissionsModal } from './AppPermissionsModal';

interface MobileAppHomeViewProps {
  broadbandPlans: BroadbandPlan[];
  billingCycle: BillingCycle;
  onChangeBillingCycle: (cycle: BillingCycle) => void;
  loggedInCustomer?: CustomerAccount;
  isAppMode: boolean;
  isRegisteredSession: boolean;
  pinInput: string;
  onPinInputChange: (val: string) => void;
  pinResult: {
    ok: boolean;
    text: string;
    locationLabel?: string;
  } | null;
  onCheckPincode: (e: React.FormEvent) => void;
  latestActiveNotice?: ServiceNoticeRecord | null;
  onOpenAlertsModal: () => void;
  onBookNew300: (opts?: { planName?: string; sourceLabel?: string }) => void;
  onOpenRenewPopup: (opts?: {
    preselectedOptionKey?: string;
    planName?: string;
    paymentAmount?: number;
    sourceLabel?: string;
  }) => void;
  onSwitchView: (
    view: 'overview' | 'plans' | 'iptv' | 'pay' | 'book' | 'track' | 'wifi_shift' | 'refer'
  ) => void;
  onOpenCustomerApp: (tab?: 'overview' | 'complaints', customerId?: string) => void;
  onOpenLoginModal?: () => void;
  onOpenCompliancePage: (page: CompliancePageId) => void;
}

const VALIDITY_CHIPS: Array<{ id: BillingCycle; shortLabel: string; daysLabel: string }> = [
  { id: '1m', shortLabel: '30D', daysLabel: '1 Mo' },
  { id: '6m', shortLabel: '180D', daysLabel: '6 Mo' },
  { id: '12m', shortLabel: '365D', daysLabel: '1 Yr' },
  { id: '24m', shortLabel: '730D', daysLabel: '2 Yr' },
];

export const MobileAppHomeView: React.FC<MobileAppHomeViewProps> = ({
  broadbandPlans,
  billingCycle,
  onChangeBillingCycle,
  loggedInCustomer,
  isAppMode,
  isRegisteredSession,
  pinInput,
  onPinInputChange,
  pinResult,
  onCheckPincode,
  latestActiveNotice,
  onOpenAlertsModal,
  onBookNew300,
  onOpenRenewPopup,
  onSwitchView,
  onOpenCustomerApp,
  onOpenLoginModal,
  onOpenCompliancePage,
}) => {
  const [speedTestOpen, setSpeedTestOpen] = useState(false);
  const [tariffModalOpen, setTariffModalOpen] = useState(false);

  const quickActions = [
    {
      id: 'new_300',
      label: 'New ₹300',
      icon: Zap,
      accent: 'text-amber-300 bg-amber-500/15 border-amber-500/35',
      onClick: () => onBookNew300({ sourceLabel: 'Mobile Quick Grid: New ₹300' }),
    },
    {
      id: 'renew',
      label: 'Renew Plan',
      icon: CreditCard,
      accent: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/35',
      onClick: () => onOpenRenewPopup({ sourceLabel: 'Mobile Quick Grid: Renew Plan' }),
    },
    {
      id: 'speed_test',
      label: 'Speed Test',
      icon: Gauge,
      accent: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35',
      onClick: () => setSpeedTestOpen(true),
    },
    {
      id: 'track',
      label: 'Track Order',
      icon: PackageCheck,
      accent: 'text-sky-300 bg-sky-500/15 border-sky-500/35',
      onClick: () => onSwitchView('track'),
    },
    {
      id: 'iptv',
      label: 'One IPTV',
      icon: Tv,
      accent: 'text-purple-300 bg-purple-500/15 border-purple-500/35',
      onClick: () => onSwitchView('iptv'),
    },
    {
      id: 'ticket',
      label: 'Raise Ticket',
      icon: Headphones,
      accent: 'text-rose-300 bg-rose-500/15 border-rose-500/35',
      onClick: () => onOpenCustomerApp('complaints', loggedInCustomer?.id),
    },
    {
      id: 'tariff',
      label: 'Tariff Chart',
      icon: Table2,
      accent: 'text-indigo-300 bg-indigo-500/15 border-indigo-500/35',
      onClick: () => setTariffModalOpen(true),
    },
  ] as const;

  const tickerText = latestActiveNotice
    ? `${latestActiveNotice.title_en}: ${latestActiveNotice.message_en}${
        latestActiveNotice.message_mr ? ` • ${latestActiveNotice.message_mr}` : ''
      }`
    : 'Kalyan East 421306 Express Fiber Active • Zero Hidden GST • कल्याण पूर्व व उल्हासनगरमध्ये त्वरित फायबर इंस्टॉलेशन सुरू!';

  return (
    <div className="bg-[#040814] text-white px-3 pt-3 pb-6 space-y-4">
      {/* 1. COMPACT APP HERO CARD (Obsidian + Cyan/Amber) */}
      <section className="relative overflow-hidden rounded-3xl border border-cyan-500/30 bg-gradient-to-br from-[#071128] via-[#0A1838] to-[#050B1C] p-4 shadow-[0_14px_34px_rgba(6,182,212,0.14)] space-y-3.5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-14 -right-12 h-36 w-36 rounded-full bg-cyan-500/20 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-14 -left-10 h-32 w-32 rounded-full bg-amber-500/15 blur-2xl"
        />

        <div className="relative flex items-start justify-between gap-2">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 border border-cyan-400/30 px-2.5 py-0.5 text-[10px] font-bold text-cyan-300">
              <Sparkles className="h-3 w-3" />
              <span>100% Pure Fiber • Zero Extra GST</span>
            </span>
            <h1 className="font-display text-lg font-extrabold tracking-tight text-white leading-snug">
              Book New Fiber Connection @ <span className="text-amber-400">₹300</span>
            </h1>
            <p className="text-[11px] text-slate-300">
              ₹300 is 100% adjusted in your 1st plan bill • Same-day setup in Kalyan East
            </p>
          </div>
          {loggedInCustomer ? (
            <button
              type="button"
              onClick={() => {
                triggerHapticFeedback(8);
                onOpenCustomerApp('overview', loggedInCustomer.id);
              }}
              className="min-h-[38px] shrink-0 rounded-2xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-[11px] font-bold text-cyan-200 cursor-pointer"
            >
              My App →
            </button>
          ) : (
            onOpenLoginModal && (
              <button
                type="button"
                onClick={() => {
                  triggerHapticFeedback(8);
                  onOpenLoginModal();
                }}
                className="min-h-[38px] shrink-0 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-300 cursor-pointer"
              >
                Sign In
              </button>
            )
          )}
        </div>

        {/* Inline PIN Check + Book @ ₹300 Bar */}
        <form onSubmit={onCheckPincode} className="relative flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
            <input
              type="tel"
              inputMode="numeric"
              maxLength={6}
              value={pinInput}
              onChange={(e) => onPinInputChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Enter PIN (e.g. 421306)"
              aria-label="Check Service Pincode"
              className="w-full min-h-[46px] rounded-2xl border border-slate-700 bg-[#040814]/90 pl-9 pr-3 font-mono text-xs text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            onClick={() => triggerHapticFeedback(8)}
            className="min-h-[46px] inline-flex items-center justify-center gap-1 rounded-2xl bg-gradient-to-r from-[#F96302] to-[#F59E0B] px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg shadow-orange-500/25 whitespace-nowrap shrink-0 cursor-pointer active:scale-95 transition-transform"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Check PIN</span>
          </button>
        </form>

        {pinResult && (
          <p
            className={`relative rounded-xl border px-3 py-2 text-[11px] font-medium ${
              pinResult.ok
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-200'
            }`}
          >
            {pinResult.text}
          </p>
        )}

        {/* Primary Two-Action Row */}
        <div className="relative grid grid-cols-2 gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => {
              triggerHapticFeedback(10);
              onBookNew300({ sourceLabel: 'Mobile Hero CTA: Book @ ₹300' });
            }}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-cyan-500 px-3 py-2 text-xs font-extrabold text-slate-950 shadow-md shadow-cyan-500/25 cursor-pointer active:scale-95 transition-transform"
          >
            <span>Book @ ₹300</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHapticFeedback(10);
              onOpenRenewPopup({ sourceLabel: 'Mobile Hero CTA: Instant Renew' });
            }}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-600 bg-white/5 px-3 py-2 text-xs font-bold text-white hover:bg-white/10 cursor-pointer active:scale-95 transition-transform"
          >
            <CreditCard className="h-3.5 w-3.5 text-amber-400" />
            <span>Instant Renew</span>
          </button>
        </div>
      </section>

      {/* 2. 4x2 QUICK ACTIONS GRID */}
      <section aria-label="Quick Actions" className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-300">
            Quick Services
          </h2>
          <span className="text-[10px] font-semibold text-cyan-400">One-Tap Actions</span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => {
                  triggerHapticFeedback(8);
                  act.onClick();
                }}
                className="min-h-[76px] flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-800 bg-[#060D1F] p-2 text-center hover:border-cyan-500/40 active:scale-95 transition-all cursor-pointer"
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border ${act.accent}`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className="text-[10px] font-semibold text-slate-200 leading-tight line-clamp-1">
                  {act.label}
                </span>
              </button>
            );
          })}

          <a
            href={COMPANY_INFO.whatsappUrl}
            {...getNativeExternalLinkProps(isAppMode)}
            onClick={() => triggerHapticFeedback(8)}
            className="min-h-[76px] flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-800 bg-[#060D1F] p-2 text-center hover:border-emerald-500/40 active:scale-95 transition-all"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
              <MessageCircle className="h-5 w-5" />
            </span>
            <span className="text-[10px] font-semibold text-slate-200 leading-tight line-clamp-1">
              WhatsApp Help
            </span>
          </a>
        </div>
      </section>

      {/* 3. BILINGUAL LIVE TICKER STRIP */}
      <button
        type="button"
        onClick={() => {
          triggerHapticFeedback(8);
          onOpenAlertsModal();
        }}
        className="w-full min-h-[48px] flex items-center gap-2.5 rounded-2xl border border-amber-500/35 bg-gradient-to-r from-amber-500/15 via-[#091229] to-cyan-500/15 px-3 py-2 text-left cursor-pointer"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 shrink-0">
          <Bell className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
            {latestActiveNotice ? 'Live Network Notice' : 'Live Status · Kalyan East 421306'}
          </p>
          <p className="text-[11px] font-medium text-slate-100 truncate">{tickerText}</p>
        </div>
        <ArrowRight className="h-4 w-4 text-cyan-300 shrink-0" />
      </button>

      {/* 4. DARK-OBSIDIAN INTERACTIVE FIBER PLAN CARDS */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <div>
            <h2 className="font-display text-sm font-bold text-white">
              Fiber Broadband Plans
            </h2>
            <p className="text-[10px] font-semibold text-emerald-300">
              Final Price • No Extra GST • Unlimited Data
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSwitchView('plans')}
            className="min-h-[38px] rounded-xl border border-slate-700 bg-[#060D1F] px-2.5 py-1 text-[11px] font-bold text-cyan-300 cursor-pointer"
          >
            See All
          </button>
        </div>

        {/* Validity Toggle Chips (30D, 180D, 365D, 730D) */}
        <div
          role="group"
          aria-label="Select Plan Validity Days"
          className="grid grid-cols-4 gap-1.5 rounded-2xl border border-slate-800 bg-[#060D1F] p-1"
        >
          {VALIDITY_CHIPS.map((chip) => {
            const active = billingCycle === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  triggerHapticFeedback(6);
                  onChangeBillingCycle(chip.id);
                }}
                className={`min-h-[42px] flex flex-col items-center justify-center rounded-xl px-1 py-1 text-center transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-slate-950 font-extrabold shadow-md shadow-cyan-500/25'
                    : 'text-slate-300 hover:bg-white/5 font-semibold'
                }`}
              >
                <span className="font-mono text-xs">{chip.shortLabel}</span>
                <span className={`text-[9px] ${active ? 'text-slate-900' : 'text-slate-400'}`}>
                  {chip.daysLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Dark-Obsidian Plan Cards */}
        <div className="space-y-2.5">
          {broadbandPlans.map((plan) => {
            const rate =
              plan.tenureRates.find((r) => r.cycle === billingCycle) || plan.tenureRates[0];
            const isPopular = plan.speedMbps === 100 || plan.speedMbps === 200;

            return (
              <div
                key={plan.id}
                className={`rounded-2xl border p-3.5 space-y-3 transition-all ${
                  isPopular
                    ? 'border-cyan-500/45 bg-gradient-to-br from-[#081533] to-[#050C20] shadow-[0_6px_24px_rgba(6,182,212,0.12)]'
                    : 'border-slate-800 bg-[#060D1F]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <Wifi className="h-4 w-4 text-cyan-400 shrink-0" />
                      <span className="font-mono text-lg font-extrabold text-white tabular-nums">
                        {plan.speedMbps} Mbps
                      </span>
                      {isPopular && (
                        <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[9px] font-bold text-amber-300 uppercase">
                          Popular
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-300">{plan.audience}</p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono text-xl font-extrabold text-amber-300 tabular-nums">
                      ₹{rate.totalPrice.toLocaleString('en-IN')}
                    </p>
                    <p className="font-mono text-[10px] text-slate-400 tabular-nums">
                      ₹{rate.monthlyPrice}/mo · {rate.months === 12 ? 365 : rate.months === 24 ? 730 : rate.months * 30}D
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 font-semibold text-emerald-300">
                    <Check className="h-3 w-3" />
                    <span>Final Price • No Extra GST</span>
                  </span>
                  {rate.savePercent ? (
                    <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 font-bold text-cyan-300">
                      Save {rate.savePercent}%
                    </span>
                  ) : (
                    <span className="text-slate-400 font-medium">Unlimited Fiber Data</span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHapticFeedback(8);
                      onOpenRenewPopup({
                        preselectedOptionKey: `${plan.id}::${rate.cycle}`,
                        planName: `${plan.speedMbps} Mbps - ${rate.label}`,
                        paymentAmount: rate.totalPrice,
                        sourceLabel: `Mobile Plan Card Renew: ${plan.speedMbps} Mbps (${rate.label})`,
                      });
                    }}
                    className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#F96302] to-[#F59E0B] px-3 py-2 text-xs font-extrabold text-slate-950 cursor-pointer active:scale-95 transition-transform"
                  >
                    Renew ₹{rate.totalPrice.toLocaleString('en-IN')}
                  </button>
                  {!isRegisteredSession ? (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHapticFeedback(8);
                        onBookNew300({
                          planName: `${plan.speedMbps} Mbps - ${rate.label}`,
                          sourceLabel: `Mobile Plan Card Book ₹300 (${plan.speedMbps} Mbps)`,
                        });
                      }}
                      className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-bold text-cyan-200 cursor-pointer active:scale-95 transition-transform"
                    >
                      Book @ ₹300
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSwitchView('plans')}
                      className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 cursor-pointer"
                    >
                      Full Details
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. KALYAN EAST 421306 COMPACT AREA CHIPS + SELF-SERVICE & POLICIES */}
      <section className="rounded-2xl border border-slate-800 bg-[#060D1F] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold text-cyan-300">
            Kalyan East 421306 Coverage
          </p>
          <span className="text-[10px] text-slate-400">Same-Day Setup</span>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto scroll-touch-x pb-1">
          {KALYAN_EAST_421306_AREAS.slice(0, 8).map((loc) => (
            <button
              key={loc.area}
              type="button"
              onClick={() =>
                onBookNew300({
                  sourceLabel: `Mobile Area Chip: ${loc.area}`,
                })
              }
              className="min-h-[36px] shrink-0 rounded-xl border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-cyan-400/50 cursor-pointer"
            >
              {loc.area}
            </button>
          ))}
        </div>

        <div className="pt-1 border-t border-slate-800 flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => onSwitchView('wifi_shift')}
            className="min-h-[38px] rounded-xl border border-slate-700 bg-white/5 px-2.5 py-1 font-semibold text-slate-200 cursor-pointer"
          >
            Wi-Fi / Shifting
          </button>
          <button
            type="button"
            onClick={() => onSwitchView('refer')}
            className="min-h-[38px] rounded-xl border border-slate-700 bg-white/5 px-2.5 py-1 font-semibold text-slate-200 cursor-pointer"
          >
            Refer &amp; Earn
          </button>
          <button
            type="button"
            onClick={() => openAppPermissionsModal()}
            className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-200 cursor-pointer"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Permissions</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenCompliancePage('privacy')}
            className="min-h-[38px] rounded-xl border border-slate-700 bg-white/5 px-2.5 py-1 font-semibold text-slate-300 cursor-pointer"
          >
            Policies
          </button>
        </div>
      </section>

      {/* SPEED TEST MODAL (triggered from 4x2 Quick Grid) */}
      {speedTestOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 backdrop-blur-md p-3 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Live Fiber Speed Test"
          onClick={() => setSpeedTestOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-slate-700 bg-[#040814] p-3 shadow-2xl space-y-2"
          >
            <div className="flex items-center justify-between px-1">
              <span className="font-display text-sm font-bold text-white flex items-center gap-1.5">
                <Gauge className="h-4 w-4 text-cyan-400" />
                <span>Live Fiber Speed Test</span>
              </span>
              <button
                type="button"
                onClick={() => setSpeedTestOpen(false)}
                aria-label="Close speed test"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <LiveFiberSpeedTestWidget
              variant="dark"
              planSpeedMbps={loggedInCustomer?.speedMbps}
            />
          </div>
        </div>
      )}

      {/* TARIFF CHART MODAL (triggered from 4x2 Quick Grid) */}
      {tariffModalOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="All-Inclusive Fiber Tariff Chart"
          onClick={() => setTariffModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-slate-700 bg-[#060D1F] text-white shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#040814]">
              <div>
                <h3 className="font-display text-sm font-bold text-white">
                  All-Inclusive Tariff Chart
                </h3>
                <p className="text-[11px] text-emerald-300 font-semibold">
                  Final Price • No Extra GST
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTariffModalOpen(false)}
                aria-label="Close tariff chart"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-auto p-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[10px] uppercase text-cyan-300">
                    <th className="py-2 pr-2">Speed</th>
                    <th className="py-2 px-1.5">30D</th>
                    <th className="py-2 px-1.5">180D</th>
                    <th className="py-2 px-1.5">365D</th>
                    <th className="py-2 pl-1.5">730D</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono">
                  {broadbandPlans.map((p) => {
                    const r1 = p.tenureRates.find((r) => r.cycle === '1m');
                    const r6 = p.tenureRates.find((r) => r.cycle === '6m');
                    const r12 = p.tenureRates.find((r) => r.cycle === '12m');
                    const r24 = p.tenureRates.find((r) => r.cycle === '24m');
                    return (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-2 font-bold text-white whitespace-nowrap">
                          {p.speedMbps} Mbps
                        </td>
                        <td className="py-2.5 px-1.5 text-slate-200">₹{r1?.totalPrice ?? '-'}</td>
                        <td className="py-2.5 px-1.5 text-slate-200">₹{r6?.totalPrice ?? '-'}</td>
                        <td className="py-2.5 px-1.5 text-amber-300 font-bold">
                          ₹{r12?.totalPrice ?? '-'}
                        </td>
                        <td className="py-2.5 pl-1.5 text-cyan-300 font-bold">
                          ₹{r24?.totalPrice ?? '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
