'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ChefHat,
  ClipboardList,
  Clock,
  Flame,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { LiveIndicator } from '@/components/StatusBadge';
import { StaffLoginCard } from '@/components/StaffLoginCard';
import { ToastContainer, type ToastMessage } from '@/components/Toast';
import { useRealtime } from '@/hooks/useRealtime';
import { elapsedMinutes, formatElapsed, formatTime } from '@/lib/format';
import type { OrderDTO } from '@/lib/types';

interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: 'WAITER' | 'KITCHEN' | 'ADMIN';
}

export default function KitchenDashboardPage() {
  const [staff, setStaff] = useState<StaffUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const addToast = useCallback((kind: ToastMessage['kind'], text: string) => {
    setToasts((prev) => [...prev.slice(-3), { id: Date.now() + Math.random(), kind, text }]);
  }, []);
  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Tick elapsed timers every 30s
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const checkAuth = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      const json = await res.json();
      if (json.staff && (json.staff.role === 'KITCHEN' || json.staff.role === 'ADMIN')) {
        setStaff(json.staff);
      } else {
        setStaff(null);
      }
    } finally {
      setAuthChecked(true);
    }
  }, []);

  const loadOrders = useCallback(async () => {
    try {
      const res = await fetch('/api/orders?scope=kitchen', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setOrders(json.orders || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (staff) loadOrders();
  }, [staff, loadOrders]);

  const { connected } = useRealtime(staff ? ['kitchen'] : [], (event) => {
    if (event.type === 'ORDER_CONFIRMED') {
      addToast(
        'info',
        `New confirmed ticket: Table ${String(event.payload?.tableNumber || '')} (#${String(
          event.payload?.orderNumber || ''
        )})`
      );
    }
    loadOrders();
  });

  const handleTransition = async (orderId: string, nextStatus: 'PREPARING' | 'READY') => {
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) {
        addToast('error', json.error || 'Could not update ticket');
        return;
      }
      addToast(
        'success',
        `Order #${json.order.orderNumber} marked ${nextStatus === 'READY' ? 'READY' : 'PREPARING'}`
      );
      await loadOrders();
    } finally {
      setBusyId(null);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/staff/logout', { method: 'POST' });
    setStaff(null);
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream-100 text-sm text-forest-800">
        Loading Kitchen Display…
      </div>
    );
  }

  if (!staff) {
    return (
      <StaffLoginCard
        title="Kitchen Display System"
        subtitle="Real-time queue of staff-confirmed orders awaiting preparation."
        defaultEmail="kitchen@verandah.local"
        defaultPassword="kitchen123"
        roleHint="Kitchen Staff"
        onSuccess={checkAuth}
      />
    );
  }

  const confirmed = orders.filter((o) => o.status === 'CONFIRMED');
  const preparing = orders.filter((o) => o.status === 'PREPARING');
  const ready = orders.filter((o) => o.status === 'READY');

  return (
    <div className="min-h-screen bg-cream-100 pb-10">
      <header className="sticky top-0 z-30 border-b border-forest-900 bg-forest-900 text-cream-50">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/">
              <BrandMark size="sm" />
            </Link>
            <div>
              <h1 className="flex items-center gap-2 font-serif text-xl font-semibold">
                <ChefHat className="h-5 w-5 text-brass-400" />
                Kitchen Display System
              </h1>
              <p className="text-[11px] text-forest-200">
                Only staff-confirmed orders appear here · {staff.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <LiveIndicator connected={connected} />
            <button
              onClick={loadOrders}
              className="rounded-xl border border-forest-700 bg-forest-800 p-2 text-cream-50 hover:bg-forest-700"
              title="Refresh"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            {staff.role === 'ADMIN' && (
              <Link
                href="/staff"
                className="hidden items-center gap-1.5 rounded-xl border border-forest-700 bg-forest-800 px-3 py-1.5 text-xs font-medium hover:bg-forest-700 sm:inline-flex"
              >
                <ClipboardList className="h-3.5 w-3.5" />
                Staff
              </Link>
            )}
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-xl border border-forest-700 px-3 py-1.5 text-xs font-medium hover:bg-forest-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {loading ? (
          <div className="card p-10 text-center text-sm text-stone-500">Loading kitchen tickets…</div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Confirmed Queue */}
            <KdsColumn
              title="Confirmed Queue"
              count={confirmed.length}
              accent="border-sky-600 bg-sky-50 text-sky-900"
              emptyText="Waiting for staff-confirmed orders…"
            >
              {confirmed.map((ord) => (
                <KdsTicket
                  key={ord.id}
                  order={ord}
                  nowMs={nowMs}
                  busy={busyId === ord.id}
                  actionLabel="Start Preparing"
                  actionIcon={<Flame className="h-4 w-4" />}
                  actionClass="btn-primary w-full py-2.5"
                  onAction={() => handleTransition(ord.id, 'PREPARING')}
                />
              ))}
            </KdsColumn>

            {/* Preparing */}
            <KdsColumn
              title="Preparing"
              count={preparing.length}
              accent="border-orange-500 bg-orange-50 text-orange-900"
              emptyText="Nothing on the stove right now."
            >
              {preparing.map((ord) => (
                <KdsTicket
                  key={ord.id}
                  order={ord}
                  nowMs={nowMs}
                  busy={busyId === ord.id}
                  actionLabel="Mark Ready"
                  actionIcon={<CheckCircle2 className="h-4 w-4" />}
                  actionClass="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
                  onAction={() => handleTransition(ord.id, 'READY')}
                />
              ))}
            </KdsColumn>

            {/* Ready for Pickup */}
            <KdsColumn
              title="Ready · Awaiting Runner"
              count={ready.length}
              accent="border-forest-600 bg-forest-50 text-forest-900"
              emptyText="All ready dishes have been picked up."
            >
              {ready.map((ord) => (
                <KdsTicket key={ord.id} order={ord} nowMs={nowMs} ready />
              ))}
            </KdsColumn>
          </div>
        )}
      </main>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

function KdsColumn({
  title,
  count,
  accent,
  emptyText,
  children,
}: {
  title: string;
  count: number;
  accent: string;
  emptyText: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className={`flex items-center justify-between rounded-2xl border-l-4 px-4 py-3 ${accent}`}>
        <h2 className="font-serif text-lg font-semibold">{title}</h2>
        <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-sm font-bold tabular-nums shadow-sm">
          {count}
        </span>
      </div>
      {count === 0 ? (
        <div className="rounded-2xl border border-dashed border-cream-400 bg-cream-50/70 px-4 py-10 text-center text-xs text-stone-500">
          {emptyText}
        </div>
      ) : (
        <div className="space-y-3">{children}</div>
      )}
    </section>
  );
}

function KdsTicket({
  order,
  nowMs,
  busy = false,
  ready = false,
  actionLabel,
  actionIcon,
  actionClass,
  onAction,
}: {
  order: OrderDTO;
  nowMs: number;
  busy?: boolean;
  ready?: boolean;
  actionLabel?: string;
  actionIcon?: React.ReactNode;
  actionClass?: string;
  onAction?: () => void;
}) {
  const refTime = order.confirmedAt || order.createdAt;
  const mins = elapsedMinutes(refTime, nowMs);
  const urgent = !ready && mins >= 18;
  const warm = !ready && mins >= 10 && mins < 18;

  return (
    <article
      className={`card overflow-hidden border-2 shadow-card ${
        urgent
          ? 'border-rose-400'
          : warm
          ? 'border-amber-400'
          : ready
          ? 'border-forest-400'
          : 'border-cream-300'
      }`}
    >
      <div
        className={`flex items-center justify-between px-4 py-3 ${
          urgent
            ? 'bg-rose-50'
            : warm
            ? 'bg-amber-50'
            : ready
            ? 'bg-forest-50'
            : 'bg-cream-200/70'
        }`}
      >
        <div>
          <p className="font-serif text-xl font-bold text-forest-900">
            Table {order.tableNumber}
          </p>
          <p className="text-[11px] font-medium text-stone-600">
            Order #{order.orderNumber} · {formatTime(refTime)}
          </p>
        </div>
        <div
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
            urgent
              ? 'bg-rose-600 text-white'
              : warm
              ? 'bg-amber-500 text-white'
              : 'bg-forest-800 text-cream-50'
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          {formatElapsed(refTime, nowMs)}
        </div>
      </div>

      <ul className="divide-y divide-cream-200 px-4 py-2">
        {order.items.map((item) => (
          <li key={item.id} className="flex items-start justify-between gap-3 py-2.5">
            <span className="text-base font-semibold leading-snug text-forest-900">
              {item.dishName}
            </span>
            <span className="flex h-7 min-w-[28px] shrink-0 items-center justify-center rounded-lg bg-forest-800 px-2 text-sm font-bold tabular-nums text-cream-50">
              ×{item.quantity}
            </span>
          </li>
        ))}
      </ul>

      {order.notes && (
        <div className="mx-4 mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
          Note: {order.notes}
        </div>
      )}

      {onAction && actionLabel && (
        <div className="border-t border-cream-200 p-3">
          <button disabled={busy} onClick={onAction} className={actionClass}>
            {actionIcon}
            {busy ? 'Updating…' : actionLabel}
          </button>
        </div>
      )}

      {ready && (
        <div className="border-t border-forest-200 bg-forest-50 px-4 py-2.5 text-center text-xs font-semibold text-forest-800">
          ✓ Ready — Staff notified to serve
        </div>
      )}
    </article>
  );
}
