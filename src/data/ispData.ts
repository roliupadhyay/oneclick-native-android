import {
  BroadbandPlan,
  BillRecord,
  ComplaintRecord,
  ConnectionRequest,
  CustomerAccount,
} from '../types/isp';

export const COMPANY_INFO = {
  brandShort: 'OneClick Internet Broadband Services',
  legalName: 'OneClick Internet Broadband Services',
  businessType: 'Sole Proprietorship',
  tagline: 'Click · Connect · Enjoy',
  supportPhone: '+91 7208749934',
  nocPhone: '+91 7208749934',
  supportEmail: 'oneclickinternetbroadband@gmail.com',
  workingHours: 'Monday – Sunday, 10:00 AM – 7:00 PM',
  serviceRegion: 'Kalyan East & Ulhasnagar (Maharashtra)',
  instagramHandle: '@oneclickinternetbroadband',
  instagramUrl: 'https://www.instagram.com/oneclickinternetbroadband',
  whatsappUrl: 'https://wa.me/917208749934',
  googleReviewUrl: 'https://share.google/aIKSZfDkHM8kPh8c7',
  website: 'oneclickinternetbroadbandservices.com',
  officeAddress:
    'Shop No. 2, Nishank Apartment, Near Rijo Banquet Hall, Hanuman Nagar, Katemanevali, Kalyan East, Maharashtra - 421306',
  bookingFeeAmount: 300,
  merchantName: 'OneClick Internet Broadband Services',
};

export const INVOICE_TERMS_AND_CONDITIONS = [
  'All-Inclusive Price (No Hidden Charges). Official receipt issued by OneClick Internet Broadband Services (Sole Proprietorship).',
  'Technical error or duplicate payment debit: 100% refund is processed within 5–7 working days to the original payment method.',
  'New connection bookings canceled before fiber installation/activation are eligible for a full refund within 5–7 working days.',
  'Once a prepaid broadband plan is activated or consumed, plan charges are non-refundable.',
  'Support: +91 7208749934 · oneclickinternetbroadband@gmail.com (Monday – Sunday, 10:00 AM – 7:00 PM).',
];

export interface ServiceAreaLocation {
  area: string;
  landmarks: string;
  fiberReady: string;
  installEta: string;
}

