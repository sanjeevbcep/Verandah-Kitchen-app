import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCustomerFromRequest } from '@/lib/auth';
import { toNumber } from '@/lib/format';

const upsertSchema = z.object({
  sessionId: z.string().min(1),
  menuItemId: z.string().min(1),
  quantity: z.number().int().min(0).max(50),
  notes: z.string().max(200).optional().nullable(),
});

async function loadFormattedCart(sessionId: string, customerId: string) {
  const items = await prisma.cartItem.findMany({
    where: { sessionId, customerId },
    include: { menuItem: true },
    orderBy: { createdAt: 'asc' },
  });

  const formatted = items.map((c) => {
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

  const cartTotal = formatted.reduce((sum, item) => sum + item.lineTotal, 0);
  const itemCount = formatted.reduce((sum, item) => sum + item.quantity, 0);
  return { items: formatted, cartTotal, itemCount };
}

export async function GET(req: NextRequest) {
  try {
    const customer = getCustomerFromRequest(req);
    if (!customer) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const sessionId = req.nextUrl.searchParams.get('sessionId');
    if (!sessionId) {
      return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
    }

    const cart = await loadFormattedCart(sessionId, customer.customerId);
    return NextResponse.json(cart);
  } catch (err) {
    console.error('GET /api/cart error:', err);
    return NextResponse.json({ error: 'Failed to load cart' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const customer = getCustomerFromRequest(req);
    if (!customer) {
      return NextResponse.json({ error: 'Please sign in first' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = upsertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid cart update' },
        { status: 400 }
      );
    }

    const { sessionId, menuItemId, quantity, notes } = parsed.data;

    const session = await prisma.tableSession.findUnique({
      where: { id: sessionId },
      include: { members: true },
    });

    if (!session || session.status !== 'ACTIVE') {
      return NextResponse.json({ error: 'This dining session is closed' }, { status: 400 });
    }

    const isMember = session.members.some((m) => m.customerId === customer.customerId);
    if (!isMember) {
      return NextResponse.json({ error: 'Join the table before adding items' }, { status: 403 });
    }

    if (quantity === 0) {
      await prisma.cartItem.deleteMany({
        where: { sessionId, customerId: customer.customerId, menuItemId },
      });
    } else {
      const dish = await prisma.menuItem.findUnique({ where: { id: menuItemId } });
      if (!dish || !dish.isAvailable) {
        return NextResponse.json({ error: 'This dish is currently unavailable' }, { status: 400 });
      }

      await prisma.cartItem.upsert({
        where: {
          sessionId_customerId_menuItemId: {
            sessionId,
            customerId: customer.customerId,
            menuItemId,
          },
        },
        update: {
          quantity,
          ...(notes !== undefined ? { notes } : {}),
        },
        create: {
          sessionId,
          customerId: customer.customerId,
          menuItemId,
          quantity,
          notes: notes ?? null,
        },
      });
    }

    const cart = await loadFormattedCart(sessionId, customer.customerId);
    return NextResponse.json({ success: true, ...cart });
  } catch (err) {
    console.error('POST /api/cart error:', err);
    return NextResponse.json({ error: 'Failed to update cart' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const customer = getCustomerFromRequest(req);
    if (!customer) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const sessionId = req.nextUrl.searchParams.get('sessionId');
    if (!sessionId) {
      return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
    }

    await prisma.cartItem.deleteMany({
      where: { sessionId, customerId: customer.customerId },
    });

    return NextResponse.json({ success: true, items: [], cartTotal: 0, itemCount: 0 });
  } catch (err) {
    console.error('DELETE /api/cart error:', err);
    return NextResponse.json({ error: 'Failed to clear cart' }, { status: 500 });
  }
}
