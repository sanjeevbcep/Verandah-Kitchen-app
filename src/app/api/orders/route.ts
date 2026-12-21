import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { OrderStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getCustomerFromRequest, getStaffFromRequest } from '@/lib/auth';
import { toNumber } from '@/lib/format';
import { serializeOrder } from '@/lib/serializers';
import { emitRealtimeEvent } from '@/lib/ws-hub';

const createOrderSchema = z.object({
  sessionId: z.string().min(1),
  notes: z.string().max(300).optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const staff = getStaffFromRequest(req);
    const scope = req.nextUrl.searchParams.get('scope');
    const sessionId = req.nextUrl.searchParams.get('sessionId');
    const statusParam = req.nextUrl.searchParams.get('status');

    if (sessionId) {
      const customer = getCustomerFromRequest(req);
      if (!staff && !customer) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      if (!staff && customer) {
        const membership = await prisma.tableMember.findUnique({
          where: {
            sessionId_customerId: {
              sessionId,
              customerId: customer.customerId,
            },
          },
        });
        if (!membership) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }
      }

      const orders = await prisma.order.findMany({
        where: { sessionId },
        include: { table: true, customer: true, items: true },
        orderBy: { createdAt: 'desc' },
      });
      return NextResponse.json({ orders: orders.map(serializeOrder) });
    }

    // Staff / Kitchen / Admin listing requires staff auth
    if (!staff) {
      return NextResponse.json({ error: 'Staff authorization required' }, { status: 401 });
    }

    const where: {
      restaurantId: string;
      status?: OrderStatus | { in: OrderStatus[] };
    } = { restaurantId: staff.restaurantId };

    if (scope === 'kitchen') {
      // Business rule: Kitchen only sees Confirmed, Preparing, and recently Ready orders
      where.status = { in: ['CONFIRMED', 'PREPARING', 'READY'] };
    } else if (scope === 'staff-active') {
      where.status = { in: ['PENDING', 'CONFIRMED', 'PREPARING', 'READY'] };
    } else if (statusParam && statusParam !== 'ALL') {
      where.status = statusParam as OrderStatus;
    }

    const orders = await prisma.order.findMany({
      where,
      include: { table: true, customer: true, items: true },
      orderBy:
        scope === 'kitchen'
          ? { confirmedAt: 'asc' }
          : { createdAt: 'desc' },
      take: scope === 'admin' ? 200 : 100,
    });

    return NextResponse.json({ orders: orders.map(serializeOrder) });
  } catch (err) {
    console.error('GET /api/orders error:', err);
    return NextResponse.json({ error: 'Failed to load orders' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const customer = getCustomerFromRequest(req);
    if (!customer) {
      return NextResponse.json({ error: 'Please sign in first' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid order request' }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const session = await tx.tableSession.findUnique({
        where: { id: parsed.data.sessionId },
        include: { table: true, members: true },
      });

      if (!session || session.status !== 'ACTIVE') {
        return { error: 'This dining session is closed', status: 400 as const };
      }

      const isMember = session.members.some((m) => m.customerId === customer.customerId);
      if (!isMember) {
        return { error: 'You are not a member of this table session', status: 403 as const };
      }

      const cartItems = await tx.cartItem.findMany({
        where: { sessionId: session.id, customerId: customer.customerId },
        include: { menuItem: true },
      });

      if (cartItems.length === 0) {
        return { error: 'Your cart is empty. Add dishes before submitting an order.', status: 400 as const };
      }

      const unavailable = cartItems.find((c) => !c.menuItem.isAvailable);
      if (unavailable) {
        return {
          error: `${unavailable.menuItem.name} is currently unavailable. Please remove it from your cart.`,
          status: 400 as const,
        };
      }

      let totalAmount = 0;
      const itemsData = cartItems.map((c) => {
        const unitPrice = toNumber(c.menuItem.price);
        const lineTotal = unitPrice * c.quantity;
        totalAmount += lineTotal;
        return {
          menuItemId: c.menuItemId,
          dishName: c.menuItem.name,
          quantity: c.quantity,
          unitPrice,
          lineTotal,
          notes: c.notes,
        };
      });

      const order = await tx.order.create({
        data: {
          restaurantId: session.restaurantId,
          sessionId: session.id,
          tableId: session.tableId,
          customerId: customer.customerId,
          status: 'PENDING',
          notes: parsed.data.notes?.trim() || null,
          totalAmount,
          items: { create: itemsData },
        },
        include: { table: true, customer: true, items: true },
      });

      // Clear this diner's individual cart after submitting
      await tx.cartItem.deleteMany({
        where: { sessionId: session.id, customerId: customer.customerId },
      });

      return { order, tableNumber: session.table.tableNumber };
    });

    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const serialized = serializeOrder(result.order);

    // Notify staff & the shared table session (NOT kitchen until staff confirms!)
    emitRealtimeEvent(
      'ORDER_CREATED',
      ['staff', 'admin', `session:${serialized.sessionId}`, `table:${result.tableNumber}`],
      {
        orderId: serialized.id,
        orderNumber: serialized.orderNumber,
        tableNumber: result.tableNumber,
        customerName: serialized.customerName,
        totalAmount: serialized.totalAmount,
      }
    );

    return NextResponse.json({ success: true, order: serialized }, { status: 201 });
  } catch (err) {
    console.error('POST /api/orders error:', err);
    return NextResponse.json({ error: 'Unable to submit order' }, { status: 500 });
  }
}
