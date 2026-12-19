import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  RefreshCw,
  X,
} from 'lucide-react';
import type {
  NoticeAcknowledgementRecord,
  ServiceAlertLanguage,
  ServiceNoticeRecord,
} from '../../shared/serviceAlertsCore';
import type { CustomerAccount } from '../types/isp';
import {
  acknowledgeServiceNotice,
  fetchPublicServiceAlerts,
  getActiveSubscriberKey,
  getSavedAlertLanguagePreference,
  isNoticeAcknowledgedLocallyOrInDb,
  saveAlertLanguagePreference,
  subscribePublicServiceAlerts,
} from '../utils/serviceAlertsClient';

interface MobileAlertsModalProps {
  isOpen: boolean;
  onClose: () => void;
  loggedInCustomer?: CustomerAccount;
  onNoticesUpdated?: (activeCount: number, latestNotice?: ServiceNoticeRecord | null) => void;
}

export const MobileAlertsModal: React.FC<MobileAlertsModalProps> = ({
  isOpen,
  onClose,
  loggedInCustomer,
  onNoticesUpdated,
}) => {
  const [notices, setNotices] = useState<ServiceNoticeRecord[]>([]);
  const [acks, setAcks] = useState<NoticeAcknowledgementRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [lang, setLang] = useState<ServiceAlertLanguage>(() =>
    getSavedAlertLanguagePreference()
  );

  const subscriberKey = getActiveSubscriberKey(loggedInCustomer || null);

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const res = await fetchPublicServiceAlerts(loggedInCustomer || null);
      const sorted = [...res.notices].sort(
        (a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0)
      );
      setNotices(sorted);
      setAcks(res.acknowledgements);
      const activeList = sorted.filter((n) => n.status === 'active');
      onNoticesUpdated?.(activeList.length, activeList[0] || null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    void loadAlerts();
    const unsub = subscribePublicServiceAlerts((live) => {
      const sorted = [...live].sort(
        (a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0)
      );
      setNotices(sorted);
      const activeList = sorted.filter((n) => n.status === 'active');
      onNoticesUpdated?.(activeList.length, activeList[0] || null);
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, loggedInCustomer?.id]);

  if (!isOpen) return null;

  const handleChangeLang = (next: ServiceAlertLanguage) => {
    setLang(next);
    saveAlertLanguagePreference(next);
  };

  const handleAck = async (notice: ServiceNoticeRecord) => {
    await acknowledgeServiceNotice({
      noticeId: notice.id,
      subscriberKey,
      customer: loggedInCustomer || null,
      languageViewed: lang,
    });
    setAcks((prev) => [
      ...prev,
      {
        id: `ack-${notice.id}`,
        notice_id: notice.id,
        subscriber_key: subscriberKey,
        customer_user_id: loggedInCustomer?.userId || null,
        language_viewed: lang,
        acknowledged_at: new Date().toISOString(),
      },
    ]);
  };

  const activeNotices = notices.filter(
    (n) => n.status === 'active' || n.status === 'restored'
  );

  return (
    <div
      className="fixed inset-0 z-[99999] flex items-end sm:items-center justify-center bg-[#020612]/80 backdrop-blur-sm p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Service Alerts and Network Notices"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg min-h-[240px] max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-slate-700/80 bg-[#0F172A] text-white shadow-2xl overflow-hidden"
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3.5 border-b border-slate-800 bg-[#040814]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 shrink-0">
              <Bell className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold text-white truncate">
                Network Alerts &amp; Notices
              </h2>
              <p className="text-[11px] text-cyan-300/90 flex items-center gap-1 truncate">
                <MapPin className="h-3 w-3 shrink-0" />
                <span>Kalyan East • 421306</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void loadAlerts()}
              disabled={loading}
              aria-label="Refresh network alerts"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-cyan-300 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close alerts modal"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Language Toggle Bar */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-800/80 bg-[#081024]">
          <span className="text-[11px] font-semibold text-slate-400">Notice Language</span>
          <div className="inline-flex items-center rounded-xl bg-slate-900 border border-slate-700/70 p-0.5">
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
                onClick={() => handleChangeLang(opt.id)}
                className={`min-h-[34px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  lang === opt.id
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Notices List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] space-y-3">
          {loading && activeNotices.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-center text-xs text-slate-400">
              Checking live fiber network status...
            </div>
          ) : activeNotices.length === 0 ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center space-y-2">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <p className="font-display text-sm font-bold text-white">
                All Fiber Nodes Running Normally
              </p>
              <p className="text-xs text-slate-300">
                No active outages in Kalyan East (421306). All FTTH lines are operational at full
                speed.
              </p>
            </div>
          ) : (
            activeNotices.map((notice) => {
              const isEmergency = notice.priority === 'Emergency';
              const isRestored =
                notice.status === 'restored' || notice.category === 'Service Restored';
              const acked = isNoticeAcknowledgedLocallyOrInDb(
                notice.id,
                subscriberKey,
                acks,
                loggedInCustomer?.userId
              );
              const showEn = lang === 'en' || lang === 'both' || lang === 'bilingual';
              const showMr =
                (lang === 'mr' || lang === 'both' || lang === 'bilingual') &&
                Boolean(notice.title_mr || notice.message_mr);

              return (
                <article
                  key={notice.id}
                  className={`rounded-2xl border p-4 space-y-2.5 ${
                    isRestored
                      ? 'border-emerald-500/40 bg-emerald-950/30'
                      : isEmergency
                        ? 'border-amber-500/50 bg-amber-950/30'
                        : 'border-cyan-500/35 bg-[#0B1633]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        isRestored
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : isEmergency
                            ? 'bg-amber-500/25 text-amber-300'
                            : 'bg-cyan-500/20 text-cyan-300'
                      }`}
                    >
                      {isRestored ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : isEmergency ? (
                        <AlertTriangle className="h-3 w-3" />
                      ) : (
                        <Info className="h-3 w-3" />
                      )}
                      <span>{notice.category}</span>
                    </span>
                    <span className="text-[10px] text-slate-400 flex items-center gap-1 shrink-0">
                      <Clock className="h-3 w-3" />
                      <span>
                        {new Date(notice.created_at).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </span>
                    </span>
                  </div>

                  {showEn && (
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-white leading-snug">
                        {notice.title_en}
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {notice.message_en}
                      </p>
                    </div>
                  )}

                  {showMr && (
                    <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 space-y-1">
                      {notice.title_mr && (
                        <p className="text-xs font-bold text-cyan-200">{notice.title_mr}</p>
                      )}
                      {notice.message_mr && (
                        <p className="text-xs text-slate-200 leading-relaxed">{notice.message_mr}</p>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-400">
                    <span className="truncate">
                      Area: <strong className="text-slate-200">{notice.affected_area_label}</strong>
                    </span>
                    {notice.status === 'active' && !acked ? (
                      <button
                        type="button"
                        onClick={() => void handleAck(notice)}
                        className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-cyan-500/20 border border-cyan-400/40 px-3 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/30 shrink-0 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Mark Read</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300 shrink-0">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Read</span>
                      </span>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
