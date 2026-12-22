import { prisma } from './prisma';

export const OTP_RETENTION_HOURS = 24;
export const CUSTOMER_PHONE_RETENTION_DAYS = 7;

export interface PrivacyCleanupResult {
  deletedOtpRows: number;
  anonymizedCustomers: number;
  executedAt: string;
}

/**
 * Deletes expired or consumed OTP records older than 24 hours.
 * Note: OTPs themselves expire after 5 minutes; keeping rows for up to 24h
 * preserves the 1-hour rate limit window without retaining stale phone numbers.
 */
export async function cleanupExpiredOtps(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - OTP_RETENTION_HOURS * 60 * 60 * 1000);
  const result = await prisma.otpCode.deleteMany({
    where: {
      createdAt: { lt: cutoff },
      OR: [{ consumed: true }, { expiresAt: { lt: now } }],
    },
  });
  return result.count;
}

/**
 * Anonymizes phone numbers for customers inactive for more than 7 days
 * who are not currently part of any ACTIVE table session.
 * Replaces phone with `deleted-<id>` (keeps unique constraint & foreign keys intact)
 * and name with `Past Guest`, so bills, orders, GST and sales totals remain 100% untouched.
 */
export async function anonymizeOldCustomerPhones(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - CUSTOMER_PHONE_RETENTION_DAYS * 24 * 60 * 60 * 1000);

  const candidates = await prisma.customer.findMany({
    where: {
      updatedAt: { lt: cutoff },
      NOT: { phone: { startsWith: 'deleted-' } },
      hostedSessions: { none: { status: 'ACTIVE' } },
      memberships: { none: { session: { status: 'ACTIVE' } } },
    },
    select: { id: true },
    take: 500,
  });

  if (candidates.length === 0) return 0;

  let count = 0;
  for (const c of candidates) {
    await prisma.customer.update({
      where: { id: c.id },
      data: {
        phone: `deleted-${c.id}`,
        name: 'Past Guest',
      },
    });
    count += 1;
  }

  return count;
}

/**
 * Runs both retention tasks in sequence and returns summary counts.
 */
export async function runPrivacyCleanup(now = new Date()): Promise<PrivacyCleanupResult> {
  const deletedOtpRows = await cleanupExpiredOtps(now);
  const anonymizedCustomers = await anonymizeOldCustomerPhones(now);
  return {
    deletedOtpRows,
    anonymizedCustomers,
    executedAt: now.toISOString(),
  };
}
