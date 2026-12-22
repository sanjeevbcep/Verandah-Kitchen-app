import crypto from 'crypto';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { StaffRole } from '@prisma/client';

const SECRET = process.env.AUTH_SECRET || 'verandah-dev-secret-change-me-in-production-9f8a2b';

export const STAFF_COOKIE_NAME = 'verandah_staff_token';
export const CUSTOMER_COOKIE_NAME = 'verandah_customer_token';
export const CUSTOMER_TOKEN_HEADER = 'x-customer-token';

// Diners are automatically logged out after 24 hours; staff stay signed in for 7 days
export const CUSTOMER_SESSION_TTL_SECONDS = 60 * 60 * 24;
export const STAFF_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export interface StaffTokenPayload {
  kind: 'staff';
  staffId: string;
  restaurantId: string;
  role: StaffRole;
  name: string;
  email: string;
  exp: number;
}

export interface CustomerTokenPayload {
  kind: 'customer';
  customerId: string;
  phone: string;
  name: string;
  exp: number;
}

type TokenPayload = StaffTokenPayload | CustomerTokenPayload;

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function sign(data: string): string {
  return crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
}

export function createToken(payload: Omit<StaffTokenPayload, 'exp'> | Omit<CustomerTokenPayload, 'exp'>, ttlSeconds = 60 * 60 * 24 * 7): string {
  const fullPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = base64UrlEncode(JSON.stringify(fullPayload));
  const signature = sign(encoded);
  return `${encoded}.${signature}`;
}

export function verifyToken<T extends TokenPayload>(token: string | undefined | null): T | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = sign(encoded);
  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(encoded)) as T;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getStaffFromRequest(req?: NextRequest): StaffTokenPayload | null {
  let token: string | undefined;
  if (req) {
    token = req.cookies.get(STAFF_COOKIE_NAME)?.value;
    if (!token) {
      const auth = req.headers.get('authorization');
      if (auth?.startsWith('Bearer ')) token = auth.slice(7);
    }
  } else {
    token = cookies().get(STAFF_COOKIE_NAME)?.value;
  }
  const payload = verifyToken<StaffTokenPayload>(token);
  if (!payload || payload.kind !== 'staff') return null;
  return payload;
}

export function getCustomerFromRequest(req?: NextRequest): CustomerTokenPayload | null {
  let token: string | undefined;
  if (req) {
    // Prefer per-tab header so multiple diners can be tested easily across browser tabs
    token = req.headers.get(CUSTOMER_TOKEN_HEADER) || undefined;
    if (!token) {
      token = req.cookies.get(CUSTOMER_COOKIE_NAME)?.value;
    }
  } else {
    token = cookies().get(CUSTOMER_COOKIE_NAME)?.value;
  }
  const payload = verifyToken<CustomerTokenPayload>(token);
  if (!payload || payload.kind !== 'customer') return null;
  return payload;
}

export function requireStaffRoles(req: NextRequest, allowedRoles: StaffRole[]): StaffTokenPayload | null {
  const staff = getStaffFromRequest(req);
  if (!staff) return null;
  if (!allowedRoles.includes(staff.role)) return null;
  return staff;
}

export function generateFourDigitCode(): string {
  return String(Math.floor(1000 + crypto.randomInt(0, 9000)));
}

export function generateQrToken(): string {
  return crypto.randomBytes(6).toString('hex');
}

export function normalizePhone(raw: string): string {
  return raw.replace(/\D/g, '').slice(-10);
}
