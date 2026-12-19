import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AndroidAppUpdateConfig,
  buildOfficialVersionedApkUrl,
  buildVersionedApkFilename,
  DEFAULT_ANDROID_BUILD_INDEX,
  DEFAULT_ANDROID_UPDATE_CONFIG,
  fetchAndroidUpdateFromFirestoreRest,
  formatAppVersion,
  OFFICIAL_ANDROID_APK_BASE_URL,
  publishAndroidUpdateToFirestore,
  subscribeAndroidUpdateFromFirestore,
} from '../firestoreDb';
import { ANDROID_APK_DOWNLOAD_URL } from '../utils/nativeAppBridge';

export interface AndroidUpdateContextValue {
  buildIndex: number;
  latestVersion: number;
  versionLabel: string;
  badgeVersionLabel: string;
  fileName: string;
  updatedAt: string;
  updatedAtIso?: string;
  apkUrl: string;
  apkDownloadFilename: string;
  resolvedApkDownloadUrl: string;
  isLiveFirestoreSynced: boolean;
  releaseNextVersion: (options?: {
    apkUrl?: string;
    operatorToken?: string;
  }) => Promise<{ ok: boolean; config?: AndroidAppUpdateConfig; error?: string }>;
  publishNextVersion: (
    nextBuildIndex?: number,
    options?: { apkUrl?: string; fileName?: string; operatorToken?: string }
  ) => Promise<{ ok: boolean; config?: AndroidAppUpdateConfig; error?: string }>;
}

export function buildApkDownloadFilename(buildIndex: number): string {
  return buildVersionedApkFilename(buildIndex);
}

export function buildVersionedApkPath(buildIndex: number): string {
  return buildOfficialVersionedApkUrl(buildIndex);
}

const AndroidUpdateContext = createContext<AndroidUpdateContextValue>({
  buildIndex: DEFAULT_ANDROID_UPDATE_CONFIG.buildIndex,
  latestVersion: DEFAULT_ANDROID_UPDATE_CONFIG.buildIndex,
  versionLabel: DEFAULT_ANDROID_UPDATE_CONFIG.versionLabel,
  badgeVersionLabel: DEFAULT_ANDROID_UPDATE_CONFIG.versionLabel.toUpperCase(),
  fileName: DEFAULT_ANDROID_UPDATE_CONFIG.fileName,
  updatedAt: DEFAULT_ANDROID_UPDATE_CONFIG.updatedAt,
  apkUrl: DEFAULT_ANDROID_UPDATE_CONFIG.apkUrl,
  apkDownloadFilename: DEFAULT_ANDROID_UPDATE_CONFIG.fileName,
  resolvedApkDownloadUrl: `${ANDROID_APK_DOWNLOAD_URL}?filename=${encodeURIComponent(DEFAULT_ANDROID_UPDATE_CONFIG.fileName)}`,
  isLiveFirestoreSynced: false,
  releaseNextVersion: async () => ({
    ok: false,
    error: 'AndroidUpdateProvider is not mounted.',
  }),
  publishNextVersion: async () => ({
    ok: false,
    error: 'AndroidUpdateProvider is not mounted.',
  }),
});

function isTrustedGitHubApkSource(parsed: URL): boolean {
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname.toLowerCase();
  if (host === 'github.com' || host.endsWith('.github.com')) {
    return path.startsWith('/roliupadhyay/');
  }
  if (host === 'api.github.com') {
    return path.startsWith('/repos/roliupadhyay/');
  }
  if (host === 'raw.githubusercontent.com') {
    return path.startsWith('/roliupadhyay/');
  }
  return host.endsWith('.githubusercontent.com');
}

