import React, { useCallback, useEffect, useRef, useState } from 'react';
import { isCapacitorNativePlatform, getNativeCurrentPosition } from '../utils/nativeAppBridge';
import {
  AdvancedMarker,
  APIProvider,
  APILoadingStatus,
  Map as GoogleMap,
  MapMouseEvent,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  CheckCircle2,
  Crosshair,
  Loader2,
  MapPin,
  Navigation,
  Search,
} from 'lucide-react';

// Kalyan East (421306) default map center
const DEFAULT_CENTER = { lat: 19.2288, lng: 73.1355 };
const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

export interface PickedMapLocation {
  address: string;
  pincode: string;
  area: string;
  city: string;
  lat: number;
  lng: number;
}

interface LiveMapAddressPickerProps {
  initialAddress?: string;
  initialLat?: number;
  initialLng?: number;
  confirmButtonLabel?: string;
  onLocationConfirmed: (location: PickedMapLocation) => void;
  onCancel?: () => void;
}

interface PlaceSuggestionItem {
  placeId: string;
  mainText: string;
  secondaryText: string;
  fullText: string;
}

interface RawPlacePrediction {
  placeId?: string;
  mainText?: { text?: string };
  secondaryText?: { text?: string };
  text?: { text?: string };
}

interface RawAutocompleteSuggestion {
  placePrediction?: RawPlacePrediction;
}

interface PlacesLibraryLike {
  AutocompleteSessionToken?: new () => unknown;
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (request: Record<string, unknown>) => Promise<{
      suggestions?: RawAutocompleteSuggestion[];
    }>;
  };
  Place: new (opts: { id: string }) => {
    fetchFields: (opts: { fields: string[] }) => Promise<unknown>;
    location?: { lat: (() => number) | number; lng: (() => number) | number };
    formattedAddress?: string;
  };
}

interface InnerMapProps {
  pin: { lat: number; lng: number };
  onPinMoved: (coords: { lat: number; lng: number }, shouldPan?: boolean) => void;
  panTrigger: number;
  onPlaceSelected: (coords: { lat: number; lng: number }, formattedAddress?: string) => void;
}

