import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireStaffRoles } from '@/lib/auth';

const createSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().email(),
  phone: z.string().max(20).optional().nullable(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.enum(['WAITER', 'KITCHEN', 'ADMIN']),
});

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const admin = requireStaffRoles(req, ['ADMIN']);
    if (!admin) return NextResponse.json({ error: 'Admin access required' }, { status: 401 });

    const staff = await prisma.staff.findMany({
      where: { restaurantId: admin.restaurantId },
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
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
      staff: staff.map((s) => ({ ...s, createdAt: s.createdAt.toISOString() })),
    });
  } catch (err) {
    console.error('GET /api/admin/staff error:', err);
    return NextResponse.json({ error: 'Failed to load staff' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = requireStaffRoles(req, ['ADMIN']);
    if (!admin) return NextResponse.json({ error: 'Admin access required' }, { status: 401 });

    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid staff details' }, { status: 400 });
    }

    const email = parsed.data.email.trim().toLowerCase();
    const exists = await prisma.staff.findUnique({ where: { email } });
    if (exists) {
      return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const created = await prisma.staff.create({
      data: {
        restaurantId: admin.restaurantId,
        name: parsed.data.name,
        email,
        phone: parsed.data.phone ?? null,
        passwordHash,
        role: parsed.data.role,
        isActive: true,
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

    return NextResponse.json(
      { success: true, staff: { ...created, createdAt: created.createdAt.toISOString() } },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/admin/staff error:', err);
    return NextResponse.json({ error: 'Failed to create staff member' }, { status: 500 });
  }
}
