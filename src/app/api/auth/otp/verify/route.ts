import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  CUSTOMER_COOKIE_NAME,
  createToken,
  normalizePhone,
} from '@/lib/auth';

const schema = z.object({
  phone: z.string().min(6),
  otp: z.string().length(6, 'Enter the 6-digit OTP'),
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
    const demoOtp = process.env.DEMO_OTP || '123456';

    const otpRecord = await prisma.otpCode.findFirst({
      where: {
        phone,
        consumed: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    const valid =
      parsed.data.otp === demoOtp ||
      (otpRecord !== null && otpRecord.code === parsed.data.otp);

    if (!valid) {
      return NextResponse.json(
        { error: `Invalid OTP. Use demo OTP ${demoOtp} for localhost testing.` },
        { status: 401 }
      );
    }

    if (otpRecord) {
      await prisma.otpCode.update({
        where: { id: otpRecord.id },
        data: { consumed: true },
      });
    }

    const fallbackName = parsed.data.name?.trim() || `Diner ${phone.slice(-4)}`;

    const customer = await prisma.customer.upsert({
      where: { phone },
      update: parsed.data.name?.trim() ? { name: parsed.data.name.trim() } : {},
      create: { phone, name: fallbackName },
    });

    const token = createToken({
      kind: 'customer',
      customerId: customer.id,
      phone: customer.phone,
      name: customer.name,
    });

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
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (err) {
    console.error('OTP verify error:', err);
    return NextResponse.json({ error: 'Unable to verify OTP' }, { status: 500 });
  }
}
