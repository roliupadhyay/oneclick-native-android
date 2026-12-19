import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  Download,
  IndianRupee,
  MapPin,
  Megaphone,
  MessageCircle,
  MessageSquare,
  PackageCheck,
  Phone,
  Search,
  Send,
  Truck,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { COMPANY_INFO, KALYAN_EAST_421306_AREAS } from '../data/ispData';
import {
  BillRecord,
  ComplaintRecord,
  ComplaintStatus,
  ConnectionRequest,
  CustomerAccount,
  CustomerPaymentRecord,
} from '../types/isp';
import { formatINR, formatSpeedLabel } from '../utils/invoiceDownload';

export type SmartToolSection = 'expiry' | 'collection' | 'technician' | 'areas';

interface OperatorSmartToolsTabProps {
  activeSection?: SmartToolSection;
  onSectionChange?: (section: SmartToolSection) => void;
  hideHeaderTabs?: boolean;
  customers: CustomerAccount[];
  unifiedPayments: CustomerPaymentRecord[];
  extraBills: BillRecord[];
  connectionRequests: ConnectionRequest[];
  complaints: ComplaintRecord[];
  onOpenCustomer: (customer: CustomerAccount) => void;
  onUpdateBookingStatus: (reqId: string, status: ConnectionRequest['status']) => void;
  onUpdateComplaint: (
    complaintId: string,
    status: ComplaintStatus,
    note: string,
    author?: string,
    assignedEngineer?: string
  ) => void;
}

export interface TechnicianOption {
  name: string;
  phone: string;
  zone: string;
}

export const DEFAULT_TECHNICIANS: TechnicianOption[] = [
  { name: 'Ramesh Patil', phone: '7208749934', zone: 'Hanuman Nagar / Katemanevali' },
  { name: 'Suresh Jadhav', phone: '7208749934', zone: 'Chinchpada / 100ft Road' },
  { name: 'Vikram Shinde', phone: '7208749934', zone: 'Kolsewadi / Vijay Nagar' },
  { name: 'Ajay More', phone: '7208749934', zone: 'Tisgaon / Netivali / Lokgram' },
];

const REMINDED_STORAGE_KEY = 'oneclick_operator_reminded_v1';
const TECH_ASSIGN_STORAGE_KEY = 'oneclick_operator_tech_assign_v1';

function getTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function parseFlexibleDate(value?: string): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  // Try direct JS parsing (handles "09 Dec 2026", "2026-12-09", "09 Dec 2026, 05:10 pm")
  const cleaned = trimmed.replace(/,.*$/, '').trim();
  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed;
  }

  // Handle DD/MM/YYYY or DD-MM-YYYY
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(cleaned);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]) - 1;
    const year = Number(dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3]);
    const dt = new Date(year, month, day);
    if (!Number.isNaN(dt.getTime())) return dt;
  }

  return null;
}

