import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireStaffRoles } from '@/lib/auth';
import { toNumber } from '@/lib/format';
import { emitRealtimeEvent } from '@/lib/ws-hub';

const schema = z.object({
  categoryId: z.string().min(1),
  name: z.string().trim().min(2).max(100),
  description: z.string().max(300).optional().nullable(),
  price: z.number().positive().max(99999),
  imageUrl: z.string().max(300).optional().nullable(),
  isVeg: z.boolean().default(true),
  spiceLevel: z.enum(['MILD', 'MEDIUM', 'HOT']).default('MILD'),
  isAvailable: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  prepTimeMins: z.number().int().min(1).max(180).default(15),
});

export async function POST(req: NextRequest) {
  try {
    const admin = requireStaffRoles(req, ['ADMIN']);
    if (!admin) return NextResponse.json({ error: 'Admin access required' }, { status: 401 });

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid dish' }, { status: 400 });
    }

    const item = await prisma.menuItem.create({
      data: {
        restaurantId: admin.restaurantId,
        categoryId: parsed.data.categoryId,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        price: parsed.data.price,
        imageUrl: parsed.data.imageUrl || '/images/dishes/paneer-tikka.svg',
        isVeg: parsed.data.isVeg,
        spiceLevel: parsed.data.spiceLevel,
        isAvailable: parsed.data.isAvailable,
        isFeatured: parsed.data.isFeatured,
        prepTimeMins: parsed.data.prepTimeMins,
      },
    });

    emitRealtimeEvent('MENU_UPDATED', ['admin', 'staff'], {});
    return NextResponse.json(
      { success: true, item: { ...item, price: toNumber(item.price) } },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/admin/menu-items error:', err);
    return NextResponse.json({ error: 'Failed to create dish' }, { status: 500 });
  }
}
