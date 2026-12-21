import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireStaffRoles } from '@/lib/auth';

const schema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().max(20).optional().nullable(),
  role: z.enum(['WAITER', 'KITCHEN', 'ADMIN']).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).optional(),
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

    const passwordHash = parsed.data.password
      ? await bcrypt.hash(parsed.data.password, 10)
      : undefined;

    const updated = await prisma.staff.update({
      where: { id: params.id },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.phone !== undefined ? { phone: parsed.data.phone } : {}),
        ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
        ...(passwordHash ? { passwordHash } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      success: true,
      staff: { ...updated, createdAt: updated.createdAt.toISOString() },
    });
  } catch (err) {
    console.error('PATCH /api/admin/staff/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update staff member' }, { status: 500 });
  }
}
