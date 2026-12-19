import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crosshair,
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  QrCode,
  Receipt,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { COMPANY_INFO, ONE_IPTV_PACKS } from '../data/ispData';
import {
  BillingCycle,
  BookingGpsLocation,
  BookingKycDocs,
  BookingUploadedDocument,
  ConnectionRequest,
} from '../types/isp';
import {
  buildGoogleMapsUrl,
  compressKycImageFile,
  KycDocSlotKey,
} from '../utils/kycMediaUtils';
import { trackFirebasePlanSelection } from '../firebase';
import { useLiveBroadbandPlans } from '../utils/adminApi';
import { logActivity } from '../utils/activityLogger';
import { detectUserLocationWithNominatim } from '../utils/liveLocation';
import {
  detectIsAppMode,
  getNativeExternalLinkProps,
  launchDirectUpiApp,
  NATIVE_BACK_BUTTON_EVENT,
} from '../utils/nativeAppBridge';
import {
  initiatePhonePeCheckout,
  isValidPhonePeRedirectUrl,
  PhonePeOrderRecord,
  PhonePeOrderType,
} from '../utils/phonepeCheckout';
import { ZeroFeeUpiModal } from './ZeroFeeUpiModal';
import { BetweenInputsLottieBadge } from './BetweenInputsLottieBadge';
import {
  DEFAULT_ACTION_COOLDOWN_SEC,
  getActionCooldownRemainingSec,
  startActionCooldown,
} from '../utils/rateLimiter';
import {
  isValidIndianMobile10,
  sanitizeAddress,
  sanitizeMobile10,
  sanitizePersonName,
  sanitizePincode6,
  sanitizeUserId,
} from '../utils/securitySanitizer';

export function buildPlanOptionKey(planId: string, cycle: BillingCycle): string {
  return `${planId}::${cycle}`;
}

export interface QuickPrePaymentTriggerState {
  isOpen: boolean;
  mode: 'booking_300' | 'booking_250' | 'plan_renew';
  preselectedOptionKey?: string;
  prefillArea?: string;
  prefillAddress?: string;
  prefillPin?: string;
  skipAutoGps?: boolean;
  sourceLabel?: string;
}

interface QuickPrePaymentModalProps {
  isOpen: boolean;
  mode: 'booking_300' | 'booking_250' | 'plan_renew';
  preselectedOptionKey?: string;
  prefillArea?: string;
  prefillAddress?: string;
  prefillPin?: string;
  skipAutoGps?: boolean;
  sourceLabel?: string;
  defaultFullName?: string;
  defaultMobile?: string;
  defaultUserId?: string;
  onClose: () => void;
  onOpenReceipt?: (merchantOrderId: string) => void;
  onTrackTrackingId?: (trackingId: string) => void;
  onConfirmDirectBooking?: (payload: {
    fullName: string;
    mobile: string;
    buildingAndArea: string;
    pincode: string;
    planName: string;
    amountInr: number;
    latitude?: number;
    longitude?: number;
    gpsLocation?: BookingGpsLocation;
    mapsUrl?: string;
    kycDocs?: BookingKycDocs;
  }) => ConnectionRequest;
  onSavedBookingLead?: (lead: {
    fullName: string;
    mobile: string;
    areaOrLandmark: string;
    pincode?: string;
    planName?: string;
    amountInr?: number;
    latitude?: number;
    longitude?: number;
    gpsLocation?: BookingGpsLocation;
    mapsUrl?: string;
    kycDocs?: BookingKycDocs;
  }) => void;
}

interface SelectablePlanOption {
  key: string;
  group: string;
  planId: string;
  planName: string;
  speedMbps: number;
  validityLabel: string;
  validityDays: number;
  amount: number;
  displayLabel: string;
}

const NEARBY_421306_SUGGESTIONS = [
  'Hanuman Nagar, Kalyan East',
  'Tisgaon, Kalyan East',
  'Katemanevali, Kalyan East',
  'Chinchpada, Kalyan East',
  'Vitthalwadi, Kalyan East',
  'Nandivali, Kalyan East',
  'Lokgram, Kalyan East',
  'Kolsewadi, Kalyan East',
  'Pune Link Road, Kalyan East',
];

const INVALID_PIN_NOTICE =
  'Currently Express Fiber service is available in Pin Code 421306 (Kalyan East / Ulhasnagar). Please enter 421306 or call 7208749934.';

function getValidityDaysForMonths(months: number): number {
  if (months === 12) return 365;
  if (months === 24) return 730;
  return months * 30;
}

