const LOCAL_OP_CREDS_KEY = 'oneclick_operator_local_creds_v1';

interface StoredLocalOperator {
  username: string;
  password: string;
  updatedAt: string;
}

function readStoredOperators(): StoredLocalOperator[] {
  try {
    const raw = localStorage.getItem(LOCAL_OP_CREDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function hasLocalOperatorClaim(): boolean {
  return readStoredOperators().length > 0;
}

export async function claimLocalOperatorCredentials(
  username: string,
  password: string
): Promise<{ ok: boolean; userId?: string; error?: string }> {
  const u = username.trim();
  const p = password.trim();
  if (!u || !p) {
    return { ok: false, error: 'Username and password are required.' };
  }
  const list = readStoredOperators().filter((x) => x.username.toLowerCase() !== u.toLowerCase());
  list.push({ username: u, password: p, updatedAt: new Date().toISOString() });
  try {
    localStorage.setItem(LOCAL_OP_CREDS_KEY, JSON.stringify(list));
    return { ok: true, userId: u };
  } catch {
    return { ok: false, error: 'Failed saving credentials locally.' };
  }
}

export async function updateLocalOperatorCredentials(
  currentPassword: string,
  newPassword: string,
  newUserId?: string
): Promise<{ ok: boolean; userId?: string; error?: string }> {
  const list = readStoredOperators();
  const active = list[0];
  if (active && active.password !== currentPassword.trim()) {
    return { ok: false, error: 'Current password did not match.' };
  }
  const targetUser = (newUserId || active?.username || 'admin').trim();
  return claimLocalOperatorCredentials(targetUser, newPassword);
}

export async function verifyLocalOperatorCredentials(
  username: string,
  password: string
): Promise<{ ok: boolean; userId?: string; error?: string }> {
  const u = username.trim().toLowerCase();
  const p = password.trim();
  const list = readStoredOperators();
  const match = list.find((x) => x.username.toLowerCase() === u && x.password === p);
  return match
    ? { ok: true, userId: match.username }
    : { ok: false, error: 'Invalid local operator credentials.' };
}
