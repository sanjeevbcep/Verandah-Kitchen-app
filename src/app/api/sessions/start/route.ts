import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { generateFourDigitCode, getCustomerFromRequest } from '@/lib/auth';
import { getDefaultRestaurant } from '@/lib/serializers';
import { emitRealtimeEvent } from '@/lib/ws-hub';

const schema = z.object({
  tableNumber: z.number().int().positive(),
});

export async function POST(req: NextRequest) {
  try {
    const customer = getCustomerFromRequest(req);
    if (!customer) {
      return NextResponse.json({ error: 'Please sign in with OTP first' }, { status: 401 });
    }

    // Security rule: guest (no-OTP) or anonymized tokens cannot start a new table session as Host
    if (customer.phone.startsWith('guest-') || customer.phone.startsWith('deleted-')) {
      return NextResponse.json(
        {
          error: 'Please sign in with your phone number and OTP to start a new table session.',
          requiresOtpLogin: true,
        },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid table number' }, { status: 400 });
    }

    const restaurant = await getDefaultRestaurant();
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const table = await prisma.restaurantTable.findUnique({
      where: {
        restaurantId_tableNumber: {
          restaurantId: restaurant.id,
          tableNumber: parsed.data.tableNumber,
        },
      },
    });

    if (!table || !table.isActive) {
      return NextResponse.json({ error: 'Table not found' }, { status: 404 });
    }

    // Transaction enforces one active dining session per physical table
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.tableSession.findFirst({
        where: { tableId: table.id, status: 'ACTIVE' },
        include: { members: true },
      });

      if (existing) {
        const alreadyMember = existing.members.find((m) => m.customerId === customer.customerId);
        if (alreadyMember) {
          return { kind: 'already_member' as const, session: existing, role: alreadyMember.role };
        }
        return { kind: 'table_active' as const, session: existing };
      }

      const joinCode = generateFourDigitCode();
      const created = await tx.tableSession.create({
        data: {
          restaurantId: restaurant.id,
          tableId: table.id,
          joinCode,
          status: 'ACTIVE',
          hostCustomerId: customer.customerId,
          members: {
            create: {
              customerId: customer.customerId,
              role: 'HOST',
              displayName: customer.name,
            },
          },
        },
      });

      await tx.restaurantTable.update({
        where: { id: table.id },
        data: { status: 'ACTIVE' },
      });

      return { kind: 'created' as const, session: created };
    });

    if (result.kind === 'table_active') {
      return NextResponse.json(
        {
          error: 'This table already has an active dining session. Enter the 4-digit table joining code.',
          requiresJoinCode: true,
        },
        { status: 409 }
      );
    }

    if (result.kind === 'created') {
      emitRealtimeEvent(
        'SESSION_UPDATED',
        [`table:${table.tableNumber}`, 'staff', 'admin', `session:${result.session.id}`],
        { tableNumber: table.tableNumber, sessionId: result.session.id, status: 'ACTIVE' }
      );
    }

    return NextResponse.json({
      success: true,
      session: {
        id: result.session.id,
        tableNumber: table.tableNumber,
        joinCode: result.session.joinCode,
        status: result.session.status,
        role: result.kind === 'already_member' ? result.role : 'HOST',
      },
    });
  } catch (err) {
    console.error('POST /api/sessions/start error:', err);
    return NextResponse.json({ error: 'Unable to start table session' }, { status: 500 });
  }
}
