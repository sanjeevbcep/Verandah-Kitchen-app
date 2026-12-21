import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireStaffRoles } from '@/lib/auth';
import { emitRealtimeEvent } from '@/lib/ws-hub';

const schema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().max(180).optional().nullable(),
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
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
      return NextResponse.json({ error: 'Invalid category update' }, { status: 400 });
    }

    const category = await prisma.menuCategory.update({
      where: { id: params.id },
      data: parsed.data,
    });

    emitRealtimeEvent('MENU_UPDATED', ['admin', 'staff'], {});
    return NextResponse.json({ success: true, category });
  } catch (err) {
    console.error('PATCH /api/admin/categories/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update category' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const admin = requireStaffRoles(req, ['ADMIN']);
    if (!admin) return NextResponse.json({ error: 'Admin access required' }, { status: 401 });

    await prisma.menuCategory.delete({ where: { id: params.id } });
    emitRealtimeEvent('MENU_UPDATED', ['admin', 'staff'], {});
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/admin/categories/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete category' }, { status: 500 });
  }
}
