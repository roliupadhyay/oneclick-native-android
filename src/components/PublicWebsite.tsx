import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bell,
  BellRing,
  Building2,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crosshair,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Gift,
  Home,
  Instagram,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  MoreVertical,
  Navigation,
  PackageCheck,
  Phone,
  RefreshCw,
  Save,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Star,
  Tv,
  Upload,
  User,
  UserCheck,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import {
  BROADBAND_PLANS,
  COMPANY_INFO,
  FOOTPRINT_12_LOCALITIES,
  getTomorrowDateString,
  IMAGES,
  IPTV_CATEGORIES,
  IPTV_DEVICE_NOTICE,
  IPTV_FEATURED_CHANNELS,
  KALYAN_EAST_421306_AREAS,
  ONE_IPTV_PACKS,
} from '../data/ispData';
import { openAppPermissionsModal } from './AppPermissionsModal';
import {
  BillRecord,
  BillingCycle,
  BookingDocuments,
  BookingGpsLocation,
  BookingKycDocs,
  BookingUploadedDocument,
  BroadbandPlan,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintRecord,
  ConnectionRequest,
  CustomerAccount,
  CustomerPaymentRecord,
  CustomerPaymentStatus,
  CustomerPaymentType,
  PaymentMethod,
  ScannedKycDetails,
} from '../types/isp';
import {
  buildCompactKycDocsMap,
  buildGoogleMapsUrl,
  compressKycImageFile,
} from '../utils/kycMediaUtils';
import {
  buildBillWhatsAppShareUrl,
  buildBookingInvoiceBill,
  downloadBookingReceiptFile,
  downloadInvoiceFile,
  formatINR,
  formatPaymentMethodLabel,
} from '../utils/invoiceDownload';
import { PaymentAuthPrefill } from './PaymentAuthModal';
import {
  buildBookingDispatchLinks,
  createPaytmPaymentSession,
  extractUtrAndRefFromText,
  fetchPaytmSessionStatus,
  launchExternalPaytmUrl,
  launchWhatsappUrl,
  PaytmSessionInfo,
  PaytmVerificationProof,
  verifyPaytmPaymentSession,
} from '../utils/paymentGateway';

import { scanKycDocumentWithServer } from '../utils/kycScanner';
import { OneClickLogo, OneClickLogoIcon } from './OneClickLogo';
import { BetweenInputsLottieBadge } from './BetweenInputsLottieBadge';
import { MobileAlertsModal } from './MobileAlertsModal';
import { MobileAppHomeView } from './MobileAppHomeView';
import { fetchPublicServiceAlerts, subscribePublicServiceAlerts } from '../utils/serviceAlertsClient';
import type { ServiceNoticeRecord } from '../../shared/serviceAlertsCore';
import { PWAInstallButton } from './PWAInstallButton';
import { logActivity, setActivityLoggerGpsLocation, setActivityLoggerPage } from '../utils/activityLogger';
import { detectUserLocationWithNominatim, getLiveLocationSnapshot } from '../utils/liveLocation';
import { ResilientImage } from './ResilientImage';
import { isValidUserIdFormat, validateUserIdInputChange } from '../utils/userIdValidation';
import {
  searchUnifiedTrackingRecords,
  UnifiedTrackingRecord,
} from '../firestoreDb';
import { useLiveBroadbandPlans } from '../utils/adminApi';
import { trackFirebasePlanSelection } from '../firebase';
import {
  matchesTrackingQuery,
} from '../utils/trackingIdGenerator';
import type { QuickPrePaymentTriggerState } from './QuickPrePaymentModal';
import type { CompliancePageId } from './LegalComplianceModals';
import type { PhonePeOrderRecord } from '../utils/phonepeCheckout';
import {
  detectIsAppMode,
  getNativeExternalLinkProps,
  launchDirectUpiApp,
  NATIVE_BACK_BUTTON_EVENT,
  shareAppAndReferFriend,
  triggerHapticFeedback,
} from '../utils/nativeAppBridge';
import {
  LiveFiberSpeedTestWidget,
  RedLosDiagnosticCard,
  ReferNeighborWhatsAppCard,
} from './CustomerDelightPack';
import {
  buildOwnerDirectWhatsAppUrl,
  OWNER_WHATSAPP_NUMBER,
  submitPrePaymentLead,
} from '../utils/prePaymentLeads';
import { LiveClockBadge } from './LiveClockBadge';
import {
  DEFAULT_ACTION_COOLDOWN_SEC,
  getActionCooldownRemainingSec,
  startActionCooldown,
} from '../utils/rateLimiter';
import {
  sanitizeAddress,
  sanitizeFreeText,
  sanitizeMobile10,
  sanitizePersonName,
  sanitizePincode6,
  sanitizeSearchToken,
  sanitizeUserId,
} from '../utils/securitySanitizer';

import { QuickPrePaymentModal } from './QuickPrePaymentModal';
import { LegalComplianceModal } from './LegalComplianceModals';
import { PhonePePaymentStatusModal } from './PhonePePaymentStatusModal';

function buildPlanOptionKey(planId: string, cycle: BillingCycle): string {
  return `${planId}::${cycle}`;
}

const COMPLIANCE_HASH_MAP: Record<CompliancePageId, string> = {
  about: '#about-us',
  contact: '#contact-us',
  privacy: '#privacy-policy',
  terms: '#terms-and-conditions',
  refund: '#refund-cancellation-policy',
};

function resolveCompliancePageFromHash(hash: string): CompliancePageId | null {
  const normalized = (hash || '').trim().toLowerCase();
  if (normalized === '#about' || normalized === '#about-us') return 'about';
  if (normalized === '#contact' || normalized === '#contact-us') return 'contact';
  if (normalized === '#privacy' || normalized === '#privacy-policy') return 'privacy';
  if (normalized === '#terms' || normalized === '#terms-and-conditions') return 'terms';
  if (
    normalized === '#refund' ||
    normalized === '#refund-policy' ||
    normalized === '#refund-cancellation-policy'
  ) {
    return 'refund';
  }
  return null;
}

export type WebsiteView =
  | 'overview'
  | 'plans'
  | 'iptv'
  | 'pay'
  | 'book'
  | 'track'
  | 'wifi_shift'
  | 'refer';

interface GpsBuildingOption {
  placeId: string;
  name: string;
  area: string;
  pincode?: string;
  formattedAddress: string;
  typeLabel?: string;
  lat?: number;
  lng?: number;
  distanceKm?: number;
}

interface GpsPlaceSuggestion {
  placeId: string;
  mainText: string;
  secondaryText: string;
  fullText: string;
  distanceKm?: number;
}

interface GpsAreaSummary {
  area: string;
  count: number;
  lat?: number;
  lng?: number;
  installEta?: string;
  officeDistanceKm?: number;
}