export const KALYAN_EAST_421306_AREAS: ServiceAreaLocation[] = [
  {
    area: 'Hanuman Nagar',
    landmarks: 'Nishank Apt, Rijo Banquet Hall, Triveni Tower, Luvdeep Society, Dutt Krupa, Ma Santoshi Complex',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '2–3 Hours (Same Day)',
  },
  {
    area: 'Katemanevali & Katemanivali Naka',
    landmarks: 'Kripa Chambers, Gangagiri Apt, Ideal English School, Prasad Hotel, Pandurang Pawshe Nagar',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '2–4 Hours (Same Day)',
  },
  {
    area: 'Kailash Nagar',
    landmarks: 'Sai Height Residency, Dashrath Plaza, Shubham Paradise, Rai Paradise, Vaishnavi Park',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '3–4 Hours (Same Day)',
  },
  {
    area: 'Chinchpada Road',
    landmarks: 'Saket College, Saket Harmony, Satkar Tower, Laxmi Dham, Anugraha Tower, Shraddha Mahal',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '2–4 Hours (Same Day)',
  },
  {
    area: '100 Feet Road',
    landmarks: 'Rai Aragya, Rai Tulip, Krishna Paradise, Sahara Elite, Cheroba Chowk, Gopal Krishna Park',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '4–6 Hours (Same Day)',
  },
  {
    area: 'Khadegolwali & Gas Company Road',
    landmarks: 'Mangeshi Sanskar, Gajanan Icon, Gajanan Samridhi, Rai Valley, KDMC Office Area',
    fiberReady: '100% FTTH Fiber Active',
    installEta: 'Same Day / 1 Day',
  },
  {
    area: 'Vijay Nagar',
    landmarks: 'Vijay Nagar Fountain, Sai Ganesh Sankul, Ma Saraswati Apt, Bhagyoday Society, Fair Deal Society',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '3–5 Hours (Same Day)',
  },
  {
    area: 'Kolsewadi & Nana Pawshe Chowk',
    landmarks: 'Station Road, Model English School, Nutan Hindi High School, Durga Mata Mandir Road, Shivaji Colony',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '5–7 Hours (Same Day)',
  },
  {
    area: 'Bhagwan Nagar',
    landmarks: 'Lambodar Chawl, Parivartan Society, Gajanan Park, Nav Sagar Deep, Jay Jagdamba Society',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '5–7 Hours (Same Day)',
  },
  {
    area: 'Sai Baba Nagar',
    landmarks: 'Vaishnavi Society, Parvati Apartment, Puja Colony, Om Shree Siddhivinayak CHS',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '3–4 Hours (Same Day)',
  },
  {
    area: 'Tisgaon Pada & Tisgaon Naka',
    landmarks: 'Jai Vaishnavi Park, Aayush Heights, Hari Complex Phase 2, Gauri Vinayak Park',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '4–6 Hours (Same Day)',
  },
  {
    area: 'Mhatre Naka & 90 Feet Road',
    landmarks: 'Yashoda Palace, GK Mart, Radhe Krishna Apt, Saket Harmony Opposite',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '4–6 Hours (Same Day)',
  },
  {
    area: 'Shankar Pawshe Road & Krish Bar Area',
    landmarks: 'Sai Rachna, Hari Bhau Pawshe Pada, Happy Home Society, Bhagyashri Darshan',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '3–5 Hours (Same Day)',
  },
  {
    area: 'Vitthalwadi & Kamladevi College Area',
    landmarks: 'Rai Heritage, Adarsh Colony, KD College Back Side, Ganesh Nagar, Shani Mandir Road',
    fiberReady: '100% FTTH Fiber Active',
    installEta: 'Same Day / 1 Day',
  },
  {
    area: 'Nandivali',
    landmarks: 'Nandivali Panchanand, Ganesh Mandir Road, Om Sai Complex, Nandivali Gaon',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '6–8 Hours (Same Day)',
  },
  {
    area: 'Lokgram',
    landmarks: 'Lokgram Complex, Netivali Link Road, Kalyan East Railway Overbridge Area',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '6–8 Hours (Same Day)',
  },
  {
    area: 'Netivali',
    landmarks: 'Netivali Hill, Metro Mall Road, Chakki Naka, Janaki Nagar',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '1 Day (Within 24 Hrs)',
  },
  {
    area: 'Pisavli',
    landmarks: 'Pisavli Gaon, Regency Antilia Road, Malang Gad Road, Pisavli Naka',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '1 Day (Within 24 Hrs)',
  },
  {
    area: 'Adivali-Dhokali',
    landmarks: 'Adivali Gaon, Dhokali Pada, Haji Malang Road, Shree Complex',
    fiberReady: '100% FTTH Fiber Active',
    installEta: '1–2 Days',
  },
];

export const FOOTPRINT_12_LOCALITIES: string[] = [
  'Chinchpada',
  'Katemanivali',
  'Nandivali',
  'Tisgaon',
  'Kolsewadi',
  'Lokgram',
  'Netivali',
  'Pisavli',
  'Khadegolwali',
  'Vijay Nagar',
  'Hanuman Nagar',
  'Adivali-Dhokali',
];

export const IPTV_DEVICE_NOTICE = 'IPTV SUPPORT ONLY GOOGLE ANDROID TV, FIRE STICK';

export const IPTV_CATEGORIES = [
  'Live TV HD Channels',
  'Sports',
  'Movies',
  'News',
  'Kids',
  'Devotional',
  'Music',
];

export const IPTV_FEATURED_CHANNELS = [
  'Star Sports',
  'Sony Six',
  'Colors',
  'Zee TV',
  'Zee Cinema',
  '&tv',
  'NDTV India',
  'Aaj Tak',
];

export interface OneIPTVPack {
  id: string;
  name: string;
  durationLabel: string;
  months: number;
  price: number;
  quality: 'HD Platinum' | 'HD Gold' | 'SD Baseplan';
  accentColor: 'blue' | 'indigo' | 'teal';
  popular?: boolean;
  highlights: string[];
}

