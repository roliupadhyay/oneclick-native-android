import { useEffect, useState } from 'react';
import { setActivityLoggerGpsLocation } from './activityLogger';

export interface LiveLocationSnapshot {
  status: 'idle' | 'detecting' | 'gps_active' | 'denied' | 'unavailable';
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  area?: string;
  city?: string;
  pincode?: string;
  locationLabel: string;
  formattedAddress?: string;
  buildingName?: string;
  errorMessage?: string;
  mapsUrl?: string;
  updatedAt?: string;
}

const DEFAULT_SNAPSHOT: LiveLocationSnapshot = {
  status: 'idle',
  area: 'Kalyan East',
  city: 'Kalyan',
  pincode: '421306',
  locationLabel: 'Kalyan East, Maharashtra 421306',
};

let currentSnapshot: LiveLocationSnapshot = { ...DEFAULT_SNAPSHOT };
const listeners = new Set<(snap: LiveLocationSnapshot) => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    try {
      listener(currentSnapshot);
    } catch {}
  }
}

export function getLiveLocationSnapshot(): LiveLocationSnapshot {
  return currentSnapshot;
}

export function useLiveLocation(): LiveLocationSnapshot {
  const [snap, setSnap] = useState<LiveLocationSnapshot>(currentSnapshot);
  useEffect(() => {
    listeners.add(setSnap);
    return () => {
      listeners.delete(setSnap);
    };
  }, []);
  return snap;
}

export function initAutoLiveLocation(): void {
  if (typeof window === 'undefined' || !navigator.geolocation) return;
  try {
    const saved = sessionStorage.getItem('oneclick_live_location_v1');
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<LiveLocationSnapshot>;
      if (parsed.locationLabel) {
        currentSnapshot = { ...currentSnapshot, ...parsed };
        notifyListeners();
      }
    }
  } catch {}
}

export async function detectUserLocationWithNominatim(
  _forceOrOpts?: boolean | { maxRecentAgeMs?: number }
): Promise<LiveLocationSnapshot> {
  if (typeof window === 'undefined' || !navigator.geolocation) {
    currentSnapshot = {
      ...currentSnapshot,
      status: 'unavailable',
      errorMessage: 'Location permission is unavailable on this browser.',
    };
    notifyListeners();
    return currentSnapshot;
  }

  currentSnapshot = { ...currentSnapshot, status: 'detecting', errorMessage: undefined };
  notifyListeners();

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lon = Number(pos.coords.longitude.toFixed(6));
        const acc = Math.round(pos.coords.accuracy || 0);
        const mapsUrl = `https://www.google.com/maps?q=${lat},${lon}`;

        let area = 'Kalyan East';
        let city = 'Kalyan';
        let pincode = '421306';
        let buildingName = '';
        let formattedAddress = '';
        let label = `${lat}, ${lon}`;

        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&addressdetails=1`,
            { headers: { Accept: 'application/json' } }
          );
          if (resp.ok) {
            const json = (await resp.json()) as {
              display_name?: string;
              address?: Record<string, string>;
            };
            const addr = json.address || {};
            buildingName = addr.building || addr.house_name || addr.amenity || addr.residential || '';
            area =
              addr.suburb ||
              addr.neighbourhood ||
              addr.road ||
              addr.village ||
              addr.town ||
              'Kalyan East';
            city = addr.city || addr.town || addr.county || addr.state_district || 'Thane';
            pincode = (addr.postcode || '421306').replace(/\D/g, '').slice(0, 6) || '421306';
            formattedAddress = json.display_name || '';
            label =
              [area, city, pincode].filter(Boolean).join(', ') ||
              formattedAddress ||
              label;
          }
        } catch {
          label = `Kalyan East (${lat}, ${lon})`;
        }

        currentSnapshot = {
          status: 'gps_active',
          latitude: lat,
          longitude: lon,
          accuracyMeters: acc,
          area,
          city,
          pincode,
          buildingName: buildingName || undefined,
          formattedAddress: formattedAddress || label,
          locationLabel: label,
          mapsUrl,
          updatedAt: new Date().toISOString(),
        };
        setActivityLoggerGpsLocation(label);
        try {
          sessionStorage.setItem('oneclick_live_location_v1', JSON.stringify(currentSnapshot));
        } catch {}
        notifyListeners();
        resolve(currentSnapshot);
      },
      () => {
        currentSnapshot = {
          ...currentSnapshot,
          status: 'denied',
          errorMessage: 'GPS location access denied. Allow location permission to auto-detect building & PIN.',
        };
        notifyListeners();
        resolve(currentSnapshot);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  });
}

export function getLocationAvailabilityBanner(snap: LiveLocationSnapshot): {
  detected: boolean;
  available: boolean;
  label: string;
  message: string;
} {
  if (snap.status !== 'gps_active') {
    return {
      detected: false,
      available: true,
      label: 'Kalyan East, Maharashtra 421306 · Instant FTTH Available',
      message: 'Fiber Broadband Available across Kalyan East (421306)',
    };
  }
  const pin = (snap.pincode || '').trim();
  const label = (snap.locationLabel || '').toLowerCase();
  const available =
    pin === '421306' ||
    pin === '421301' ||
    pin === '421201' ||
    label.includes('kalyan') ||
    label.includes('katemanivali') ||
    label.includes('thane');

  return {
    detected: true,
    available,
    label: snap.locationLabel,
    message: available
      ? `Fiber Available in ${snap.locationLabel} — Same-Day Installation`
      : `Location: ${snap.locationLabel} — Contact 7208749934 for Fiber Feasibility`,
  };
}
