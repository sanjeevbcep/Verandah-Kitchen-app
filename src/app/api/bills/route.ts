import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getStaffFromRequest } from '@/lib/auth';
import { serializeBill } from '@/lib/serializers';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const staff = getStaffFromRequest(req);
    if (!staff) {
      return NextResponse.json({ error: 'Staff authorization required' }, { status: 401 });
    }

    const bills = await prisma.bill.findMany({
      where: { restaurantId: staff.restaurantId },
      orderBy: { closedAt: 'desc' },
      take: 100,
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
    });

    return NextResponse.json({ bills: bills.map(serializeBill) });
  } catch (err) {
    console.error('GET /api/bills error:', err);
    return NextResponse.json({ error: 'Failed to load bills' }, { status: 500 });
  }
}
