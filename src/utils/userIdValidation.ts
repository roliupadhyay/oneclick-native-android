export function isValidUserIdFormat(value: string): boolean {
  const clean = String(value || '').trim();
  if (clean.length < 3 || clean.length > 64) return false;
  return /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(clean);
}

export function validateUserIdInputChange(value: string): {
  sanitized: string;
  isValid: boolean;
  error: string;
} {
  const sanitized = String(value || '')
    .replace(/\s+/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 64);
  if (!sanitized) {
    return { sanitized: '', isValid: false, error: 'Enter your User ID' };
  }
  if (sanitized.length < 3) {
    return { sanitized, isValid: false, error: 'User ID must be at least 3 characters' };
  }
  return { sanitized, isValid: isValidUserIdFormat(sanitized), error: '' };
}