const resolveKalyanAreaFromBuilding = (
  rawArea = '',
  addressText = '',
  buildingName = ''
): string => {
  const cleanedDirect = rawArea.trim();
  const direct = KALYAN_EAST_421306_AREAS.find(
    (loc) => loc.area.toLowerCase() === cleanedDirect.toLowerCase()
  );
  if (direct) return direct.area;

  const landmarkOverrides: Array<[RegExp, string]> = [
    [
      /nishank\s*ap[ae]?rtment|rijo\s*(banquet|galaxy|fitness|group)|triveni\s*tower/,
      'Hanuman Nagar',
    ],
  ];

  // 1. Specific local Kalyan East pockets (checked across non-"near" address segments BEFORE umbrella wards)
  const specificPocketPatterns: Array<[RegExp, string]> = [
    [/kailash\s*nagar|pandurang\s*nagar/, 'Kailash Nagar'],
    [/chinchpada/, 'Chinchpada Road'],
    [/100\s*fe?e?t|100\s*ft|60\s*fe?e?t|cheroba/, '100 Feet Road'],
    [/khadegol[wv]?a[lr]i|gas\s*company|prabhuram\s*nagar/, 'Khadegolwali & Gas Company Road'],
    [/vijay\s*nagar/, 'Vijay Nagar'],
    [/kolsewadi|nana\s*pawshe/, 'Kolsewadi & Nana Pawshe Chowk'],
    [/bhagwan\s*nagar/, 'Bhagwan Nagar'],
    [/sai\s*baba\s*nagar/, 'Sai Baba Nagar'],
    [/tisga[ov]n?|tisai/, 'Tisgaon Pada & Tisgaon Naka'],
    [/m[ae]?hatre\s*nakk?a|90\s*fe?e?t|90\s*ft/, 'Mhatre Naka & 90 Feet Road'],
    [
      /shankar\s*paw[ae]?she|paw[ae]?she\s*(marg|arcade|pride|nagar)|hari\s*bhau\s*pawshe|haribhau\s*pada|krish\s*bar/,
      'Shankar Pawshe Road & Krish Bar Area',
    ],
    [
      /vi?t?thalwadi|kam[ae]?l[ae]?devi|kd\s*college|shanti\s*nagar/,
      'Vitthalwadi & Kamladevi College Area',
    ],
    [/nand[iu][wv]?a[lr]i/, 'Nandivali'],
    [/lokgram|lok\s*dhara|lokdhara/, 'Lokgram'],
    [/neti[wv]?a[lr]i/, 'Netivali'],
    [/pisav[ae]?li|pisauli|पिसवली/, 'Pisavli'],
    [/adi[wv]?a[lr]i|dhok[ae]?li/, 'Adivali-Dhokali'],
  ];

  // 2. Outer umbrella ward names (matched ONLY if no specific pocket matched)
  const umbrellaWardPatterns: Array<[RegExp, string]> = [
    [/hanuman\s*nagar/, 'Hanuman Nagar'],
    [/katemane?vali|katemanivali/, 'Katemanevali & Katemanivali Naka'],
  ];

  const sublocalityPatterns: Array<[RegExp, string]> = [
    [/dashrath\s*plaza|shubham\s*paradise|rai\s*paradise|sai\s*height/, 'Kailash Nagar'],
    [
      /saket\s*(college|harmony|iris|bunglow|gyanpeeth)|satkar\s*tower|laxmi\s*dham|anugraha?|shraddha\s*mahal|amrai/,
      'Chinchpada Road',
    ],
    [/rai\s*aragya|rai\s*tulip|sahara\s*elite|gopal\s*krishna/, '100 Feet Road'],
    [
      /punyai\s*nagar|mangeshi\s*sanskar|gajanan\s*(icon|samridhi)|kdmc|rai'?s?\s*valley/,
      'Khadegolwali & Gas Company Road',
    ],
    [/sai\s*ganesh|bhagyoday|fair\s*deal/, 'Vijay Nagar'],
    [/model\s*english|nutan\s*hindi|durga\s*mata|shivaji\s*colony/, 'Kolsewadi & Nana Pawshe Chowk'],
    [/parivartan|nav\s*sagar|lambodar|gajanan\s*park/, 'Bhagwan Nagar'],
    [
      /puja\s*colony|parvati\s*apartment|siddhivinayak\s*chs|vaishnavi\s*society|durga\s*nagar/,
      'Sai Baba Nagar',
    ],
    [/aayush\s*heights|gauri\s*vinayak|pune\s*link|jai\s*vaishnavi|hari\s*complex/, 'Tisgaon Pada & Tisgaon Naka'],
    [/yashoda\s*palace|gk\s*mart|radhe\s*krishna|mohan\s*s[ru]s?hti|patri\s*pool/, 'Mhatre Naka & 90 Feet Road'],
    [/sai\s*rachna|happy\s*home|bhagyashri/, 'Shankar Pawshe Road & Krish Bar Area'],
    [/adarsh\s*colony|ganesh\s*nagar|shani\s*mandir|rai'?s?\s*heritage/, 'Vitthalwadi & Kamladevi College Area'],
    [/panchanand|om\s*sai\s*complex/, 'Nandivali'],
    [/neti[wv]?a[lr]i\s*link|overbridge/, 'Lokgram'],
    [/metro\s*mall|chakki\s*naka|janaki\s*nagar|subhash\s*nagar|anand\s*nagar/, 'Netivali'],
    [/regency\s*antilia/, 'Pisavli'],
    [/haji\s*malang|shree\s*complex/, 'Adivali-Dhokali'],
    [
      /nishank|rijo|triveni\s*tower|luvdeep|dutt\s*krupa|ma\s*santoshi|rajaram\s*nagar|neelkanth\s*nagar|santosh\s*nagar/,
      'Hanuman Nagar',
    ],
    [
      /ga[ov]n?\s*devi|pandurang\s*pawshe|sid?dharth\s*nagar|kripa\s*chamber|gangagiri|ideal\s*english/,
      'Katemanevali & Katemanivali Naka',
    ],
  ];

  const combined = `${rawArea} ${buildingName} ${addressText}`.toLowerCase();
  for (const [pattern, canonical] of landmarkOverrides) {
    if (pattern.test(combined)) return canonical;
  }

  const addressParts = addressText
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const nonNearParts = addressParts.filter((s) => !/^(near|opp\.?|opposite|behind|beside)\b/.test(s));
  const orderedCandidates = [
    buildingName.toLowerCase(),
    ...nonNearParts,
    rawArea.toLowerCase(),
  ].filter(Boolean);

  for (const seg of orderedCandidates) {
    for (const [pattern, canonical] of specificPocketPatterns) {
      if (pattern.test(seg)) return canonical;
    }
  }

  for (const [pattern, canonical] of specificPocketPatterns) {
    if (pattern.test(combined)) return canonical;
  }

  for (const [pattern, canonical] of sublocalityPatterns) {
    if (pattern.test(combined)) return canonical;
  }

  for (const [pattern, canonical] of umbrellaWardPatterns) {
    if (pattern.test(combined)) return canonical;
  }

  if (
    cleanedDirect &&
    !/^[0-9A-Z]{4}\+[0-9A-Z]{2,3}/i.test(cleanedDirect) &&
    !/^(kalyan(\s+east)?|dombivli|ulhasnagar|thane|maharashtra|india|\d{6})$/i.test(cleanedDirect)
  ) {
    return cleanedDirect;
  }
  return '';
};

const PIN_CODE_AREA_LABELS: Record<string, string> = {
  '421301': 'Kalyan West',
  '421302': 'Bhiwandi',
  '421311': 'Kongaon / Bhiwandi Road',
  '421102': 'Mohone / Ambivli',
  '421103': 'Shahad',
  '421605': 'Titwala / Manda',
  '421201': 'Dombivli East / Thakurli',
  '421202': 'Dombivli West',
  '421203': 'MIDC Dombivli East',
  '421204': 'Palava / Nilje / Katai',
  '421001': 'Ulhasnagar-1',
  '421002': 'Ulhasnagar-2',
  '421003': 'Ulhasnagar-3',
  '421004': 'Ulhasnagar-4',
  '421005': 'Ulhasnagar-5',
  '421501': 'Ambernath East',
  '421502': 'Ambernath West',
  '421503': 'Badlapur',
  '421601': 'Murbad / Shahapur',
  '400612': 'Diva / Mumbra',
  '400605': 'Kalwa',
  '400601': 'Thane West',
  '400602': 'Thane West (Naupada)',
  '400603': 'Thane East (Kopri)',
  '400607': 'Thane West (Ghodbunder Road)',
  '400708': 'Airoli, Navi Mumbai',
  '400701': 'Ghansoli, Navi Mumbai',
  '400703': 'Vashi, Navi Mumbai',
  '400080': 'Mulund West, Mumbai',
  '400081': 'Mulund East, Mumbai',
  '400078': 'Bhandup, Mumbai',
  '400042': 'Bhandup East, Mumbai',
  '400086': 'Ghatkopar, Mumbai',
};

const OUTSIDE_421306_LOCATION_PATTERNS: Array<{
  pattern: RegExp;
  pincode: string;
  areaLabel: string;
}> = [
  {
    pattern:
      /\b(kalyan\s*west|kalyan\s*\(\s*w\s*\)|khadakpada|umbarde|godrej\s*hill|wayle\s*nagar|syndicate|rambaug|ram\s*baug|murbad\s*road|karnik\s*road|agrawal\s*college|bhoirwadi|tilak\s*chowk|shivaji\s*chowk\s*kalyan|doodh\s*naka|chikan\s*ghar|chikanghar|birla\s*college|mohan\s*altezza|ajmera\s*height|raunak\s*city|saptashrungi\s*kalyan\s*west|adharwadi|adhar\s*wadi|gandhare|radha\s*nagar|yogidham|yogi\s*dham|gauripada|gauri\s*pada|barave|barave\s*road|beturkarpada|beturkar\s*pada|ahilyabai\s*chowk|sahajanand\s*chowk|purnima\s*talkies|subhash\s*chowk|bail\s*bazar|bazar\s*peth\s*kalyan|govindwadi)\b/i,
    pincode: '421301',
    areaLabel: 'Kalyan West',
  },
  {
    pattern: /\b(shahad|century\s*rayon|birla\s*gate|shahad\s*station)\b/i,
    pincode: '421103',
    areaLabel: 'Shahad (Kalyan West)',
  },
  {
    pattern: /\b(ambivli|ambivali|mohone|mohane|nrc\s*colony|vadawali|nrc\s*gate)\b/i,
    pincode: '421102',
    areaLabel: 'Ambivli / Mohone',
  },
  {
    pattern: /\b(titwala|manda\s*titwala|ganesh\s*mandir\s*titwala|bapsai)\b/i,
    pincode: '421605',
    areaLabel: 'Titwala',
  },
  {
    pattern: /\b(kongaon|saravali|gove\s*naka|rajpura|pimpalghar)\b/i,
    pincode: '421311',
    areaLabel: 'Kongaon / Bhiwandi Road',
  },
  {
    pattern: /\b(bhiwandi|anjurphata|mankoli|narpoli|kalher|kasheli|padgha|temghar)\b/i,
    pincode: '421302',
    areaLabel: 'Bhiwandi',
  },
  {
    pattern:
      /\b(dombivli\s*east|dombivali\s*east|dombivli|dombivali|thakurli|manpada\s*road|tilak\s*nagar\s*dombivli|ramnagar\s*dombivli|phadke\s*road|gograswadi|sagarli|ayre\s*gaon|nandivli\s*dombivli|desale\s*pada|sunil\s*nagar|lodha\s*heaven|regency\s*estate|sarvodaya\s*park|azdegaon|savarkar\s*road\s*dombivli|star\s*colony|gandhinagar\s*dombivli|datar\s*colony)\b/i,
    pincode: '421201',
    areaLabel: 'Dombivli East / Thakurli',
  },
  {
    pattern:
      /\b(dombivli\s*west|dombivali\s*west|vishnu\s*nagar|shastri\s*nagar\s*dombivli|gupte\s*road|mothagaon|kopar\s*west|kopar\s*road|subhash\s*road\s*dombivli|navapada|garibacha\s*wada|pandit\s*din\s*dayal\s*road|mahatma\s*phule\s*road\s*dombivli|devi\s*chowk|umbharli)\b/i,
    pincode: '421202',
    areaLabel: 'Dombivli West',
  },
  {
    pattern:
      /\b(midc\s*dombivli|milap\s*nagar|sudama\s*nagar|khadakpada\s*dombivli|sagaon|sonarpada|kambalpada|pendse\s*nagar|trimurti\s*nagar|gymkhana\s*road\s*dombivli)\b/i,
    pincode: '421203',
    areaLabel: 'MIDC Dombivli East',
  },
  {
    pattern:
      /\b(palava|casabella|lakeshore\s*greens|casa\s*rio|lodha\s*palava|nilje|katai|khoni|taloja\s*bypass|runwal\s*gardens|runwal\s*mycity|manpada\s*dombivli|kolegaon|gharvadi|hedutane|shilphata|shil\s*phata|kalyan\s*shil\s*road|lodha\s*elite|lodha\s*codename\s*premier|regency\s*anantam)\b/i,
    pincode: '421204',
    areaLabel: 'Palava / Kalyan-Shil Road / Nilje',
  },
  {
    pattern: /\b(ulhasnagar\s*[-\s]*1|camp\s*[-\s]*1|ulhasnagar|shahad\s*camp|gol\s*maidan|century\s*hospital|birla\s*mandir\s*ulhasnagar)\b/i,
    pincode: '421001',
    areaLabel: 'Ulhasnagar-1',
  },
  {
    pattern: /\b(ulhasnagar\s*[-\s]*2|camp\s*[-\s]*2|nehru\s*chowk\s*ulhasnagar|siru\s*chowk|khemani|furniture\s*bazar\s*ulhasnagar)\b/i,
    pincode: '421002',
    areaLabel: 'Ulhasnagar-2',
  },
  {
    pattern: /\b(ulhasnagar\s*[-\s]*3|camp\s*[-\s]*3|chopda\s*court|sapna\s*garden|hiraghat|central\s*hospital\s*ulhasnagar)\b/i,
    pincode: '421003',
    areaLabel: 'Ulhasnagar-3',
  },
  {
    pattern: /\b(ulhasnagar\s*[-\s]*4|camp\s*[-\s]*4|venus\s*chowk|section\s*25|section\s*17|section\s*20|maratha\s*section|ote\s*section|shantinagar\s*ulhasnagar)\b/i,
    pincode: '421004',
    areaLabel: 'Ulhasnagar-4',
  },
  {
    pattern: /\b(ulhasnagar\s*[-\s]*5|camp\s*[-\s]*5|netaji\s*chowk|kailash\s*colony\s*ulhasnagar|hill\s*line|gaikwad\s*pada)\b/i,
    pincode: '421005',
    areaLabel: 'Ulhasnagar-5',
  },
  {
    pattern: /\b(ambernath|ambarnath|ambernath\s*east|shiv\s*mandir\s*ambernath|kansai\s*section|b-cabin|green\s*city\s*ambernath|vadol\s*gaon|pale\s*gaon)\b/i,
    pincode: '421501',
    areaLabel: 'Ambernath East',
  },
  {
    pattern: /\b(ambernath\s*west|buvapada|javsai|forest\s*naka|mohan\s*suburbia|navare\s*nagar)\b/i,
    pincode: '421502',
    areaLabel: 'Ambernath West',
  },
  {
    pattern: /\b(badlapur|badlapur\s*east|badlapur\s*west|katrap|shirgaon|kulgaon|manjarli|belavali|hendrepada|ergad|panvelkar)\b/i,
    pincode: '421503',
    areaLabel: 'Badlapur',
  },
  {
    pattern: /\b(vangani|shelu|neral|karjat|kasara|asangaon|atgaon|shahapur|murbad|kinhavali)\b/i,
    pincode: '421601',
    areaLabel: 'Murbad / Shahapur / Beyond Kalyan',
  },
  {
    pattern: /\b(diva|diva\s*east|diva\s*west|mumbra|kausa|agasan|sabe\s*gaon|dativali|betawade)\b/i,
    pincode: '400612',
    areaLabel: 'Diva / Mumbra',
  },
  {
    pattern: /\b(kalwa|kharegaon|vitawa|parsik\s*nagar|manisha\s*nagar\s*kalwa)\b/i,
    pincode: '400605',
    areaLabel: 'Kalwa, Thane',
  },
  {
    pattern:
      /\b(thane\s*west|thane\s*east|naupada|majiwada|ghodbunder|kapurbawdi|manpada\s*thane|hiranandani\s*estate|kolshet|balkum|vartak\s*nagar|pokhran|kalpataru\s*parkcity|waghbil|kasarvadavali|owale|brahmand|teen\s*hath\s*naka|kopri\s*thane|rabodi|thane\s*station)\b/i,
    pincode: '400601',
    areaLabel: 'Thane',
  },
  {
    pattern: /\b(mulund|mulund\s*west|mulund\s*east|nahur|bhandup|kanjurmarg|vikhroli|ghatkopar|kurla|powai|andheri|dadar|bandra|borivali|malad|kandivali|goregaon|chembur|sion|matunga|byculla|colaba|worli|lower\s*parel)\b/i,
    pincode: '400080',
    areaLabel: 'Mumbai',
  },
  {
    pattern: /\b(airoli|ghansoli|koparkhairane|vashi|sanpada|nerul|seawoods|belapur|kharghar|kamothe|panvel|taloja|turbhe|mahape|rabale)\b/i,
    pincode: '400708',
    areaLabel: 'Navi Mumbai',
  },
];

const VALID_421306_KEYWORDS =
  /\b(421306|kalyan\s*east|hanuman\s*nagar|katemane?vali|katemanivali|kailash\s*nagar|chinchpada|100\s*fe?e?t|khadegol[wv]?a[lr]i|vijay\s*nagar\s*kalyan|kolsewadi|nana\s*pawshe|bhagwan\s*nagar|sai\s*baba\s*nagar|tisga[ov]n?|m[ae]?hatre\s*nakk?a|90\s*fe?e?t|shankar\s*paw[ae]?she|krish\s*bar|vi?t?thalwadi|kam[ae]?l[ae]?devi|nand[iu][wv]?a[lr]i|lokgram|lokdhara|neti[wv]?a[lr]i|pisav[ae]?li|adi[wv]?a[lr]i|dhok[ae]?li|nishank|rijo|saket\s*college|chakki\s*naka|metro\s*mall\s*kalyan|poonam\s*sagar\s*kalyan|patri\s*pool)\b/i;

const detectOutside421306Location = (
  rawText: string
): { pincode: string; areaLabel: string } | null => {
  const text = rawText.trim();
  if (!text) return null;

  const pinMatch = text.match(/\b([1-9]\d{5})\b/);
  if (pinMatch) {
    const pin = pinMatch[1];
    if (pin === '421306') return null;
    return {
      pincode: pin,
      areaLabel: PIN_CODE_AREA_LABELS[pin] || `PIN ${pin} Area`,
    };
  }

  for (const entry of OUTSIDE_421306_LOCATION_PATTERNS) {
    if (entry.pattern.test(text)) {
      if (VALID_421306_KEYWORDS.test(text) && !/\b(kalyan\s*west|dombivli|ulhasnagar|ambernath|badlapur|bhiwandi|titwala|shahad|ambivli|palava|nilje|thane|mumbai|diva|mumbra|kalwa)\b/i.test(text)) {
        continue;
      }
      return {
        pincode: entry.pincode,
        areaLabel: entry.areaLabel,
      };
    }
  }

  return null;
};

interface PublicWebsiteProps {
  initialView?: WebsiteView;
  homeResetSignal?: number;
  customers: CustomerAccount[];
  bills?: BillRecord[];
  connectionRequests: ConnectionRequest[];
  loggedInCustomer?: CustomerAccount;
  authToken?: string;
  getCustomerLastTwoBills: (customerId: string) => BillRecord[];
  findCustomerByCredentials: (
    userIdInput: string,
    mobileInput: string,
    requireBoth?: boolean
  ) => { customer?: CustomerAccount; error?: string };
  lookupCustomerWithFirestore?: (
    userIdInput: string,
    mobileInput: string
  ) => Promise<{ customer?: CustomerAccount; error?: string; fromFirestore?: boolean }>;
  findBillById?: (billId: string) => BillRecord | null;
  onUpdateCustomerContact: (
    customerId: string,
    updates: {
      name?: string;
      address: string;
      mobile: string;
      email?: string;
      city?: string;
      latitude?: number;
      longitude?: number;
    }
  ) => CustomerAccount | null;
  onOpenCustomerApp: (
    tab?: 'overview' | 'bills' | 'history' | 'complaints',
    customerId?: string
  ) => void;
  onOpenOperatorPortal: () => void;
  onOpenLoginModal?: () => void;
  onStartPayBill: (bill: BillRecord) => void;
  onRenewPlan: (customerId: string, overridePlanId?: string, durationMonths?: number) => void;
  onPayIptvPack: (iptvPackId: string) => void;
  onViewInvoice: (bill: BillRecord) => void;
  onSubmitConnectionRequest: (payload: {
    fullName: string;
    mobile: string;
    email?: string;
    area?: string;
    address: string;
    pincode: string;
    latitude?: number;
    longitude?: number;
    gpsLocation?: BookingGpsLocation;
    mapsUrl?: string;
    planName: string;
    planMonthlyPrice: number;
    paymentMethod: PaymentMethod;
    customRef?: string;
    utrNumber?: string;
    trackingNumber?: string;
    bankOrGatewayName?: string;
    accountCustomerId?: string;
    kycDocuments?: BookingDocuments;
    kycDocs?: BookingKycDocs;
    authToken?: string;
    paytmProof?: PaytmVerificationProof;
  }) => ConnectionRequest;
  isRegisteredSession?: boolean;
  onSetRegisteredSession?: (val: boolean) => void;
  onLogoutCustomer?: () => void;
  onRequireAuthForPayment: (
    options: {
      paymentTitle?: string;
      paymentSubtitle?: string;
      prefill?: PaymentAuthPrefill;
    },
    onAuthenticatedAction: (customer: CustomerAccount, token?: string) => void
  ) => void;
  onRecordStandalonePayment?: (payload: {
    customerId?: string;
    userId?: string;
    mobile?: string;
    name?: string;
    paymentType: CustomerPaymentType;
    description: string;
    planName: string;
    amount: number;
    paymentMethod: PaymentMethod;
    bankOrGatewayName?: string;
    customRef?: string;
    trackingNumber?: string;
    status: CustomerPaymentStatus;
    failureReason?: string;
    errorCode?: string;
    source?: string;
    authToken?: string;
  }) => CustomerPaymentRecord;
  onRegisterComplaint: (payload: {
    customerId: string;
    category: ComplaintCategory;
    priority: ComplaintPriority;
    preferredSlot: string;
    description: string;
  }) => ComplaintRecord | null;
  onSignUpCustomer?: (payload: {
    name: string;
    mobile: string;
    email?: string;
    area?: string;
    address: string;
    planId: string;
    customUserId?: string;
  }) => { customer?: CustomerAccount; error?: string };
}

async function readBookingDocumentFile(
  file: File,
  options?: { allowCameraImage?: boolean }
): Promise<{
  doc: BookingUploadedDocument;
  rawDataUrl: string;
  rawMimeType: string;
}> {
  return compressKycImageFile(file, {
    maxWidth: 800,
    quality: 0.65,
    allowPdf: !options?.allowCameraImage,
  });
}

const TIER_STYLES: Record<
  BroadbandPlan['tierColor'],
  {
    headerBg: string;
    border: string;
    saveText: string;
    activeRow: string;
    buttonBg: string;
  }
> = {
  teal: {
    headerBg: 'bg-gradient-to-r from-[#0F766E] to-[#14B8A6]',
    border: 'border-teal-200',
    saveText: 'text-[#0F766E]',
    activeRow: 'bg-teal-50/90 border-teal-300',
    buttonBg: 'bg-[#0F766E] hover:bg-[#115E59] text-white',
  },
  blue: {
    headerBg: 'bg-gradient-to-r from-[#0B4FB3] to-[#1D72E8]',
    border: 'border-blue-200',
    saveText: 'text-[#0D63C9]',
    activeRow: 'bg-blue-50/90 border-blue-300',
    buttonBg: 'bg-[#0D63C9] hover:bg-[#0B4FB3] text-white',
  },
  emerald: {
    headerBg: 'bg-gradient-to-r from-[#0F7641] to-[#1FA059]',
    border: 'border-emerald-200',
    saveText: 'text-[#15803D]',
    activeRow: 'bg-emerald-50/90 border-emerald-300',
    buttonBg: 'bg-[#15803D] hover:bg-[#0F7641] text-white',
  },
  orange: {
    headerBg: 'bg-gradient-to-r from-[#E85200] to-[#FF7A1A]',
    border: 'border-orange-200',
    saveText: 'text-[#EA580C]',
    activeRow: 'bg-orange-50/90 border-orange-300',
    buttonBg: 'bg-[#F96302] hover:bg-[#EA580C] text-white',
  },
  purple: {
    headerBg: 'bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6]',
    border: 'border-purple-200',
    saveText: 'text-[#7C3AED]',
    activeRow: 'bg-purple-50/90 border-purple-300',
    buttonBg: 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white',
  },
};

export const PublicWebsite: React.FC<PublicWebsiteProps> = ({
  initialView = 'overview',
  homeResetSignal = 0,
  customers,
  bills = [],
  connectionRequests,
  loggedInCustomer,
  authToken,
  getCustomerLastTwoBills,
  findCustomerByCredentials,
  lookupCustomerWithFirestore,
  findBillById,
  onUpdateCustomerContact,
  onOpenCustomerApp,
  onOpenOperatorPortal,
  onOpenLoginModal,
  onStartPayBill,
  onRenewPlan,
  onPayIptvPack,
  onViewInvoice,
  onSubmitConnectionRequest,
  isRegisteredSession = false,
  onSetRegisteredSession,
  onLogoutCustomer,
  onRequireAuthForPayment,
  onRecordStandalonePayment,
  onRegisterComplaint,
}) => {
  const { broadbandPlans } = useLiveBroadbandPlans();
  const [activeView, setActiveView] = useState<WebsiteView>(initialView);
  const [viewHistory, setViewHistory] = useState<WebsiteView[]>([]);

  useEffect(() => {
    setActiveView(initialView);
    if (initialView === 'book' && loggedInCustomer) {
      setLeadName((prev) => prev || loggedInCustomer.name);
      if (loggedInCustomer.mobile) setLeadMobile((prev) => prev || loggedInCustomer.mobile);
      if (loggedInCustomer.address) setLeadAddress((prev) => prev || loggedInCustomer.address);
    }
  }, [initialView, loggedInCustomer]);

  useEffect(() => {
    if (homeResetSignal > 0) {
      setActiveView('overview');
      setViewHistory([]);
      setMobileDrawerOpen(false);
      setMoreMenuOpen(false);
      setActivityLoggerPage('Website Home');
    }
  }, [homeResetSignal]);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const isAppMode = detectIsAppMode();
  const [shareAppNotice, setShareAppNotice] = useState('');
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('1m');
  const [quickPrePayState, setQuickPrePayState] = useState<QuickPrePaymentTriggerState>({
    isOpen: false,
    mode: 'booking_300',
  });
  const [activeCompliancePage, setActiveCompliancePage] = useState<CompliancePageId | null>(() =>
    typeof window !== 'undefined' ? resolveCompliancePageFromHash(window.location.hash) : null
  );
  const [receiptModalState, setReceiptModalState] = useState<{
    isOpen: boolean;
    orderId: string;
  }>({
    isOpen: false,
    orderId: '',
  });
  const tomorrowDateStr = getTomorrowDateString();

  const openCompliancePage = (page: CompliancePageId) => {
    setActiveCompliancePage(page);
    try {
      const targetHash = COMPLIANCE_HASH_MAP[page];
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${targetHash}`);
      }
    } catch {
      // Ignore history API restrictions
    }
  };

  const closeCompliancePage = () => {
    setActiveCompliancePage(null);
    try {
      if (resolveCompliancePageFromHash(window.location.hash)) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      }
    } catch {
      // Ignore history API restrictions
    }
  };

  useEffect(() => {
    const syncFromLocation = () => {
      const hashPage = resolveCompliancePageFromHash(window.location.hash);
      if (hashPage) {
        setActiveCompliancePage(hashPage);
      }
    };
    window.addEventListener('hashchange', syncFromLocation);

    try {
      const params = new URLSearchParams(window.location.search);
      const returnedOrderId = params.get('phonepe_order') || params.get('merchantOrderId') || '';
      if (returnedOrderId && /^[A-Za-z0-9_-]{6,64}$/.test(returnedOrderId.trim())) {
        setReceiptModalState({ isOpen: true, orderId: returnedOrderId.trim() });
        params.delete('phonepe_order');
        params.delete('merchantOrderId');
        const nextSearch = params.toString();
        const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    } catch {
      // Ignore URL parsing errors
    }

    return () => window.removeEventListener('hashchange', syncFromLocation);
  }, []);

  const [mobileAlertsOpen, setMobileAlertsOpen] = useState(false);
  const [mobileActiveNoticeCount, setMobileActiveNoticeCount] = useState(0);
  const [latestActiveNotice, setLatestActiveNotice] = useState<ServiceNoticeRecord | null>(null);
  const lottieTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    const syncNotices = (list: ServiceNoticeRecord[]) => {
      if (!active) return;
      const activeList = [...list]
        .filter((n) => n.status === 'active')
        .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
      setMobileActiveNoticeCount(activeList.length);
      setLatestActiveNotice(activeList[0] || null);
    };
    void fetchPublicServiceAlerts(loggedInCustomer || null).then((res) => syncNotices(res.notices));
    const unsub = subscribePublicServiceAlerts(syncNotices);
    return () => {
      active = false;
      unsub();
    };
  }, [loggedInCustomer]);

  useEffect(() => {
    return () => {
      if (lottieTimerRef.current !== null) {
        window.clearTimeout(lottieTimerRef.current);
      }
    };
  }, []);

  const backNavStateRef = useRef({
    receiptOpen: receiptModalState.isOpen,
    mobileAlertsOpen,
    activeCompliancePage,
    mobileDrawerOpen,
    moreMenuOpen,
    activeView,
    viewHistoryLength: viewHistory.length,
  });
  backNavStateRef.current = {
    receiptOpen: receiptModalState.isOpen,
    mobileAlertsOpen,
    activeCompliancePage,
    mobileDrawerOpen,
    moreMenuOpen,
    activeView,
    viewHistoryLength: viewHistory.length,
  };

  useEffect(() => {
    const onNativeBack = (e: Event) => {
      const snap = backNavStateRef.current;
      if (snap.receiptOpen) {
        e.preventDefault();
        setReceiptModalState({ isOpen: false, orderId: '' });
        return;
      }
      if (snap.mobileAlertsOpen) {
        e.preventDefault();
        setMobileAlertsOpen(false);
        return;
      }
      if (snap.activeCompliancePage) {
        e.preventDefault();
        closeCompliancePage();
        return;
      }
      if (snap.mobileDrawerOpen) {
        e.preventDefault();
        setMobileDrawerOpen(false);
        return;
      }
      if (snap.moreMenuOpen) {
        e.preventDefault();
        setMoreMenuOpen(false);
        return;
      }
      if (snap.activeView !== 'overview' || snap.viewHistoryLength > 0) {
        e.preventDefault();
        handleGoBack();
      }
    };
    window.addEventListener(NATIVE_BACK_BUTTON_EVENT, onNativeBack);
    return () => {
      window.removeEventListener(NATIVE_BACK_BUTTON_EVENT, onNativeBack);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (loggedInCustomer) {
      setMoreMenuOpen(false);
    }
  }, [loggedInCustomer]);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 360);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreMenuOpen]);

  // Inline Quick Billing Bar on Overview (both User ID & Mobile required)
  const [quickBillingUserId, setQuickBillingUserId] = useState('');
  const [quickBillingMobile, setQuickBillingMobile] = useState('');
  const [quickBillingError, setQuickBillingError] = useState('');
  const [quickBillingLottieState, setQuickBillingLottieState] = useState<'default' | 'scan' | 'error' | 'success'>('default');
  const [quickBillingLottieStatus, setQuickBillingLottieStatus] = useState('');
  const [isQuickBillingFocused, setIsQuickBillingFocused] = useState(false);
  const [quickBillingBusy, setQuickBillingBusy] = useState(false);

  // Optional One IPTV & OTT Add-on when booking
  const [selectedIptvPackId, setSelectedIptvPackId] = useState<string>('none');

  // PIN Code Availability Checker inside Hero (starts blank)
  const [pinInput, setPinInput] = useState('');
  const [pinResult, setPinResult] = useState<{
    ok: boolean;
    text: string;
    locationLabel?: string;
    prefillArea?: string;
    showKalyanAreas?: boolean;
  } | null>(null);
  const [resolvedPinLabels, setResolvedPinLabels] = useState<Record<string, string>>({});
  const [pinLookupBusy, setPinLookupBusy] = useState(false);
  const [areaFilter, setAreaFilter] = useState('');

  // Customer Details & Last 2 Months Bill Lookup state (both User ID AND Mobile Number required)
  const [lookupUserId, setLookupUserId] = useState('');
  const [lookupMobile, setLookupMobile] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [matchedCustomerId, setMatchedCustomerId] = useState<string | undefined>(undefined);
  const [lookupLottieState, setLookupLottieState] = useState<'default' | 'scan' | 'error' | 'success'>('default');
  const [lookupLottieStatus, setLookupLottieStatus] = useState('');
  const [isLookupFocused, setIsLookupFocused] = useState(false);
  const [lookupBusy, setLookupBusy] = useState(false);

  // Inline Edit Customer Details (Name, Phone, Email & Full Address)
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [profileSaveMsg, setProfileSaveMsg] = useState('');
  const [profileSaveError, setProfileSaveError] = useState('');
  const [profileEditLottieState, setProfileEditLottieState] = useState<'default' | 'scan' | 'error' | 'success'>('default');
  const [profileEditLottieStatus, setProfileEditLottieStatus] = useState('');
  const [isProfileEditFocused, setIsProfileEditFocused] = useState(false);
  const [profileEditBusy, setProfileEditBusy] = useState(false);

  // Optional renewal plan & duration selector (1, 3, 6, 12, 24 months -> 30 days × months)
  const [renewalPlanOverride, setRenewalPlanOverride] = useState<string>('current');
  const [renewalMonths, setRenewalMonths] = useState<number>(1);

  // Connection Booking Flow (blank inputs by default)
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [bookingCycle, setBookingCycle] = useState<BillingCycle>('1m');
  const [leadName, setLeadName] = useState('');
  const [leadMobile, setLeadMobile] = useState('');
  const [leadWhatsapp, setLeadWhatsapp] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [bookingLottieState, setBookingLottieState] = useState<'default' | 'scan' | 'error' | 'success'>('default');
  const [bookingLottieStatus, setBookingLottieStatus] = useState('');
  const [isBookingFieldFocused, setIsBookingFieldFocused] = useState(false);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [leadArea, setLeadArea] = useState('');
  const [customArea, setCustomArea] = useState('');
  const [leadAddress, setLeadAddress] = useState('');
  const [leadPincode, setLeadPincode] = useState('421306');
  const [selectedBuilding, setSelectedBuilding] = useState('');
  const [leadGpsLat, setLeadGpsLat] = useState<number | undefined>(undefined);
  const [leadGpsLng, setLeadGpsLng] = useState<number | undefined>(undefined);
  const [gpsLookupBusy, setGpsLookupBusy] = useState(false);
  const [gpsLookupError, setGpsLookupError] = useState('');
  const [gpsOutOfServiceError, setGpsOutOfServiceError] = useState(false);
  const [gpsDetectedNotice, setGpsDetectedNotice] = useState('');
  const [gpsNearbyBuildings, setGpsNearbyBuildings] = useState<GpsBuildingOption[]>([]);
  const [placeSearchQuery, setPlaceSearchQuery] = useState('');
  const [heroBuildingSearch, setHeroBuildingSearch] = useState('');
  const [placeSuggestions, setPlaceSuggestions] = useState<GpsPlaceSuggestion[]>([]);
  const [buildingSearchResults, setBuildingSearchResults] = useState<GpsBuildingOption[]>([]);
  const [buildingNameSearchBusy, setBuildingNameSearchBusy] = useState(false);
  const [placeSearchBusy, setPlaceSearchBusy] = useState(false);
  const [placeDetailsBusy, setPlaceDetailsBusy] = useState(false);
  const [officeGpsBuildings, setOfficeGpsBuildings] = useState<GpsBuildingOption[]>([]);
  const [gpsFetchedAreas, setGpsFetchedAreas] = useState<GpsAreaSummary[]>([]);
  const [officeGpsLoading, setOfficeGpsLoading] = useState(false);
  const [officeGpsError, setOfficeGpsError] = useState('');
  const [areaQuickBuildings, setAreaQuickBuildings] = useState<GpsBuildingOption[]>([]);
  const [areaQuickBuildingsLoading, setAreaQuickBuildingsLoading] = useState(false);
  const [nearbyListTab, setNearbyListTab] = useState<'all' | 'gps' | 'office' | 'area' | 'search'>('office');
  const areaBuildingsCacheRef = useRef<Map<string, GpsBuildingOption[]>>(new Map());
  const latestAreaReqRef = useRef<string>('');
  const gpsLookupCacheRef = useRef<Map<string, Record<string, unknown>>>(new Map());
  const autoLoaded421306GpsRef = useRef<boolean>(false);
  const placeSessionTokenRef = useRef<string>('');
  const failedPlaceQueryRef = useRef<string | null>(null);
  const mapsHaltedRef = useRef<boolean>(false);
  const [aadharDoc, setAadharDoc] = useState<BookingUploadedDocument | undefined>(undefined);
  const [panDoc, setPanDoc] = useState<BookingUploadedDocument | undefined>(undefined);
  const [lightBillDoc, setLightBillDoc] = useState<BookingUploadedDocument | undefined>(undefined);
  const [voterIdDoc, setVoterIdDoc] = useState<BookingUploadedDocument | undefined>(undefined);
  const [scannedKycDetails, setScannedKycDetails] = useState<ScannedKycDetails>({});
  const [scanningDocSlot, setScanningDocSlot] = useState<
    'aadhar' | 'pan' | 'light_bill' | 'voter_id' | null
  >(null);
  const [activeCameraSlot, setActiveCameraSlot] = useState<
    'aadhar' | 'pan' | 'light_bill' | 'voter_id' | null
  >(null);
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraModalError, setCameraModalError] = useState('');
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [docUploadError, setDocUploadError] = useState('');
  const [leadError, setLeadError] = useState('');
  const [bookingStep, setBookingStep] = useState<'details' | 'confirm_fee' | 'confirmed'>('details');
  const [confirmedBooking, setConfirmedBooking] = useState<ConnectionRequest | null>(null);
  const [copiedBookingTracking, setCopiedBookingTracking] = useState(false);
  const [bookingPaytmSession, setBookingPaytmSession] = useState<PaytmSessionInfo | null>(null);
  const [bookingPaytmToken, setBookingPaytmToken] = useState<string>('');
  const [bookingPaytmLoading, setBookingPaytmLoading] = useState(false);
  const [bookingPaytmError, setBookingPaytmError] = useState('');
  const [bookingPaytmOpened, setBookingPaytmOpened] = useState(false);
  const [bookingPaytmRef, setBookingPaytmRef] = useState('');
  const [bookingPaytmVerifying, setBookingPaytmVerifying] = useState(false);
  const [bookingPaytmVerifyError, setBookingPaytmVerifyError] = useState('');
  const [bookingPaytmCheckingStatus, setBookingPaytmCheckingStatus] = useState(false);
  const [bookingPaytmStatusNotice, setBookingPaytmStatusNotice] = useState('');

  // Track Booking state (blank by default)
  const [trackQuery, setTrackQuery] = useState('');
  const [trackedBooking, setTrackedBooking] = useState<ConnectionRequest | null>(null);
  const [unifiedTrackResults, setUnifiedTrackResults] = useState<UnifiedTrackingRecord[]>([]);
  const [copiedTrackResultId, setCopiedTrackResultId] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState('');

  // Wi-Fi Password & Flat Shifting Quick Form state (no auto-selected customer)
  const [shiftUserId, setShiftUserId] = useState('');
  const [shiftMobile, setShiftMobile] = useState('');
  const [shiftWhatsapp, setShiftWhatsapp] = useState('');
  const [shiftEmail, setShiftEmail] = useState('');
  const [shiftError, setShiftError] = useState('');
  const [shiftMode, setShiftMode] = useState<'wifi' | 'shift'>('wifi');
  const [shiftDetails, setShiftDetails] = useState('');
  const [shiftTicket, setShiftTicket] = useState<ComplaintRecord | null>(null);
  const [shiftLottieState, setShiftLottieState] = useState<'default' | 'scan' | 'error' | 'success'>('default');
  const [shiftLottieStatus, setShiftLottieStatus] = useState('');
  const [isShiftFocused, setIsShiftFocused] = useState(false);
  const [shiftSubmitting, setShiftSubmitting] = useState(false);

  // Refer & Earn state (no auto-selected customer)
  const [referUserId, setReferUserId] = useState('');
  const [referMobile, setReferMobile] = useState('');
  const [referVerifiedId, setReferVerifiedId] = useState('');
  const [referVerifyError, setReferVerifyError] = useState('');
  const [friendName, setFriendName] = useState('');
  const [friendPhone, setFriendPhone] = useState('');
  const [friendArea, setFriendArea] = useState('');
  const [referCopied, setReferCopied] = useState(false);
  const [referSubmitted, setReferSubmitted] = useState(false);

  const selectedPlan =
    broadbandPlans.find((p) => p.id === selectedPlanId) ||
    broadbandPlans[1] ||
    broadbandPlans[0] ||
    BROADBAND_PLANS[1];
  const selectedTenureRate =
    selectedPlan.tenureRates.find((r) => r.cycle === bookingCycle) ||
    selectedPlan.tenureRates[0];
  const selectedIptvPack = ONE_IPTV_PACKS.find((p) => p.id === selectedIptvPackId);
  const iptvAddonTotal = selectedIptvPack ? selectedIptvPack.price : 0;
  const combinedBookingPlanTotal = selectedTenureRate.totalPrice + iptvAddonTotal;

  const matchedCustomer = loggedInCustomer
    ? loggedInCustomer
    : matchedCustomerId
      ? customers.find((c) => c.id === matchedCustomerId)
      : undefined;

  // Strictly last 2 months bills only
  const matchedCustomerBills = matchedCustomer
    ? getCustomerLastTwoBills(matchedCustomer.id)
    : [];
  const activeUnpaidBill = matchedCustomerBills.find((b) => b.status !== 'paid');
  const lastPaidRenewalBill = matchedCustomerBills.find((b) => b.status === 'paid');
  const primaryDisplayBill = activeUnpaidBill || matchedCustomerBills[0];

  // Logged-in customer's own private pending due calculation (shown ONLY to logged-in customer)
  const loggedInUnpaidBills = loggedInCustomer
    ? bills.filter(
        (b) =>
          !b.isExtraBill &&
          b.billType !== 'extra' &&
          b.customerId === loggedInCustomer.id &&
          b.status !== 'paid'
      )
    : [];
  const loggedInPendingAmount = loggedInUnpaidBills.reduce((sum, b) => sum + b.totalAmount, 0);
  const loggedInPrimaryDueBill = loggedInUnpaidBills[0];

  const effectiveReferUserId = loggedInCustomer ? loggedInCustomer.userId : referVerifiedId;

  const switchView = (view: WebsiteView) => {
    triggerHapticFeedback(8);
    if (view === 'book' && loggedInCustomer) {
      setLeadName((prev) => prev || loggedInCustomer.name);
      if (loggedInCustomer.mobile) setLeadMobile((prev) => prev || loggedInCustomer.mobile);
      if (loggedInCustomer.address) setLeadAddress((prev) => prev || loggedInCustomer.address);
    }
    if (view === 'overview') {
      setViewHistory([]);
    } else if (view !== activeView) {
      setViewHistory((prev) => [...prev, activeView]);
    }
    setMobileDrawerOpen(false);
    setMoreMenuOpen(false);
    setActiveView(view);
    const viewLabel = `Website · ${view}`;
    setActivityLoggerPage(viewLabel);
    logActivity({
      category: 'navigation',
      level: 'info',
      eventType: 'website_section_view',
      title: `Visited Website Section: ${view}`,
      message: `User navigated to "${view}" section on OneClick website.`,
      page: viewLabel,
    });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleGoBack = () => {
    if (viewHistory.length > 0) {
      const prevView = viewHistory[viewHistory.length - 1];
      setViewHistory((prev) => prev.slice(0, -1));
      setActiveView(prevView);
    } else {
      setActiveView('overview');
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const resolvePlanKeyFromCustomer = (
    customer?: CustomerAccount,
    monthsOverride?: number,
    planIdOverride?: string
  ): string => {
    const cycle: BillingCycle =
      monthsOverride === 24
        ? '24m'
        : monthsOverride === 12
          ? '12m'
          : monthsOverride === 6
            ? '6m'
            : '1m';
    const overridePlan =
      planIdOverride && planIdOverride !== 'current'
        ? broadbandPlans.find((p) => p.id === planIdOverride)
        : undefined;
    const fallbackPlan = broadbandPlans[1] || broadbandPlans[0] || BROADBAND_PLANS[1];
    const matchedPlan =
      overridePlan ||
      (customer
        ? broadbandPlans.find((p) => p.speedMbps === customer.speedMbps) || fallbackPlan
        : fallbackPlan);
    return buildPlanOptionKey(matchedPlan.id, cycle);
  };

  const openBooking300Popup = (opts?: {
    prefillArea?: string;
    prefillAddress?: string;
    prefillPin?: string;
    skipAutoGps?: boolean;
    sourceLabel?: string;
    planName?: string;
  }) => {
    if (!opts?.skipAutoGps) {
      // Trigger navigator.geolocation.getCurrentPosition() synchronously inside the user's click gesture
      void detectUserLocationWithNominatim();
    }
    setMobileDrawerOpen(false);
    setMoreMenuOpen(false);
    logActivity({
      category: 'action',
      level: 'info',
      eventType: 'quick_booking_popup_opened',
      title: opts?.sourceLabel || 'Opened ₹300 Quick Booking Popup',
      message: `Opened quick ₹300 Building Selection popup${opts?.prefillArea ? ` (${opts.prefillArea})` : ''}.`,
      planName: opts?.planName,
      locationArea: opts?.prefillArea,
      paymentAmount: 300,
    });
    setQuickPrePayState({
      isOpen: true,
      mode: 'booking_300',
      prefillArea: opts?.prefillArea,
      prefillAddress: opts?.prefillAddress,
      prefillPin: opts?.prefillPin || '421306',
      skipAutoGps: opts?.skipAutoGps,
      sourceLabel: opts?.sourceLabel,
    });
  };

  const openPlanRenewPopup = (opts?: {
    preselectedOptionKey?: string;
    sourceLabel?: string;
    planName?: string;
    paymentAmount?: number;
  }) => {
    setMobileDrawerOpen(false);
    setMoreMenuOpen(false);
    if (opts?.planName) {
      trackFirebasePlanSelection({
        planId: opts.preselectedOptionKey,
        planName: opts.planName,
        priceInr: opts.paymentAmount,
        source: opts.sourceLabel || 'website_plan_renew',
      });
    }
    logActivity({
      category: 'action',
      level: 'info',
      eventType: 'quick_plan_renew_popup_opened',
      title: opts?.sourceLabel || 'Opened Quick Plan & Renewal Popup',
      message: `Opened quick Plan & Renewal popup${opts?.planName ? ` (${opts.planName})` : ''}.`,
      planName: opts?.planName,
      paymentAmount: opts?.paymentAmount,
    });
    setQuickPrePayState({
      isOpen: true,
      mode: 'plan_renew',
      preselectedOptionKey:
        opts?.preselectedOptionKey ||
        resolvePlanKeyFromCustomer(loggedInCustomer || undefined),
      sourceLabel: opts?.sourceLabel,
    });
  };

  const handleQuickBillingOpen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quickBillingBusy) return;
    setQuickBillingError('');
    const uid = quickBillingUserId.trim();
    const mob = quickBillingMobile.replace(/\D/g, '');
    if (!uid && !mob) {
      logActivity({
        category: 'action',
        level: 'info',
        eventType: 'quick_billing_open',
        title: 'Opened Renew & Billing Page',
        message: 'Visitor opened Renew & Billing page without pre-filling ID/Mobile.',
      });
      switchView('pay');
      return;
    }
    if (uid && !isValidUserIdFormat(uid)) {
      const reason = 'Only a valid Customer User ID is accepted (letters, numbers, _, ., - only).';
      setQuickBillingError(reason);
      setQuickBillingLottieState('error');
      setQuickBillingLottieStatus('Invalid Customer User ID');
      logActivity({
        category: 'action',
        level: 'warning',
        eventType: 'quick_billing_lookup_invalid',
        title: `Quick Billing Invalid User ID (${uid})`,
        message: reason,
        customerUserId: uid,
        failureReason: reason,
      });
      return;
    }
    if (mob && mob.length !== 10) {
      const reason = 'Please enter a valid 10-digit Mobile Number.';
      setQuickBillingError(reason);
      setQuickBillingLottieState('error');
      setQuickBillingLottieStatus('Enter 10-digit Mobile Number');
      return;
    }
    setQuickBillingLottieState('scan');
    setQuickBillingLottieStatus('Checking account...');
    const res = lookupCustomerWithFirestore
      ? await lookupCustomerWithFirestore(uid, mob)
      : findCustomerByCredentials(uid, mob, false);
    if (res.customer) {
      const foundCustomer = res.customer;
      setQuickBillingBusy(true);
      setQuickBillingLottieState('success');
      setQuickBillingLottieStatus('Account Verified!');
      lottieTimerRef.current = window.setTimeout(() => {
        setQuickBillingBusy(false);
        setQuickBillingLottieState('default');
        setQuickBillingLottieStatus('');
        logActivity({
          category: 'action',
          level: 'success',
          eventType: 'quick_billing_lookup_success',
          title: `Quick Billing Lookup: ${foundCustomer.name} (${foundCustomer.userId})`,
          message: `Verified billing lookup for ${foundCustomer.name} · Mobile ${foundCustomer.mobile}.`,
          customerId: foundCustomer.id,
          customerUserId: foundCustomer.userId,
          customerName: foundCustomer.name,
          customerMobile: foundCustomer.mobile,
        });
        setLookupUserId(foundCustomer.userId);
        setLookupMobile(foundCustomer.mobile);
        setMatchedCustomerId(foundCustomer.id);
        setLookupError('');
        onSetRegisteredSession?.(true);
        switchView('pay');
      }, 1500);
    } else {
      const reason = res.error || 'Please enter a valid Customer User ID or 10-digit Mobile Number.';
      setQuickBillingError(reason);
      setQuickBillingLottieState('error');
      setQuickBillingLottieStatus('Account Not Found');
      logActivity({
        category: 'action',
        level: 'warning',
        eventType: 'quick_billing_lookup_not_found',
        title: `Quick Billing Lookup Failed (${uid || mob})`,
        message: `Lookup for ${uid || mob} returned no matching subscriber.`,
        customerUserId: uid || undefined,
        customerMobile: mob || undefined,
        failureReason: reason,
      });
    }
  };

  const handleSelectIptvForBooking = (packId: string) => {
    const pack = ONE_IPTV_PACKS.find((p) => p.id === packId);
    if (pack) {
      trackFirebasePlanSelection({
        planId: `iptv_${pack.id}`,
        planName: pack.name,
        priceInr: pack.price,
        billingCycle: pack.durationLabel,
        source: 'website_iptv_plans',
      });
    }
    if (isRegisteredSession) {
      openPlanRenewPopup({
        preselectedOptionKey: `iptv::${packId}`,
        sourceLabel: `IPTV Pay/Renew: ${pack?.name || packId}`,
        planName: pack?.name || packId,
        paymentAmount: pack?.price,
      });
      return;
    }
    openBooking300Popup({
      sourceLabel: `IPTV Book ₹300: ${pack?.name || packId}`,
      planName: pack?.name || packId,
    });
  };

  const getKnownPinLabel = (pin: string): string => {
    const clean = pin.replace(/\D/g, '').slice(0, 6);
    if (!clean) return '';
    return PIN_CODE_AREA_LABELS[clean] || resolvedPinLabels[clean] || '';
  };

  const formatNotAvailablePinMessage = (pin: string, locationName?: string): string => {
    const clean = pin.replace(/\D/g, '').slice(0, 6);
    const label = (locationName || getKnownPinLabel(clean)).trim();
    if (label && label.toLowerCase() !== `pin ${clean}` && label.toLowerCase() !== `pin ${clean} area`) {
      return `${label} (PIN ${clean}) — Service available only in 421306 Kalyan East.`;
    }
    return `PIN ${clean} — Service available only in 421306 Kalyan East.`;
  };

  const lookupPincodeLocationName = async (pin: string): Promise<string> => {
    const clean = pin.replace(/\D/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(clean) || clean === '421306') return '';
    const existing = getKnownPinLabel(clean);
    if (existing) return existing;
    setPinLookupBusy(true);
    try {
      const resp = await fetch(`/api/maps/pincode-lookup?pin=${encodeURIComponent(clean)}`);
      const payload = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        locationName?: string;
      };
      const locName = (payload.locationName || '').trim();
      if (locName) {
        setResolvedPinLabels((prev) => (prev[clean] === locName ? prev : { ...prev, [clean]: locName }));
        return locName;
      }
      return '';
    } catch {
      return '';
    } finally {
      setPinLookupBusy(false);
    }
  };

  useEffect(() => {
    const cleanPin = leadPincode.replace(/\D/g, '').slice(0, 6);
    if (cleanPin.length === 6 && cleanPin !== '421306' && !getKnownPinLabel(cleanPin)) {
      void lookupPincodeLocationName(cleanPin);
    }
  }, [leadPincode]);

  const evaluateHeroPincode = (rawInput: string) => {
    const cleaned = rawInput.replace(/\D/g, '').trim();
    if (cleaned.length !== 6 || cleaned !== '421306') {
      setPinResult({
        ok: false,
        text: 'Currently Express Fiber service is available in Pin Code 421306 (Kalyan East / Ulhasnagar). Please enter 421306 or call 7208749934.',
        showKalyanAreas: false,
      });
      return;
    }

    setPinResult({
      ok: true,
      locationLabel: 'Kalyan East / Ulhasnagar 421306',
      text: 'PIN 421306 verified — Opening Building & Area Selection...',
      showKalyanAreas: false,
    });

    openBooking300Popup({
      prefillPin: '421306',
      skipAutoGps: false,
      sourceLabel: 'Hero Pincode 421306: Book Connection @ ₹300',
    });
  };

  const handleCheckPincode = (e: React.FormEvent) => {
    e.preventDefault();
    logActivity({
      category: 'gps',
      level: 'info',
      eventType: 'hero_book_pincode_submit',
      title: `Hero Book Connection @ ₹300 Clicked (PIN: ${pinInput || 'empty'})`,
      message: `Visitor submitted PIN "${pinInput}" on Hero Book Connection @ ₹300 bar.`,
      pincode: pinInput.replace(/\D/g, '').slice(0, 6) || undefined,
    });
    void evaluateHeroPincode(pinInput);
  };

  const handleSelectAreaForBooking = (
    areaName: string,
    buildingOption?: GpsBuildingOption
  ) => {
    if (isRegisteredSession) {
      logActivity({
        category: 'action',
        level: 'info',
        eventType: 'area_shift_click',
        title: `Clicked Area Shifting: ${areaName}`,
        message: `Registered user clicked shifting/service in ${areaName}.`,
        locationArea: areaName,
      });
      switchView('wifi_shift');
      return;
    }
    const areaText = buildingOption ? `${buildingOption.name}, ${areaName}` : areaName;
    openBooking300Popup({
      prefillArea: areaText,
      sourceLabel: `Book in ${areaText} @ ₹300`,
    });
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lookupBusy) return;
    setLookupError('');
    setIsEditingProfile(false);
    setProfileSaveMsg('');
    const cleanUid = lookupUserId.trim();
    const cleanMob = lookupMobile.replace(/\D/g, '');
    if (!cleanUid && !cleanMob) {
      setMatchedCustomerId(undefined);
      setLookupError('Please enter your Customer User ID or 10-digit Mobile Number.');
      setLookupLottieState('error');
      setLookupLottieStatus('Enter User ID or 10-digit Mobile');
      return;
    }
    if (cleanUid && !isValidUserIdFormat(cleanUid)) {
      setMatchedCustomerId(undefined);
      setLookupError('Only a valid Customer User ID is accepted (letters, numbers, _, ., - only).');
      setLookupLottieState('error');
      setLookupLottieStatus('Invalid Customer User ID');
      return;
    }
    if (cleanMob && cleanMob.length !== 10) {
      setMatchedCustomerId(undefined);
      setLookupError('Please enter a valid 10-digit Mobile Number.');
      setLookupLottieState('error');
      setLookupLottieStatus('Invalid 10-digit Mobile');
      return;
    }
    setLookupLottieState('scan');
    setLookupLottieStatus('Verifying subscriber...');
    const res = lookupCustomerWithFirestore
      ? await lookupCustomerWithFirestore(cleanUid, cleanMob)
      : findCustomerByCredentials(cleanUid, cleanMob, false);
    if (!res.customer) {
      setMatchedCustomerId(undefined);
      setLookupError(
        res.error || 'Please enter your Customer User ID or 10-digit Mobile Number to view account details.'
      );
      setLookupLottieState('error');
      setLookupLottieStatus('Account Not Found');
      return;
    }
    const verifiedCustomer = res.customer;
    setLookupBusy(true);
    setLookupLottieState('success');
    setLookupLottieStatus('Verified! Loading Bills...');
    lottieTimerRef.current = window.setTimeout(() => {
      setLookupBusy(false);
      setLookupLottieState('default');
      setLookupLottieStatus('');
      setMatchedCustomerId(verifiedCustomer.id);
      setRenewalPlanOverride('current');
      onSetRegisteredSession?.(true);
    }, 1500);
  };

  const startEditingProfile = () => {
    if (!matchedCustomer) return;
    setEditName(matchedCustomer.name);
    setEditAddress(matchedCustomer.address);
    setEditMobile(matchedCustomer.mobile);
    setEditEmail(matchedCustomer.email || '');
    setProfileSaveError('');
    setProfileSaveMsg('');
    setProfileEditLottieState('default');
    setProfileEditLottieStatus('');
    setIsEditingProfile(true);
  };

  const handleSaveProfileEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedCustomer || profileEditBusy) return;
    setProfileSaveError('');
    const digits = editMobile.replace(/\D/g, '');
    if (editName.trim().length < 2) {
      setProfileSaveError('Please enter a valid customer full name.');
      setProfileEditLottieState('error');
      setProfileEditLottieStatus('Enter Valid Name');
      return;
    }
    if (digits.length !== 10) {
      setProfileSaveError('Please enter a valid 10-digit mobile number.');
      setProfileEditLottieState('error');
      setProfileEditLottieStatus('Enter 10-digit Mobile');
      return;
    }
    if (editEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editEmail.trim())) {
      setProfileSaveError('Please enter a valid Email Address.');
      setProfileEditLottieState('error');
      setProfileEditLottieStatus('Invalid Email Address');
      return;
    }
    if (editAddress.trim().length < 5) {
      setProfileSaveError('Please enter your complete flat/building address.');
      setProfileEditLottieState('error');
      setProfileEditLottieStatus('Enter Full Address');
      return;
    }
    setProfileEditBusy(true);
    setProfileEditLottieState('success');
    setProfileEditLottieStatus('Verified! Saving Details...');
    lottieTimerRef.current = window.setTimeout(() => {
      setProfileEditBusy(false);
      setProfileEditLottieState('default');
      setProfileEditLottieStatus('');
      const updated = onUpdateCustomerContact(matchedCustomer.id, {
        name: editName.trim(),
        address: editAddress.trim(),
        mobile: digits,
        email: editEmail.trim(),
      });
      if (updated) {
        setLookupMobile(updated.mobile);
        setIsEditingProfile(false);
        setProfileSaveMsg(
          'Customer details & address updated permanently (synced to all bills & invoices).'
        );
      }
    }, 1500);
  };

  const filteredKalyanAreas = KALYAN_EAST_421306_AREAS.filter((loc) => {
    if (!areaFilter.trim()) return true;
    const q = areaFilter.toLowerCase();
    return (
      loc.area.toLowerCase().includes(q) || loc.landmarks.toLowerCase().includes(q)
    );
  });

  const cleanBuildingNameOnly = (rawName: string): string => {
    const trimmed = rawName.trim();
    if (!trimmed) return '';
    const cleaned = trimmed
      .replace(/,\s*(kalyan(\s+east|\s+west)?|dombivli|ulhasnagar|thane|maharashtra|india|\d{6}).*$/i, '')
      .trim();
    return cleaned || trimmed;
  };

  const getBuildingCanonicalArea = (item: GpsBuildingOption) =>
    resolveKalyanAreaFromBuilding(item.area, item.formattedAddress, item.name) || item.area;

  const getAreaInstallEta = (areaName: string): string => {
    const clean = areaName.trim().toLowerCase();
    if (!clean) return 'Same Day / 1 Day';
    const exactStatic = KALYAN_EAST_421306_AREAS.find((z) => z.area.toLowerCase() === clean);
    if (exactStatic) return exactStatic.installEta;
    const partialStatic = KALYAN_EAST_421306_AREAS.find(
      (z) => z.area.toLowerCase().includes(clean) || clean.includes(z.area.toLowerCase().split('&')[0].trim())
    );
    if (partialStatic) return partialStatic.installEta;
    const gpsHit = gpsFetchedAreas.find((g) => g.area.toLowerCase() === clean);
    if (gpsHit?.installEta) return gpsHit.installEta;
    return 'Same Day / 1 Day';
  };

  const mergeGpsAreas = (incoming: GpsAreaSummary[] = [], fallbackBuildings: GpsBuildingOption[] = []) => {
    const countsByArea = new Map<string, GpsAreaSummary>();
    for (const item of incoming) {
      const canonical = resolveKalyanAreaFromBuilding(item.area, '', '') || item.area.trim();
      if (!canonical) continue;
      const prev = countsByArea.get(canonical);
      if (prev) {
        prev.count = Math.max(prev.count, item.count);
        if (!prev.installEta && item.installEta) prev.installEta = item.installEta;
      } else {
        countsByArea.set(canonical, {
          area: canonical,
          count: item.count,
          lat: item.lat,
          lng: item.lng,
          installEta: item.installEta || getAreaInstallEta(canonical),
          officeDistanceKm: item.officeDistanceKm,
        });
      }
    }
    for (const b of fallbackBuildings) {
      const canonical = getBuildingCanonicalArea(b).trim();
      if (!canonical) continue;
      if (!countsByArea.has(canonical)) {
        countsByArea.set(canonical, {
          area: canonical,
          count: 1,
          lat: b.lat,
          lng: b.lng,
          installEta: getAreaInstallEta(canonical),
        });
      }
    }
    if (countsByArea.size === 0) return;
    setGpsFetchedAreas((prev) => {
      const next = new Map<string, GpsAreaSummary>();
      for (const p of prev) {
        next.set(p.area.toLowerCase(), p);
      }
      for (const [area, summary] of countsByArea.entries()) {
        const key = area.toLowerCase();
        const existing = next.get(key);
        if (!existing || summary.count > existing.count) {
          next.set(key, summary);
        }
      }
      return Array.from(next.values()).sort(
        (a, b) => b.count - a.count || a.area.localeCompare(b.area)
      );
    });
  };

  const fetchBuildingsForQuickArea = async (targetArea: string, forceRefresh = false) => {
    const cleanArea = targetArea.trim();
    if (!cleanArea || cleanArea === 'Other Area' || mapsHaltedRef.current) {
      return;
    }
    const cached = areaBuildingsCacheRef.current.get(cleanArea);
    if (cached && !forceRefresh) {
      setAreaQuickBuildings(cached);
      setNearbyListTab('area');
      return;
    }
    latestAreaReqRef.current = cleanArea;
    setAreaQuickBuildingsLoading(true);
    try {
      const resp = await fetch('/api/maps/building-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `${cleanArea} apartment residential building`,
          areaName: cleanArea,
          lat: leadGpsLat,
          lng: leadGpsLng,
        }),
      });
      const payload = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        quotaExceeded?: boolean;
        buildings?: GpsBuildingOption[];
        gpsAreas?: GpsAreaSummary[];
      };
      if (resp.status === 429 || payload.quotaExceeded) {
        mapsHaltedRef.current = true;
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        return;
      }
      if (!resp.ok || !payload.ok || !Array.isArray(payload.buildings)) {
        areaBuildingsCacheRef.current.set(cleanArea, []);
        return;
      }
      const normalized = payload.buildings.map((b) => {
        const resolved = resolveKalyanAreaFromBuilding(b.area, b.formattedAddress, b.name) || b.area;
        return {
          ...b,
          pincode: '421306',
          area: resolved || cleanArea,
        };
      });
      areaBuildingsCacheRef.current.set(cleanArea, normalized);
      if (latestAreaReqRef.current === cleanArea) {
        setAreaQuickBuildings(normalized);
        setNearbyListTab('area');
      }
      mergeGpsAreas(payload.gpsAreas || [], normalized);
    } catch {
      areaBuildingsCacheRef.current.set(cleanArea, []);
    } finally {
      if (latestAreaReqRef.current === cleanArea) {
        setAreaQuickBuildingsLoading(false);
      }
    }
  };

  const handleSelectBookingArea = (nextArea: string, fetchAreaBuildings = true) => {
    setLeadArea(nextArea);
    if (!leadPincode) setLeadPincode('421306');
    setLeadError('');
    const combined = [
      ...buildingSearchResults,
      ...areaQuickBuildings,
      ...gpsNearbyBuildings,
      ...officeGpsBuildings,
    ];
    if (selectedBuilding) {
      const currentBuilding = combined.find((b) => b.name === selectedBuilding);
      if (currentBuilding) {
        const currentBuildingArea = getBuildingCanonicalArea(currentBuilding);
        if (currentBuildingArea && currentBuildingArea !== nextArea) {
          setSelectedBuilding('');
          setGpsDetectedNotice('');
        }
      }
    }
    if (nextArea && nextArea !== 'Other Area') {
      setNearbyListTab('area');
      if (areaBuildingsCacheRef.current.has(nextArea)) {
        setAreaQuickBuildings(areaBuildingsCacheRef.current.get(nextArea) || []);
      } else if (fetchAreaBuildings) {
        void fetchBuildingsForQuickArea(nextArea);
      }
    }
  };

  const applyGpsBuildingSelection = (item: GpsBuildingOption) => {
    const cleanName = cleanBuildingNameOnly(item.name);
    const resolvedArea =
      resolveKalyanAreaFromBuilding(item.area, item.formattedAddress, cleanName) ||
      item.area ||
      leadArea ||
      '';
    setSelectedBuilding(cleanName);
    if (resolvedArea) {
      setLeadArea(resolvedArea);
      setCustomArea('');
    }
    if (item.pincode && /^\d{6}$/.test(item.pincode)) {
      setLeadPincode(item.pincode);
    } else if (!leadPincode) {
      setLeadPincode('421306');
    }
    if (typeof item.lat === 'number' && typeof item.lng === 'number') {
      setLeadGpsLat(item.lat);
      setLeadGpsLng(item.lng);
    }
    const targetAddr =
      item.formattedAddress ||
      `${cleanName}${resolvedArea ? `, ${resolvedArea}` : ''}, Kalyan East ${item.pincode || '421306'}`;
    setLeadAddress((prev) => {
      const trimmed = prev.trim();
      if (!trimmed || trimmed.includes('421306') || trimmed.toLowerCase().includes(cleanName.toLowerCase())) {
        return targetAddr;
      }
      return `${trimmed}, ${targetAddr}`;
    });
    const eta = resolvedArea ? getAreaInstallEta(resolvedArea) : '';
    setGpsDetectedNotice(
      `Building selected: ${cleanName}${resolvedArea ? ` · Area: ${resolvedArea} (Install: ${eta})` : ''}`
    );
    setGpsLookupError('');
    setGpsOutOfServiceError(false);
    setLeadError('');
  };

  const handleToggleOptionalBuilding = (item: GpsBuildingOption) => {
    const cleanName = cleanBuildingNameOnly(item.name);
    if (!cleanName) {
      setSelectedBuilding('');
      return;
    }
    if (selectedBuilding === cleanName) {
      setSelectedBuilding('');
      return;
    }
    applyGpsBuildingSelection({ ...item, name: cleanName });
  };

  const getOrCreatePlaceSessionToken = () => {
    if (!placeSessionTokenRef.current) {
      placeSessionTokenRef.current =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    return placeSessionTokenRef.current;
  };

  const runGpsLookupAtCoords = async (lat: number, lng: number) => {
    const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
    type GpsLookupPayload = {
      ok?: boolean;
      outOfServiceArea?: boolean;
      quotaExceeded?: boolean;
      error?: string;
      buildingName?: string;
      area?: string;
      detectedArea?: string;
      city?: string;
      installEta?: string;
      pincode?: string;
      formattedAddress?: string;
      lat?: number;
      lng?: number;
      nearbyBuildings?: GpsBuildingOption[];
      gpsAreas?: GpsAreaSummary[];
    };
    try {
      let payload = gpsLookupCacheRef.current.get(cacheKey) as GpsLookupPayload | undefined;
      let respStatus = 200;

      if (!payload) {
        const resp = await fetch(
          `/api/maps/gps-building-lookup?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
        );
        respStatus = resp.status;
        const freshPayload = (await resp.json().catch(() => ({}))) as GpsLookupPayload;
        payload = freshPayload;
        if (resp.ok && (freshPayload.ok || freshPayload.outOfServiceArea)) {
          gpsLookupCacheRef.current.set(cacheKey, freshPayload as Record<string, unknown>);
        }
      }

      if (respStatus === 429 || payload?.quotaExceeded) {
        mapsHaltedRef.current = true;
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setGpsOutOfServiceError(false);
        setGpsLookupError('Google Maps quota reached. Please type your building and address manually.');
        return;
      }
      if (respStatus === 403 || respStatus === 400) {
        mapsHaltedRef.current = true;
        setGpsOutOfServiceError(false);
        setGpsLookupError(payload?.error || 'GPS lookup unavailable right now.');
        return;
      }
      if (!payload?.ok || payload.outOfServiceArea) {
        setGpsOutOfServiceError(true);
        setGpsDetectedNotice('');
        const detectedPin = (payload?.pincode || '').replace(/\D/g, '').slice(0, 6);
        const detectedAreaLabel =
          (payload?.detectedArea || payload?.area || payload?.city || '').trim() ||
          (detectedPin ? getKnownPinLabel(detectedPin) : '');
        if (detectedPin && detectedPin !== '421306') {
          setLeadPincode(detectedPin);
        }
        const resolvedMsg =
          payload?.error ||
          (detectedAreaLabel && detectedPin
            ? `${detectedAreaLabel} (PIN ${detectedPin}) — Service available only in 421306 Kalyan East.`
            : detectedAreaLabel
              ? `${detectedAreaLabel} — Service available only in 421306 Kalyan East.`
              : detectedPin
                ? `PIN ${detectedPin} — Service available only in 421306 Kalyan East.`
                : 'Outside Service Area — Service available only in 421306 Kalyan East.');
        setGpsLookupError(resolvedMsg);
        logActivity({
          category: 'gps',
          level: 'warning',
          eventType: 'gps_outside_service_area',
          title: `GPS Outside 421306: ${detectedAreaLabel || detectedPin || 'Other Area'}`,
          message: resolvedMsg,
          locationArea: detectedAreaLabel || 'Outside 421306',
          pincode: detectedPin || undefined,
          failureReason: 'Outside 421306 Kalyan East service area',
          errorCode: 'OUTSIDE_421306',
          metadata: { lat, lng },
        });
        if (detectedPin && detectedPin !== '421306' && !detectedAreaLabel) {
          void lookupPincodeLocationName(detectedPin).then((pinAreaName) => {
            if (pinAreaName) {
              setGpsLookupError(
                `${pinAreaName} (PIN ${detectedPin}) — Service available only in 421306 Kalyan East.`
              );
            }
          });
        }
        return;
      }

      setGpsOutOfServiceError(false);
      const finalLat = payload.lat ?? lat;
      const finalLng = payload.lng ?? lng;
      setLeadGpsLat(finalLat);
      setLeadGpsLng(finalLng);
      const cleanDetectedBuilding = cleanBuildingNameOnly(payload.buildingName || '');
      const resolvedGpsArea =
        resolveKalyanAreaFromBuilding(
          payload.area || '',
          payload.formattedAddress || '',
          cleanDetectedBuilding
        ) ||
        payload.area ||
        '';
      if (cleanDetectedBuilding) {
        setSelectedBuilding(cleanDetectedBuilding);
      }
      if (resolvedGpsArea) {
        setLeadArea(resolvedGpsArea);
        setCustomArea('');
      }
      setActivityLoggerGpsLocation({
        latitude: finalLat,
        longitude: finalLng,
        source: 'gps',
        area: cleanDetectedBuilding
          ? `${cleanDetectedBuilding}, ${resolvedGpsArea || 'Kalyan East'}`
          : resolvedGpsArea || 'Kalyan East',
        city: 'Kalyan East',
        pincode: payload.pincode || '421306',
        formattedAddress: payload.formattedAddress,
      });
      logActivity({
        category: 'gps',
        level: 'success',
        eventType: 'gps_detected_421306',
        title: `GPS Detected (421306): ${cleanDetectedBuilding || resolvedGpsArea || 'Kalyan East'}`,
        message: `GPS matched serviceable area in 421306 Kalyan East (${cleanDetectedBuilding || 'Area'} · ${resolvedGpsArea || 'Kalyan East'}).`,
        locationArea: cleanDetectedBuilding
          ? `${cleanDetectedBuilding}, ${resolvedGpsArea || 'Kalyan East'}`
          : resolvedGpsArea || 'Kalyan East',
        cityRegion: 'Kalyan East',
        pincode: payload.pincode || '421306',
        latitude: finalLat,
        longitude: finalLng,
        locationSource: 'gps',
        metadata: { lat: finalLat, lng: finalLng },
      });
      if (payload.pincode && /^\d{6}$/.test(payload.pincode)) {
        setLeadPincode(payload.pincode);
      } else {
        setLeadPincode('421306');
      }
      if (payload.formattedAddress) {
        const addr = payload.formattedAddress;
        setLeadAddress((prev) => {
          const trimmed = prev.trim();
          if (!trimmed || trimmed.includes('421306')) {
            return addr;
          }
          return `${trimmed}, ${addr}`;
        });
      }
      let loadedNearbyCount = 0;
      if (Array.isArray(payload.nearbyBuildings)) {
        const pin421306Buildings = payload.nearbyBuildings
          .filter(
            (b) => !b.pincode || b.pincode === '421306' || /\b421306\b/.test(b.formattedAddress || '')
          )
          .map((b) => {
            const cleanName = cleanBuildingNameOnly(b.name);
            return {
              ...b,
              name: cleanName,
              pincode: '421306',
              area:
                resolveKalyanAreaFromBuilding(b.area, b.formattedAddress, cleanName) ||
                b.area ||
                resolvedGpsArea,
            };
          })
          .filter((b) => Boolean(b.name));
        loadedNearbyCount = pin421306Buildings.length;
        setGpsNearbyBuildings(pin421306Buildings);
        if (pin421306Buildings.length > 0) {
          setNearbyListTab('gps');
        }
        mergeGpsAreas(payload.gpsAreas || [], pin421306Buildings);
      }
      const etaLabel =
        payload.installEta || (resolvedGpsArea ? getAreaInstallEta(resolvedGpsArea) : '');
      setGpsDetectedNotice(
        `Current GPS Location Loaded (PIN 421306)${cleanDetectedBuilding ? ` · Building: ${cleanDetectedBuilding}` : ''}${resolvedGpsArea ? ` · Area: ${resolvedGpsArea} (Install: ${etaLabel})` : ''}${loadedNearbyCount > 0 ? ` · ${loadedNearbyCount} nearby buildings shown below` : ''}`
      );
      setLeadError('');
    } catch {
      setGpsOutOfServiceError(false);
      setGpsLookupError('Unable to reach GPS lookup service. Please try again or tap "Near OneClick Office (421306)" below.');
    } finally {
      setGpsLookupBusy(false);
    }
  };

  const handleDetectMyGpsLocation = async () => {
    setGpsLookupError('');
    setGpsOutOfServiceError(false);
    setGpsDetectedNotice('');
    setGpsLookupBusy(true);
    try {
      const loc = await detectUserLocationWithNominatim();
      if (loc.status !== 'gps_active') {
        setGpsLookupError(
          loc.errorMessage ||
            'Could not detect GPS location right now. You can type your Building / Society name manually below.'
        );
        return;
      }

      if (typeof loc.latitude === 'number') setLeadGpsLat(loc.latitude);
      if (typeof loc.longitude === 'number') setLeadGpsLng(loc.longitude);

      const detectedBuilding = cleanBuildingNameOnly(loc.buildingName || loc.locationLabel || '');
      const resolvedArea =
        resolveKalyanAreaFromBuilding(
          loc.area || '',
          loc.formattedAddress || '',
          detectedBuilding
        ) ||
        loc.area ||
        '';

      if (detectedBuilding) {
        setSelectedBuilding(detectedBuilding);
      }
      if (resolvedArea) {
        setLeadArea(resolvedArea);
        setCustomArea('');
      }
      if (loc.pincode && /^\d{6}$/.test(loc.pincode)) {
        setLeadPincode(loc.pincode);
      } else {
        setLeadPincode('421306');
      }
      if (loc.formattedAddress || loc.locationLabel) {
        const addr = loc.formattedAddress || loc.locationLabel || '';
        setLeadAddress((prev) => (prev.trim() ? prev : addr));
      }

      setGpsDetectedNotice(
        `GPS auto-filled: ${loc.locationLabel || detectedBuilding || 'Kalyan East'} (edit manually anytime)`
      );
      setLeadError('');
    } catch {
      setGpsLookupError(
        'Could not detect GPS location right now. You can type your Building / Society name manually below.'
      );
    } finally {
      setGpsLookupBusy(false);
    }
  };

  const handleLoadOfficeNearbyGps = async (selectOfficeContext = false) => {
    if (mapsHaltedRef.current || officeGpsLoading) return;
    setOfficeGpsError('');
    if (selectOfficeContext) {
      setGpsLookupError('');
      setGpsOutOfServiceError(false);
      setLeadPincode('421306');
    }
    setOfficeGpsLoading(true);
    try {
      const resp = await fetch('/api/maps/nearby-office-buildings');
      const payload = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        quotaExceeded?: boolean;
        error?: string;
        officeLat?: number;
        officeLng?: number;
        buildings?: GpsBuildingOption[];
        gpsAreas?: GpsAreaSummary[];
      };
      if (resp.status === 429 || payload.quotaExceeded) {
        mapsHaltedRef.current = true;
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setOfficeGpsError('Google Maps quota reached. Please type your building manually.');
        return;
      }
      if (resp.status === 403 || resp.status === 400) {
        mapsHaltedRef.current = true;
        setOfficeGpsError(payload.error || 'Unable to load nearby buildings via GPS.');
        return;
      }
      if (!payload.ok || !Array.isArray(payload.buildings)) {
        setOfficeGpsError(payload.error || 'No nearby buildings returned.');
        return;
      }
      const normalized = payload.buildings.map((b) => {
        const cleanName = cleanBuildingNameOnly(b.name);
        return {
          ...b,
          name: cleanName,
          pincode: '421306',
          area: resolveKalyanAreaFromBuilding(b.area, b.formattedAddress, cleanName) || b.area,
        };
      });
      setOfficeGpsBuildings(normalized);
      mergeGpsAreas(payload.gpsAreas || [], normalized);
      if (selectOfficeContext) {
        setNearbyListTab('office');
        setLeadPincode('421306');
        if (typeof payload.officeLat === 'number' && typeof payload.officeLng === 'number') {
          setLeadGpsLat(payload.officeLat);
          setLeadGpsLng(payload.officeLng);
        }
        if (!leadArea) {
          setLeadArea('Hanuman Nagar');
        }
        setGpsDetectedNotice(
          `Loaded ${normalized.length} buildings near OneClick Office (Hanuman Nagar · PIN 421306). Tap any building below to auto-fill.`
        );
      }
    } catch {
      setOfficeGpsError('Unable to load nearby buildings right now.');
    } finally {
      setOfficeGpsLoading(false);
    }
  };

  useEffect(() => {
    if (
      activeView === 'book' &&
      !autoLoaded421306GpsRef.current &&
      officeGpsBuildings.length === 0 &&
      !mapsHaltedRef.current
    ) {
      autoLoaded421306GpsRef.current = true;
      void handleLoadOfficeNearbyGps();
    }
  }, [activeView]);

  const applyOutsideDetectionAlert = (
    hit: { pincode: string; areaLabel: string },
    updatePinField = true
  ) => {
    setBuildingSearchResults([]);
    setPlaceSuggestions([]);
    setGpsOutOfServiceError(true);
    setGpsDetectedNotice('');
    if (updatePinField && /^\d{6}$/.test(hit.pincode) && hit.pincode !== '421306') {
      setLeadPincode(hit.pincode);
    }
    const isGenericPinLabel = /^pin\s+\d{6}(\s+area)?$/i.test(hit.areaLabel.trim());
    const knownLabel = isGenericPinLabel ? getKnownPinLabel(hit.pincode) : hit.areaLabel;
    setGpsLookupError(formatNotAvailablePinMessage(hit.pincode, knownLabel));
    if (isGenericPinLabel && !knownLabel && /^\d{6}$/.test(hit.pincode) && hit.pincode !== '421306') {
      void lookupPincodeLocationName(hit.pincode).then((resolved) => {
        if (resolved) {
          setGpsLookupError(formatNotAvailablePinMessage(hit.pincode, resolved));
        }
      });
    }
  };

  useEffect(() => {
    const query = placeSearchQuery.trim();
    if (query.length < 3) {
      setPlaceSuggestions([]);
      setPlaceSearchBusy(false);
      return;
    }

    // 1. Instant client-side check for outside 421306 building/locality/PIN
    const outsideHit = detectOutside421306Location(query);
    if (outsideHit) {
      setPlaceSearchBusy(false);
      applyOutsideDetectionAlert(outsideHit, true);
      return;
    }

    if (mapsHaltedRef.current || failedPlaceQueryRef.current === query) {
      return;
    }
    const timer = window.setTimeout(async () => {
      setPlaceSearchBusy(true);
      try {
        const resp = await fetch('/api/maps/places-autocomplete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: query,
            sessionToken: getOrCreatePlaceSessionToken(),
            lat: leadGpsLat,
            lng: leadGpsLng,
          }),
        });
        const payload = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          outOfServiceArea?: boolean;
          pincode?: string;
          detectedArea?: string;
          quotaExceeded?: boolean;
          error?: string;
          suggestions?: GpsPlaceSuggestion[];
        };
        if (resp.status === 429 || payload.quotaExceeded) {
          mapsHaltedRef.current = true;
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setPlaceSuggestions([]);
          setGpsLookupError('Google Maps quota reached. Please type your building manually.');
          return;
        }
        if (payload.outOfServiceArea) {
          setPlaceSuggestions([]);
          setBuildingSearchResults([]);
          setGpsOutOfServiceError(true);
          setGpsDetectedNotice('');
          if (payload.pincode && /^\d{6}$/.test(payload.pincode) && payload.pincode !== '421306') {
            setLeadPincode(payload.pincode);
          }
          setGpsLookupError(
            payload.error ||
              `Service not available${
                payload.detectedArea ? ` in ${payload.detectedArea}` : ''
              }${
                payload.pincode ? ` (Detected PIN: ${payload.pincode})` : ''
              }. Only available in 421306 PIN code.`
          );
          return;
        }
        if (resp.status === 403 || resp.status === 400 || !payload.ok) {
          failedPlaceQueryRef.current = query;
          setPlaceSuggestions([]);
          return;
        }
        const suggestions = Array.isArray(payload.suggestions) ? payload.suggestions : [];
        setPlaceSuggestions(suggestions);

        // If autocomplete returned 0 suggestions in 421306, automatically verify via building-search to detect if the building is outside 421306
        if (suggestions.length === 0 && query.length >= 4 && !mapsHaltedRef.current) {
          const bResp = await fetch('/api/maps/building-search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              query,
              lat: leadGpsLat,
              lng: leadGpsLng,
            }),
          });
          const bPayload = (await bResp.json().catch(() => ({}))) as {
            ok?: boolean;
            outOfServiceArea?: boolean;
            pincode?: string;
            detectedArea?: string;
            error?: string;
          };
          if (bPayload.outOfServiceArea) {
            setPlaceSuggestions([]);
            setBuildingSearchResults([]);
            setGpsOutOfServiceError(true);
            setGpsDetectedNotice('');
            if (bPayload.pincode && /^\d{6}$/.test(bPayload.pincode) && bPayload.pincode !== '421306') {
              setLeadPincode(bPayload.pincode);
            }
            setGpsLookupError(
              bPayload.error ||
                `Service not available${
                  bPayload.detectedArea ? ` in ${bPayload.detectedArea}` : ''
                }${
                  bPayload.pincode ? ` (Detected PIN: ${bPayload.pincode})` : ''
                }. Only available in 421306 PIN code.`
            );
          }
        }
      } catch {
        failedPlaceQueryRef.current = query;
        setPlaceSuggestions([]);
      } finally {
        setPlaceSearchBusy(false);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [placeSearchQuery, leadGpsLat, leadGpsLng]);

  // Also automatically verify manual building input (#book-building-manual) when customer types a building/area name
  useEffect(() => {
    const manualText = selectedBuilding.trim();
    if (manualText.length < 3) return;

    const outsideHit = detectOutside421306Location(manualText);
    if (outsideHit) {
      applyOutsideDetectionAlert(outsideHit, true);
      return;
    }

    // Skip network check if it already matches a known 421306 building
    const isKnown421306 = [
      ...gpsNearbyBuildings,
      ...buildingSearchResults,
      ...areaQuickBuildings,
      ...officeGpsBuildings,
    ].some((b) => b.name.toLowerCase() === manualText.toLowerCase());
    if (isKnown421306 || mapsHaltedRef.current || manualText.length < 4) return;

    const timer = window.setTimeout(async () => {
      try {
        const resp = await fetch('/api/maps/building-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: manualText,
            lat: leadGpsLat,
            lng: leadGpsLng,
          }),
        });
        const payload = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          outOfServiceArea?: boolean;
          pincode?: string;
          detectedArea?: string;
          error?: string;
        };
        if (payload.outOfServiceArea) {
          setGpsOutOfServiceError(true);
          setGpsDetectedNotice('');
          if (payload.pincode && /^\d{6}$/.test(payload.pincode) && payload.pincode !== '421306') {
            setLeadPincode(payload.pincode);
          }
          setGpsLookupError(
            payload.error ||
              `Service not available${
                payload.detectedArea ? ` in ${payload.detectedArea}` : ''
              }${
                payload.pincode ? ` (Detected PIN: ${payload.pincode})` : ''
              }. Only available in 421306 PIN code.`
          );
        }
      } catch {
        // Ignore transient network errors for manual typing
      }
    }, 550);
    return () => window.clearTimeout(timer);
  }, [selectedBuilding]);

  const handleSearchBuildingByName = async (overrideQuery?: string) => {
    const query = (overrideQuery !== undefined ? overrideQuery : placeSearchQuery).trim();
    if (query.length < 2) {
      setGpsOutOfServiceError(false);
      setGpsLookupError('Please enter at least 2 letters of the building or society name.');
      return;
    }

    const instantOutside = detectOutside421306Location(query);
    if (instantOutside) {
      applyOutsideDetectionAlert(instantOutside, true);
      return;
    }

    if (mapsHaltedRef.current || buildingNameSearchBusy) return;
    setGpsLookupError('');
    setGpsOutOfServiceError(false);
    setOfficeGpsError('');
    setBuildingNameSearchBusy(true);
    try {
      const resp = await fetch('/api/maps/building-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query,
          lat: leadGpsLat,
          lng: leadGpsLng,
        }),
      });
      const payload = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        outOfServiceArea?: boolean;
        pincode?: string;
        detectedArea?: string;
        quotaExceeded?: boolean;
        error?: string;
        buildings?: GpsBuildingOption[];
        gpsAreas?: GpsAreaSummary[];
      };
      if (resp.status === 429 || payload.quotaExceeded) {
        mapsHaltedRef.current = true;
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setGpsOutOfServiceError(false);
        setGpsLookupError('Google Maps quota reached. Please type your building manually.');
        return;
      }
      if (resp.status === 403 || resp.status === 400) {
        mapsHaltedRef.current = true;
        setGpsOutOfServiceError(false);
        setGpsLookupError(payload.error || 'Building name search unavailable right now.');
        return;
      }
      if (payload.outOfServiceArea) {
        setBuildingSearchResults([]);
        setPlaceSuggestions([]);
        setGpsOutOfServiceError(true);
        setGpsDetectedNotice('');
        if (payload.pincode && /^\d{6}$/.test(payload.pincode) && payload.pincode !== '421306') {
          setLeadPincode(payload.pincode);
        }
        setGpsLookupError(
          payload.error ||
            `Service not available${
              payload.detectedArea ? ` in ${payload.detectedArea}` : ''
            }${
              payload.pincode ? ` (Detected PIN: ${payload.pincode})` : ''
            }. Only available in 421306 PIN code.`
        );
        return;
      }
      if (!payload.ok || !Array.isArray(payload.buildings)) {
        setGpsOutOfServiceError(false);
        setGpsLookupError(payload.error || 'No matching buildings found in PIN 421306.');
        return;
      }
      const pin421306Matches = payload.buildings
        .filter((b) => b.pincode === '421306' || /\b421306\b/.test(b.formattedAddress || ''))
        .map((b) => {
          const cleanName = cleanBuildingNameOnly(b.name);
          return {
            ...b,
            name: cleanName,
            pincode: '421306',
            area: resolveKalyanAreaFromBuilding(b.area, b.formattedAddress, cleanName) || b.area,
          };
        });
      setBuildingSearchResults(pin421306Matches);
      if (pin421306Matches.length > 0) {
        setNearbyListTab('search');
      }
      mergeGpsAreas(payload.gpsAreas || [], pin421306Matches);
      setPlaceSuggestions([]);
      if (pin421306Matches.length > 0 && leadPincode !== '421306') {
        setLeadPincode('421306');
      }
      if (pin421306Matches.length === 0) {
        setGpsOutOfServiceError(false);
        setGpsLookupError(
          `No building matched "${query}" in GPS. Type it directly in "Type Building / Chawl Name Manually" below or click "Use '${query}' as Building".`
        );
      }
    } catch {
      setGpsOutOfServiceError(false);
      setGpsLookupError('Unable to reach building name search service right now.');
    } finally {
      setBuildingNameSearchBusy(false);
    }
  };

  const isPin421306Item = (b: GpsBuildingOption) =>
    b.pincode === '421306' || /\b421306\b/.test(b.formattedAddress || '');

  const normalizedBuildingFilter = placeSearchQuery.trim().toLowerCase();
  const matchesBuildingFilter = (b: GpsBuildingOption) => {
    if (!isPin421306Item(b)) return false;
    if (!normalizedBuildingFilter) return true;
    return (
      b.name.toLowerCase().includes(normalizedBuildingFilter) ||
      b.area.toLowerCase().includes(normalizedBuildingFilter) ||
      b.formattedAddress.toLowerCase().includes(normalizedBuildingFilter)
    );
  };
  const allLoaded421306Buildings: GpsBuildingOption[] = [];
  {
    const gpsOrderMap = new Map<string, number>();
    gpsNearbyBuildings.forEach((b, idx) => {
      const k = (b.placeId || b.name).toLowerCase();
      if (k && !gpsOrderMap.has(k)) gpsOrderMap.set(k, idx);
    });
    const seenKeys = new Set<string>();
    for (const item of [
      ...gpsNearbyBuildings,
      ...buildingSearchResults,
      ...areaQuickBuildings,
      ...officeGpsBuildings,
    ]) {
      if (!isPin421306Item(item)) continue;
      const k = (item.placeId || item.name).toLowerCase();
      if (!k || seenKeys.has(k)) continue;
      seenKeys.add(k);
      const canonical = getBuildingCanonicalArea(item);
      allLoaded421306Buildings.push(canonical && canonical !== item.area ? { ...item, area: canonical } : item);
    }
    allLoaded421306Buildings.sort((a, b) => {
      const aGpsIdx = gpsOrderMap.get((a.placeId || a.name).toLowerCase());
      const bGpsIdx = gpsOrderMap.get((b.placeId || b.name).toLowerCase());
      // Keep ALL current GPS nearby buildings at the top in exact nearest-first order
      if (aGpsIdx !== undefined && bGpsIdx !== undefined) return aGpsIdx - bGpsIdx;
      if (aGpsIdx !== undefined) return -1;
      if (bGpsIdx !== undefined) return 1;
      if (leadArea && leadArea !== 'Other Area') {
        const aMatch = getBuildingCanonicalArea(a).toLowerCase() === leadArea.toLowerCase() ? 0 : 1;
        const bMatch = getBuildingCanonicalArea(b).toLowerCase() === leadArea.toLowerCase() ? 0 : 1;
        if (aMatch !== bMatch) return aMatch - bMatch;
      }
      return a.name.localeCompare(b.name);
    });
  }
  const selectedAreaBuildingCount =
    leadArea && leadArea !== 'Other Area'
      ? allLoaded421306Buildings.filter(
          (b) => getBuildingCanonicalArea(b).toLowerCase() === leadArea.toLowerCase()
        ).length
      : 0;

  // Merge static PIN 421306 coverage areas with live GPS-detected areas & counts so every GPS building matches cleanly
  const mergedQuickAreaOptions: Array<{
    area: string;
    installEta: string;
    gpsCount: number;
    isGpsOnly?: boolean;
  }> = (() => {
    const buildingCounts = new Map<string, number>();
    for (const b of allLoaded421306Buildings) {
      const canonical = getBuildingCanonicalArea(b).trim();
      if (!canonical) continue;
      buildingCounts.set(canonical.toLowerCase(), (buildingCounts.get(canonical.toLowerCase()) || 0) + 1);
    }
    for (const g of gpsFetchedAreas) {
      const key = g.area.toLowerCase();
      buildingCounts.set(key, Math.max(buildingCounts.get(key) || 0, g.count));
    }

    const base = KALYAN_EAST_421306_AREAS.map((loc) => ({
      area: loc.area,
      installEta: loc.installEta,
      gpsCount: buildingCounts.get(loc.area.toLowerCase()) || 0,
    }));

    const baseKeys = new Set(base.map((x) => x.area.toLowerCase()));
    const extras: Array<{ area: string; installEta: string; gpsCount: number; isGpsOnly?: boolean }> = [];
    for (const [key, count] of buildingCounts.entries()) {
      if (baseKeys.has(key)) continue;
      const gpsMatch = gpsFetchedAreas.find((g) => g.area.toLowerCase() === key);
      const label =
        gpsMatch?.area ||
        allLoaded421306Buildings.find((b) => getBuildingCanonicalArea(b).toLowerCase() === key)?.area;
      if (label && label !== 'Other Area') {
        baseKeys.add(key);
        extras.push({
          area: label,
          installEta: gpsMatch?.installEta || getAreaInstallEta(label),
          gpsCount: count,
          isGpsOnly: true,
        });
      }
    }
    if (leadArea && leadArea !== 'Other Area' && !baseKeys.has(leadArea.toLowerCase())) {
      extras.push({
        area: leadArea,
        installEta: getAreaInstallEta(leadArea),
        gpsCount: 1,
        isGpsOnly: true,
      });
    }
    return [...base, ...extras];
  })();

  const handleSelectPlaceSuggestion = async (suggestion: GpsPlaceSuggestion) => {
    if (mapsHaltedRef.current) return;
    setPlaceDetailsBusy(true);
    setGpsLookupError('');
    try {
      const token = placeSessionTokenRef.current;
      placeSessionTokenRef.current = '';
      const resp = await fetch(
        `/api/maps/place-details?placeId=${encodeURIComponent(suggestion.placeId)}${
          token ? `&sessionToken=${encodeURIComponent(token)}` : ''
        }`
      );
      const payload = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        outOfServiceArea?: boolean;
        quotaExceeded?: boolean;
        error?: string;
        placeId?: string;
        buildingName?: string;
        area?: string;
        pincode?: string;
        formattedAddress?: string;
        lat?: number;
        lng?: number;
      };
      if (resp.status === 429 || payload.quotaExceeded) {
        mapsHaltedRef.current = true;
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setGpsOutOfServiceError(false);
        setGpsLookupError('Google Maps quota reached. Please type your building manually.');
        return;
      }
      if (resp.status === 403 || resp.status === 400 || !payload.ok || payload.outOfServiceArea) {
        setGpsOutOfServiceError(Boolean(payload.outOfServiceArea));
        if (payload.outOfServiceArea && payload.pincode && /^\d{6}$/.test(payload.pincode) && payload.pincode !== '421306') {
          setLeadPincode(payload.pincode);
        }
        setGpsLookupError(payload.error || 'Unable to fetch selected building details.');
        setPlaceSuggestions([]);
        return;
      }
      const chosenRawName = cleanBuildingNameOnly(payload.buildingName || suggestion.mainText);
      const chosenAddr = payload.formattedAddress || suggestion.fullText;
      const chosenArea =
        resolveKalyanAreaFromBuilding(payload.area || '', chosenAddr, chosenRawName) ||
        payload.area ||
        '';
      const chosen: GpsBuildingOption = {
        placeId: payload.placeId || suggestion.placeId,
        name: chosenRawName,
        area: chosenArea,
        pincode: payload.pincode || '',
        formattedAddress: chosenAddr,
        lat: payload.lat,
        lng: payload.lng,
        distanceKm: suggestion.distanceKm,
      };
      applyGpsBuildingSelection(chosen);
      mergeGpsAreas([], [chosen]);
      setGpsNearbyBuildings((prev) =>
        prev.some((b) => b.placeId === chosen.placeId) ? prev : [chosen, ...prev]
      );
      setPlaceSuggestions([]);
      setPlaceSearchQuery(chosen.name);
    } catch {
      setGpsLookupError('Unable to fetch building details right now.');
    } finally {
      setPlaceDetailsBusy(false);
    }
  };

  const handlePlanSelectForConnection = (planId: string, cycle: BillingCycle = billingCycle) => {
    const planObj = broadbandPlans.find((p) => p.id === planId);
    const rateObj = planObj?.tenureRates.find((r) => r.cycle === cycle) || planObj?.tenureRates[0];
    const planLabel = planObj
      ? `${planObj.speedMbps} Mbps (${rateObj?.label || cycle})`
      : planId;
    if (loggedInCustomer || isRegisteredSession) {
      openPlanRenewPopup({
        preselectedOptionKey: buildPlanOptionKey(planId, cycle),
        sourceLabel: `Plan Renew: ${planLabel}`,
        planName: planLabel,
        paymentAmount: rateObj?.totalPrice,
      });
      return;
    }
    openBooking300Popup({
      sourceLabel: `Book Plan @ ₹300: ${planLabel}`,
      planName: planLabel,
    });
  };

  const startBookingPaytmSession = async (
    activeCustomer?: CustomerAccount,
    activeTokenOverride?: string
  ) => {
    const effectiveToken = activeTokenOverride || authToken || bookingPaytmToken;
    setBookingPaytmLoading(true);
    setBookingPaytmError('');
    setBookingPaytmVerifyError('');
    setBookingPaytmOpened(false);
    setBookingPaytmRef('');
    setBookingPaytmStatusNotice('');

    if (!effectiveToken) {
      setBookingPaytmLoading(false);
      setBookingPaytmError('Sign in to initiate a verified Paytm ₹300 booking payment.');
      return;
    }

    const res = await createPaytmPaymentSession(
      {
        paymentType: 'connection_booking',
        amount: COMPANY_INFO.bookingFeeAmount,
        planName: getBookingPlanLabel(),
        customerId: activeCustomer?.id || loggedInCustomer?.id,
        customerUserId: activeCustomer?.userId || loggedInCustomer?.userId,
        customerName: leadName.trim() || activeCustomer?.name || loggedInCustomer?.name || 'New Subscriber',
        customerMobile: (leadMobile || activeCustomer?.mobile || loggedInCustomer?.mobile || '').replace(/\D/g, ''),
        source: 'New Connection Booking',
      },
      effectiveToken
    );

    setBookingPaytmLoading(false);
    if (!res.ok || !res.session) {
      setBookingPaytmSession(null);
      setBookingPaytmError(
        res.error || 'Could not initialize Paytm ₹300 booking session. Please retry.'
      );
      return;
    }

    setBookingPaytmToken(effectiveToken);
    setBookingPaytmSession(res.session);
  };

  const saveBookingLeadIfDetailsFilled = () => {
    const cleanMobile = leadMobile.replace(/\D/g, '');
    const effectiveArea = leadArea === 'Other Area' ? customArea.trim() : leadArea.trim();
    if (
      leadName.trim().length >= 2 &&
      /^[6-9]\d{9}$/.test(cleanMobile) &&
      leadAddress.trim().length >= 4 &&
      (!leadPincode.trim() || leadPincode.trim() === '421306')
    ) {
      try {
        const booking = onSubmitConnectionRequest({
          ...buildBookingPayloadBase(),
          area: effectiveArea || 'Kalyan East',
          paymentMethod: 'Paytm',
          bankOrGatewayName: 'Paytm ₹300 Direct Link',
        });
        setConfirmedBooking(booking);
      } catch {
        // Never block direct Paytm redirect if local save fails
      }
    }
  };

  const handleProceedToBookingFee = (e: React.FormEvent) => {
    e.preventDefault();
    if (bookingSubmitting) return;
    setLeadError('');
    const cleanMobile = leadMobile.replace(/\D/g, '');
    const cleanWhatsapp = leadWhatsapp.replace(/\D/g, '');
    const cleanEmail = leadEmail.trim();
    const cleanPin = leadPincode.replace(/\D/g, '');
    const effectiveArea =
      (leadArea === 'Other Area' ? customArea.trim() : leadArea.trim()) ||
      leadAddress.trim() ||
      selectedBuilding.trim();

    if (leadName.trim().length < 2) {
      setLeadError('Please enter your Full Name.');
      setBookingLottieState('error');
      setBookingLottieStatus('Enter Full Name');
      return;
    }
    if (cleanMobile.length !== 10) {
      setLeadError('Please enter a valid 10-digit Mobile Number.');
      setBookingLottieState('error');
      setBookingLottieStatus('Enter 10-digit Mobile');
      return;
    }
    if (cleanWhatsapp && cleanWhatsapp.length !== 10) {
      setLeadError('Please enter a valid 10-digit WhatsApp Number.');
      setBookingLottieState('error');
      setBookingLottieStatus('Invalid 10-digit WhatsApp');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLeadError('Please enter a valid Email Address.');
      setBookingLottieState('error');
      setBookingLottieStatus('Invalid Email Address');
      return;
    }
    if (leadAddress.trim().length < 4 && selectedBuilding.trim().length < 2) {
      setLeadError('Please enter your Building / Flat Address.');
      setBookingLottieState('error');
      setBookingLottieStatus('Enter Installation Address');
      return;
    }
    if (cleanPin && cleanPin !== '421306') {
      setLeadError('New Fiber Installation is available only in PIN 421306 (Kalyan East).');
      setBookingLottieState('error');
      setBookingLottieStatus('Only PIN 421306 Supported');
      return;
    }

    const planLabel = getBookingPlanLabel();
    setBookingSubmitting(true);
    setBookingLottieState('success');
    setBookingLottieStatus('Verified! Opening ₹300 Checkout...');
    lottieTimerRef.current = window.setTimeout(() => {
      setBookingSubmitting(false);
      setBookingLottieState('default');
      setBookingLottieStatus('');
      saveBookingLeadIfDetailsFilled();
      logActivity({
        category: 'booking',
        level: 'info',
        eventType: 'booking_form_proceed_to_pay',
        title: `Booking Form Proceed to Pay: ${leadName.trim() || 'Visitor'} (${cleanMobile || 'Incomplete'})`,
        message: `${leadName.trim() || 'Visitor'} (${cleanMobile || 'No Mobile'}) proceeded to ₹300 payment for ${planLabel} in ${effectiveArea || 'Kalyan East'}.`,
        customerName: leadName.trim() || undefined,
        customerMobile: cleanMobile || undefined,
        locationArea: effectiveArea || undefined,
        planName: planLabel,
        paymentAmount: 300,
        paymentStatus: 'started',
        paymentMethod: 'Paytm Link',
        page: 'Full Booking Form',
        metadata: {
          fullName: leadName.trim(),
          mobile: cleanMobile,
          whatsapp: cleanWhatsapp,
          email: cleanEmail,
          area: leadArea,
          customArea: customArea.trim(),
          building: selectedBuilding.trim(),
          address: leadAddress.trim(),
          pincode: leadPincode.trim() || '421306',
          planName: planLabel,
          amount: 300,
        },
      });

      openBooking300Popup({
        prefillArea: [selectedBuilding.trim(), leadAddress.trim(), effectiveArea]
          .filter(Boolean)
          .join(', ') || undefined,
        sourceLabel: 'New Connection Booking Form',
        planName: planLabel,
      });
    }, 1500);
  };

  const getBookingPlanLabel = () =>
    selectedIptvPack
      ? `${selectedPlan.name} (${selectedTenureRate.label}) + ${selectedIptvPack.name}`
      : `${selectedPlan.name} (${selectedTenureRate.label})`;

  const buildBookingPayloadBase = () => {
    const rawArea = leadArea === 'Other Area' ? customArea : leadArea;
    const effectiveArea = sanitizeAddress(rawArea, 120);
    const typedBuilding = sanitizeAddress(selectedBuilding, 120);
    const baseAddress = sanitizeAddress(leadAddress.trim() || loggedInCustomer?.address || '', 240);
    const finalBookingAddress =
      typedBuilding && !baseAddress.toLowerCase().includes(typedBuilding.toLowerCase())
        ? `${typedBuilding}, ${baseAddress}`
        : baseAddress;

    const mapsUrl = buildGoogleMapsUrl(leadGpsLat, leadGpsLng);
    const gpsLocation: BookingGpsLocation | undefined =
      typeof leadGpsLat === 'number' && typeof leadGpsLng === 'number'
        ? { lat: leadGpsLat, lng: leadGpsLng, address: finalBookingAddress }
        : undefined;
    const kycDocumentsObj: BookingDocuments = {
      ...(aadharDoc ? { aadharCard: aadharDoc } : {}),
      ...(panDoc ? { panCard: panDoc } : {}),
      ...(lightBillDoc ? { lightBill: lightBillDoc } : {}),
      ...(voterIdDoc ? { voterIdCard: voterIdDoc } : {}),
      ...(Object.values(scannedKycDetails).some((v) =>
        Array.isArray(v) ? v.length > 0 : Boolean(v)
      )
        ? { scannedDetails: scannedKycDetails }
        : {}),
    };

    return {
      fullName: sanitizePersonName(leadName.trim() || loggedInCustomer?.name || '', 100) || 'New Subscriber',
      mobile: sanitizeMobile10(leadMobile || loggedInCustomer?.mobile || ''),
      area: effectiveArea,
      address: finalBookingAddress,
      pincode: sanitizePincode6(leadPincode) || '421306',
      latitude: leadGpsLat,
      longitude: leadGpsLng,
      gpsLocation,
      mapsUrl,
      planName: getBookingPlanLabel(),
      planMonthlyPrice: combinedBookingPlanTotal,
      accountCustomerId: loggedInCustomer?.id,
      kycDocuments: kycDocumentsObj,
      kycDocs: buildCompactKycDocsMap(kycDocumentsObj),
      authToken: bookingPaytmToken || authToken,
    };
  };

  const handleOpenBookingPaytmLink = () => {
    if (!bookingPaytmSession?.paytmLinkUrl) {
      setBookingPaytmError(
        '₹300 Paytm Booking Payment Link is not configured yet. Ask the operator to add it in Operator Portal → Paytm Payment Links, or submit your booking to pay ₹300 at installation.'
      );
      return;
    }
    const cleanMobile = (leadMobile || loggedInCustomer?.mobile || '').replace(/\D/g, '').slice(-10);
    const effectiveArea = leadArea === 'Other Area' ? customArea.trim() : leadArea.trim();
    logActivity({
      category: 'payment',
      level: 'info',
      eventType: 'booking_paytm_link_clicked',
      title: `Booking ₹300 Paytm Clicked: ${leadName.trim() || 'Subscriber'} (${cleanMobile})`,
      message: `${leadName.trim() || 'Subscriber'} (${cleanMobile}) opened Paytm Link for ₹300 connection booking (${bookingPaytmSession.orderId}).`,
      customerName: leadName.trim() || loggedInCustomer?.name,
      customerMobile: cleanMobile || undefined,
      customerId: loggedInCustomer?.id,
      customerUserId: loggedInCustomer?.userId,
      locationArea: effectiveArea || leadAddress.trim(),
      planName: getBookingPlanLabel(),
      paymentAmount: COMPANY_INFO.bookingFeeAmount,
      paymentStatus: 'started',
      paymentMethod: 'Paytm Payment Link',
      trackingNumber: bookingPaytmSession.trackingNumber,
      targetUrl: bookingPaytmSession.paytmLinkUrl,
      page: 'Booking Fee Checkout',
      metadata: {
        orderId: bookingPaytmSession.orderId,
        fullName: leadName.trim(),
        mobile: cleanMobile,
        area: effectiveArea,
        building: selectedBuilding.trim(),
        address: leadAddress.trim(),
        pincode: leadPincode || '421306',
        planName: getBookingPlanLabel(),
        amount: COMPANY_INFO.bookingFeeAmount,
      },
    });
    const launched = launchExternalPaytmUrl(bookingPaytmSession.paytmLinkUrl);
    if (!launched) {
      setBookingPaytmError('Configured link is not a valid official https:// Paytm URL.');
      return;
    }
    setBookingPaytmError('');
    setBookingPaytmOpened(true);
  };

  const handleVerifyBookingPaytmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingPaytmVerifyError('');
    setLeadError('');

    const effectiveToken = bookingPaytmToken || authToken;
    if (!bookingPaytmSession || !effectiveToken) {
      setBookingPaytmVerifyError('Paytm booking session expired. Please refresh session.');
      return;
    }

    const cleanedRef = bookingPaytmRef.trim();
    if (cleanedRef.length < 6) {
      setBookingPaytmVerifyError(
        'Enter your valid Paytm Transaction ID, Order ID, or 12-digit UPI UTR from your Paytm payment receipt.'
      );
      return;
    }

    setBookingPaytmVerifying(true);
    const verifyRes = await verifyPaytmPaymentSession(
      {
        orderId: bookingPaytmSession.orderId,
        paytmReference: cleanedRef,
        customerId: loggedInCustomer?.id,
        customerUserId: loggedInCustomer?.userId,
        customerMobile: (leadMobile || loggedInCustomer?.mobile || '').replace(/\D/g, ''),
      },
      effectiveToken
    );
    setBookingPaytmVerifying(false);

    if (!verifyRes.ok) {
      setBookingPaytmVerifyError(
        verifyRes.error || 'Could not verify Paytm booking payment reference.'
      );
      return;
    }

    const verified = Boolean(verifyRes.verified && verifyRes.status === 'success');
    const resolvedRef =
      verifyRes.session?.paytmTxnId || verifyRes.session?.bankTxnId || cleanedRef;
    const resolvedTracking =
      verifyRes.session?.trackingNumber || bookingPaytmSession.trackingNumber;
    const paytmProof: PaytmVerificationProof = {
      verified,
      paytmOrderId: verifyRes.session?.paytmOrderId || bookingPaytmSession.orderId,
      paytmTxnId: verifyRes.session?.paytmTxnId || resolvedRef,
      bankTxnId: verifyRes.session?.bankTxnId,
      verifiedBy: verifyRes.session?.verifiedBy,
    };

    const booking = onSubmitConnectionRequest({
      ...buildBookingPayloadBase(),
      paymentMethod: 'Paytm',
      customRef: resolvedRef,
      utrNumber: resolvedRef,
      trackingNumber: resolvedTracking,
      bankOrGatewayName: verified ? 'Paytm Verified' : 'Paytm Merchant Payment Link',
      paytmProof,
    });

    setCopiedBookingTracking(false);
    setConfirmedBooking(booking);
    setBookingStep('confirmed');
    const bookingInvoiceBill = buildBookingInvoiceBill(booking);
    downloadInvoiceFile(bookingInvoiceBill, undefined);
  };

  const handleCheckBookingPaytmLiveStatus = async () => {
    const effectiveToken = bookingPaytmToken || authToken;
    if (!bookingPaytmSession?.orderId || !effectiveToken) return;
    setBookingPaytmCheckingStatus(true);
    setBookingPaytmStatusNotice('');
    const res = await fetchPaytmSessionStatus(bookingPaytmSession.orderId, effectiveToken);
    setBookingPaytmCheckingStatus(false);
    if (!res.ok) {
      setBookingPaytmStatusNotice(res.error || 'Unable to refresh Paytm status right now.');
      return;
    }
    if (res.verified && res.status === 'success') {
      setConfirmedBooking((prev) =>
        prev
          ? {
              ...prev,
              bookingPaid: true,
              bankOrGatewayName: 'Paytm Verified',
              utrNumber: res.session?.paytmTxnId || res.session?.bankTxnId || prev.utrNumber,
            }
          : prev
      );
      setBookingPaytmStatusNotice('Paytm confirmed! Your ₹300 booking payment is now Verified Paid.');
      return;
    }
    setBookingPaytmStatusNotice(
      'Still awaiting Paytm / billing desk verification. Your booking & receipt are safely recorded.'
    );
  };

  const handleSubmitConnectionBooking = () => {
    setLeadError('');
    const activeCooldown = getActionCooldownRemainingSec('booking_submit');
    if (activeCooldown > 0) {
      setLeadError(`Please wait ${activeCooldown} seconds before submitting another connection booking.`);
      return;
    }
    startActionCooldown('booking_submit', DEFAULT_ACTION_COOLDOWN_SEC);
    const booking = onSubmitConnectionRequest({
      ...buildBookingPayloadBase(),
      paymentMethod: 'Cash',
      bankOrGatewayName: 'Pay at Installation',
    });
    setCopiedBookingTracking(false);
    setConfirmedBooking(booking);
    setBookingStep('confirmed');
    const bookingInvoiceBill = buildBookingInvoiceBill(booking);
    downloadInvoiceFile(bookingInvoiceBill, undefined);
    const bookingDispatch = buildBookingDispatchLinks(booking);
    launchWhatsappUrl(bookingDispatch.ownerWhatsappUrl);
  };

  const stopCameraStream = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
    setCameraReady(false);
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  useEffect(() => {
    if (activeCameraSlot && cameraVideoRef.current && cameraStreamRef.current) {
      cameraVideoRef.current.srcObject = cameraStreamRef.current;
      cameraVideoRef.current.play().catch(() => {});
    }
  }, [activeCameraSlot, cameraReady]);

  const handleOpenCameraForSlot = async (
    slotType: 'aadhar' | 'pan' | 'light_bill' | 'voter_id',
    facingOverride?: 'environment' | 'user'
  ) => {
    const targetFacing = facingOverride || cameraFacingMode;
    setDocUploadError('');
    setCameraModalError('');
    setCameraReady(false);
    setActiveCameraSlot(slotType);
    stopCameraStream();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraModalError(
        'Live camera preview is unavailable in this browser. Tap "Phone Native Camera" below to click a photo.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: targetFacing },
          width: { ideal: 1600 },
          height: { ideal: 1200 },
        },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setCameraReady(true);
      if (cameraVideoRef.current) {
        cameraVideoRef.current.srcObject = stream;
        cameraVideoRef.current.play().catch(() => {});
      }
    } catch {
      setCameraModalError(
        'Unable to start live camera preview. Tap "Phone Native Camera" below to click a photo.'
      );
    }
  };

  const handleCloseCameraModal = () => {
    stopCameraStream();
    setActiveCameraSlot(null);
    setCameraModalError('');
  };

  const handleUploadAndScanKycDoc = async (
    slotType: 'aadhar' | 'pan' | 'light_bill' | 'voter_id',
    file: File,
    onSetDoc: React.Dispatch<React.SetStateAction<BookingUploadedDocument | undefined>>,
    options?: { allowCameraImage?: boolean }
  ) => {
    setDocUploadError('');
    setLeadError('');
    try {
      const { doc, rawDataUrl, rawMimeType } = await readBookingDocumentFile(file, options);
      onSetDoc(doc);

      // Voter ID is saved directly as a compressed KYC image without requiring OCR scan
      if (slotType === 'voter_id') {
        return;
      }

      setScanningDocSlot(slotType);
      const scanRes = await scanKycDocumentWithServer({
        documentType: slotType,
        mimeType: rawMimeType,
        dataUrl: rawDataUrl,
        fileName: file.name,
      });
      setScanningDocSlot(null);

      if (!scanRes.ok || !scanRes.extracted) {
        setScannedKycDetails((prev) => ({
          ...prev,
          scanError: scanRes.error || 'Could not auto-scan details from this document.',
        }));
        return;
      }

      const ext = scanRes.extracted;
      const sourceLabel =
        slotType === 'aadhar'
          ? 'Aadhaar Card'
          : slotType === 'pan'
            ? 'PAN Card'
            : 'Light Bill';

      setScannedKycDetails((prev) => {
        const prevSources = prev.sourceDocuments || [];
        const nextSources = prevSources.includes(sourceLabel)
          ? prevSources
          : [...prevSources, sourceLabel];
        return {
          fullName: ext.fullName || prev.fullName || '',
          aadharNumber: ext.aadharNumber || prev.aadharNumber || '',
          panNumber: ext.panNumber || prev.panNumber || '',
          consumerNumber: ext.consumerNumber || prev.consumerNumber || '',
          fatherOrHusbandName: ext.fatherOrHusbandName || prev.fatherOrHusbandName || '',
          dateOfBirth: ext.dateOfBirth || prev.dateOfBirth || '',
          gender: ext.gender || prev.gender || '',
          mobileNumber: ext.mobileNumber || prev.mobileNumber || '',
          address: ext.address || prev.address || '',
          pincode: ext.pincode || prev.pincode || '',
          sourceDocuments: nextSources,
          scannedAt: new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          scanError: undefined,
        };
      });

      // Auto-populate empty customer form fields cleanly from scanned document
      if (ext.fullName) {
        setLeadName((prev) => (prev.trim() ? prev : ext.fullName || ''));
      }
      if (ext.mobileNumber && /^[6-9]\d{9}$/.test(ext.mobileNumber)) {
        setLeadMobile((prev) => (prev.trim() ? prev : ext.mobileNumber || ''));
      }
      if (ext.address) {
        setLeadAddress((prev) => (prev.trim() ? prev : ext.address || ''));
      }
      if (ext.pincode && /^\d{6}$/.test(ext.pincode)) {
        setLeadPincode((prev) => (prev.trim() ? prev : ext.pincode || ''));
      }
    } catch (err) {
      setScanningDocSlot(null);
      setDocUploadError(err instanceof Error ? err.message : 'Unable to upload file.');
    }
  };

  const resetBookingForm = () => {
    setSelectedPlanId('');
    setLeadName('');
    setLeadMobile('');
    setLeadArea('');
    setCustomArea('');
    setLeadAddress('');
    setLeadPincode('');
    setSelectedBuilding('');
    setLeadGpsLat(undefined);
    setLeadGpsLng(undefined);
    setGpsLookupBusy(false);
    setGpsLookupError('');
    setGpsOutOfServiceError(false);
    setGpsDetectedNotice('');
    setGpsNearbyBuildings([]);
    setPlaceSearchQuery('');
    setHeroBuildingSearch('');
    setPlaceSuggestions([]);
    setBuildingSearchResults([]);
    setBuildingNameSearchBusy(false);
    setPlaceSearchBusy(false);
    setPlaceDetailsBusy(false);
    setOfficeGpsError('');
    setAreaQuickBuildings([]);
    setAreaQuickBuildingsLoading(false);
    placeSessionTokenRef.current = '';
    failedPlaceQueryRef.current = null;
    setAadharDoc(undefined);
    setPanDoc(undefined);
    setLightBillDoc(undefined);
    setVoterIdDoc(undefined);
    setScannedKycDetails({});
    setScanningDocSlot(null);
    setDocUploadError('');
    handleCloseCameraModal();
    setCopiedBookingTracking(false);
    setLeadError('');
    setConfirmedBooking(null);
    setBookingStep('details');
  };

  const runTrackLookup = async (rawInput: string) => {
    setTrackError('');
    setUnifiedTrackResults([]);
    const raw = sanitizeSearchToken(rawInput, 80);
    if (!raw) {
      const reason =
        'Please enter your Tracking ID (e.g. NEWBOOK300/9876543210 or RENEW/9876543210) or 10-digit Mobile Number.';
      setTrackError(reason);
      logActivity({
        category: 'booking',
        level: 'warning',
        eventType: 'track_booking_empty',
        title: 'Track Booking Search (Empty Query)',
        message: reason,
        failureReason: reason,
        page: 'Website · track',
      });
      return;
    }

    const match = connectionRequests.find((r) =>
      matchesTrackingQuery(raw, {
        trackingId: r.trackingNumber,
        transactionId: r.transactionRef,
        utrNumber: r.utrNumber || r.bankReferenceNumber,
        bookingRef: r.bookingRef,
        mobile: r.mobile,
      })
    );

    setTrackedBooking(match || null);
    setTrackLoading(true);
    const liveLookup = await searchUnifiedTrackingRecords(raw);
    setTrackLoading(false);

    // Filter out unified duplicate if it represents the exact same record already rendered by trackedBooking
    const dedupedUnified = match
      ? liveLookup.records.filter(
          (rec) =>
            rec.trackingId.toUpperCase() !==
              (match.trackingNumber || match.transactionRef || '').toUpperCase() ||
            rec.kind === 'plan_renewal'
        )
      : liveLookup.records;

    setUnifiedTrackResults(dedupedUnified);

    if (!match && liveLookup.records.length === 0) {
      const reason =
        'No booking or renewal record found for this Tracking ID or Mobile Number. Please verify and try again.';
      setTrackError(reason);
      logActivity({
        category: 'booking',
        level: 'warning',
        eventType: 'track_booking_not_found',
        title: `Booking Track Lookup Failed: ${raw}`,
        message: `Searched tracking records with "${raw}", no matching record found.`,
        trackingNumber: raw,
        failureReason: reason,
        page: 'Website · track',
      });
      return;
    }

    const primaryName = match?.fullName || liveLookup.records[0]?.customerName || 'Customer';
    const primaryMobile = match?.mobile || liveLookup.records[0]?.mobile || '';
    const primaryRef =
      match?.trackingNumber ||
      match?.bookingRef ||
      liveLookup.records[0]?.trackingId ||
      raw;

    logActivity({
      category: 'booking',
      level: 'success',
      eventType: 'track_booking_found',
      title: `Tracked Record: ${primaryName} (${primaryRef})`,
      message: `Viewed live booking/renewal status for ${primaryName}${primaryMobile ? ` · ${primaryMobile}` : ''}.`,
      customerName: primaryName,
      customerMobile: primaryMobile,
      trackingNumber: primaryRef,
      locationArea: match?.address || liveLookup.records[0]?.address,
      pincode: match?.pincode || liveLookup.records[0]?.pincode,
      page: 'Website · track',
    });
  };

  const handleTrackSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await runTrackLookup(trackQuery);
  };

  const handleShiftSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (shiftSubmitting) return;
    setShiftError('');
    const cleanShiftUid = sanitizeUserId(shiftUserId, 64);
    const cleanShiftMob = sanitizeMobile10(shiftMobile);
    const cleanShiftWa = shiftWhatsapp.replace(/\D/g, '');
    const cleanShiftEmail = shiftEmail.trim();
    if (!loggedInCustomer && !shiftUserId.trim() && !cleanShiftMob) {
      const reason = 'Please enter your Customer User ID or 10-digit Mobile Number.';
      setShiftError(reason);
      setShiftLottieState('error');
      setShiftLottieStatus('Enter User ID or Mobile');
      return;
    }
    if (!loggedInCustomer && shiftUserId.trim() && !isValidUserIdFormat(cleanShiftUid)) {
      const reason = 'Only a valid Customer User ID is accepted (letters, numbers, _, ., - only).';
      setShiftError(reason);
      setShiftLottieState('error');
      setShiftLottieStatus('Invalid Customer User ID');
      logActivity({
        category: 'action',
        level: 'warning',
        eventType: 'wifi_shift_validation_failed',
        title: `Wi-Fi / Shifting Invalid User ID: ${cleanShiftUid}`,
        message: reason,
        customerUserId: cleanShiftUid,
        failureReason: reason,
        page: 'Website · wifi_shift',
      });
      return;
    }
    if (cleanShiftMob && cleanShiftMob.length !== 10) {
      setShiftError('Please enter a valid 10-digit Mobile Number.');
      setShiftLottieState('error');
      setShiftLottieStatus('Enter 10-digit Mobile');
      return;
    }
    if (cleanShiftWa && cleanShiftWa.length !== 10) {
      setShiftError('Please enter a valid 10-digit WhatsApp Number.');
      setShiftLottieState('error');
      setShiftLottieStatus('Invalid WhatsApp Number');
      return;
    }
    if (cleanShiftEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanShiftEmail)) {
      setShiftError('Please enter a valid Email Address.');
      setShiftLottieState('error');
      setShiftLottieStatus('Invalid Email Address');
      return;
    }
    const lookupRes = loggedInCustomer
      ? { customer: loggedInCustomer }
      : findCustomerByCredentials(cleanShiftUid, cleanShiftMob, false);
    const targetCustomer = lookupRes.customer;
    if (!targetCustomer) {
      const reason =
        lookupRes.error || 'Please enter your Customer User ID or 10-digit Mobile Number to submit a request.';
      setShiftError(reason);
      setShiftLottieState('error');
      setShiftLottieStatus('Account Not Found');
      logActivity({
        category: 'action',
        level: 'warning',
        eventType: 'wifi_shift_lookup_failed',
        title: `Wi-Fi / Shifting Account Not Found (${cleanShiftUid || cleanShiftMob})`,
        message: `Request lookup failed for ${cleanShiftUid || cleanShiftMob || 'empty input'}.`,
        customerUserId: cleanShiftUid || undefined,
        customerMobile: cleanShiftMob || undefined,
        failureReason: reason,
        page: 'Website · wifi_shift',
      });
      return;
    }
    const contactSuffix = [
      cleanShiftWa ? `WhatsApp: ${cleanShiftWa}` : '',
      cleanShiftEmail ? `Email: ${cleanShiftEmail}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const baseDesc =
      sanitizeFreeText(shiftDetails, 400) ||
      (shiftMode === 'wifi'
        ? 'Requesting remote Wi-Fi SSID & password reset assistance.'
        : 'Requesting fiber connection shifting to new flat in Kalyan East 421306.');
    const desc = contactSuffix ? `${baseDesc} (${contactSuffix})` : baseDesc;

    setShiftSubmitting(true);
    setShiftLottieState('success');
    setShiftLottieStatus('Verified! Submitting Request...');
    lottieTimerRef.current = window.setTimeout(() => {
      setShiftSubmitting(false);
      setShiftLottieState('default');
      setShiftLottieStatus('');
      const created = onRegisterComplaint({
        customerId: targetCustomer.id,
        category: shiftMode === 'wifi' ? 'Wi-Fi Router Issue' : 'Connection Shifting',
        priority: 'normal',
        preferredSlot: 'Today, 2:00 PM – 4:00 PM',
        description: desc,
      });
      if (created) {
        logActivity({
          category: 'action',
          level: 'success',
          eventType: 'wifi_shift_submitted',
          title: `${shiftMode === 'wifi' ? 'Wi-Fi Support' : 'Shifting Request'} Submitted: ${created.ticketNumber}`,
          message: `${targetCustomer.name} (${targetCustomer.userId} · ${targetCustomer.mobile}) submitted ticket ${created.ticketNumber}: ${desc.slice(0, 120)}`,
          customerId: targetCustomer.id,
          customerUserId: targetCustomer.userId,
          customerName: targetCustomer.name,
          customerMobile: targetCustomer.mobile,
          trackingNumber: created.ticketNumber,
          page: 'Website · wifi_shift',
        });
        setShiftTicket(created);
        setShiftDetails('');
        onSetRegisteredSession?.(true);
      }
    }, 1500);
  };

  const handleVerifyReferAccount = (e: React.FormEvent) => {
    e.preventDefault();
    setReferVerifyError('');
    if (loggedInCustomer) {
      setReferVerifiedId(loggedInCustomer.userId);
      return;
    }
    if (referUserId.trim() && !isValidUserIdFormat(referUserId.trim())) {
      setReferVerifiedId('');
      setReferVerifyError('Only a valid Customer User ID is accepted (letters, numbers, _, ., - only).');
      return;
    }
    const res = findCustomerByCredentials(referUserId, referMobile, false);
    if (!res.customer) {
      setReferVerifiedId('');
      setReferVerifyError(
        res.error || 'Please enter your Customer User ID or 10-digit Mobile Number to unlock your referral code.'
      );
      return;
    }
    setReferVerifiedId(res.customer.userId);
    onSetRegisteredSession?.(true);
    logActivity({
      category: 'action',
      level: 'success',
      eventType: 'refer_account_verified',
      title: `Referral Account Verified: ${res.customer.name} (${res.customer.userId})`,
      message: `${res.customer.name} unlocked referral code on Refer & Earn page.`,
      customerId: res.customer.id,
      customerUserId: res.customer.userId,
      customerName: res.customer.name,
      customerMobile: res.customer.mobile,
      page: 'Website · refer',
    });
  };

  const handleCopyReferral = () => {
    if (!effectiveReferUserId) return;
    const code = `ONECLICK-${effectiveReferUserId.replace('OC-', '')}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    logActivity({
      category: 'action',
      level: 'info',
      eventType: 'referral_code_copied',
      title: `Copied Referral Code: ${code}`,
      message: `User copied referral code ${code}.`,
      customerUserId: effectiveReferUserId,
      page: 'Website · refer',
    });
    setReferCopied(true);
    setTimeout(() => setReferCopied(false), 2000);
  };

  const handleReferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveReferUserId) {
      setReferVerifyError('Please verify your Customer User ID or 10-digit Mobile Number first.');
      return;
    }
    const cleanFriendPhone = friendPhone.replace(/\D/g, '');
    if (!friendName.trim() || !/^[6-9]\d{9}$/.test(cleanFriendPhone)) return;
    logActivity({
      category: 'action',
      level: 'success',
      eventType: 'referral_friend_submitted',
      title: `Referral Submitted by ${effectiveReferUserId} for ${friendName.trim()}`,
      message: `Referred friend "${friendName.trim()}" (${cleanFriendPhone})${friendArea.trim() ? ` in ${friendArea.trim()}` : ''}.`,
      customerUserId: effectiveReferUserId,
      locationArea: friendArea.trim() || undefined,
      page: 'Website · refer',
      metadata: {
        friendName: friendName.trim(),
        friendMobile: cleanFriendPhone,
        friendArea: friendArea.trim() || 'Kalyan East',
      },
    });
    setReferSubmitted(true);
    setFriendName('');
    setFriendPhone('');
    setFriendArea('');
  };

  const balanceAfterBookingFee = Math.max(
    0,
    combinedBookingPlanTotal - COMPANY_INFO.bookingFeeAmount
  );

  // 8 Instant-Access Colorful Quick Shortcut Tiles (hides ₹300 Book Connection for already-registered users)
  const shortcutTiles: {
    id: string;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    cardClass: string;
    iconClass: string;
    onClick: () => void;
  }[] = [
    ...(isRegisteredSession
      ? [
          {
            id: 'sc-app',
            title: 'My Customer App',
            subtitle: 'Bills, Profile & Support',
            icon: UserCheck,
            cardClass:
              'bg-gradient-to-br from-[#0F766E]/95 to-[#115E59]/95 border-teal-300/40 hover:border-teal-200',
            iconClass: 'text-[#5EEAD4]',
            onClick: () => onOpenCustomerApp('overview'),
          },
        ]
        : [
          {
            id: 'sc-book',
            title: 'Book Connection @ ₹300',
            subtitle: 'Confirm with ₹300',
            icon: ZapIcon,
            cardClass:
              'bg-gradient-to-br from-[#6B2F23]/90 to-[#47242A]/90 border-orange-400/35 hover:border-orange-300',
            iconClass: 'text-[#FF8C42]',
            onClick: () =>
              openBooking300Popup({
                sourceLabel: 'Quick Shortcut: Book Connection @ ₹300',
              }),
          },
        ]),
    {
      id: 'sc-plans',
      title: 'Fiber Plans',
      subtitle: '100–500 Mbps',
      icon: Wifi,
      cardClass: 'bg-gradient-to-br from-[#0E56B0]/95 to-[#163D85]/95 border-blue-300/40 hover:border-blue-200',
      iconClass: 'text-[#60A5FA]',
      onClick: () => switchView('plans'),
    },
    {
      id: 'sc-iptv',
      title: 'One IPTV & OTT',
      subtitle: 'Live TV · ₹250+',
      icon: Tv,
      cardClass: 'bg-gradient-to-br from-[#0F5E69]/90 to-[#113D52]/90 border-cyan-300/35 hover:border-cyan-200',
      iconClass: 'text-[#22D3EE]',
      onClick: () => switchView('iptv'),
    },
    {
      id: 'sc-renew',
      title: 'Renew Plan',
      subtitle: 'PhonePe Quick Renew',
      icon: Download,
      cardClass: 'bg-gradient-to-br from-[#193B8F]/95 to-[#152B6B]/95 border-indigo-300/35 hover:border-indigo-200',
      iconClass: 'text-[#93C5FD]',
      onClick: () =>
        openPlanRenewPopup({
          sourceLabel: 'Quick Shortcut: Renew Plan',
        }),
    },
    {
      id: 'sc-track',
      title: 'Track Booking',
      subtitle: 'Order & Setup Status',
      icon: PackageCheck,
      cardClass: 'bg-gradient-to-br from-[#0B668E]/90 to-[#0C466D]/90 border-sky-300/35 hover:border-sky-200',
      iconClass: 'text-[#38BDF8]',
      onClick: () => switchView('track'),
    },
    {
      id: 'sc-wifi',
      title: 'Wi-Fi & Shifting',
      subtitle: 'Password / Flat Shift',
      icon: RefreshCw,
      cardClass: 'bg-gradient-to-br from-[#3730A3]/90 to-[#2E2578]/90 border-violet-300/35 hover:border-violet-200',
      iconClass: 'text-[#A78BFA]',
      onClick: () => switchView('wifi_shift'),
    },
    {
      id: 'sc-refer',
      title: 'Refer & Earn',
      subtitle: '1 Month Free Internet',
      icon: Gift,
      cardClass: 'bg-gradient-to-br from-[#6B21A8]/90 to-[#4C1D7A]/90 border-fuchsia-300/35 hover:border-fuchsia-200',
      iconClass: 'text-[#E879F9]',
      onClick: () => switchView('refer'),
    },
  ];

  const topTabs: { id: WebsiteView; label: string }[] = [
    { id: 'overview', label: 'Home' },
    { id: 'plans', label: 'Fiber Plans' },
    { id: 'iptv', label: 'IPTV & OTT' },
    { id: 'pay', label: 'Renew Plan' },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#040814] md:bg-[#F5F8FF] text-white md:text-[#0F172A] flex flex-col overflow-x-clip pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pb-0">
      {/* Native Mobile App Compact Top App Bar (< md) */}
      <header className="md:hidden sticky top-0 z-40 border-b border-slate-800/90 bg-[#040814]/95 backdrop-blur-xl text-white pt-safe pl-safe pr-safe no-print">
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <button
            type="button"
            onClick={() => {
              triggerHapticFeedback(6);
              switchView('overview');
            }}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            aria-label="OneClick Fiber Home"
          >
            <OneClickLogoIcon variant="dark" className="w-8 h-8 rounded-lg object-contain shrink-0" />
            <div className="min-w-0 leading-tight">
              <p className="font-display text-sm font-extrabold tracking-tight text-white truncate">
                OneClick Fiber
              </p>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-cyan-300 truncate">
                <span aria-hidden="true">📍</span>
                <span>Kalyan East • 421306</span>
              </span>
            </div>
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerHapticFeedback(8);
                setMobileAlertsOpen(true);
              }}
              aria-label="Network Notifications"
              className="relative inline-flex h-12 w-12 items-center justify-center rounded-xl text-slate-200 hover:bg-white/10 hover:text-cyan-300 cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {mobileActiveNoticeCount > 0 && (
                <span className="absolute top-2.5 right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F96302] px-1 text-[9px] font-extrabold text-white">
                  {mobileActiveNoticeCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHapticFeedback(8);
                onOpenOperatorPortal();
              }}
              aria-label="Operator Portal Login"
              title="Operator Portal Login"
              className="inline-flex h-12 w-12 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-amber-300 cursor-pointer"
            >
              <ShieldCheck className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHapticFeedback(8);
                if (loggedInCustomer) {
                  onOpenCustomerApp('overview', loggedInCustomer.id);
                } else if (onOpenLoginModal) {
                  onOpenLoginModal();
                } else {
                  onOpenCustomerApp('overview');
                }
              }}
              aria-label={loggedInCustomer ? 'Open Customer Dashboard' : 'Customer Login'}
              className="inline-flex h-12 min-w-[48px] items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold text-cyan-300 hover:bg-white/10 cursor-pointer"
            >
              {loggedInCustomer ? <UserCheck className="w-5 h-5 text-emerald-300" /> : <User className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Desktop 3-Zone Top Bar (Preserved for Web >= md) */}
      <header className="hidden md:block sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm pt-safe pl-safe pr-safe no-print">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-1.5 sm:gap-4 lg:gap-8 px-2 sm:px-6 py-2 sm:py-3">
          {/* Zone 1: Single-line OneClick Brand Logo */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => switchView('overview')}
              className="text-left cursor-pointer min-w-0"
              aria-label="OneClick Internet Broadband Services Home"
            >
              <OneClickLogo variant="light" compact />
            </button>
          </div>

          {/* Zone 2: 5 Instant Tab Navigation Links (Tablet & Desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-4 lg:gap-6 text-sm font-medium text-slate-600"
          >
            {topTabs.map((tab) => {
              if (tab.id === 'pay') {
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() =>
                      openPlanRenewPopup({
                        sourceLabel: 'Header Navigation: Renew Plan',
                      })
                    }
                    className="inline-flex items-center gap-1 min-h-[40px] py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 border-transparent hover:text-[#0B1F51]"
                  >
                    <span>{tab.label}</span>
                  </button>
                );
              }
              const active = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchView(tab.id)}
                  className={`min-h-[40px] py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    active
                      ? 'border-[#F96302] text-[#0B1F51] font-semibold'
                      : 'border-transparent hover:text-[#0B1F51]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Live Date & Time + Customer Login / Dashboard + 3-Dot More Menu */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <div className="hidden lg:inline-flex shrink-0">
              <LiveClockBadge variant="light" />
            </div>
            {loggedInCustomer ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenCustomerApp('overview', loggedInCustomer.id)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0B1F51] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#13337D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Open Customer Dashboard & Private Payment History"
                >
                  {loggedInCustomer.photoUrl ? (
                    <img
                      src={loggedInCustomer.photoUrl}
                      alt={loggedInCustomer.name}
                      referrerPolicy="no-referrer"
                      className="h-5 w-5 rounded-full object-cover border border-white/30"
                    />
                  ) : (
                    <UserCheck className="h-3.5 w-3.5 text-[#FF8533]" />
                  )}
                  <span className="max-w-[125px] truncate">{loggedInCustomer.name}</span>
                  <span className="text-blue-200">· Dashboard</span>
                </button>
                {onLogoutCustomer && (
                  <button
                    type="button"
                    onClick={onLogoutCustomer}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
                    title="Logout Account"
                    aria-label="Logout Account"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Logout</span>
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() =>
                  onOpenLoginModal ? onOpenLoginModal() : onOpenCustomerApp('overview')
                }
                className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#F96302] px-4 py-2 text-sm font-semibold text-white hover:bg-[#EA580C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Customer Login
              </button>
            )}

            {/* 3-Dot Menu (Always accessible entry point for Operator Login & PWA Install) */}
            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                onClick={() => setMoreMenuOpen((prev) => !prev)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-[#0B1F51] transition-colors cursor-pointer"
                aria-label="More options"
                aria-haspopup="menu"
                aria-expanded={moreMenuOpen}
                title="More options"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
              {moreMenuOpen && (
                <div
                  role="menu"
                  aria-label="More options menu"
                  className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-xl border border-slate-200 bg-white p-2 shadow-lg z-50 space-y-1.5"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      openAppPermissionsModal();
                    }}
                    className="w-full min-h-[44px] flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#0B1F51] hover:bg-emerald-50 transition-colors cursor-pointer"
                  >
                    <BellRing className="h-4 w-4 text-[#10B981] shrink-0" />
                    <span>App Permissions</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenOperatorPortal();
                    }}
                    className="w-full min-h-[44px] flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#0B1F51] hover:bg-blue-50 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#0D63C9] shrink-0" />
                    <span>Operator / Admin Login</span>
                  </button>
                  <div className="border-t border-slate-100 pt-1.5">
                    <PWAInstallButton variant="sidebar" />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Tablet Live Clock Strip (Desktop/Tablet only) */}
      <div className="hidden md:flex lg:hidden border-b border-slate-200/80 bg-slate-50/95 px-6 py-1.5 items-center justify-between gap-2 no-print">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">
          Live Server Time (IST)
        </span>
        <LiveClockBadge variant="light" className="!py-0.5 !px-2 !text-[11px]" />
      </div>

      {/* Compact Shortcut Switcher Bar with Back + Direct Home Button (Zero Scrolling Back!) */}
      {activeView !== 'overview' && (
        <div className="border-b border-blue-900/15 bg-[#0B1F51] text-white pl-safe pr-safe no-print">
          <div className="mx-auto max-w-6xl px-3 sm:px-6 py-2 flex items-center justify-between gap-2.5 overflow-x-auto scroll-touch-x">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleGoBack}
                className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-xs font-semibold text-white hover:bg-white/25 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => switchView('overview')}
                className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-lg bg-[#F96302] px-3 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Home className="h-3.5 w-3.5" />
                <span>Home</span>
              </button>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {(
                [
                  { id: 'plans', label: 'Fiber Plans' },
                  { id: 'iptv', label: 'IPTV & OTT' },
                  { id: 'pay', label: 'Renew Plan' },
                  ...(!isRegisteredSession ? [{ id: 'book' as const, label: 'Book @ ₹300' }] : []),
                  { id: 'track', label: 'Track Booking' },
                  { id: 'wifi_shift', label: 'Wi-Fi / Shifting' },
                  { id: 'refer', label: 'Refer & Earn' },
                ] as const
              ).map((item) =>
                item.id === 'pay' ? (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      openPlanRenewPopup({
                        sourceLabel: 'Secondary Nav: Renew Plan',
                      })
                    }
                    className="min-h-[44px] sm:min-h-[36px] rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer text-blue-100 hover:bg-white/10"
                  >
                    {item.label}
                  </button>
                ) : item.id === 'book' ? (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      openBooking300Popup({
                        sourceLabel: 'Secondary Nav: Book @ ₹300',
                      })
                    }
                    className="min-h-[44px] sm:min-h-[36px] rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer text-blue-100 hover:bg-white/10"
                  >
                    {item.label}
                  </button>
                ) : (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchView(item.id)}
                    className={`min-h-[44px] sm:min-h-[36px] rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeView === item.id
                        ? 'bg-[#F96302] text-white'
                        : 'text-blue-100 hover:bg-white/10'
                    }`}
                  >
                    {item.label}
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => onOpenCustomerApp('complaints')}
                className="min-h-[44px] sm:min-h-[36px] rounded-lg px-3 py-2 text-xs font-medium text-blue-100 hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Complaints
              </button>
            </div>
          </div>
        </div>
      )}

      <main
        className={
          activeView === 'overview'
            ? 'flex-1 bg-[#040814] md:bg-[#F5F8FF] md:text-[#0F172A]'
            : 'flex-1 bg-[#F5F8FF] text-[#0F172A]'
        }
      >
        {/* VIEW 1: MOBILE APP HOME (< md) + DESKTOP WEBSITE OVERVIEW (>= md) */}
        {activeView === 'overview' && (
          <>
            <div className="md:hidden">
              <MobileAppHomeView
                broadbandPlans={broadbandPlans}
                billingCycle={billingCycle}
                onChangeBillingCycle={setBillingCycle}
                loggedInCustomer={loggedInCustomer}
                isAppMode={isAppMode}
                isRegisteredSession={isRegisteredSession}
                pinInput={pinInput}
                onPinInputChange={setPinInput}
                pinResult={pinResult}
                onCheckPincode={handleCheckPincode}
                latestActiveNotice={latestActiveNotice}
                onOpenAlertsModal={() => setMobileAlertsOpen(true)}
                onBookNew300={(opts) => openBooking300Popup(opts)}
                onOpenRenewPopup={(opts) => openPlanRenewPopup(opts)}
                onSwitchView={(v) => switchView(v)}
                onOpenCustomerApp={(tab, cid) => onOpenCustomerApp(tab || 'overview', cid)}
                onOpenLoginModal={onOpenLoginModal}
                onOpenCompliancePage={openCompliancePage}
              />
            </div>

            <div className="hidden md:block">
            <section className="relative overflow-hidden bg-gradient-to-br from-[#0A1A4A] via-[#10296E] to-[#1A43A8] text-white">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-[#3B82F6]/20 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-1/4 h-72 w-72 rounded-full bg-[#F96302]/15 blur-3xl"
              />

              <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-4 pb-7 sm:pt-6 sm:pb-10 lg:pt-8 lg:pb-12 space-y-5 sm:space-y-7">
                {/* Quick Shortcuts Bar Header + Registered Switch + Instagram & WhatsApp */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-blue-100">
                      <strong className="text-white">Quick Shortcuts</strong> · Tap any option
                      directly without scrolling
                    </p>
                    {isRegisteredSession && (
                      <button
                        type="button"
                        onClick={() => onSetRegisteredSession?.(false)}
                        className="rounded-md border border-emerald-300/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                      >
                        Registered User · Book New Connection?
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={COMPANY_INFO.instagramUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/20 transition-colors"
                    >
                      <Instagram className="h-3.5 w-3.5 text-pink-300" />
                      <span>{COMPANY_INFO.instagramHandle}</span>
                    </a>
                    <a
                      href={COMPANY_INFO.whatsappUrl}
                      {...getNativeExternalLinkProps(isAppMode)}
                      className="inline-flex items-center gap-1.5 font-mono font-semibold text-emerald-300 hover:text-emerald-200 transition-colors"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp 7208749934</span>
                    </a>
                  </div>
                </div>

                {/* 8 Colorful Quick Shortcut Tiles (4x2 Desktop, Touch-Friendly 2x4 Mobile) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                  {shortcutTiles.map((tile) => {
                    const Icon = tile.icon;
                    return (
                      <button
                        key={tile.id}
                        type="button"
                        onClick={tile.onClick}
                        className={`group min-h-[76px] sm:min-h-[92px] rounded-xl border p-3 sm:p-4 text-left transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer ${tile.cardClass}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Icon className={`h-4 w-4 sm:h-5 sm:w-5 shrink-0 ${tile.iconClass}`} />
                          <ArrowRight className="h-3.5 w-3.5 text-white/45 group-hover:text-white/95 transition-colors shrink-0" />
                        </div>
                        <p className="mt-2 sm:mt-2.5 font-display text-[13px] sm:text-sm md:text-[15px] font-bold text-white leading-snug truncate">
                          {tile.title}
                        </p>
                        <p className="mt-0.5 text-[11px] sm:text-xs text-blue-100/85 truncate">
                          {tile.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Compact Balanced 2-Column Hero Split Directly Below Shortcuts */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 lg:items-stretch pt-1">
                  <div className="lg:col-span-6 flex flex-col justify-between">
                    <div>
                      <p className="text-xs sm:text-sm font-medium text-blue-200 leading-relaxed">
                        OneClick Internet Broadband Services · Kalyan East (421306) · Call{' '}
                        <span className="font-mono">7208749934</span>
                      </p>
                      <h1
                        className="mt-2.5 font-display font-bold tracking-tight text-white text-balance"
                        style={{ fontSize: 'clamp(1.75rem, 4.2vw, 3.15rem)', lineHeight: 1.1 }}
                      >
                        High-speed fiber internet{' '}
                        <span className="text-[#FF8533]">&amp; One IPTV</span> in Kalyan East
                      </h1>
                      <p className="mt-3.5 text-sm md:text-base leading-relaxed text-blue-100 max-w-xl">
                        {loggedInCustomer
                          ? loggedInPendingAmount > 0
                            ? `Welcome back, ${loggedInCustomer.name}. Your pending due amount is ${formatINR(loggedInPendingAmount)} — pay now, renew plans anytime, update address, or download your official invoice.`
                            : `Welcome back, ${loggedInCustomer.name}. You have ₹0.00 pending dues — renew plans anytime (billing counts from ${tomorrowDateStr}), update address, or download your official invoice.`
                          : 'Exclusively for Kalyan East (421306). Confirm your connection with ₹300 (adjusted in plan), renew anytime, and download your official invoice.'}
                      </p>

                      {/* Hero Pincode Bar (Strict 421306 Required) + Book Connection @ ₹300 Trigger */}
                      <form
                        onSubmit={handleCheckPincode}
                        noValidate
                        className="mt-5 flex flex-col sm:flex-row max-w-md items-stretch sm:items-center gap-1.5 sm:gap-1.5 rounded-xl border border-slate-700/70 bg-[#070E24]/95 p-1.5 shadow-xl"
                      >
                        <div className="flex flex-1 items-center min-w-0">
                          <MapPin className="ml-2.5 h-4 w-4 text-cyan-400 shrink-0" />
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            required
                            aria-label="Enter 6-digit service pin code (421306)"
                            value={pinInput}
                            onChange={(e) => {
                              const nextPin = e.target.value.replace(/\D/g, '').slice(0, 6);
                              setPinInput(nextPin);
                              if (pinResult) setPinResult(null);
                              if (nextPin === '421306') {
                                void import('./QuickPrePaymentModal');
                              }
                            }}
                            placeholder="Enter 6-digit PIN (421306)"
                            className="flex-1 min-w-0 min-h-[44px] bg-transparent px-2.5 py-2 text-[16px] text-white placeholder:text-slate-400 focus:outline-none font-mono"
                          />
                        </div>
                        <button
                          type="submit"
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#F96302] to-amber-500 px-4 py-2.5 text-sm font-semibold text-white hover:from-[#EA580C] hover:to-amber-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-md"
                        >
                          <span>Book Connection @ ₹300</span>
                        </button>
                      </form>

                      {pinResult && (
                        pinResult.ok ? (
                          <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span>{pinResult.text}</span>
                          </p>
                        ) : (
                          <div
                            role="alert"
                            className="mt-2.5 max-w-md rounded-xl border border-amber-500/40 bg-[#0F1C3F]/90 px-3 py-2 flex items-start gap-2 text-xs font-medium text-amber-200"
                          >
                            <AlertCircle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                            <span>{pinResult.text}</span>
                          </div>
                        )
                      )}

                      {/* Direct One-Click Secondary Action Row */}
                      <div className="mt-4 flex flex-wrap items-center gap-2.5">
                        {isRegisteredSession && (
                          <button
                            type="button"
                            onClick={() => onOpenCustomerApp('overview')}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#F96302] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#EA580C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <span>My Account &amp; Bills</span>
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            openPlanRenewPopup({
                              sourceLabel: 'Hero CTA: Renew Plan',
                            })
                          }
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <FileText className="h-4 w-4 text-[#93C5FD]" />
                          <span>Renew Plan</span>
                        </button>
                        <PWAInstallButton variant="subtle" />
                      </div>
                    </div>
                  </div>

                  {/* Right Visual Card with Scrim */}
                  <div className="lg:col-span-6">
                    <div className="relative h-44 sm:h-72 lg:h-full overflow-hidden rounded-2xl border border-white/20 bg-[#0B1F51] shadow-lg">
                      <ResilientImage
                        src={IMAGES.hero}
                        alt="OneClick Internet Broadband fiber and One IPTV living room in Kalyan East"
                        className="h-full w-full object-cover"
                        fallbackTitle="OneClick Internet Broadband Services & One IPTV"
                        fallbackSubtitle="Hanuman Nagar · Katemanevali · Kalyan East 421306"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#07153A]/95 via-[#07153A]/65 to-transparent p-5">
                        <p className="text-xs text-blue-200">
                          {isRegisteredSession
                            ? `Kalyan East (421306) · Registered Subscriber Portal · 7208749934`
                            : 'Kalyan East (421306) · Book Connection @ ₹300 · 7208749934'}
                        </p>
                        <p className="mt-1 font-display text-base font-bold text-white">
                          One Broadband · One Entertainment for Home, Work &amp; Gaming
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* STRIP 1: Popular Fiber Plans · 12 Months Value Rates */}
            <section className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1F51]">
                    Popular Fiber Plans · 12 Months Value Rates
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {isRegisteredSession
                      ? `Click any speed tier to upgrade or renew your plan (new billing starts ${tomorrowDateStr})`
                      : 'Click any speed tier to book immediately with ₹300 confirmation charge'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => switchView('plans')}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F51] hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                  >
                    All Fiber Plans →
                  </button>
                  <button
                    type="button"
                    onClick={() => switchView('iptv')}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F51] hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                  >
                    View One IPTV Packs →
                  </button>
                </div>
              </div>

              <div className="mt-4 sm:mt-5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4">
                {broadbandPlans.map((plan) => {
                  const rate12m =
                    plan.tenureRates.find((r) => r.cycle === '12m') || plan.tenureRates[0];
                  const topAccent =
                    plan.tierColor === 'teal'
                      ? 'border-t-[#0F766E]'
                      : plan.tierColor === 'blue'
                        ? 'border-t-[#0D63C9]'
                        : plan.tierColor === 'emerald'
                          ? 'border-t-[#15803D]'
                          : plan.tierColor === 'orange'
                            ? 'border-t-[#F96302]'
                            : 'border-t-[#7C3AED]';
                  const saveColor = TIER_STYLES[plan.tierColor].saveText;

                  return (
                    <div
                      key={plan.id}
                      className={`group flex flex-col justify-between rounded-xl border border-slate-200 border-t-[3px] ${topAccent} bg-white p-3 sm:p-4 text-left shadow-xs hover:shadow-md transition-all`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-display text-xs sm:text-sm font-bold text-[#0B1F51] whitespace-nowrap">
                            {plan.speedMbps} Mbps
                          </span>
                          {rate12m.savePercent && (
                            <span className={`text-[10px] sm:text-[11px] font-bold whitespace-nowrap ${saveColor}`}>
                              Save {rate12m.savePercent}%
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 sm:mt-2 font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
                          ₹{plan.monthlyPrice.toLocaleString('en-IN')}
                          <span className="text-[11px] sm:text-xs font-normal text-slate-500"> / 30 Days</span>
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-slate-600 tabular-nums">
                          12M (365 Days): ₹{rate12m.totalPrice.toLocaleString('en-IN')}
                        </p>
                        <p className="mt-0.5 text-[10px] font-semibold text-emerald-700">
                          All-Inclusive Price (No Hidden Charges)
                        </p>
                      </div>
                      <div className="mt-2.5 flex flex-col gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            openPlanRenewPopup({
                              preselectedOptionKey: buildPlanOptionKey(plan.id, '1m'),
                              sourceLabel: `Popular Plan: ${plan.speedMbps} Mbps · 30 Days`,
                              planName: `${plan.speedMbps} Mbps - 30 Days`,
                              paymentAmount: plan.monthlyPrice,
                            })
                          }
                          className="inline-flex items-center justify-center rounded-lg bg-[#5F259F] hover:bg-[#4B1D80] px-2.5 py-1.5 text-[10px] sm:text-[11px] font-bold text-white transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Select &amp; Pay Online →
                        </button>
                        {!isRegisteredSession && (
                          <button
                            type="button"
                            onClick={() =>
                              openBooking300Popup({
                                sourceLabel: `New Connection (${plan.speedMbps} Mbps)`,
                                planName: `${plan.speedMbps} Mbps Fiber`,
                              })
                            }
                            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-[#0B1F51] transition-colors whitespace-nowrap cursor-pointer"
                          >
                            New Connection →
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* STRIP 2: Dark Blue Inline Billing & Invoice Quick Bar */}
            <section className="bg-gradient-to-r from-[#0B1F51] via-[#13337D] to-[#1D4ED8] text-white">
              <div className="mx-auto max-w-6xl px-5 sm:px-6 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-white">
                    {loggedInCustomer
                      ? `Signed in as ${loggedInCustomer.name} (${loggedInCustomer.userId})`
                      : 'Pay Balance After Booking or Renew Plan & Download Invoice'}
                  </h2>
                  {loggedInCustomer ? (
                    <p className="mt-1 text-xs text-blue-100 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span>
                        Plan: <strong className="text-white">{loggedInCustomer.planName} ({loggedInCustomer.speedMbps} Mbps)</strong>
                      </span>
                      <span>·</span>
                      <span>
                        Expiry: <strong className="font-mono text-white">{loggedInCustomer.expiryDate}</strong>
                      </span>
                      <span>·</span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono font-bold ${
                          loggedInPendingAmount > 0
                            ? 'bg-amber-400/20 text-amber-200 border border-amber-300/40'
                            : 'bg-emerald-400/20 text-emerald-200 border border-emerald-300/30'
                        }`}
                      >
                        My Pending Due: {formatINR(loggedInPendingAmount)}
                      </span>
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs text-blue-200">
                      Enter your Customer User ID or 10-digit Mobile Number to view your plan details and invoices
                    </p>
                  )}
                </div>
                {loggedInCustomer ? (
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {loggedInPrimaryDueBill && loggedInPendingAmount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          openPlanRenewPopup({
                            preselectedOptionKey: resolvePlanKeyFromCustomer(loggedInCustomer),
                            sourceLabel: `Quick Bar: Pay Pending (${loggedInCustomer.userId})`,
                            planName: loggedInCustomer.planName,
                            paymentAmount: loggedInPendingAmount,
                          })
                        }
                        className="rounded-lg bg-amber-500 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Pay Pending {formatINR(loggedInPendingAmount)}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        openPlanRenewPopup({
                          preselectedOptionKey: resolvePlanKeyFromCustomer(loggedInCustomer),
                          sourceLabel: `Quick Bar: Renew Plan (${loggedInCustomer.userId})`,
                          planName: loggedInCustomer.planName,
                        })
                      }
                      className="rounded-lg bg-[#F96302] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#EA580C] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Renew Plan
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenCustomerApp('overview', loggedInCustomer.id)}
                      className="rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Open Customer Dashboard
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleQuickBillingOpen}
                    className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto"
                  >
                    <input
                      type="text"
                      value={quickBillingUserId}
                      onFocus={() => setIsQuickBillingFocused(true)}
                      onBlur={() => setIsQuickBillingFocused(false)}
                      onChange={(e) => {
                        const { sanitized, error } = validateUserIdInputChange(e.target.value);
                        setQuickBillingUserId(sanitized);
                        setQuickBillingError(error);
                        if (!error && quickBillingLottieState === 'error') {
                          setQuickBillingLottieState('default');
                          setQuickBillingLottieStatus('');
                        }
                      }}
                      placeholder="Enter User ID"
                      aria-label="Enter Customer User ID"
                      className="rounded-lg border border-white/25 bg-white/10 px-3.5 py-2.5 font-mono text-xs sm:text-sm text-white placeholder:text-blue-200 focus:border-[#FF8533] focus:outline-none sm:w-44"
                    />
                    <span className="hidden sm:inline text-[11px] font-bold uppercase text-blue-200">
                      OR
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={quickBillingMobile}
                      onFocus={() => setIsQuickBillingFocused(true)}
                      onBlur={() => setIsQuickBillingFocused(false)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (/\D/.test(raw)) {
                          setQuickBillingError(
                            'Only digits (0-9) are allowed in the Mobile Number field. Please enter your Customer User ID in the User ID box.'
                          );
                          setQuickBillingLottieState('error');
                        } else {
                          setQuickBillingError('');
                          if (quickBillingLottieState === 'error') {
                            setQuickBillingLottieState('default');
                            setQuickBillingLottieStatus('');
                          }
                        }
                        setQuickBillingMobile(raw.replace(/\D/g, '').slice(0, 10));
                      }}
                      placeholder="10-digit Mobile"
                      aria-label="Enter 10-digit Mobile Number"
                      className="rounded-lg border border-white/25 bg-white/10 px-3.5 py-2.5 font-mono text-xs sm:text-sm text-white placeholder:text-blue-200 focus:border-[#FF8533] focus:outline-none sm:w-40"
                    />
                    {(isQuickBillingFocused ||
                      quickBillingUserId.trim().length > 0 ||
                      quickBillingMobile.trim().length > 0 ||
                      quickBillingLottieState !== 'default') && (
                      <BetweenInputsLottieBadge
                        state={
                          quickBillingLottieState === 'error'
                            ? 'error'
                            : quickBillingLottieState === 'success'
                              ? 'success'
                              : isQuickBillingFocused ||
                                  quickBillingUserId.trim() ||
                                  quickBillingMobile.trim()
                                ? 'scan'
                                : 'default'
                        }
                        statusText={quickBillingLottieStatus || undefined}
                        className="!my-0 shrink-0"
                      />
                    )}
                    <button
                      type="submit"
                      disabled={quickBillingBusy}
                      className="rounded-lg bg-[#F96302] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#EA580C] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {quickBillingBusy ? 'Verified...' : 'Open Billing & Invoice'}
                    </button>
                  </form>
                )}
              </div>
              {!loggedInCustomer && quickBillingError && (
                <div className="mx-auto max-w-6xl px-5 sm:px-6 pb-4 -mt-2">
                  <p className="rounded-lg border border-amber-300/40 bg-amber-500/15 px-3 py-1.5 text-xs text-amber-200">
                    {quickBillingError}
                  </p>
                </div>
              )}
            </section>

            {/* STRIP 3: Kalyan East Service Footprint · Pincode 421306 (Horizontal Swipe on Mobile, 6-Col Grid on Desktop) */}
            <section className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-center">
                <div className="lg:col-span-4">
                  <p className="text-xs font-semibold text-[#0D63C9]">
                    Kalyan East Service Footprint · Pincode 421306
                  </p>
                  <h2 className="mt-1 font-display text-base sm:text-lg font-bold text-[#0B1F51]">
                    {isRegisteredSession
                      ? 'Active Fiber Service & Shifting Zones in Kalyan East'
                      : 'Tap your locality to book immediately (₹300)'}
                  </h2>
                </div>
                <div className="lg:col-span-8 flex sm:grid sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-2.5 overflow-x-auto sm:overflow-visible pb-1 sm:pb-0">
                  {FOOTPRINT_12_LOCALITIES.map((locality) => {
                    const eta = getAreaInstallEta(locality);
                    return (
                      <button
                        key={locality}
                        type="button"
                        onClick={() => handleSelectAreaForBooking(locality)}
                        className="shrink-0 sm:shrink rounded-lg border border-slate-200 bg-white px-3 py-2 text-left hover:border-[#F96302] hover:bg-orange-50/70 transition-colors cursor-pointer whitespace-nowrap sm:whitespace-normal"
                      >
                        <p className="text-xs font-semibold text-slate-900 truncate">{locality}</p>
                        <p className="mt-0.5 text-[10px] font-medium text-emerald-700 truncate">
                          Install: {eta}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* STRIP 4: Customer Reviews & Google Ratings (Directly Above Footer — Compact Swipe Carousel on Mobile, 3-Col Grid on Desktop) */}
            <section
              aria-labelledby="google-reviews-heading"
              className="border-t border-slate-200 bg-white py-8 sm:py-12 lg:py-14"
            >
              <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-6 sm:space-y-8">
                {/* Header Row + Prominent Google Rating Summary Card */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6">
                  <div className="max-w-xl">
                    <p className="text-xs font-semibold text-[#0D63C9]">
                      Trusted Local Fiber ISP in Kalyan East
                    </p>
                    <h2
                      id="google-reviews-heading"
                      className="mt-1 font-display text-xl sm:text-3xl font-bold tracking-tight text-[#0B1F51] [text-wrap:balance]"
                    >
                      Customer Reviews &amp; Google Ratings
                    </h2>
                    <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
                      Real feedback from families, students, and work-from-home professionals across
                      Hanuman Nagar, Katemanevali, and Kalyan East (421306).
                    </p>
                  </div>

                  {/* Prominent Google Rating Summary Card */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4 rounded-xl border border-slate-200 bg-[#F8FAFF] px-4 sm:px-5 py-3.5 sm:py-4 shrink-0">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-lg border border-slate-200 bg-white shrink-0">
                        <GoogleMarkIcon className="h-5 w-5 sm:h-6 sm:w-6" />
                      </div>
                      <div>
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-display text-xl sm:text-2xl font-bold text-[#0B1F51] tabular-nums">
                            4.8 ★
                          </span>
                          <span className="text-xs font-semibold text-slate-600">out of 5</span>
                        </div>
                        <div
                          className="mt-0.5 flex items-center gap-0.5"
                          aria-label="4.8 out of 5 stars"
                        >
                          {[1, 2, 3, 4, 5].map((starIndex) => (
                            <Star
                              key={starIndex}
                              className="h-3.5 w-3.5 fill-amber-400 text-amber-400"
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="sm:border-l sm:border-slate-200 sm:pl-4 text-xs text-slate-600 leading-snug max-w-[230px]">
                      <p className="font-semibold text-slate-900">
                        Verified Google Reviews
                      </p>
                      <p className="mt-0.5">
                        OneClick Internet Broadband Services (Kalyan)
                      </p>
                    </div>
                  </div>
                </div>

                {/* 3 Clean Customer Testimonial Cards (Horizontal Snap Swipe on Mobile, 3-Col Grid on Desktop) */}
                <div className="flex md:grid md:grid-cols-3 gap-4 sm:gap-5 overflow-x-auto md:overflow-visible snap-x snap-mandatory pb-2 md:pb-0 -mx-4 px-4 md:mx-0 md:px-0">
                  {[
                    {
                      name: 'Rohit Deshmukh',
                      locality: 'Hanuman Nagar, Kalyan East',
                      quote:
                        'Switched to OneClick 100 Mbps fiber six months ago for daily WFH calls and 4K streaming. Speed stays consistent even during heavy rains, and installation was completed the very same afternoon.',
                    },
                    {
                      name: 'Sneha Kulkarni',
                      locality: 'Katemanevali, Kalyan East',
                      quote:
                        'What sets them apart is their local support team. When our router cable got damaged during renovation, a technician from their Katemanevali office visited within 45 minutes and restored the line.',
                    },
                    {
                      name: 'Amit Patil',
                      locality: 'Chinchpada Road, Kalyan East',
                      quote:
                        'Zero hidden charges, transparent UPI renewal, and reliable low-ping fiber for online classes and gaming. Easily the most responsive broadband provider in the 421306 area.',
                    },
                  ].map((review) => (
                    <article
                      key={review.name}
                      className="min-w-[260px] max-w-[86vw] sm:min-w-[300px] md:min-w-0 md:max-w-none snap-start flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div
                            className="flex items-center gap-0.5"
                            aria-label="5 out of 5 stars"
                          >
                            {[1, 2, 3, 4, 5].map((starIndex) => (
                              <Star
                                key={starIndex}
                                className="h-4 w-4 fill-amber-400 text-amber-400"
                                aria-hidden="true"
                              />
                            ))}
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            <span>Verified Google Review</span>
                          </span>
                        </div>

                        <p className="mt-3.5 sm:mt-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
                          &ldquo;{review.quote}&rdquo;
                        </p>
                      </div>

                      <div className="mt-4 sm:mt-5 pt-3.5 sm:pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0B1F51] truncate">
                            {review.name}
                          </p>
                          <p className="text-xs text-slate-500 truncate">{review.locality}</p>
                        </div>
                        <GoogleMarkIcon className="h-4 w-4 shrink-0" />
                      </div>
                    </article>
                  ))}
                </div>

                {/* Primary & Secondary Google Review Action Buttons */}
                <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 pt-1">
                  <a
                    href={COMPANY_INFO.googleReviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B1F51] px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#13337D] transition-colors whitespace-nowrap"
                  >
                    <Star className="h-4 w-4 fill-amber-400 text-amber-400 shrink-0" />
                    <span>Write a Review on Google</span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-80 shrink-0" />
                  </a>
                  <a
                    href={COMPANY_INFO.googleReviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#0B1F51] hover:bg-slate-50 hover:border-slate-400 transition-colors whitespace-nowrap"
                  >
                    <GoogleMarkIcon className="h-4 w-4 shrink-0" />
                    <span>Read All Google Reviews</span>
                    <ExternalLink className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                  </a>
                </div>
              </div>
            </section>

            {/* CUSTOMER DELIGHT & GROWTH PACK: LIVE SPEED TEST + REFER A NEIGHBOR + RED LOS DIAGNOSTIC */}
            <section className="border-t border-slate-200/80 bg-slate-50 py-10 sm:py-12">
              <div className="mx-auto max-w-6xl px-5 sm:px-6 space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                  <LiveFiberSpeedTestWidget
                    variant="dark"
                    planSpeedMbps={loggedInCustomer?.speedMbps}
                  />
                  <ReferNeighborWhatsAppCard loggedInCustomer={loggedInCustomer} />
                </div>

                <RedLosDiagnosticCard
                  variant="light"
                  loggedInCustomer={loggedInCustomer}
                  detectedArea={getLiveLocationSnapshot().locationLabel}
                />
              </div>
            </section>
            </div>
          </>
        )}

        {/* VIEW 2: COLORFUL 4-TIER BROADBAND PLANS (BROCHURE REMOVED) */}
        {activeView === 'plans' && (
          <section className="mx-auto max-w-6xl px-5 sm:px-6 py-8 lg:py-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#F96302]">
                  Unlimited Data · 100% Fiber · 24×7 Support · Free Installation*
                </p>
                <h1 className="mt-1 font-display text-2xl md:text-4xl font-bold tracking-tight text-[#0B1F51]">
                  OneClick Internet Broadband Services — Fiber Plans
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div
                  role="group"
                  aria-label="Select plan validity"
                  className="inline-flex max-w-full overflow-x-auto scroll-touch-x items-center rounded-lg bg-white border border-slate-200 p-1"
                >
                  {(
                    [
                      { id: '1m', label: '1 Month' },
                      { id: '6m', label: '6 Months' },
                      { id: '12m', label: '12 Months' },
                      { id: '24m', label: '24 Months' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setBillingCycle(tab.id)}
                      className={`min-h-[40px] sm:min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        billingCycle === tab.id
                          ? 'bg-[#0B1F51] text-white'
                          : 'text-slate-600 hover:text-[#0B1F51]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => switchView('iptv')}
                  className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F51] hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Tv className="h-3.5 w-3.5 text-[#0D63C9]" />
                  <span>One IPTV &amp; OTT Packs</span>
                </button>
              </div>
            </div>

            <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {broadbandPlans.map((plan) => {
                const style = TIER_STYLES[plan.tierColor];
                const activeRate =
                  plan.tenureRates.find((r) => r.cycle === billingCycle) || plan.tenureRates[0];

                return (
                  <div
                    key={plan.id}
                    className={`flex flex-col justify-between overflow-hidden rounded-2xl border bg-white shadow-sm hover:-translate-y-1 hover:shadow-lg transition-all duration-200 ${style.border}`}
                  >
                    <div>
                      <div className={`${style.headerBg} px-4 py-4 text-white text-center`}>
                        <p className="font-mono text-2xl sm:text-3xl font-bold tracking-tight tabular-nums">
                          {plan.speedMbps} Mbps
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-white/90">{plan.audience}</p>
                      </div>

                      <div className="p-3.5">
                        <ul className="space-y-1 text-xs text-slate-700 pb-3 border-b border-slate-100">
                          {['Unlimited Data', '100% Fiber Connection', '24×7 Local Support'].map(
                            (feature) => (
                              <li key={feature} className="flex items-center gap-2">
                                <Check className={`h-3.5 w-3.5 shrink-0 ${style.saveText}`} />
                                <span>{feature}</span>
                              </li>
                            )
                          )}
                        </ul>

                        <div className="mt-3 space-y-2">
                      {plan.tenureRates.map((rate) => {
                            const isSelected = rate.cycle === billingCycle;
                            return (
                              <button
                                key={rate.cycle}
                                type="button"
                                onClick={() => {
                                  setBillingCycle(rate.cycle);
                                  logActivity({
                                    category: 'action',
                                    level: 'info',
                                    eventType: 'plan_tenure_clicked',
                                    title: `Selected ${plan.speedMbps} Mbps · ${rate.label}`,
                                    message: `Visitor clicked ${plan.speedMbps} Mbps (${rate.label} · ₹${rate.totalPrice.toLocaleString('en-IN')}) plan option.`,
                                    planName: `${plan.speedMbps} Mbps - ${rate.label}`,
                                    paymentAmount: rate.totalPrice,
                                  });
                                }}
                                className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                  isSelected
                                    ? style.activeRow
                                    : 'border-slate-100 bg-slate-50/60 hover:border-slate-200'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    {rate.label} ({rate.months === 12 ? 365 : rate.months === 24 ? 730 : rate.months * 30} Days)
                                  </span>
                                  {rate.savePercent ? (
                                    <span className={`text-[10px] font-bold ${style.saveText}`}>
                                      Save {rate.savePercent}%
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-slate-400">Net Price</span>
                                  )}
                                </div>
                                <div className="mt-0.5 flex items-baseline justify-between gap-1.5">
                                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                                    ₹{rate.totalPrice.toLocaleString('en-IN')}
                                  </span>
                                  <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                                    ₹{rate.monthlyPrice}/mo
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="px-3.5 pb-4 space-y-2">
                      <p className="text-center text-[10px] font-semibold text-emerald-700">
                        All-Inclusive Price (No Hidden Charges)
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          openPlanRenewPopup({
                            preselectedOptionKey: buildPlanOptionKey(plan.id, activeRate.cycle),
                            sourceLabel: `Fiber Plans: ${plan.speedMbps} Mbps · ${activeRate.label}`,
                            planName: `${plan.speedMbps} Mbps - ${activeRate.label}`,
                            paymentAmount: activeRate.totalPrice,
                          })
                        }
                        className={`w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${style.buttonBg}`}
                      >
                        <CreditCard className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Renew / Pay · ₹{activeRate.totalPrice.toLocaleString('en-IN')}
                        </span>
                      </button>
                      {!isRegisteredSession && (
                        <button
                          type="button"
                          onClick={() =>
                            openBooking300Popup({
                              sourceLabel: `Fiber Plans New Connection (${plan.speedMbps} Mbps)`,
                              planName: `${plan.speedMbps} Mbps - ${activeRate.label}`,
                            })
                          }
                          className="w-full min-h-[44px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0B1F51] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Book Connection @ ₹300 →
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* VIEW 2B: OFFICIAL ONE IPTV PLANS (EXACT 5 PLANS · ANDROID TV & FIRE STICK ONLY) */}
        {activeView === 'iptv' && (
          <section className="mx-auto max-w-6xl px-4 sm:px-6 py-8 lg:py-10 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#0D63C9]">
                  OneClick Internet Broadband Services · Mob: 7208749934 · One broadband · One
                  entertainment
                </p>
                <h1 className="mt-1 font-display text-2xl md:text-4xl font-bold tracking-tight text-[#0B1F51]">
                  One IPTV Plans — Live TV HD Channels
                </h1>
              </div>
              <button
                type="button"
                onClick={() => switchView('plans')}
                className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-[#0B1F51] hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                View Fiber Plans →
              </button>
            </div>

            {/* Mandatory Device Support Banner */}
            <div className="rounded-xl bg-gradient-to-r from-[#B91C1C] via-[#DC2626] to-[#B91C1C] px-5 py-3 text-center text-white shadow-sm">
              <p className="font-display text-xs sm:text-sm font-bold tracking-wide uppercase">
                {IPTV_DEVICE_NOTICE}
              </p>
            </div>

            {/* Live TV Categories + Featured Channels Strip */}
            <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-[#0B1F51] via-[#12307A] to-[#1D4ED8] p-5 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#FDE047]">Live TV HD Channels Included</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {IPTV_CATEGORIES.map((cat) => (
                    <span
                      key={cat}
                      className="rounded-md bg-white/15 px-2.5 py-1 text-xs font-medium text-white"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
              </div>
              <div className="lg:text-right">
                <p className="text-[11px] text-blue-200 font-medium">Featured Networks</p>
                <p className="mt-1 text-xs font-semibold text-white">
                  {IPTV_FEATURED_CHANNELS.join(' · ')}
                </p>
              </div>
            </div>

            {/* Exact 5 Official IPTV Plans */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {ONE_IPTV_PACKS.map((pack) => {
                const headerBg =
                  pack.accentColor === 'indigo'
                    ? 'bg-gradient-to-r from-[#0B1F51] to-[#1D4ED8]'
                    : pack.accentColor === 'blue'
                      ? 'bg-gradient-to-r from-[#0B4FB3] to-[#2563EB]'
                      : 'bg-gradient-to-r from-[#0F5E69] to-[#0E7490]';

                return (
                  <div
                    key={pack.id}
                    className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm hover:shadow-md transition-shadow"
                  >
                    <div>
                      <div className={`${headerBg} px-5 py-4 text-white`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-md bg-white/20 px-2.5 py-0.5 text-xs font-bold text-white">
                            {pack.durationLabel}
                          </span>
                          {pack.popular && (
                            <span className="rounded-md bg-[#F96302] px-2 py-0.5 text-[10px] font-bold text-white">
                              Best Value
                            </span>
                          )}
                        </div>
                        <h2 className="mt-2.5 font-display text-lg font-bold">{pack.name}</h2>
                        <div className="mt-3 flex items-baseline justify-between border-t border-white/20 pt-3">
                          <span className="font-mono text-3xl font-bold tabular-nums text-[#FDE047]">
                            ₹{pack.price}
                          </span>
                          <span className="text-xs text-blue-100 font-medium">
                            {pack.durationLabel} Validity
                          </span>
                        </div>
                      </div>

                      <ul className="p-5 space-y-2 text-xs text-slate-700">
                        {pack.highlights.map((h) => (
                          <li key={h} className="flex items-start gap-2">
                            <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="px-5 pb-5 space-y-2">
                      <button
                        type="button"
                        onClick={() =>
                          openPlanRenewPopup({
                            preselectedOptionKey: `iptv::${pack.id}`,
                            sourceLabel: `IPTV Pack: ${pack.name}`,
                            planName: `${pack.name} (${pack.durationLabel})`,
                            paymentAmount: pack.price,
                          })
                        }
                        className="w-full inline-flex items-center justify-center rounded-lg bg-[#F96302] hover:bg-[#EA580C] px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
                      >
                        Pay / Renew Now · ₹{pack.price} →
                      </button>
                      {!isRegisteredSession && (
                        <button
                          type="button"
                          onClick={() =>
                            openBooking300Popup({
                              sourceLabel: `IPTV Book ₹300 (${pack.name})`,
                              planName: pack.name,
                            })
                          }
                          className="w-full inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0B1F51] hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          Book Connection @ ₹300 →
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="text-center text-xs font-semibold text-[#0B1F51]">
              One broadband · One entertainment · Call / WhatsApp{' '}
              <span className="font-mono text-[#F96302]">7208749934</span>
            </p>
          </section>
        )}

        {/* VIEW 3: CUSTOMER DETAILS (USER ID OR NUMBER), EDIT ADDRESS/PHONE, PLAN EXPIRY, RENEWAL & LAST 2 MONTHS BILLS */}
        {activeView === 'pay' && (
          <section className="mx-auto max-w-6xl px-5 sm:px-6 py-8 lg:py-10">
            <div className="mb-6">
              <p className="text-xs font-semibold text-[#0D63C9]">
                Customer Details · Active Plan &amp; Expiry · Edit Address/Phone · Last 2 Months Bills
              </p>
              <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1F51]">
                Customer Details, Plan Renewal &amp; Last 2 Months Bills
              </h1>
              {loggedInCustomer && (
                <div
                  className={`mt-2 inline-flex flex-wrap items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    loggedInPendingAmount > 0
                      ? 'border-amber-300 bg-amber-50 text-amber-950'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  }`}
                >
                  {loggedInPendingAmount > 0 ? (
                    <AlertCircle className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                  )}
                  <span>
                    My Pending Amount ({loggedInCustomer.userId}):{' '}
                    <strong className="font-mono">
                      {loggedInPendingAmount > 0
                        ? `${formatINR(loggedInPendingAmount)} Pending`
                        : '₹0.00 (No Dues)'}
                    </strong>{' '}
                    · New plan renewal counts from{' '}
                    <strong className="font-mono">{tomorrowDateStr}</strong> onward.
                  </span>
                  {loggedInPrimaryDueBill && loggedInPendingAmount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        openPlanRenewPopup({
                          preselectedOptionKey: resolvePlanKeyFromCustomer(loggedInCustomer),
                          sourceLabel: `Billing Header: Pay Due (${loggedInCustomer.userId})`,
                          planName: loggedInCustomer.planName,
                          paymentAmount: loggedInPendingAmount,
                        })
                      }
                      className="ml-1 rounded-md bg-[#F96302] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#EA580C] cursor-pointer"
                    >
                      Pay Due Now
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <div className="lg:col-span-8 space-y-5">
                {/* Lookup by EITHER User ID OR Mobile Number (ONLY shown when logged out) */}
                {!loggedInCustomer && (
                  <form
                    onSubmit={handleLookup}
                    className="rounded-xl border border-slate-200 bg-white p-5 space-y-3.5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0B1F51]">
                        Find Customer by User ID or Mobile Number
                      </span>
                      <span className="text-[11px] font-medium text-emerald-700">
                        Enter either your Customer User ID or 10-digit Mobile Number
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                      <div className="sm:col-span-4 relative">
                        <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="lookup-userid"
                          type="text"
                          value={lookupUserId}
                          onFocus={() => setIsLookupFocused(true)}
                          onBlur={() => setIsLookupFocused(false)}
                          onChange={(e) => {
                            const { sanitized, error } = validateUserIdInputChange(e.target.value);
                            setLookupUserId(sanitized);
                            setLookupError(error);
                            if (!error && lookupLottieState === 'error') {
                              setLookupLottieState('default');
                              setLookupLottieStatus('');
                            }
                          }}
                          placeholder="Enter User ID"
                          aria-label="Customer User ID"
                          className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 font-mono text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-1 text-center text-[11px] font-bold uppercase text-slate-400">
                        OR
                      </div>
                      <div className="sm:col-span-4 relative">
                        <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="lookup-mobile"
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          value={lookupMobile}
                          onFocus={() => setIsLookupFocused(true)}
                          onBlur={() => setIsLookupFocused(false)}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (/\D/.test(raw)) {
                              setLookupError(
                                'Only digits (0-9) are allowed in the Mobile Number field. Please enter your Customer User ID in the User ID box.'
                              );
                              setLookupLottieState('error');
                            } else {
                              setLookupError('');
                              if (lookupLottieState === 'error') {
                                setLookupLottieState('default');
                                setLookupLottieStatus('');
                              }
                            }
                            setLookupMobile(raw.replace(/\D/g, '').slice(0, 10));
                          }}
                          placeholder="10-digit Mobile Number"
                          aria-label="Mobile Number"
                          className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 font-mono text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <button
                          type="submit"
                          disabled={lookupBusy}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B1F51] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#13337D] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                        >
                          <Search className="h-4 w-4" />
                          <span>{lookupBusy ? 'Verified...' : 'Find Details'}</span>
                        </button>
                      </div>
                    </div>

                    <BetweenInputsLottieBadge
                      state={
                        lookupLottieState === 'error'
                          ? 'error'
                          : lookupLottieState === 'success'
                            ? 'success'
                            : isLookupFocused || lookupUserId.trim() || lookupMobile.trim()
                              ? 'scan'
                              : 'default'
                      }
                      statusText={
                        lookupLottieStatus ||
                        (isLookupFocused || lookupUserId.trim() || lookupMobile.trim()
                          ? 'Scanning User ID / Mobile...'
                          : undefined)
                      }
                    />

                    {lookupError && (
                      <p
                        role="alert"
                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                      >
                        {lookupError}
                      </p>
                    )}
                  </form>
                )}

                {!matchedCustomer && (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
                    <p className="font-display text-sm font-bold text-[#0B1F51]">
                      Enter User ID or Mobile Number to View Account Details
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Enter your <strong>Customer User ID</strong> in the User ID box, or your{' '}
                      <strong>10-digit Mobile Number</strong> in the Mobile Number box, and click{' '}
                      <strong>Find Details</strong> to view your active plan, expiry, address update options,
                      and last 2 months bills.
                    </p>
                  </div>
                )}

                {/* Matched Customer Details + Plan Expiry + Full Edit & Save Details */}
                {matchedCustomer && (
                  <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 shadow-xs">
                    {/* Customer Header + Status */}
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                      <div>
                        <p className="text-xs text-slate-500">
                          <span className="font-semibold text-emerald-700">Verified Account</span> ·{' '}
                          User ID:{' '}
                          <span className="font-mono font-bold text-[#0B1F51]">
                            {matchedCustomer.userId}
                          </span>
                          {matchedCustomer.accountNumber && (
                            <>
                              {' '}
                              · Acc No:{' '}
                              <span className="font-mono text-slate-700">
                                {matchedCustomer.accountNumber}
                              </span>
                            </>
                          )}{' '}
                          · {matchedCustomer.connectionType || 'FTTH'}
                        </p>
                        <h2 className="mt-1 font-display text-xl font-bold text-slate-900">
                          {matchedCustomer.name}
                        </h2>
                        <p className="mt-1 text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>
                            Phone:{' '}
                            <span className="font-mono font-semibold text-slate-900">
                              {matchedCustomer.mobile}
                            </span>
                          </span>
                          {matchedCustomer.email && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{matchedCustomer.email}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{matchedCustomer.address}, {matchedCustomer.city}</span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={startEditingProfile}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#0B1F51] hover:bg-blue-100 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#0D63C9]" />
                          <span>Edit Customer Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenCustomerApp('overview', matchedCustomer.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                          <span>Open Full App →</span>
                        </button>
                      </div>
                    </div>

                    {/* Full Inline Edit Customer Details Form (Name, Phone, Email, Address -> Update & Save) */}
                    {isEditingProfile && (
                      <form
                        onSubmit={handleSaveProfileEdit}
                        className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3.5"
                      >
                        <div className="flex items-center justify-between">
                          <p className="font-display text-xs font-bold text-[#0B1F51]">
                            Edit Customer Details (All Changes Saved Permanently)
                          </p>
                          <button
                            type="button"
                            onClick={() => setIsEditingProfile(false)}
                            className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label
                              htmlFor="edit-name"
                              className="block text-[11px] font-semibold text-slate-700 mb-1"
                            >
                              Customer Full Name
                            </label>
                            <input
                              id="edit-name"
                              type="text"
                              value={editName}
                              onFocus={() => setIsProfileEditFocused(true)}
                              onBlur={() => setIsProfileEditFocused(false)}
                              onChange={(e) => {
                                setEditName(e.target.value);
                                if (profileEditLottieState === 'error') {
                                  setProfileEditLottieState('default');
                                  setProfileEditLottieStatus('');
                                }
                              }}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                              required
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="edit-mob"
                              className="block text-[11px] font-semibold text-slate-700 mb-1"
                            >
                              Registered Phone Number
                            </label>
                            <input
                              id="edit-mob"
                              type="tel"
                              maxLength={10}
                              value={editMobile}
                              onFocus={() => setIsProfileEditFocused(true)}
                              onBlur={() => setIsProfileEditFocused(false)}
                              onChange={(e) => {
                                setEditMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                                if (profileEditLottieState === 'error') {
                                  setProfileEditLottieState('default');
                                  setProfileEditLottieStatus('');
                                }
                              }}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                              required
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="edit-email"
                              className="block text-[11px] font-semibold text-slate-700 mb-1"
                            >
                              Email Address
                            </label>
                            <input
                              id="edit-email"
                              type="email"
                              value={editEmail}
                              onFocus={() => setIsProfileEditFocused(true)}
                              onBlur={() => setIsProfileEditFocused(false)}
                              onChange={(e) => {
                                setEditEmail(e.target.value);
                                if (profileEditLottieState === 'error') {
                                  setProfileEditLottieState('default');
                                  setProfileEditLottieStatus('');
                                }
                              }}
                              placeholder="Enter Email Address"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                            />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <label
                            htmlFor="edit-addr"
                            className="block text-[11px] font-semibold text-slate-700"
                          >
                            Full Installation Address
                          </label>
                          <textarea
                            id="edit-addr"
                            rows={2}
                            value={editAddress}
                            onFocus={() => setIsProfileEditFocused(true)}
                            onBlur={() => setIsProfileEditFocused(false)}
                            onChange={(e) => {
                              setEditAddress(e.target.value);
                              if (profileEditLottieState === 'error') {
                                setProfileEditLottieState('default');
                                setProfileEditLottieStatus('');
                              }
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                            required
                          />
                        </div>
                        <BetweenInputsLottieBadge
                          state={
                            profileEditLottieState === 'error'
                              ? 'error'
                              : profileEditLottieState === 'success'
                                ? 'success'
                                : isProfileEditFocused
                                  ? 'scan'
                                  : 'default'
                          }
                          statusText={profileEditLottieStatus || undefined}
                        />
                        {profileSaveError && (
                          <p className="text-xs text-red-700">{profileSaveError}</p>
                        )}
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setIsEditingProfile(false)}
                            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={profileEditBusy}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F51] px-4 py-2 text-xs font-semibold text-white hover:bg-[#13337D] disabled:opacity-60 cursor-pointer"
                          >
                            <Save className="h-3.5 w-3.5" />
                            <span>{profileEditBusy ? 'Verified...' : 'Update & Save Details'}</span>
                          </button>
                        </div>
                      </form>
                    )}

                    {profileSaveMsg && (
                      <p className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                        <span>{profileSaveMsg}</span>
                      </p>
                    )}

                    {/* Running Plan & Expiry Details Strip */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                        <p className="text-[11px] font-medium text-slate-500">Current Active Plan</p>
                        <p className="mt-1 font-display text-sm font-bold text-[#0B1F51]">
                          {matchedCustomer.planName}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-[#0D63C9] tabular-nums">
                          {matchedCustomer.speedMbps} Mbps · ₹{matchedCustomer.monthlyTariff}/cycle
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                        <p className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          <span>Plan Expiry Details</span>
                        </p>
                        <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                          {matchedCustomer.expiryDate}
                        </p>
                        <p
                          className={`mt-0.5 text-xs font-semibold ${
                            matchedCustomer.connectionStatus === 'expired'
                              ? 'text-red-700'
                              : matchedCustomer.connectionStatus === 'expiring_soon'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {matchedCustomer.connectionStatus === 'expired'
                            ? 'Plan Expired — Renew Now'
                            : matchedCustomer.connectionStatus === 'expiring_soon'
                              ? 'Expiring Soon'
                              : `Active since ${matchedCustomer.planStartDate}`}
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col justify-between gap-2">
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-medium text-slate-500">
                            Quick Plan Renewal (30 Days/Month)
                          </p>
                          <select
                            aria-label="Select renewal plan"
                            value={renewalPlanOverride}
                            onChange={(e) => setRenewalPlanOverride(e.target.value)}
                            className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900"
                          >
                            <option value="current">
                              Same Plan ({matchedCustomer.speedMbps} Mbps)
                            </option>
                            {broadbandPlans.map((p) => (
                              <option key={p.id} value={p.id}>
                                Upgrade: {p.speedMbps} Mbps Fiber
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label="Select renewal duration in months"
                            value={renewalMonths}
                            onChange={(e) => setRenewalMonths(Number(e.target.value))}
                            className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900"
                          >
                            <option value={1}>1 Month (30 Days)</option>
                            <option value={6}>6 Months (180 Days)</option>
                            <option value={12}>12 Months (360 Days)</option>
                            <option value={24}>24 Months (720 Days)</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            openPlanRenewPopup({
                              preselectedOptionKey: resolvePlanKeyFromCustomer(
                                matchedCustomer,
                                renewalMonths,
                                renewalPlanOverride
                              ),
                              sourceLabel: `Quick Plan Renewal (${matchedCustomer.userId})`,
                              planName: `${matchedCustomer.planName} (${renewalMonths} Months)`,
                            })
                          }
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#002970] px-3 py-2 text-xs font-bold text-white hover:bg-[#001D52] cursor-pointer"
                        >
                          <CreditCard className="h-3.5 w-3.5 text-[#00BAF2]" />
                          <span>
                            Pay / Renew Now ({renewalMonths}{' '}
                            {renewalMonths === 1 ? 'Mo' : 'Mos'})
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Strictly Last 2 Months Bills Section */}
                    <div className="border-t border-slate-200 pt-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-sm font-bold text-[#0B1F51]">
                            Last 2 Months Bills &amp; Invoices
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            Only the latest 2 months statements are available for download &amp; payment.
                          </p>
                        </div>
                        {lastPaidRenewalBill && (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => downloadInvoiceFile(lastPaidRenewalBill, matchedCustomer)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F51] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#13337D] whitespace-nowrap cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>Download Last Bill</span>
                            </button>
                            <a
                              href={buildBillWhatsAppShareUrl(lastPaidRenewalBill, matchedCustomer)}
                              {...getNativeExternalLinkProps(isAppMode)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#15803D] whitespace-nowrap cursor-pointer"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>Share on WhatsApp</span>
                            </a>
                          </div>
                        )}
                      </div>

                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                        {matchedCustomerBills.slice(0, 2).map((bill, idx) => (
                          <div
                            key={bill.id}
                            className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white hover:bg-slate-50/70"
                          >
                            <div>
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-mono font-semibold text-[#0B1F51]">
                                  {bill.invoiceNumber}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="text-slate-500">
                                  {idx === 0 ? 'Latest Bill' : 'Previous Bill'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono text-slate-600">
                                  Recharge {bill.planStartDate || bill.issueDate}
                                </span>
                              </div>
                              <p className="mt-1 text-sm font-semibold text-slate-900">
                                {bill.speedMbps} Mbps · {bill.planValidity || '1 Month (30 Days)'}
                              </p>
                              <p className="text-xs text-slate-500">
                                {bill.planName} · Expiry:{' '}
                                <span className="font-mono font-semibold text-slate-800">
                                  {bill.planExpiryDate || bill.dueDate}
                                </span>
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <span className="font-mono text-base font-bold text-[#0B1F51] tabular-nums mr-1">
                                {formatINR(bill.totalAmount)}
                              </span>
                              {bill.status !== 'paid' ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openPlanRenewPopup({
                                      preselectedOptionKey: resolvePlanKeyFromCustomer(matchedCustomer),
                                      sourceLabel: `Bill Pay Now (${bill.invoiceNumber})`,
                                      planName: bill.planName,
                                      paymentAmount: bill.totalAmount,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-md bg-[#F96302] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#EA580C] whitespace-nowrap cursor-pointer"
                                >
                                  <CreditCard className="h-3.5 w-3.5" />
                                  <span>Pay / Renew Now</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openPlanRenewPopup({
                                      preselectedOptionKey: resolvePlanKeyFromCustomer(matchedCustomer),
                                      sourceLabel: `Bill Renew Plan (${bill.invoiceNumber})`,
                                      planName: bill.planName,
                                      paymentAmount: bill.totalAmount,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-md bg-[#F96302] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#EA580C] whitespace-nowrap cursor-pointer"
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                  <span>Renew Plan</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onViewInvoice(bill)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                              >
                                <FileText className="h-3.5 w-3.5 text-slate-500" />
                                <span>View</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => downloadInvoiceFile(bill, matchedCustomer)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                              >
                                <Download className="h-3.5 w-3.5 text-slate-500" />
                                <span>Invoice</span>
                              </button>
                              <a
                                href={buildBillWhatsAppShareUrl(bill, matchedCustomer)}
                                {...getNativeExternalLinkProps(isAppMode)}
                                className="inline-flex items-center gap-1 rounded-md bg-[#16A34A] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#15803D] whitespace-nowrap cursor-pointer"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                <span>Share on WhatsApp</span>
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* PhonePe Standard Checkout Payment & Renewal Summary Card */}
              <div className="lg:col-span-4 rounded-2xl border-2 border-[#5F259F] bg-white overflow-hidden shadow-md">
                <div className="bg-gradient-to-r from-[#0B1F51] via-[#3A1E7A] to-[#5F259F] px-5 py-4 text-white text-center">
                  <p className="text-xs font-bold text-purple-100 uppercase tracking-wide">
                    PhonePe Payment Gateway
                  </p>
                  <h2 className="mt-0.5 font-display text-lg font-bold">
                    Renew Broadband &amp; Pay Online
                  </h2>
                </div>
                <div className="p-5 flex flex-col items-center text-center space-y-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-50 border border-purple-200 text-[#5F259F]">
                    <ShieldCheck className="h-6 w-6 text-[#5F259F]" />
                  </div>
                  <p className="text-xs font-bold text-[#0B1F51]">
                    All-Inclusive Price (No Hidden Charges)
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Renew your prepaid broadband plan or pay pending bills securely using PhonePe
                    UPI, Debit/Credit Cards, or NetBanking with instant receipt verification.
                    Support ({COMPANY_INFO.workingHours}):{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {COMPANY_INFO.supportPhone}
                    </span>
                  </p>
                  {primaryDisplayBill && primaryDisplayBill.status !== 'paid' ? (
                    <button
                      type="button"
                      onClick={() =>
                        openPlanRenewPopup({
                          preselectedOptionKey: resolvePlanKeyFromCustomer(matchedCustomer),
                          sourceLabel: `PhonePe Checkout Sidebar (${primaryDisplayBill.invoiceNumber})`,
                          planName: primaryDisplayBill.planName,
                          paymentAmount: primaryDisplayBill.totalAmount,
                        })
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#5F259F] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#4B1D80] cursor-pointer"
                    >
                      <CreditCard className="h-4 w-4 text-purple-200" />
                      <span>Proceed to Pay Online ({formatINR(primaryDisplayBill.totalAmount)})</span>
                    </button>
                  ) : matchedCustomer ? (
                    <button
                      type="button"
                      onClick={() =>
                        openPlanRenewPopup({
                          preselectedOptionKey: resolvePlanKeyFromCustomer(
                            matchedCustomer,
                            renewalMonths,
                            renewalPlanOverride
                          ),
                          sourceLabel: `PhonePe Checkout Sidebar: Renew (${matchedCustomer.userId})`,
                          planName: `${matchedCustomer.planName} (${renewalMonths} Months)`,
                        })
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#5F259F] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#4B1D80] cursor-pointer"
                    >
                      <CreditCard className="h-4 w-4 text-purple-200" />
                      <span>
                        Renew Online via PhonePe ({renewalMonths}{' '}
                        {renewalMonths === 1 ? 'Month' : 'Months'})
                      </span>
                    </button>
                  ) : null}
                  <p className="text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-2.5 leading-snug w-full">
                    <strong>Refund Guarantee:</strong> 100% refund within 5–7 working days on
                    technical errors or duplicate debits. Activated prepaid plans are non-refundable.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* VIEW 4: BOOK CONNECTION (₹300 CONFIRMATION ADJUSTED IN PLAN) */}
        {activeView === 'book' && (
          <section className="mx-auto max-w-5xl px-5 sm:px-6 py-8 lg:py-10">
            <div className="rounded-2xl border border-blue-200 bg-white p-6 sm:p-8 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#0B1F51]">
                    Book Connection @ ₹300 (Confirm with ₹300)
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    Enter your Name, Address &amp; Phone Number. ₹300 confirmation is 100% adjusted
                    directly in your selected broadband plan bill.
                  </p>
                </div>
                <p className="font-mono text-xs font-bold text-[#F96302] whitespace-nowrap">
                  {bookingStep === 'details'
                    ? 'Step 1 of 2 · Details'
                    : bookingStep === 'confirm_fee'
                      ? 'Step 2 of 2 · Online Pay'
                      : 'Confirmed'}
                </p>
              </div>

              {bookingStep === 'details' && (
                <form onSubmit={handleProceedToBookingFee} className="mt-6 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="book-plan" className="block text-xs font-semibold text-slate-700 mb-1">
                        Broadband Plan <span className="text-red-600">*</span>
                      </label>
                      <select
                        id="book-plan"
                        value={selectedPlanId}
                        onChange={(e) => {
                          const nextPlanId = e.target.value;
                          setSelectedPlanId(nextPlanId);
                          const chosen = broadbandPlans.find((p) => p.id === nextPlanId);
                          if (chosen) {
                            trackFirebasePlanSelection({
                              planId: chosen.id,
                              planName: chosen.name,
                              speedMbps: chosen.speedMbps,
                              priceInr: chosen.monthlyPrice,
                              billingCycle: bookingCycle,
                              source: 'website_booking_form',
                            });
                          }
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                        required
                      >
                        <option value="">-- Select Broadband Plan --</option>
                        {broadbandPlans.map((plan) => (
                          <option key={plan.id} value={plan.id}>
                            {plan.speedMbps} Mbps — {plan.audience}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="book-cycle" className="block text-xs font-semibold text-slate-700 mb-1">
                        Plan Duration <span className="text-red-600">*</span>
                      </label>
                      <select
                        id="book-cycle"
                        value={bookingCycle}
                        onChange={(e) => setBookingCycle(e.target.value as BillingCycle)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                        required
                      >
                        {selectedPlan.tenureRates.map((rate) => (
                          <option key={rate.cycle} value={rate.cycle}>
                            {rate.label} — ₹{rate.monthlyPrice}/mo
                            {rate.savePercent ? ` (Save ${rate.savePercent}%)` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="book-iptv" className="block text-xs font-semibold text-slate-700 mb-1">
                        One IPTV Add-on (Android TV / Fire Stick)
                      </label>
                      <select
                        id="book-iptv"
                        value={selectedIptvPackId}
                        onChange={(e) => setSelectedIptvPackId(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                      >
                        <option value="none">Fiber Broadband Only (No IPTV)</option>
                        {ONE_IPTV_PACKS.map((pack) => (
                          <option key={pack.id} value={pack.id}>
                            + {pack.name} ({pack.durationLabel} · ₹{pack.price})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="book-name" className="block text-xs font-semibold text-slate-700 mb-1">
                        Full Name <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="book-name"
                        type="text"
                        value={leadName}
                        onFocus={() => setIsBookingFieldFocused(true)}
                        onBlur={() => setIsBookingFieldFocused(false)}
                        onChange={(e) => {
                          setLeadName(e.target.value);
                          setLeadError('');
                          if (bookingLottieState === 'error') {
                            setBookingLottieState('default');
                            setBookingLottieStatus('');
                          }
                        }}
                        placeholder="Enter Full Name"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="book-mobile" className="block text-xs font-semibold text-slate-700 mb-1">
                        Phone Number <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="book-mobile"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={leadMobile}
                        onFocus={() => setIsBookingFieldFocused(true)}
                        onBlur={() => setIsBookingFieldFocused(false)}
                        onChange={(e) => {
                          setLeadMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                          setLeadError('');
                          if (bookingLottieState === 'error') {
                            setBookingLottieState('default');
                            setBookingLottieStatus('');
                          }
                        }}
                        placeholder="Enter 10-digit Mobile Number"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="book-whatsapp" className="block text-xs font-semibold text-slate-700 mb-1">
                        WhatsApp Number (Optional)
                      </label>
                      <input
                        id="book-whatsapp"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={leadWhatsapp}
                        onFocus={() => setIsBookingFieldFocused(true)}
                        onBlur={() => setIsBookingFieldFocused(false)}
                        onChange={(e) => {
                          setLeadWhatsapp(e.target.value.replace(/\D/g, '').slice(0, 10));
                          setLeadError('');
                          if (bookingLottieState === 'error') {
                            setBookingLottieState('default');
                            setBookingLottieStatus('');
                          }
                        }}
                        placeholder="10-digit WhatsApp Number"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="book-email" className="block text-xs font-semibold text-slate-700 mb-1">
                        Email Address (Optional)
                      </label>
                      <input
                        id="book-email"
                        type="email"
                        value={leadEmail}
                        onFocus={() => setIsBookingFieldFocused(true)}
                        onBlur={() => setIsBookingFieldFocused(false)}
                        onChange={(e) => {
                          setLeadEmail(e.target.value);
                          setLeadError('');
                          if (bookingLottieState === 'error') {
                            setBookingLottieState('default');
                            setBookingLottieStatus('');
                          }
                        }}
                        placeholder="Enter Email for Receipt"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* 1. GPS LOCATION RIGHT ABOVE BUILDING + BUILDING SELECTION (ONLY BUILDING NAME) + PIN CODE 421306 */}
                  <div className="rounded-xl border border-blue-300 bg-gradient-to-r from-blue-50 to-orange-50/50 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#0B1F51] flex items-center gap-1.5">
                          <Crosshair className="h-3.5 w-3.5 text-[#0D63C9]" />
                          <span>
                            Step 1: Instant GPS Location (Auto-Fill Building &amp; Area · PIN 421306 Only)
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Click GPS to instantly load your current Building Name, Area &amp; nearby
                          buildings in PIN <strong>421306</strong>.
                        </p>
                      </div>
                      <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-[#0B1F51]">
                        PIN 421306 Only
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleDetectMyGpsLocation}
                        disabled={gpsLookupBusy}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D63C9] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#0B4FB3] disabled:opacity-60 cursor-pointer"
                      >
                        {gpsLookupBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Crosshair className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {gpsLookupBusy
                            ? 'Detecting Current GPS Location...'
                            : 'Detect Current GPS Location'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleLoadOfficeNearbyGps(true)}
                        disabled={officeGpsLoading}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300 bg-white px-3 py-2 text-xs font-bold text-[#C2410C] hover:bg-orange-50 disabled:opacity-60 cursor-pointer"
                      >
                        {officeGpsLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Navigation className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {officeGpsLoading
                            ? 'Loading Office Nearby (421306)...'
                            : officeGpsBuildings.length > 0
                              ? `Near OneClick Office · 421306 (${officeGpsBuildings.length})`
                              : 'Near OneClick Office (421306)'}
                        </span>
                      </button>
                    </div>

                    {gpsDetectedNotice && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{gpsDetectedNotice}</span>
                        </div>
                        {typeof leadGpsLat === 'number' && typeof leadGpsLng === 'number' && (
                          <a
                            href={buildGoogleMapsUrl(leadGpsLat, leadGpsLng)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded bg-white border border-emerald-300 px-2 py-0.5 font-mono text-[10px] font-bold text-[#0D63C9] hover:bg-blue-50 shrink-0"
                          >
                            <MapPin className="h-3 w-3 text-[#F96302]" />
                            <span>
                              {leadGpsLat.toFixed(6)}, {leadGpsLng.toFixed(6)} · Maps
                            </span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    )}

                    {!gpsDetectedNotice &&
                      typeof leadGpsLat === 'number' &&
                      typeof leadGpsLng === 'number' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-[11px] font-semibold text-[#0B1F51]">
                          <span className="font-mono">
                            GPS Captured: {leadGpsLat.toFixed(6)}, {leadGpsLng.toFixed(6)}
                          </span>
                          <a
                            href={buildGoogleMapsUrl(leadGpsLat, leadGpsLng)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-[#0D63C9] hover:underline"
                          >
                            <span>Open on Google Maps</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      )}

                    {(gpsLookupError || officeGpsError) && (
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11px] font-semibold ${
                          gpsOutOfServiceError
                            ? 'border-red-300 bg-red-50 text-red-700'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <AlertCircle
                            className={`h-3.5 w-3.5 shrink-0 ${
                              gpsOutOfServiceError ? 'text-red-600' : 'text-amber-600'
                            }`}
                          />
                          <span>{gpsLookupError || officeGpsError}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleLoadOfficeNearbyGps(true)}
                          className="shrink-0 rounded-md bg-[#F96302] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#EA580C] cursor-pointer"
                        >
                          Load Near Office (421306)
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="book-building-select"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Select / Type Building Name (Kalyan East 421306 · Optional)
                        </label>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          Building Name Only
                        </span>
                      </div>

                      <select
                        id="book-building-select"
                        aria-label="Pick a building name from PIN 421306 GPS results (optional)"
                        value={
                          selectedBuilding &&
                          !allLoaded421306Buildings.some((b) => b.name === selectedBuilding)
                            ? '__manual__'
                            : selectedBuilding
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) {
                            setSelectedBuilding('');
                            return;
                          }
                          if (val === '__manual__') {
                            if (!selectedBuilding && placeSearchQuery.trim()) {
                              setSelectedBuilding(cleanBuildingNameOnly(placeSearchQuery));
                            }
                            setTimeout(() => document.getElementById('book-building-manual')?.focus(), 30);
                            return;
                          }
                          const found = allLoaded421306Buildings.find((b) => b.name === val);
                          if (found) {
                            applyGpsBuildingSelection(found);
                          }
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                      >
                        <option value="">
                          {allLoaded421306Buildings.length > 0
                            ? `-- Select Building Name (${allLoaded421306Buildings.length} Nearby in 421306) --`
                            : officeGpsLoading
                              ? '-- Loading Buildings via GPS (421306)... --'
                              : '-- Select or Type Building Name (421306) --'}
                        </option>
                        {allLoaded421306Buildings.map((b) => (
                          <option key={`sel421306-${b.placeId || b.name}`} value={b.name}>
                            {b.name}
                          </option>
                        ))}
                        <option value="__manual__">
                          + Building Not Matched? Type Building / Chawl Name Manually
                        </option>
                      </select>

                      <div className="flex gap-1.5">
                        <div className="relative flex-1">
                          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                          <input
                            id="book-building-search"
                            type="text"
                            value={placeSearchQuery}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setPlaceSearchQuery(nextVal);
                              const out = detectOutside421306Location(nextVal);
                              if (out) {
                                applyOutsideDetectionAlert(out, true);
                              } else if (gpsOutOfServiceError) {
                                setGpsOutOfServiceError(false);
                                setGpsLookupError('');
                                if (leadPincode && leadPincode !== '421306') {
                                  setLeadPincode('421306');
                                }
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSearchBuildingByName();
                              }
                            }}
                            placeholder="Search building / location (auto-detects PIN if outside 421306)..."
                            className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-8 py-2 text-xs text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                          />
                          {(placeSearchBusy || placeDetailsBusy || buildingNameSearchBusy) ? (
                            <Loader2 className="absolute right-2.5 top-2.5 h-3.5 w-3.5 animate-spin text-[#0D63C9]" />
                          ) : placeSearchQuery ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPlaceSearchQuery('');
                                setPlaceSuggestions([]);
                                setBuildingSearchResults([]);
                                setGpsOutOfServiceError(false);
                                setGpsLookupError('');
                                if (leadPincode && leadPincode !== '421306') {
                                  setLeadPincode('421306');
                                }
                              }}
                              aria-label="Clear building search"
                              className="absolute right-2 top-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSearchBuildingByName()}
                          disabled={buildingNameSearchBusy}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0B1F51] px-3 py-2 text-xs font-semibold text-white hover:bg-[#10296E] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                        >
                          <Search className="h-3.5 w-3.5" />
                          <span>Search</span>
                        </button>
                      </div>

                      {gpsOutOfServiceError && gpsLookupError && (
                        <div className="flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                          <span>{gpsLookupError}</span>
                        </div>
                      )}

                      {placeSearchQuery.trim().length >= 2 &&
                        !gpsOutOfServiceError &&
                        selectedBuilding.trim().toLowerCase() !== placeSearchQuery.trim().toLowerCase() && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-[11px]">
                            <span className="text-amber-900">
                              Building not matched? Use typed name directly:
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const out = detectOutside421306Location(placeSearchQuery);
                                if (out) {
                                  applyOutsideDetectionAlert(out, true);
                                  return;
                                }
                                const typed = cleanBuildingNameOnly(placeSearchQuery);
                                setSelectedBuilding(typed);
                                setLeadPincode('421306');
                                setGpsLookupError('');
                                setGpsOutOfServiceError(false);
                                setLeadError('');
                                setGpsDetectedNotice(`Manual Building set: ${typed}`);
                              }}
                              className="rounded bg-[#F96302] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#EA580C] cursor-pointer"
                            >
                              Use "{placeSearchQuery.trim()}" as Building
                            </button>
                          </div>
                        )}

                      <div>
                        <label
                          htmlFor="book-building-manual"
                          className="block text-[11px] font-semibold text-slate-600 mb-1"
                        >
                          Building Name (Auto-Filled by GPS · Or Type Manually if not matched)
                        </label>
                        <input
                          id="book-building-manual"
                          type="text"
                          value={selectedBuilding}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setSelectedBuilding(nextVal);
                            setLeadError('');
                            const out = detectOutside421306Location(nextVal);
                            if (out) {
                              applyOutsideDetectionAlert(out, true);
                            } else {
                              setGpsLookupError('');
                              setGpsOutOfServiceError(false);
                              if (leadPincode && leadPincode !== '421306') {
                                setLeadPincode('421306');
                              }
                            }
                          }}
                          placeholder="Building Name only (e.g. Nishank Apartment, Sai Krupa Chawl)..."
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0B1F51] focus:border-[#0D63C9] focus:outline-none"
                        />
                      </div>

                      {placeSuggestions.length > 0 && (
                        <div className="mt-1 rounded-lg border border-blue-200 bg-white shadow-md divide-y divide-slate-100 max-h-52 overflow-y-auto">
                          {placeSuggestions.map((s) => (
                            <button
                              key={s.placeId}
                              type="button"
                              onClick={() => handleSelectPlaceSuggestion(s)}
                              className="w-full px-3 py-2 text-left hover:bg-blue-50 transition-colors cursor-pointer flex items-start justify-between gap-2"
                            >
                              <div>
                                <p className="text-xs font-semibold text-[#0B1F51]">{s.mainText}</p>
                                {s.secondaryText && (
                                  <p className="text-[11px] text-slate-500">{s.secondaryText}</p>
                                )}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <label htmlFor="book-pin" className="block text-xs font-semibold text-slate-700 mb-1">
                        PIN Code (421306 Only) <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="book-pin"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={leadPincode}
                        onChange={(e) => {
                          const nextPin = e.target.value.replace(/\D/g, '').slice(0, 6);
                          setLeadPincode(nextPin);
                          setLeadError('');
                          if (nextPin === '421306') {
                            setGpsOutOfServiceError(false);
                            setGpsLookupError('');
                          }
                        }}
                        placeholder="Enter 421306"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                        required
                      />
                      {leadPincode.length === 6 && leadPincode !== '421306' && (
                        <div className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-red-300 bg-red-50 px-2.5 py-2 text-xs font-semibold text-red-700">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                          <span>
                            {pinLookupBusy && !getKnownPinLabel(leadPincode)
                              ? `Detecting location for PIN ${leadPincode}... Not available in this area.`
                              : formatNotAvailablePinMessage(leadPincode)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Live GPS Nearby Buildings & Office Near List (Always Visible · PIN 421306) */}
                  {(() => {
                    const areaFilteredList =
                      leadArea && leadArea !== 'Other Area'
                        ? allLoaded421306Buildings.filter(
                            (b) => getBuildingCanonicalArea(b).toLowerCase() === leadArea.toLowerCase()
                          )
                        : [];
                    const activeBuildingsList =
                      nearbyListTab === 'search' && buildingSearchResults.length > 0
                        ? buildingSearchResults
                        : nearbyListTab === 'gps' && gpsNearbyBuildings.length > 0
                          ? gpsNearbyBuildings
                          : nearbyListTab === 'area' && (areaQuickBuildings.length > 0 || areaFilteredList.length > 0)
                            ? (areaQuickBuildings.length > 0 ? areaQuickBuildings : areaFilteredList)
                            : nearbyListTab === 'office' && officeGpsBuildings.length > 0
                              ? officeGpsBuildings
                              : allLoaded421306Buildings;

                    return (
                      <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold text-[#0B1F51] flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-[#F96302]" />
                            <span>
                              Nearby Buildings &amp; Societies (Office Near · GPS · PIN 421306)
                            </span>
                          </p>
                          <span className="rounded bg-white border border-blue-200 px-2 py-0.5 font-mono text-[10px] font-bold text-[#0D63C9]">
                            PIN 421306 · {activeBuildingsList.length} Buildings
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {gpsNearbyBuildings.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setNearbyListTab('gps')}
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                                nearbyListTab === 'gps'
                                  ? 'border-[#0D63C9] bg-[#0D63C9] text-white'
                                  : 'border-blue-200 bg-white text-[#0B1F51] hover:bg-blue-50'
                              }`}
                            >
                              Near My GPS ({gpsNearbyBuildings.length})
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setNearbyListTab('office');
                              if (officeGpsBuildings.length === 0) void handleLoadOfficeNearbyGps(true);
                            }}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                              nearbyListTab === 'office'
                                ? 'border-[#F96302] bg-[#F96302] text-white'
                                : 'border-orange-200 bg-white text-[#C2410C] hover:bg-orange-50'
                            }`}
                          >
                            Near OneClick Office ({officeGpsBuildings.length})
                          </button>
                          {leadArea && leadArea !== 'Other Area' && (
                            <button
                              type="button"
                              onClick={() => {
                                setNearbyListTab('area');
                                if (areaQuickBuildings.length === 0) void fetchBuildingsForQuickArea(leadArea);
                              }}
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                                nearbyListTab === 'area'
                                  ? 'border-[#0B1F51] bg-[#0B1F51] text-white'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {leadArea} ({areaQuickBuildings.length || areaFilteredList.length})
                            </button>
                          )}
                          {buildingSearchResults.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setNearbyListTab('search')}
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                                nearbyListTab === 'search'
                                  ? 'border-indigo-700 bg-indigo-700 text-white'
                                  : 'border-indigo-200 bg-white text-indigo-800 hover:bg-indigo-50'
                              }`}
                            >
                              Search Results ({buildingSearchResults.length})
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setNearbyListTab('all')}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                              nearbyListTab === 'all'
                                ? 'border-[#0B1F51] bg-[#0B1F51] text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            All 421306 ({allLoaded421306Buildings.length})
                          </button>
                        </div>

                        {(officeGpsLoading || gpsLookupBusy || areaQuickBuildingsLoading || buildingNameSearchBusy) &&
                        activeBuildingsList.length === 0 ? (
                          <div className="flex items-center gap-2 py-3 text-xs font-medium text-[#0D63C9]">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Loading live GPS buildings in Kalyan East (PIN 421306)...</span>
                          </div>
                        ) : activeBuildingsList.length > 0 ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                            {activeBuildingsList.slice(0, 30).map((b) => {
                              const active = selectedBuilding === b.name;
                              const bArea = getBuildingCanonicalArea(b) || 'Kalyan East';
                              return (
                                <button
                                  key={`vis421306-${nearbyListTab}-${b.placeId || b.name}`}
                                  type="button"
                                  onClick={() => handleToggleOptionalBuilding(b)}
                                  className={`rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                                    active
                                      ? 'border-[#F96302] bg-[#F96302] text-white shadow-xs'
                                      : 'border-blue-200/80 bg-white text-[#0B1F51] hover:border-[#0D63C9] hover:bg-blue-50/70'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold truncate">{b.name}</p>
                                    <p
                                      className={`text-[10px] truncate mt-0.5 ${
                                        active ? 'text-orange-100' : 'text-slate-500'
                                      }`}
                                    >
                                      {bArea} · PIN 421306
                                    </p>
                                  </div>
                                  {typeof b.distanceKm === 'number' && (
                                    <span
                                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold whitespace-nowrap ${
                                        active
                                          ? 'bg-white/20 text-white'
                                          : 'bg-slate-100 text-slate-600'
                                      }`}
                                    >
                                      {b.distanceKm < 1
                                        ? `${Math.round(b.distanceKm * 1000)}m`
                                        : `${b.distanceKm.toFixed(1)}km`}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-600">
                            <span>No buildings loaded in this tab yet.</span>
                            <button
                              type="button"
                              onClick={() => void handleLoadOfficeNearbyGps(true)}
                              className="rounded-md bg-[#0D63C9] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#0B4FB3] cursor-pointer"
                            >
                              Load Near Office (421306)
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* 2. AREA SECTION SECOND (In place of Building Finder · Shows OneClick Office Installation Time on Every Area) */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label
                          htmlFor="book-area"
                          className="text-xs font-bold text-[#0B1F51] flex items-center gap-1.5"
                        >
                          <MapPin className="h-3.5 w-3.5 text-[#0D63C9]" />
                          <span>
                            Select Area in Kalyan East (421306 · With Office Installation Time){' '}
                            <span className="text-red-600">*</span>
                          </span>
                        </label>
                        <p className="text-[11px] text-slate-600">
                          Nearby OneClick Office (Hanuman Nagar, PIN 421306) installation timeline
                          (hours / days) is listed for every area below.
                        </p>
                      </div>
                      {selectedBuilding && leadArea ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                          <span>
                            {leadArea} · Install: {getAreaInstallEta(leadArea)}
                          </span>
                        </span>
                      ) : leadArea ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2 py-0.5 text-[10px] font-bold text-[#0B1F51]">
                          <Clock className="h-3 w-3 text-[#F96302]" />
                          <span>
                            {leadArea} · Install: {getAreaInstallEta(leadArea)}
                          </span>
                        </span>
                      ) : officeGpsLoading ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#0D63C9]">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          <span>Fetching PIN 421306 Areas &amp; Buildings from GPS...</span>
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="book-area"
                        className="sr-only"
                      >
                        Select Area
                      </label>
                      <select
                        id="book-area"
                        value={leadArea}
                        onChange={(e) => {
                          const val = e.target.value;
                          handleSelectBookingArea(val, true);
                          if (val === 'Other Area') {
                            setTimeout(() => document.getElementById('book-custom-area')?.focus(), 40);
                          }
                        }}
                        className="w-full sm:flex-1 min-w-0 sm:min-w-[220px] rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                        required
                      >
                        <option value="">-- Select Your Area (With Office Install Time) --</option>
                        {mergedQuickAreaOptions.map((loc) => (
                          <option key={loc.area} value={loc.area}>
                            {loc.area} — Install: {loc.installEta}
                            {loc.gpsCount > 0 ? ` (${loc.gpsCount} GPS bldgs)` : ''}
                          </option>
                        ))}
                        <option value="Other Area">
                          + Area Not in List? Type Your Area Name Manually (421306 · 1–2 Days)
                        </option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectBookingArea('Other Area', false);
                          setTimeout(() => document.getElementById('book-custom-area')?.focus(), 40);
                        }}
                        className={`rounded-lg border px-3 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          leadArea === 'Other Area'
                            ? 'border-[#0B1F51] bg-[#0B1F51] text-white'
                            : 'border-blue-300 bg-white text-[#0D63C9] hover:bg-blue-50'
                        }`}
                      >
                        Type Area Manually
                      </button>
                    </div>

                    {leadArea === 'Other Area' && (
                      <div className="rounded-lg border border-blue-200 bg-white p-3 space-y-1.5">
                        <label
                          htmlFor="book-custom-area"
                          className="block text-xs font-bold text-[#0B1F51]"
                        >
                          Type Your Area / Locality Name (PIN 421306){' '}
                          <span className="text-red-600">*</span>
                        </label>
                        <input
                          id="book-custom-area"
                          type="text"
                          value={customArea}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setCustomArea(nextVal);
                            setLeadError('');
                            const out = detectOutside421306Location(nextVal);
                            if (out) {
                              applyOutsideDetectionAlert(out, true);
                            } else if (gpsOutOfServiceError) {
                              setGpsOutOfServiceError(false);
                              setGpsLookupError('');
                              if (leadPincode && leadPincode !== '421306') {
                                setLeadPincode('421306');
                              }
                            }
                          }}
                          placeholder="Type your area / locality / chowk name (e.g. Anand Nagar, Ganesh Nagar, Gavdevi)..."
                          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                          required
                        />
                        <p className="text-[11px] text-slate-500">
                          OneClick Office Install Time (PIN 421306 custom area):{' '}
                          <strong className="text-emerald-700">Same Day / 1–2 Days</strong>
                        </p>
                      </div>
                    )}

                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold text-[#0B1F51]">
                          Quick Select Area (PIN 421306 · Installation Time from OneClick Office):
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                          {mergedQuickAreaOptions.map((loc) => {
                            const active = leadArea === loc.area;
                            return (
                              <button
                                key={loc.area}
                                type="button"
                                onClick={() => handleSelectBookingArea(loc.area, true)}
                                className={`rounded-lg border px-2.5 py-1.5 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                                  active
                                    ? 'border-[#0B1F51] bg-[#0B1F51] text-white shadow-xs'
                                    : 'border-blue-200 bg-white text-[#0B1F51] hover:bg-blue-50'
                                }`}
                              >
                                <span className="text-[11px] font-semibold truncate">
                                  {loc.area}
                                  {loc.gpsCount > 0 ? ` (${loc.gpsCount})` : ''}
                                </span>
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                                    active
                                      ? 'bg-emerald-400/20 text-emerald-200'
                                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  }`}
                                >
                                  {loc.installEta}
                                </span>
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectBookingArea('Other Area', false);
                              setTimeout(() => document.getElementById('book-custom-area')?.focus(), 40);
                            }}
                            className={`rounded-lg border border-dashed px-2.5 py-1.5 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                              leadArea === 'Other Area'
                                ? 'border-[#0B1F51] bg-[#0B1F51] text-white shadow-xs'
                                : 'border-orange-300 bg-orange-50/60 text-[#C2410C] hover:bg-orange-100'
                            }`}
                          >
                            <span className="text-[11px] font-semibold truncate">
                              + Other Area (Type Name)
                            </span>
                            <span className="shrink-0 rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 whitespace-nowrap">
                              1–2 Days
                            </span>
                          </button>
                        </div>
                      </div>

                      {leadArea && leadArea !== 'Other Area' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-slate-600">
                          {areaQuickBuildingsLoading ? (
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#0D63C9]">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              <span>Loading PIN 421306 GPS buildings in {leadArea}...</span>
                            </span>
                          ) : (
                            <span>
                              Office Install Time for <strong>{leadArea}</strong>:{' '}
                              <strong className="text-emerald-700">{getAreaInstallEta(leadArea)}</strong>
                              {selectedAreaBuildingCount > 0
                                ? ` · ${selectedAreaBuildingCount} GPS building(s) in Building Name list above`
                                : ''}
                            </span>
                          )}
                          {!areaQuickBuildingsLoading && (
                            <button
                              type="button"
                              onClick={() => fetchBuildingsForQuickArea(leadArea, true)}
                              className="font-semibold text-[#0D63C9] hover:underline cursor-pointer"
                            >
                              {selectedAreaBuildingCount > 0
                                ? `Refresh ${leadArea} Buildings`
                                : `Find Buildings in ${leadArea} (GPS)`}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                  {/* Full Installation Address Textarea */}
                  <div className="space-y-2">
                    <label htmlFor="book-address" className="block text-xs font-semibold text-slate-700">
                      Full Installation Address <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      id="book-address"
                      rows={3}
                      value={leadAddress}
                      onChange={(e) => setLeadAddress(e.target.value)}
                      placeholder="Type Flat / Room No., Floor, Building / Chawl, Landmark..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                      required
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      {selectedBuilding && (
                        <>
                          Building: <strong className="text-[#0B1F51]">{selectedBuilding}</strong> ·{' '}
                        </>
                      )}
                      Selected Area:{' '}
                      <strong className="text-[#0B1F51]">
                        {(leadArea === 'Other Area' ? customArea.trim() : leadArea) ||
                          'Select or type above'}
                      </strong>
                      {((leadArea === 'Other Area' && customArea.trim()) ||
                        (leadArea && leadArea !== 'Other Area')) && (
                        <>
                          {' '}
                          (
                          <span className="font-semibold text-emerald-700">
                            Install:{' '}
                            {leadArea === 'Other Area'
                              ? 'Same Day / 1–2 Days'
                              : getAreaInstallEta(leadArea)}
                          </span>
                          )
                        </>
                      )}{' '}
                      · PIN <span className="font-mono">{leadPincode || 'Not entered'}</span>
                    </p>
                  </div>

                  {/* KYC Documents Upload & Camera Capture Section (Aadhaar Card Mandatory · JPG / PDF / Camera · Max 5 MB) */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs sm:text-sm font-bold text-[#0B1F51] flex items-center gap-1.5">
                          <FileText className="h-4 w-4 text-[#0D63C9]" />
                          <span>
                            KYC Documents &amp; Auto-Scan (Aadhaar Card Required * · Max 5 MB)
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Upload <strong>JPG / PDF</strong> or click a live photo via{' '}
                          <strong>Camera</strong>. At least <strong>Aadhaar Card</strong> is mandatory to continue.
                        </p>
                      </div>
                      <span
                        className={`rounded-md px-2 py-1 text-[11px] font-bold whitespace-nowrap ${
                          aadharDoc
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {aadharDoc ? 'Aadhaar Uploaded ✓' : 'Aadhaar Required *'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {[
                        {
                          id: 'doc-aadhar',
                          slotType: 'aadhar' as const,
                          title: 'Aadhaar Card',
                          subtitle: 'Photo / Camera (Auto-Compressed)',
                          required: true,
                          badgeText: 'Required *',
                          doc: aadharDoc,
                          onSet: setAadharDoc,
                        },
                        {
                          id: 'doc-pan',
                          slotType: 'pan' as const,
                          title: 'PAN Card',
                          subtitle: 'Photo / Camera (Auto-Compressed)',
                          required: false,
                          badgeText: 'Optional',
                          doc: panDoc,
                          onSet: setPanDoc,
                        },
                        {
                          id: 'doc-light-bill',
                          slotType: 'light_bill' as const,
                          title: 'Light Bill (Electricity)',
                          subtitle: 'Photo / Camera (Auto-Compressed)',
                          required: false,
                          badgeText: 'Optional',
                          doc: lightBillDoc,
                          onSet: setLightBillDoc,
                        },
                        {
                          id: 'doc-voter-id',
                          slotType: 'voter_id' as const,
                          title: 'Voter ID',
                          subtitle: 'Photo / Camera (Auto-Compressed)',
                          required: false,
                          badgeText: 'Optional',
                          doc: voterIdDoc,
                          onSet: setVoterIdDoc,
                        },
                      ].map((slot) => (
                        <div
                          key={slot.id}
                          className={`rounded-lg border p-3 bg-white flex flex-col justify-between gap-2.5 ${
                            slot.doc
                              ? 'border-emerald-300 bg-emerald-50/30'
                              : slot.required
                                ? 'border-red-200'
                                : 'border-slate-200'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1.5">
                              <label
                                htmlFor={slot.id}
                                className="text-xs font-bold text-slate-900"
                              >
                                {slot.title}
                                {slot.required && <span className="text-red-600 ml-0.5">*</span>}
                              </label>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  slot.required
                                    ? 'bg-red-50 text-red-700 border border-red-200'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {slot.badgeText}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">{slot.subtitle}</p>
                          </div>

                          {scanningDocSlot === slot.slotType && (
                            <div className="rounded bg-blue-50 border border-blue-200 px-2 py-1.5 text-[11px] font-semibold text-[#0D63C9] flex items-center gap-1.5">
                              <RefreshCw className="h-3 w-3 animate-spin shrink-0" />
                              <span>Scanning KYC details...</span>
                            </div>
                          )}

                          {slot.doc ? (
                            <div className="space-y-1.5">
                              {slot.doc.dataUrl && slot.doc.fileType?.startsWith('image/') && (
                                <img
                                  src={slot.doc.dataUrl}
                                  alt={slot.title}
                                  className="h-20 w-full rounded border border-slate-200 object-cover"
                                />
                              )}
                              <div className="flex items-center justify-between gap-1.5 rounded bg-emerald-50 border border-emerald-200 px-2 py-1 text-[11px] text-emerald-800">
                                <span className="truncate font-medium" title={slot.doc.fileName}>
                                  {slot.doc.fileName} ({slot.doc.fileSizeKb || 1} KB)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => slot.onSet(undefined)}
                                  className="text-red-600 hover:text-red-800 shrink-0 cursor-pointer"
                                  aria-label={`Remove ${slot.title}`}
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleOpenCameraForSlot(slot.slotType)}
                                className="inline-flex items-center justify-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2 py-2 text-[11px] font-semibold text-[#0B1F51] cursor-pointer transition-colors"
                              >
                                <Camera className="h-3.5 w-3.5 text-[#0D63C9] shrink-0" />
                                <span>Camera</span>
                              </button>
                              <label
                                htmlFor={slot.id}
                                className="inline-flex items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 px-2 py-2 text-[11px] font-semibold text-[#0B1F51] cursor-pointer transition-colors"
                              >
                                <Upload className="h-3.5 w-3.5 text-[#0D63C9] shrink-0" />
                                <span>Photo / PDF</span>
                                <input
                                  id={slot.id}
                                  type="file"
                                  accept="image/*,.pdf,application/pdf"
                                  className="sr-only"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (!file) return;
                                    await handleUploadAndScanKycDoc(
                                      slot.slotType,
                                      file,
                                      slot.onSet
                                    );
                                  }}
                                />
                              </label>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Live Scanned Customer KYC Details Preview & Edit Box (Sent to Operator Portal) */}
                    {(aadharDoc || panDoc || lightBillDoc || voterIdDoc || scannedKycDetails.scannedAt) && (
                        <div className="rounded-xl border border-emerald-200 bg-white p-3.5 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                            <p className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                              <ShieldCheck className="h-4 w-4 text-emerald-600" />
                              <span>
                                Scanned Customer KYC Details (Saved for Operator Portal)
                              </span>
                            </p>
                            {scannedKycDetails.sourceDocuments &&
                              scannedKycDetails.sourceDocuments.length > 0 && (
                                <span className="text-[11px] font-semibold text-emerald-700">
                                  Scanned: {scannedKycDetails.sourceDocuments.join(' · ')}
                                </span>
                              )}
                          </div>

                          {scannedKycDetails.scanError && (
                            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                              {scannedKycDetails.scanError}
                            </p>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Scanned Name (KYC)
                              </label>
                              <input
                                type="text"
                                value={scannedKycDetails.fullName || ''}
                                onChange={(e) =>
                                  setScannedKycDetails((prev) => ({
                                    ...prev,
                                    fullName: e.target.value,
                                  }))
                                }
                                placeholder="Auto-filled from document"
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Aadhaar Number
                              </label>
                              <input
                                type="text"
                                value={scannedKycDetails.aadharNumber || ''}
                                onChange={(e) =>
                                  setScannedKycDetails((prev) => ({
                                    ...prev,
                                    aadharNumber: e.target.value,
                                  }))
                                }
                                placeholder="XXXX XXXX XXXX"
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                PAN Number
                              </label>
                              <input
                                type="text"
                                value={scannedKycDetails.panNumber || ''}
                                onChange={(e) =>
                                  setScannedKycDetails((prev) => ({
                                    ...prev,
                                    panNumber: e.target.value.toUpperCase(),
                                  }))
                                }
                                placeholder="ABCDE1234F"
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs uppercase text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Father / Husband Name
                              </label>
                              <input
                                type="text"
                                value={scannedKycDetails.fatherOrHusbandName || ''}
                                onChange={(e) =>
                                  setScannedKycDetails((prev) => ({
                                    ...prev,
                                    fatherOrHusbandName: e.target.value,
                                  }))
                                }
                                placeholder="Auto-filled if printed"
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Date of Birth / Gender
                              </label>
                              <input
                                type="text"
                                value={[scannedKycDetails.dateOfBirth, scannedKycDetails.gender]
                                  .filter(Boolean)
                                  .join(' · ')}
                                onChange={(e) =>
                                  setScannedKycDetails((prev) => ({
                                    ...prev,
                                    dateOfBirth: e.target.value,
                                    gender: '',
                                  }))
                                }
                                placeholder="DD/MM/YYYY"
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Light Bill Consumer No.
                              </label>
                              <input
                                type="text"
                                value={scannedKycDetails.consumerNumber || ''}
                                onChange={(e) =>
                                  setScannedKycDetails((prev) => ({
                                    ...prev,
                                    consumerNumber: e.target.value,
                                  }))
                                }
                                placeholder="Optional Consumer ID"
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                              />
                            </div>
                          </div>

                          {scannedKycDetails.address && (
                            <p className="text-[11px] text-slate-600 bg-slate-50 rounded px-2.5 py-1.5 border border-slate-200">
                              <strong className="text-slate-800">Scanned KYC Address:</strong>{' '}
                              {scannedKycDetails.address}
                              {scannedKycDetails.pincode ? ` (PIN ${scannedKycDetails.pincode})` : ''}
                            </p>
                          )}
                        </div>
                      )}

                    {docUploadError && (
                      <p className="text-xs font-medium text-red-600">{docUploadError}</p>
                    )}
                  </div>

                  <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-4 text-xs space-y-1.5">
                    <div className="flex justify-between text-slate-700">
                      <span>
                        Selected Plan ({selectedPlan.speedMbps} Mbps · {selectedTenureRate.label}
                        {selectedIptvPack ? ` + ${selectedIptvPack.name}` : ''})
                      </span>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatINR(combinedBookingPlanTotal)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#EA580C] font-semibold">
                      <span>Booking Confirmation Payable Now</span>
                      <span className="font-mono tabular-nums">₹300.00</span>
                    </div>
                    <div className="flex justify-between text-slate-700 border-t border-orange-200 pt-1.5">
                      <span>Remaining Balance (Pay on Website/App &amp; Download Bill)</span>
                      <span className="font-mono font-bold text-[#0B1F51] tabular-nums">
                        {formatINR(balanceAfterBookingFee)}
                      </span>
                    </div>
                  </div>

                  <BetweenInputsLottieBadge
                    state={
                      bookingLottieState === 'error'
                        ? 'error'
                        : bookingLottieState === 'success'
                          ? 'success'
                          : isBookingFieldFocused ||
                              leadName.trim() ||
                              leadMobile.trim() ||
                              leadWhatsapp.trim() ||
                              leadEmail.trim()
                            ? 'scan'
                            : 'default'
                    }
                    statusText={
                      bookingLottieStatus ||
                      (isBookingFieldFocused ||
                      leadName.trim() ||
                      leadMobile.trim() ||
                      leadWhatsapp.trim() ||
                      leadEmail.trim()
                        ? 'Validating booking contact details...'
                        : undefined)
                    }
                  />

                  {leadError && (
                    <p role="alert" className="text-xs text-red-700">
                      {leadError}
                    </p>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-slate-500">
                      Need help? Call <span className="font-mono font-semibold">{COMPANY_INFO.supportPhone}</span>
                    </span>
                    <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          saveBookingLeadIfDetailsFilled();
                          const cleanMob = leadMobile.replace(/\D/g, '').slice(-10);
                          const effectiveArea =
                            (leadArea === 'Other Area' ? customArea.trim() : leadArea.trim()) ||
                            selectedBuilding.trim() ||
                            'Kalyan East';
                          const fullAddressText = [selectedBuilding.trim(), leadAddress.trim(), effectiveArea]
                            .filter(Boolean)
                            .join(', ');
                          logActivity({
                            category: 'action',
                            level: 'success',
                            eventType: 'whatsapp_owner_shared',
                            title: `Booking Details Sent on Owner WhatsApp: ${leadName.trim() || 'Subscriber'}`,
                            message: `${leadName.trim() || 'Subscriber'} (${cleanMob || 'No Mobile'}) shared booking form details directly to Company Owner (+${OWNER_WHATSAPP_NUMBER}).`,
                            customerName: leadName.trim() || undefined,
                            customerMobile: cleanMob || undefined,
                            locationArea: fullAddressText,
                            planName: getBookingPlanLabel(),
                            paymentAmount: 300,
                            paymentMethod: 'WhatsApp to Owner',
                            page: 'Full Booking Form',
                          });
                          launchWhatsappUrl(
                            buildOwnerDirectWhatsAppUrl({
                              flowTitle: 'New Fiber Connection Booking (₹300)',
                              fullName: leadName.trim() || loggedInCustomer?.name || 'New Customer',
                              mobile: cleanMob || loggedInCustomer?.mobile,
                              userId: loggedInCustomer?.userId,
                              areaOrAddress: fullAddressText,
                              pincode: leadPincode.trim() || '421306',
                              planName: getBookingPlanLabel(),
                              amount: 300,
                              sourceLabel: 'Full Connection Booking Form',
                            })
                          );
                        }}
                        className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-4 py-2.5 text-xs sm:text-sm font-bold text-white whitespace-nowrap cursor-pointer"
                      >
                        <MessageCircle className="h-4 w-4 shrink-0" />
                        <span>Share on Owner WhatsApp (7208749934)</span>
                      </button>
                      <button
                        type="submit"
                        disabled={bookingSubmitting}
                        className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#F96302] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#EA580C] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                      >
                        <span>{bookingSubmitting ? 'Verified...' : 'Confirm with ₹300'}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {bookingStep === 'confirm_fee' && (
                <div className="mt-6 space-y-5">
                  {/* APPLICANT & FEE SUMMARY BAR */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0B1F51]">
                        {selectedPlan.name} ({selectedTenureRate.label})
                      </p>
                      <p className="text-[11px] text-slate-600">
                        Applicant: <strong>{leadName}</strong> ({leadMobile}) · Area:{' '}
                        <strong>
                          {leadArea === 'Other Area' ? customArea.trim() || 'Kalyan East' : leadArea}
                        </strong>
                        {selectedBuilding ? ` · Building: ${selectedBuilding}` : ''}
                      </p>
                      {bookingPaytmSession && (
                        <p className="mt-1 font-mono text-[11px] text-[#002970]">
                          Order: {bookingPaytmSession.orderId} · Tracking:{' '}
                          {bookingPaytmSession.trackingNumber}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Booking / Installation Fee
                      </p>
                      <p className="font-mono text-xl font-extrabold text-[#002970]">
                        ₹{COMPANY_INFO.bookingFeeAmount}.00
                      </p>
                    </div>
                  </div>

                  {/* PHONEPE STANDARD CHECKOUT ONLINE PAYMENT PANEL */}
                  <div className="rounded-2xl border border-[#5F259F]/25 bg-slate-50 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B1F51]">
                        <ShieldCheck className="h-4 w-4 text-[#5F259F] shrink-0" />
                        <span>Direct Online Payment via PhonePe Standard Checkout</span>
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-700">
                        All-Inclusive Price (No Hidden Charges)
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      Complete your new fiber broadband booking online using PhonePe UPI, Debit/Credit
                      Cards, or NetBanking. Bookings canceled before fiber installation/activation are
                      eligible for a 100% refund within 5–7 working days.
                    </p>

                    <button
                      type="button"
                      onClick={() =>
                        openBooking300Popup({
                          prefillArea: [
                            selectedBuilding.trim(),
                            leadAddress.trim(),
                            leadArea === 'Other Area' ? customArea.trim() : leadArea.trim(),
                          ]
                            .filter(Boolean)
                            .join(', '),
                          sourceLabel: 'Booking Page — PhonePe Online Checkout',
                          planName: getBookingPlanLabel(),
                        })
                      }
                      className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#5F259F] hover:bg-[#4B1D80] px-5 py-3.5 text-sm font-bold text-white shadow-sm transition-colors cursor-pointer"
                    >
                      <CreditCard className="h-4 w-4 shrink-0" />
                      <span>Proceed to Pay Online (PhonePe UPI, Cards, NetBanking)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        launchDirectUpiApp({
                          amount: COMPANY_INFO.bookingFeeAmount,
                          trackingId: bookingPaytmSession?.trackingNumber || 'NEWBOOK300',
                        })
                      }
                      className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F96302] via-orange-500 to-amber-500 hover:from-[#EA580C] hover:to-amber-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-md shadow-orange-500/20 transition-all cursor-pointer"
                    >
                      <Zap className="h-4 w-4 text-yellow-200 shrink-0" />
                      <span>
                        Pay Instantly via GPay / PhonePe / Paytm · ₹{COMPANY_INFO.bookingFeeAmount}
                      </span>
                    </button>
                  </div>

                  {/* SECONDARY FALLBACK: PAY AT INSTALLATION */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-slate-700">
                      <p className="font-bold text-[#0B1F51]">
                        Prefer paying ₹{COMPANY_INFO.bookingFeeAmount} during fiber installation?
                      </p>
                      <p className="mt-0.5 text-slate-600">
                        Submit your booking request now and pay our technician on arrival.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        saveBookingLeadIfDetailsFilled();
                        handleSubmitConnectionBooking();
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#F96302] bg-white hover:bg-orange-50 px-4 py-2.5 text-xs font-bold text-[#F96302] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Confirm Booking &amp; Get Tracking ID</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {leadError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 flex items-start gap-2"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{leadError}</span>
                    </div>
                  )}

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 leading-snug">
                    <strong>Refund Policy:</strong> Bookings canceled before fiber installation or
                    activation are eligible for a 100% refund within 5–7 working days to the
                    original payment method. Activated prepaid plans are non-refundable.
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        setLeadError('');
                        setBookingPaytmError('');
                        setBookingPaytmVerifyError('');
                        setBookingStep('details');
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      ← Edit Details
                    </button>
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                      <Lock className="h-3.5 w-3.5 text-emerald-600" />
                      <span>{COMPANY_INFO.brandShort} · PhonePe Standard Checkout</span>
                    </span>
                  </div>
                </div>
              )}

              {bookingStep === 'confirmed' && confirmedBooking && (() => {
                const dispatch = buildBookingDispatchLinks(confirmedBooking);
                const trackingId =
                  confirmedBooking.trackingNumber || confirmedBooking.transactionRef || confirmedBooking.bookingRef;
                const generatedBookingBill =
                  confirmedBooking.generatedBillId && findBillById
                    ? findBillById(confirmedBooking.generatedBillId)
                    : null;
                const isBookingPaytmVerified = Boolean(confirmedBooking.bookingPaid);
                const isBookingPaytmPending =
                  confirmedBooking.paymentMethod === 'Paytm' && !confirmedBooking.bookingPaid;
                return (
                  <div className="mt-6 space-y-5">
                    {/* FRONT-AND-CENTER AUTO-GENERATED BILL BANNER ON CURRENT PAYMENT */}
                    {generatedBookingBill && (
                      <div className="rounded-xl border-2 border-[#0B1F51] bg-gradient-to-r from-[#0B1F51] to-[#1D4ED8] p-4 sm:p-5 text-white shadow-md space-y-3">
                        <div className="space-y-1">
                          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            <span>Booking Receipt &amp; Bill Generated Automatically</span>
                          </p>
                          <p className="font-display text-lg font-bold">
                            Official Bill Ready:{' '}
                            <span className="font-mono">{generatedBookingBill.invoiceNumber}</span> · ₹300.00
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => onViewInvoice(generatedBookingBill)}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#F96302] hover:bg-[#EA580C] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors cursor-pointer"
                          >
                            <FileText className="h-4 w-4" />
                            <span>View Generated Bill</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadInvoiceFile(generatedBookingBill, loggedInCustomer)}
                            className="inline-flex items-center gap-2 rounded-lg bg-white hover:bg-blue-50 px-4 py-2.5 text-sm font-bold text-[#0B1F51] shadow-sm transition-colors cursor-pointer"
                          >
                            <Download className="h-4 w-4" />
                            <span>Download Bill</span>
                          </button>
                          <a
                            href={buildBillWhatsAppShareUrl(generatedBookingBill, loggedInCustomer)}
                            {...getNativeExternalLinkProps(isAppMode)}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors cursor-pointer"
                          >
                            <MessageCircle className="h-4 w-4" />
                            <span>Share on WhatsApp</span>
                          </a>
                        </div>
                      </div>
                    )}

                    <div
                      className={`rounded-xl border-2 p-5 space-y-3 ${
                        isBookingPaytmVerified
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                          : isBookingPaytmPending
                            ? 'border-amber-300 bg-amber-50 text-amber-950'
                            : 'border-blue-300 bg-blue-50 text-blue-950'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                        <div className="flex items-center gap-2">
                          {isBookingPaytmVerified ? (
                            <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" />
                          ) : (
                            <Clock className="h-5 w-5 text-amber-700 shrink-0" />
                          )}
                          <span>
                            {isBookingPaytmVerified
                              ? 'Payment Successful — Online Payment Verified'
                              : isBookingPaytmPending
                                ? 'Online Payment Submitted — Verification Pending'
                                : 'Connection Booking Submitted — Scheduled for Installation'}
                          </span>
                        </div>
                        {isBookingPaytmPending && bookingPaytmSession && (
                          <button
                            type="button"
                            disabled={bookingPaytmCheckingStatus}
                            onClick={handleCheckBookingPaytmLiveStatus}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#5F259F] hover:bg-[#4B1D80] px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 ${bookingPaytmCheckingStatus ? 'animate-spin' : ''}`}
                            />
                            <span>Check Payment Status</span>
                          </button>
                        )}
                      </div>
                      {bookingPaytmStatusNotice && (
                        <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800">
                          {bookingPaytmStatusNotice}
                        </p>
                      )}

                      {/* DARK NAVY UNIQUE TRACKING ID CONFIRMATION CARD */}
                      <div className="rounded-2xl bg-[#060D1F] border border-cyan-500/40 p-5 text-white shadow-2xl space-y-3.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                              Your Official OneClick Tracking ID
                            </p>
                            <p className="mt-0.5 font-mono text-xl sm:text-2xl font-extrabold tracking-wide text-white select-all">
                              {trackingId}
                            </p>
                            <p className="mt-1 text-xs text-slate-300">
                              Saved permanently in cloud — share on WhatsApp or copy to track installation live.
                            </p>
                          </div>
                          <span className="self-start sm:self-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300 whitespace-nowrap">
                            Order Received
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(trackingId);
                              setCopiedBookingTracking(true);
                              window.setTimeout(() => setCopiedBookingTracking(false), 2000);
                            }}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                              copiedBookingTracking
                                ? 'bg-emerald-600 text-white'
                                : 'bg-[#0F1C3F] border border-slate-600 hover:border-cyan-400 text-white'
                            }`}
                          >
                            {copiedBookingTracking ? (
                              <>
                                <Check className="h-4 w-4 text-emerald-300" />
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
                            href={dispatch.ownerWhatsappUrl}
                            {...getNativeExternalLinkProps(isAppMode)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
                          >
                            <MessageCircle className="h-4 w-4 shrink-0" />
                            <span>Share on WhatsApp</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setTrackQuery(trackingId);
                              switchView('track');
                              void runTrackLookup(trackingId);
                            }}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
                          >
                            <Search className="h-3.5 w-3.5" />
                            <span>Track Live Status</span>
                          </button>
                        </div>
                      </div>

                      {/* STORED BANK / GATEWAY UTR / PAYMENT REFERENCE NUMBER */}
                      <div className="rounded-xl border border-blue-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wide text-[#0D63C9]">
                            Stored Bank / Gateway UTR / Payment Reference Number
                          </p>
                          <p className="font-mono text-base sm:text-lg font-bold text-[#0B1F51]">
                            {confirmedBooking.utrNumber ||
                              confirmedBooking.bankReferenceNumber ||
                              confirmedBooking.transactionRef}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Mode:{' '}
                            {confirmedBooking.bankOrGatewayName ||
                              formatPaymentMethodLabel(confirmedBooking.paymentMethod)}
                          </p>
                        </div>
                      </div>

                      <p className="text-xs text-emerald-800">
                        Booking Ref <strong className="font-mono">{confirmedBooking.bookingRef}</strong>{' '}
                        · Payment Mode:{' '}
                        <strong>
                          {confirmedBooking.bankOrGatewayName ||
                            formatPaymentMethodLabel(confirmedBooking.paymentMethod)}
                        </strong>{' '}
                        · Bank UTR/Ref:{' '}
                        <strong className="font-mono">
                          {confirmedBooking.utrNumber || confirmedBooking.transactionRef}
                        </strong>{' '}
                        · Plan: <strong>{confirmedBooking.planName}</strong>. ₹300 is adjusted in your
                        plan bill.
                      </p>

                      <p className="text-xs text-slate-700">
                        KYC Documents:{' '}
                        <strong>
                          {(() => {
                            const list: string[] = [];
                            if (confirmedBooking.kycDocuments?.aadharCard || confirmedBooking.kycDocs?.aadhaar) list.push('Aadhaar Card');
                            if (confirmedBooking.kycDocuments?.panCard || confirmedBooking.kycDocs?.pan) list.push('PAN Card');
                            if (confirmedBooking.kycDocuments?.lightBill || confirmedBooking.kycDocs?.lightBill) list.push('Light Bill');
                            if (confirmedBooking.kycDocuments?.voterIdCard || confirmedBooking.kycDocs?.voterId) list.push('Voter ID');
                            return list.length > 0
                              ? `${list.join(', ')} Attached`
                              : 'Skipped (Can submit at installation)';
                          })()}
                        </strong>
                      </p>
                    </div>

                    {/* AUTO-DISPATCH DETAILS TO COMPANY OWNER & CUSTOMER */}
                    <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50/70 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold text-emerald-950 inline-flex items-center gap-1.5">
                          <MessageCircle className="h-4 w-4 text-emerald-700 shrink-0" />
                          <span>
                            Saved on Portal &amp; Sent Directly to Company Owner on WhatsApp
                          </span>
                        </p>
                        <span className="text-[11px] font-semibold text-emerald-700">
                          Owner WhatsApp ({COMPANY_INFO.supportPhone})
                        </span>
                      </div>
                      <p className="text-xs text-emerald-900 leading-relaxed">
                        Full payment details — Transaction No (
                        <strong className="font-mono">
                          {confirmedBooking.transactionRef || confirmedBooking.bookingRef}
                        </strong>
                        ), Reference / UTR No (
                        <strong className="font-mono">
                          {confirmedBooking.utrNumber ||
                            confirmedBooking.bankReferenceNumber ||
                            confirmedBooking.transactionRef}
                        </strong>
                        ), 14-Digit Tracking No (
                        <strong className="font-mono">{dispatch.trackingNumber}</strong>), Customer
                        Details, Plan, and Amount — have been saved on the portal and dispatched to
                        Company Owner WhatsApp (<strong>{dispatch.ownerPhone}</strong>). If WhatsApp
                        did not open automatically, tap below:
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="rounded-lg border border-emerald-300 bg-white p-3 space-y-2">
                          <p className="text-[11px] font-bold text-emerald-950">
                            Company Owner Phone ({dispatch.ownerPhone})
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <a
                              href={dispatch.ownerWhatsappUrl}
                              {...getNativeExternalLinkProps(isAppMode)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
                            >
                              <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                              <span>WhatsApp Owner</span>
                              <ExternalLink className="h-3 w-3 opacity-85 shrink-0" />
                            </a>
                            <a
                              href={dispatch.ownerSmsUrl}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                            >
                              <Phone className="h-3.5 w-3.5" />
                              <span>SMS Owner</span>
                            </a>
                            <a
                              href={dispatch.ownerMailtoUrl}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              <span>Email</span>
                            </a>
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                          <p className="text-[11px] font-bold text-slate-800">
                            Customer Phone ({dispatch.customerPhone})
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <a
                              href={dispatch.customerWhatsappUrl}
                              {...getNativeExternalLinkProps(isAppMode)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F51] px-3 py-2 text-xs font-semibold text-white hover:bg-[#13337D]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>WhatsApp Customer</span>
                            </a>
                            <a
                              href={dispatch.customerSmsUrl}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                            >
                              <Phone className="h-3.5 w-3.5" />
                              <span>SMS Customer</span>
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>

                    {loggedInCustomer && (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5">
                          <Lock className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                          <span>
                            ₹300 Booking Payment privately stored in your login:{' '}
                            <span className="font-mono">{loggedInCustomer.userId}</span>
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenCustomerApp('history', loggedInCustomer.id)}
                          className="rounded-md bg-[#0B1F51] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#13337D] cursor-pointer"
                        >
                          View My Payment History →
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={resetBookingForm}
                          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Book Another Connection
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTrackQuery(trackingId);
                            switchView('track');
                            void runTrackLookup(trackingId);
                          }}
                          className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-[#0B1F51] hover:bg-blue-100 cursor-pointer"
                        >
                          Track Booking ({trackingId})
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            downloadInvoiceFile(buildBookingInvoiceBill(confirmedBooking), undefined)
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F96302] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#EA580C] cursor-pointer"
                        >
                          <Download className="h-4 w-4" />
                          <span>Download Invoice PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadBookingReceiptFile(confirmedBooking)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F51] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#13337D] cursor-pointer"
                        >
                          <Download className="h-4 w-4" />
                          <span>Download Booking Receipt</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </section>
        )}

        {/* VIEW 5: EXECUTIVE DARK NAVY TRACK BOOKING & RENEWAL STATUS PAGE */}
        {activeView === 'track' && (
          <section className="bg-[#060D1F] min-h-[75vh] py-8 lg:py-12 px-4 sm:px-6 text-white">
            <div className="mx-auto max-w-4xl space-y-6">
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-400">
                  <PackageCheck className="h-4 w-4" />
                  <span>Live Booking, Renewal &amp; Installation Tracker</span>
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  Track Booking &amp; Payment Status
                </h1>
                <p className="text-xs sm:text-sm text-slate-300">
                  Enter your <strong className="text-white">Tracking ID</strong> (e.g.{' '}
                  <span className="font-mono text-cyan-300">NEWBOOK300/849210</span> or{' '}
                  <span className="font-mono text-cyan-300">RENEW/742918</span>) or your{' '}
                  <strong className="text-white">10-digit Mobile Number</strong>.
                </p>
              </div>

              {/* Search Card */}
              <form
                onSubmit={handleTrackSearch}
                className="rounded-2xl border border-slate-700/60 bg-[#0F1C3F]/95 backdrop-blur-xl p-5 sm:p-6 space-y-3.5 shadow-2xl"
              >
                <label
                  htmlFor="track-input"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-300"
                >
                  Tracking ID or 10-Digit Mobile Number <span className="text-orange-400">*</span>
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="track-input"
                      type="text"
                      value={trackQuery}
                      onChange={(e) => {
                        setTrackQuery(e.target.value);
                        setTrackError('');
                      }}
                      placeholder="e.g. NEWBOOK300/849210 or RENEW/742918"
                      className="w-full min-h-[48px] rounded-xl border border-slate-700/80 bg-[#070E24] py-3 pl-10 pr-4 font-mono text-[16px] text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={trackLoading}
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-orange-500/25 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    {trackLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Searching...</span>
                      </>
                    ) : (
                      <>
                        <Search className="h-4 w-4" />
                        <span>Track Status</span>
                      </>
                    )}
                  </button>
                </div>

                {trackError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-500/40 bg-red-500/15 px-3.5 py-2.5 text-xs font-medium text-red-200 flex items-start gap-2"
                  >
                    <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                    <span>{trackError}</span>
                  </div>
                )}
              </form>

              {/* Local Store Booking Result Card (Dark Navy Glass) */}
              {trackedBooking && (() => {
                const trackCode =
                  trackedBooking.trackingNumber ||
                  trackedBooking.transactionRef ||
                  trackedBooking.bookingRef;
                const stageLabel =
                  trackedBooking.status === 'installed'
                    ? 'Installed & Active'
                    : trackedBooking.status === 'in_progress'
                      ? 'Installation in Progress'
                      : trackedBooking.status === 'scheduled'
                        ? 'Technician Assigned'
                        : 'Order Received';
                const step2Done =
                  trackedBooking.status === 'scheduled' ||
                  trackedBooking.status === 'in_progress' ||
                  trackedBooking.status === 'installed';
                const step3Done =
                  trackedBooking.status === 'in_progress' ||
                  trackedBooking.status === 'installed';
                const step4Done = trackedBooking.status === 'installed';
                const dispatch = buildBookingDispatchLinks(trackedBooking);

                return (
                  <div className="rounded-2xl border border-cyan-500/35 bg-gradient-to-br from-[#0F2352] via-[#132B63] to-[#0A1633] p-5 sm:p-6 space-y-5 shadow-2xl">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-700/60 pb-4">
                      <div className="space-y-1 min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                          New Fiber Connection Booking
                        </p>
                        <p className="font-mono text-xl sm:text-2xl font-extrabold text-white select-all">
                          {trackCode}
                        </p>
                        <h2 className="font-display text-lg font-bold text-white pt-1">
                          {trackedBooking.fullName}
                        </h2>
                        <p className="text-xs text-slate-300">
                          Mobile:{' '}
                          <span className="font-mono font-semibold text-white">
                            +91 {trackedBooking.mobile}
                          </span>{' '}
                          · {trackedBooking.planName}
                        </p>
                        <p className="text-xs text-slate-400">
                          {trackedBooking.address} (PIN {trackedBooking.pincode})
                        </p>
                      </div>

                      <div className="text-left sm:text-right shrink-0 space-y-1">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold border ${
                            step4Done
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                              : step2Done
                                ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                                : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {stageLabel}
                        </span>
                        <p className="font-mono text-[11px] text-slate-400">
                          Booked: {trackedBooking.createdAt}
                        </p>
                      </div>
                    </div>

                    {/* 4-Step Visual Progress Timeline */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                      <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3.5 text-emerald-100 space-y-1">
                        <p className="font-bold text-white flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                          <span>1. Order Received</span>
                        </p>
                        <p className="text-[11px] text-emerald-200">
                          Recorded ({trackedBooking.bankOrGatewayName || formatPaymentMethodLabel(trackedBooking.paymentMethod)})
                        </p>
                        <p className="font-mono text-[10px] text-emerald-300">
                          {trackedBooking.createdAt}
                        </p>
                      </div>

                      <div
                        className={`rounded-xl border p-3.5 space-y-1 ${
                          step2Done
                            ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-100'
                            : 'border-slate-700/70 bg-[#070E24]/70 text-slate-400'
                        }`}
                      >
                        <p className="font-bold flex items-center gap-1.5">
                          {step2Done ? (
                            <CheckCircle2 className="h-4 w-4 text-cyan-400 shrink-0" />
                          ) : (
                            <Clock className="h-4 w-4 text-slate-500 shrink-0" />
                          )}
                          <span>2. Technician Assigned</span>
                        </p>
                        <p className="text-[11px]">
                          {trackedBooking.assignedTechnician
                            ? `Engineer: ${trackedBooking.assignedTechnician}`
                            : 'Same-day technician slot'}
                        </p>
                      </div>

                      <div
                        className={`rounded-xl border p-3.5 space-y-1 ${
                          step3Done
                            ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-100'
                            : 'border-slate-700/70 bg-[#070E24]/70 text-slate-400'
                        }`}
                      >
                        <p className="font-bold flex items-center gap-1.5">
                          {step3Done ? (
                            <CheckCircle2 className="h-4 w-4 text-cyan-400 shrink-0" />
                          ) : (
                            <Clock className="h-4 w-4 text-slate-500 shrink-0" />
                          )}
                          <span>3. Installation in Progress</span>
                        </p>
                        <p className="text-[11px]">Fiber drop &amp; ONT splicing</p>
                      </div>

                      <div
                        className={`rounded-xl border p-3.5 space-y-1 ${
                          step4Done
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-100'
                            : 'border-slate-700/70 bg-[#070E24]/70 text-slate-400'
                        }`}
                      >
                        <p className="font-bold flex items-center gap-1.5">
                          {step4Done ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                          ) : (
                            <Clock className="h-4 w-4 text-slate-500 shrink-0" />
                          )}
                          <span>4. Installed &amp; Active</span>
                        </p>
                        <p className="text-[11px]">ONT router active &amp; live</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(trackCode);
                            setCopiedTrackResultId(trackCode);
                            window.setTimeout(() => setCopiedTrackResultId(''), 2000);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-600 bg-[#070E24] px-3.5 py-2 text-xs font-bold text-white hover:border-cyan-400 cursor-pointer"
                        >
                          {copiedTrackResultId === trackCode ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              <span>Copied ID</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5 text-cyan-300" />
                              <span>Copy Tracking ID</span>
                            </>
                          )}
                        </button>
                        <a
                          href={dispatch.ownerWhatsappUrl}
                          {...getNativeExternalLinkProps(isAppMode)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>Share on WhatsApp</span>
                        </a>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadBookingReceiptFile(trackedBooking)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download Receipt</span>
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Unified Cloud Records (Firestore bookings + payments) */}
              {unifiedTrackResults.length > 0 && (
                <div className="space-y-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                    Live Cloud Tracking Records ({unifiedTrackResults.length})
                  </p>
                  {unifiedTrackResults.map((rec, idx) => {
                    const isNewConn = rec.kind === 'new_connection';
                    const isRejected =
                      rec.workflowStatus === 'Rejected (Invalid UTR)' ||
                      rec.workflowStatus === 'Rejected' ||
                      rec.paymentStatus === 'REJECTED' ||
                      rec.paymentStatus === 'FAILED';
                    const isCompleted =
                      rec.workflowStatus === 'Installed & Active' ||
                      rec.workflowStatus === 'Payment Verified & Plan Renewed' ||
                      rec.paymentStatus === 'COMPLETED' ||
                      rec.paymentStatus === 'PAID' ||
                      rec.paymentStatus === 'SUCCESS';
                    const isInstallInProgress =
                      isNewConn &&
                      (rec.workflowStatus === 'Installation in Progress' ||
                        rec.workflowStatus === 'Installed & Active');
                    const isTechAssigned =
                      isNewConn &&
                      (rec.workflowStatus === 'Technician Assigned' || isInstallInProgress);

                    const formattedDate = rec.createdAt
                      ? new Date(rec.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true,
                        })
                      : '';

                    const shareMessage = [
                      '*OneClick Internet Broadband — Live Tracking Status*',
                      `Tracking ID: *${rec.trackingId}*`,
                      `Customer: ${rec.customerName}${rec.mobile ? ` (+91 ${rec.mobile})` : ''}`,
                      `Plan: ${rec.planName}`,
                      ...(rec.amount > 0 ? [`Amount: ₹${rec.amount.toLocaleString('en-IN')}`] : []),
                      ...(rec.utrNumber ? [`UTR / Ref: ${rec.utrNumber}`] : []),
                      `Current Status: *${rec.workflowStatus}*`,
                      ...(rec.adminRemark ? [`Remark: ${rec.adminRemark}`] : []),
                    ].join('\n');
                    const waUrl = `https://wa.me/917208749934?text=${encodeURIComponent(shareMessage)}`;

                    return (
                      <div
                        key={`${rec.trackingId}-${idx}`}
                        className="rounded-2xl border border-slate-700/70 bg-[#0F1C3F]/95 backdrop-blur-xl p-5 sm:p-6 space-y-4 shadow-2xl"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-700/60 pb-4">
                          <div className="space-y-1 min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                              {isNewConn
                                ? 'New Fiber Connection'
                                : rec.kind === 'complaint'
                                  ? 'Service Support Ticket'
                                  : 'Plan Renewal & UPI Payment'}
                            </p>
                            <p className="font-mono text-lg sm:text-xl font-extrabold text-white select-all">
                              {rec.trackingId}
                            </p>
                            <h2 className="font-display text-base sm:text-lg font-bold text-white">
                              {rec.customerName}
                            </h2>
                            <p className="text-xs text-slate-300">
                              {rec.mobile && (
                                <>
                                  Mobile:{' '}
                                  <span className="font-mono font-semibold text-white">
                                    +91 {rec.mobile}
                                  </span>{' '}
                                  ·{' '}
                                </>
                              )}
                              {rec.utrNumber && (
                                <>
                                  UTR:{' '}
                                  <span className="font-mono font-semibold text-cyan-300">
                                    {rec.utrNumber}
                                  </span>{' '}
                                  ·{' '}
                                </>
                              )}
                              <span className="text-slate-400">{rec.address}</span>
                            </p>
                          </div>

                          <div className="text-left sm:text-right shrink-0 space-y-1">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-bold ${
                                isCompleted
                                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                  : isRejected
                                    ? 'border-red-500/40 bg-red-500/15 text-red-300'
                                    : isTechAssigned
                                      ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                                      : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                              }`}
                            >
                              {rec.workflowStatus}
                            </span>
                            {formattedDate && (
                              <p className="font-mono text-[11px] text-slate-400">{formattedDate}</p>
                            )}
                          </div>
                        </div>

                        {/* Visual Step-by-Step Timeline */}
                        {isNewConn ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3 text-emerald-100">
                              <p className="font-bold text-white flex items-center gap-1.5">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                                <span>1. Order Received</span>
                              </p>
                              <p className="mt-1 text-[11px] text-emerald-200">{formattedDate || 'Saved'}</p>
                            </div>
                            <div
                              className={`rounded-xl border p-3 ${
                                isTechAssigned
                                  ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-100'
                                  : 'border-slate-700/70 bg-[#070E24]/70 text-slate-400'
                              }`}
                            >
                              <p className="font-bold flex items-center gap-1.5">
                                {isTechAssigned ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                                ) : (
                                  <Clock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                                )}
                                <span>2. Technician Assigned</span>
                              </p>
                              <p className="mt-1 text-[11px]">Same-day engineer assigned</p>
                            </div>
                            <div
                              className={`rounded-xl border p-3 ${
                                isInstallInProgress
                                  ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-100'
                                  : 'border-slate-700/70 bg-[#070E24]/70 text-slate-400'
                              }`}
                            >
                              <p className="font-bold flex items-center gap-1.5">
                                {isInstallInProgress ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                                ) : (
                                  <Clock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                                )}
                                <span>3. Installation in Progress</span>
                              </p>
                              <p className="mt-1 text-[11px]">Fiber drop &amp; ONT setup</p>
                            </div>
                            <div
                              className={`rounded-xl border p-3 ${
                                isCompleted
                                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-100'
                                  : 'border-slate-700/70 bg-[#070E24]/70 text-slate-400'
                              }`}
                            >
                              <p className="font-bold flex items-center gap-1.5">
                                {isCompleted ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                                ) : (
                                  <Clock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                                )}
                                <span>4. Installed &amp; Active</span>
                              </p>
                              <p className="mt-1 text-[11px]">Broadband live &amp; active</p>
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3 text-emerald-100">
                              <p className="font-bold text-white flex items-center gap-1.5">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                                <span>1. Renewal Submitted</span>
                              </p>
                              <p className="mt-1 text-[11px] text-emerald-200">{formattedDate || 'Saved'}</p>
                            </div>
                            <div
                              className={`rounded-xl border p-3 ${
                                isCompleted
                                  ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-100'
                                  : isRejected
                                    ? 'border-red-500/40 bg-red-500/15 text-red-200'
                                    : 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                              }`}
                            >
                              <p className="font-bold flex items-center gap-1.5">
                                <Clock className="h-3.5 w-3.5 shrink-0" />
                                <span>
                                  {isRejected
                                    ? '2. Rejected (Invalid UTR)'
                                    : '2. Pending Verification'}
                                </span>
                              </p>
                              <p className="mt-1 text-[11px]">
                                {rec.utrNumber ? `UTR ${rec.utrNumber}` : 'Payment verification desk'}
                              </p>
                            </div>
                            <div
                              className={`rounded-xl border p-3 ${
                                isCompleted
                                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-100'
                                  : 'border-slate-700/70 bg-[#070E24]/70 text-slate-400'
                              }`}
                            >
                              <p className="font-bold flex items-center gap-1.5">
                                {isCompleted ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                                ) : (
                                  <Clock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                                )}
                                <span>3. Payment Verified &amp; Plan Renewed</span>
                              </p>
                              <p className="mt-1 text-[11px]">Validity auto-extended</p>
                            </div>
                          </div>
                        )}

                        {rec.adminRemark && (
                          <div className="rounded-xl border border-cyan-500/30 bg-[#070E24] px-3.5 py-2.5 text-xs text-cyan-200">
                            <span className="font-bold text-white">Operator Remark: </span>
                            {rec.adminRemark}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <div>
                            <p className="text-sm font-bold text-white">{rec.planName}</p>
                            {rec.amount > 0 && (
                              <p className="text-xs font-semibold text-emerald-300">
                                ₹{rec.amount.toLocaleString('en-IN')}.00 · All-Inclusive Price
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(rec.trackingId);
                                setCopiedTrackResultId(rec.trackingId);
                                window.setTimeout(() => setCopiedTrackResultId(''), 2000);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-600 bg-[#070E24] px-3.5 py-2 text-xs font-bold text-white hover:border-cyan-400 cursor-pointer"
                            >
                              {copiedTrackResultId === rec.trackingId ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5 text-cyan-300" />
                                  <span>Copy ID</span>
                                </>
                              )}
                            </button>
                            <a
                              href={waUrl}
                              {...getNativeExternalLinkProps(isAppMode)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>WhatsApp</span>
                            </a>
                            {rec.kind !== 'complaint' && rec.transactionId && (
                              <button
                                type="button"
                                onClick={() =>
                                  setReceiptModalState({
                                    isOpen: true,
                                    orderId: rec.transactionId || rec.trackingId,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                <span>Receipt</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* VIEW 6: WI-FI PASSWORD & FLAT SHIFTING QUICK SELF-SERVICE */}
        {activeView === 'wifi_shift' && (
          <section className="mx-auto max-w-3xl px-5 sm:px-6 py-8 lg:py-10">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
              <div>
                <p className="text-xs font-semibold text-[#7C3AED]">Quick Self-Service</p>
                <h1 className="mt-1 font-display text-2xl font-bold text-[#0B1F51]">
                  Wi-Fi Password Reset &amp; Flat Shifting
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Request a remote Wi-Fi SSID/password update or schedule a fiber shifting visit to
                  your new flat in Kalyan East.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setShiftMode('wifi');
                    setShiftTicket(null);
                  }}
                  className={`rounded-md py-2 text-xs font-semibold cursor-pointer ${
                    shiftMode === 'wifi' ? 'bg-[#0B1F51] text-white' : 'text-slate-600'
                  }`}
                >
                  Wi-Fi Password / Router Help
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShiftMode('shift');
                    setShiftTicket(null);
                  }}
                  className={`rounded-md py-2 text-xs font-semibold cursor-pointer ${
                    shiftMode === 'shift' ? 'bg-[#0B1F51] text-white' : 'text-slate-600'
                  }`}
                >
                  Flat / Office Shifting
                </button>
              </div>

              {shiftTicket && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                  <p className="font-semibold">
                    Request Logged — Ticket <span className="font-mono">{shiftTicket.ticketNumber}</span>
                  </p>
                  <p className="mt-1">
                    Assigned to {shiftTicket.assignedEngineer}. Track live updates in the Customer
                    App.
                  </p>
                </div>
              )}

              <form onSubmit={handleShiftSubmit} className="space-y-4">
                {loggedInCustomer ? (
                  <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-[#0B1F51]">
                    Submitting request for your logged-in account:{' '}
                    <strong>{loggedInCustomer.name}</strong> (
                    <span className="font-mono font-semibold">{loggedInCustomer.userId}</span>)
                  </div>
                ) : (
                  <>
                    <p className="text-xs text-slate-500">
                      Enter either your <strong>Customer User ID</strong> or{' '}
                      <strong>10-digit Mobile Number</strong>:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-11 gap-3 items-end">
                      <div className="sm:col-span-5">
                        <label htmlFor="shift-uid" className="block text-xs font-semibold text-slate-700 mb-1">
                          Customer User ID
                        </label>
                        <input
                          id="shift-uid"
                          type="text"
                          value={shiftUserId}
                          onFocus={() => setIsShiftFocused(true)}
                          onBlur={() => setIsShiftFocused(false)}
                          onChange={(e) => {
                            const { sanitized, error } = validateUserIdInputChange(e.target.value);
                            setShiftUserId(sanitized);
                            setShiftError(error);
                            if (!error && shiftLottieState === 'error') {
                              setShiftLottieState('default');
                              setShiftLottieStatus('');
                            }
                          }}
                          placeholder="Enter User ID"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-1 text-center pb-2.5 text-[11px] font-bold uppercase text-slate-400">
                        OR
                      </div>
                      <div className="sm:col-span-5">
                        <label htmlFor="shift-mob" className="block text-xs font-semibold text-slate-700 mb-1">
                          Registered Mobile Number
                        </label>
                        <input
                          id="shift-mob"
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          value={shiftMobile}
                          onFocus={() => setIsShiftFocused(true)}
                          onBlur={() => setIsShiftFocused(false)}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (/\D/.test(raw)) {
                              setShiftError(
                                'Only digits (0-9) are allowed in the Mobile Number field. Please enter your Customer User ID in the User ID box.'
                              );
                              setShiftLottieState('error');
                            } else {
                              setShiftError('');
                              if (shiftLottieState === 'error') {
                                setShiftLottieState('default');
                                setShiftLottieStatus('');
                              }
                            }
                            setShiftMobile(raw.replace(/\D/g, '').slice(0, 10));
                          }}
                          placeholder="Enter 10-digit Mobile Number"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="shift-wa" className="block text-xs font-semibold text-slate-700 mb-1">
                      WhatsApp Number (Optional)
                    </label>
                    <input
                      id="shift-wa"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={shiftWhatsapp}
                      onFocus={() => setIsShiftFocused(true)}
                      onBlur={() => setIsShiftFocused(false)}
                      onChange={(e) => {
                        setShiftWhatsapp(e.target.value.replace(/\D/g, '').slice(0, 10));
                        setShiftError('');
                        if (shiftLottieState === 'error') {
                          setShiftLottieState('default');
                          setShiftLottieStatus('');
                        }
                      }}
                      placeholder="10-digit WhatsApp Number"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="shift-email" className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address (Optional)
                    </label>
                    <input
                      id="shift-email"
                      type="email"
                      value={shiftEmail}
                      onFocus={() => setIsShiftFocused(true)}
                      onBlur={() => setIsShiftFocused(false)}
                      onChange={(e) => {
                        setShiftEmail(e.target.value);
                        setShiftError('');
                        if (shiftLottieState === 'error') {
                          setShiftLottieState('default');
                          setShiftLottieStatus('');
                        }
                      }}
                      placeholder="Enter Email for Ticket Copy"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                    />
                  </div>
                </div>

                {shiftError && (
                  <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {shiftError}
                  </p>
                )}

                <div>
                  <label htmlFor="shift-note" className="block text-xs font-semibold text-slate-700 mb-1">
                    {shiftMode === 'wifi'
                      ? 'Desired Wi-Fi Name (SSID) / Issue Details'
                      : 'New Flat / Building Address & Preferred Shifting Date'}
                  </label>
                  <textarea
                    id="shift-note"
                    rows={3}
                    value={shiftDetails}
                    onFocus={() => setIsShiftFocused(true)}
                    onBlur={() => setIsShiftFocused(false)}
                    onChange={(e) => {
                      setShiftDetails(e.target.value);
                      if (shiftLottieState === 'error') {
                        setShiftLottieState('default');
                        setShiftLottieStatus('');
                      }
                    }}
                    placeholder={
                      shiftMode === 'wifi'
                        ? 'Enter new Wi-Fi name (SSID) or password reset request'
                        : 'Enter new flat / building address and preferred shifting date'
                    }
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0D63C9] focus:outline-none"
                    required
                  />
                </div>

                <BetweenInputsLottieBadge
                  state={
                    shiftLottieState === 'error'
                      ? 'error'
                      : shiftLottieState === 'success'
                        ? 'success'
                        : isShiftFocused ||
                            shiftUserId.trim() ||
                            shiftMobile.trim() ||
                            shiftWhatsapp.trim() ||
                            shiftEmail.trim() ||
                            shiftDetails.trim()
                          ? 'scan'
                          : 'default'
                  }
                  statusText={
                    shiftLottieStatus ||
                    (isShiftFocused ||
                    shiftUserId.trim() ||
                    shiftMobile.trim() ||
                    shiftWhatsapp.trim() ||
                    shiftEmail.trim()
                      ? 'Scanning request details...'
                      : undefined)
                  }
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenCustomerApp('complaints')}
                    className="text-xs font-semibold text-[#0D63C9] hover:underline cursor-pointer"
                  >
                    Open full Complaints &amp; Tickets →
                  </button>
                  <button
                    type="submit"
                    disabled={shiftSubmitting}
                    className="rounded-lg bg-[#F96302] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#EA580C] disabled:opacity-60 cursor-pointer"
                  >
                    {shiftSubmitting
                      ? 'Verified...'
                      : shiftMode === 'wifi'
                        ? 'Submit Wi-Fi Request'
                        : 'Schedule Flat Shifting'}
                  </button>
                </div>
              </form>
            </div>
          </section>
        )}

        {/* VIEW 7: REFER & EARN (1 MONTH FREE INTERNET) */}
        {activeView === 'refer' && (
          <section className="mx-auto max-w-4xl px-5 sm:px-6 py-8 lg:py-10 space-y-6">
            <ReferNeighborWhatsAppCard loggedInCustomer={loggedInCustomer} />
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-5 rounded-2xl bg-gradient-to-br from-[#6B21A8] to-[#0B1F51] p-6 text-white space-y-4">
                <Gift className="h-8 w-8 text-[#FDE047]" />
                <h1 className="font-display text-2xl font-bold leading-tight">
                  Refer a Neighbor &amp; Get 1 Month Free Internet
                </h1>
                <p className="text-xs text-purple-100 leading-relaxed">
                  Share your OneClick referral code with friends in Hanuman Nagar, Katemanevali, or
                  Kalyan East. Once their fiber connection activates, 1 month free validity is added
                  to your next renewal!
                </p>

                {loggedInCustomer ? (
                  <div className="rounded-xl border border-white/20 bg-white/10 p-3 text-xs text-purple-100">
                    <p className="font-semibold text-white">
                      Logged in as {loggedInCustomer.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-purple-200">
                      Account ID: <span className="font-mono font-semibold text-white">{loggedInCustomer.userId}</span>
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleVerifyReferAccount} className="space-y-2.5 pt-2">
                    <p className="text-[11px] text-purple-200">
                      Enter either your Customer User ID or 10-digit Mobile Number:
                    </p>
                    <div>
                      <label htmlFor="ref-uid" className="block text-[11px] text-purple-200 mb-1">
                        Your Customer User ID
                      </label>
                      <input
                        id="ref-uid"
                        type="text"
                        value={referUserId}
                        onChange={(e) => {
                          const { sanitized, error } = validateUserIdInputChange(e.target.value);
                          setReferUserId(sanitized);
                          setReferVerifyError(error);
                        }}
                        placeholder="Enter User ID"
                        className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2 font-mono text-xs text-white placeholder:text-purple-200/70"
                      />
                    </div>
                    <p className="text-center text-[10px] font-bold uppercase tracking-wider text-purple-200/80">
                      — OR —
                    </p>
                    <div>
                      <label htmlFor="ref-mob" className="block text-[11px] text-purple-200 mb-1">
                        Registered Mobile Number
                      </label>
                      <input
                        id="ref-mob"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={referMobile}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (/\D/.test(raw)) {
                            setReferVerifyError(
                              'Only digits (0-9) are allowed in the Mobile Number field. Please enter your Customer User ID in the User ID box.'
                            );
                          } else {
                            setReferVerifyError('');
                          }
                          setReferMobile(raw.replace(/\D/g, '').slice(0, 10));
                        }}
                        placeholder="Enter 10-digit Mobile Number"
                        className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2 font-mono text-xs text-white placeholder:text-purple-200/70"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full rounded-lg bg-[#F96302] px-3 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] cursor-pointer"
                    >
                      Generate Referral Code
                    </button>
                    {referVerifyError && (
                      <p className="text-[11px] text-amber-200">{referVerifyError}</p>
                    )}
                  </form>
                )}

                {effectiveReferUserId && (
                  <div className="flex items-center justify-between rounded-lg bg-white/15 px-3.5 py-2.5">
                    <span className="font-mono text-sm font-bold tracking-wider">
                      ONECLICK-{effectiveReferUserId.replace('OC-', '')}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyReferral}
                      className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1F51] cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{referCopied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    const code = effectiveReferUserId
                      ? `ONECLICK-${effectiveReferUserId.replace('OC-', '')}`
                      : undefined;
                    const res = await shareAppAndReferFriend({
                      referralCode: code,
                      customerName: loggedInCustomer?.name,
                    });
                    if (res.method === 'clipboard') {
                      setShareAppNotice('Referral link copied to clipboard!');
                      window.setTimeout(() => setShareAppNotice(''), 2500);
                    }
                  }}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 px-4 py-2 text-xs font-bold text-white transition-all active:scale-95 cursor-pointer"
                >
                  <Share2 className="h-4 w-4 text-cyan-300" />
                  <span>{shareAppNotice || 'Share App & Refer Friend'}</span>
                </button>
              </div>

              <div className="md:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="font-display text-lg font-bold text-[#0B1F51]">
                  Submit a Friend&apos;s Details
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Our Kalyan East team will call them and credit your 1 Month Free Internet upon
                  installation.
                </p>

                {referSubmitted ? (
                  <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                    <p className="font-semibold">Referral submitted successfully!</p>
                    <p className="mt-1">
                      Once your friend&apos;s connection is installed, 1 month free validity will be
                      applied to account <span className="font-mono">{effectiveReferUserId}</span>.
                    </p>
                    <button
                      type="button"
                      onClick={() => setReferSubmitted(false)}
                      className="mt-3 rounded-md border border-emerald-300 bg-white px-3 py-1.5 font-semibold text-emerald-900 cursor-pointer"
                    >
                      Refer Another Friend
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleReferSubmit} className="mt-5 space-y-4">
                    <div>
                      <label htmlFor="ref-fname" className="block text-xs font-semibold text-slate-700 mb-1">
                        Friend&apos;s Name
                      </label>
                      <input
                        id="ref-fname"
                        type="text"
                        value={friendName}
                        onChange={(e) => setFriendName(e.target.value)}
                        placeholder="Full name"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="ref-fphone" className="block text-xs font-semibold text-slate-700 mb-1">
                        Friend&apos;s 10-Digit Mobile
                      </label>
                      <input
                        id="ref-fphone"
                        type="tel"
                        maxLength={10}
                        value={friendPhone}
                        onChange={(e) =>
                          setFriendPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                        }
                        placeholder="Enter 10-digit Mobile Number"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="ref-farea" className="block text-xs font-semibold text-slate-700 mb-1">
                        Area / Building
                      </label>
                      <input
                        id="ref-farea"
                        type="text"
                        value={friendArea}
                        onChange={(e) => setFriendArea(e.target.value)}
                        placeholder="Enter Area / Building (Kalyan East 421306)"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full rounded-lg bg-[#7C3AED] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
                    >
                      Submit Referral &amp; Claim 1 Month Free
                    </button>
                  </form>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Compliant ISP Footer with Business Identity & All 5 Mandatory Legal Policy Links (Desktop >= md only; zero footer clutter on mobile app) */}
      <footer className="hidden md:block bg-[#08163B] text-white py-9 border-t border-white/10 no-print">
        <div className="mx-auto max-w-6xl px-5 sm:px-6 space-y-7">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-7 items-start">
            {/* Column 1: Registered Business Details */}
            <div className="lg:col-span-5 space-y-2.5">
              <OneClickLogo variant="dark" compact />
              <p className="text-xs font-semibold text-white">
                {COMPANY_INFO.legalName} ({COMPANY_INFO.businessType})
              </p>
              <p className="text-xs text-blue-200 leading-relaxed">
                Registered Office: {COMPANY_INFO.officeAddress}
              </p>
              <p className="text-xs text-blue-200">
                Service Coverage: <strong className="text-white">{COMPANY_INFO.serviceRegion}</strong>
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-blue-100 pt-0.5">
                <a
                  href={`tel:${COMPANY_INFO.supportPhone.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-1.5 font-mono font-semibold text-white hover:text-[#FF9A4D]"
                >
                  <Phone className="h-3.5 w-3.5 text-[#FF9A4D] shrink-0" />
                  <span>{COMPANY_INFO.supportPhone}</span>
                </a>
                <a
                  href={`mailto:${COMPANY_INFO.supportEmail}`}
                  className="inline-flex items-center gap-1.5 hover:text-white transition-colors break-all"
                >
                  <Mail className="h-3.5 w-3.5 text-blue-300 shrink-0" />
                  <span>{COMPANY_INFO.supportEmail}</span>
                </a>
              </div>
              <p className="text-xs text-blue-200 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-blue-300 shrink-0" />
                <span>Working Hours: {COMPANY_INFO.workingHours}</span>
              </p>
            </div>

            {/* Column 2: Broadband Services & Quick Actions */}
            <div className="lg:col-span-3 space-y-2.5">
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#FF9A4D]">
                Broadband Services
              </h3>
              <ul className="space-y-1.5 text-xs font-medium text-blue-100">
                <li>
                  <button
                    type="button"
                    onClick={() => switchView('plans')}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Fiber Plans (All-Inclusive)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      openBooking300Popup({
                        sourceLabel: 'Footer Link: Book New Connection',
                      })
                    }
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Book New Connection
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      openPlanRenewPopup({
                        sourceLabel: 'Footer Link: Renew Plan',
                      })
                    }
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Renew Broadband Plan
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setReceiptModalState({ isOpen: true, orderId: '' })}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Payment Receipt &amp; Status
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => switchView('track')}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Track Booking
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenCustomerApp('complaints')}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Complaints &amp; Support
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 3: Mandatory Legal & Compliance Policy Links */}
            <div className="lg:col-span-4 space-y-2.5">
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#FF9A4D]">
                Company &amp; Legal Policies
              </h3>
              <ul className="space-y-1.5 text-xs font-medium text-blue-100">
                <li>
                  <a
                    href="#about-us"
                    onClick={(e) => {
                      e.preventDefault();
                      openCompliancePage('about');
                    }}
                    className="hover:text-white underline-offset-4 hover:underline transition-colors"
                  >
                    About Us
                  </a>
                </li>
                <li>
                  <a
                    href="#contact-us"
                    onClick={(e) => {
                      e.preventDefault();
                      openCompliancePage('contact');
                    }}
                    className="hover:text-white underline-offset-4 hover:underline transition-colors"
                  >
                    Contact Us
                  </a>
                </li>
                <li>
                  <a
                    href="#privacy-policy"
                    onClick={(e) => {
                      e.preventDefault();
                      openCompliancePage('privacy');
                    }}
                    className="hover:text-white underline-offset-4 hover:underline transition-colors"
                  >
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a
                    href="#terms-and-conditions"
                    onClick={(e) => {
                      e.preventDefault();
                      openCompliancePage('terms');
                    }}
                    className="hover:text-white underline-offset-4 hover:underline transition-colors"
                  >
                    Terms &amp; Conditions
                  </a>
                </li>
                <li>
                  <a
                    href="#refund-cancellation-policy"
                    onClick={(e) => {
                      e.preventDefault();
                      openCompliancePage('refund');
                    }}
                    className="hover:text-white underline-offset-4 hover:underline transition-colors"
                  >
                    Refund &amp; Cancellation Policy
                  </a>
                </li>
              </ul>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <a
                  href={COMPANY_INFO.whatsappUrl}
                  {...getNativeExternalLinkProps(isAppMode)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp Support</span>
                </a>
                <a
                  href={COMPANY_INFO.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition-colors"
                >
                  <Instagram className="h-3.5 w-3.5 text-pink-300" />
                  <span>Instagram</span>
                </a>
                <PWAInstallButton variant="subtle" />
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-blue-200/85">
            <p>
              © {new Date().getFullYear()} {COMPANY_INFO.legalName} ({COMPANY_INFO.website}). All
              rights reserved.
            </p>
            <p>
              All-Inclusive Prices (No Hidden Charges) · Secure Online Payments via PhonePe Gateway
            </p>
          </div>
        </div>
      </footer>

      {/* Live Phone / Browser Camera Capture Modal for KYC Document Photo */}
      {activeCameraSlot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 overflow-y-auto no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Capture KYC Document Photo"
        >
          <div className="my-auto flex max-h-[90dvh] w-full max-w-md flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-[#0B1F51] text-white px-4 py-3 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-[#FF9A4D]" />
                <div>
                  <p className="text-[11px] text-blue-200">KYC Photo Capture</p>
                  <h3 className="font-display text-sm font-bold">
                    {activeCameraSlot === 'aadhar'
                      ? 'Aadhaar Card'
                      : activeCameraSlot === 'pan'
                        ? 'PAN Card'
                        : activeCameraSlot === 'voter_id'
                          ? 'Voter ID'
                          : 'Light Bill'}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseCameraModal}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-blue-200 hover:bg-white/15 hover:text-white cursor-pointer"
                aria-label="Close Camera"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-4 pb-safe space-y-3">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900 flex items-center justify-center">
                <video
                  ref={cameraVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
                {!cameraReady && !cameraModalError && (
                  <p className="absolute inset-0 flex items-center justify-center text-xs font-medium text-white bg-slate-900/70 px-4 text-center">
                    Starting Camera...
                  </p>
                )}
                {cameraReady && (
                  <div className="pointer-events-none absolute inset-4 rounded-lg border-2 border-dashed border-white/70" />
                )}
              </div>

              {cameraModalError && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                  {cameraModalError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const nextFacing = cameraFacingMode === 'environment' ? 'user' : 'environment';
                    setCameraFacingMode(nextFacing);
                    if (activeCameraSlot) {
                      void handleOpenCameraForSlot(activeCameraSlot, nextFacing);
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Switch Camera</span>
                </button>

                <button
                  type="button"
                  disabled={!cameraReady}
                  onClick={() => {
                    const video = cameraVideoRef.current;
                    const slot = activeCameraSlot;
                    if (!video || !slot || !video.videoWidth || !video.videoHeight) return;
                    const canvas = document.createElement('canvas');
                    canvas.width = video.videoWidth;
                    canvas.height = video.videoHeight;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) return;
                    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                    canvas.toBlob(
                      (blob) => {
                        if (!blob) return;
                        const capturedFile = new File(
                          [blob],
                          `${slot}-camera-${Date.now()}.jpg`,
                          { type: 'image/jpeg' }
                        );
                        const setter =
                          slot === 'aadhar'
                            ? setAadharDoc
                            : slot === 'pan'
                              ? setPanDoc
                              : slot === 'voter_id'
                                ? setVoterIdDoc
                                : setLightBillDoc;
                        handleCloseCameraModal();
                        void handleUploadAndScanKycDoc(slot, capturedFile, setter, {
                          allowCameraImage: true,
                        });
                      },
                      'image/jpeg',
                      0.9
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F96302] hover:bg-[#EA580C] disabled:opacity-50 px-4 py-2 text-xs font-bold text-white shadow-xs cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Click Photo &amp; Upload</span>
                </button>
              </div>

              <div className="border-t border-slate-100 pt-2.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>On mobile phone? You can also open device camera app:</span>
                <label className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 font-semibold text-[#0B1F51] hover:bg-blue-100 cursor-pointer whitespace-nowrap">
                  <Camera className="h-3 w-3 text-[#0D63C9]" />
                  <span>Phone Native Camera</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="sr-only"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      const slot = activeCameraSlot;
                      if (!file || !slot) return;
                      const setter =
                        slot === 'aadhar'
                          ? setAadharDoc
                          : slot === 'pan'
                            ? setPanDoc
                            : slot === 'voter_id'
                              ? setVoterIdDoc
                              : setLightBillDoc;
                      handleCloseCameraModal();
                      await handleUploadAndScanKycDoc(slot, file, setter, {
                        allowCameraImage: true,
                      });
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Full Navigation Drawer (320px - 767px) */}
      {mobileDrawerOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Website navigation menu"
        >
          <div
            className="fixed inset-0 bg-[#0A1E46]/60 backdrop-blur-[2px]"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative z-10 flex h-full w-[82vw] max-w-[300px] flex-col bg-[#0A1E46] text-white shadow-2xl pt-safe pb-safe">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-4">
              <OneClickLogo variant="dark" compact />
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-blue-100 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1" aria-label="All website pages">
              {(
                [
                  { id: 'overview', label: 'Home', icon: Home },
                  { id: 'plans', label: 'Fiber Plans', icon: Wifi },
                  { id: 'iptv', label: 'IPTV & OTT', icon: Tv },
                  { id: 'pay', label: 'Renew Plan', icon: CreditCard },
                  ...(!isRegisteredSession
                    ? [{ id: 'book' as const, label: 'Book Connection @ ₹300', icon: PackageCheck }]
                    : []),
                  { id: 'track', label: 'Track Booking', icon: Search },
                  { id: 'wifi_shift', label: 'Wi-Fi & Shifting', icon: RefreshCw },
                  { id: 'refer', label: 'Refer & Earn', icon: Gift },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                if (item.id === 'pay') {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        openPlanRenewPopup({
                          sourceLabel: 'Mobile Menu: Renew Plan',
                        })
                      }
                      className="w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-blue-100 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                }
                if (item.id === 'book') {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        openBooking300Popup({
                          sourceLabel: 'Mobile Menu: Book Connection @ ₹300',
                        })
                      }
                      className="w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-blue-100 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                }
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchView(item.id)}
                    className={`w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F96302] text-white'
                        : 'text-blue-100 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  onOpenCustomerApp('complaints');
                }}
                className="w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-blue-100 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <MessageCircle className="h-4 w-4 shrink-0 text-orange-300" />
                <span className="truncate">Complaints &amp; Support</span>
              </button>
            </nav>

            <div className="border-t border-white/10 p-3.5 space-y-2.5">
              {loggedInCustomer ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    onOpenCustomerApp('overview', loggedInCustomer.id);
                  }}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#F96302] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#EA580C] cursor-pointer"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>Open Customer App</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    if (onOpenLoginModal) onOpenLoginModal();
                    else onOpenCustomerApp('overview');
                  }}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#F96302] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#EA580C] cursor-pointer"
                >
                  <User className="h-4 w-4" />
                  <span>Customer Login / Sign Up</span>
                </button>
              )}

              <PWAInstallButton variant="sidebar" />

              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  void shareAppAndReferFriend({
                    referralCode: effectiveReferUserId
                      ? `ONECLICK-${effectiveReferUserId.replace('OC-', '')}`
                      : undefined,
                    customerName: loggedInCustomer?.name,
                  });
                }}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-500/15 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 active:scale-95 transition-all cursor-pointer"
              >
                <Share2 className="h-4 w-4 text-cyan-300" />
                <span>Share App &amp; Refer Friend</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  onOpenOperatorPortal();
                }}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-blue-100 hover:bg-white/15 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4 text-[#F96302]" />
                <span>Operator / Admin Portal</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Scroll-to-Top Shortcut Button (1-Tap Back to Top) */}
      {showScrollTop && (
        <button
          type="button"
          onClick={() => {
            triggerHapticFeedback(8);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="md:hidden fixed bottom-[calc(5.1rem+env(safe-area-inset-bottom,0px))] right-3 z-40 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#0F1C3F]/95 backdrop-blur-xl text-cyan-300 shadow-lg border border-cyan-500/35 hover:bg-[#13234E] transition-transform active:scale-95 cursor-pointer no-print"
          aria-label="Scroll to top"
          title="Back to Top"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      )}

      {/* Native Fixed 5-Tab Bottom Navigation Bar (Home, Plans, Renew, IPTV & OTT, Account) */}
      <nav
        aria-label="Mobile app dock"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 pl-safe pr-safe min-h-[68px] px-1.5 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom,0px))] border-t border-slate-800/90 bg-[#040814]/95 backdrop-blur-xl shadow-[0_-10px_32px_rgba(2,6,23,0.75)] grid grid-cols-5 gap-1 no-print"
      >
        <button
          type="button"
          onClick={() => {
            triggerHapticFeedback(10);
            switchView('overview');
          }}
          className={`relative min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[10px] font-semibold transition-all duration-150 active:scale-95 cursor-pointer ${
            activeView === 'overview' && !(quickPrePayState.isOpen && quickPrePayState.mode === 'plan_renew')
              ? 'bg-gradient-to-b from-cyan-500/20 to-amber-500/15 border border-cyan-400/45 text-cyan-300 shadow-[0_0_14px_rgba(6,182,212,0.22)]'
              : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          {activeView === 'overview' && !(quickPrePayState.isOpen && quickPrePayState.mode === 'plan_renew') && (
            <span className="absolute -top-0.5 h-1 w-6 rounded-full bg-gradient-to-r from-cyan-400 to-amber-400" />
          )}
          <Home className="h-5 w-5" />
          <span className="truncate">Home</span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHapticFeedback(10);
            switchView('plans');
          }}
          className={`relative min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[10px] font-semibold transition-all duration-150 active:scale-95 cursor-pointer ${
            activeView === 'plans'
              ? 'bg-gradient-to-b from-cyan-500/20 to-amber-500/15 border border-cyan-400/45 text-cyan-300 shadow-[0_0_14px_rgba(6,182,212,0.22)]'
              : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          {activeView === 'plans' && (
            <span className="absolute -top-0.5 h-1 w-6 rounded-full bg-gradient-to-r from-cyan-400 to-amber-400" />
          )}
          <Wifi className="h-5 w-5" />
          <span className="truncate">Plans</span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHapticFeedback(10);
            openPlanRenewPopup({
              sourceLabel: 'Mobile Bottom Dock: Renew',
            });
          }}
          className={`relative min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[10px] font-semibold transition-all duration-150 active:scale-95 cursor-pointer ${
            (quickPrePayState.isOpen && quickPrePayState.mode === 'plan_renew') || activeView === 'pay'
              ? 'bg-gradient-to-b from-amber-500/25 to-cyan-500/15 border border-amber-400/45 text-amber-300 shadow-[0_0_14px_rgba(249,115,22,0.22)]'
              : 'border border-transparent text-slate-400 hover:text-amber-300 hover:bg-white/5'
          }`}
        >
          <CreditCard className="h-5 w-5" />
          <span className="truncate">Renew</span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHapticFeedback(10);
            switchView('iptv');
          }}
          className={`relative min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[10px] font-semibold transition-all duration-150 active:scale-95 cursor-pointer ${
            activeView === 'iptv'
              ? 'bg-gradient-to-b from-cyan-500/20 to-amber-500/15 border border-cyan-400/45 text-cyan-300 shadow-[0_0_14px_rgba(6,182,212,0.22)]'
              : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          {activeView === 'iptv' && (
            <span className="absolute -top-0.5 h-1 w-6 rounded-full bg-gradient-to-r from-cyan-400 to-amber-400" />
          )}
          <Tv className="h-5 w-5" />
          <span className="truncate">IPTV &amp; OTT</span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHapticFeedback(10);
            if (loggedInCustomer) {
              onOpenCustomerApp('overview', loggedInCustomer.id);
            } else if (onOpenLoginModal) {
              onOpenLoginModal();
            } else {
              onOpenCustomerApp('overview');
            }
          }}
          className="relative min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-2xl border border-transparent px-1 text-[10px] font-semibold text-cyan-300 hover:bg-white/5 transition-all duration-150 active:scale-95 cursor-pointer"
        >
          {loggedInCustomer ? <UserCheck className="h-5 w-5" /> : <User className="h-5 w-5" />}
          <span className="truncate">Account</span>
        </button>
      </nav>

      {/* Mobile Top Bar Notification Bell Drawer */}
      <MobileAlertsModal
        isOpen={mobileAlertsOpen}
        onClose={() => setMobileAlertsOpen(false)}
        loggedInCustomer={loggedInCustomer}
        onNoticesUpdated={(count, latest) => {
          setMobileActiveNoticeCount(count);
          if (latest !== undefined) setLatestActiveNotice(latest);
        }}
      />

      {/* Direct No-Login Building Selection & Checkout Modal for New Connections & Plan Renewals */}
      {quickPrePayState.isOpen && (
        <React.Suspense fallback={null}>
          <QuickPrePaymentModal
            isOpen={quickPrePayState.isOpen}
            mode={quickPrePayState.mode}
            preselectedOptionKey={quickPrePayState.preselectedOptionKey}
            prefillArea={quickPrePayState.prefillArea}
            prefillAddress={quickPrePayState.prefillAddress}
            prefillPin={quickPrePayState.prefillPin}
            skipAutoGps={quickPrePayState.skipAutoGps}
            sourceLabel={quickPrePayState.sourceLabel}
            defaultFullName={loggedInCustomer?.name || matchedCustomer?.name || leadName || undefined}
            defaultMobile={
              loggedInCustomer?.mobile ||
              matchedCustomer?.mobile ||
              quickBillingMobile ||
              lookupMobile ||
              leadMobile ||
              undefined
            }
            defaultUserId={
              loggedInCustomer?.userId ||
              matchedCustomer?.userId ||
              quickBillingUserId ||
              lookupUserId ||
              undefined
            }
            onClose={() =>
              setQuickPrePayState((prev) => ({
                ...prev,
                isOpen: false,
              }))
            }
            onOpenReceipt={(merchantOrderId) =>
              setReceiptModalState({ isOpen: true, orderId: merchantOrderId })
            }
            onTrackTrackingId={(trackingId) => {
              setQuickPrePayState((prev) => ({ ...prev, isOpen: false }));
              setTrackQuery(trackingId);
              switchView('track');
              void runTrackLookup(trackingId);
            }}
            onConfirmDirectBooking={(payload) =>
              onSubmitConnectionRequest({
                fullName: payload.fullName,
                mobile: payload.mobile,
                area: payload.buildingAndArea,
                address: payload.buildingAndArea,
                pincode: payload.pincode || '421306',
                latitude: payload.latitude,
                longitude: payload.longitude,
                gpsLocation: payload.gpsLocation,
                mapsUrl: payload.mapsUrl,
                kycDocs: payload.kycDocs,
                planName: payload.planName,
                planMonthlyPrice: payload.amountInr || 500,
                accountCustomerId: loggedInCustomer?.id,
                paymentMethod: 'Cash',
                bankOrGatewayName: '₹300 Booking Advance (Adjusted in Plan)',
              })
            }
            onSavedBookingLead={(lead) => {
              try {
                onSubmitConnectionRequest({
                  fullName: lead.fullName,
                  mobile: lead.mobile,
                  area: lead.areaOrLandmark,
                  address: lead.areaOrLandmark,
                  pincode: lead.pincode || '421306',
                  latitude: lead.latitude,
                  longitude: lead.longitude,
                  gpsLocation: lead.gpsLocation,
                  mapsUrl: lead.mapsUrl,
                  kycDocs: lead.kycDocs,
                  planName: lead.planName || 'OneClick Fiber Broadband',
                  planMonthlyPrice: lead.amountInr || 500,
                  accountCustomerId: loggedInCustomer?.id,
                  paymentMethod: 'PhonePe',
                  bankOrGatewayName: 'PhonePe Standard Checkout',
                });
              } catch {
                // Keep checkout non-blocking
              }
            }}
          />
        </React.Suspense>
      )}

      {/* 5 Mandatory Legal & Compliance Policy Pages */}
      {activeCompliancePage && (
        <React.Suspense fallback={null}>
          <LegalComplianceModal
            activePage={activeCompliancePage}
            onSelectPage={openCompliancePage}
            onClose={closeCompliancePage}
          />
        </React.Suspense>
      )}

      {/* PhonePe Payment Receipt & Order Status Verification Modal */}
      {receiptModalState.isOpen && (
        <React.Suspense fallback={null}>
          <PhonePePaymentStatusModal
            isOpen={receiptModalState.isOpen}
            initialOrderId={receiptModalState.orderId}
            onClose={() => setReceiptModalState({ isOpen: false, orderId: '' })}
            onPaymentVerified={(order: PhonePeOrderRecord) => {
              try {
                if (order.orderType === 'new_connection') {
                  onSubmitConnectionRequest({
                    fullName: order.fullName,
                    mobile: order.mobile,
                    area: order.address,
                    address: order.address,
                    pincode: order.pincode || '421306',
                    planName: `${order.planName} (${order.validityLabel})`,
                    planMonthlyPrice: order.amountInr,
                    accountCustomerId: loggedInCustomer?.id,
                    paymentMethod: 'PhonePe',
                    bankOrGatewayName: 'PhonePe Standard Checkout',
                    customRef: order.transactionId || order.merchantOrderId,
                    utrNumber: order.transactionId || order.merchantOrderId,
                  });
                }
                if (onRecordStandalonePayment) {
                  onRecordStandalonePayment({
                    customerId: loggedInCustomer?.id || `phonepe-${order.mobile || order.merchantOrderId}`,
                    userId: order.userId || loggedInCustomer?.userId || order.mobile || order.merchantOrderId,
                    name: order.fullName,
                    mobile: order.mobile,
                    paymentType: order.orderType === 'new_connection' ? 'connection_booking' : 'plan_renewal',
                    description: `${order.planName} (${order.validityLabel})`,
                    planName: order.planName,
                    amount: order.amountInr,
                    paymentMethod: 'PhonePe',
                    bankOrGatewayName: `PhonePe (${order.paymentMode || 'Online'})`,
                    customRef: order.transactionId || order.merchantOrderId,
                    status: 'success',
                    source: 'PhonePe Standard Checkout',
                  });
                }
              } catch {
                // Keep verification receipt flow non-blocking
              }
            }}
          />
        </React.Suspense>
      )}
    </div>
  );
};

function ZapIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8" />
      <path d="M8 12h8" />
    </svg>
  );
}

function GoogleMarkIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}
