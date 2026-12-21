import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { normalizePhone } from '@/lib/auth';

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
    if (phone.length < 10) {
      return NextResponse.json(
        { error: 'Please enter a 10-digit mobile number' },
        { status: 400 }
      );
    }

    const demoOtp = process.env.DEMO_OTP || '123456';
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await prisma.otpCode.updateMany({
      where: { phone, consumed: false },
      data: { consumed: true },
    });

    await prisma.otpCode.create({
      data: { phone, code: demoOtp, expiresAt },
    });

    const existingCustomer = await prisma.customer.findUnique({ where: { phone } });

    return NextResponse.json({
      success: true,
      phone,
      existingName: existingCustomer?.name ?? null,
      demoOtp,
      message: `Demo OTP sent (${demoOtp} for localhost testing)`,
    });
  } catch (err) {
    console.error('OTP send error:', err);
    return NextResponse.json({ error: 'Unable to send OTP' }, { status: 500 });
  }
}
