export interface PhoneOtpConfirmation {
  verificationId?: string;
  phoneNumber: string;
  sentAtMs: number;
  confirm: (otpCode: string) => Promise<{ ok: boolean; uid?: string; error?: string }>;
}

export function clearPhoneRecaptchaVerifier(): void {
  try {
    const win = window as unknown as {
      recaptchaVerifier?: { clear?: () => void };
    };
    if (win.recaptchaVerifier && typeof win.recaptchaVerifier.clear === 'function') {
      win.recaptchaVerifier.clear();
    }
    win.recaptchaVerifier = undefined;
  } catch {}
}

export async function sendFirebasePhoneOtp(params: {
  phoneNumber: string;
  recaptchaContainerId?: string;
}): Promise<{ ok: boolean; confirmation?: PhoneOtpConfirmation; error?: string }> {
  const digits = params.phoneNumber.replace(/\D/g, '').slice(-10);
  if (digits.length !== 10) {
    return { ok: false, error: 'Valid 10-digit Indian mobile number is required.' };
  }

  try {
    const resp = await fetch('/api/auth/send-sms-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: digits }),
    });
    if (resp.ok) {
      const json = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        verificationId?: string;
      };
      if (json.ok) {
        return {
          ok: true,
          confirmation: {
            verificationId: json.verificationId || `sms-${Date.now()}`,
            phoneNumber: `+91${digits}`,
            sentAtMs: Date.now(),
            confirm: async (otpCode: string) => {
              const vResp = await fetch('/api/auth/verify-sms-otp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  mobile: digits,
                  otp: otpCode,
                  verificationId: json.verificationId,
                }),
              });
              const vJson = (await vResp.json().catch(() => ({}))) as {
                ok?: boolean;
                error?: string;
              };
              return vResp.ok && vJson.ok
                ? { ok: true, uid: `sms-${digits}` }
                : { ok: false, error: vJson.error || 'Invalid OTP code.' };
            },
          },
        };
      }
    }
  } catch {}

  return {
    ok: false,
    error: 'SMS OTP gateway is unavailable right now. Please use Email OTP or Google Sign-In.',
  };
}
