import { NextRequest, NextResponse } from 'next/server';
import { requireStaffRoles } from '@/lib/auth';
import {
  CUSTOMER_PHONE_RETENTION_DAYS,
  OTP_RETENTION_HOURS,
  runPrivacyCleanup,
} from '@/lib/privacy';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const admin = requireStaffRoles(req, ['ADMIN']);
    if (!admin) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 401 });
    }

    const result = await runPrivacyCleanup();

    return NextResponse.json({
      success: true,
      ...result,
      policy: {
        otpRetentionHours: OTP_RETENTION_HOURS,
        customerPhoneRetentionDays: CUSTOMER_PHONE_RETENTION_DAYS,
        customerSessionHours: 24,
      },
    });
  } catch (err) {
    console.error('POST /api/admin/privacy/cleanup error:', err);
    return NextResponse.json({ error: 'Privacy cleanup failed' }, { status: 500 });
  }
}
