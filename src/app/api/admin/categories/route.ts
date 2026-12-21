import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireStaffRoles } from '@/lib/auth';
import { emitRealtimeEvent } from '@/lib/ws-hub';

const schema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().max(180).optional().nullable(),
  sortOrder: z.number().int().min(0).default(0),
});

export async function POST(req: NextRequest) {
  try {
    const admin = requireStaffRoles(req, ['ADMIN']);
    if (!admin) return NextResponse.json({ error: 'Admin access required' }, { status: 401 });

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid category' }, { status: 400 });
    }

    const category = await prisma.menuCategory.create({
      data: {
        restaurantId: admin.restaurantId,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        sortOrder: parsed.data.sortOrder,
        isActive: true,
      },
    });

    emitRealtimeEvent('MENU_UPDATED', ['admin', 'staff'], {});
    return NextResponse.json({ success: true, category }, { status: 201 });
  } catch (err) {
    console.error('POST /api/admin/categories error:', err);
    return NextResponse.json({ error: 'Category name already exists or invalid data' }, { status: 400 });
  }
}
