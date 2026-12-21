import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireStaffRoles } from '@/lib/auth';
import { toNumber } from '@/lib/format';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const admin = requireStaffRoles(req, ['ADMIN']);
    if (!admin) return NextResponse.json({ error: 'Admin access required' }, { status: 401 });

    const [bills, orders, activeSessions, totalTables, menuCount] = await Promise.all([
      prisma.bill.findMany({
        where: { restaurantId: admin.restaurantId },
        orderBy: { closedAt: 'asc' },
      }),
      prisma.order.findMany({
        where: { restaurantId: admin.restaurantId },
        include: { items: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.tableSession.count({
        where: { restaurantId: admin.restaurantId, status: 'ACTIVE' },
      }),
      prisma.restaurantTable.count({
        where: { restaurantId: admin.restaurantId, isActive: true },
      }),
      prisma.menuItem.count({
        where: { restaurantId: admin.restaurantId, isAvailable: true },
      }),
    ]);

    const totalRevenue = bills.reduce((sum, b) => sum + toNumber(b.totalAmount), 0);
    const totalSubtotal = bills.reduce((sum, b) => sum + toNumber(b.subtotal), 0);
    const totalTax = bills.reduce((sum, b) => sum + toNumber(b.taxAmount), 0);
    const avgBillValue = bills.length > 0 ? totalRevenue / bills.length : 0;

    const statusCounts: Record<string, number> = {
      PENDING: 0,
      CONFIRMED: 0,
      PREPARING: 0,
      READY: 0,
      SERVED: 0,
      REJECTED: 0,
    };

    const dishMap = new Map<string, { dishName: string; quantity: number; revenue: number }>();
    for (const order of orders) {
      statusCounts[order.status] = (statusCounts[order.status] ?? 0) + 1;
      if (order.status === 'REJECTED') continue;
      for (const item of order.items) {
        const entry = dishMap.get(item.dishName) ?? {
          dishName: item.dishName,
          quantity: 0,
          revenue: 0,
        };
        entry.quantity += item.quantity;
        entry.revenue += toNumber(item.lineTotal);
        dishMap.set(item.dishName, entry);
      }
    }

    const topDishes = Array.from(dishMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);

    const dailyMap = new Map<string, { date: string; revenue: number; bills: number }>();
    for (const b of bills) {
      const key = b.closedAt.toISOString().slice(0, 10);
      const entry = dailyMap.get(key) ?? { date: key, revenue: 0, bills: 0 };
      entry.revenue += toNumber(b.totalAmount);
      entry.bills += 1;
      dailyMap.set(key, entry);
    }

    return NextResponse.json({
      kpis: {
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        totalSubtotal: Math.round(totalSubtotal * 100) / 100,
        totalTax: Math.round(totalTax * 100) / 100,
        billsCount: bills.length,
        avgBillValue: Math.round(avgBillValue * 100) / 100,
        totalOrders: orders.length,
        servedOrders: statusCounts.SERVED,
        rejectedOrders: statusCounts.REJECTED,
        activeSessions,
        totalTables,
        availableMenuItems: menuCount,
      },
      statusCounts,
      topDishes,
      dailyRevenue: Array.from(dailyMap.values()).slice(-14),
    });
  } catch (err) {
    console.error('GET /api/admin/reports error:', err);
    return NextResponse.json({ error: 'Failed to generate sales report' }, { status: 500 });
  }
}
