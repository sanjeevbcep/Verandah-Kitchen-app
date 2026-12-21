import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { generateQrToken, requireStaffRoles } from '@/lib/auth';
import { emitRealtimeEvent } from '@/lib/ws-hub';

const schema = z.object({
  tableNumber: z.number().int().positive(),
  label: z.string().trim().min(1).max(40).optional(),
  capacity: z.number().int().min(1).max(24).default(4),
  section: z.string().trim().min(1).max(60).default('Main Hall'),
});

export async function POST(req: NextRequest) {
  try {
    const admin = requireStaffRoles(req, ['ADMIN']);
    if (!admin) return NextResponse.json({ error: 'Admin access required' }, { status: 401 });

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid table' }, { status: 400 });
    }

    const exists = await prisma.restaurantTable.findUnique({
      where: {
        restaurantId_tableNumber: {
          restaurantId: admin.restaurantId,
          tableNumber: parsed.data.tableNumber,
        },
      },
    });

    if (exists) {
      return NextResponse.json({ error: `Table ${parsed.data.tableNumber} already exists` }, { status: 409 });
    }

    const table = await prisma.restaurantTable.create({
      data: {
        restaurantId: admin.restaurantId,
        tableNumber: parsed.data.tableNumber,
        label: parsed.data.label || `Table ${parsed.data.tableNumber}`,
        capacity: parsed.data.capacity,
        section: parsed.data.section,
        qrToken: generateQrToken(),
        status: 'AVAILABLE',
        isActive: true,
      },
    });

    emitRealtimeEvent('TABLE_UPDATED', ['staff', 'admin'], { tableId: table.id });
    return NextResponse.json({ success: true, table }, { status: 201 });
  } catch (err) {
    console.error('POST /api/admin/tables error:', err);
    return NextResponse.json({ error: 'Failed to create table' }, { status: 500 });
  }
}
