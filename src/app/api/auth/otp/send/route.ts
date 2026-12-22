import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { normalizePhone } from '@/lib/auth';
import {
  generateOtpCode,
  hashOtpCode,
  OTP_EXPIRY_MINUTES,
  OTP_MAX_PER_HOUR,
  OTP_RESEND_COOLDOWN_SECONDS,
  sendOtpViaFast2Sms,
} from '@/lib/otp';
import { cleanupExpiredOtps } from '@/lib/privacy';

const schema = z.object({
  phone: z.string().min(6, 'Please enter a valid phone number'),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid phone number' },
        { status: 400 }
      );
    }

    const phone = normalizePhone(parsed.data.phone);
    if (!/^[6-9]\d{9}$/.test(phone) && phone.length !== 10) {
      return NextResponse.json(
        { error: 'Please enter a valid 10-digit Indian mobile number' },
        { status: 400 }
      );
    }

    if (!process.env.FAST2SMS_API_KEY?.trim()) {
      return NextResponse.json(
        {
          error:
            'SMS OTP is not configured yet. Add FAST2SMS_API_KEY in your environment variables.',
        },
        { status: 503 }
      );
    }

    const now = new Date();
    // Opportunistically purge expired/consumed OTP rows older than 24h (non-blocking)
    cleanupExpiredOtps(now).catch((err) => console.error('OTP cleanup error:', err));

    const cooldownCutoff = new Date(now.getTime() - OTP_RESEND_COOLDOWN_SECONDS * 1000);
    const hourCutoff = new Date(now.getTime() - 60 * 60 * 1000);

    // Rate limiting: 60s cooldown + max 5 OTP sends per hour per phone number
    const [latestOtp, hourlyCount] = await Promise.all([
      prisma.otpCode.findFirst({
        where: { phone, createdAt: { gt: cooldownCutoff } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.otpCode.count({
        where: { phone, createdAt: { gt: hourCutoff } },
      }),
    ]);

    if (latestOtp) {
      const waitSecs = Math.max(
        1,
        Math.ceil((latestOtp.createdAt.getTime() + OTP_RESEND_COOLDOWN_SECONDS * 1000 - now.getTime()) / 1000)
      );
      return NextResponse.json(
        {
          error: `Please wait ${waitSecs}s before requesting another OTP.`,
          retryAfter: waitSecs,
        },
        { status: 429 }
      );
    }

    if (hourlyCount >= OTP_MAX_PER_HOUR) {
      return NextResponse.json(
        { error: 'Too many OTP requests for this number. Please try again later.' },
        { status: 429 }
      );
    }

    const code = generateOtpCode();
    const hashed = hashOtpCode(phone, code);
    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);

    // Send SMS before activating the new code so failed sends don't wipe an active code
    const smsResult = await sendOtpViaFast2Sms(phone, code);
    if (!smsResult.ok) {
      return NextResponse.json(
        { error: smsResult.error || 'Failed to send OTP SMS' },
        { status: 502 }
      );
    }

    // Invalidate previous unconsumed codes and save only the HMAC hash
    await prisma.$transaction([
      prisma.otpCode.updateMany({
        where: { phone, consumed: false },
        data: { consumed: true },
      }),
      prisma.otpCode.create({
        data: { phone, code: hashed, expiresAt },
      }),
    ]);

    const existingCustomer = await prisma.customer.findUnique({ where: { phone } });

    return NextResponse.json({
      success: true,
      phone,
      existingName: existingCustomer?.name ?? null,
      expiresInMinutes: OTP_EXPIRY_MINUTES,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      message: `OTP sent via SMS to +91 ${phone}. Valid for ${OTP_EXPIRY_MINUTES} minutes.`,
    });
  } catch (err) {
    console.error('OTP send error:', err);
    return NextResponse.json({ error: 'Unable to send OTP' }, { status: 500 });
  }
}