function getDaysUntil(dateStr?: string): number | null {
  const dt = parseFlexibleDate(dateStr);
  if (!dt) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function isSameDay(dt: Date | null, ref: Date): boolean {
  if (!dt) return false;
  return (
    dt.getFullYear() === ref.getFullYear() &&
    dt.getMonth() === ref.getMonth() &&
    dt.getDate() === ref.getDate()
  );
}

function isSameMonth(dt: Date | null, ref: Date): boolean {
  if (!dt) return false;
  return dt.getFullYear() === ref.getFullYear() && dt.getMonth() === ref.getMonth();
}

function normalizeTenDigitMobile(mobile?: string): string {
  const digits = (mobile || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function resolveLocalityName(zone?: string, address?: string): string {
  if (zone && zone.trim().length > 1) return zone.trim();
  const hay = (address || '').toLowerCase();
  for (const loc of KALYAN_EAST_421306_AREAS) {
    const primary = loc.area.split('&')[0].trim().toLowerCase();
    if (primary.length >= 4 && hay.includes(primary)) {
      return loc.area.split('&')[0].trim();
    }
  }
  if (hay.includes('kolsewadi')) return 'Kolsewadi';
  if (hay.includes('tisgaon')) return 'Tisgaon';
  if (hay.includes('chinchpada')) return 'Chinchpada Road';
  if (hay.includes('hanuman')) return 'Hanuman Nagar';
  if (hay.includes('katemane') || hay.includes('katemanivali')) return 'Katemanevali';
  if (hay.includes('vijay nagar')) return 'Vijay Nagar';
  if (hay.includes('kailash')) return 'Kailash Nagar';
  if (hay.includes('netivali')) return 'Netivali';
  if (hay.includes('lokgram')) return 'Lokgram';
  if (hay.includes('nandivali')) return 'Nandivali';
  if (hay.includes('pisavli')) return 'Pisavli';
  return 'Kalyan East 421306';
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const raw = value === undefined || value === null ? '' : String(value);
  if (raw.includes(',') || raw.includes('"') || raw.includes('\n')) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function downloadCsvFile(fileName: string, headers: string[], rows: (string | number | undefined)[][]) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const OperatorSmartToolsTab: React.FC<OperatorSmartToolsTabProps> = ({
  activeSection,
  onSectionChange,
  hideHeaderTabs = false,
  customers: rawCustomers,
  unifiedPayments: rawUnifiedPayments,
  extraBills: rawExtraBills,
  connectionRequests: rawConnectionRequests,
  complaints: rawComplaints,
  onOpenCustomer,
  onUpdateBookingStatus,
  onUpdateComplaint,
}) => {
  const customers = useMemo(
    () => (Array.isArray(rawCustomers) ? rawCustomers.filter(Boolean) : []),
    [rawCustomers]
  );
  const unifiedPayments = useMemo(
    () => (Array.isArray(rawUnifiedPayments) ? rawUnifiedPayments.filter(Boolean) : []),
    [rawUnifiedPayments]
  );
  const extraBills = useMemo(
    () => (Array.isArray(rawExtraBills) ? rawExtraBills.filter(Boolean) : []),
    [rawExtraBills]
  );
  const connectionRequests = useMemo(
    () => (Array.isArray(rawConnectionRequests) ? rawConnectionRequests.filter(Boolean) : []),
    [rawConnectionRequests]
  );
  const complaints = useMemo(
    () => (Array.isArray(rawComplaints) ? rawComplaints.filter(Boolean) : []),
    [rawComplaints]
  );
  const [internalSection, setInternalSection] = useState<SmartToolSection>('expiry');
  const section = activeSection ?? internalSection;
  const setSection = (next: SmartToolSection) => {
    setInternalSection(next);
    onSectionChange?.(next);
  };

  // Point 1: Expiry & Renewal Alerts state
  const [expiryFilter, setExpiryFilter] = useState<'due' | 'expired' | 'expiring_soon' | 'all'>('due');
  const [expirySearch, setExpirySearch] = useState('');
  const [remindedMap, setRemindedMap] = useState<Record<string, string>>(() => {
    try {
      const raw = window.localStorage.getItem(REMINDED_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  });

  // Point 2: Collection Summary state
  const [collectionPeriod, setCollectionPeriod] = useState<'today' | 'month' | 'all'>('all');
  const [csvNotice, setCsvNotice] = useState('');

  // Point 3: Technician Dispatch state
  const [techJobFilter, setTechJobFilter] = useState<'all' | 'installs' | 'repairs'>('all');
  const [techAssignments, setTechAssignments] = useState<
    Record<string, { name: string; phone: string }>
  >(() => {
    try {
      const raw = window.localStorage.getItem(TECH_ASSIGN_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, { name: string; phone: string }>) : {};
    } catch {
      return {};
    }
  });
  const [customTechName, setCustomTechName] = useState('');
  const [customTechPhone, setCustomTechPhone] = useState('');
  const [techToast, setTechToast] = useState('');

  // Point 4: Area Summary & Broadcast Notice state
  const [selectedArea, setSelectedArea] = useState<string>('ALL');
  const [noticeTemplate, setNoticeTemplate] = useState<'outage' | 'renewal' | 'offer' | 'custom'>(
    'outage'
  );
  const [noticeText, setNoticeText] = useState(
    `Dear OneClick Fiber Customer,\n\nEmergency fiber cable maintenance is in progress in your Kalyan East 421306 area. Internet service will be restored within 1–2 hours.\n\nSupport: ${COMPANY_INFO.supportPhone}\n— OneClick Internet Broadband Services`
  );
  const [copiedBroadcast, setCopiedBroadcast] = useState(false);

  const todayKey = getTodayKey();

  const markRemindedToday = (customerId: string) => {
    setRemindedMap((prev) => {
      const next = { ...prev, [customerId]: todayKey };
      try {
        window.localStorage.setItem(REMINDED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const assignTechnician = (
    jobId: string,
    tech: { name: string; phone: string },
    complaintRef?: ComplaintRecord
  ) => {
    setTechAssignments((prev) => {
      const next = { ...prev, [jobId]: tech };
      try {
        window.localStorage.setItem(TECH_ASSIGN_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    if (complaintRef) {
      onUpdateComplaint(
        complaintRef.id,
        complaintRef.status === 'open' ? 'in_progress' : complaintRef.status,
        `Assigned field technician ${tech.name} (${tech.phone}).`,
        'Operator Admin',
        tech.name
      );
    }
    setTechToast(`Assigned ${tech.name} to job ${jobId}.`);
    window.setTimeout(() => setTechToast(''), 3000);
  };

  // =========================================================================
  // POINT 1 DATA: EXPIRY & RENEWAL ALERTS
  // =========================================================================
  const expiryAnalysis = useMemo(() => {
    const items = customers.map((c) => {
      const daysLeft = getDaysUntil(c.expiryDate);
      const isExpired =
        c.connectionStatus === 'expired' ||
        c.connectionStatus === 'suspended' ||
        (daysLeft !== null && daysLeft < 0);
      const isExpiringSoon =
        !isExpired &&
        (c.connectionStatus === 'expiring_soon' ||
          (daysLeft !== null && daysLeft >= 0 && daysLeft <= 7));
      const urgency: 'expired' | 'expiring_soon' | 'active' = isExpired
        ? 'expired'
        : isExpiringSoon
          ? 'expiring_soon'
          : 'active';
      return {
        customer: c,
        daysLeft,
        urgency,
        locality: resolveLocalityName(c.zone, c.address),
      };
    });

    items.sort((a, b) => {
      const rank = { expired: 0, expiring_soon: 1, active: 2 };
      if (rank[a.urgency] !== rank[b.urgency]) return rank[a.urgency] - rank[b.urgency];
      const da = a.daysLeft ?? 999;
      const db = b.daysLeft ?? 999;
      return da - db;
    });

    const expiredCount = items.filter((i) => i.urgency === 'expired').length;
    const expiringSoonCount = items.filter((i) => i.urgency === 'expiring_soon').length;
    const dueCount = expiredCount + expiringSoonCount;

    return { items, expiredCount, expiringSoonCount, dueCount };
  }, [customers]);

  const filteredExpiryItems = useMemo(() => {
    const q = expirySearch.trim().toLowerCase();
    const qDigits = expirySearch.replace(/\D/g, '');
    return expiryAnalysis.items.filter((item) => {
      if (expiryFilter === 'due' && item.urgency === 'active') return false;
      if (expiryFilter === 'expired' && item.urgency !== 'expired') return false;
      if (expiryFilter === 'expiring_soon' && item.urgency !== 'expiring_soon') return false;
      if (!q) return true;
      const c = item.customer;
      return (
        c.name.toLowerCase().includes(q) ||
        c.userId.toLowerCase().includes(q) ||
        (qDigits.length >= 3 && c.mobile.includes(qDigits)) ||
        item.locality.toLowerCase().includes(q) ||
        c.planName.toLowerCase().includes(q)
      );
    });
  }, [expiryAnalysis.items, expiryFilter, expirySearch]);

  // =========================================================================
  // POINT 2 DATA: DAILY & MONTHLY COLLECTION SUMMARY
  // =========================================================================
  const collectionStats = useMemo(() => {
    const now = new Date();
    const matchesPeriod = (dateStr?: string): boolean => {
      if (collectionPeriod === 'all') return true;
      const dt = parseFlexibleDate(dateStr);
      if (collectionPeriod === 'today') return isSameDay(dt, now);
      return isSameMonth(dt, now);
    };

    let onlineVerifiedAmt = 0;
    let onlineVerifiedCount = 0;
    let pendingUtrAmt = 0;
    let pendingUtrCount = 0;
    let failedCount = 0;

    for (const p of unifiedPayments) {
      if (!matchesPeriod(p.paidAt)) continue;
      const st = p.status || 'success';
      const amt = Number(p.amount) || 0;
      if (st === 'success') {
        onlineVerifiedAmt += amt;
        onlineVerifiedCount += 1;
      } else if (st === 'pending_verification') {
        pendingUtrAmt += amt;
        pendingUtrCount += 1;
      } else {
        failedCount += 1;
      }
    }

    let manualCashAmt = 0;
    let manualCashCount = 0;
    let manualUpiAmt = 0;
    let manualUpiCount = 0;

    for (const b of extraBills) {
      if (!matchesPeriod(b.issueDate || b.paidDate)) continue;
      if (b.status !== 'paid') continue;
      const amt = Number(b.totalAmount) || 0;
      if (b.bankOrGatewayName === 'UPI Payment') {
        manualUpiAmt += amt;
        manualUpiCount += 1;
      } else {
        manualCashAmt += amt;
        manualCashCount += 1;
      }
    }

    let bookingAdvanceAmt = 0;
    let bookingAdvanceCount = 0;
    for (const req of connectionRequests) {
      if (!matchesPeriod(req.createdAt)) continue;
      if (req.bookingPaid) {
        bookingAdvanceAmt += Number(req.bookingFeeAmount) || 0;
        bookingAdvanceCount += 1;
      }
    }

    const grandTotal = onlineVerifiedAmt + manualCashAmt + manualUpiAmt;
    return {
      onlineVerifiedAmt,
      onlineVerifiedCount,
      pendingUtrAmt,
      pendingUtrCount,
      failedCount,
      manualCashAmt,
      manualCashCount,
      manualUpiAmt,
      manualUpiCount,
      bookingAdvanceAmt,
      bookingAdvanceCount,
      grandTotal,
    };
  }, [unifiedPayments, extraBills, connectionRequests, collectionPeriod]);

  // =========================================================================
  // POINT 3 DATA: TECHNICIAN DISPATCH QUEUE
  // =========================================================================
  const pendingInstalls = useMemo(
    () => connectionRequests.filter((r) => r.status !== 'installed'),
    [connectionRequests]
  );
  const activeRepairs = useMemo(
    () => complaints.filter((c) => c.status !== 'resolved'),
    [complaints]
  );
  const totalFieldJobs = pendingInstalls.length + activeRepairs.length;

  // =========================================================================
  // POINT 4 DATA: AREA / ZONE BREAKDOWN
  // =========================================================================
  const areaSummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        area: string;
        total: number;
        active: number;
        due: number;
        openComplaints: number;
        pendingInstalls: number;
        customers: CustomerAccount[];
      }
    >();

    for (const c of customers) {
      const area = resolveLocalityName(c.zone, c.address);
      const entry = map.get(area) || {
        area,
        total: 0,
        active: 0,
        due: 0,
        openComplaints: 0,
        pendingInstalls: 0,
        customers: [],
      };
      entry.total += 1;
      if (c.connectionStatus === 'active') entry.active += 1;
      else entry.due += 1;
      entry.customers.push(c);
      map.set(area, entry);
    }

    for (const cmp of activeRepairs) {
      const area = resolveLocalityName(undefined, cmp.customerAddress);
      const entry = map.get(area) || {
        area,
        total: 0,
        active: 0,
        due: 0,
        openComplaints: 0,
        pendingInstalls: 0,
        customers: [],
      };
      entry.openComplaints += 1;
      map.set(area, entry);
    }

    for (const req of pendingInstalls) {
      const area = resolveLocalityName(undefined, req.address);
      const entry = map.get(area) || {
        area,
        total: 0,
        active: 0,
        due: 0,
        openComplaints: 0,
        pendingInstalls: 0,
        customers: [],
      };
      entry.pendingInstalls += 1;
      map.set(area, entry);
    }

    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [customers, activeRepairs, pendingInstalls]);

  const selectedAreaCustomers = useMemo(() => {
    if (selectedArea === 'ALL') return customers;
    const found = areaSummaries.find((a) => a.area === selectedArea);
    return found ? found.customers : [];
  }, [selectedArea, areaSummaries, customers]);

  const applyNoticeTemplate = (tpl: 'outage' | 'renewal' | 'offer' | 'custom') => {
    setNoticeTemplate(tpl);
    const areaLabel = selectedArea === 'ALL' ? 'Kalyan East 421306' : `${selectedArea} (421306)`;
    if (tpl === 'outage') {
      setNoticeText(
        `Dear OneClick Fiber Customer,\n\nFiber cable maintenance is in progress in ${areaLabel}. Internet speed will be restored shortly (1–2 hours).\n\nSupport: ${COMPANY_INFO.supportPhone}\n— OneClick Internet Broadband Services`
      );
    } else if (tpl === 'renewal') {
      setNoticeText(
        `Dear OneClick Fiber Customer,\n\nYour monthly broadband plan renewal is due. Please check your invoice on our website/app or contact our support desk to enjoy uninterrupted fiber internet in ${areaLabel}.\n\nSupport: ${COMPANY_INFO.supportPhone}`
      );
    } else if (tpl === 'offer') {
      setNoticeText(
        `Special Offer for ${areaLabel}!\n\nUpgrade to OneClick 100 Mbps / 200 Mbps Unlimited FTTH Fiber with zero downtime and same-day support.\n\nCall / WhatsApp: ${COMPANY_INFO.supportPhone}`
      );
    }
  };

  const buildRenewalReminderText = (c: CustomerAccount, daysLeft: number | null) => {
    const statusLine =
      daysLeft !== null && daysLeft < 0
        ? `expired ${Math.abs(daysLeft)} day(s) ago (${c.expiryDate})`
        : daysLeft === 0
          ? `is expiring TODAY (${c.expiryDate})`
          : `is expiring on ${c.expiryDate}`;
    return `Hello ${c.name},\n\nReminder from OneClick Internet Broadband Services (Kalyan East 421306):\nYour broadband plan (${c.planName} · ${formatSpeedLabel(
      c.speedMbps
    )}) for User ID ${c.userId} ${statusLine}.\n\nRenewal Amount: ${formatINR(
      c.monthlyTariff
    )}\nPay Online: ${COMPANY_INFO.website}\n\nPlease renew on time to avoid disconnection. Need help? Call/WhatsApp ${COMPANY_INFO.supportPhone}.`;
  };

  const buildTechJobWhatsappUrl = (params: {
    techPhone: string;
    techName: string;
    jobType: 'NEW INSTALLATION' | 'COMPLAINT REPAIR';
    refCode: string;
    customerName: string;
    customerMobile: string;
    address: string;
    details: string;
    lat?: number;
    lng?: number;
  }) => {
    const phone10 = normalizeTenDigitMobile(params.techPhone) || '7208749934';
    const mapsLine =
      params.lat && params.lng
        ? `\nGPS Location: https://maps.google.com/?q=${params.lat},${params.lng}`
        : '';
    const msg = `*OneClick Field Job Card (${params.jobType})*\nTech: ${params.techName}\nRef: ${params.refCode}\nCustomer: ${params.customerName}\nMobile: +91 ${params.customerMobile}\nAddress: ${params.address}${mapsLine}\nDetails: ${params.details}\n\nPlease update Operator once completed.`;
    return `https://wa.me/91${phone10}?text=${encodeURIComponent(msg)}`;
  };

  const handleExportPaymentsCsv = () => {
    downloadCsvFile(
      `OneClick_Payments_${todayKey}.csv`,
      [
        'Date/Time',
        'Status',
        'Customer Name',
        'User ID',
        'Mobile',
        'Plan',
        'Method',
        'UTR / Ref',
        '14-Digit Code',
        'Amount (INR)',
      ],
      unifiedPayments.map((p) => [
        p.paidAt,
        p.status || 'success',
        p.accountName,
        p.accountUserId,
        p.accountMobile || '',
        p.planName,
        p.bankOrGatewayName || p.paymentMethod,
        p.utrNumber || p.transactionRef,
        p.trackingNumber,
        p.amount,
      ])
    );
    setCsvNotice(`Downloaded Payments CSV (${unifiedPayments.length} rows).`);
    window.setTimeout(() => setCsvNotice(''), 3500);
  };

  const handleExportManualBillsCsv = () => {
    downloadCsvFile(
      `OneClick_Manual_Bills_${todayKey}.csv`,
      [
        'Invoice No',
        'Issue Date',
        'Expiry Date',
        'Customer Name',
        'User ID',
        'Mobile',
        'Plan',
        'Payment Mode',
        'Status',
        'Amount (INR)',
      ],
      extraBills.map((b) => [
        b.invoiceNumber,
        b.issueDate,
        b.planExpiryDate || b.dueDate,
        b.customerName,
        b.customerUserId || '',
        b.customerMobile || '',
        b.planName,
        b.bankOrGatewayName || 'Cash',
        b.status,
        b.totalAmount,
      ])
    );
    setCsvNotice(`Downloaded Manual Bills CSV (${extraBills.length} rows).`);
    window.setTimeout(() => setCsvNotice(''), 3500);
  };

  const handleExportSubscribersCsv = () => {
    downloadCsvFile(
      `OneClick_Subscribers_Expiry_${todayKey}.csv`,
      [
        'User ID',
        'Customer Name',
        'Mobile',
        'Area / Zone',
        'Address',
        'Plan',
        'Speed (Mbps)',
        'Monthly Tariff (INR)',
        'Expiry Date',
        'Status',
      ],
      customers.map((c) => [
        c.userId,
        c.name,
        c.mobile,
        resolveLocalityName(c.zone, c.address),
        c.address,
        c.planName,
        c.speedMbps,
        c.monthlyTariff,
        c.expiryDate,
        c.connectionStatus,
      ])
    );
    setCsvNotice(`Downloaded Subscribers CSV (${customers.length} rows).`);
    window.setTimeout(() => setCsvNotice(''), 3500);
  };

  const toolCards: {
    id: SmartToolSection;
    number: string;
    title: string;
    subtitle: string;
    metric: string;
    accent: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'expiry',
      number: '01',
      title: 'Expiry Alerts',
      subtitle: 'Renewal WhatsApp / SMS',
      metric: `${expiryAnalysis.dueCount} Due`,
      accent: 'text-amber-700',
      icon: BellRing,
    },
    {
      id: 'collection',
      number: '02',
      title: 'Collection & CSV',
      subtitle: 'Cash + UPI + Excel Export',
      metric: formatINR(collectionStats.grandTotal),
      accent: 'text-emerald-700',
      icon: IndianRupee,
    },
    {
      id: 'technician',
      number: '03',
      title: 'Technician Jobs',
      subtitle: 'Installs & Fault Dispatch',
      metric: `${totalFieldJobs} Active`,
      accent: 'text-[#0D63C9]',
      icon: Truck,
    },
    {
      id: 'areas',
      number: '04',
      title: 'Area & Notice',
      subtitle: 'Zone Health & Broadcast',
      metric: `${areaSummaries.length} Zones`,
      accent: 'text-[#F96302]',
      icon: Megaphone,
    },
  ];

  const dedicatedHeaders: Record<SmartToolSection, { title: string; subtitle: string }> = {
    expiry: {
      title: 'Expiry & Renewal Reminders',
      subtitle: 'Track upcoming expiries (next 7 days), expired subscribers, and send one-tap WhatsApp or SMS renewal reminders.',
    },
    collection: {
      title: 'Cash & UPI Collection',
      subtitle: 'Real-time Cash vs Paytm / UPI collection totals for Today, This Month, and All Time with instant CSV downloads.',
    },
    technician: {
      title: 'Technician Jobs',
      subtitle: 'Assign field engineers to new installations and fault complaints, dispatch WhatsApp job cards with GPS pins, and update job completion.',
    },
    areas: {
      title: 'Area-wise Network Notices',
      subtitle: 'Monitor Kalyan East zone health and generate instant outage, renewal, or promotional notices for subscribers.',
    },
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header */}
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-[#0A1E46] tracking-tight">
          {hideHeaderTabs ? dedicatedHeaders[section].title : 'Operator Daily Hub'}
        </h2>
        <p className="mt-0.5 text-sm text-slate-500">
          {hideHeaderTabs
            ? dedicatedHeaders[section].subtitle
            : '4 quick ISP tools — expiry reminders, Cash/UPI collection CSV reports, technician field dispatch, and area-wise outage broadcast.'}
        </p>
      </div>

      {/* 4-Point Responsive Selector: shown only in Hub mode */}
      {!hideHeaderTabs && (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3" role="tablist" aria-label="Operator Hub 4 Tools">
        {toolCards.map((card) => {
          const Icon = card.icon;
          const isActive = section === card.id;
          return (
            <button
              key={card.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSection(card.id)}
              className={`min-h-[82px] text-left rounded-xl border p-3 sm:p-4 transition-all cursor-pointer active:scale-[0.98] ${
                isActive
                  ? 'border-[#0B1F51] bg-[#0B1F51] text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                    isActive ? 'bg-white/15 text-[#FF9A4D]' : 'bg-slate-100 text-[#0B1F51]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span
                  className={`font-mono text-[11px] font-bold tabular-nums truncate max-w-[110px] ${
                    isActive ? 'text-[#FF9A4D]' : card.accent
                  }`}
                >
                  {card.metric}
                </span>
              </div>
              <p className="mt-2 text-xs sm:text-sm font-bold leading-tight truncate">
                {card.number}. {card.title}
              </p>
              <p
                className={`mt-0.5 text-[11px] leading-tight truncate ${
                  isActive ? 'text-blue-200' : 'text-slate-500'
                }`}
              >
                {card.subtitle}
              </p>
            </button>
          );
        })}
      </div>
      )}

      {/* =================================================================== */}
      {/* POINT 1: EXPIRY & RENEWAL ALERTS (1-TAP WHATSAPP / SMS REMINDER)    */}
      {/* =================================================================== */}
      {section === 'expiry' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#0B1F51]">
                  01. Expiry &amp; Renewal Reminders
                </h2>
                <p className="text-xs text-slate-500">
                  {expiryAnalysis.expiredCount} expired · {expiryAnalysis.expiringSoonCount}{' '}
                  expiring within 7 days · {customers.length} total subscribers
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <div className="md:col-span-5 relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={expirySearch}
                  onChange={(e) => setExpirySearch(e.target.value)}
                  placeholder="Search name, User ID, mobile, or area..."
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="md:col-span-7 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { id: 'due', label: `All Due (${expiryAnalysis.dueCount})` },
                    { id: 'expired', label: `Expired (${expiryAnalysis.expiredCount})` },
                    {
                      id: 'expiring_soon',
                      label: `Next 7 Days (${expiryAnalysis.expiringSoonCount})`,
                    },
                    { id: 'all', label: `All (${customers.length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setExpiryFilter(tab.id)}
                    className={`flex-1 sm:flex-none min-h-[36px] rounded-md px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      expiryFilter === tab.id
                        ? 'bg-white text-[#0B1F51] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredExpiryItems.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-2">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
              <p className="font-display text-sm font-bold text-[#0B1F51]">
                No subscribers in this filter
              </p>
              <p className="text-xs text-slate-500">
                Switch to &ldquo;All&rdquo; to send advance renewal reminders to any subscriber.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredExpiryItems.slice(0, 40).map(({ customer, daysLeft, urgency, locality }) => {
                const mob10 = normalizeTenDigitMobile(customer.mobile);
                const msgText = buildRenewalReminderText(customer, daysLeft);
                const waUrl = `https://wa.me/91${mob10}?text=${encodeURIComponent(msgText)}`;
                const smsUrl = `sms:+91${mob10}?body=${encodeURIComponent(msgText)}`;
                const remindedToday = remindedMap[customer.id] === todayKey;

                return (
                  <div
                    key={customer.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0B1F51] truncate">{customer.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500 font-mono truncate">
                          {customer.userId} · {customer.mobile}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatINR(customer.monthlyTariff)}
                        </p>
                        <p
                          className={`text-[11px] font-bold whitespace-nowrap ${
                            urgency === 'expired'
                              ? 'text-red-700'
                              : urgency === 'expiring_soon'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {urgency === 'expired'
                            ? daysLeft !== null && daysLeft < 0
                              ? `Expired ${Math.abs(daysLeft)}d ago`
                              : 'Expired'
                            : urgency === 'expiring_soon'
                              ? daysLeft === 0
                                ? 'Expires Today'
                                : `In ${daysLeft ?? 'few'} days`
                              : 'Active'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 border-t border-slate-100 pt-2.5">
                      <span>{formatSpeedLabel(customer.speedMbps)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Exp: {customer.expiryDate}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{locality}</span>
                      {remindedToday && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-emerald-700">Reminded today</span>
                        </>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => markRemindedToday(customer.id)}
                        className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] px-2.5 py-2 text-xs font-bold text-white transition-colors"
                      >
                        <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                        <span className="whitespace-nowrap">WhatsApp</span>
                      </a>
                      <a
                        href={smsUrl}
                        onClick={() => markRemindedToday(customer.id)}
                        className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-2 text-xs font-bold text-[#0B1F51] transition-colors"
                      >
                        <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                        <span className="whitespace-nowrap">SMS</span>
                      </a>
                      <a
                        href={`tel:+91${mob10}`}
                        className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-2 text-xs font-semibold text-slate-800 transition-colors"
                      >
                        <Phone className="h-3.5 w-3.5 shrink-0" />
                        <span className="whitespace-nowrap">Call</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => onOpenCustomer(customer)}
                        className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-2 text-xs font-semibold text-[#0B1F51] transition-colors cursor-pointer"
                      >
                        <UserCheck className="h-3.5 w-3.5 shrink-0" />
                        <span className="whitespace-nowrap">Profile</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* POINT 2: DAILY / MONTHLY COLLECTION SUMMARY + EXCEL CSV EXPORT      */}
      {/* =================================================================== */}
      {section === 'collection' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#0B1F51]">
                  02. Collection Summary &amp; Excel CSV Export
                </h2>
                <p className="text-xs text-slate-500">
                  Live Cash, UPI, and Manual Bill collection totals with 1-tap spreadsheet export.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start sm:self-auto">
                {(
                  [
                    { id: 'today', label: 'Today' },
                    { id: 'month', label: 'This Month' },
                    { id: 'all', label: 'All Time' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setCollectionPeriod(p.id)}
                    className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      collectionPeriod === p.id
                        ? 'bg-white text-[#0B1F51] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {csvNotice && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{csvNotice}</span>
              </div>
            )}

            {/* Financial Stat Grid — 2-col on mobile, 4-col on desktop */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 pt-1">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <p className="text-xs font-semibold text-emerald-800">Total Collected</p>
                <p className="mt-1 font-mono text-lg sm:text-2xl font-bold text-emerald-800 tabular-nums">
                  {formatINR(collectionStats.grandTotal)}
                </p>
                <p className="mt-0.5 text-[11px] text-emerald-700">
                  Verified UPI + Paid Manual Bills
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-xs font-semibold text-[#0D63C9]">Online UPI Verified</p>
                <p className="mt-1 font-mono text-lg sm:text-2xl font-bold text-[#0B1F51] tabular-nums">
                  {formatINR(collectionStats.onlineVerifiedAmt)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  {collectionStats.onlineVerifiedCount} verified payments
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-xs font-semibold text-slate-700">Manual Cash / UPI</p>
                <p className="mt-1 font-mono text-lg sm:text-2xl font-bold text-[#0B1F51] tabular-nums">
                  {formatINR(collectionStats.manualCashAmt + collectionStats.manualUpiAmt)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  Cash {formatINR(collectionStats.manualCashAmt)} · UPI{' '}
                  {formatINR(collectionStats.manualUpiAmt)}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                <p className="text-xs font-semibold text-amber-800">Pending UTR Approval</p>
                <p className="mt-1 font-mono text-lg sm:text-2xl font-bold text-amber-800 tabular-nums">
                  {formatINR(collectionStats.pendingUtrAmt)}
                </p>
                <p className="mt-0.5 text-[11px] text-amber-700">
                  {collectionStats.pendingUtrCount} awaiting check · {collectionStats.failedCount}{' '}
                  failed
                </p>
              </div>
            </div>

            {/* Channel Breakdown Bar */}
            <div className="border-t border-slate-100 pt-3.5 space-y-2.5">
              <p className="text-xs font-bold text-[#0B1F51]">Collection Breakdown</p>
              {[
                {
                  label: 'Website / App Verified UPI',
                  amount: collectionStats.onlineVerifiedAmt,
                  count: `${collectionStats.onlineVerifiedCount} txns`,
                  barClass: 'bg-[#0D63C9]',
                },
                {
                  label: 'Manual Bill — Cash Counter',
                  amount: collectionStats.manualCashAmt,
                  count: `${collectionStats.manualCashCount} bills`,
                  barClass: 'bg-emerald-600',
                },
                {
                  label: 'Manual Bill — Direct UPI',
                  amount: collectionStats.manualUpiAmt,
                  count: `${collectionStats.manualUpiCount} bills`,
                  barClass: 'bg-[#F96302]',
                },
                {
                  label: 'New Booking Advance (₹300)',
                  amount: collectionStats.bookingAdvanceAmt,
                  count: `${collectionStats.bookingAdvanceCount} bookings`,
                  barClass: 'bg-slate-700',
                },
              ].map((row) => {
                const denom = Math.max(collectionStats.grandTotal, 1);
                const pct = Math.min(100, Math.round((row.amount / denom) * 100));
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-700 truncate">{row.label}</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatINR(row.amount)} · {row.count}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${row.barClass}`}
                        style={{ width: `${row.amount > 0 ? Math.max(pct, 4) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 1-Tap Excel / CSV Downloads */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div>
              <h3 className="font-display text-sm sm:text-base font-bold text-[#0B1F51]">
                Download Reports (Excel / CSV)
              </h3>
              <p className="text-xs text-slate-500">
                Opens directly in Excel, Google Sheets, or phone spreadsheet apps for daily tally.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={handleExportPaymentsCsv}
                className="min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#0B1F51] hover:bg-[#13337D] px-4 py-3 text-xs sm:text-sm font-bold text-white transition-colors cursor-pointer"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span>Payments Report CSV</span>
              </button>
              <button
                type="button"
                onClick={handleExportManualBillsCsv}
                className="min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#F96302] hover:bg-[#EA580C] px-4 py-3 text-xs sm:text-sm font-bold text-white transition-colors cursor-pointer"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span>Manual Bills CSV</span>
              </button>
              <button
                type="button"
                onClick={handleExportSubscribersCsv}
                className="min-h-[48px] flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-3 text-xs sm:text-sm font-bold text-[#0B1F51] transition-colors cursor-pointer"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span>Subscribers &amp; Expiry CSV</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* POINT 3: FIELD TECHNICIAN ASSIGNMENT & WHATSAPP JOB CARD            */}
      {/* =================================================================== */}
      {section === 'technician' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#0B1F51]">
                  03. Technician Field Dispatch
                </h2>
                <p className="text-xs text-slate-500">
                  Assign technicians to pending installations &amp; open complaints and send 1-tap
                  WhatsApp job cards with GPS pin.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start sm:self-auto">
                {(
                  [
                    { id: 'all', label: `All (${totalFieldJobs})` },
                    { id: 'installs', label: `Installs (${pendingInstalls.length})` },
                    { id: 'repairs', label: `Repairs (${activeRepairs.length})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTechJobFilter(f.id)}
                    className={`min-h-[36px] rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      techJobFilter === f.id
                        ? 'bg-white text-[#0B1F51] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Custom Technician Phone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <input
                type="text"
                value={customTechName}
                onChange={(e) => setCustomTechName(e.target.value)}
                placeholder="Custom technician name (optional)"
                className="min-h-[40px] rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#0D63C9] focus:bg-white focus:outline-none"
              />
              <input
                type="tel"
                value={customTechPhone}
                onChange={(e) => setCustomTechPhone(e.target.value)}
                placeholder="Technician 10-digit WhatsApp number"
                className="min-h-[40px] rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-900 focus:border-[#0D63C9] focus:bg-white focus:outline-none"
              />
            </div>

            {techToast && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{techToast}</span>
              </div>
            )}
          </div>

          {totalFieldJobs === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-2">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
              <p className="font-display text-sm font-bold text-[#0B1F51]">
                All installations &amp; complaints are completed
              </p>
              <p className="text-xs text-slate-500">
                New connection bookings and customer repair tickets will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Pending New Installations */}
              {(techJobFilter === 'all' || techJobFilter === 'installs') &&
                pendingInstalls.map((req) => {
                  const assigned = techAssignments[req.bookingRef] || DEFAULT_TECHNICIANS[0];
                  const activeTech = {
                    name: customTechName.trim() || assigned.name,
                    phone: normalizeTenDigitMobile(customTechPhone) || assigned.phone,
                  };
                  const jobWaUrl = buildTechJobWhatsappUrl({
                    techPhone: activeTech.phone,
                    techName: activeTech.name,
                    jobType: 'NEW INSTALLATION',
                    refCode: req.bookingRef,
                    customerName: req.fullName,
                    customerMobile: req.mobile,
                    address: `${req.address} (${req.pincode})`,
                    details: `${req.planName} · Booking ₹${req.bookingFeeAmount} (${
                      req.bookingPaid ? 'Paid' : 'Pending'
                    })`,
                    lat: req.latitude,
                    lng: req.longitude,
                  });

                  return (
                    <div
                      key={req.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0D63C9] flex items-center gap-1.5">
                            <PackageCheck className="h-3.5 w-3.5" />
                            <span>New Installation · {req.bookingRef}</span>
                          </p>
                          <p className="mt-1 text-sm font-bold text-[#0B1F51]">{req.fullName}</p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            +91 {req.mobile} · {req.planName}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">{req.address}</p>
                        </div>
                        <span className="text-xs font-bold text-amber-700 capitalize">
                          {req.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 border-t border-slate-100 pt-3">
                        <select
                          aria-label={`Assign technician for ${req.bookingRef}`}
                          value={assigned.name}
                          onChange={(e) => {
                            const found =
                              DEFAULT_TECHNICIANS.find((t) => t.name === e.target.value) ||
                              DEFAULT_TECHNICIANS[0];
                            assignTechnician(req.bookingRef, {
                              name: found.name,
                              phone: normalizeTenDigitMobile(customTechPhone) || found.phone,
                            });
                          }}
                          className="sm:col-span-5 min-h-[42px] rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
                        >
                          {DEFAULT_TECHNICIANS.map((t) => (
                            <option key={t.name} value={t.name}>
                              {t.name} ({t.zone})
                            </option>
                          ))}
                        </select>

                        <a
                          href={jobWaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="sm:col-span-4 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] px-3 py-2 text-xs font-bold text-white transition-colors"
                        >
                          <Send className="h-3.5 w-3.5 shrink-0" />
                          <span>WhatsApp Job Card</span>
                        </a>

                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBookingStatus(
                              req.id,
                              req.status === 'new'
                                ? 'scheduled'
                                : req.status === 'scheduled'
                                  ? 'in_progress'
                                  : 'installed'
                            )
                          }
                          className="sm:col-span-3 min-h-[42px] rounded-lg bg-[#0B1F51] hover:bg-[#13337D] px-3 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
                        >
                          {req.status === 'new'
                            ? 'Technician Assigned'
                            : req.status === 'scheduled'
                              ? 'Installation in Progress'
                              : 'Installed & Active'}
                        </button>
                      </div>
                    </div>
                  );
                })}

              {/* Open / In-Progress Complaints */}
              {(techJobFilter === 'all' || techJobFilter === 'repairs') &&
                activeRepairs.map((cmp) => {
                  const assigned = techAssignments[cmp.ticketNumber] || {
                    name: cmp.assignedEngineer || DEFAULT_TECHNICIANS[0].name,
                    phone: DEFAULT_TECHNICIANS[0].phone,
                  };
                  const activeTech = {
                    name: customTechName.trim() || assigned.name,
                    phone: normalizeTenDigitMobile(customTechPhone) || assigned.phone,
                  };
                  const jobWaUrl = buildTechJobWhatsappUrl({
                    techPhone: activeTech.phone,
                    techName: activeTech.name,
                    jobType: 'COMPLAINT REPAIR',
                    refCode: cmp.ticketNumber || 'TKT',
                    customerName: cmp.customerName || 'Customer',
                    customerMobile: cmp.customerMobile || '',
                    address: cmp.customerAddress || '',
                    details: `${cmp.category || 'Support'} (${String(cmp.priority || 'normal').toUpperCase()}) — ${cmp.description || ''}`,
                  });

                  return (
                    <div
                      key={cmp.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-red-700 flex items-center gap-1.5">
                            <Wrench className="h-3.5 w-3.5" />
                            <span>
                              Repair Ticket · {cmp.ticketNumber || 'TKT'} · {cmp.priority || 'normal'}
                            </span>
                          </p>
                          <p className="mt-1 text-sm font-bold text-[#0B1F51]">
                            {cmp.customerName || 'Customer'}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            +91 {cmp.customerMobile || ''} · {cmp.category || 'Support'}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">{cmp.customerAddress || ''}</p>
                        </div>
                        <span className="text-xs font-bold text-amber-700 capitalize">
                          {(cmp.status || 'open').replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 border-t border-slate-100 pt-3">
                        <select
                          aria-label={`Assign technician for ${cmp.ticketNumber}`}
                          value={
                            DEFAULT_TECHNICIANS.some((t) => t.name === assigned.name)
                              ? assigned.name
                              : DEFAULT_TECHNICIANS[0].name
                          }
                          onChange={(e) => {
                            const found =
                              DEFAULT_TECHNICIANS.find((t) => t.name === e.target.value) ||
                              DEFAULT_TECHNICIANS[0];
                            assignTechnician(
                              cmp.ticketNumber,
                              {
                                name: found.name,
                                phone: normalizeTenDigitMobile(customTechPhone) || found.phone,
                              },
                              cmp
                            );
                          }}
                          className="sm:col-span-5 min-h-[42px] rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
                        >
                          {DEFAULT_TECHNICIANS.map((t) => (
                            <option key={t.name} value={t.name}>
                              {t.name} ({t.zone})
                            </option>
                          ))}
                        </select>

                        <a
                          href={jobWaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="sm:col-span-4 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] px-3 py-2 text-xs font-bold text-white transition-colors"
                        >
                          <Send className="h-3.5 w-3.5 shrink-0" />
                          <span>WhatsApp Job Card</span>
                        </a>

                        <button
                          type="button"
                          onClick={() =>
                            onUpdateComplaint(
                              cmp.id,
                              'resolved',
                              `Resolved by ${activeTech.name}. Fiber signal restored.`,
                              'Operator Admin',
                              activeTech.name
                            )
                          }
                          className="sm:col-span-3 min-h-[42px] rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
                        >
                          Mark Resolved
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* POINT 4: AREA / ZONE BREAKDOWN & OUTAGE / MAINTENANCE BROADCAST     */}
      {/* =================================================================== */}
      {section === 'areas' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#0B1F51]">
                04. Area-Wise Health &amp; Outage Notice Broadcast
              </h2>
              <p className="text-xs text-slate-500">
                Tap any Kalyan East locality to inspect subscriber count, open faults, and send
                maintenance or renewal notices.
              </p>
            </div>

            {/* Area Selector Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setSelectedArea('ALL')}
                className={`min-h-[64px] text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                  selectedArea === 'ALL'
                    ? 'border-[#0B1F51] bg-[#0B1F51] text-white'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-900'
                }`}
              >
                <p className="text-xs font-bold truncate">All Kalyan East</p>
                <p
                  className={`mt-1 font-mono text-[11px] tabular-nums ${
                    selectedArea === 'ALL' ? 'text-blue-200' : 'text-slate-600'
                  }`}
                >
                  {customers.length} Users · {activeRepairs.length} Faults
                </p>
              </button>

              {areaSummaries.map((zone) => {
                const active = selectedArea === zone.area;
                return (
                  <button
                    key={zone.area}
                    type="button"
                    onClick={() => setSelectedArea(zone.area)}
                    className={`min-h-[64px] text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#0B1F51] bg-[#0B1F51] text-white'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-900'
                    }`}
                  >
                    <p className="text-xs font-bold truncate flex items-center gap-1">
                      <MapPin className="h-3 w-3 shrink-0 text-[#F96302]" />
                      <span className="truncate">{zone.area}</span>
                    </p>
                    <p
                      className={`mt-1 font-mono text-[11px] tabular-nums ${
                        active ? 'text-blue-200' : 'text-slate-600'
                      }`}
                    >
                      {zone.total} Users · {zone.due} Due
                      {zone.openComplaints > 0 ? ` · ${zone.openComplaints} Fault` : ''}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Broadcast Notice Composer */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-[#0B1F51]">
                Broadcast Notice ({selectedArea === 'ALL' ? 'All Areas' : selectedArea} ·{' '}
                {selectedAreaCustomers.length} Customers)
              </p>
              <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { id: 'outage', label: 'Fiber Cut / Maint.' },
                    { id: 'renewal', label: 'Bill Renewal' },
                    { id: 'offer', label: 'Speed Offer' },
                  ] as const
                ).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyNoticeTemplate(tpl.id)}
                    className={`min-h-[34px] rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      noticeTemplate === tpl.id
                        ? 'bg-white text-[#0B1F51] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={4}
              value={noticeText}
              onChange={(e) => {
                setNoticeTemplate('custom');
                setNoticeText(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs sm:text-sm text-slate-900 focus:border-[#0D63C9] focus:bg-white focus:outline-none"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(noticeText);
                    setCopiedBroadcast(true);
                    window.setTimeout(() => setCopiedBroadcast(false), 2500);
                  } catch {
                    // ignore clipboard restrictions
                  }
                }}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F51] hover:bg-[#13337D] px-4 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
              >
                {copiedBroadcast ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-300" />
                    <span>Copied for WhatsApp Broadcast</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Copy Notice Message</span>
                  </>
                )}
              </button>
              <span className="text-[11px] text-slate-500">
                Or tap individual customers below to send directly via WhatsApp / SMS:
              </span>
            </div>

            {/* Customers in Selected Area */}
            <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2 max-h-[360px] overflow-y-auto">
              {selectedAreaCustomers.slice(0, 25).map((cust) => {
                const mob10 = normalizeTenDigitMobile(cust.mobile);
                return (
                  <div
                    key={cust.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{cust.name}</p>
                      <p className="font-mono text-[11px] text-slate-500 truncate">
                        {cust.userId} · {cust.mobile}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={`https://wa.me/91${mob10}?text=${encodeURIComponent(noticeText)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] px-2.5 py-1.5 text-[11px] font-bold text-white"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>WA</span>
                      </a>
                      <a
                        href={`sms:+91${mob10}?body=${encodeURIComponent(noticeText)}`}
                        className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1.5 text-[11px] font-bold text-[#0B1F51]"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>SMS</span>
                      </a>
                    </div>
                  </div>
                );
              })}
              {selectedAreaCustomers.length === 0 && (
                <p className="py-6 text-center text-xs text-slate-500">
                  No customers found in this area.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