export const ONE_IPTV_PACKS: OneIPTVPack[] = [
  {
    id: 'iptv-hd-platinum-3m',
    name: 'One IPTV – HD Platinum',
    durationLabel: '3 Month',
    months: 3,
    price: 950,
    quality: 'HD Platinum',
    accentColor: 'indigo',
    popular: true,
    highlights: [
      'All Live TV HD Channels · Sports, Movies, News, Kids, Devotional & Music',
      '3 Months validity · Best value pack',
      'Supported on Google Android TV & Amazon Fire Stick',
    ],
  },
  {
    id: 'iptv-hd-gold-3m',
    name: 'One IPTV – HD Gold',
    durationLabel: '3 Month',
    months: 3,
    price: 850,
    quality: 'HD Gold',
    accentColor: 'blue',
    highlights: [
      'Popular Live TV HD Channels · Sports, Movies, News & Entertainment',
      '3 Months validity · Savings over monthly pack',
      'Supported on Google Android TV & Amazon Fire Stick',
    ],
  },
  {
    id: 'iptv-hd-gold-1m',
    name: 'One IPTV – HD Gold',
    durationLabel: '1 Month',
    months: 1,
    price: 300,
    quality: 'HD Gold',
    accentColor: 'blue',
    highlights: [
      'Popular Live TV HD Channels · Sports, Movies, News & Kids',
      '1 Month flexible validity',
      'Supported on Google Android TV & Amazon Fire Stick',
    ],
  },
  {
    id: 'iptv-hd-platinum-1m',
    name: 'One IPTV – HD Platinum',
    durationLabel: '1 Month',
    months: 1,
    price: 400,
    quality: 'HD Platinum',
    accentColor: 'indigo',
    highlights: [
      'Complete Live TV HD Platinum bouquet · All Sports, Movies & News',
      '1 Month flexible validity',
      'Supported on Google Android TV & Amazon Fire Stick',
    ],
  },
  {
    id: 'iptv-sd-baseplan-1m',
    name: 'One IPTV – SD Baseplan',
    durationLabel: '1 Month',
    months: 1,
    price: 250,
    quality: 'SD Baseplan',
    accentColor: 'teal',
    highlights: [
      'Essential Live TV SD Channels · News, Movies, Kids, Devotional & Music',
      '1 Month starter pack at ₹250',
      'Supported on Google Android TV & Amazon Fire Stick',
    ],
  },
];

export const IMAGES = {
  hero: '/src/assets/images/hero_fiber_broadband_1796659508467.jpg',
  router: '/src/assets/images/fiber_router_home_1796659507144.jpg',
  noc: '/src/assets/images/noc_network_operations_1796659508550.jpg',
};