const MapControllerAndSearch: React.FC<InnerMapProps> = ({
  pin,
  onPinMoved,
  panTrigger,
  onPlaceSelected,
}) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places') as unknown as PlacesLibraryLike | null;
  const loadingStatus = useApiLoadingStatus();

  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestionItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const sessionTokenRef = useRef<unknown>(null);
  const lastFetchedQueryRef = useRef<string>('');
  const placesFailedRef = useRef<boolean>(false);

  // Smoothly pan map when GPS or search updates the pin
  useEffect(() => {
    if (!map || panTrigger === 0) return;
    map.panTo({ lat: pin.lat, lng: pin.lng });
    const currentZoom = map.getZoom() || 14;
    if (currentZoom < 16) {
      map.setZoom(17);
    }
  }, [map, panTrigger, pin.lat, pin.lng]);

  // Debounced Places API (New) AutocompleteSuggestion search (no legacy AutocompleteService)
  useEffect(() => {
    const trimmed = searchText.trim();
    if (!trimmed || trimmed.length < 3 || !placesLib || placesFailedRef.current) {
      setSuggestions([]);
      return;
    }
    if (trimmed === lastFetchedQueryRef.current) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        setSearching(true);
        setSearchError('');
        if (!sessionTokenRef.current && placesLib.AutocompleteSessionToken) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const request: Record<string, unknown> = {
          input: trimmed,
          includedRegionCodes: ['in'],
          locationBias: {
            center: { lat: DEFAULT_CENTER.lat, lng: DEFAULT_CENTER.lng },
            radius: 25000,
          },
          ...(sessionTokenRef.current ? { sessionToken: sessionTokenRef.current } : {}),
        };
        const response =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions(request);
        if (cancelled) return;
        lastFetchedQueryRef.current = trimmed;
        const mapped: PlaceSuggestionItem[] = (response.suggestions || [])
          .map((s: RawAutocompleteSuggestion): PlaceSuggestionItem | null => {
            const pred = s.placePrediction;
            if (!pred || !pred.placeId) return null;
            return {
              placeId: pred.placeId,
              mainText: pred.mainText?.text || pred.text?.text || '',
              secondaryText: pred.secondaryText?.text || '',
              fullText: pred.text?.text || pred.mainText?.text || '',
            };
          })
          .filter((item: PlaceSuggestionItem | null): item is PlaceSuggestionItem =>
            Boolean(item && item.placeId)
          );
        setSuggestions(mapped.slice(0, 5));
      } catch (err) {
        if (cancelled) return;
        lastFetchedQueryRef.current = trimmed;
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('429') ||
          msg.includes('OVER_QUERY_LIMIT')
        ) {
          placesFailedRef.current = true;
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setSuggestions([]);
        setSearchError('Search suggestions unavailable. Tap or drag the map pin directly.');
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchText, placesLib]);

  const handleSelectSuggestion = async (item: PlaceSuggestionItem) => {
    setSuggestions([]);
    setSearchText(item.fullText);
    setSearchError('');
    if (!placesLib) return;

    try {
      const place = new placesLib.Place({ id: item.placeId });
      await place.fetchFields({
        fields: ['location', 'formattedAddress', 'displayName'],
      });
      // Reset session token after Place Details completes
      sessionTokenRef.current = null;
      const loc = place.location;
      if (loc) {
        const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          onPlaceSelected({ lat, lng }, place.formattedAddress || item.fullText);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('429') ||
        msg.includes('OVER_QUERY_LIMIT')
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setSearchError('Could not jump to that place. Drag the pin on the map directly.');
    }
  };

  const handleMapClick = useCallback(
    (ev: MapMouseEvent) => {
      const latLng = ev.detail?.latLng;
      if (!latLng) return;
      onPinMoved({ lat: latLng.lat, lng: latLng.lng }, false);
    },
    [onPinMoved]
  );

  if (
    loadingStatus === APILoadingStatus.FAILED ||
    loadingStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex items-start gap-2">
        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
        <span>
          Google Map could not load right now. You can still type your full Kalyan East address
          below.
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Live Places Search Box */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="Search building, society, road, or landmark in Kalyan East..."
          className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-9 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D63C9] focus:outline-none"
        />
        {searching && (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-[#0D63C9]" />
        )}
        {suggestions.length > 0 && (
          <ul className="absolute left-0 right-0 top-full z-20 mt-1 max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
            {suggestions.map((item) => (
              <li key={item.placeId}>
                <button
                  type="button"
                  onClick={() => handleSelectSuggestion(item)}
                  className="w-full px-3 py-2 text-left hover:bg-blue-50 transition-colors cursor-pointer"
                >
                  <p className="text-xs font-semibold text-slate-900 truncate">{item.mainText}</p>
                  {item.secondaryText && (
                    <p className="text-[11px] text-slate-500 truncate">{item.secondaryText}</p>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {searchError && <p className="text-[11px] text-amber-700">{searchError}</p>}

      {/* Explicit-height Live Google Map container (CF2 compliance) */}
      <div className="h-[300px] sm:h-[340px] w-full overflow-hidden rounded-xl border-2 border-slate-200 shadow-inner relative">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={pin}
          defaultZoom={15}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          fullscreenControl={true}
          internalUsageAttributionIds={ATTRIBUTION_IDS}
          onClick={handleMapClick}
          className="h-full w-full"
        >
          <AdvancedMarker
            position={pin}
            draggable={true}
            title="Drag pin to your exact installation building"
            onDragEnd={(ev) => {
              const latLng = ev.latLng;
              if (!latLng) return;
              const lat = typeof latLng.lat === 'function' ? latLng.lat() : Number(latLng.lat);
              const lng = typeof latLng.lng === 'function' ? latLng.lng() : Number(latLng.lng);
              if (Number.isFinite(lat) && Number.isFinite(lng)) {
                onPinMoved({ lat, lng }, false);
              }
            }}
          >
            <Pin background="#F96302" borderColor="#0B1F51" glyphColor="#FFFFFF" scale={1.15} />
          </AdvancedMarker>
        </GoogleMap>
      </div>
    </div>
  );
};

export const LiveMapAddressPicker: React.FC<LiveMapAddressPickerProps> = ({
  initialAddress = '',
  initialLat,
  initialLng,
  confirmButtonLabel = 'Use This Map Location & Address',
  onLocationConfirmed,
  onCancel,
}) => {
  const [pin, setPin] = useState<{ lat: number; lng: number }>({
    lat: typeof initialLat === 'number' && Number.isFinite(initialLat) ? initialLat : DEFAULT_CENTER.lat,
    lng: typeof initialLng === 'number' && Number.isFinite(initialLng) ? initialLng : DEFAULT_CENTER.lng,
  });
  const [panTrigger, setPanTrigger] = useState(0);
  const [flatPrefix, setFlatPrefix] = useState('');
  const [detectedAddress, setDetectedAddress] = useState(initialAddress);
  const [detectedPincode, setDetectedPincode] = useState('421306');
  const [detectedArea, setDetectedArea] = useState('');
  const [detectedCity, setDetectedCity] = useState('Kalyan East');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const reverseGeocodeCoords = useCallback(async (lat: number, lng: number, fallbackAddr?: string) => {
    setGeoLoading(true);
    setErrorMsg('');
    try {
      const resp = await fetch(
        `/api/maps/reverse-geocode?lat=${encodeURIComponent(lat.toFixed(6))}&lng=${encodeURIComponent(
          lng.toFixed(6)
        )}`
      );
      if (resp.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setErrorMsg('Map address lookup quota reached. You can edit the address text manually below.');
        if (fallbackAddr) setDetectedAddress(fallbackAddr);
        return;
      }
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        outOfServiceArea?: boolean;
        quotaExceeded?: boolean;
        formattedAddress?: string;
        pincode?: string;
        area?: string;
        detectedArea?: string;
        city?: string;
        error?: string;
      };
      if (data.quotaExceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      if (data.outOfServiceArea) {
        const outArea = (data.detectedArea || data.area || data.city || '').trim();
        const outPin = (data.pincode || '').trim();
        if (data.formattedAddress) setDetectedAddress(data.formattedAddress);
        if (outPin) setDetectedPincode(outPin);
        if (outArea) setDetectedArea(outArea);
        if (data.city) setDetectedCity(data.city);
        setStatusMessage('');
        setErrorMsg(
          data.error ||
            `${outArea ? `${outArea} ` : ''}${outPin ? `(PIN ${outPin}) ` : ''}— Service available only in 421306 Kalyan East.`
        );
      } else if (data.ok && data.formattedAddress) {
        setDetectedAddress(data.formattedAddress);
        if (data.pincode) setDetectedPincode(data.pincode);
        if (data.area) setDetectedArea(data.area);
        if (data.city) setDetectedCity(data.city);
        setStatusMessage('Live map address detected from Google Maps pin.');
      } else if (fallbackAddr) {
        setDetectedAddress(fallbackAddr);
        setStatusMessage('Location pinned on Google Maps.');
      } else {
        setErrorMsg(
          data.error ||
            'Could not read exact street name for this pin. Please refine the address text below.'
        );
      }
    } catch {
      if (fallbackAddr) setDetectedAddress(fallbackAddr);
      setErrorMsg('Network issue while reading address. You can still type/edit the address below.');
    } finally {
      setGeoLoading(false);
    }
  }, []);

  const handlePinMoved = useCallback(
    (coords: { lat: number; lng: number }, shouldPan = false) => {
      setPin(coords);
      if (shouldPan) setPanTrigger((prev) => prev + 1);
      void reverseGeocodeCoords(coords.lat, coords.lng);
    },
    [reverseGeocodeCoords]
  );

  const handlePlaceSelected = useCallback(
    (coords: { lat: number; lng: number }, formattedAddress?: string) => {
      setPin(coords);
      setPanTrigger((prev) => prev + 1);
      if (formattedAddress) {
        setDetectedAddress(formattedAddress);
      }
      void reverseGeocodeCoords(coords.lat, coords.lng, formattedAddress);
    },
    [reverseGeocodeCoords]
  );

  // Explicit user-triggered GPS Current Location button
  const handleDetectCurrentLocation = () => {
    setErrorMsg('');
    setStatusMessage('');

    if (isCapacitorNativePlatform()) {
      setGpsLoading(true);
      void getNativeCurrentPosition({
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      })
        .then((position) => {
          if (!position) {
            setGpsLoading(false);
            setErrorMsg('Unable to capture current GPS location. Please enable Location services.');
            return;
          }
          const coords = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          };
          setGpsLoading(false);
          setPin(coords);
          setPanTrigger((prev) => prev + 1);
          setStatusMessage('Current GPS location captured! Fetching Google Maps address...');
          void reverseGeocodeCoords(coords.lat, coords.lng);
        })
        .catch((err: unknown) => {
          setGpsLoading(false);
          const geoErr = err as { code?: number; message?: string };
          if (geoErr?.code === 1 || String(geoErr?.message || '').toLowerCase().includes('denied')) {
            setErrorMsg(
              'Location permission was denied. Please allow location access in Android App Settings or place the pin manually on Google Maps.'
            );
          } else {
            setErrorMsg(
              'Unable to detect your current GPS location. Please tap or drag the pin on Google Maps to select your address.'
            );
          }
        });
      return;
    }

    if (!navigator.geolocation) {
      setErrorMsg('GPS / Current Location is not supported by your browser. Please drag the pin on the map.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setGpsLoading(false);
        setPin(coords);
        setPanTrigger((prev) => prev + 1);
        setStatusMessage('Current GPS location captured! Fetching Google Maps address...');
        void reverseGeocodeCoords(coords.lat, coords.lng);
      },
      (geoErr) => {
        setGpsLoading(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setErrorMsg(
            'Location permission was denied. Please allow location access in your browser settings or place the pin manually on Google Maps.'
          );
        } else {
          setErrorMsg(
            'Unable to detect your current GPS location. Please tap or drag the pin on Google Maps to select your address.'
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    );
  };

  const handleConfirm = () => {
    const baseAddr = detectedAddress.trim();
    const prefix = flatPrefix.trim();
    const finalAddress =
      prefix && baseAddr && !baseAddr.toLowerCase().startsWith(prefix.toLowerCase())
        ? `${prefix}, ${baseAddr}`
        : prefix || baseAddr || `GPS Location (${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)})`;

    onLocationConfirmed({
      address: finalAddress,
      pincode: detectedPincode || '421306',
      area: detectedArea,
      city: detectedCity || 'Kalyan East',
      lat: pin.lat,
      lng: pin.lng,
    });
  };

  return (
    <div className="rounded-2xl border border-blue-200 bg-white p-4 sm:p-5 shadow-sm space-y-4 text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D63C9]">
            <MapPin className="h-4 w-4 text-[#F96302]" />
            <span>Live Google Map Address Picker</span>
          </p>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Tap <strong>Use Current Location (GPS)</strong> or click/drag the orange pin anywhere on
            Google Maps.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDetectCurrentLocation}
          disabled={gpsLoading || geoLoading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D63C9] hover:bg-[#0B4FA3] disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
        >
          {gpsLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Crosshair className="h-3.5 w-3.5" />
          )}
          <span>{gpsLoading ? 'Detecting GPS...' : 'Add Current Location (GPS)'}</span>
        </button>
      </div>

      {MAPS_API_KEY ? (
        <APIProvider
          apiKey={MAPS_API_KEY}
          language="en"
          region="IN"
          libraries={['marker', 'places']}
        >
          <MapControllerAndSearch
            pin={pin}
            onPinMoved={handlePinMoved}
            panTrigger={panTrigger}
            onPlaceSelected={handlePlaceSelected}
          />
        </APIProvider>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          Google Maps API key is missing in environment configuration. You can still use Current
          Location (GPS) or type your address manually below.
        </div>
      )}

      {/* Coordinates & Reverse-Geocoded Address Preview */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-mono text-slate-600">
            <Navigation className="h-3.5 w-3.5 text-[#0D63C9]" />
            <span>
              Pin: {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
            </span>
          </span>
          {geoLoading && (
            <span className="inline-flex items-center gap-1 font-semibold text-[#0D63C9]">
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>Fetching Google Maps address...</span>
            </span>
          )}
          {!geoLoading && statusMessage && (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{statusMessage}</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-5">
            <label
              htmlFor="map-flat-prefix"
              className="block text-[11px] font-semibold text-slate-700 mb-1"
            >
              Room / Flat No., Floor, Wing (Optional)
            </label>
            <input
              id="map-flat-prefix"
              type="text"
              value={flatPrefix}
              onChange={(e) => setFlatPrefix(e.target.value)}
              placeholder="e.g. Flat 204, B-Wing, 2nd Floor"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0D63C9] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-7">
            <label
              htmlFor="map-detected-addr"
              className="block text-[11px] font-semibold text-slate-700 mb-1"
            >
              Google Maps Detected Address (Editable)
            </label>
            <input
              id="map-detected-addr"
              type="text"
              value={detectedAddress}
              onChange={(e) => setDetectedAddress(e.target.value)}
              placeholder="Tap GPS button or drag map pin to fill address..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0D63C9] focus:outline-none"
            />
          </div>
        </div>

        {errorMsg && (
          <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
            {errorMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Close Map
            </button>
          )}
          <button
            type="button"
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F96302] hover:bg-[#EA580C] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{confirmButtonLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
