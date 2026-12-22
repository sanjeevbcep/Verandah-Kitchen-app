import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  CUSTOMER_COOKIE_NAME,
  CUSTOMER_SESSION_TTL_SECONDS,
  createToken,
} from '@/lib/auth';
import { getDefaultRestaurant } from '@/lib/serializers';
import { emitRealtimeEvent } from '@/lib/ws-hub';

const schema = z.object({
  tableNumber: z.number().int().positive(),
  name: z.string().trim().min(2, 'Please enter your name').max(60),
  joinCode: z.string().trim().regex(/^\d{4}$/, 'Enter the 4-digit table code'),
});

// Light in-memory brute-force throttle per table (max 15 wrong attempts per 5 minutes)
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(key: string): boolean {
  const entry = failedAttempts.get(key);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    failedAttempts.delete(key);
    return false;
  }
  return entry.count >= 15;
}

function recordFailure(key: string): void {
  const now = Date.now();
  const entry = failedAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    failedAttempts.set(key, { count: 1, resetAt: now + 5 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid details' },
        { status: 400 }
      );
    }

    const { tableNumber, name, joinCode } = parsed.data;
    const rateKey = `table:${tableNumber}`;
    if (isRateLimited(rateKey)) {
      return NextResponse.json(
        { error: 'Too many incorrect code attempts. Please wait a few minutes and try again.' },
        { status: 429 }
      );
    }

    const restaurant = await getDefaultRestaurant();
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const table = await prisma.restaurantTable.findUnique({
      where: {
        restaurantId_tableNumber: {
          restaurantId: restaurant.id,
          tableNumber,
        },
      },
    });

    if (!table || !table.isActive) {
      return NextResponse.json({ error: 'Table not found' }, { status: 404 });
    }

    const session = await prisma.tableSession.findFirst({
      where: { tableId: table.id, status: 'ACTIVE' },
    });

    if (!session) {
      return NextResponse.json(
        {
          error: 'No active table session yet. The first diner must start the table with OTP login.',
          requiresHostLogin: true,
        },
        { status: 404 }
      );
    }

    const expectedBuf = Buffer.from(session.joinCode, 'utf8');
    const providedBuf = Buffer.from(joinCode, 'utf8');
    const matches =
      expectedBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, providedBuf);

    if (!matches) {
      recordFailure(rateKey);
      return NextResponse.json(
        { error: 'Incorrect 4-digit table code. Please ask your Table Host.' },
        { status: 403 }
      );
    }

    failedAttempts.delete(rateKey);

    // Create a phone-free guest diner record (zero SMS / Fast2SMS calls!)
    const guestPhone = `guest-${crypto.randomUUID().slice(0, 12)}`;
    const customer = await prisma.customer.create({
      data: {
        phone: guestPhone,
        name,
      },
    });

    await prisma.tableMember.create({
      data: {
        sessionId: session.id,
        customerId: customer.id,
        role: 'MEMBER',
        displayName: name,
      },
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

    emitRealtimeEvent(
      'MEMBER_JOINED',
      [`session:${session.id}`, `table:${table.tableNumber}`, 'staff', 'admin'],
      { sessionId: session.id, tableNumber: table.tableNumber, name: customer.name }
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
      session: {
        id: session.id,
        tableNumber: table.tableNumber,
        role: 'MEMBER',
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
    console.error('POST /api/sessions/join-guest error:', err);
    return NextResponse.json({ error: 'Unable to join table' }, { status: 500 });
  }
}
