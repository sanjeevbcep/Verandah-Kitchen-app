import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { OrderStatus, StaffRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getStaffFromRequest } from '@/lib/auth';
import { serializeOrder } from '@/lib/serializers';
import { emitRealtimeEvent } from '@/lib/ws-hub';

const schema = z.object({
  status: z.enum(['CONFIRMED', 'REJECTED', 'PREPARING', 'READY', 'SERVED']),
  rejectionReason: z.string().max(240).optional().nullable(),
});

const ALLOWED_TRANSITIONS: Record<
  OrderStatus,
  Array<{ to: OrderStatus; roles: StaffRole[] }>
> = {
  PENDING: [
    { to: 'CONFIRMED', roles: ['WAITER', 'ADMIN'] },
    { to: 'REJECTED', roles: ['WAITER', 'ADMIN'] },
  ],
  CONFIRMED: [
    { to: 'PREPARING', roles: ['KITCHEN', 'ADMIN'] },
    { to: 'READY', roles: ['KITCHEN', 'ADMIN'] },
  ],
  PREPARING: [
    { to: 'READY', roles: ['KITCHEN', 'ADMIN'] },
  ],
  READY: [
    { to: 'SERVED', roles: ['WAITER', 'ADMIN'] },
  ],
  SERVED: [],
  REJECTED: [],
};

export async function POST(
  req: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const staff = getStaffFromRequest(req);
    if (!staff) {
      return NextResponse.json({ error: 'Staff authorization required' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid status update' }, { status: 400 });
    }

    const existing = await prisma.order.findUnique({
      where: { id: params.orderId },
      include: { table: true },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const nextStatus = parsed.data.status as OrderStatus;
    const rule = ALLOWED_TRANSITIONS[existing.status].find((t) => t.to === nextStatus);

    if (!rule) {
      return NextResponse.json(
        { error: `Cannot change order from ${existing.status} to ${nextStatus}` },
        { status: 400 }
      );
    }

    if (!rule.roles.includes(staff.role)) {
      return NextResponse.json(
        { error: `Your role (${staff.role}) cannot move orders from ${existing.status} to ${nextStatus}` },
        { status: 403 }
      );
    }

    const now = new Date();
    const updated = await prisma.order.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        ...(nextStatus === 'CONFIRMED' ? { confirmedById: staff.staffId, confirmedAt: now } : {}),
        ...(nextStatus === 'PREPARING' ? { preparedAt: now } : {}),
        ...(nextStatus === 'READY' ? { readyAt: now } : {}),
        ...(nextStatus === 'SERVED' ? { servedAt: now } : {}),
        ...(nextStatus === 'REJECTED'
          ? {
              rejectedAt: now,
              confirmedById: staff.staffId,
              rejectionReason: parsed.data.rejectionReason?.trim() || 'Item unavailable / declined by staff',
            }
          : {}),
      },
      include: { table: true, customer: true, items: true },
    });

    const serialized = serializeOrder(updated);
    const channels = [
      'staff',
      'admin',
      `session:${serialized.sessionId}`,
      `table:${existing.table.tableNumber}`,
    ];

    if (nextStatus === 'CONFIRMED' || nextStatus === 'PREPARING' || nextStatus === 'READY' || nextStatus === 'SERVED') {
      channels.push('kitchen');
    }

    emitRealtimeEvent(
      nextStatus === 'CONFIRMED' ? 'ORDER_CONFIRMED' : 'ORDER_UPDATED',
      channels,
      {
        orderId: serialized.id,
        orderNumber: serialized.orderNumber,
        tableNumber: existing.table.tableNumber,
        status: serialized.status,
      }
    );

    return NextResponse.json({ success: true, order: serialized });
  } catch (err) {
    console.error('POST /api/orders/[orderId]/status error:', err);
    return NextResponse.json({ error: 'Unable to update order status' }, { status: 500 });
  }
}