export const BROADBAND_PLANS: BroadbandPlan[] = [
  {
    id: 'plan-50',
    name: '50 Mbps Fiber',
    audience: 'Best for Home Starter',
    speedMbps: 50,
    uploadMbps: 50,
    monthlyPrice: 500,
    tierColor: 'teal',
    tenureRates: [
      { cycle: '1m', label: '1 Month', months: 1, monthlyPrice: 500, totalPrice: 500 },
      { cycle: '6m', label: '6 Months', months: 6, monthlyPrice: 367, totalPrice: 2200, savePercent: 27 },
      { cycle: '12m', label: '12 Months', months: 12, monthlyPrice: 342, totalPrice: 4100, savePercent: 32 },
      { cycle: '24m', label: '24 Months', months: 24, monthlyPrice: 317, totalPrice: 7600, savePercent: 37 },
    ],
    dataPolicy: 'Truly Unlimited Data · 100% Fiber',
    routerIncluded: 'High-Speed Fiber ONT Router',
    installationNote: 'Free Installation* (T&C Apply) · ₹300 booking adjusted in plan',
  },
  {
    id: 'plan-100',
    name: '100 Mbps Fiber',
    audience: 'Best for Basic Use',
    speedMbps: 100,
    uploadMbps: 100,
    monthlyPrice: 650,
    tierColor: 'blue',
    tenureRates: [
      { cycle: '1m', label: '1 Month', months: 1, monthlyPrice: 650, totalPrice: 650 },
      { cycle: '6m', label: '6 Months', months: 6, monthlyPrice: 400, totalPrice: 2400, savePercent: 38 },
      { cycle: '12m', label: '12 Months', months: 12, monthlyPrice: 375, totalPrice: 4500, savePercent: 42 },
      { cycle: '24m', label: '24 Months', months: 24, monthlyPrice: 350, totalPrice: 8400, savePercent: 46 },
    ],
    dataPolicy: 'Truly Unlimited Data · 100% Fiber',
    routerIncluded: 'High-Speed Syrotech Fiber ONT',
    installationNote: 'Free Installation* (T&C Apply) · ₹300 booking adjusted in plan',
  },
  {
    id: 'plan-200',
    name: '200 Mbps Fiber',
    audience: 'Best for HD Streaming',
    speedMbps: 200,
    uploadMbps: 200,
    monthlyPrice: 800,
    tierColor: 'emerald',
    tenureRates: [
      { cycle: '1m', label: '1 Month', months: 1, monthlyPrice: 800, totalPrice: 800 },
      { cycle: '6m', label: '6 Months', months: 6, monthlyPrice: 500, totalPrice: 3000, savePercent: 38 },
      { cycle: '12m', label: '12 Months', months: 12, monthlyPrice: 475, totalPrice: 5700, savePercent: 41 },
      { cycle: '24m', label: '24 Months', months: 24, monthlyPrice: 400, totalPrice: 9600, savePercent: 50 },
    ],
    dataPolicy: 'Truly Unlimited Data · 100% Fiber',
    routerIncluded: 'Dual-Band Wi-Fi ONT Router',
    installationNote: 'Free Installation* (T&C Apply) · ₹300 booking adjusted in plan',
    recommended: true,
  },
  {
    id: 'plan-300',
    name: '300 Mbps Fiber',
    audience: 'Best for Power Users',
    speedMbps: 300,
    uploadMbps: 300,
    monthlyPrice: 1000,
    tierColor: 'orange',
    tenureRates: [
      { cycle: '1m', label: '1 Month', months: 1, monthlyPrice: 1000, totalPrice: 1000 },
      { cycle: '6m', label: '6 Months', months: 6, monthlyPrice: 800, totalPrice: 4800, savePercent: 20 },
      { cycle: '12m', label: '12 Months', months: 12, monthlyPrice: 600, totalPrice: 7200, savePercent: 40 },
      { cycle: '24m', label: '24 Months', months: 24, monthlyPrice: 500, totalPrice: 12000, savePercent: 50 },
    ],
    dataPolicy: 'Truly Unlimited Data · 100% Fiber',
    routerIncluded: 'Gigabit Dual-Band Wi-Fi ONT',
    installationNote: 'Free Installation* (T&C Apply) · ₹300 booking adjusted in plan',
  },
  {
    id: 'plan-500',
    name: '500 Mbps Fiber',
    audience: 'Best for Office / Heavy Use',
    speedMbps: 500,
    uploadMbps: 500,
    monthlyPrice: 1500,
    tierColor: 'purple',
    tenureRates: [
      { cycle: '1m', label: '1 Month', months: 1, monthlyPrice: 1500, totalPrice: 1500 },
      { cycle: '6m', label: '6 Months', months: 6, monthlyPrice: 1000, totalPrice: 6000, savePercent: 33 },
      { cycle: '12m', label: '12 Months', months: 12, monthlyPrice: 800, totalPrice: 9600, savePercent: 47 },
      { cycle: '24m', label: '24 Months', months: 24, monthlyPrice: 600, totalPrice: 14400, savePercent: 60 },
    ],
    dataPolicy: 'Truly Unlimited Data · 100% Fiber',
    routerIncluded: 'Enterprise Dual-Band Wi-Fi 6 ONT',
    installationNote: 'Free Installation* (T&C Apply) · ₹300 booking adjusted in plan',
  },
];

export function computeBillTotals(baseAmount: number) {
  const cleanTotal = Number(baseAmount.toFixed(2));
  return { cgstAmount: 0, sgstAmount: 0, totalAmount: cleanTotal };
}