function isOfficialFirstPartyApkUrl(parsed: URL): boolean {
  const host = parsed.hostname.toLowerCase();
  const isOfficialHost =
    host === 'oneclickinternetbroadbandservices.com' ||
    host === 'www.oneclickinternetbroadbandservices.com' ||
    (typeof window !== 'undefined' && host === window.location.hostname.toLowerCase());
  if (!isOfficialHost) return false;
  const path = parsed.pathname.toLowerCase();
  return (
    path === '/' ||
    path === '/oneclicknetapp.apk' ||
    path === '/api/download-apk' ||
    /^\/oneclickinternet-v[\d.]+\.apk$/i.test(path)
  );
}

export function resolveSafeApkDownloadUrl(
  rawApkUrl?: string,
  buildIndex?: number,
  explicitFileName?: string
): string {
  const safeBuildIndex =
    typeof buildIndex === 'number' && Number.isFinite(buildIndex) && buildIndex >= 1
      ? Math.round(buildIndex)
      : DEFAULT_ANDROID_BUILD_INDEX;
  const filename =
    explicitFileName &&
    explicitFileName.trim().toLowerCase().endsWith('.apk') &&
    !/app[-_]?debug/i.test(explicitFileName)
      ? explicitFileName.trim()
      : buildApkDownloadFilename(safeBuildIndex);
  const trimmed = String(rawApkUrl || '').trim();

  if (trimmed && (trimmed.startsWith('https://') || trimmed.startsWith('http://'))) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'github.com' ||
        host === 'api.github.com' ||
        host.endsWith('.github.com') ||
        host.endsWith('.githubusercontent.com') ||
        trimmed.includes('releases/latest/download')
      ) {
        return trimmed;
      }
    } catch {
      // fallback
    }
  }

  return buildOfficialVersionedApkUrl(safeBuildIndex);
}

function resolveNextApkUrlForVersion(currentUrl: string, targetBuildIndex: number): string {
  const trimmed = currentUrl.trim();
  if (
    !trimmed ||
    trimmed === OFFICIAL_ANDROID_APK_BASE_URL ||
    trimmed === '/oneclicknetapp.apk' ||
    trimmed === '/api/download-apk' ||
    /^\/OneClickInternet-v[\d.]+\.apk$/i.test(trimmed) ||
    /^https?:\/\/(?:www\.)?oneclickinternetbroadbandservices\.com\/(?:oneclicknetapp\.apk|api\/download-apk|OneClickInternet-v[\d.]+\.apk)?$/i.test(
      trimmed
    )
  ) {
    return buildOfficialVersionedApkUrl(targetBuildIndex);
  }
  return trimmed;
}

