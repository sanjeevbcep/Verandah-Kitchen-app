import crypto from 'crypto';

const OTP_SECRET = process.env.AUTH_SECRET || 'verandah-dev-secret-change-me-in-production-9f8a2b';

export const OTP_EXPIRY_MINUTES = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_MAX_PER_HOUR = 5;

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtpCode(phone: string, code: string): string {
  return crypto
    .createHmac('sha256', OTP_SECRET)
    .update(`${phone}:${code}`)
    .digest('hex');
}

export function verifyOtpHash(phone: string, inputCode: string, storedHash: string): boolean {
  const expected = Buffer.from(hashOtpCode(phone, inputCode), 'utf8');
  const actual = Buffer.from(storedHash, 'utf8');
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export interface SendSmsResult {
  ok: boolean;
  error?: string;
  provider?: 'fast2sms-smart-otp' | 'fast2sms-quick';
}

export async function sendOtpViaFast2Sms(phone: string, code: string): Promise<SendSmsResult> {
  const apiKey = process.env.FAST2SMS_API_KEY?.trim();
  const otpId = process.env.FAST2SMS_OTP_ID?.trim();

  if (!apiKey) {
    return {
      ok: false,
      error:
        'SMS OTP is not configured yet. Add FAST2SMS_API_KEY in your Railway Variables tab.',
    };
  }

  try {
    if (otpId) {
      // Fast2SMS Smart OTP endpoint (recommended — no custom DLT template wiring needed)
      const res = await fetch('https://www.fast2sms.com/dev/otp/send', {
        method: 'POST',
        headers: {
          authorization: apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          mobile: phone,
          otp_id: otpId,
          otp: code,
          otp_length: 6,
          otp_expiry: OTP_EXPIRY_MINUTES,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        return?: boolean;
        message?: string | string[];
      };

      if (!res.ok || data.return === false) {
        const msg = Array.isArray(data.message) ? data.message.join(' ') : data.message;
        return { ok: false, error: msg || 'SMS gateway rejected the OTP request.' };
      }

      return { ok: true, provider: 'fast2sms-smart-otp' };
    }

    // Fallback: Fast2SMS Quick SMS route (uses your ₹50 free testing credits on signup)
    const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        route: 'q',
        message: `Your Verandah Kitchen login OTP is ${code}. Valid for ${OTP_EXPIRY_MINUTES} minutes. Do not share this code.`,
        language: 'english',
        flash: 0,
        numbers: phone,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      return?: boolean;
      message?: string | string[];
    };

    if (!res.ok || data.return === false) {
      const msg = Array.isArray(data.message) ? data.message.join(' ') : data.message;
      return { ok: false, error: msg || 'SMS gateway rejected the OTP request.' };
    }

    return { ok: true, provider: 'fast2sms-quick' };
  } catch (err) {
    console.error('Fast2SMS send error:', err);
    return { ok: false, error: 'Unable to reach SMS gateway. Please try again.' };
  }
}
