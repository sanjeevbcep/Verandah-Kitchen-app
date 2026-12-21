import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireStaffRoles } from '@/lib/auth';
import { serializeBill } from '@/lib/serializers';
import { emitRealtimeEvent } from '@/lib/ws-hub';

const schema = z.object({
  method: z.enum(['CASH', 'CARD', 'UPI']),
  reference: z.string().max(120).optional().nullable(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: { billId: string } }
) {
  try {
    const staff = requireStaffRoles(req, ['WAITER', 'ADMIN']);
    if (!staff) {
      return NextResponse.json({ error: 'Staff authorization required' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid payment method' }, { status: 400 });
    }

    const bill = await prisma.bill.findUnique({ where: { id: params.billId } });
    if (!bill) {
      return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.payment.create({
        data: {
          billId: bill.id,
          amount: bill.totalAmount,
          method: parsed.data.method,
          status: 'COMPLETED',
          reference: parsed.data.reference?.trim() || `${parsed.data.method}-${Date.now().toString().slice(-6)}`,
        },
      });
      await tx.bill.update({
        where: { id: bill.id },
        data: { status: 'PAID' },
      });
    });

    const refreshed = await prisma.bill.findUnique({
      where: { id: bill.id },
      include: {
        closedBy: true,
        payments: true,
        session: {
          include: {
            orders: { include: { items: true, customer: true }, orderBy: { createdAt: 'asc' } },
          },
        },
      },
    });

    const serialized = serializeBill(refreshed);

    emitRealtimeEvent('BILL_UPDATED', ['staff', 'admin', `session:${bill.sessionId}`], {
      billId: bill.id,
      status: 'PAID',
    });

    return NextResponse.json({ success: true, bill: serialized });
  } catch (err) {
    console.error('POST /api/bills/[billId]/pay error:', err);
    return NextResponse.json({ error: 'Unable to record payment' }, { status: 500 });
  }
}
