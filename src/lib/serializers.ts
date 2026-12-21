import { toNumber } from './format';
import type { BillDTO, OrderDTO, RestaurantDTO } from './types';

export function serializeRestaurant(r: {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  currencySymbol: string;
  taxRate: unknown;
  serviceChargeRate: unknown;
  openingHours: string | null;
}): RestaurantDTO {
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    tagline: r.tagline,
    address: r.address,
    phone: r.phone,
    email: r.email,
    currencySymbol: r.currencySymbol,
    taxRate: toNumber(r.taxRate),
    serviceChargeRate: toNumber(r.serviceChargeRate),
    openingHours: r.openingHours,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function serializeOrder(order: any): OrderDTO {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    sessionId: order.sessionId,
    tableId: order.tableId,
    tableNumber: order.table?.tableNumber ?? 0,
    tableLabel: order.table?.label ?? `Table ${order.table?.tableNumber ?? ''}`,
    customerId: order.customerId,
    customerName: order.customer?.name ?? 'Guest',
    customerPhone: order.customer?.phone ?? '',
    status: order.status,
    notes: order.notes ?? null,
    totalAmount: toNumber(order.totalAmount),
    rejectionReason: order.rejectionReason ?? null,
    createdAt: order.createdAt instanceof Date ? order.createdAt.toISOString() : order.createdAt,
    confirmedAt: order.confirmedAt ? new Date(order.confirmedAt).toISOString() : null,
    preparedAt: order.preparedAt ? new Date(order.preparedAt).toISOString() : null,
    readyAt: order.readyAt ? new Date(order.readyAt).toISOString() : null,
    servedAt: order.servedAt ? new Date(order.servedAt).toISOString() : null,
    rejectedAt: order.rejectedAt ? new Date(order.rejectedAt).toISOString() : null,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    items: (order.items ?? []).map((item: any) => ({
      id: item.id,
      menuItemId: item.menuItemId ?? null,
      dishName: item.dishName,
      quantity: item.quantity,
      unitPrice: toNumber(item.unitPrice),
      lineTotal: toNumber(item.lineTotal),
      notes: item.notes ?? null,
    })),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function serializeBill(bill: any): BillDTO {
  const sessionOrders = bill.session?.orders ?? [];
  const servedItems: NonNullable<BillDTO['items']> = [];
  let rejectedCount = 0;

  for (const ord of sessionOrders) {
    if (ord.status === 'REJECTED') {
      rejectedCount += 1;
      continue;
    }
    if (ord.status === 'SERVED') {
      for (const item of ord.items ?? []) {
        servedItems.push({
          dishName: item.dishName,
          quantity: item.quantity,
          unitPrice: toNumber(item.unitPrice),
          lineTotal: toNumber(item.lineTotal),
          dinerName: ord.customer?.name ?? 'Guest',
          orderNumber: ord.orderNumber,
        });
      }
    }
  }

  const taxRate = toNumber(bill.taxRate);
  const taxAmount = toNumber(bill.taxAmount);
  const cgstRate = Math.round((taxRate / 2) * 100) / 100;
  const sgstRate = Math.round((taxRate - cgstRate) * 100) / 100;
  const cgstAmount = Math.round((taxAmount / 2) * 100) / 100;
  const sgstAmount = Math.round((taxAmount - cgstAmount) * 100) / 100;

  return {
    id: bill.id,
    billNumber: bill.billNumber,
    sessionId: bill.sessionId,
    tableNumber: bill.tableNumber,
    hostName: bill.hostName,
    subtotal: toNumber(bill.subtotal),
    taxRate,
    taxAmount,
    cgstRate,
    cgstAmount,
    sgstRate,
    sgstAmount,
    serviceChargeRate: toNumber(bill.serviceChargeRate),
    serviceChargeAmount: toNumber(bill.serviceChargeAmount),
    totalAmount: toNumber(bill.totalAmount),
    itemCount: bill.itemCount,
    status: bill.status,
    closedAt: bill.closedAt instanceof Date ? bill.closedAt.toISOString() : bill.closedAt,
    closedByName: bill.closedBy?.name ?? null,
    items: sessionOrders.length > 0 ? servedItems : undefined,
    rejectedCount: sessionOrders.length > 0 ? rejectedCount : undefined,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    payments: (bill.payments ?? []).map((p: any) => ({
      id: p.id,
      amount: toNumber(p.amount),
      method: p.method,
      status: p.status,
      reference: p.reference ?? null,
      paidAt: p.paidAt instanceof Date ? p.paidAt.toISOString() : p.paidAt,
    })),
  };
}

export async function getDefaultRestaurant() {
  const { prisma } = await import('./prisma');
  return prisma.restaurant.findFirst({ orderBy: { createdAt: 'asc' } });
}
