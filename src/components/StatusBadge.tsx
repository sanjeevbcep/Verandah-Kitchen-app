'use client';

import { ORDER_STATUS_META } from '@/lib/format';

export function StatusBadge({
  status,
  compact = false,
}: {
  status: string;
  compact?: boolean;
}) {
  const meta = ORDER_STATUS_META[status] ?? {
    label: status,
    bg: 'bg-stone-100 border-stone-200',
    text: 'text-stone-700',
    dot: 'bg-stone-400',
    step: 0,
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${meta.bg} ${meta.text} ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {compact ? meta.label.replace(' Confirmation', '').replace(' to Serve', '') : meta.label}
    </span>
  );
}

export function LiveIndicator({ connected }: { connected: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
        connected
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
          : 'border-amber-200 bg-amber-50 text-amber-800'
      }`}
      title={connected ? 'WebSocket connected for real-time updates' : 'Reconnecting live updates...'}
    >
      <span
        className={`h-2 w-2 rounded-full ${
          connected ? 'animate-pulse bg-emerald-500' : 'bg-amber-500'
        }`}
      />
      {connected ? 'Live' : 'Syncing'}
    </span>
  );
}
