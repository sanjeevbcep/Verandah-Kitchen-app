import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { createToken, STAFF_COOKIE_NAME } from '@/lib/auth';

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid credentials' },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const staff = await prisma.staff.findUnique({ where: { email } });

    if (!staff || !staff.isActive) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    const ok = await bcrypt.compare(parsed.data.password, staff.passwordHash);
    if (!ok) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    const token = createToken({
      kind: 'staff',
      staffId: staff.id,
      restaurantId: staff.restaurantId,
      role: staff.role,
      name: staff.name,
      email: staff.email,
    });

    const res = NextResponse.json({
      success: true,
      staff: {
        id: staff.id,
        restaurantId: staff.restaurantId,
        name: staff.name,
        email: staff.email,
        role: staff.role,
      },
    });

    const isHttps =
      req.headers.get('x-forwarded-proto') === 'https' ||
      req.nextUrl.protocol === 'https:';

    res.cookies.set(STAFF_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (err) {
    console.error('Staff login error:', err);
    return NextResponse.json({ error: 'Unable to sign in' }, { status: 500 });
  }
}
