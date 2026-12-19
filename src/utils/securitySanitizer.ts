export function sanitizeFreeText(value: unknown, maxLength = 300): string {
  const cleaned = String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .trim();
  return maxLength > 0 ? cleaned.slice(0, maxLength) : cleaned;
}

export function sanitizePersonName(value: unknown, maxLength = 80): string {
  return sanitizeFreeText(value, maxLength).replace(/\s+/g, ' ');
}

export function sanitizeMobile10(value: unknown, _maxLength?: number): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits.slice(-10);
}

export function isValidIndianMobile10(value: unknown): boolean {
  const digits = sanitizeMobile10(value);
  return /^[6-9]\d{9}$/.test(digits);
}

export function sanitizeEmail(value: unknown, maxLength = 120): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s<>]/g, '')
    .slice(0, maxLength);
}

export function sanitizeAddress(value: unknown, maxLength = 260): string {
  return sanitizeFreeText(value, maxLength).replace(/\s+/g, ' ');
}

export function sanitizeUserId(value: unknown, maxLength = 64): string {
  return String(value ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, maxLength);
}

export function sanitizePincode6(value: unknown, maxLength = 6): string {
  return String(value ?? '').replace(/\D/g, '').slice(0, maxLength);
}

export function sanitizeOtpCode(value: unknown, maxLen = 6): string {
  return String(value ?? '').replace(/\D/g, '').slice(0, maxLen);
}

export function sanitizeUtr12(value: unknown, maxLength = 22): string {
  return String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, maxLength);
}

export function isValidUtr12(value: unknown): boolean {
  const clean = sanitizeUtr12(value);
  return clean.length >= 10 && clean.length <= 22;
}

export function sanitizeTrackingId(value: unknown, maxLength = 48): string {
  return String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, maxLength);
}

export function sanitizeSearchToken(value: unknown, maxLength = 100): string {
  return sanitizeFreeText(value, maxLength);
}
