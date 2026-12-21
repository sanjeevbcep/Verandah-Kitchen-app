import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireStaffRoles } from '@/lib/auth';
import { OUTSTANDING_ORDER_STATUSES, toNumber } from '@/lib/format';
import { serializeBill } from '@/lib/serializers';
import { emitRealtimeEvent } from '@/lib/ws-hub';

export async function POST(
  req: NextRequest,
  { params }: { params: { sessionId: string } }
) {
  try {
    const staff = requireStaffRoles(req, ['WAITER', 'ADMIN']);
    if (!staff) {
      return NextResponse.json({ error: 'Staff authorization required' }, { status: 401 });
    }

    let allowEmpty = false;
    try {
      const body = await req.json();
      allowEmpty = Boolean(body?.allowEmpty);
    } catch {
      // Optional body
    }

    const result = await prisma.$transaction(async (tx) => {
      const session = await tx.tableSession.findUnique({
        where: { id: params.sessionId },
        include: {
          restaurant: true,
          table: true,
          hostCustomer: true,
          orders: {
            include: { items: true, customer: true },
          },
          bill: true,
        },
      });

      if (!session) {
        return { error: 'Table session not found', status: 404 as const };
      }

      if (session.status === 'CLOSED' || session.bill) {
        return { error: 'This table session is already closed', status: 409 as const };
      }

      // Business rule: Check that outstanding orders are completed before closing table
      const outstanding = session.orders.filter((o) =>
        OUTSTANDING_ORDER_STATUSES.includes(o.status)
      );

      if (outstanding.length > 0) {
        const summary = outstanding.map((o) => `#${o.orderNumber} (${o.status})`).join(', ');
        return {
          error: `Cannot close table yet. ${outstanding.length} order(s) still open: ${summary}`,
          status: 400 as const,
          outstandingCount: outstanding.length,
        };
      }

      const servedOrders = session.orders.filter((o) => o.status === 'SERVED');

      if (servedOrders.length === 0 && !allowEmpty) {
        return {
          error: 'No served orders in this session. Confirm again to close without a billable order.',
          status: 400 as const,
          emptySession: true,
        };
      }

      // Calculate total of SERVED orders only (REJECTED excluded!)
      let subtotal = 0;
      let itemCount = 0;
      for (const order of servedOrders) {
        for (const item of order.items) {
          subtotal += toNumber(item.unitPrice) * item.quantity;
          itemCount += item.quantity;
        }
      }

      const taxRate = toNumber(session.restaurant.taxRate);
      const cgstRate = Math.round((taxRate / 2) * 100) / 100;
      const sgstRate = Math.round((taxRate - cgstRate) * 100) / 100;
      const cgstAmount = Math.round(subtotal * (cgstRate / 100) * 100) / 100;
      const sgstAmount = Math.round(subtotal * (sgstRate / 100) * 100) / 100;
      const taxAmount = Math.round((cgstAmount + sgstAmount) * 100) / 100;
      const serviceChargeRate = toNumber(session.restaurant.serviceChargeRate);
      const serviceChargeAmount = Math.round(subtotal * (serviceChargeRate / 100) * 100) / 100;
      const totalAmount = Math.round((subtotal + taxAmount + serviceChargeAmount) * 100) / 100;

      const billCount = await tx.bill.count({ where: { restaurantId: session.restaurantId } });
      const billNumber = `BILL-${1001 + billCount}`;
      const closedAt = new Date();

      const bill = await tx.bill.create({
        data: {
          billNumber,
          restaurantId: session.restaurantId,
          sessionId: session.id,
          tableId: session.tableId,
          tableNumber: session.table.tableNumber,
          hostName: session.hostCustomer.name,
          subtotal,
          taxRate,
          taxAmount,
          serviceChargeRate,
          serviceChargeAmount,
          totalAmount,
          itemCount,
          status: totalAmount === 0 ? 'PAID' : 'FINALIZED',
          closedById: staff.staffId,
          closedAt,
        },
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

      await tx.tableSession.update({
        where: { id: session.id },
        data: { status: 'CLOSED', closedAt },
      });

      // Clear any leftover unsubmitted carts in the closed session
      await tx.cartItem.deleteMany({ where: { sessionId: session.id } });

      // Release table for next group
      await tx.restaurantTable.update({
        where: { id: session.tableId },
        data: { status: 'AVAILABLE' },
      });

      return { bill, tableNumber: session.table.tableNumber, sessionId: session.id };
    });

    if ('error' in result) {
      return NextResponse.json(
        {
          error: result.error,
          outstandingCount: 'outstandingCount' in result ? result.outstandingCount : undefined,
          emptySession: 'emptySession' in result ? result.emptySession : undefined,
        },
        { status: result.status }
      );
    }

    const serialized = serializeBill(result.bill);

    emitRealtimeEvent(
      'TABLE_CLOSED',
      [`session:${result.sessionId}`, `table:${result.tableNumber}`, 'staff', 'admin'],
      {
        sessionId: result.sessionId,
        tableNumber: result.tableNumber,
        billId: serialized.id,
        billNumber: serialized.billNumber,
        totalAmount: serialized.totalAmount,
      }
    );

    emitRealtimeEvent(
      'BILL_CREATED',
      [`session:${result.sessionId}`, 'staff', 'admin'],
      { billId: serialized.id, tableNumber: result.tableNumber }
    );

    return NextResponse.json({ success: true, bill: serialized });
  } catch (err) {
    console.error('POST /api/sessions/[sessionId]/close error:', err);
    return NextResponse.json({ error: 'Unable to close table' }, { status: 500 });
  }
}
