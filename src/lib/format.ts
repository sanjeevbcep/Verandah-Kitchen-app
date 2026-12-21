export function formatCurrency(amount: number | string, symbol = '₹'): string {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (!Number.isFinite(num)) return `${symbol}0`;
  const hasDecimals = Math.abs(num % 1) > 0.001;
  return `${symbol}${num.toLocaleString('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  })}`;
}

export function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const n = parseFloat(value);
    return Number.isFinite(n) ? n : 0;
  }
  if (value && typeof value === 'object' && 'toNumber' in value && typeof (value as { toNumber: () => number }).toNumber === 'function') {
    return (value as { toNumber: () => number }).toNumber();
  }
  return Number(value) || 0;
}

export function formatTime(dateInput: string | Date): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTime(dateInput: string | Date): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function elapsedMinutes(dateInput: string | Date, nowMs = Date.now()): number {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  return Math.max(0, Math.floor((nowMs - d.getTime()) / 60000));
}

export function formatElapsed(dateInput: string | Date, nowMs = Date.now()): string {
  const mins = elapsedMinutes(dateInput, nowMs);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m ago` : `${hrs}h ago`;
}

export const ORDER_STATUS_META: Record<
  string,
  { label: string; bg: string; text: string; dot: string; step: number }
> = {
  PENDING: {
    label: 'Pending Confirmation',
    bg: 'bg-amber-50 border-amber-200',
    text: 'text-amber-800',
    dot: 'bg-amber-500',
    step: 0,
  },
  CONFIRMED: {
    label: 'Confirmed',
    bg: 'bg-sky-50 border-sky-200',
    text: 'text-sky-800',
    dot: 'bg-sky-500',
    step: 1,
  },
  PREPARING: {
    label: 'Preparing',
    bg: 'bg-orange-50 border-orange-200',
    text: 'text-orange-800',
    dot: 'bg-orange-500',
    step: 2,
  },
  READY: {
    label: 'Ready to Serve',
    bg: 'bg-forest-50 border-forest-200',
    text: 'text-forest-700',
    dot: 'bg-forest-500',
    step: 3,
  },
  SERVED: {
    label: 'Served',
    bg: 'bg-emerald-50 border-emerald-200',
    text: 'text-emerald-800',
    dot: 'bg-emerald-600',
    step: 4,
  },
  REJECTED: {
    label: 'Rejected',
    bg: 'bg-rose-50 border-rose-200',
    text: 'text-rose-700',
    dot: 'bg-rose-500',
    step: -1,
  },
};

export const OUTSTANDING_ORDER_STATUSES = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY'];