export const AndroidUpdateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<AndroidAppUpdateConfig>(() => {
    try {
      const cached = typeof window !== 'undefined' ? window.localStorage.getItem('oneclick_latest_version') : null;
      if (cached) {
        const parsed = Number(cached);
        if (Number.isFinite(parsed) && parsed >= 1) {
          const versionLabel = formatAppVersion(parsed);
          const fileName = `OneClickInternet-${versionLabel}.apk`;
          const apkUrl = `https://github.com/roliupadhyay/oneclick-native-android/releases/latest/download/${fileName}`;
          return {
            buildIndex: parsed,
            latestVersion: parsed,
            versionLabel,
            fileName,
            updatedAt: 'Recently updated',
            apkUrl,
          };
        }
      }
    } catch {
      // ignore
    }
    return { ...DEFAULT_ANDROID_UPDATE_CONFIG };
  });
  const [isLiveFirestoreSynced, setIsLiveFirestoreSynced] = useState(false);
  const highestServerBuildIndexRef = useRef<number>(config.buildIndex);

  useEffect(() => {
    let active = true;

    const applyServerConfig = (nextConfig: AndroidAppUpdateConfig) => {
      if (
        highestServerBuildIndexRef.current > 0 &&
        nextConfig.buildIndex < highestServerBuildIndexRef.current
      ) {
        return;
      }
      highestServerBuildIndexRef.current = Math.max(
        highestServerBuildIndexRef.current,
        nextConfig.buildIndex
      );
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('oneclick_latest_version', String(nextConfig.buildIndex));
        }
      } catch {
        // ignore
      }
      setConfig(nextConfig);
      setIsLiveFirestoreSynced(true);
    };

    let lastRestSyncMs = 0;
    const syncViaRest = async (force = false) => {
      const now = Date.now();
      if (!force && lastRestSyncMs > 0 && now - lastRestSyncMs < 30_000) return;
      lastRestSyncMs = now;
      const restRes = await fetchAndroidUpdateFromFirestoreRest();
      if (!active || !restRes.ok) return;

      if (restRes.exists && restRes.config) {
        applyServerConfig(restRes.config);
      } else if (!restRes.exists && highestServerBuildIndexRef.current <= DEFAULT_ANDROID_BUILD_INDEX) {
        // Document absent -> keep baseline config
        setIsLiveFirestoreSynced(false);
      }
    };

    // 1. Immediate direct HTTPS REST API read (?t=Date.now(), zero SDK/localStorage cache)
    void syncViaRest(true);

    // 2. Gentle fallback REST sync & throttled focus/visibility refresh (live onSnapshot handles instant updates)
    const restPollInterval =
      typeof window !== 'undefined'
        ? window.setInterval(() => {
            if (active && (typeof document === 'undefined' || document.visibilityState === 'visible')) {
              void syncViaRest();
            }
          }, 120_000)
        : null;

    const handleRefreshTrigger = () => {
      if (!active) return;
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void syncViaRest();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleRefreshTrigger);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleRefreshTrigger);
    }

    // 3. Live non-cached server-only Firestore snapshot listener (ignores fromCache emissions)
    const unsubscribe = subscribeAndroidUpdateFromFirestore(
      (nextConfig, meta) => {
        if (!active || meta.fromCache) return;

        if (meta.exists) {
          applyServerConfig(nextConfig);
        } else if (highestServerBuildIndexRef.current === 0) {
          // Document confirmed absent on Firebase server -> display baseline v51 locally without writing
          setConfig({ ...DEFAULT_ANDROID_UPDATE_CONFIG });
          setIsLiveFirestoreSynced(false);
        }
      },
      () => {
        if (!active) return;
        void syncViaRest();
      }
    );

    return () => {
      active = false;
      unsubscribe();
      if (restPollInterval !== null && typeof window !== 'undefined') {
        window.clearInterval(restPollInterval);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleRefreshTrigger);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleRefreshTrigger);
      }
    };
  }, []);

  const syncWithExpressBackend = useCallback(
    async (
      committed: AndroidAppUpdateConfig,
      operatorToken?: string
    ): Promise<string | undefined> => {
      if (!operatorToken) return undefined;
      try {
        const resp = await fetch('/api/admin/android-version', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${operatorToken}`,
          },
          body: JSON.stringify({
            buildIndex: committed.buildIndex,
            latestVersion: committed.buildIndex,
            versionLabel: committed.versionLabel,
            fileName: committed.fileName,
            apkUrl: committed.apkUrl,
          }),
        });
        if (!resp.ok) {
          const errJson = (await resp.json().catch(() => null)) as { error?: string } | null;
          return errJson?.error;
        }
      } catch {
        // Non-fatal on static/Cloudflare hosting
      }
      return undefined;
    },
    []
  );

  const releaseNextVersion = useCallback(
    async (options?: {
      apkUrl?: string;
      operatorToken?: string;
    }): Promise<{ ok: boolean; config?: AndroidAppUpdateConfig; error?: string }> => {
      const candidateApkUrl = resolveNextApkUrlForVersion(
        options?.apkUrl || config.apkUrl || DEFAULT_ANDROID_UPDATE_CONFIG.apkUrl,
        config.buildIndex + 1
      );
      const result = await publishAndroidUpdateToFirestore({
        mode: 'increment',
        apkUrl: candidateApkUrl,
      });

      if (result.ok && result.config) {
        highestServerBuildIndexRef.current = Math.max(
          highestServerBuildIndexRef.current,
          result.config.buildIndex
        );
        setConfig(result.config);
        setIsLiveFirestoreSynced(true);
        void syncWithExpressBackend(result.config, options?.operatorToken);
        return result;
      }

      return {
        ok: false,
        error: result.error || 'Failed to atomically increment buildIndex in Firebase.',
      };
    },
    [config.buildIndex, config.apkUrl, syncWithExpressBackend]
  );

  const publishNextVersion = useCallback(
    async (
      requestedBuildIndex?: number,
      options?: { apkUrl?: string; fileName?: string; operatorToken?: string }
    ): Promise<{ ok: boolean; config?: AndroidAppUpdateConfig; error?: string }> => {
      if (requestedBuildIndex === undefined) {
        return releaseNextVersion(options);
      }

      const cleanIndex = Math.round(Number(requestedBuildIndex));
      if (!Number.isFinite(cleanIndex) || cleanIndex < 1) {
        return {
          ok: false,
          error: 'Please enter a valid positive integer buildIndex (e.g., 51, 52, 101).',
        };
      }
      if (cleanIndex < config.buildIndex) {
        return {
          ok: false,
          error: `Cannot overwrite higher Firebase buildIndex (${config.buildIndex} / ${config.versionLabel}) with lower number (${cleanIndex}).`,
        };
      }

      const targetFileName =
        (options?.fileName || '').trim() || buildApkDownloadFilename(cleanIndex);
      const targetApkUrl = resolveNextApkUrlForVersion(
        options?.apkUrl || config.apkUrl || DEFAULT_ANDROID_UPDATE_CONFIG.apkUrl,
        cleanIndex
      );

      const firestoreResult = await publishAndroidUpdateToFirestore({
        mode: 'manual',
        buildIndex: cleanIndex,
        fileName: targetFileName,
        apkUrl: targetApkUrl,
      });

      if (firestoreResult.ok && firestoreResult.config) {
        highestServerBuildIndexRef.current = Math.max(
          highestServerBuildIndexRef.current,
          firestoreResult.config.buildIndex
        );
        setConfig(firestoreResult.config);
        setIsLiveFirestoreSynced(true);
        await syncWithExpressBackend(firestoreResult.config, options?.operatorToken);
        return firestoreResult;
      }

      return {
        ok: false,
        error: firestoreResult.error || 'Failed to update Android app version in Firebase.',
      };
    },
    [config.buildIndex, config.versionLabel, config.apkUrl, releaseNextVersion, syncWithExpressBackend]
  );

  const value = useMemo<AndroidUpdateContextValue>(() => {
    const versionLabel = formatAppVersion(config.buildIndex);
    const badgeVersionLabel = versionLabel.toUpperCase();
    const apkDownloadFilename =
      config.fileName && !/app[-_]?debug/i.test(config.fileName)
        ? config.fileName
        : buildApkDownloadFilename(config.buildIndex);
    return {
      buildIndex: config.buildIndex,
      latestVersion: config.buildIndex,
      versionLabel,
      badgeVersionLabel,
      fileName: apkDownloadFilename,
      updatedAt: config.updatedAt || DEFAULT_ANDROID_UPDATE_CONFIG.updatedAt,
      updatedAtIso: config.updatedAtIso,
      apkUrl: config.apkUrl || buildOfficialVersionedApkUrl(config.buildIndex),
      apkDownloadFilename,
      resolvedApkDownloadUrl: resolveSafeApkDownloadUrl(
        config.apkUrl,
        config.buildIndex,
        apkDownloadFilename
      ),
      isLiveFirestoreSynced,
      releaseNextVersion,
      publishNextVersion,
    };
  }, [config, isLiveFirestoreSynced, releaseNextVersion, publishNextVersion]);

  return <AndroidUpdateContext.Provider value={value}>{children}</AndroidUpdateContext.Provider>;
};

export function useAndroidAppUpdate(): AndroidUpdateContextValue {
  return useContext(AndroidUpdateContext);
}
