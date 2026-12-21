import { NextRequest, NextResponse } from 'next/server';
import { getCustomerFromRequest, getStaffFromRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const customer = getCustomerFromRequest(req);
  const staff = getStaffFromRequest(req);
  return NextResponse.json({
    customer: customer
      ? { id: customer.customerId, phone: customer.phone, name: customer.name }
      : null,
    staff: staff
      ? {
          id: staff.staffId,
          restaurantId: staff.restaurantId,
          name: staff.name,
          email: staff.email,
          role: staff.role,
        }
      : null,
  });
}
