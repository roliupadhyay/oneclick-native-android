import React, { useEffect } from 'react';
import {
  Building2,
  Clock,
  FileText,
  Globe,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  ShieldCheck,
  Wifi,
  X,
} from 'lucide-react';
import { COMPANY_INFO } from '../data/ispData';

export type CompliancePageId = 'about' | 'contact' | 'privacy' | 'terms' | 'refund';

interface LegalComplianceModalProps {
  activePage: CompliancePageId | null;
  onSelectPage: (page: CompliancePageId) => void;
  onClose: () => void;
}

const COMPLIANCE_TABS: Array<{ id: CompliancePageId; label: string }> = [
  { id: 'about', label: 'About Us' },
  { id: 'contact', label: 'Contact Us' },
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'terms', label: 'Terms & Conditions' },
  { id: 'refund', label: 'Refund & Cancellation' },
];

export const COMPLIANCE_HASH_MAP: Record<CompliancePageId, string> = {
  about: '#about-us',
  contact: '#contact-us',
  privacy: '#privacy-policy',
  terms: '#terms-and-conditions',
  refund: '#refund-cancellation-policy',
};

export function resolveCompliancePageFromHash(hash: string): CompliancePageId | null {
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

export const LegalComplianceModal: React.FC<LegalComplianceModalProps> = ({
  activePage,
  onSelectPage,
  onClose,
}) => {
  useEffect(() => {
    if (!activePage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePage, onClose]);

  if (!activePage) return null;

  const headingByPage: Record<CompliancePageId, { title: string; subtitle: string }> = {
    about: {
      title: 'About Us',
      subtitle: 'Local High-Speed Fiber Broadband across Kalyan East & Ulhasnagar (Maharashtra)',
    },
    contact: {
      title: 'Contact Us',
      subtitle: 'Registered Sole Proprietorship Office & Customer Support Desk',
    },
    privacy: {
      title: 'Privacy Policy',
      subtitle: 'How OneClick Internet Broadband Services collects, uses, and protects your data',
    },
    terms: {
      title: 'Terms & Conditions',
      subtitle: 'Broadband Installation, Fair Usage Policy, Prepaid Billing & Router Terms',
    },
    refund: {
      title: 'Refund & Cancellation Policy',
      subtitle: 'Transparent Refund Timelines for New Connections & Prepaid Renewals',
    },
  };

  const currentMeta = headingByPage[activePage];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-2.5 sm:p-5 overflow-y-auto no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compliance-modal-title"
      onClick={onClose}
    >
      <div
        className="my-auto flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0B1F51] px-5 sm:px-6 py-4 text-white flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#FF9A4D]">
              {COMPANY_INFO.legalName} · {COMPANY_INFO.website}
            </p>
            <h2
              id="compliance-modal-title"
              className="mt-1 font-display text-lg sm:text-xl font-bold tracking-tight text-white"
            >
              {currentMeta.title}
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-blue-100">{currentMeta.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close policy dialog"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-blue-100 hover:bg-white/15 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Tabs across all 5 Compliance Pages */}
        <div className="border-b border-slate-200 bg-slate-50 px-4 sm:px-6 py-2.5 overflow-x-auto shrink-0">
          <div className="flex items-center gap-1.5 min-w-max" role="tablist" aria-label="Legal and company pages">
            {COMPLIANCE_TABS.map((tab) => {
              const isActive = tab.id === activePage;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectPage(tab.id)}
                  className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#0B1F51] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Content Area */}
        <div className="overflow-y-auto px-5 sm:px-7 py-6 space-y-5 text-sm leading-relaxed text-slate-700">
          {activePage === 'about' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0B1F51] text-white shrink-0">
                    <Wifi className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-[#0B1F51]">
                      {COMPANY_INFO.legalName}
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm text-slate-700">
                      {COMPANY_INFO.legalName} is a local, customer-first Fiber-to-the-Home (FTTH)
                      and high-speed broadband Internet Service Provider operating as a registered{' '}
                      <strong>Sole Proprietorship</strong> serving homes, students, remote
                      professionals, and small businesses across{' '}
                      <strong>Kalyan East &amp; Ulhasnagar (Maharashtra)</strong>.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <h4 className="font-display text-sm font-bold text-[#0B1F51]">
                  Our Fiber Infrastructure &amp; Reliability
                </h4>
                <p>
                  We deliver symmetrical high-speed fiber internet plans ranging from{' '}
                  <strong>50 Mbps to 500 Mbps</strong> with unlimited data and low-latency local
                  routing designed for seamless 4K streaming, online classes, work-from-home video
                  conferencing, and everyday family browsing.
                </p>
                <p>
                  Every plan is offered with transparent, prepaid{' '}
                  <strong>All-Inclusive Pricing (No Hidden Charges)</strong> so subscribers always
                  know their exact payable amount upfront before completing online checkout.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1">
                  <p className="font-display text-xs font-bold uppercase tracking-wide text-[#0B1F51]">
                    Service Coverage
                  </p>
                  <p className="text-xs sm:text-sm text-slate-700">
                    Active FTTH fiber network covering Kalyan East (Hanuman Nagar, Katemanevali,
                    Chinchpada, Vijay Nagar, Kolsewadi, Tisgaon, Nandivali, Lokgram, Netivali,
                    Vitthalwadi) and neighboring Ulhasnagar residential &amp; commercial localities.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1">
                  <p className="font-display text-xs font-bold uppercase tracking-wide text-[#0B1F51]">
                    Dedicated Local Support
                  </p>
                  <p className="text-xs sm:text-sm text-slate-700">
                    Our local field technicians and helpdesk operate{' '}
                    <strong>{COMPANY_INFO.workingHours}</strong> for quick new installations, fiber
                    line restoration, router setup, and billing assistance.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activePage === 'contact' && (
            <div className="space-y-5">
              <p>
                Reach out to our registered office or customer support team for new fiber broadband
                bookings, plan renewals, technical troubleshooting, or refund inquiries.
              </p>

              <div className="rounded-xl border border-slate-200 bg-slate-50/80 divide-y divide-slate-200">
                <div className="p-4 flex items-start gap-3">
                  <Building2 className="h-5 w-5 text-[#0D63C9] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Registered Business Name
                    </p>
                    <p className="mt-0.5 font-display text-sm sm:text-base font-bold text-[#0B1F51]">
                      {COMPANY_INFO.legalName}
                    </p>
                    <p className="text-xs text-slate-600">
                      Sole Proprietorship · Local Fiber &amp; Broadband ISP
                    </p>
                  </div>
                </div>

                <div className="p-4 flex items-start gap-3">
                  <MapPin className="h-5 w-5 text-[#F96302] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Registered Office Address
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">
                      {COMPANY_INFO.officeAddress}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Service Coverage: {COMPANY_INFO.serviceRegion}
                    </p>
                  </div>
                </div>

                <div className="p-4 flex items-start gap-3">
                  <Phone className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Customer Support Phone &amp; WhatsApp
                    </p>
                    <a
                      href={`tel:${COMPANY_INFO.supportPhone.replace(/\s+/g, '')}`}
                      className="mt-0.5 inline-block font-mono text-sm sm:text-base font-bold text-[#0B1F51] hover:text-[#F96302]"
                    >
                      {COMPANY_INFO.supportPhone}
                    </a>
                  </div>
                </div>

                <div className="p-4 flex items-start gap-3">
                  <Mail className="h-5 w-5 text-[#0D63C9] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Official Support Email
                    </p>
                    <a
                      href={`mailto:${COMPANY_INFO.supportEmail}`}
                      className="mt-0.5 inline-block font-mono text-sm font-semibold text-[#0D63C9] hover:underline break-all"
                    >
                      {COMPANY_INFO.supportEmail}
                    </a>
                  </div>
                </div>

                <div className="p-4 flex items-start gap-3">
                  <Globe className="h-5 w-5 text-[#0B1F51] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Official Website
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                      https://{COMPANY_INFO.website}
                    </p>
                  </div>
                </div>

                <div className="p-4 flex items-start gap-3">
                  <Clock className="h-5 w-5 text-[#F96302] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Working Hours
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">
                      {COMPANY_INFO.workingHours}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activePage === 'privacy' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Effective for {COMPANY_INFO.legalName} ({COMPANY_INFO.website})</span>
              </div>

              <section className="space-y-1.5">
                <h3 className="font-display text-sm font-bold text-[#0B1F51]">
                  1. Information We Collect
                </h3>
                <p>
                  When you book a new broadband connection, renew an existing plan, or contact
                  customer support on <strong>{COMPANY_INFO.website}</strong>, we collect only the
                  essential details required to provision and bill your internet connection:
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>Full Name and active 10-digit Mobile Number.</li>
                  <li>Installation Address, Building/Landmark, and PIN Code.</li>
                  <li>Selected Broadband Plan, Validity, and Subscriber User ID (for renewals).</li>
                  <li>
                    Payment transaction reference / Merchant Order ID returned by our authorized
                    payment gateway (PhonePe). We do <strong>not</strong> store your UPI PIN, debit
                    or credit card number, CVV, or net-banking passwords on our servers.
                  </li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-sm font-bold text-[#0B1F51]">
                  2. How We Use Your Information
                </h3>
                <p>Your personal information is used strictly for:</p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>Verifying fiber feasibility and scheduling technician installation at your premises.</li>
                  <li>Processing prepaid broadband plan activations, renewals, and payment receipts.</li>
                  <li>Sending service alerts, expiry reminders, and resolving technical support tickets.</li>
                  <li>Complying with applicable Indian telecommunications and statutory record requirements.</li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-sm font-bold text-[#0B1F51]">
                  3. Data Security &amp; Zero Third-Party Selling
                </h3>
                <p>
                  We treat your contact and billing information as strictly confidential.{' '}
                  <strong>
                    We never sell, rent, or trade customer personal data to third-party marketers or
                    data brokers.
                  </strong>{' '}
                  Online payments are processed over HTTPS through PhonePe Standard Checkout.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-sm font-bold text-[#0B1F51]">
                  4. Contact for Privacy Requests
                </h3>
                <p>
                  To update your registered address or request deletion of inquiry records, email{' '}
                  <a
                    href={`mailto:${COMPANY_INFO.supportEmail}`}
                    className="font-semibold text-[#0D63C9] hover:underline"
                  >
                    {COMPANY_INFO.supportEmail}
                  </a>{' '}
                  or call{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {COMPANY_INFO.supportPhone}
                  </span>{' '}
                  ({COMPANY_INFO.workingHours}).
                </p>
              </section>
            </div>
          )}

          {activePage === 'terms' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <FileText className="h-4 w-4 text-[#0D63C9] shrink-0" />
                <span>Subscriber Service Agreement — {COMPANY_INFO.legalName}</span>
              </div>

              <section className="space-y-1.5">
                <h3 className="font-display text-sm font-bold text-[#0B1F51]">
                  1. Broadband Connection Installation &amp; Feasibility
                </h3>
                <p>
                  New FTTH fiber installations are subject to technical feasibility and optical
                  fiber availability at your building in Ulhasnagar or Kalyan, Maharashtra. Standard
                  installation is completed within 24–48 hours of booking confirmation and document
                  verification, subject to society/building wiring access.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-sm font-bold text-[#0B1F51]">
                  2. Transparent Prepaid Billing Cycles
                </h3>
                <p>
                  {COMPANY_INFO.legalName} operates as a Sole Proprietorship. All listed broadband
                  tariff prices are final net prices in INR (₹) labeled as{' '}
                  <strong>All-Inclusive Price (No Hidden Charges)</strong>. Services are provided on
                  a prepaid basis across Monthly (30 days), Quarterly (90 days), Half-Yearly (180
                  days), Annual (365 days), and Multi-Year validity cycles. Renewal is required on
                  or before the expiry date to avoid service interruption.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-sm font-bold text-[#0B1F51]">
                  3. Fair Usage Policy (FUP) &amp; Speed Delivery
                </h3>
                <p>
                  All residential broadband plans are designed for genuine home and small-office
                  usage. Advertised speeds (50 Mbps to 500 Mbps) are measured up to the subscriber
                  ONT/router over a wired Gigabit Ethernet connection. Wireless Wi-Fi speeds may
                  vary depending on device capability, distance, walls, and local interference.
                  Commercial reselling, unauthorized redistribution, or automated network abuse is
                  strictly prohibited under our Fair Usage Policy.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-sm font-bold text-[#0B1F51]">
                  4. Router / ONT Hardware Usage &amp; Return Policy
                </h3>
                <p>
                  Where an ONT or Wi-Fi router is provided by {COMPANY_INFO.legalName} on a
                  company-owned / returnable basis, the subscriber is responsible for safeguarding
                  the device against physical damage, liquid spills, or electrical surge. Upon
                  permanent disconnection of service, company-owned hardware and power adapters must
                  be returned in working condition to our local office or field technician.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-display text-sm font-bold text-[#0B1F51]">
                  5. Acceptable Internet Usage Guidelines
                </h3>
                <p>
                  Subscribers must use the internet connection strictly for lawful purposes in
                  compliance with the Information Technology Act, 2000 and Department of
                  Telecommunications (DoT) rules. Hosting illegal content, spamming, phishing,
                  unauthorized network scanning, or copyright infringement may lead to immediate
                  suspension or termination of service without refund.
                </p>
              </section>
            </div>
          )}

          {activePage === 'refund' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <RotateCcw className="h-4 w-4 text-[#F96302] shrink-0" />
                <span>Official Refund &amp; Cancellation Policy — {COMPANY_INFO.legalName}</span>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2.5 text-slate-800">
                <h3 className="font-display text-sm font-bold text-emerald-900">
                  1. Technical Error or Duplicate Payment — 100% Refund (5–7 Working Days)
                </h3>
                <p className="text-xs sm:text-sm">
                  If a payment amount is debited from your bank account, UPI, or card due to a
                  technical error, gateway timeout, or duplicate transaction for the same order, a{' '}
                  <strong>100% full refund</strong> is initiated upon verification and credited
                  within <strong>5–7 working days</strong> to the{' '}
                  <strong>original payment method</strong>.
                </p>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 space-y-2.5 text-slate-800">
                <h3 className="font-display text-sm font-bold text-[#0B1F51]">
                  2. New Connection Cancellation Before Installation — Full Refund (5–7 Working Days)
                </h3>
                <p className="text-xs sm:text-sm">
                  New fiber broadband connection bookings that are canceled by the customer{' '}
                  <strong>before fiber installation or service activation</strong> (or where fiber
                  installation is found non-feasible at the provided address) are eligible for a{' '}
                  <strong>100% full refund</strong>. Approved refunds are processed within{' '}
                  <strong>5–7 working days</strong> back to the original payment method.
                </p>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5 text-slate-800">
                <h3 className="font-display text-sm font-bold text-amber-950">
                  3. Activated or Consumed Prepaid Broadband Plans — Non-Refundable
                </h3>
                <p className="text-xs sm:text-sm">
                  Once a prepaid broadband plan (monthly, 6-month, annual, or 24-month) or new
                  connection has been <strong>activated or consumed</strong> on your subscriber
                  account, plan charges are <strong>non-refundable</strong> and non-transferable.
                </p>
              </div>

              <section className="space-y-1.5 pt-1">
                <h4 className="font-display text-sm font-bold text-[#0B1F51]">
                  How to Request a Cancellation or Refund
                </h4>
                <p>
                  To request cancellation before installation or report a duplicate debit, please
                  contact our billing desk with your <strong>Merchant Order ID</strong>, registered{' '}
                  <strong>Mobile Number</strong>, and payment date:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm">
                  <li>
                    Phone / WhatsApp:{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {COMPANY_INFO.supportPhone}
                    </span>
                  </li>
                  <li>
                    Email:{' '}
                    <a
                      href={`mailto:${COMPANY_INFO.supportEmail}`}
                      className="font-semibold text-[#0D63C9] hover:underline"
                    >
                      {COMPANY_INFO.supportEmail}
                    </a>
                  </li>
                  <li>Working Hours: {COMPANY_INFO.workingHours}</li>
                </ul>
              </section>
            </div>
          )}
        </div>

        {/* Footer bar */}
        <div className="border-t border-slate-200 bg-slate-50 px-5 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-600">
            {COMPANY_INFO.legalName} · {COMPANY_INFO.workingHours}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-lg bg-[#0B1F51] px-4 py-2 text-xs font-semibold text-white hover:bg-[#13337D] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
