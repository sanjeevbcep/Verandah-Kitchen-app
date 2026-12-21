'use client';

import { formatCurrency } from '@/lib/format';
import { StatusBadge } from '@/components/StatusBadge';
import type { OrderDTO } from '@/lib/types';

interface TableOrdersTableProps {
  orders: OrderDTO[];
  currencySymbol?: string;
}

export function TableOrdersTable({
  orders,
  currencySymbol = '₹',
}: TableOrdersTableProps) {
  // Flatten to one row per dish across all orders in the table session
  const rows = orders.flatMap((order) =>
    order.items.map((item) => ({
      key: `${order.id}-${item.id}`,
      orderNumber: order.orderNumber,
      orderStatus: order.status,
      dinerName: order.customerName,
      dishName: item.dishName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      amount: item.quantity * item.unitPrice,
      isRejected: order.status === 'REJECTED',
    }))
  );

  // Exclude rejected orders from combined table total
  const tableTotal = rows
    .filter((r) => !r.isRejected)
    .reduce((sum, r) => sum + r.amount, 0);

  const rejectedTotal = rows
    .filter((r) => r.isRejected)
    .reduce((sum, r) => sum + r.amount, 0);

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-cream-400 bg-cream-50/70 px-4 py-8 text-center text-sm text-stone-500">
        No dishes ordered at this table yet. Add items from the menu and submit your order!
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-cream-300 bg-cream-50 shadow-soft">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-cream-300 bg-cream-200/70 text-[11px] font-semibold uppercase tracking-wider text-forest-800">
              <th className="px-4 py-3">Dish Name</th>
              <th className="px-2 py-3 text-center">Qty</th>
              <th className="px-3 py-3 text-right">Unit Price</th>
              <th className="px-4 py-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-cream-200">
            {rows.map((row) => (
              <tr
                key={row.key}
                className={row.isRejected ? 'bg-rose-50/40 text-stone-400' : 'bg-cream-50'}
              >
                <td className="px-4 py-3 align-top">
                  <p
                    className={`font-medium leading-snug ${
                      row.isRejected ? 'line-through text-stone-400' : 'text-forest-900'
                    }`}
                  >
                    {row.dishName}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={row.orderStatus} compact />
                    <span className="text-[11px] text-stone-500">
                      #{row.orderNumber} · {row.dinerName}
                    </span>
                  </div>
                </td>
                <td className="px-2 py-3 text-center align-top font-semibold tabular-nums text-forest-900">
                  {row.quantity}
                </td>
                <td className="px-3 py-3 text-right align-top tabular-nums text-stone-700">
                  {formatCurrency(row.unitPrice, currencySymbol)}
                </td>
                <td
                  className={`px-4 py-3 text-right align-top font-semibold tabular-nums ${
                    row.isRejected ? 'line-through text-rose-400' : 'text-forest-900'
                  }`}
                >
                  {formatCurrency(row.amount, currencySymbol)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {rejectedTotal > 0 && (
              <tr className="border-t border-cream-200 bg-rose-50/40 text-xs text-rose-700">
                <td colSpan={3} className="px-4 py-2 font-medium">
                  Rejected Orders (excluded from billing)
                </td>
                <td className="px-4 py-2 text-right font-medium tabular-nums line-through">
                  {formatCurrency(rejectedTotal, currencySymbol)}
                </td>
              </tr>
            )}
            <tr className="border-t-2 border-forest-700 bg-forest-50">
              <td
                colSpan={3}
                className="px-4 py-3.5 font-serif text-base font-semibold text-forest-900"
              >
                Table Total
              </td>
              <td className="px-4 py-3.5 text-right font-serif text-lg font-bold tabular-nums text-forest-900">
                {formatCurrency(tableTotal, currencySymbol)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
