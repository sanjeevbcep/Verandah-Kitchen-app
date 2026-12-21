import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getDefaultRestaurant } from '@/lib/serializers';
import { getStaffFromRequest } from '@/lib/auth';
import { OUTSTANDING_ORDER_STATUSES, toNumber } from '@/lib/format';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const restaurant = await getDefaultRestaurant();
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const staff = getStaffFromRequest(req);
    const includeInactive = req.nextUrl.searchParams.get('includeInactive') === '1' && staff?.role === 'ADMIN';

    const tables = await prisma.restaurantTable.findMany({
      where: {
        restaurantId: restaurant.id,
        ...(includeInactive ? {} : { isActive: true }),
      },
      orderBy: { tableNumber: 'asc' },
      include: {
        sessions: {
          where: { status: 'ACTIVE' },
          orderBy: { startedAt: 'desc' },
          take: 1,
          include: {
            hostCustomer: true,
            members: { where: { isActive: true } },
            orders: { select: { id: true, status: true, totalAmount: true } },
          },
        },
      },
    });

    const data = tables.map((t) => {
      const session = t.sessions[0] ?? null;
      const nonRejected = session?.orders.filter((o) => o.status !== 'REJECTED') ?? [];
      const runningTotal = nonRejected.reduce((sum, o) => sum + toNumber(o.totalAmount), 0);
      const pendingOrderCount = session?.orders.filter((o) => o.status === 'PENDING').length ?? 0;
      const outstandingOrderCount =
        session?.orders.filter((o) => OUTSTANDING_ORDER_STATUSES.includes(o.status)).length ?? 0;
      const servedOrderCount = session?.orders.filter((o) => o.status === 'SERVED').length ?? 0;

      return {
        id: t.id,
        tableNumber: t.tableNumber,
        label: t.label,
        capacity: t.capacity,
        section: t.section,
        qrToken: t.qrToken,
        status: session ? 'ACTIVE' : 'AVAILABLE',
        isActive: t.isActive,
        activeSession: session
          ? {
              id: session.id,
              // Only expose joining code to authenticated staff/admin
              joinCode: staff ? session.joinCode : '••••',
              dinerCount: session.members.length,
              hostName: session.hostCustomer.name,
              startedAt: session.startedAt.toISOString(),
              runningTotal,
              pendingOrderCount,
              outstandingOrderCount,
              servedOrderCount,
            }
          : null,
      };
    });

    return NextResponse.json({ tables: data });
  } catch (err) {
    console.error('GET /api/tables error:', err);
    return NextResponse.json({ error: 'Failed to load tables' }, { status: 500 });
  }
}
