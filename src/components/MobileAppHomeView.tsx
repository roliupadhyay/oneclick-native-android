import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  CreditCard,
  Gauge,
  PackageCheck,
  Sparkles,
  Wifi,
  X,
} from 'lucide-react';
import type { BillingCycle, BroadbandPlan, CustomerAccount } from '../types/isp';
import { triggerHapticFeedback } from '../utils/nativeAppBridge';
import { LiveFiberSpeedTestWidget } from './CustomerDelightPack';

interface MobileAppHomeViewProps {
  broadbandPlans: BroadbandPlan[];
  billingCycle: BillingCycle;
  onChangeBillingCycle: (cycle: BillingCycle) => void;
  loggedInCustomer?: CustomerAccount;
  isRegisteredSession: boolean;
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
  isRegisteredSession,
  onBookNew300,
  onOpenRenewPopup,
  onSwitchView,
}) => {
  const [speedTestOpen, setSpeedTestOpen] = useState(false);

  const quickActions = [
    {
      id: 'plans',
      label: 'Plans',
      icon: Wifi,
      iconBg: 'bg-blue-50 text-[#0B1F51] border-blue-200',
      onClick: () => onSwitchView('plans'),
    },
    {
      id: 'renew',
      label: 'Renew',
      icon: CreditCard,
      iconBg: 'bg-orange-50 text-[#F96302] border-orange-200',
      onClick: () => onOpenRenewPopup({ sourceLabel: 'Mobile Quick Row: Renew' }),
    },
    {
      id: 'speed_test',
      label: 'Speed Test',
      icon: Gauge,
      iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      onClick: () => setSpeedTestOpen(true),
    },
    {
      id: 'track',
      label: 'Track Booking',
      icon: PackageCheck,
      iconBg: 'bg-sky-50 text-sky-700 border-sky-200',
      onClick: () => onSwitchView('track'),
    },
  ] as const;

  return (
    <div className="bg-[#F4F7FB] text-[#0F172A] px-3.5 pt-3.5 pb-6 space-y-5">
      {/* 1. CLEAN ROUNDED HERO BANNER (Dark Navy Contrast) */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B1F51] via-[#112B6E] to-[#1A43A8] p-4 text-white shadow-md">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full bg-white/10 blur-xl"
        />
        <div className="relative flex items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-blue-100">
              <Sparkles className="h-3 w-3 text-[#FF9A4D]" />
              <span>Kalyan East • 421306</span>
            </span>
            <h1 className="font-display text-[17px] font-extrabold leading-snug tracking-tight text-white">
              Book New Fiber Connection @ <span className="text-[#FF9A4D]">₹300</span>
            </h1>
            <p className="text-[11px] text-blue-100/90">
              100% adjusted in 1st bill · Same-day installation
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHapticFeedback(10);
              onBookNew300({ sourceLabel: 'Mobile Hero Banner: Book Now' });
            }}
            className="min-h-[44px] shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#F96302] hover:bg-[#EA580C] px-4 py-2 text-xs font-extrabold text-white shadow-md shadow-orange-950/30 active:scale-95 transition-transform cursor-pointer whitespace-nowrap"
          >
            <span>Book Now</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* 2. SIMPLE 4-COLUMN QUICK ACTIONS ROW (Crisp White Cards) */}
      <section aria-label="Quick Actions" className="grid grid-cols-4 gap-2">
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
              className="min-h-[78px] flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-200/90 bg-white p-2 text-center shadow-xs hover:border-[#0B1F51]/35 active:scale-95 transition-all cursor-pointer"
            >
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-xl border ${act.iconBg}`}
              >
                <Icon className="h-4.5 w-4.5" />
              </span>
              <span className="text-[11px] font-semibold text-slate-800 leading-tight line-clamp-1">
                {act.label}
              </span>
            </button>
          );
        })}
      </section>

      {/* 3. CLEAN FIBER BROADBAND PLAN CARDS (30D / 180D / 365D / 730D) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#0B1F51]">
              Fiber Broadband Plans
            </h2>
            <p className="text-[11px] font-semibold text-emerald-700">
              Final Price • No Extra GST
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSwitchView('plans')}
            className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#0B1F51] shadow-xs cursor-pointer"
          >
            See All
          </button>
        </div>

        {/* Validity Toggle Tabs */}
        <div
          role="group"
          aria-label="Select Plan Validity Days"
          className="grid grid-cols-4 gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs"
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
                className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl px-1 py-1 text-center transition-all cursor-pointer ${
                  active
                    ? 'bg-[#0B1F51] text-white font-extrabold shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 font-semibold'
                }`}
              >
                <span className="font-mono text-xs">{chip.shortLabel}</span>
                <span className={`text-[9px] ${active ? 'text-blue-200' : 'text-slate-400'}`}>
                  {chip.daysLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Crisp White Plan Cards with Dark Navy Header Strip */}
        <div className="space-y-3">
          {broadbandPlans.map((plan) => {
            const rate =
              plan.tenureRates.find((r) => r.cycle === billingCycle) || plan.tenureRates[0];
            const isPopular = plan.speedMbps === 100 || plan.speedMbps === 200;
            const days = rate.months === 12 ? 365 : rate.months === 24 ? 730 : rate.months * 30;

            return (
              <div
                key={plan.id}
                className={`overflow-hidden rounded-2xl border bg-white shadow-xs transition-all ${
                  isPopular ? 'border-[#0B1F51]/35 ring-1 ring-[#0B1F51]/10' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 bg-[#0B1F51] px-4 py-2.5 text-white">
                  <div className="flex items-center gap-2 min-w-0">
                    <Wifi className="h-4 w-4 text-[#FF9A4D] shrink-0" />
                    <span className="font-mono text-base font-extrabold tabular-nums">
                      {plan.speedMbps} Mbps
                    </span>
                    {isPopular && (
                      <span className="rounded-full bg-[#F96302] px-2 py-0.5 text-[9px] font-bold uppercase text-white">
                        Popular
                      </span>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono text-lg font-extrabold tabular-nums">
                      ₹{rate.totalPrice.toLocaleString('en-IN')}
                    </span>
                    <span className="ml-1 text-[10px] font-medium text-blue-200">/ {days}D</span>
                  </div>
                </div>

                <div className="p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-semibold text-emerald-700">
                      <Check className="h-3 w-3" />
                      <span>Final Price • No Extra GST</span>
                    </span>
                    <span className="font-mono font-semibold text-slate-600 tabular-nums">
                      ₹{rate.monthlyPrice}/mo · Unlimited
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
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
                      className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-[#F96302] hover:bg-[#EA580C] px-3 py-2 text-xs font-extrabold text-white active:scale-95 transition-transform cursor-pointer"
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
                        className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[#0B1F51]/25 bg-blue-50/70 hover:bg-blue-100/70 px-3 py-2 text-xs font-bold text-[#0B1F51] active:scale-95 transition-transform cursor-pointer"
                      >
                        Book @ ₹300
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSwitchView('plans')}
                        className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                      >
                        View Details
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SPEED TEST MODAL */}
      {speedTestOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 no-print"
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
                className="inline-flex h-12 w-12 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 cursor-pointer"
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
    </div>
  );
};
