import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCustomerFromRequest, getStaffFromRequest } from '@/lib/auth';
import { serializeBill, serializeOrder } from '@/lib/serializers';

export async function GET(
  req: NextRequest,
  { params }: { params: { sessionId: string } }
) {
  try {
    const customer = getCustomerFromRequest(req);
    const staff = getStaffFromRequest(req);

    const session = await prisma.tableSession.findUnique({
      where: { id: params.sessionId },
      include: {
        table: true,
        hostCustomer: true,
        members: { include: { customer: true }, orderBy: { joinedAt: 'asc' } },
        orders: {
          include: { table: true, customer: true, items: true },
          orderBy: { createdAt: 'desc' },
        },
        bill: {
          include: {
            closedBy: true,
            payments: true,
            session: {
              include: {
                orders: { include: { items: true, customer: true }, orderBy: { createdAt: 'asc' } },
              },
            },
          },
        },
      },
    });

    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    const isMember = customer
      ? session.members.some((m) => m.customerId === customer.customerId)
      : false;

    if (!staff && !isMember) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    return NextResponse.json({
      session: {
        id: session.id,
        tableId: session.tableId,
        tableNumber: session.table.tableNumber,
        tableLabel: session.table.label,
        joinCode: session.joinCode,
        status: session.status,
        hostName: session.hostCustomer.name,
        startedAt: session.startedAt.toISOString(),
        closedAt: session.closedAt?.toISOString() ?? null,
        members: session.members.map((m) => ({
          id: m.id,
          customerId: m.customerId,
          role: m.role,
          displayName: m.displayName,
          phone: m.customer.phone,
          joinedAt: m.joinedAt.toISOString(),
        })),
        orders: session.orders.map(serializeOrder),
        bill: session.bill ? serializeBill(session.bill) : null,
      },
    });
  } catch (err) {
    console.error('GET /api/sessions/[sessionId] error:', err);
    return NextResponse.json({ error: 'Failed to load session' }, { status: 500 });
  }
}
