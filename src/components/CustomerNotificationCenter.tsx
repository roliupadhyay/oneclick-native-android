import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Clock,
  Languages,
  MapPin,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import {
  doesNoticeAffectCustomer,
  formatAlertTimestampIST,
  getNotificationTypeDisplayLabel,
  isNoticeActiveAt,
  NoticeAcknowledgementRecord,
  resolveCustomerArea,
  resolveCustomerAreaWithPincode,
  ServiceAlertLanguage,
  ServiceNoticeRecord,
} from '../../shared/serviceAlertsCore';
import type { CustomerAccount } from '../types/isp';
import {
  BrowserPushPermission,
  checkFcmOptedIn,
  getBrowserPushPermission,
  requestFcmPushPermission,
  subscribeFcmSdkChanges,
  subscribePushPermissionChanges,
} from '../utils/fcmBridge';
import {
  acknowledgeServiceNotice,
  fetchPublicServiceAlerts,
  getActiveSubscriberKey,
  getSavedAlertLanguagePreference,
  isNoticeAcknowledgedLocallyOrInDb,
  saveAlertLanguagePreference,
  subscribePublicServiceAlerts,
  syncPushSubscriptionToBackend,
} from '../utils/serviceAlertsClient';

interface CustomerNotificationCenterProps {
  customer: CustomerAccount;
  mode?: 'inline' | 'modal';
  onClose?: () => void;
  onUnreadCountChange?: (count: number) => void;
}

