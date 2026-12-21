import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { generateQrToken, requireStaffRoles } from '@/lib/auth';
import { emitRealtimeEvent } from '@/lib/ws-hub';

const schema = z.object({
  label: z.string().trim().min(1).max(40).optional(),
  capacity: z.number().int().min(1).max(24).optional(),
  section: z.string().trim().min(1).max(60).optional(),
  isActive: z.boolean().optional(),
  regenerateQr: z.boolean().optional(),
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
      return NextResponse.json({ error: 'Invalid table update' }, { status: 400 });
    }

    const updated = await prisma.restaurantTable.update({
      where: { id: params.id },
      data: {
        ...(parsed.data.label !== undefined ? { label: parsed.data.label } : {}),
        ...(parsed.data.capacity !== undefined ? { capacity: parsed.data.capacity } : {}),
        ...(parsed.data.section !== undefined ? { section: parsed.data.section } : {}),
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
        ...(parsed.data.regenerateQr ? { qrToken: generateQrToken() } : {}),
      },
    });

    emitRealtimeEvent('TABLE_UPDATED', ['staff', 'admin'], { tableId: updated.id });
    return NextResponse.json({ success: true, table: updated });
  } catch (err) {
    console.error('PATCH /api/admin/tables/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update table' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const admin = requireStaffRoles(req, ['ADMIN']);
    if (!admin) return NextResponse.json({ error: 'Admin access required' }, { status: 401 });

    const active = await prisma.tableSession.findFirst({
      where: { tableId: params.id, status: 'ACTIVE' },
    });
    if (active) {
      return NextResponse.json({ error: 'Close active session before deleting this table' }, { status: 400 });
    }

    await prisma.restaurantTable.delete({ where: { id: params.id } });
    emitRealtimeEvent('TABLE_UPDATED', ['staff', 'admin'], {});
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/admin/tables/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete table' }, { status: 500 });
  }
}
