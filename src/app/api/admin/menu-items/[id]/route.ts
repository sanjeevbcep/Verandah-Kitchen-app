import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireStaffRoles } from '@/lib/auth';
import { toNumber } from '@/lib/format';
import { emitRealtimeEvent } from '@/lib/ws-hub';

const schema = z.object({
  categoryId: z.string().min(1).optional(),
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().max(300).optional().nullable(),
  price: z.number().positive().max(99999).optional(),
  imageUrl: z.string().max(300).optional().nullable(),
  isVeg: z.boolean().optional(),
  spiceLevel: z.enum(['MILD', 'MEDIUM', 'HOT']).optional(),
  isAvailable: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  prepTimeMins: z.number().int().min(1).max(180).optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const admin = requireStaffRoles(req, ['ADMIN']);
    if (!admin) return NextResponse.json({ error: 'Admin access required' }, { status: 401 });

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid update' }, { status: 400 });
    }

    const item = await prisma.menuItem.update({
      where: { id: params.id },
      data: parsed.data,
    });

    emitRealtimeEvent('MENU_UPDATED', ['admin', 'staff'], {});
    return NextResponse.json({ success: true, item: { ...item, price: toNumber(item.price) } });
  } catch (err) {
    console.error('PATCH /api/admin/menu-items/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update dish' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const admin = requireStaffRoles(req, ['ADMIN']);
    if (!admin) return NextResponse.json({ error: 'Admin access required' }, { status: 401 });

    await prisma.menuItem.delete({ where: { id: params.id } });
    emitRealtimeEvent('MENU_UPDATED', ['admin', 'staff'], {});
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/admin/menu-items/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete dish' }, { status: 500 });
  }
}