export const CustomerNotificationCenter: React.FC<CustomerNotificationCenterProps> = ({
  customer,
  mode = 'inline',
  onClose,
  onUnreadCountChange,
}) => {
  const [notices, setNotices] = useState<ServiceNoticeRecord[]>([]);
  const [acknowledgements, setAcknowledgements] = useState<NoticeAcknowledgementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [langPref, setLangPref] = useState<ServiceAlertLanguage>(() =>
    getSavedAlertLanguagePreference()
  );
  const [selectedNotice, setSelectedNotice] = useState<ServiceNoticeRecord | null>(null);
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);
  const [filterView, setFilterView] = useState<'all' | 'active' | 'history'>('all');

  const [pushPerm, setPushPerm] = useState<BrowserPushPermission>(() =>
    getBrowserPushPermission()
  );
  const [pushOptedIn, setPushOptedIn] = useState(false);
  const [enablingPush, setEnablingPush] = useState(false);

  const subscriberKey = useMemo(() => getActiveSubscriberKey(customer), [customer]);
  const customerArea = useMemo(
    () => resolveCustomerAreaWithPincode(customer) || resolveCustomerArea(customer),
    [customer]
  );

  const syncCenter = useCallback(async () => {
    try {
      const res = await fetchPublicServiceAlerts(customer);
      setNotices(res.notices);
      setAcknowledgements(res.acknowledgements);
      setLangPref(getSavedAlertLanguagePreference());
    } finally {
      setLoading(false);
    }
  }, [customer]);

  useEffect(() => {
    void syncCenter();
    const unsub = subscribePublicServiceAlerts(() => {
      void syncCenter();
    });
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncCenter();
      }
    }, 120_000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, [syncCenter]);

  useEffect(() => {
    const refreshPush = () => {
      const perm = getBrowserPushPermission();
      setPushPerm(perm);
      if (perm === 'granted') {
        void checkFcmOptedIn().then(setPushOptedIn);
      } else {
        setPushOptedIn(false);
      }
    };
    refreshPush();
    const u1 = subscribePushPermissionChanges(refreshPush);
    const u2 = subscribeFcmSdkChanges(refreshPush);
    return () => {
      u1();
      u2();
    };
  }, []);

  // Notices matching this customer (including active, restored, and closed history)
  const customerNotices = useMemo(() => {
    return notices.filter((n) => doesNoticeAffectCustomer(n, customer));
  }, [notices, customer]);

  const { activeAlerts, pastNotices, unacknowledgedActiveCount } = useMemo(() => {
    const nowMs = Date.now();
    const active: ServiceNoticeRecord[] = [];
    const past: ServiceNoticeRecord[] = [];
    let unread = 0;

    for (const n of customerNotices) {
      if (isNoticeActiveAt(n, nowMs)) {
        active.push(n);
        if (
          !isNoticeAcknowledgedLocallyOrInDb(
            n.id,
            subscriberKey,
            acknowledgements,
            customer.userId,
            n.start_at
          )
        ) {
          unread += 1;
        }
      } else {
        past.push(n);
      }
    }
    return {
      activeAlerts: active,
      pastNotices: past,
      unacknowledgedActiveCount: unread,
    };
  }, [customerNotices, subscriberKey, acknowledgements, customer.userId]);

  useEffect(() => {
    onUnreadCountChange?.(unacknowledgedActiveCount);
  }, [unacknowledgedActiveCount, onUnreadCountChange]);

  const handleToggleLang = (next: ServiceAlertLanguage) => {
    setLangPref(next);
    saveAlertLanguagePreference(next);
  };

  const handleEnablePush = async () => {
    if (enablingPush) return;
    setEnablingPush(true);
    try {
      const res = await requestFcmPushPermission();
      setPushPerm(res.permission);
      setPushOptedIn(res.optedIn);
      await syncPushSubscriptionToBackend({
        customer,
        preferredLanguage: langPref,
      });
    } finally {
      setEnablingPush(false);
    }
  };

  const handleAcknowledge = async (notice: ServiceNoticeRecord) => {
    if (acknowledgingId) return;
    setAcknowledgingId(notice.id);
    try {
      await acknowledgeServiceNotice({
        noticeId: notice.id,
        customer,
        languageViewed: langPref,
      });
      await syncCenter();
    } finally {
      setAcknowledgingId(null);
    }
  };

  const displayedNotices =
    filterView === 'active'
      ? activeAlerts
      : filterView === 'history'
        ? pastNotices
        : [...activeAlerts, ...pastNotices];

  const getCardStyle = (n: ServiceNoticeRecord, isActive: boolean) => {
    if (n.category === 'Service Restored' || n.status === 'restored') {
      return 'border-emerald-500/45 bg-emerald-950/25';
    }
    if (!isActive) return 'border-slate-700/70 bg-[#070E24]/80';
    if (n.priority === 'Emergency') return 'border-rose-500/55 bg-rose-950/25';
    if (n.priority === 'Important') return 'border-amber-500/50 bg-amber-950/20';
    return 'border-cyan-500/45 bg-[#091430]';
  };

  const getCategoryIcon = (n: ServiceNoticeRecord) => {
    if (n.category === 'Service Restored' || n.status === 'restored') {
      return <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />;
    }
    if (n.priority === 'Emergency') {
      return <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />;
    }
    if (n.priority === 'Important') {
      return <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />;
    }
    return <Wrench className="h-4 w-4 text-cyan-400 shrink-0" />;
  };

  return (
    <section
      aria-label="Customer Notification Center"
      className={
        mode === 'modal'
          ? 'w-full max-w-3xl max-h-[90dvh] overflow-y-auto rounded-3xl border border-slate-700/80 bg-[#0B1736] p-5 sm:p-6 text-white shadow-2xl space-y-4'
          : 'rounded-3xl border border-slate-700/70 bg-[#0B1736]/95 p-4 sm:p-6 text-white shadow-xl space-y-4'
      }
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-amber-400 shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-extrabold text-white">
              Service Alerts &amp; Notification Center
            </h2>
            {unacknowledgedActiveCount > 0 && (
              <span className="rounded-md bg-rose-500/20 border border-rose-400/50 px-2 py-0.5 text-[11px] font-bold text-rose-200 tabular-nums">
                {unacknowledgedActiveCount} New
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3 text-cyan-400" />
              Service Area: <strong className="text-slate-200">{customerArea || 'Not Assigned'}</strong>
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Language Switcher */}
          <div className="inline-flex items-center rounded-xl border border-slate-700 bg-[#060D1F] p-0.5 text-[11px] font-bold">
            {(
              [
                { id: 'both', label: 'EN + मराठी' },
                { id: 'en', label: 'English' },
                { id: 'mr', label: 'मराठी' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleToggleLang(opt.id)}
                className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                  langPref === opt.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {mode === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Notification Center"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Push Permission Status Strip */}
      <div className="rounded-2xl border border-slate-700/80 bg-[#060D1F] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
        <div className="flex items-center gap-2.5">
          {pushPerm === 'granted' && pushOptedIn ? (
            <Bell className="h-4 w-4 text-emerald-400 shrink-0" />
          ) : (
            <BellOff className="h-4 w-4 text-amber-400 shrink-0" />
          )}
          <div>
            <p className="font-bold text-white">
              {pushPerm === 'granted' && pushOptedIn
                ? 'Device Push Notifications Active'
                : pushPerm === 'denied'
                  ? 'Push Permission Blocked in Browser'
                  : 'Push Notifications Not Enabled Yet'}
            </p>
            <p className="text-[11px] text-slate-400">
              {pushPerm === 'granted' && pushOptedIn
                ? 'Receive fiber outage & Service Restored alerts instantly on your device.'
                : pushPerm === 'denied'
                  ? 'Allow Notifications in your browser site settings to receive lock-screen outage updates.'
                  : 'Enable alerts to receive immediate Service Restored and area outage updates.'}
            </p>
          </div>
        </div>

        {pushPerm === 'default' && (
          <button
            type="button"
            onClick={() => void handleEnablePush()}
            disabled={enablingPush}
            className="min-h-[38px] rounded-xl bg-amber-500 hover:bg-amber-400 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 shrink-0 cursor-pointer disabled:opacity-60"
          >
            {enablingPush ? 'Enabling...' : 'Enable Alerts'}
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: `All Notices (${customerNotices.length})` },
            { id: 'active', label: `Active Now (${activeAlerts.length})` },
            { id: 'history', label: `Previous & Restored (${pastNotices.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterView(tab.id)}
            className={`min-h-[36px] rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors tabular-nums ${
              filterView === tab.id
                ? 'border-cyan-400 bg-cyan-500/20 text-white'
                : 'border-slate-700 bg-[#060D1F] text-slate-300 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Notices Feed */}
      {loading ? (
        <p className="py-6 text-center text-xs text-slate-400">Loading your service notices...</p>
      ) : displayedNotices.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#060D1F] p-6 text-center space-y-1.5">
          <CheckCircle2 className="h-7 w-7 text-emerald-400 mx-auto" />
          <p className="text-sm font-bold text-white">No Service Outages for Your Connection</p>
          <p className="text-xs text-slate-400">
            All broadband nodes in {customerArea || 'your area'} are operating normally.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {displayedNotices.map((n) => {
            const isActive = isNoticeActiveAt(n);
            const ackEntry = acknowledgements.find(
              (a) =>
                a.notice_id === n.id &&
                (a.subscriber_key === subscriberKey || a.customer_user_id === customer.userId)
            );
            const isAcked = isNoticeAcknowledgedLocallyOrInDb(
              n.id,
              subscriberKey,
              acknowledgements,
              customer.userId,
              n.start_at
            );

            return (
              <div
                key={n.id}
                className={`rounded-2xl border p-4 space-y-2.5 transition-colors ${getCardStyle(n, isActive)}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {getCategoryIcon(n)}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                        <span className="uppercase text-cyan-300">
                          {getNotificationTypeDisplayLabel(n.category)}
                        </span>
                        <span className="text-slate-500">·</span>
                        <span className="text-amber-300">{n.priority}</span>
                        <span className="text-slate-500">·</span>
                        <span className="uppercase text-slate-300">
                          {isActive ? 'Active' : n.status}
                        </span>
                      </div>

                      {(langPref === 'both' || langPref === 'en') && (
                        <>
                          <h3 className="text-sm font-bold text-white">{n.title_en}</h3>
                          <p className="text-xs text-slate-200 leading-relaxed">{n.message_en}</p>
                        </>
                      )}

                      {(langPref === 'both' || langPref === 'mr') && (
                        <div className={langPref === 'both' ? 'pt-1 border-t border-slate-800/70' : ''}>
                          <h4 className="text-xs sm:text-sm font-bold text-amber-200">{n.title_mr}</h4>
                          <p className="text-xs text-slate-300 leading-relaxed">{n.message_mr}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70 text-[11px] text-slate-400 tabular-nums">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-cyan-400" />
                      {formatAlertTimestampIST(n.start_at)}
                    </span>
                    {n.estimated_restoration_at && (
                      <span>ETR: {formatAlertTimestampIST(n.estimated_restoration_at)}</span>
                    )}
                    <span>Area: {n.affected_area_label}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedNotice(n)}
                      className="min-h-[34px] rounded-lg border border-slate-700 bg-[#060D1F] hover:border-cyan-400 px-2.5 py-1 text-[11px] font-semibold text-slate-200 cursor-pointer"
                    >
                      Read Full Notice
                    </button>
                    {isAcked ? (
                      <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>
                          Acknowledged
                          {ackEntry?.acknowledged_at
                            ? ` · ${formatAlertTimestampIST(ackEntry.acknowledged_at)}`
                            : ''}
                        </span>
                      </span>
                    ) : (
                      isActive && (
                        <button
                          type="button"
                          disabled={acknowledgingId === n.id}
                          onClick={() => void handleAcknowledge(n)}
                          className="min-h-[34px] rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-slate-950 cursor-pointer disabled:opacity-60"
                        >
                          {acknowledgingId === n.id ? 'Saving...' : 'Acknowledge'}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Notice Reader Dialog */}
      {selectedNotice && (
        <div
          className="fixed inset-0 z-[98] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedNotice(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[88dvh] overflow-y-auto rounded-3xl border border-slate-700 bg-[#0B1736] p-5 sm:p-6 text-white space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                  {selectedNotice.category} · {selectedNotice.priority}
                </p>
                <h3 className="font-display text-lg font-extrabold text-white">
                  {selectedNotice.title_en}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNotice(null)}
                aria-label="Close notice reader"
                className="rounded-xl p-2 bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-slate-700 bg-[#060D1F] p-3 text-xs space-y-1 tabular-nums">
              <p>
                <span className="text-slate-400">Area: </span>
                <strong className="text-white">{selectedNotice.affected_area_label}</strong>
              </p>
              <p>
                <span className="text-slate-400">Started: </span>
                <span className="text-slate-200">{formatAlertTimestampIST(selectedNotice.start_at)}</span>
              </p>
              {selectedNotice.estimated_restoration_at && (
                <p>
                  <span className="text-slate-400">Est. Restoration: </span>
                  <span className="text-cyan-300">
                    {formatAlertTimestampIST(selectedNotice.estimated_restoration_at)}
                  </span>
                </p>
              )}
              {selectedNotice.restored_at && (
                <p>
                  <span className="text-slate-400">Restored At: </span>
                  <span className="text-emerald-300">
                    {formatAlertTimestampIST(selectedNotice.restored_at)}
                  </span>
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-cyan-500/30 bg-[#070E24] p-4 space-y-1">
              <p className="text-[10px] font-bold uppercase text-cyan-300 flex items-center gap-1">
                <Languages className="h-3 w-3" /> English Notice
              </p>
              <p className="text-xs sm:text-sm text-slate-100 leading-relaxed whitespace-pre-line">
                {selectedNotice.message_en}
              </p>
            </div>

            <div className="rounded-2xl border border-amber-400/35 bg-[#070E24] p-4 space-y-1">
              <p className="text-[10px] font-bold uppercase text-amber-300">मराठी सूचना (Marathi)</p>
              <p className="text-xs font-bold text-amber-200">{selectedNotice.title_mr}</p>
              <p className="text-xs sm:text-sm text-amber-50 leading-relaxed whitespace-pre-line">
                {selectedNotice.message_mr}
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedNotice(null)}
                className="min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-400 px-5 text-xs font-extrabold text-slate-950 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
