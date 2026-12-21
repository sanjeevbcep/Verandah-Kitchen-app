import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCustomerFromRequest, getStaffFromRequest } from '@/lib/auth';
import { getDefaultRestaurant, serializeBill, serializeOrder, serializeRestaurant } from '@/lib/serializers';
import { toNumber } from '@/lib/format';

export async function GET(
  req: NextRequest,
  { params }: { params: { tableNumber: string } }
) {
  try {
    const tableNum = parseInt(params.tableNumber, 10);
    if (!Number.isFinite(tableNum) || tableNum <= 0) {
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
          tableNumber: tableNum,
        },
      },
    });

    if (!table || !table.isActive) {
      return NextResponse.json({ error: 'Table not found' }, { status: 404 });
    }

    const customer = getCustomerFromRequest(req);
    const staff = getStaffFromRequest(req);

    const activeSession = await prisma.tableSession.findFirst({
      where: { tableId: table.id, status: 'ACTIVE' },
      orderBy: { startedAt: 'desc' },
      include: {
        hostCustomer: true,
        members: {
          where: { isActive: true },
          include: { customer: true },
          orderBy: { joinedAt: 'asc' },
        },
        orders: {
          include: { table: true, customer: true, items: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    const membership =
      activeSession && customer
        ? activeSession.members.find((m) => m.customerId === customer.customerId) ?? null
        : null;

    // If customer has no active membership on this table, check their most recently closed session bill here
    let lastClosedBill = null;
    if (!membership && customer) {
      const requestedSessionId = req.nextUrl.searchParams.get('sessionId');
      const lastClosedSession = await prisma.tableSession.findFirst({
        where: {
          tableId: table.id,
          status: 'CLOSED',
          ...(requestedSessionId ? { id: requestedSessionId } : {}),
          members: { some: { customerId: customer.customerId } },
        },
        orderBy: { closedAt: 'desc' },
        include: {
          bill: {
            include: {
              closedBy: true,
              payments: true,
              session: {
                include: {
                  orders: {
                    include: { items: true, customer: true },
                    orderBy: { createdAt: 'asc' },
                  },
                },
              },
            },
          },
        },
      });
      if (lastClosedSession?.bill) {
        lastClosedBill = serializeBill(lastClosedSession.bill);
      }
    }

    // Build cart if active member
    let cartItems: Array<{
      id: string;
      menuItemId: string;
      quantity: number;
      notes: string | null;
      lineTotal: number;
      menuItem: {
        id: string;
        name: string;
        price: number;
        imageUrl: string | null;
        isVeg: boolean;
        isAvailable: boolean;
      };
    }> = [];

    if (activeSession && customer && membership) {
      const rawCart = await prisma.cartItem.findMany({
        where: { sessionId: activeSession.id, customerId: customer.customerId },
        include: { menuItem: true },
        orderBy: { createdAt: 'asc' },
      });
      cartItems = rawCart.map((c) => {
        const price = toNumber(c.menuItem.price);
        return {
          id: c.id,
          menuItemId: c.menuItemId,
          quantity: c.quantity,
          notes: c.notes,
          lineTotal: price * c.quantity,
          menuItem: {
            id: c.menuItem.id,
            name: c.menuItem.name,
            price,
            imageUrl: c.menuItem.imageUrl,
            isVeg: c.menuItem.isVeg,
            isAvailable: c.menuItem.isAvailable,
          },
        };
      });
    }

    const canSeeSessionDetails = Boolean(membership || staff);

    return NextResponse.json({
      restaurant: serializeRestaurant(restaurant),
      table: {
        id: table.id,
        tableNumber: table.tableNumber,
        label: table.label,
        capacity: table.capacity,
        section: table.section,
        qrToken: table.qrToken,
        status: activeSession ? 'ACTIVE' : 'AVAILABLE',
      },
      customer: customer
        ? { id: customer.customerId, phone: customer.phone, name: customer.name }
        : null,
      activeSession: activeSession
        ? {
            id: activeSession.id,
            status: activeSession.status,
            startedAt: activeSession.startedAt.toISOString(),
            hostName: activeSession.hostCustomer.name,
            dinerCount: activeSession.members.length,
            isMember: Boolean(membership),
            memberRole: membership?.role ?? null,
            joinCode: canSeeSessionDetails ? activeSession.joinCode : null,
            members: canSeeSessionDetails
              ? activeSession.members.map((m) => ({
                  id: m.id,
                  customerId: m.customerId,
                  role: m.role,
                  displayName: m.displayName,
                  phone: m.customer.phone,
                  joinedAt: m.joinedAt.toISOString(),
                }))
              : [],
            orders: canSeeSessionDetails ? activeSession.orders.map(serializeOrder) : [],
          }
        : null,
      cartItems,
      lastClosedBill,
    });
  } catch (err) {
    console.error('GET /api/tables/[tableNumber] error:', err);
    return NextResponse.json({ error: 'Failed to load table details' }, { status: 500 });
  }
}
