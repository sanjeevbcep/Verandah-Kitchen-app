import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCustomerFromRequest } from '@/lib/auth';
import { getDefaultRestaurant } from '@/lib/serializers';
import { emitRealtimeEvent } from '@/lib/ws-hub';

const schema = z.object({
  tableNumber: z.number().int().positive(),
  joinCode: z.string().trim().length(4, 'Enter the 4-digit joining code'),
});

export async function POST(req: NextRequest) {
  try {
    const customer = getCustomerFromRequest(req);
    if (!customer) {
      return NextResponse.json({ error: 'Please sign in with OTP first' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid joining code' },
        { status: 400 }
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
          tableNumber: parsed.data.tableNumber,
        },
      },
    });

    if (!table) {
      return NextResponse.json({ error: 'Table not found' }, { status: 404 });
    }

    const session = await prisma.tableSession.findFirst({
      where: { tableId: table.id, status: 'ACTIVE' },
      include: { members: true },
    });

    if (!session) {
      return NextResponse.json(
        { error: 'No active session at this table. You can start a new table session.' },
        { status: 404 }
      );
    }

    const existingMember = session.members.find((m) => m.customerId === customer.customerId);
    if (existingMember) {
      return NextResponse.json({
        success: true,
        session: {
          id: session.id,
          tableNumber: table.tableNumber,
          joinCode: session.joinCode,
          role: existingMember.role,
        },
      });
    }

    if (session.joinCode !== parsed.data.joinCode) {
      return NextResponse.json(
        { error: 'Incorrect 4-digit table code. Please ask your Table Host.' },
        { status: 403 }
      );
    }

    await prisma.tableMember.create({
      data: {
        sessionId: session.id,
        customerId: customer.customerId,
        role: 'MEMBER',
        displayName: customer.name,
      },
    });

    emitRealtimeEvent(
      'MEMBER_JOINED',
      [`session:${session.id}`, `table:${table.tableNumber}`, 'staff', 'admin'],
      { sessionId: session.id, tableNumber: table.tableNumber, name: customer.name }
    );

    return NextResponse.json({
      success: true,
      session: {
        id: session.id,
        tableNumber: table.tableNumber,
        joinCode: session.joinCode,
        role: 'MEMBER',
      },
    });
  } catch (err) {
    console.error('POST /api/sessions/join error:', err);
    return NextResponse.json({ error: 'Unable to join table session' }, { status: 500 });
  }
}
