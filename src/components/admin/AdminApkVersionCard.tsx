import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Rocket,
  Smartphone,
  UploadCloud,
} from 'lucide-react';
import {
  buildApkDownloadFilename,
  buildVersionedApkPath,
  useAndroidAppUpdate,
} from '../../contexts/AndroidUpdateContext';
import { formatAppVersion } from '../../firestoreDb';

interface AdminApkVersionCardProps {
  operatorToken?: string;
  theme?: 'dark' | 'light';
}

export const AdminApkVersionCard: React.FC<AdminApkVersionCardProps> = ({
  operatorToken,
  theme = 'dark',
}) => {
  const {
    buildIndex,
    versionLabel,
    updatedAt,
    apkUrl,
    apkDownloadFilename,
    isLiveFirestoreSynced,
    releaseNextVersion,
    publishNextVersion,
  } = useAndroidAppUpdate();

  const nextBuildIndex = buildIndex + 1;
  const nextVersionLabel = formatAppVersion(nextBuildIndex);

  const [manualBuildIndexInput, setManualBuildIndexInput] = useState<string>(String(nextBuildIndex));
  const [apkUrlInput, setApkUrlInput] = useState<string>(apkUrl);
  const [busyAction, setBusyAction] = useState<'increment' | 'manual' | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setManualBuildIndexInput(String(buildIndex + 1));
  }, [buildIndex]);

  useEffect(() => {
    if (apkUrl) {
      setApkUrlInput(apkUrl);
    }
  }, [apkUrl]);

  const parsedManualNum = Number(manualBuildIndexInput);
  const manualFormattedPreview =
    Number.isFinite(parsedManualNum) && parsedManualNum >= 1
      ? formatAppVersion(Math.round(parsedManualNum))
      : nextVersionLabel;

  const handleReleaseNext = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyAction('increment');
    const res = await releaseNextVersion({
      apkUrl: apkUrlInput.trim(),
      operatorToken,
    });
    setBusyAction(null);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not increment app_config/android_update in Firebase.');
      return;
    }
    const savedConfig = res.config;
    if (savedConfig?.apkUrl) {
      setApkUrlInput(savedConfig.apkUrl);
    }
    const committedLabel = savedConfig?.versionLabel || nextVersionLabel;
    const committedIdx = savedConfig?.buildIndex ?? nextBuildIndex;
    const committedFile = savedConfig?.fileName || buildApkDownloadFilename(committedIdx);
    const committedUrl = savedConfig?.apkUrl || buildVersionedApkPath(committedIdx);
    setStatusMsg(
      `Published buildIndex #${committedIdx} → ${committedLabel} (${committedFile} → ${committedUrl}) to Firebase (app_config/android_update). All website APK badges now show "NEW UPDATE ${committedLabel}".`
    );
  };

  const handleManualPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    const parsed = Number(manualBuildIndexInput);
    if (!Number.isFinite(parsed) || parsed < buildIndex || parsed > 100000) {
      setErrorMsg(
        `Please enter a buildIndex >= ${buildIndex} (current live ${versionLabel}). Lower numbers cannot overwrite a higher Firebase buildIndex.`
      );
      return;
    }

    const cleanIndex = Math.round(parsed);
    const targetFileName = buildApkDownloadFilename(cleanIndex);
    setBusyAction('manual');
    const res = await publishNextVersion(cleanIndex, {
      apkUrl: apkUrlInput.trim() || buildVersionedApkPath(cleanIndex),
      fileName: targetFileName,
      operatorToken,
    });
    setBusyAction(null);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not update app_config/android_update in Firebase.');
      return;
    }
    const savedConfig = res.config;
    if (savedConfig?.apkUrl) {
      setApkUrlInput(savedConfig.apkUrl);
    }
    const committedLabel = savedConfig?.versionLabel || formatAppVersion(cleanIndex);
    setStatusMsg(
      `Updated Firebase (app_config/android_update) to buildIndex #${cleanIndex} (${committedLabel} · ${savedConfig?.fileName || targetFileName}). Website & Android apps synced.`
    );
  };

  const isDark = theme === 'dark';

  return (
    <div
      className={
        isDark
          ? 'rounded-2xl border border-emerald-500/35 bg-[#0F1C3F]/95 p-4 sm:p-5 shadow-xl space-y-4'
          : 'rounded-xl border border-emerald-200 bg-white p-5 shadow-sm space-y-4'
      }
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={
              isDark
                ? 'flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 shrink-0'
                : 'flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 shrink-0'
            }
          >
            <Smartphone className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3
                className={
                  isDark
                    ? 'text-sm sm:text-base font-bold text-white'
                    : 'text-sm sm:text-base font-bold text-[#0A1E46]'
                }
              >
                APK Version Manager
              </h3>
              <span
                className={
                  isDark
                    ? 'inline-flex items-center gap-1 rounded-full border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-200 font-mono'
                    : 'inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800 font-mono'
                }
              >
                Live: {versionLabel} (#{buildIndex})
              </span>
              <span
                className={
                  isDark
                    ? 'inline-flex items-center gap-1 rounded-full border border-cyan-400/35 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-200'
                    : 'inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800'
                }
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>{isLiveFirestoreSynced ? 'Firebase Synced' : 'Firebase Ready'}</span>
              </span>
            </div>
            <p className={isDark ? 'text-xs text-slate-300 mt-0.5' : 'text-xs text-slate-600 mt-0.5'}>
              Single source of truth: <span className="font-mono">app_config/android_update</span> · Last updated: <span className="font-semibold">{updatedAt}</span>
            </p>
          </div>
        </div>

        {/* One-Click Atomic Increment Release Button */}
        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => void handleReleaseNext()}
          className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-60 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow-lg shadow-emerald-500/25 transition-all cursor-pointer shrink-0"
        >
          {busyAction === 'increment' ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Rocket className="h-4 w-4" />
          )}
          <span>Release Next Version ({nextVersionLabel})</span>
        </button>
      </div>

      {/* Live Website Badge Preview */}
      <div
        className={
          isDark
            ? 'rounded-xl border border-slate-700/80 bg-[#070E24]/90 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2'
            : 'rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2'
        }
      >
        <span className={isDark ? 'text-[11px] font-semibold text-slate-400' : 'text-[11px] font-semibold text-slate-500'}>
          Live Website Preview:
        </span>
        <div className="inline-flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-gradient-to-r from-emerald-500 to-teal-500 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white shadow-sm">
            🆕 NEW UPDATE {versionLabel}
          </span>
          <span className={isDark ? 'text-xs font-bold text-white' : 'text-xs font-bold text-[#0A1E46]'}>
            Download {versionLabel}
          </span>
          <span className={isDark ? 'text-[11px] font-mono text-cyan-300' : 'text-[11px] font-mono text-slate-500'}>
            {apkDownloadFilename}
          </span>
        </div>
      </div>

      {/* Feedback Alerts */}
      {statusMsg && (
        <div
          role="status"
          className={
            isDark
              ? 'rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-medium text-emerald-200 flex items-start gap-2'
              : 'rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 flex items-start gap-2'
          }
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className={
            isDark
              ? 'rounded-xl border border-rose-400/45 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200 flex items-start gap-2'
              : 'rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 flex items-start gap-2'
          }
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
          <span className="break-words">{errorMsg}</span>
        </div>
      )}

      {/* Manual Build Index + APK URL Form */}
      <form
        onSubmit={(e) => void handleManualPublish(e)}
        className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
      >
        <div className="sm:col-span-3">
          <label
            htmlFor={`apk-manual-ver-${theme}`}
            className={
              isDark
                ? 'block text-[11px] font-semibold text-slate-300 mb-1'
                : 'block text-xs font-semibold text-slate-600 mb-1'
            }
          >
            Build Index # (<span className="font-mono text-emerald-400">→ {manualFormattedPreview}</span>)
          </label>
          <input
            id={`apk-manual-ver-${theme}`}
            type="number"
            min={buildIndex}
            max={100000}
            step={1}
            value={manualBuildIndexInput}
            onChange={(e) => {
              setManualBuildIndexInput(e.target.value);
              setStatusMsg(null);
              setErrorMsg(null);
            }}
            placeholder={`e.g. ${nextBuildIndex}`}
            className={
              isDark
                ? 'w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#070E24] px-3 py-2 font-mono text-[16px] text-white focus:border-emerald-400 focus:outline-none'
                : 'w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-[16px] text-[#0A1E46] focus:border-emerald-500 focus:outline-none'
            }
          />
        </div>

        <div className="sm:col-span-6">
          <label
            htmlFor={`apk-url-${theme}`}
            className={
              isDark
                ? 'block text-[11px] font-semibold text-slate-300 mb-1'
                : 'block text-xs font-semibold text-slate-600 mb-1'
            }
          >
            APK Download URL
          </label>
          <input
            id={`apk-url-${theme}`}
            type="text"
            value={apkUrlInput}
            onChange={(e) => {
              setApkUrlInput(e.target.value);
              setStatusMsg(null);
              setErrorMsg(null);
            }}
            placeholder={buildVersionedApkPath(buildIndex)}
            className={
              isDark
                ? 'w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#070E24] px-3 py-2 font-mono text-[16px] text-white focus:border-emerald-400 focus:outline-none'
                : 'w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-[16px] text-[#0A1E46] focus:border-emerald-500 focus:outline-none'
            }
          />
        </div>

        <div className="sm:col-span-3">
          <button
            type="submit"
            disabled={busyAction !== null}
            className={
              isDark
                ? 'w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F96302] hover:bg-[#e05800] disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-md transition-colors cursor-pointer'
                : 'w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0A1E46] hover:bg-[#132c5e] disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-bold text-white transition-colors cursor-pointer'
            }
          >
            {busyAction === 'manual' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UploadCloud className="h-4 w-4" />
            )}
            <span>Publish Update</span>
          </button>
        </div>
      </form>
    </div>
  );
};