export function formatDateShort(date: Date): string {
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

/**
 * Billing effective start date: counts strictly from tomorrow's date onward
 * for all new renewals & activations.
 */
export function getTomorrowDate(): Date {
  return addDays(new Date(), 1);
}

export function getTomorrowDateString(): string {
  return formatDateShort(getTomorrowDate());
}

/**
 * Exact 30-days-per-month duration & expiry calculation:
 * 1 Month = 30 days, 3 Months = 90 days, 6 Months = 180 days,
 * 12 Months = 360 days, 24 Months = 720 days.
 */
export function getPlanMonthsFromValidity(validityDays?: number): number {
  if (!validityDays || validityDays <= 0) return 1;
  return Math.max(1, Math.round(validityDays / 30));
}

export function formatPlanDurationLabel(months: number): string {
  const m = Math.max(1, Math.round(months));
  const days = m * 30;
  return `${m} ${m === 1 ? 'Month' : 'Months'} (${days} Days)`;
}

export function calculatePlanExpiryFromDate(startDate: Date, months: number) {
  const safeMonths = Math.max(1, Math.round(months));
  const validityDays = safeMonths * 30;
  const expiryDt = addDays(startDate, validityDays);
  return {
    months: safeMonths,
    validityDays,
    durationLabel: formatPlanDurationLabel(safeMonths),
    startDateStr: formatDateShort(startDate),
    expiryDateStr: formatDateShort(expiryDt),
  };
}

// Strict Customer Data Isolation: never embed or ship customer directory PII into public browser memory.
// Operator directory rows are loaded dynamically ONLY after Operator authentication.
export const INITIAL_CUSTOMERS: CustomerAccount[] = [];

/**
 * Deterministically builds strictly the LAST 2 MONTHS bills for any subscriber
 * (1 current/latest month bill + 1 previous month paid renewal bill).
 */
export function buildLastTwoBillsForCustomer(customer: CustomerAccount): BillRecord[] {
  const { cgstAmount, sgstAmount, totalAmount } = computeBillTotals(customer.monthlyTariff);
  const accSeed = Number((customer.accountNumber || '1042').replace(/\D/g, '').slice(-4)) || 1042;
  const invCurr = `INV-OC-26-${String(4000 + (accSeed % 5000)).padStart(4, '0')}`;
  const invPrev = `INV-OC-26-${String(2000 + (accSeed % 5000)).padStart(4, '0')}`;

  const planMonths = getPlanMonthsFromValidity(customer.planValidityDays);
  const validityDays = planMonths * 30;
  const durationLabel = formatPlanDurationLabel(planMonths);

const BILL_TOMORROW_REF = getTomorrowDate();

  // Compute exact 30-day-multiple start & expiry for previous renewal statement
  const parsedCurrStart = new Date(customer.planStartDate);
  const validCurrStart = Number.isNaN(parsedCurrStart.getTime())
    ? addDays(BILL_TOMORROW_REF, -validityDays)
    : parsedCurrStart;
  const prevStartDt = addDays(validCurrStart, -validityDays);
  const prevExpiryDt = addDays(prevStartDt, validityDays);
  const prevStartStr = formatDateShort(prevStartDt);
  const prevExpiryStr = formatDateShort(prevExpiryDt);

  // Zero pending dues today: both last-2-months statements are settled; new billing starts tomorrow
  const currBill: BillRecord = {
    id: `bill-${customer.id}-m1`,
    invoiceNumber: invCurr,
    customerId: customer.id,
    customerUserId: customer.userId,
    customerName: customer.name,
    planName: customer.planName,
    planCode: customer.planCode,
    planMonths,
    validityDays,
    planValidity: durationLabel,
    planStartDate: customer.planStartDate,
    planExpiryDate: customer.expiryDate,
    speedMbps: customer.speedMbps,
    billingPeriod: `${customer.speedMbps} Mbps · ${durationLabel}`,
    issueDate: customer.planStartDate,
    dueDate: customer.expiryDate,
    baseAmount: customer.monthlyTariff,
    cgstAmount,
    sgstAmount,
    totalAmount,
    status: 'paid',
    billType: 'renewal',
    paidDate: customer.planStartDate,
    paymentMethod: 'UPI_QR',
    transactionRef: `QR-2612${String(accSeed).padStart(4, '0')}91`,
  };

  const prevBill: BillRecord = {
    id: `bill-${customer.id}-m2`,
    invoiceNumber: invPrev,
    customerId: customer.id,
    customerUserId: customer.userId,
    customerName: customer.name,
    planName: customer.planName,
    planCode: customer.planCode,
    planMonths,
    validityDays,
    planValidity: durationLabel,
    planStartDate: prevStartStr,
    planExpiryDate: prevExpiryStr,
    speedMbps: customer.speedMbps,
    billingPeriod: `${customer.speedMbps} Mbps · ${durationLabel}`,
    issueDate: prevStartStr,
    dueDate: prevExpiryStr,
    baseAmount: customer.monthlyTariff,
    cgstAmount,
    sgstAmount,
    totalAmount,
    status: 'paid',
    billType: 'renewal',
    paidDate: prevStartStr,
    paymentMethod: 'UPI_QR',
    transactionRef: `QR-2611${String(accSeed).padStart(4, '0')}44`,
  };

  return [currBill, prevBill];
}

export const INITIAL_BILLS: BillRecord[] = [];

export const INITIAL_COMPLAINTS: ComplaintRecord[] = [];

export const INITIAL_CONNECTION_REQUESTS: ConnectionRequest[] = [];
