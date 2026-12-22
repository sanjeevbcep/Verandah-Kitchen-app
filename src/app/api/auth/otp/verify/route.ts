import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  CUSTOMER_COOKIE_NAME,
  CUSTOMER_SESSION_TTL_SECONDS,
  createToken,
  normalizePhone,
} from '@/lib/auth';
import { verifyOtpHash } from '@/lib/otp';

const schema = z.object({
  phone: z.string().min(6),
  otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit OTP'),
  name: z.string().trim().min(1).max(60).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid OTP details' },
        { status: 400 }
      );
    }

    const phone = normalizePhone(parsed.data.phone);

    const otpRecord = await prisma.otpCode.findFirst({
      where: {
        phone,
        consumed: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otpRecord) {
      return NextResponse.json(
        { error: 'OTP expired or not found. Please request a new OTP.' },
        { status: 401 }
      );
    }

    const valid = verifyOtpHash(phone, parsed.data.otp, otpRecord.code);
    if (!valid) {
      return NextResponse.json(
        { error: 'Incorrect OTP. Please check your SMS and try again.' },
        { status: 401 }
      );
    }

    // Mark OTP single-use consumed immediately
    await prisma.otpCode.update({
      where: { id: otpRecord.id },
      data: { consumed: true },
    });

    const fallbackName = parsed.data.name?.trim() || `Diner ${phone.slice(-4)}`;

    const customer = await prisma.customer.upsert({
      where: { phone },
      update: parsed.data.name?.trim() ? { name: parsed.data.name.trim() } : {},
      create: { phone, name: fallbackName },
    });

    const token = createToken(
      {
        kind: 'customer',
        customerId: customer.id,
        phone: customer.phone,
        name: customer.name,
      },
      CUSTOMER_SESSION_TTL_SECONDS
    );

    const isHttps =
      req.headers.get('x-forwarded-proto') === 'https' ||
      req.nextUrl.protocol === 'https:';

    const res = NextResponse.json({
      success: true,
      token,
      customer: {
        id: customer.id,
        phone: customer.phone,
        name: customer.name,
      },
    });

    res.cookies.set(CUSTOMER_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: CUSTOMER_SESSION_TTL_SECONDS,
    });

    return res;
  } catch (err) {
    console.error('OTP verify error:', err);
    return NextResponse.json({ error: 'Unable to verify OTP' }, { status: 500 });
  }
}
