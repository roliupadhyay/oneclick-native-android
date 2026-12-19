import { sanitizeFreeText, sanitizeMobile10, sanitizePersonName } from '../utils/securitySanitizer';

export type CustomerOtpChannel = 'mobile' | 'mobile_sms' | 'email' | 'whatsapp' | 'both';

export interface DualOtpDispatchResult {
  ok: boolean;
  account?: import('../types/isp').CustomerAccount;
  smsConfirmation?: import('./firebasePhoneOtp').PhoneOtpConfirmation | null;
  whatsappMobile?: string;
  maskedMobile?: string;
  emailChallengeToken?: string;
  maskedEmail?: string;
  pendingInlineEmail?: string;
  needsInlineEmail?: boolean;
  retryAfterSeconds?: number;
  notice?: string;
  error?: string;
}

export interface DualOtpVerifyResult {
  ok: boolean;
  verifiedVia: 'mobile_sms' | 'email_otp' | 'whatsapp_otp';
  verifiedEmail?: string;
  authToken?: string;
  error?: string;
}

export function maskMobile(mob: string): string {
  const d = sanitizeMobile10(mob);
  return d.length === 10 ? `${d.slice(0, 2)}XXXXXX${d.slice(-2)}` : d;
}

export function maskEmail(email: string): string {
  const [local, domain] = email.trim().split('@');
  if (!local || !domain) return email;
  return `${local.slice(0, 2)}***@${domain}`;
}

export type CustomerAccount = import('../types/isp').CustomerAccount;
import { PhoneOtpConfirmation, sendFirebasePhoneOtp } from './firebasePhoneOtp';
import { sanitizeEmail, sanitizeOtpCode } from './securitySanitizer';

export async function dispatchDualCustomerOtp(params: {
  channel: CustomerOtpChannel;
  rawInput: string;
  lookedUpCustomer?: CustomerAccount;
  inlineRegisterEmail?: string;
  recaptchaContainerId?: string;
}): Promise<DualOtpDispatchResult> {
  const account = params.lookedUpCustomer;
  const targetEmail = sanitizeEmail(params.inlineRegisterEmail || account?.email || '');
  const targetMobile = sanitizeMobile10(account?.mobile || params.rawInput);

  if (params.channel === 'email') {
    if (!targetEmail) {
      return {
        ok: false,
        account,
        needsInlineEmail: true,
        notice: 'Enter your email address to receive the 6-digit verification OTP.',
      };
    }
    try {
      const resp = await fetch('/api/auth/customer-email-otp-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, userId: account?.userId }),
      });
      if (resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          challengeToken?: string;
          error?: string;
        };
        if (data.ok) {
          return {
            ok: true,
            account,
            emailChallengeToken: data.challengeToken || `email-${Date.now()}`,
            maskedEmail: maskEmail(targetEmail),
            pendingInlineEmail: targetEmail,
            notice: `6-digit Email OTP sent to ${maskEmail(targetEmail)}.`,
          };
        }
        return { ok: false, account, error: data.error || 'Could not send Email OTP.' };
      }
    } catch {}
    return {
      ok: false,
      account,
      error: 'Email OTP server unavailable right now. Please sign in with Google or Password.',
    };
  }

  if (params.channel === 'whatsapp') {
    if (!targetMobile) {
      return { ok: false, account, error: 'Registered 10-digit mobile number not found.' };
    }
    return {
      ok: false,
      account,
      whatsappMobile: targetMobile,
      maskedMobile: maskMobile(targetMobile),
      error: 'WhatsApp OTP gateway unavailable right now. Please use Google Sign-In or Password.',
    };
  }

  if (!targetMobile) {
    return { ok: false, account, error: 'Registered 10-digit mobile number not found.' };
  }
  const smsRes = await sendFirebasePhoneOtp({
    phoneNumber: targetMobile,
    recaptchaContainerId: params.recaptchaContainerId,
  });
  if (!smsRes.ok || !smsRes.confirmation) {
    return {
      ok: false,
      account,
      error: smsRes.error || 'Could not send Mobile SMS OTP.',
    };
  }
  return {
    ok: true,
    account,
    smsConfirmation: smsRes.confirmation,
    maskedMobile: maskMobile(targetMobile),
    notice: `6-digit SMS OTP sent to ${maskMobile(targetMobile)}.`,
  };
}

export async function verifyDualCustomerOtp(params: {
  otpInput: string;
  account: CustomerAccount;
  smsConfirmation?: PhoneOtpConfirmation | null;
  emailChallengeToken?: string;
  whatsappMobile?: string;
  pendingInlineEmail?: string;
}): Promise<DualOtpVerifyResult> {
  const cleanOtp = sanitizeOtpCode(params.otpInput, 6);

  if (params.smsConfirmation) {
    const res = await params.smsConfirmation.confirm(cleanOtp);
    if (res.ok) {
      return {
        ok: true,
        verifiedVia: 'mobile_sms',
        authToken: `cust-sms-${params.account.userId}-${Date.now()}`,
      };
    }
    return { ok: false, verifiedVia: 'mobile_sms', error: res.error || 'Invalid SMS OTP.' };
  }

  if (params.emailChallengeToken) {
    try {
      const resp = await fetch('/api/auth/customer-email-otp-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: params.pendingInlineEmail || params.account.email,
          otp: cleanOtp,
          challengeToken: params.emailChallengeToken,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (resp.ok && data.ok) {
        return {
          ok: true,
          verifiedVia: 'email_otp',
          verifiedEmail: params.pendingInlineEmail || params.account.email,
          authToken: `cust-email-${params.account.userId}-${Date.now()}`,
        };
      }
      return { ok: false, verifiedVia: 'email_otp', error: data.error || 'Invalid Email OTP.' };
    } catch {
      return { ok: false, verifiedVia: 'email_otp', error: 'Unable to verify Email OTP.' };
    }
  }

  void sanitizePersonName;
  void sanitizeFreeText;
  return { ok: false, verifiedVia: 'whatsapp_otp', error: 'No active OTP challenge found.' };
}
