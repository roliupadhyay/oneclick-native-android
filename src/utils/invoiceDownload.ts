import { COMPANY_INFO } from '../data/ispData';
import type { BillRecord, CustomerAccount, PaymentMethod } from '../types/isp';
import { getAndroidBridge } from './nativeAppBridge';

export function formatINR(amount: number | string | undefined | null): string {
  const num = Number(amount || 0);
  const safe = Number.isFinite(num) ? num : 0;
  return `₹${safe.toLocaleString('en-IN', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatRsPdf(amount: number | string | undefined | null): string {
  const num = Number(amount || 0);
  const safe = Number.isFinite(num) ? num : 0;
  return `Rs. ${safe.toFixed(2)}`;
}

export function formatSpeedLabel(speedMbps?: number | string | null): string {
  const n = Number(speedMbps || 0);
  if (Number.isFinite(n) && n > 0) return `${n} Mbps`;
  const s = String(speedMbps || '').trim();
  return s || 'Standard Fiber';
}

export function formatPaymentMethodLabel(method?: PaymentMethod | string | null): string {
  const m = String(method || '').toUpperCase();
  if (m === 'UPI_QR' || m === 'UPI') return 'Zero-Fee UPI';
  if (m === 'PHONEPE') return 'PhonePe';
  if (m === 'PAYTM') return 'Paytm';
  if (m === 'CASH') return 'Cash';
  if (m === 'BANK_TRANSFER') return 'Bank Transfer';
  return String(method || 'UPI');
}

function escapePdfText(text: string): string {
  return String(text || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const words = String(text || '').trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length <= maxChars) {
      line = (line + ' ' + word).trim();
    } else {
      if (line) lines.push(line);
      line = word.slice(0, maxChars);
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : ['—'];
}

export interface PdfLineItemInput {
  index: number;
  description: string;
  qty: string | number;
  rate: number;
  amount: number;
}

export interface StructuredInvoicePdfInput {
  fileName: string;
  invoiceNumber: string;
  invoiceDate: string;
  statusText: string;
  customerName: string;
  customerId?: string;
  mobile?: string;
  address?: string;
  planName: string;
  speedLabel: string;
  validityLabel: string;
  activationDate: string;
  expiryDate: string;
  items: PdfLineItemInput[];
  paymentMethod: string;
  paymentStatus: string;
  utrRef: string;
  subtotal: number;
  discount: number;
  finalAmount: number;
  amountPaid: number;
  remainingBalance: number;
  amountInWords: string;
  confirmationHeading: string;
  confirmationBody: string;
  adminNotes?: string;
}

/**
 * Pure TypeScript A4 White-Background PDF 1.4 generator.
 * Explicitly renders #FFFFFF page with #0B1F51 navy, #F96302 orange, and #0F172A dark slate text
 * so invoices are NEVER blank white or transparent-on-dark.
 */
export function buildCleanLightPdfBase64(doc: StructuredInvoicePdfInput): string {
  const W = 595;
  const H = 842;
  const ops: string[] = [];

  const rectFill = (x: number, topY: number, w: number, h: number, r: number, g: number, b: number) => {
    const y = H - topY - h;
    ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    ops.push(`${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`);
  };

  const rectStroke = (x: number, topY: number, w: number, h: number, r: number, g: number, b: number, lw = 0.8) => {
    const y = H - topY - h;
    ops.push(`${lw} w ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`);
    ops.push(`${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re S`);
  };

  const drawText = (
    text: string,
    x: number,
    topY: number,
    size: number,
    bold = false,
    r = 0.059,
    g = 0.09,
    b = 0.165
  ) => {
    const y = H - topY;
    const font = bold ? '/F2' : '/F1';
    ops.push(`BT ${font} ${size.toFixed(1)} Tf ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg 1 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} Tm (${escapePdfText(text)}) Tj ET`);
  };

  // Explicit crisp white background
  rectFill(0, 0, W, H, 1, 1, 1);

  // Top Navy + Orange Bars (matching OneClick-Invoice-INV-OC-202612-0001.pdf)
  rectFill(24, 18, W - 48, 5, 0.043, 0.122, 0.318);
  rectFill(24, 24, W - 48, 3, 0.976, 0.388, 0.008);

  // Header Brand Left + Invoice Number Right
  drawText('ONECLICK INTERNET', 32, 50, 16, true, 0.043, 0.122, 0.318);
  drawText(COMPANY_INFO.legalName, 32, 64, 9.5, true, 0.2, 0.25, 0.33);
  wrapText(COMPANY_INFO.officeAddress, 58).forEach((ln, idx) => {
    drawText(ln, 32, 77 + idx * 11, 8, false, 0.33, 0.38, 0.45);
  });
  drawText(
    `Helpline / WhatsApp: ${COMPANY_INFO.supportPhone} | ${COMPANY_INFO.supportEmail}`,
    32,
    102,
    8,
    false,
    0.33,
    0.38,
    0.45
  );

  drawText('TAX INVOICE & PAYMENT RECEIPT', 385, 45, 9, true, 0.976, 0.388, 0.008);
  drawText(doc.invoiceNumber, 385, 62, 13, true, 0.043, 0.122, 0.318);
  drawText(`Invoice Date: ${doc.invoiceDate}`, 385, 76, 8.5, false, 0.25, 0.31, 0.38);

  const isPaid = doc.statusText.toUpperCase().includes('PAID');
  const badgeColor: [number, number, number] = isPaid ? [0.02, 0.47, 0.34] : [0.85, 0.35, 0.05];
  rectFill(395, 84, 150, 20, badgeColor[0], badgeColor[1], badgeColor[2]);
  drawText(doc.statusText.toUpperCase(), 448, 97, 9, true, 1, 1, 1);

  // Divider line
  rectFill(24, 114, W - 48, 1, 0.85, 0.88, 0.92);

  // Side-by-side Customer Card & Plan Card
  rectFill(30, 126, 260, 108, 0.975, 0.982, 0.99);
  rectStroke(30, 126, 260, 108, 0.82, 0.86, 0.91);
  drawText('BILLED TO / CUSTOMER DETAILS', 40, 142, 8, true, 0.043, 0.122, 0.318);
  drawText(doc.customerName || 'OneClick Subscriber', 40, 158, 10.5, true);
  drawText(`Customer ID: ${doc.customerId || '—'}`, 40, 172, 8.5, false, 0.22, 0.28, 0.36);
  drawText(`Mobile: ${doc.mobile || '—'}`, 40, 185, 8.5, false, 0.22, 0.28, 0.36);
  wrapText(`Address: ${doc.address || 'Not Provided'}`, 44)
    .slice(0, 3)
    .forEach((ln, idx) => drawText(ln, 40, 198 + idx * 11, 8, false, 0.3, 0.36, 0.44));

  rectFill(302, 126, 262, 108, 0.975, 0.982, 0.99);
  rectStroke(302, 126, 262, 108, 0.82, 0.86, 0.91);
  drawText('INTERNET PLAN, ACTIVATION & VALIDITY', 312, 142, 8, true, 0.043, 0.122, 0.318);
  drawText(`Plan: ${doc.planName || 'Broadband Service'}`, 312, 158, 9.5, true);
  drawText(`Internet Speed: ${doc.speedLabel}`, 312, 172, 8.5, false, 0.22, 0.28, 0.36);
  drawText(`Plan Validity: ${doc.validityLabel}`, 312, 185, 8.5, false, 0.22, 0.28, 0.36);
  drawText(`Activation Date: ${doc.activationDate}`, 312, 198, 8.5, false, 0.22, 0.28, 0.36);
  drawText(`Expiry Date: ${doc.expiryDate}`, 312, 212, 8.5, true, 0.02, 0.47, 0.34);

  // Table Header
  let tableTop = 250;
  rectFill(30, tableTop, W - 60, 22, 0.043, 0.122, 0.318);
  drawText('#', 38, tableTop + 14, 8.5, true, 1, 1, 1);
  drawText('SERVICE / CHARGE DESCRIPTION', 60, tableTop + 14, 8.5, true, 1, 1, 1);
  drawText('QTY', 360, tableTop + 14, 8.5, true, 1, 1, 1);
  drawText('RATE', 420, tableTop + 14, 8.5, true, 1, 1, 1);
  drawText('AMOUNT', 495, tableTop + 14, 8.5, true, 1, 1, 1);

  tableTop += 22;
  const rows = doc.items.length ? doc.items : [{ index: 1, description: doc.planName, qty: 1, rate: doc.finalAmount, amount: doc.finalAmount }];
  rows.slice(0, 8).forEach((item, idx) => {
    const rowY = tableTop + idx * 24;
    rectFill(30, rowY, W - 60, 24, idx % 2 === 0 ? 1 : 0.985, idx % 2 === 0 ? 1 : 0.99, idx % 2 === 0 ? 1 : 0.995);
    rectStroke(30, rowY, W - 60, 24, 0.88, 0.91, 0.94, 0.5);
    drawText(String(item.index), 38, rowY + 15, 8.5, false, 0.33, 0.38, 0.45);
    drawText(item.description.slice(0, 50), 60, rowY + 15, 8.5, true);
    drawText(String(item.qty), 365, rowY + 15, 8.5, false);
    drawText(formatRsPdf(item.rate), 415, rowY + 15, 8.5, false);
    drawText(formatRsPdf(item.amount), 492, rowY + 15, 8.5, true, 0.043, 0.122, 0.318);
  });

  const summaryTop = tableTop + Math.min(rows.length, 8) * 24 + 16;

  // Left Payment Reference Box
  rectFill(30, summaryTop, 260, 122, 0.975, 0.982, 0.99);
  rectStroke(30, summaryTop, 260, 122, 0.82, 0.86, 0.91);
  drawText('PAYMENT & TRANSACTION REFERENCE', 40, summaryTop + 18, 8, true, 0.043, 0.122, 0.318);
  drawText(`Payment Method: ${doc.paymentMethod}`, 40, summaryTop + 36, 8.5, false);
  drawText(`Payment Status: ${doc.paymentStatus.toUpperCase()}`, 40, summaryTop + 50, 8.5, true);
  drawText(`UTR / Txn Ref: ${doc.utrRef || 'Not Provided'}`, 40, summaryTop + 64, 8.5, false);
  drawText('All-Inclusive Price (No Extra GST)', 40, summaryTop + 86, 8, false, 0.33, 0.38, 0.45);
  drawText(`Helpline: ${COMPANY_INFO.supportPhone}`, 40, summaryTop + 100, 8, false, 0.33, 0.38, 0.45);

  // Right Totals Box
  rectFill(302, summaryTop, 262, 122, 1, 1, 1);
  rectStroke(302, summaryTop, 262, 122, 0.82, 0.86, 0.91);
  drawText('Plan Amount / Subtotal', 314, summaryTop + 20, 8.5, false, 0.3, 0.36, 0.44);
  drawText(formatRsPdf(doc.subtotal), 488, summaryTop + 20, 8.5, true);
  drawText('Discount', 314, summaryTop + 36, 8.5, false, 0.3, 0.36, 0.44);
  drawText(`- ${formatRsPdf(doc.discount)}`, 484, summaryTop + 36, 8.5, false);
  rectFill(312, summaryTop + 44, 242, 1.2, 0.043, 0.122, 0.318);
  drawText('Final Payable Amount', 314, summaryTop + 60, 9.5, true, 0.043, 0.122, 0.318);
  drawText(formatRsPdf(doc.finalAmount), 486, summaryTop + 60, 9.5, true, 0.043, 0.122, 0.318);
  drawText('Amount Paid', 314, summaryTop + 76, 8.5, true, 0.02, 0.47, 0.34);
  drawText(formatRsPdf(doc.amountPaid), 488, summaryTop + 76, 8.5, true, 0.02, 0.47, 0.34);
  drawText('Remaining Balance', 314, summaryTop + 92, 8.5, true, 0.02, 0.47, 0.34);
  drawText(formatRsPdf(doc.remainingBalance), 488, summaryTop + 92, 8.5, true, 0.02, 0.47, 0.34);
  drawText(`Words: ${doc.amountInWords}`.slice(0, 48), 314, summaryTop + 110, 7.5, false, 0.33, 0.38, 0.45);

  // Confirmation Banner
  const confTop = summaryTop + 138;
  rectFill(30, confTop, W - 60, 46, 0.92, 0.985, 0.95);
  rectStroke(30, confTop, W - 60, 46, 0.65, 0.88, 0.74);
  drawText(doc.confirmationHeading.toUpperCase(), 42, confTop + 18, 8.5, true, 0.02, 0.47, 0.34);
  drawText(doc.confirmationBody.slice(0, 92), 42, confTop + 34, 8, false, 0.06, 0.35, 0.24);

  // Footer
  drawText(COMPANY_INFO.legalName, 30, 795, 8.5, true, 0.043, 0.122, 0.318);
  drawText('Computer-generated Official Broadband Invoice & Payment Receipt.', 30, 808, 8, false, 0.35, 0.41, 0.49);
  drawText('Authorized Signatory', 460, 802, 8.5, true, 0.043, 0.122, 0.318);

  const streamContent = ops.join('\n');
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >> endobj\n`,
    `4 0 obj << /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
    '6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) {
    bytes[i] = pdf.charCodeAt(i) & 0xff;
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function triggerPdfBase64Download(fileName: string, base64Data: string): void {
  const safeName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const bridge = getAndroidBridge();
  if (bridge?.downloadPdfBase64) {
    bridge.downloadPdfBase64(safeName, base64Data);
    return;
  }
  try {
    const raw = atob(base64Data);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch {
    // Fallback print dialog
    window.print();
  }
}

export function downloadRegularInvoicePdf(bill: BillRecord, customer?: CustomerAccount): void {
  const safeInv = bill.invoiceNumber.replace(/[^A-Za-z0-9_-]/g, '_');
  const amt = Number(bill.totalAmount || bill.baseAmount || 0);
  const isPaid = bill.status === 'paid';
  const base64 = buildCleanLightPdfBase64({
    fileName: `OneClick-Invoice-${safeInv}.pdf`,
    invoiceNumber: bill.invoiceNumber,
    invoiceDate: bill.issueDate,
    statusText: isPaid ? 'PAID' : String(bill.status || 'PENDING').toUpperCase(),
    customerName: customer?.name || bill.customerName,
    customerId: customer?.userId || bill.customerUserId || bill.customerId,
    mobile: customer?.mobile || bill.customerMobile || '',
    address: customer?.address || bill.customerAddress || '',
    planName: bill.planName,
    speedLabel: formatSpeedLabel(bill.speedMbps || customer?.speedMbps),
    validityLabel: bill.planValidity || '30 Days',
    activationDate: bill.planStartDate || bill.issueDate,
    expiryDate: bill.planExpiryDate || bill.dueDate,
    items: [
      {
        index: 1,
        description: `${bill.planName} (${bill.billingPeriod || 'Broadband'})`,
        qty: 1,
        rate: amt,
        amount: amt,
      },
    ],
    paymentMethod: formatPaymentMethodLabel(bill.paymentMethod),
    paymentStatus: isPaid ? 'PAID' : 'PENDING',
    utrRef: bill.utrNumber || bill.transactionRef || 'Not Provided',
    subtotal: amt,
    discount: 0,
    finalAmount: amt,
    amountPaid: isPaid ? amt : 0,
    remainingBalance: isPaid ? 0 : amt,
    amountInWords: `Rupees ${Math.round(amt)} Only`,
    confirmationHeading: isPaid ? 'Payment Receipt Confirmed' : 'Payment Pending',
    confirmationBody: isPaid
      ? `Received ${formatRsPdf(amt)} in full via ${formatPaymentMethodLabel(bill.paymentMethod)}. Balance due: Rs. 0.00.`
      : `Total payable amount is ${formatRsPdf(amt)}. Quote Invoice No. ${bill.invoiceNumber}.`,
  });
  triggerPdfBase64Download(`OneClick-Invoice-${safeInv}.pdf`, base64);
}

export function downloadInvoiceFile(bill: BillRecord, customer?: CustomerAccount): void {
  downloadRegularInvoicePdf(bill, customer);
}

export function buildBookingInvoiceBill(params: {
  id?: string;
  trackingId?: string;
  trackingNumber?: string;
  customerName?: string;
  fullName?: string;
  mobile: string;
  address: string;
  planName: string;
  amount?: number;
  paymentMethod?: PaymentMethod;
  utrNumber?: string;
  status?: string;
}): BillRecord {
  const amt = Number(params.amount ?? 300);
  const today = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const ref = params.trackingNumber || params.trackingId || params.id || `INV-${Date.now().toString().slice(-6)}`;
  return {
    id: params.id || ref,
    invoiceNumber: ref,
    customerId: params.id || ref,
    customerName: params.customerName || params.fullName || 'OneClick Customer',
    customerMobile: params.mobile,
    customerAddress: params.address,
    planName: params.planName || 'New Fiber Connection Booking',
    speedMbps: 50,
    billingPeriod: 'New Connection Booking',
    issueDate: today,
    dueDate: today,
    baseAmount: amt,
    cgstAmount: 0,
    sgstAmount: 0,
    totalAmount: amt,
    status: params.status === 'completed' || params.status === 'Approved' || params.utrNumber ? 'paid' : 'pending',
    billType: 'new_connection',
    paymentMethod: params.paymentMethod || 'UPI_QR',
    utrNumber: params.utrNumber,
    transactionRef: params.utrNumber,
    trackingNumber: ref,
  };
}

export function downloadBookingReceiptFile(
  billOrReq: BillRecord | import('../types/isp').ConnectionRequest,
  customer?: CustomerAccount
): void {
  const asBill: BillRecord =
    'invoiceNumber' in billOrReq
      ? billOrReq
      : buildBookingInvoiceBill({
          id: billOrReq.id,
          trackingId: billOrReq.trackingId || billOrReq.trackingNumber || billOrReq.bookingRef,
          customerName: billOrReq.fullName,
          mobile: billOrReq.mobile,
          address: billOrReq.address,
          planName: billOrReq.planName,
          amount: billOrReq.bookingFeeAmount || 300,
          paymentMethod: billOrReq.paymentMethod,
          utrNumber: billOrReq.utrNumber || billOrReq.transactionRef,
          status: billOrReq.status,
        });
  downloadRegularInvoicePdf(asBill, customer);
}


export function downloadZeroFeeUpiReceiptPdf(params: {
  orderId?: string;
  trackingId?: string;
  customerName: string;
  userId?: string;
  mobile: string;
  address?: string;
  planName: string;
  amount: number;
  utrNumber: string;
  status: string;
  createdAt?: string;
}): void {
  const refId = params.orderId || params.trackingId || `UPI-${Date.now().toString().slice(-6)}`;
  const today = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const bill: BillRecord = {
    id: refId,
    invoiceNumber: refId,
    trackingNumber: params.trackingId || refId,
    customerId: params.userId || params.mobile,
    customerUserId: params.userId,
    customerName: params.customerName,
    customerMobile: params.mobile,
    customerAddress: params.address,
    planName: params.planName,
    speedMbps: 50,
    billingPeriod: 'UPI Payment',
    issueDate: today,
    dueDate: today,
    baseAmount: params.amount,
    cgstAmount: 0,
    sgstAmount: 0,
    totalAmount: params.amount,
    status: params.status === 'completed' ? 'paid' : 'pending',
    paymentMethod: 'UPI_QR',
    utrNumber: params.utrNumber,
    paidDate: params.createdAt,
  };
  downloadRegularInvoicePdf(bill);
}

export function buildBillWhatsAppShareUrl(
  bill: BillRecord,
  customer?: CustomerAccount,
  opts?: { recipientPhone?: string }
): string {
  const rawPhone = opts?.recipientPhone || customer?.mobile || bill.customerMobile || '';
  const digits = rawPhone.replace(/\D/g, '').slice(-10);
  const phonePrefix = digits.length === 10 ? `91${digits}` : '917208749934';
  const msg = [
    `*${COMPANY_INFO.legalName}*`,
    `Invoice: ${bill.invoiceNumber}`,
    `Customer: ${customer?.name || bill.customerName}`,
    `Plan: ${bill.planName}`,
    `Amount: ${formatINR(bill.totalAmount)} (All-Inclusive, No Extra GST)`,
    `Status: ${String(bill.status || '').toUpperCase()}`,
    bill.utrNumber ? `UTR / Ref: ${bill.utrNumber}` : '',
    `Helpline: ${COMPANY_INFO.supportPhone}`,
  ]
    .filter(Boolean)
    .join('\n');
  return `https://wa.me/${phonePrefix}?text=${encodeURIComponent(msg)}`;
}
