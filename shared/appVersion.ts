export const DEFAULT_ANDROID_BUILD_INDEX = Number(import.meta.env?.VITE_APP_VERSION) || 53;

export const OFFICIAL_ANDROID_APK_BASE_URL =
  'https://github.com/roliupadhyay/oneclick-native-android/releases/latest/download';

export function parseBuildIndexFromValue(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 1) {
    return Math.round(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric) && numeric >= 1) {
      return Math.round(numeric);
    }
    const semverMatch = /^v?(\d+)\.(\d{1,2})$/i.exec(trimmed);
    if (semverMatch) {
      const major = Number(semverMatch[1]);
      const patch = Number(semverMatch[2]);
      if (Number.isFinite(major) && Number.isFinite(patch) && major >= 1) {
        return 100 + (major - 1) * 100 + patch;
      }
    }
    const vMatch = /^v?(\d+)$/i.exec(trimmed);
    if (vMatch) {
      const n = Number(vMatch[1]);
      if (Number.isFinite(n) && n >= 1) return n;
    }
  }
  return 0;
}

export function formatAppVersion(buildIndex: number): string {
  const safe = Math.max(1, Math.round(Number(buildIndex) || DEFAULT_ANDROID_BUILD_INDEX));
  if (safe <= 100) {
    return `v${safe}`;
  }
  const minor = safe - 100;
  const major = Math.floor((minor - 1) / 100) + 1;
  const patch = ((minor - 1) % 100) + 1;
  return `v${major}.${String(patch).padStart(2, '0')}`;
}

export function buildApkFilenameFromBuildIndex(buildIndex: number): string {
  return `OneClickInternet-${formatAppVersion(buildIndex)}.apk`;
}

export function buildOfficialApkUrlFromBuildIndex(buildIndex: number): string {
  return `${OFFICIAL_ANDROID_APK_BASE_URL}/${buildApkFilenameFromBuildIndex(buildIndex)}`;
}