export const QuickPrePaymentModal: React.FC<QuickPrePaymentModalProps> = ({
  isOpen,
  mode,
  preselectedOptionKey,
  prefillArea,
  prefillAddress,
  prefillPin = '421306',
  skipAutoGps = false,
  sourceLabel,
  defaultFullName = '',
  defaultMobile = '',
  defaultUserId = '',
  onClose,
  onOpenReceipt,
  onTrackTrackingId,
  onConfirmDirectBooking,
  onSavedBookingLead,
}) => {
  const isAppMode = detectIsAppMode();
  const isBookingMode = mode === 'booking_300' || mode === 'booking_250';
  const { broadbandPlans } = useLiveBroadbandPlans();

  const planOptions = useMemo<SelectablePlanOption[]>(() => {
    const fiberOptions: SelectablePlanOption[] = [];
    for (const plan of broadbandPlans) {
      for (const rate of plan.tenureRates) {
        const validityDays = getValidityDaysForMonths(rate.months);
        fiberOptions.push({
          key: `${plan.id}::${rate.cycle}`,
          group: `${plan.speedMbps} Mbps Fiber Plans`,
          planId: plan.id,
          planName: `${plan.speedMbps} Mbps Unlimited Fiber`,
          speedMbps: plan.speedMbps,
          validityLabel: rate.label,
          validityDays,
          amount: rate.totalPrice,
          displayLabel: `${plan.speedMbps} Mbps · ${rate.label} (${validityDays} Days) — ₹${rate.totalPrice.toLocaleString('en-IN')}`,
        });
      }
    }
    const iptvOptions: SelectablePlanOption[] = ONE_IPTV_PACKS.map((pack) => {
      const validityDays = getValidityDaysForMonths(pack.months);
      return {
        key: `iptv::${pack.id}`,
        group: 'One IPTV & OTT Add-on Packs',
        planId: pack.id,
        planName: pack.name,
        speedMbps: 0,
        validityLabel: pack.durationLabel,
        validityDays,
        amount: pack.price,
        displayLabel: `${pack.name} · ${pack.durationLabel} (${validityDays} Days) — ₹${pack.price.toLocaleString('en-IN')}`,
      };
    });
    return [...fiberOptions, ...iptvOptions];
  }, [broadbandPlans]);

  const [orderType, setOrderType] = useState<PhonePeOrderType>(
    isBookingMode ? 'new_connection' : 'plan_renewal'
  );
  const [selectedPlanKey, setSelectedPlanKey] = useState<string>('plan-100::1m');
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [emailAddress, setEmailAddress] = useState('');
  const [buildingAndArea, setBuildingAndArea] = useState('');
  const [pincode, setPincode] = useState('421306');
  const [userId, setUserId] = useState('');
  const [error, setError] = useState('');
  const [lottieState, setLottieState] = useState<'default' | 'scan' | 'error' | 'success'>('default');
  const [lottieStatusText, setLottieStatusText] = useState('');
  const [isFormFieldFocused, setIsFormFieldFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fallbackOrder, setFallbackOrder] = useState<PhonePeOrderRecord | null>(null);
  const [upiQrOpen, setUpiQrOpen] = useState(false);
  const [gpsDetecting, setGpsDetecting] = useState(false);
  const [gpsNotice, setGpsNotice] = useState('');
  const [gpsNoticeType, setGpsNoticeType] = useState<'info' | 'success' | 'warn'>('info');
  const [detectedBuildingChip, setDetectedBuildingChip] = useState('');
  const [gpsCoords, setGpsCoords] = useState<{ lat?: number; lng?: number; accuracy?: number }>({});
  const [kycUploads, setKycUploads] = useState<
    Partial<Record<KycDocSlotKey, BookingUploadedDocument>>
  >({});
  const [kycUploadingSlot, setKycUploadingSlot] = useState<KycDocSlotKey | null>(null);
  const [kycUploadError, setKycUploadError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState<ConnectionRequest | null>(null);
  const [copiedTrackingId, setCopiedTrackingId] = useState(false);
  const [bookingCooldownSec, setBookingCooldownSec] = useState<number>(() =>
    getActionCooldownRemainingSec('booking_submit')
  );

  const userEditedBuildingRef = React.useRef(false);

  const handleQuickKycFileChange = async (slot: KycDocSlotKey, file?: File) => {
    if (!file) return;
    setKycUploadError('');
    setKycUploadingSlot(slot);
    try {
      const { doc } = await compressKycImageFile(file, {
        maxWidth: 800,
        quality: 0.65,
        allowPdf: false,
      });
      setKycUploads((prev) => ({ ...prev, [slot]: doc }));
    } catch (err) {
      setKycUploadError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setKycUploadingSlot(null);
    }
  };

  const buildCompactModalKycDocs = (): BookingKycDocs | undefined => {
    const out: BookingKycDocs = {};
    if (kycUploads.aadhaar?.dataUrl) out.aadhaar = kycUploads.aadhaar.dataUrl;
    if (kycUploads.aadhaarBack?.dataUrl) out.aadhaarBack = kycUploads.aadhaarBack.dataUrl;
    if (kycUploads.pan?.dataUrl) out.pan = kycUploads.pan.dataUrl;
    if (kycUploads.lightBill?.dataUrl) out.lightBill = kycUploads.lightBill.dataUrl;
    if (kycUploads.voterId?.dataUrl) out.voterId = kycUploads.voterId.dataUrl;
    if (kycUploads.voterIdBack?.dataUrl) out.voterIdBack = kycUploads.voterIdBack.dataUrl;
    return Object.keys(out).length > 0 ? out : undefined;
  };

  const runBookingGpsDetection = React.useCallback(async (forceOverwrite = false) => {
    setGpsDetecting(true);
    setGpsNotice('Requesting device GPS to auto-fill your Building & Area...');
    setGpsNoticeType('info');
    try {
      const loc = await detectUserLocationWithNominatim(
        forceOverwrite ? undefined : { maxRecentAgeMs: 12000 }
      );
      if (loc.status === 'gps_active') {
        const cleanBuildingArea = (
          loc.formattedAddress ||
          loc.locationLabel ||
          [loc.buildingName, loc.area].filter(Boolean).join(', ')
        )
          .replace(/\b\d{6}\b/g, '')
          .replace(/,?\s*\b(maharashtra|india|thane)\b/gi, '')
          .replace(/^[,\s-]+|[,\s-]+$/g, '')
          .trim();

        setGpsCoords({ lat: loc.latitude, lng: loc.longitude });
        if (cleanBuildingArea) {
          setDetectedBuildingChip(cleanBuildingArea);
          if (forceOverwrite || !userEditedBuildingRef.current) {
            setBuildingAndArea(cleanBuildingArea);
          }
        }
        setGpsNotice(
          cleanBuildingArea
            ? `GPS detected: ${cleanBuildingArea} (add flat/wing no. if needed)`
            : 'GPS connected. Please enter or select your Building & Area below.'
        );
        setGpsNoticeType('success');
      } else {
        setGpsNotice(
          loc.errorMessage ||
            'GPS unavailable — tap a nearby locality below or type your Building & Area manually.'
        );
        setGpsNoticeType('warn');
      }
    } catch {
      setGpsNotice(
        'Could not detect GPS automatically — tap a nearby locality below or type manually.'
      );
      setGpsNoticeType('warn');
    } finally {
      setGpsDetecting(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    userEditedBuildingRef.current = false;
    setError('');
    setSubmitting(false);
    setFallbackOrder(null);
    setUpiQrOpen(false);
    setConfirmedBooking(null);
    setCopiedTrackingId(false);
    setDetectedBuildingChip('');
    setGpsCoords({});
    setKycUploads({});
    setKycUploadingSlot(null);
    setKycUploadError('');
    setGpsNotice('');
    setOrderType(isBookingMode ? 'new_connection' : 'plan_renewal');
    setFullName(defaultFullName || '');
    const initMob = defaultMobile ? defaultMobile.replace(/\D/g, '').slice(-10) : '';
    setMobile(initMob);
    setWhatsappNumber(initMob);
    setEmailAddress('');
    setLottieState('default');
    setLottieStatusText('');
    setIsFormFieldFocused(false);
    setUserId(defaultUserId || '');
    const initialBuildingArea = (prefillArea || prefillAddress || '')
      .replace(/\b\d{6}\b/g, '')
      .replace(/,?\s*\b(maharashtra|india|thane)\b/gi, '')
      .replace(/^[,\s-]+|[,\s-]+$/g, '')
      .trim();
    setBuildingAndArea(initialBuildingArea);
    setPincode(prefillPin && /^\d{6}$/.test(prefillPin) ? prefillPin : '421306');

    if (preselectedOptionKey && planOptions.some((o) => o.key === preselectedOptionKey)) {
      setSelectedPlanKey(preselectedOptionKey);
    } else {
      setSelectedPlanKey('plan-100::1m');
    }

    if (isBookingMode) {
      if (skipAutoGps && initialBuildingArea) {
        setDetectedBuildingChip(initialBuildingArea);
        setGpsNotice(`GPS detected: ${initialBuildingArea} (you can edit flat/wing no. below)`);
        setGpsNoticeType('success');
      } else {
        void runBookingGpsDetection(false);
      }
    }
  }, [
    isOpen,
    isBookingMode,
    preselectedOptionKey,
    prefillArea,
    prefillAddress,
    prefillPin,
    skipAutoGps,
    defaultFullName,
    defaultMobile,
    defaultUserId,
    planOptions,
    runBookingGpsDetection,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    setBookingCooldownSec(getActionCooldownRemainingSec('booking_submit'));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || bookingCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setBookingCooldownSec(getActionCooldownRemainingSec('booking_submit'));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, bookingCooldownSec]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onNativeBack = (e: Event) => {
      e.preventDefault();
      if (upiQrOpen) {
        setUpiQrOpen(false);
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener(NATIVE_BACK_BUTTON_EVENT, onNativeBack);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(NATIVE_BACK_BUTTON_EVENT, onNativeBack);
    };
  }, [isOpen, upiQrOpen, onClose]);

  if (!isOpen) return null;

  const selectedPlan =
    planOptions.find((o) => o.key === selectedPlanKey) || planOptions[0];

  const groupedFiberPlans = broadbandPlans.map((plan) => ({
    label: `${plan.speedMbps} Mbps Fiber Broadband`,
    items: planOptions.filter((o) => o.planId === plan.id),
  }));
  const iptvGroupItems = planOptions.filter((o) => o.key.startsWith('iptv::'));

  const validateFields = (): {
    ok: boolean;
    cleanName: string;
    cleanMobile: string;
    cleanWhatsapp: string;
    cleanEmail: string;
    cleanBuildingArea: string;
    cleanPin: string;
    cleanUid: string;
  } => {
    const cleanName = sanitizePersonName(fullName, 100);
    const cleanMobile = sanitizeMobile10(mobile);
    const cleanWhatsapp = sanitizeMobile10(whatsappNumber);
    const cleanEmail = emailAddress.trim();
    const cleanBuildingArea = sanitizeAddress(buildingAndArea, 240);
    const cleanPin = sanitizePincode6(pincode);
    const cleanUid = sanitizeUserId(userId, 64);

    if (orderType === 'new_connection' && cleanPin !== '421306') {
      setLottieState('error');
      setError(INVALID_PIN_NOTICE);
      return { ok: false, cleanName, cleanMobile, cleanWhatsapp, cleanEmail, cleanBuildingArea, cleanPin, cleanUid };
    }
    if (cleanBuildingArea.length < 3) {
      setLottieState('error');
      setError('Please enter or auto-detect your Building Name & Area / Locality.');
      return { ok: false, cleanName, cleanMobile, cleanWhatsapp, cleanEmail, cleanBuildingArea, cleanPin, cleanUid };
    }
    if (cleanName.length < 2) {
      setLottieState('error');
      setError('Please enter your Full Name.');
      return { ok: false, cleanName, cleanMobile, cleanWhatsapp, cleanEmail, cleanBuildingArea, cleanPin, cleanUid };
    }
    if (!isValidIndianMobile10(cleanMobile)) {
      setLottieState('error');
      setError('Please enter a valid 10-digit Indian Mobile Number.');
      return { ok: false, cleanName, cleanMobile, cleanWhatsapp, cleanEmail, cleanBuildingArea, cleanPin, cleanUid };
    }
    if (whatsappNumber.trim().length > 0 && !isValidIndianMobile10(cleanWhatsapp)) {
      setLottieState('error');
      setError('Please enter a valid 10-digit WhatsApp Number (or leave blank).');
      return { ok: false, cleanName, cleanMobile, cleanWhatsapp, cleanEmail, cleanBuildingArea, cleanPin, cleanUid };
    }
    if (cleanEmail.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLottieState('error');
      setError('Please enter a valid Email Address (or leave blank).');
      return { ok: false, cleanName, cleanMobile, cleanWhatsapp, cleanEmail, cleanBuildingArea, cleanPin, cleanUid };
    }
    if (!/^\d{6}$/.test(cleanPin)) {
      setLottieState('error');
      setError(INVALID_PIN_NOTICE);
      return { ok: false, cleanName, cleanMobile, cleanWhatsapp, cleanEmail, cleanBuildingArea, cleanPin, cleanUid };
    }

    return { ok: true, cleanName, cleanMobile, cleanWhatsapp, cleanEmail, cleanBuildingArea, cleanPin, cleanUid };
  };

  const handleConfirmDirectBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    const activeCooldown = getActionCooldownRemainingSec('booking_submit');
    if (activeCooldown > 0) {
      setBookingCooldownSec(activeCooldown);
      setLottieState('error');
      setError(`Please wait ${activeCooldown} seconds before submitting another request.`);
      return;
    }

    if (orderType === 'plan_renewal') {
      void handleProceedToPhonePe();
      return;
    }

    const v = validateFields();
    if (!v.ok) return;

    if (onConfirmDirectBooking) {
      setSubmitting(true);
      setLottieState('success');
      setLottieStatusText('Details verified! Confirming booking...');
      window.setTimeout(() => {
        setSubmitting(false);
        setLottieStatusText('');
        setBookingCooldownSec(startActionCooldown('booking_submit', DEFAULT_ACTION_COOLDOWN_SEC));
        const mapsUrl = buildGoogleMapsUrl(gpsCoords.lat, gpsCoords.lng);
        const gpsLocation: BookingGpsLocation | undefined =
          typeof gpsCoords.lat === 'number' && typeof gpsCoords.lng === 'number'
            ? {
                lat: gpsCoords.lat,
                lng: gpsCoords.lng,
                ...(gpsCoords.accuracy !== undefined ? { accuracy: gpsCoords.accuracy } : {}),
                address: v.cleanBuildingArea,
              }
            : undefined;
        const kycDocs = buildCompactModalKycDocs();
        const created = onConfirmDirectBooking({
          fullName: v.cleanName,
          mobile: v.cleanMobile,
          buildingAndArea: v.cleanBuildingArea,
          pincode: v.cleanPin,
          planName: `${selectedPlan.planName} (${selectedPlan.validityLabel})`,
          amountInr: selectedPlan.amount,
          latitude: gpsCoords.lat,
          longitude: gpsCoords.lng,
          gpsLocation,
          mapsUrl,
          kycDocs,
        });
        setConfirmedBooking(created);
        setCopiedTrackingId(false);

        logActivity({
          category: 'booking',
          level: 'success',
          eventType: 'booking_300_confirmed_direct',
          title: `Booking Confirmed: ${v.cleanName} · ${created.trackingNumber || created.bookingRef}`,
          message: `${v.cleanName} (${v.cleanMobile}) confirmed Book Connection ₹300 for "${v.cleanBuildingArea}" (PIN ${v.cleanPin}). Tracking ID: ${created.trackingNumber}.`,
          customerName: v.cleanName,
          customerMobile: v.cleanMobile,
          locationArea: v.cleanBuildingArea,
          pincode: v.cleanPin,
          planName: `${selectedPlan.planName} (${selectedPlan.validityLabel})`,
          paymentAmount: 300,
          trackingNumber: created.trackingNumber,
          page: sourceLabel || 'Book Connection @ ₹300 Modal',
        });
      }, 1500);
      return;
    }

    void handleProceedToPhonePe();
  };

  const handleProceedToPhonePe = async () => {
    setError('');
    setFallbackOrder(null);

    const activeCooldown = getActionCooldownRemainingSec('booking_submit');
    if (activeCooldown > 0) {
      setBookingCooldownSec(activeCooldown);
      setLottieState('error');
      setError(`Please wait ${activeCooldown} seconds before submitting another request.`);
      return;
    }

    const v = validateFields();
    if (!v.ok) return;

    setBookingCooldownSec(startActionCooldown('booking_submit', DEFAULT_ACTION_COOLDOWN_SEC));
    setSubmitting(true);
    setLottieState('success');
    setLottieStatusText('Details verified! Launching checkout...');
    await new Promise((resolve) => window.setTimeout(resolve, 1500));

    logActivity({
      category: 'payment',
      level: 'info',
      eventType: 'phonepe_checkout_initiated',
      title: `PhonePe Checkout: ${v.cleanName} · ${selectedPlan.planName} (₹${selectedPlan.amount})`,
      message: `${v.cleanName} (${v.cleanMobile}) initiated PhonePe Checkout for ${orderType === 'new_connection' ? 'New Connection' : 'Plan Renewal'} — ${selectedPlan.planName} (${selectedPlan.validityLabel}).`,
      customerName: v.cleanName,
      customerMobile: v.cleanMobile,
      customerUserId: v.cleanUid || undefined,
      locationArea: `${v.cleanBuildingArea}, ${v.cleanPin}`,
      planName: `${selectedPlan.planName} (${selectedPlan.validityLabel})`,
      paymentAmount: selectedPlan.amount,
      paymentStatus: 'started',
      paymentMethod: 'PhonePe Standard Checkout',
      page: sourceLabel || 'Direct Website Checkout',
    });

    if (orderType === 'new_connection' && onSavedBookingLead) {
      try {
        const mapsUrl = buildGoogleMapsUrl(gpsCoords.lat, gpsCoords.lng);
        const gpsLocation: BookingGpsLocation | undefined =
          typeof gpsCoords.lat === 'number' && typeof gpsCoords.lng === 'number'
            ? { lat: gpsCoords.lat, lng: gpsCoords.lng, address: v.cleanBuildingArea }
            : undefined;
        onSavedBookingLead({
          fullName: v.cleanName,
          mobile: v.cleanMobile,
          areaOrLandmark: v.cleanBuildingArea,
          pincode: v.cleanPin,
          planName: `${selectedPlan.planName} (${selectedPlan.validityLabel})`,
          amountInr: selectedPlan.amount,
          latitude: gpsCoords.lat,
          longitude: gpsCoords.lng,
          gpsLocation,
          mapsUrl,
          kycDocs: buildCompactModalKycDocs(),
        });
      } catch {
        // Keep checkout non-blocking
      }
    }

    const res = await initiatePhonePeCheckout({
      orderType,
      planId: selectedPlan.planId,
      planName: selectedPlan.planName,
      speedMbps: selectedPlan.speedMbps,
      validityLabel: selectedPlan.validityLabel,
      validityDays: selectedPlan.validityDays,
      amountInr: selectedPlan.amount,
      fullName: v.cleanName,
      mobile: v.cleanMobile,
      address: v.cleanBuildingArea,
      pincode: v.cleanPin,
      userId: orderType === 'plan_renewal' && v.cleanUid ? v.cleanUid : undefined,
    });

    setSubmitting(false);

    if (res.ok && res.redirectUrl && isValidPhonePeRedirectUrl(res.redirectUrl)) {
      window.location.assign(res.redirectUrl);
      return;
    }

    setFallbackOrder(res.order ?? null);
    setError(
      res.error ||
        'Unable to launch PhonePe Payment Gateway right now. Use Zero-Fee UPI QR or Confirm Booking above.'
    );
  };

  const applySuggestionChip = (suggestion: string) => {
    userEditedBuildingRef.current = true;
    setBuildingAndArea(suggestion);
    setError('');
  };

  const trackingIdDisplay =
    confirmedBooking?.trackingNumber ||
    confirmedBooking?.transactionRef ||
    confirmedBooking?.bookingRef ||
    '';

  const whatsappShareUrl = confirmedBooking
    ? `https://wa.me/917208749934?text=${encodeURIComponent(
        `Hello OneClick Internet, I booked a New Fiber Connection (₹300 Confirmation).\nTracking ID: ${trackingIdDisplay}\nName: ${confirmedBooking.fullName}\nMobile: ${confirmedBooking.mobile}\nBuilding & Area: ${confirmedBooking.address}\nPlan: ${confirmedBooking.planName}\nPlease confirm installation schedule.`
      )}`
    : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#020617]/80 backdrop-blur-sm p-2.5 sm:p-4 overflow-y-auto no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="direct-phonepe-checkout-title"
      onClick={onClose}
    >
      <div
        className="my-auto flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-700/60 bg-[#0F1C3F] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#060D1F] border-b border-slate-700/60 px-5 py-4 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-orange-400 shrink-0" />
              <span>
                {orderType === 'new_connection'
                  ? 'PIN 421306 Verified · Express Fiber Installation'
                  : `${COMPANY_INFO.legalName} · Instant Plan Renewal`}
              </span>
            </p>
            <h2
              id="direct-phonepe-checkout-title"
              className="mt-1 font-display text-lg font-bold tracking-tight text-white"
            >
              {confirmedBooking
                ? 'Booking Confirmed — Tracking Receipt'
                : orderType === 'new_connection'
                  ? 'Book Connection @ ₹300 (Confirm with ₹300)'
                  : 'Broadband Plan Renewal Checkout'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">
              {confirmedBooking
                ? 'Saved permanently in cloud. Share or copy your Tracking ID below.'
                : orderType === 'new_connection'
                  ? 'Auto-detecting your Building & Area via GPS. Edit flat/wing no. if needed.'
                  : 'Select your plan and renew instantly via Zero-Fee UPI or PhonePe.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/70 bg-[#0F1C3F] text-slate-300 hover:border-cyan-400/60 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* CONFIRMED RECEIPT CARD VIEW */}
        {confirmedBooking ? (
          <div className="overflow-y-auto p-5 space-y-4">
            <div className="rounded-2xl border border-cyan-500/40 bg-[#060D1F] p-5 space-y-4 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                    Your Official OneClick Tracking ID
                  </p>
                  <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold tracking-wide text-white select-all">
                    {trackingIdDisplay}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>Order Received</span>
                </span>
              </div>

              <div className="rounded-xl border border-slate-700/60 bg-[#0F1C3F]/80 p-3.5 space-y-2 text-xs text-slate-200">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-slate-400">Building &amp; Area</span>
                  <span className="font-semibold text-white text-right">
                    {confirmedBooking.address}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">PIN Code</span>
                  <span className="font-mono font-semibold text-cyan-300">
                    {confirmedBooking.pincode}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Applicant</span>
                  <span className="font-semibold text-white">
                    {confirmedBooking.fullName} · {confirmedBooking.mobile}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-slate-700/60 pt-2">
                  <span className="text-slate-400">Selected Plan</span>
                  <span className="font-semibold text-orange-300 text-right">
                    {confirmedBooking.planName}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(trackingIdDisplay);
                    setCopiedTrackingId(true);
                    window.setTimeout(() => setCopiedTrackingId(false), 2000);
                  }}
                  className={`min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors cursor-pointer ${
                    copiedTrackingId
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-600 bg-[#0F1C3F] text-white hover:border-cyan-400'
                  }`}
                >
                  {copiedTrackingId ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-200" />
                      <span>Tracking ID Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 text-cyan-300" />
                      <span>Copy Tracking ID</span>
                    </>
                  )}
                </button>

                <a
                  href={whatsappShareUrl}
                  {...getNativeExternalLinkProps(isAppMode)}
                  className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] px-4 py-2.5 text-sm font-bold text-white transition-colors cursor-pointer"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  <span>Share on WhatsApp</span>
                </a>
              </div>

              {onTrackTrackingId && (
                <button
                  type="button"
                  onClick={() => onTrackTrackingId(trackingIdDisplay)}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F96302] to-amber-500 hover:from-[#EA580C] hover:to-amber-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg transition-colors cursor-pointer"
                >
                  <Search className="h-4 w-4" />
                  <span>Track Live Status ({trackingIdDisplay})</span>
                </button>
              )}
            </div>

            {/* 1-Tap Direct UPI App Launcher + QR Modal on confirmation screen */}
            <button
              type="button"
              onClick={() =>
                launchDirectUpiApp({
                  amount: 300,
                  trackingId: trackingIdDisplay || 'NEWBOOK300',
                })
              }
              className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F96302] via-orange-500 to-amber-500 hover:from-[#EA580C] hover:to-amber-600 px-4 py-3 text-sm font-extrabold text-white shadow-lg shadow-orange-500/25 transition-all cursor-pointer"
            >
              <Zap className="h-4 w-4 text-yellow-200 shrink-0" />
              <span>Pay Instantly via GPay / PhonePe / Paytm · ₹300</span>
            </button>

            <button
              type="button"
              onClick={() => setUpiQrOpen(true)}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-[#060D1F] hover:bg-[#070E24] px-4 py-2.5 text-xs sm:text-sm font-semibold text-cyan-300 transition-colors cursor-pointer"
            >
              <QrCode className="h-4 w-4 text-orange-400 shrink-0" />
              <span>Scan UPI QR / Copy 7208749934@upi &amp; Submit UTR</span>
            </button>
          </div>
        ) : (
          /* BUILDING SELECTION + BOOKING FORM */
          <form
            onSubmit={handleConfirmDirectBookingSubmit}
            className="overflow-y-auto p-5 space-y-4"
            noValidate
          >
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-700/60 bg-[#060D1F] p-1">
              <button
                type="button"
                onClick={() => {
                  setOrderType('new_connection');
                  setError('');
                }}
                className={`min-h-[40px] rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  orderType === 'new_connection'
                    ? 'bg-gradient-to-r from-[#F96302] to-amber-500 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                New Connection (₹300)
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrderType('plan_renewal');
                  setError('');
                }}
                className={`min-h-[40px] rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  orderType === 'plan_renewal'
                    ? 'bg-cyan-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Plan Renewal
              </button>
            </div>

            {/* 1. BUILDING & AREA SELECTION WITH GPS AUTO-FILL (PRIMARY FOR NEW CONNECTION) */}
            {orderType === 'new_connection' && (
              <div className="rounded-xl border border-cyan-500/35 bg-[#060D1F]/90 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="direct-checkout-building-area"
                    className="flex items-center gap-1.5 text-xs font-bold text-cyan-300"
                  >
                    <Building2 className="h-4 w-4 text-orange-400 shrink-0" />
                    <span>Building Name &amp; Area / Locality *</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => void runBookingGpsDetection(true)}
                    disabled={gpsDetecting}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-500/15 hover:bg-cyan-500/25 px-2.5 py-1.5 text-xs font-bold text-cyan-200 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {gpsDetecting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                    ) : (
                      <Crosshair className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>
                      {gpsDetecting ? 'Detecting GPS...' : 'Detect Current GPS Location'}
                    </span>
                  </button>
                </div>

                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-orange-400" />
                  <input
                    id="direct-checkout-building-area"
                    type="text"
                    required
                    value={buildingAndArea}
                    onChange={(e) => {
                      userEditedBuildingRef.current = true;
                      setBuildingAndArea(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="e.g. Sai Krupa Apt, Tisgaon, Kalyan East"
                    className="w-full min-h-[46px] rounded-xl border border-slate-700/70 bg-[#070E24] pl-9 pr-3 py-2.5 text-[16px] text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
                  />
                </div>

                {gpsNotice && (
                  <p
                    className={`flex items-center gap-1.5 text-xs font-medium ${
                      gpsNoticeType === 'success'
                        ? 'text-emerald-300'
                        : gpsNoticeType === 'warn'
                          ? 'text-amber-300'
                          : 'text-cyan-300'
                    }`}
                  >
                    {gpsDetecting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                    ) : gpsNoticeType === 'success' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{gpsNotice}</span>
                  </p>
                )}

                {typeof gpsCoords.lat === 'number' && typeof gpsCoords.lng === 'number' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-[11px]">
                    <span className="font-mono text-emerald-200">
                      GPS: {gpsCoords.lat.toFixed(6)}, {gpsCoords.lng.toFixed(6)}
                    </span>
                    <a
                      href={buildGoogleMapsUrl(gpsCoords.lat, gpsCoords.lng)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-cyan-300 hover:text-cyan-200 hover:underline"
                    >
                      <span>Google Maps Pin</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}

                {/* Nearby Building / Area Quick Picks */}
                <div className="space-y-1.5 pt-0.5">
                  <p className="text-[11px] font-semibold text-slate-400">
                    Quick Pick Area / Society (PIN 421306):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {detectedBuildingChip && (
                      <button
                        type="button"
                        onClick={() => applySuggestionChip(detectedBuildingChip)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                          buildingAndArea.trim().toLowerCase() ===
                          detectedBuildingChip.toLowerCase()
                            ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                            : 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                        }`}
                      >
                        📍 {detectedBuildingChip}
                      </button>
                    )}
                    {NEARBY_421306_SUGGESTIONS.map((item) => {
                      const active =
                        buildingAndArea.trim().toLowerCase() === item.toLowerCase();
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => applySuggestionChip(item)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-orange-400 bg-orange-500/25 text-orange-200'
                              : 'border-slate-700/70 bg-[#0F1C3F] text-slate-200 hover:border-cyan-400/60 hover:text-white'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* 2. CUSTOMER DETAILS (16px inputs) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="direct-checkout-name"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  Full Name <span className="text-orange-400">*</span>
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="direct-checkout-name"
                    type="text"
                    required
                    value={fullName}
                    onFocus={() => setIsFormFieldFocused(true)}
                    onBlur={() => setIsFormFieldFocused(false)}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      setLottieState('default');
                      if (error) setError('');
                    }}
                    placeholder="Enter your full name"
                    className="w-full min-h-[46px] rounded-xl border border-slate-700/70 bg-[#070E24] pl-9 pr-3 py-2 text-[16px] text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="direct-checkout-mobile"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  10-Digit Mobile Number <span className="text-orange-400">*</span>
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="direct-checkout-mobile"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={mobile}
                    onFocus={() => setIsFormFieldFocused(true)}
                    onBlur={() => setIsFormFieldFocused(false)}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setMobile(digits);
                      setLottieState('default');
                      if (error) setError('');
                    }}
                    placeholder="9876543210"
                    className="w-full min-h-[46px] rounded-xl border border-slate-700/70 bg-[#070E24] pl-9 pr-3 py-2 font-mono text-[16px] text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="direct-checkout-whatsapp"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  WhatsApp Number
                </label>
                <div className="relative">
                  <MessageCircle className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-400" />
                  <input
                    id="direct-checkout-whatsapp"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={whatsappNumber}
                    onFocus={() => setIsFormFieldFocused(true)}
                    onBlur={() => setIsFormFieldFocused(false)}
                    onChange={(e) => {
                      setWhatsappNumber(e.target.value.replace(/\D/g, '').slice(0, 10));
                      setLottieState('default');
                      if (error) setError('');
                    }}
                    placeholder="WhatsApp 10-digit no."
                    className="w-full min-h-[46px] rounded-xl border border-slate-700/70 bg-[#070E24] pl-9 pr-3 py-2 font-mono text-[16px] text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="direct-checkout-email"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  Email Address (For Receipt)
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
                  <input
                    id="direct-checkout-email"
                    type="email"
                    value={emailAddress}
                    onFocus={() => setIsFormFieldFocused(true)}
                    onBlur={() => setIsFormFieldFocused(false)}
                    onChange={(e) => {
                      setEmailAddress(e.target.value);
                      setLottieState('default');
                      if (error) setError('');
                    }}
                    placeholder="name@example.com"
                    className="w-full min-h-[46px] rounded-xl border border-slate-700/70 bg-[#070E24] pl-9 pr-3 py-2 text-[16px] text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <BetweenInputsLottieBadge
              state={
                lottieState === 'success'
                  ? 'success'
                  : lottieState === 'error' || Boolean(error)
                    ? 'error'
                    : isFormFieldFocused ||
                        mobile.length > 0 ||
                        whatsappNumber.length > 0 ||
                        emailAddress.length > 0 ||
                        userId.length > 0
                      ? 'scan'
                      : 'default'
              }
              statusText={lottieState === 'success' ? lottieStatusText : undefined}
            />

            {/* Renewal extra address + pin or New Connection editable PIN */}
            {orderType === 'plan_renewal' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="direct-checkout-address-renew"
                    className="block text-xs font-semibold text-slate-300 mb-1"
                  >
                    Building &amp; Area <span className="text-orange-400">*</span>
                  </label>
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="direct-checkout-address-renew"
                      type="text"
                      required
                      value={buildingAndArea}
                      onFocus={() => setIsFormFieldFocused(true)}
                      onBlur={() => setIsFormFieldFocused(false)}
                      onChange={(e) => {
                        setBuildingAndArea(e.target.value);
                        setLottieState('default');
                        if (error) setError('');
                      }}
                      placeholder="Building / Society Name, Area"
                      className="w-full min-h-[46px] rounded-xl border border-slate-700/70 bg-[#070E24] pl-9 pr-3 py-2 text-[16px] text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="direct-checkout-userid"
                    className="block text-xs font-semibold text-slate-300 mb-1"
                  >
                    User ID (Optional)
                  </label>
                  <input
                    id="direct-checkout-userid"
                    type="text"
                    value={userId}
                    onFocus={() => setIsFormFieldFocused(true)}
                    onBlur={() => setIsFormFieldFocused(false)}
                    onChange={(e) => {
                      setUserId(e.target.value);
                      setLottieState('default');
                      if (error) setError('');
                    }}
                    placeholder="e.g. nokia_click"
                    className="w-full min-h-[46px] rounded-xl border border-slate-700/70 bg-[#070E24] px-3 py-2 font-mono text-[16px] text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="direct-checkout-plan"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-1"
                  >
                    <Wifi className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Select Broadband Plan *</span>
                  </label>
                  <select
                    id="direct-checkout-plan"
                    value={selectedPlanKey}
                    onChange={(e) => {
                      const nextKey = e.target.value;
                      setSelectedPlanKey(nextKey);
                      const chosen = planOptions.find((o) => o.key === nextKey);
                      if (chosen) {
                        trackFirebasePlanSelection({
                          planId: chosen.planId,
                          planName: chosen.planName,
                          speedMbps: chosen.speedMbps || undefined,
                          priceInr: chosen.amount,
                          billingCycle: chosen.validityLabel,
                          source: 'quick_booking_modal',
                        });
                      }
                    }}
                    className="w-full min-h-[46px] rounded-xl border border-slate-700/70 bg-[#070E24] px-3 py-2 text-[16px] font-semibold text-white focus:border-cyan-400 focus:outline-none"
                  >
                    {groupedFiberPlans.map((grp) => (
                      <optgroup key={grp.label} label={grp.label} className="bg-[#060D1F] text-white">
                        {grp.items.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.displayLabel}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                    <optgroup label="One IPTV & OTT Add-on Packs" className="bg-[#060D1F] text-white">
                      {iptvGroupItems.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.displayLabel}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="direct-checkout-pincode"
                    className="block text-xs font-semibold text-slate-300 mb-1"
                  >
                    PIN Code <span className="text-orange-400">*</span>
                  </label>
                  <input
                    id="direct-checkout-pincode"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={pincode}
                    onFocus={() => setIsFormFieldFocused(true)}
                    onBlur={() => setIsFormFieldFocused(false)}
                    onChange={(e) => {
                      const nextPin = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setPincode(nextPin);
                      setLottieState('default');
                      if (nextPin.length === 6 && nextPin !== '421306') {
                        setError(INVALID_PIN_NOTICE);
                      } else if (error) {
                        setError('');
                      }
                    }}
                    placeholder="421306"
                    className="w-full min-h-[46px] rounded-xl border border-slate-700/70 bg-[#070E24] px-3 py-2 font-mono text-[16px] text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none tabular-nums"
                  />
                </div>
              </div>
            )}

            {orderType === 'plan_renewal' && (
              <div>
                <label
                  htmlFor="direct-checkout-plan-renew"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-1"
                >
                  <Wifi className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Select Broadband Plan &amp; Validity *</span>
                </label>
                <select
                  id="direct-checkout-plan-renew"
                  value={selectedPlanKey}
                  onChange={(e) => {
                    const nextKey = e.target.value;
                    setSelectedPlanKey(nextKey);
                    const chosen = planOptions.find((o) => o.key === nextKey);
                    if (chosen) {
                      trackFirebasePlanSelection({
                        planId: chosen.planId,
                        planName: chosen.planName,
                        speedMbps: chosen.speedMbps || undefined,
                        priceInr: chosen.amount,
                        billingCycle: chosen.validityLabel,
                        source: 'quick_renewal_modal',
                      });
                    }
                  }}
                  className="w-full min-h-[46px] rounded-xl border border-slate-700/70 bg-[#070E24] px-3 py-2 text-[16px] font-semibold text-white focus:border-cyan-400 focus:outline-none"
                >
                  {groupedFiberPlans.map((grp) => (
                    <optgroup key={grp.label} label={grp.label} className="bg-[#060D1F] text-white">
                      {grp.items.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.displayLabel}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                  <optgroup label="One IPTV & OTT Add-on Packs" className="bg-[#060D1F] text-white">
                    {iptvGroupItems.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.displayLabel}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            )}

            {/* 3. KYC DOCUMENT PHOTO UPLOADS (Aadhaar, PAN, Light Bill, Voter ID — Auto-Compressed) */}
            {orderType === 'new_connection' && (
              <div className="rounded-xl border border-slate-700/70 bg-[#060D1F]/90 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                    <FileText className="h-4 w-4 text-orange-400 shrink-0" />
                    <span>KYC Document Photos (Fast Activation)</span>
                  </p>
                  <span className="text-[10px] font-semibold text-slate-400">
                    Auto-compressed · Camera or Gallery
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      { key: 'aadhaar' as const, label: 'Aadhaar Front' },
                      { key: 'aadhaarBack' as const, label: 'Aadhaar Back' },
                      { key: 'pan' as const, label: 'PAN Card (Front)' },
                      { key: 'lightBill' as const, label: 'Light Bill (Front)' },
                      { key: 'voterId' as const, label: 'Voter ID (Front)' },
                      { key: 'voterIdBack' as const, label: 'Voter ID (Back)' },
                    ]
                  ).map((slot) => {
                    const uploaded = kycUploads[slot.key];
                    const busy = kycUploadingSlot === slot.key;
                    return (
                      <div
                        key={slot.key}
                        className={`rounded-xl border p-2.5 space-y-2 transition-colors ${
                          uploaded
                            ? 'border-emerald-500/45 bg-emerald-500/10'
                            : 'border-slate-700/70 bg-[#070E24]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold text-white truncate">
                            {slot.label}
                          </span>
                          {uploaded && (
                            <button
                              type="button"
                              onClick={() =>
                                setKycUploads((prev) => {
                                  const next = { ...prev };
                                  delete next[slot.key];
                                  return next;
                                })
                              }
                              aria-label={`Remove ${slot.label}`}
                              className="rounded p-0.5 text-slate-300 hover:bg-red-500/20 hover:text-red-300 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>

                        {busy ? (
                          <div className="h-14 flex items-center justify-center gap-1.5 text-[11px] text-cyan-300">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Compressing...</span>
                          </div>
                        ) : uploaded?.dataUrl ? (
                          <div className="space-y-1">
                            <img
                              src={uploaded.dataUrl}
                              alt={slot.label}
                              className="h-16 w-full rounded-lg border border-slate-700 object-cover"
                            />
                            <p className="text-[10px] font-mono text-emerald-300 truncate">
                              Saved ({uploaded.fileSizeKb || 1} KB)
                            </p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-1.5">
                            <label className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-1.5 py-1 text-[10px] font-bold text-cyan-200 cursor-pointer">
                              <Camera className="h-3 w-3 shrink-0" />
                              <span>Camera</span>
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="sr-only"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  void handleQuickKycFileChange(slot.key, f);
                                }}
                              />
                            </label>
                            <label className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-slate-600 bg-slate-800/80 hover:bg-slate-700 px-1.5 py-1 text-[10px] font-bold text-slate-200 cursor-pointer">
                              <Upload className="h-3 w-3 shrink-0" />
                              <span>Upload</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="sr-only"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  void handleQuickKycFileChange(slot.key, f);
                                }}
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {kycUploadError && (
                  <p className="text-[11px] font-medium text-amber-300">{kycUploadError}</p>
                )}
              </div>
            )}

            {/* Order Summary */}
            <div className="rounded-xl border border-slate-700/60 bg-[#060D1F]/80 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between border-b border-slate-700/60 pb-2">
                <span className="font-display font-bold uppercase tracking-wider text-cyan-400">
                  Booking Summary
                </span>
                <span className="text-[11px] font-semibold text-emerald-300">
                  {orderType === 'new_connection'
                    ? '₹300 Adjusted in Plan Bill'
                    : 'All-Inclusive Price'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-slate-300">
                <span>Selected Plan</span>
                <span className="font-semibold text-white text-right">
                  {selectedPlan.planName} ({selectedPlan.validityLabel})
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="font-bold text-white">
                  {orderType === 'new_connection'
                    ? 'Booking Confirmation Charge'
                    : 'Net Payable'}
                </span>
                <span className="font-mono text-lg font-extrabold text-orange-400 tabular-nums">
                  {orderType === 'new_connection'
                    ? '₹300.00'
                    : `₹${selectedPlan.amount.toLocaleString('en-IN')}.00`}
                </span>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-amber-500/50 bg-amber-500/15 px-3.5 py-3 text-xs text-amber-200 space-y-2"
              >
                <div className="flex items-start gap-2 font-semibold">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                  <span>{error}</span>
                </div>
                {fallbackOrder && onOpenReceipt && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenReceipt(fallbackOrder.merchantOrderId);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#060D1F] border border-slate-700 px-3 py-1.5 text-xs font-bold text-white hover:border-cyan-400 cursor-pointer"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    <span>View Saved Order Receipt ({fallbackOrder.merchantOrderId})</span>
                  </button>
                )}
              </div>
            )}

            {/* Primary CTA */}
            {orderType === 'new_connection' ? (
              <button
                type="submit"
                disabled={bookingCooldownSec > 0}
                className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F96302] to-amber-500 hover:from-[#EA580C] hover:to-amber-600 disabled:opacity-60 px-5 py-3 text-sm sm:text-base font-bold text-white shadow-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  {bookingCooldownSec > 0
                    ? `Wait ${bookingCooldownSec}s before next booking`
                    : 'Confirm with ₹300 & Get Tracking ID'}
                </span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting || bookingCooldownSec > 0}
                className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#5F259F] to-purple-600 hover:from-[#4B1D80] hover:to-purple-700 disabled:opacity-60 px-5 py-3 text-sm font-bold text-white shadow-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                    <span>Connecting to PhonePe Secure Checkout...</span>
                  </>
                ) : bookingCooldownSec > 0 ? (
                  <>
                    <CreditCard className="h-4 w-4 shrink-0" />
                    <span>Wait {bookingCooldownSec}s before retry</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="h-4 w-4 shrink-0" />
                    <span>Proceed to Pay Online (PhonePe UPI, Cards, NetBanking)</span>
                  </>
                )}
              </button>
            )}

            {/* Zero-Fee Direct UPI QR Option */}
            <button
              type="button"
              onClick={() => setUpiQrOpen(true)}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-[#060D1F] hover:bg-[#070E24] px-5 py-2.5 text-sm font-bold text-cyan-300 transition-colors cursor-pointer"
            >
              <QrCode className="h-4 w-4 shrink-0 text-orange-400" />
              <span>
                {orderType === 'new_connection'
                  ? 'Pay ₹300 Now via Zero-Fee UPI QR / Apps'
                  : 'Pay Now via Zero-Fee UPI (Scan QR / Copy UPI ID)'}
              </span>
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-0.5">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>256-bit HTTPS · Instant Tracking ID (NEWBOOK300/XXXXXX)</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                <span>Support: 7208749934</span>
              </span>
            </div>
          </form>
        )}
      </div>

      <ZeroFeeUpiModal
        isOpen={upiQrOpen}
        onClose={() => setUpiQrOpen(false)}
        orderType={orderType === 'new_connection' ? 'new_connection' : 'plan_renewal'}
        planName={`${selectedPlan.planName} (${selectedPlan.validityLabel})`}
        amount={orderType === 'new_connection' ? 300 : selectedPlan.amount}
        trackingId={trackingIdDisplay || undefined}
        userId={userId.trim()}
        customerName={fullName.trim()}
        customerMobile={mobile.replace(/\D/g, '').slice(-10)}
        address={buildingAndArea.trim()}
      />
    </div>
  );
};
