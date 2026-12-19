let clockOffsetMs = 0;
const listeners = new Set<() => void>();

export function getSyncedServerNow(): Date {
  return new Date(Date.now() + clockOffsetMs);
}

export async function syncServerClock(_force?: boolean): Promise<void> {
  try {
    const resp = await fetch(window.location.origin, { method: 'HEAD', cache: 'no-store' });
    const dateHdr = resp.headers.get('Date');
    if (dateHdr) {
      const serverMs = Date.parse(dateHdr);
      if (Number.isFinite(serverMs)) {
        clockOffsetMs = serverMs - Date.now();
        listeners.forEach((cb) => cb());
      }
    }
  } catch {
    // Offline fallback uses device clock
  }
}

export function subscribeServerClockSync(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function formatSyncedIstClock(date: Date = getSyncedServerNow()): string {
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function formatSyncedIstDateTime(iso?: string | number | Date | null): string {
  const dt = iso ? new Date(iso) : getSyncedServerNow();
  if (Number.isNaN(dt.getTime())) return String(iso || '—');
  return formatSyncedIstClock(dt);
}
