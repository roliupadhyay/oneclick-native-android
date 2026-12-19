export const DEFAULT_ACTION_COOLDOWN_SEC = 3;
export const OTP_SEND_COOLDOWN_SECONDS = 30;

const cooldownMap = new Map<string, number>();
const OPERATOR_LOCKOUT_KEY = 'oneclick_operator_lockout_v1';

export function startActionCooldown(key: string, seconds = DEFAULT_ACTION_COOLDOWN_SEC): number {
  const cleanSec = Math.max(1, seconds);
  const until = Date.now() + cleanSec * 1000;
  cooldownMap.set(key, until);
  try {
    sessionStorage.setItem(`oc_cd_${key}`, String(until));
  } catch {}
  return cleanSec;
}

export function getActionCooldownRemainingSec(key: string, _cooldownSeconds?: number): number {
  let until = cooldownMap.get(key) || 0;
  if (!until) {
    try {
      until = Number(sessionStorage.getItem(`oc_cd_${key}`) || 0);
    } catch {
      until = 0;
    }
  }
  const rem = Math.ceil((until - Date.now()) / 1000);
  return rem > 0 ? rem : 0;
}

export function clearActionCooldown(key: string): void {
  cooldownMap.delete(key);
  try {
    sessionStorage.removeItem(`oc_cd_${key}`);
  } catch {}
}

interface LockoutState {
  failedAttempts: number;
  lockedUntilMs: number;
}

function readLockoutState(): LockoutState {
  try {
    const raw = localStorage.getItem(OPERATOR_LOCKOUT_KEY);
    if (!raw) return { failedAttempts: 0, lockedUntilMs: 0 };
    const parsed = JSON.parse(raw) as Partial<LockoutState>;
    return {
      failedAttempts: Number(parsed.failedAttempts) || 0,
      lockedUntilMs: Number(parsed.lockedUntilMs) || 0,
    };
  } catch {
    return { failedAttempts: 0, lockedUntilMs: 0 };
  }
}

export function getOperatorLockoutStatus(): {
  isLocked: boolean;
  locked: boolean;
  remainingSeconds: number;
  remainingSec: number;
  failedAttempts: number;
} {
  const st = readLockoutState();
  const rem = Math.max(0, Math.ceil((st.lockedUntilMs - Date.now()) / 1000));
  return {
    isLocked: rem > 0,
    locked: rem > 0,
    remainingSeconds: rem,
    remainingSec: rem,
    failedAttempts: st.failedAttempts,
  };
}

export function recordOperatorFailedAttempt(): ReturnType<typeof getOperatorLockoutStatus> {
  const st = readLockoutState();
  const nextAttempts = st.failedAttempts + 1;
  const lockedUntilMs = nextAttempts >= 5 ? Date.now() + 60 * 1000 : st.lockedUntilMs;
  try {
    localStorage.setItem(
      OPERATOR_LOCKOUT_KEY,
      JSON.stringify({ failedAttempts: nextAttempts, lockedUntilMs })
    );
  } catch {}
  return getOperatorLockoutStatus();
}

export function applyServerOperatorLockout(seconds: number): ReturnType<typeof getOperatorLockoutStatus> {
  try {
    localStorage.setItem(
      OPERATOR_LOCKOUT_KEY,
      JSON.stringify({
        failedAttempts: 5,
        lockedUntilMs: Date.now() + Math.max(5, seconds) * 1000,
      })
    );
  } catch {}
  return getOperatorLockoutStatus();
}

export function resetOperatorLockout(): void {
  try {
    localStorage.removeItem(OPERATOR_LOCKOUT_KEY);
  } catch {}
}
