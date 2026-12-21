import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireStaffRoles } from '@/lib/auth';
import { serializeRestaurant } from '@/lib/serializers';

const schema = z.object({
  name: z.string().trim().min(2).max(100),
  tagline: z.string().max(180).optional().nullable(),
  address: z.string().max(240).optional().nullable(),
  phone: z.string().max(40).optional().nullable(),
  email: z.string().max(100).optional().nullable(),
  currencySymbol: z.string().min(1).max(5),
  taxRate: z.number().min(0).max(30),
  serviceChargeRate: z.number().min(0).max(25),
  openingHours: z.string().max(100).optional().nullable(),
});

export async function PATCH(req: NextRequest) {
  try {
    const admin = requireStaffRoles(req, ['ADMIN']);
    if (!admin) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid profile data' },
        { status: 400 }
      );
    }

    const updated = await prisma.restaurant.update({
      where: { id: admin.restaurantId },
      data: {
        name: parsed.data.name,
        tagline: parsed.data.tagline ?? null,
        address: parsed.data.address ?? null,
        phone: parsed.data.phone ?? null,
        email: parsed.data.email ?? null,
        currencySymbol: parsed.data.currencySymbol,
        taxRate: parsed.data.taxRate,
        serviceChargeRate: parsed.data.serviceChargeRate,
        openingHours: parsed.data.openingHours ?? null,
      },
    });

    return NextResponse.json({ success: true, restaurant: serializeRestaurant(updated) });
  } catch (err) {
    console.error('PATCH /api/admin/restaurant error:', err);
    return NextResponse.json({ error: 'Failed to update restaurant profile' }, { status: 500 });
  }
}
