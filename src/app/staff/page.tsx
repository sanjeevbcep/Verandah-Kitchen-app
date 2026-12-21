'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ChefHat,
  ClipboardList,
  Clock,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Users,
  X,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { LiveIndicator, StatusBadge } from '@/components/StatusBadge';
import { QrModal } from '@/components/QrModal';
import { StaffLoginCard } from '@/components/StaffLoginCard';
import { ToastContainer, type ToastMessage } from '@/components/Toast';
import { useRealtime } from '@/hooks/useRealtime';
import {
  formatCurrency,
  formatDateTime,
  formatElapsed,
  formatTime,
} from '@/lib/format';
import type { BillDTO, OrderDTO, TableDTO } from '@/lib/types';

type StaffTab = 'orders' | 'tables' | 'bills' | 'qr';

interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: 'WAITER' | 'KITCHEN' | 'ADMIN';
}

export default function StaffDashboardPage() {
  const [staff, setStaff] = useState<StaffUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [tab, setTab] = useState<StaffTab>('orders');
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [tables, setTables] = useState<TableDTO[]>([]);
  const [bills, setBills] = useState<BillDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const [qrTable, setQrTable] = useState<TableDTO | null>(null);
  const [selectedBill, setSelectedBill] = useState<BillDTO | null>(null);
  const [rejectModalOrder, setRejectModalOrder] = useState<OrderDTO | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [closeWarning, setCloseWarning] = useState<{
    sessionId: string;
    tableNumber: number;
    message: string;
    emptySession?: boolean;
  } | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const addToast = useCallback((kind: ToastMessage['kind'], text: string) => {
    setToasts((prev) => [...prev.slice(-3), { id: Date.now() + Math.random(), kind, text }]);
  }, []);
  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const checkAuth = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      const json = await res.json();
      if (json.staff && (json.staff.role === 'WAITER' || json.staff.role === 'ADMIN')) {
        setStaff(json.staff);
      } else {
        setStaff(null);
      }
    } finally {
      setAuthChecked(true);
    }
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [ordRes, tblRes, billRes] = await Promise.all([
        fetch('/api/orders?scope=staff-active', { cache: 'no-store' }),
        fetch('/api/tables', { cache: 'no-store' }),
        fetch('/api/bills', { cache: 'no-store' }),
      ]);
      if (ordRes.ok) {
        const j = await ordRes.json();
        setOrders(j.orders || []);
      }
      if (tblRes.ok) {
        const j = await tblRes.json();
        setTables(j.tables || []);
      }
      if (billRes.ok) {
        const j = await billRes.json();
        setBills(j.bills || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (staff) loadAll();
  }, [staff, loadAll]);

  const { connected } = useRealtime(staff ? ['staff'] : [], (event) => {
    if (event.type === 'ORDER_CREATED') {
      addToast(
        'info',
        `New order #${String(event.payload?.orderNumber || '')} at Table ${String(
          event.payload?.tableNumber || ''
        )}`
      );
    } else if (event.type === 'ORDER_UPDATED' && event.payload?.status === 'READY') {
      addToast(
        'success',
        `Table ${String(event.payload?.tableNumber || '')} order #${String(
          event.payload?.orderNumber || ''
        )} is READY to serve!`
      );
    }
    loadAll();
  });

  const handleOrderStatus = async (
    orderId: string,
    status: 'CONFIRMED' | 'REJECTED' | 'SERVED',
    reason?: string
  ) => {
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, rejectionReason: reason }),
      });
      const json = await res.json();
      if (!res.ok) {
        addToast('error', json.error || 'Status update failed');
        return;
      }
      addToast(
        status === 'REJECTED' ? 'info' : 'success',
        `Order #${json.order.orderNumber} marked ${status.toLowerCase()}.`
      );
      setRejectModalOrder(null);
      setRejectReason('');
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleCloseTable = async (sessionId: string, tableNumber: number, allowEmpty = false) => {
    setBusyId(sessionId);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ allowEmpty }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCloseWarning({
          sessionId,
          tableNumber,
          message: json.error || 'Could not close table',
          emptySession: Boolean(json.emptySession),
        });
        return;
      }
      setCloseWarning(null);
      setSelectedBill(json.bill);
      setTab('bills');
      addToast(
        'success',
        `Table ${tableNumber} closed! Bill ${json.bill.billNumber} generated.`
      );
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkPaid = async (billId: string, method: 'CASH' | 'CARD' | 'UPI') => {
    setBusyId(billId);
    try {
      const res = await fetch(`/api/bills/${billId}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method }),
      });
      const json = await res.json();
      if (!res.ok) {
        addToast('error', json.error || 'Could not record payment');
        return;
      }
      setSelectedBill(json.bill);
      addToast('success', `Payment recorded (${method}) for ${json.bill.billNumber}`);
      await loadAll();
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
        Loading Staff Dashboard…
      </div>
    );
  }

  if (!staff) {
    return (
      <StaffLoginCard
        title="Waiter & Staff Dashboard"
        subtitle="Confirm incoming orders, serve dishes, manage tables & close bills."
        defaultEmail="waiter@verandah.local"
        defaultPassword="staff123"
        roleHint="Waiter / Staff"
        onSuccess={checkAuth}
      />
    );
  }

  const pendingOrders = orders.filter((o) => o.status === 'PENDING');
  const readyOrders = orders.filter((o) => o.status === 'READY');
  const inKitchenOrders = orders.filter(
    (o) => o.status === 'CONFIRMED' || o.status === 'PREPARING'
  );
  const activeTables = tables.filter((t) => t.status === 'ACTIVE');

  return (
    <div className="min-h-screen bg-cream-100 pb-12">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-forest-800 bg-forest-800 text-cream-50">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/">
              <BrandMark size="sm" />
            </Link>
            <div>
              <h1 className="font-serif text-lg font-semibold leading-tight">
                Floor Staff Dashboard
              </h1>
              <p className="text-[11px] text-forest-200">
                {staff.name} · {staff.role}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LiveIndicator connected={connected} />
            <button
              onClick={loadAll}
              className="rounded-xl border border-forest-600 bg-forest-700 p-2 text-cream-50 hover:bg-forest-600"
              title="Refresh"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <Link
              href="/kitchen"
              className="hidden items-center gap-1.5 rounded-xl border border-forest-600 bg-forest-700 px-3 py-1.5 text-xs font-medium hover:bg-forest-600 sm:inline-flex"
            >
              <ChefHat className="h-3.5 w-3.5" />
              Kitchen
            </Link>
            {staff.role === 'ADMIN' && (
              <Link
                href="/admin"
                className="hidden items-center gap-1.5 rounded-xl border border-brass-400/50 bg-brass-500/20 px-3 py-1.5 text-xs font-medium text-brass-200 hover:bg-brass-500/30 sm:inline-flex"
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                Admin
              </Link>
            )}
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-xl border border-forest-600 px-3 py-1.5 text-xs font-medium hover:bg-forest-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="border-t border-forest-700 bg-forest-900/40">
          <div className="no-scrollbar mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6">
            {[
              { id: 'orders' as const, label: 'Incoming Orders', icon: ClipboardList, count: pendingOrders.length + readyOrders.length },
              { id: 'tables' as const, label: 'Active Tables', icon: Users, count: activeTables.length },
              { id: 'bills' as const, label: 'Closed Table Bills', icon: Receipt, count: bills.length },
              { id: 'qr' as const, label: 'Table QR Codes', icon: QrCode, count: 0 },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`relative inline-flex shrink-0 items-center gap-2 px-4 py-3 text-xs font-semibold transition ${
                  tab === item.id
                    ? 'text-brass-200'
                    : 'text-forest-200 hover:text-cream-50'
                }`}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
                {item.count > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      tab === item.id
                        ? 'bg-brass-400 text-forest-900'
                        : 'bg-forest-700 text-cream-50'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
                {tab === item.id && (
                  <span className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-brass-400" />
                )}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {/* Quick KPI Strip */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Pending Confirmation', value: pendingOrders.length, tone: 'text-amber-700 bg-amber-50 border-amber-200' },
            { label: 'Ready to Serve', value: readyOrders.length, tone: 'text-forest-800 bg-forest-50 border-forest-200' },
            { label: 'In Kitchen', value: inKitchenOrders.length, tone: 'text-sky-800 bg-sky-50 border-sky-200' },
            { label: 'Active Tables', value: `${activeTables.length} / ${tables.length}`, tone: 'text-forest-900 bg-cream-50 border-cream-300' },
          ].map((kpi) => (
            <div key={kpi.label} className={`rounded-2xl border p-4 shadow-soft ${kpi.tone}`}>
              <p className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
                {kpi.label}
              </p>
              <p className="mt-1 font-serif text-2xl font-bold tabular-nums">{kpi.value}</p>
            </div>
          ))}
        </div>

        {loading ? (
          <div className="card p-10 text-center text-sm text-stone-500">Loading floor data…</div>
        ) : (
          <>
            {/* LIVE ORDERS TAB */}
            {tab === 'orders' && (
              <div className="space-y-8">
                {/* Pending Confirmation */}
                <section>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-serif text-xl font-semibold text-forest-900">
                      Needs Confirmation ({pendingOrders.length})
                    </h2>
                    <span className="text-xs text-stone-500">
                      Confirm to send directly to Kitchen Display
                    </span>
                  </div>
                  {pendingOrders.length === 0 ? (
                    <div className="card py-8 text-center text-sm text-stone-500">
                      All caught up — no pending orders right now.
                    </div>
                  ) : (
                    <div className="grid gap-4 md:grid-cols-2">
                      {pendingOrders.map((ord) => (
                        <OrderCard
                          key={ord.id}
                          order={ord}
                          busy={busyId === ord.id}
                          actions={
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                disabled={busyId === ord.id}
                                onClick={() => handleOrderStatus(ord.id, 'CONFIRMED')}
                                className="btn-primary py-2.5 text-xs"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                Confirm Order
                              </button>
                              <button
                                disabled={busyId === ord.id}
                                onClick={() => {
                                  setRejectModalOrder(ord);
                                  setRejectReason('');
                                }}
                                className="btn-danger py-2.5 text-xs"
                              >
                                <XCircle className="h-4 w-4" />
                                Reject Order
                              </button>
                            </div>
                          }
                        />
                      ))}
                    </div>
                  )}
                </section>

                {/* Ready to Serve */}
                <section>
                  <h2 className="mb-3 font-serif text-xl font-semibold text-forest-900">
                    Ready to Serve ({readyOrders.length})
                  </h2>
                  {readyOrders.length === 0 ? (
                    <div className="card py-6 text-center text-sm text-stone-500">
                      No dishes waiting at the pass.
                    </div>
                  ) : (
                    <div className="grid gap-4 md:grid-cols-2">
                      {readyOrders.map((ord) => (
                        <OrderCard
                          key={ord.id}
                          order={ord}
                          busy={busyId === ord.id}
                          actions={
                            <button
                              disabled={busyId === ord.id}
                              onClick={() => handleOrderStatus(ord.id, 'SERVED')}
                              className="btn-primary w-full py-2.5 text-xs"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              Mark Served
                            </button>
                          }
                        />
                      ))}
                    </div>
                  )}
                </section>

                {/* Currently In Kitchen */}
                <section>
                  <h2 className="mb-3 font-serif text-xl font-semibold text-forest-900">
                    Preparing in Kitchen ({inKitchenOrders.length})
                  </h2>
                  {inKitchenOrders.length === 0 ? (
                    <div className="card py-6 text-center text-sm text-stone-500">
                      Kitchen queue is currently clear.
                    </div>
                  ) : (
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {inKitchenOrders.map((ord) => (
                        <OrderCard key={ord.id} order={ord} compact />
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* ACTIVE TABLES TAB */}
            {tab === 'tables' && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {tables.map((t) => {
                  const s = t.activeSession;
                  const isActive = t.status === 'ACTIVE' && s;
                  return (
                    <div
                      key={t.id}
                      className={`card flex flex-col justify-between p-4 ${
                        isActive ? 'border-forest-500 bg-forest-50/40 shadow-card' : ''
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-serif text-lg font-semibold text-forest-900">
                              {t.label}
                            </h3>
                            <p className="text-[11px] text-stone-500">
                              {t.section} · {t.capacity} seats
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                              isActive
                                ? 'bg-forest-700 text-cream-50'
                                : 'bg-cream-200 text-stone-600'
                            }`}
                          >
                            {t.status}
                          </span>
                        </div>

                        {isActive ? (
                          <div className="mt-4 space-y-2 rounded-xl border border-cream-300 bg-white p-3 text-xs">
                            <div className="flex justify-between">
                              <span className="text-stone-500">Host</span>
                              <span className="font-semibold text-forest-900">{s.hostName}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-stone-500">Table Code</span>
                              <span className="font-mono font-bold tracking-widest text-brass-600">
                                {s.joinCode}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-stone-500">Diners</span>
                              <span className="font-semibold tabular-nums">{s.dinerCount}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-stone-500">Running Total</span>
                              <span className="font-bold tabular-nums text-forest-900">
                                {formatCurrency(s.runningTotal)}
                              </span>
                            </div>
                            <div className="flex justify-between border-t border-cream-200 pt-2">
                              <span className="text-stone-500">Open Orders</span>
                              <span
                                className={`font-semibold tabular-nums ${
                                  s.outstandingOrderCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                                }`}
                              >
                                {s.outstandingOrderCount}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <p className="mt-6 text-center text-xs text-stone-400">
                            Ready for next group
                          </p>
                        )}
                      </div>

                      <div className="mt-4 flex gap-2">
                        <button
                          onClick={() => setQrTable(t)}
                          className="btn-secondary px-3 py-2 text-xs"
                          title="Show QR Code"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                        </button>
                        {isActive ? (
                          <button
                            disabled={busyId === s.id}
                            onClick={() => handleCloseTable(s.id, t.tableNumber)}
                            className="btn-primary flex-1 py-2 text-xs"
                          >
                            Close Table
                          </button>
                        ) : (
                          <Link
                            href={`/t/${t.tableNumber}`}
                            target="_blank"
                            className="btn-secondary flex-1 py-2 text-xs"
                          >
                            Open Menu
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* CLOSED TABLE BILLS TAB */}
            {tab === 'bills' && (
              <div className="grid gap-6 lg:grid-cols-5">
                <div className="space-y-3 lg:col-span-2">
                  <h2 className="font-serif text-xl font-semibold text-forest-900">
                    Closed Table Bills ({bills.length})
                  </h2>
                  {bills.length === 0 ? (
                    <div className="card p-8 text-center text-sm text-stone-500">
                      Closed table bills will appear here.
                    </div>
                  ) : (
                    bills.map((bill) => {
                      const active = selectedBill?.id === bill.id;
                      return (
                        <button
                          key={bill.id}
                          onClick={() => setSelectedBill(bill)}
                          className={`card flex w-full items-center justify-between p-4 text-left transition ${
                            active
                              ? 'border-forest-700 bg-forest-50 shadow-card'
                              : 'hover:border-forest-300'
                          }`}
                        >
                          <div>
                            <p className="font-serif text-base font-semibold text-forest-900">
                              {bill.billNumber} · Table {bill.tableNumber}
                            </p>
                            <p className="text-xs text-stone-500">
                              {bill.hostName} · {formatDateTime(bill.closedAt)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-serif text-base font-bold tabular-nums text-forest-900">
                              {formatCurrency(bill.totalAmount)}
                            </p>
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                bill.status === 'PAID'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {bill.status}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="lg:col-span-3">
                  {selectedBill ? (
                    <div className="card overflow-hidden p-6 shadow-card">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-cream-300 pb-4">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brass-600">
                            Final Itemized Bill
                          </p>
                          <h3 className="mt-0.5 font-serif text-2xl font-semibold text-forest-900">
                            {selectedBill.billNumber} · Table {selectedBill.tableNumber}
                          </h3>
                          <p className="text-xs text-stone-500">
                            Host: {selectedBill.hostName} · Closed {formatDateTime(selectedBill.closedAt)}
                            {selectedBill.closedByName ? ` by ${selectedBill.closedByName}` : ''}
                          </p>
                        </div>
                        <button
                          onClick={() => window.print()}
                          className="btn-secondary px-3 py-2 text-xs"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Print Bill
                        </button>
                      </div>

                      <div className="mt-4 overflow-x-auto rounded-xl border border-cream-300">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-cream-200/70 text-[11px] font-semibold uppercase tracking-wider text-forest-800">
                            <tr>
                              <th className="px-4 py-2.5">Dish Name</th>
                              <th className="px-2 py-2.5 text-center">Qty</th>
                              <th className="px-3 py-2.5 text-right">Unit Price</th>
                              <th className="px-4 py-2.5 text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-cream-200">
                            {(selectedBill.items ?? []).map((item, idx) => (
                              <tr key={idx}>
                                <td className="px-4 py-2.5">
                                  <p className="font-medium text-forest-900">{item.dishName}</p>
                                  <p className="text-[11px] text-stone-500">
                                    #{item.orderNumber} · {item.dinerName}
                                  </p>
                                </td>
                                <td className="px-2 py-2.5 text-center tabular-nums">{item.quantity}</td>
                                <td className="px-3 py-2.5 text-right tabular-nums text-stone-600">
                                  {formatCurrency(item.unitPrice)}
                                </td>
                                <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-forest-900">
                                  {formatCurrency(item.lineTotal)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="mt-4 space-y-2 text-sm">
                        <div className="flex justify-between text-stone-600">
                          <span>Subtotal ({selectedBill.itemCount} items)</span>
                          <span className="tabular-nums">{formatCurrency(selectedBill.subtotal)}</span>
                        </div>
                        <div className="flex justify-between text-stone-600">
                          <span>CGST ({selectedBill.cgstRate}%)</span>
                          <span className="tabular-nums">{formatCurrency(selectedBill.cgstAmount)}</span>
                        </div>
                        <div className="flex justify-between text-stone-600">
                          <span>SGST ({selectedBill.sgstRate}%)</span>
                          <span className="tabular-nums">{formatCurrency(selectedBill.sgstAmount)}</span>
                        </div>
                        {selectedBill.serviceChargeAmount > 0 && (
                          <div className="flex justify-between text-stone-600">
                            <span>Service Charge ({selectedBill.serviceChargeRate}%)</span>
                            <span className="tabular-nums">
                              {formatCurrency(selectedBill.serviceChargeAmount)}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between border-t-2 border-forest-700 pt-3 font-serif text-xl font-bold text-forest-900">
                          <span>Grand Total</span>
                          <span className="tabular-nums">{formatCurrency(selectedBill.totalAmount)}</span>
                        </div>
                      </div>

                      {selectedBill.status !== 'PAID' ? (
                        <div className="no-print mt-5 rounded-xl border border-brass-200 bg-brass-100/60 p-4">
                          <p className="mb-2.5 text-xs font-semibold text-forest-900">
                            <CreditCard className="mr-1.5 inline h-4 w-4 text-brass-600" />
                            Record Payment to Mark Paid
                          </p>
                          <div className="grid grid-cols-3 gap-2">
                            {(['UPI', 'CARD', 'CASH'] as const).map((m) => (
                              <button
                                key={m}
                                disabled={busyId === selectedBill.id}
                                onClick={() => handleMarkPaid(selectedBill.id, m)}
                                className="btn-primary py-2 text-xs"
                              >
                                Paid via {m}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
                          ✓ Paid in full
                          {selectedBill.payments?.[0]
                            ? ` via ${selectedBill.payments[0].method} (${selectedBill.payments[0].reference})`
                            : ''}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="card flex h-64 items-center justify-center text-sm text-stone-400">
                      Select a closed bill to view its itemized details.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* QR CODES TAB */}
            {tab === 'qr' && (
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-serif text-xl font-semibold text-forest-900">
                    Table QR Codes ({tables.length})
                  </h2>
                  <p className="text-xs text-stone-500">Click any table to download or print its QR standee.</p>
                </div>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-5">
                  {tables.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setQrTable(t)}
                      className="card flex flex-col items-center p-4 text-center transition hover:border-forest-500 hover:shadow-card"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/tables/${t.tableNumber}/qr?format=svg`}
                        alt={`QR for ${t.label}`}
                        className="h-28 w-28 rounded-lg border border-cream-200 bg-white p-1"
                      />
                      <p className="mt-2 font-serif text-base font-semibold text-forest-900">
                        {t.label}
                      </p>
                      <p className="text-[11px] text-stone-500">{t.section}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Reject Reason Modal */}
      {rejectModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-forest-900/50 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-sm p-6 shadow-elevated">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-semibold text-forest-900">
                Reject Order #{rejectModalOrder.orderNumber}
              </h3>
              <button onClick={() => setRejectModalOrder(null)} className="text-stone-400 hover:text-forest-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-stone-500">
              Rejected orders are excluded from the final bill and will notify Table{' '}
              {rejectModalOrder.tableNumber}.
            </p>
            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason (e.g., dish sold out)"
              className="input-field mt-4"
            />
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => setRejectModalOrder(null)}
                className="btn-secondary flex-1 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                disabled={busyId === rejectModalOrder.id}
                onClick={() =>
                  handleOrderStatus(rejectModalOrder.id, 'REJECTED', rejectReason)
                }
                className="btn-danger flex-1 py-2 text-xs"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Close Table Warning Modal */}
      {closeWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-forest-900/50 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-sm p-6 shadow-elevated">
            <div className="flex items-center gap-2 text-amber-700">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h3 className="font-serif text-lg font-semibold">
                Table {closeWarning.tableNumber} Notice
              </h3>
            </div>
            <p className="mt-2 text-sm text-stone-700">{closeWarning.message}</p>
            <div className="mt-5 flex gap-2">
              <button
                onClick={() => setCloseWarning(null)}
                className="btn-secondary flex-1 py-2 text-xs"
              >
                Okay
              </button>
              {closeWarning.emptySession && (
                <button
                  onClick={() =>
                    handleCloseTable(closeWarning.sessionId, closeWarning.tableNumber, true)
                  }
                  className="btn-primary flex-1 py-2 text-xs"
                >
                  Close Empty Table
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {qrTable && (
        <QrModal
          tableNumber={qrTable.tableNumber}
          label={qrTable.label}
          onClose={() => setQrTable(null)}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

function OrderCard({
  order,
  actions,
  busy = false,
  compact = false,
}: {
  order: OrderDTO;
  actions?: React.ReactNode;
  busy?: boolean;
  compact?: boolean;
}) {
  return (
    <article
      className={`card flex flex-col justify-between overflow-hidden ${
        order.status === 'PENDING'
          ? 'border-amber-300 shadow-card'
          : order.status === 'READY'
          ? 'border-forest-500 shadow-card'
          : ''
      } ${busy ? 'opacity-70' : ''}`}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream-200 bg-cream-200/50 px-4 py-3">
          <div>
            <span className="rounded-lg bg-forest-800 px-2.5 py-1 font-serif text-sm font-semibold text-cream-50">
              {order.tableLabel}
            </span>
            <span className="ml-2 text-xs font-semibold text-forest-900">
              #{order.orderNumber}
            </span>
            <span className="ml-2 text-xs text-stone-500">{order.customerName}</span>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={order.status} compact={compact} />
          </div>
        </div>

        <div className="p-4">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-cream-200 text-[10px] uppercase tracking-wider text-stone-500">
              <tr>
                <th className="pb-1.5">Dish</th>
                <th className="pb-1.5 text-center">Qty</th>
                <th className="pb-1.5 text-right">Rate</th>
                <th className="pb-1.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-100">
              {order.items.map((item) => (
                <tr key={item.id}>
                  <td className="py-1.5 font-medium text-forest-900">{item.dishName}</td>
                  <td className="py-1.5 text-center font-bold tabular-nums">{item.quantity}</td>
                  <td className="py-1.5 text-right tabular-nums text-stone-500">
                    {formatCurrency(item.unitPrice)}
                  </td>
                  <td className="py-1.5 text-right font-semibold tabular-nums text-forest-900">
                    {formatCurrency(item.quantity * item.unitPrice)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {order.notes && (
            <p className="mt-2.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
              Note: {order.notes}
            </p>
          )}

          <div className="mt-3 flex items-center justify-between border-t border-cream-200 pt-2.5 text-xs">
            <span className="inline-flex items-center gap-1 text-stone-500">
              <Clock className="h-3 w-3" />
              {formatTime(order.createdAt)} · {formatElapsed(order.createdAt)}
            </span>
            <span className="font-serif text-base font-bold tabular-nums text-forest-900">
              {formatCurrency(order.totalAmount)}
            </span>
          </div>
        </div>
      </div>

      {actions && <div className="border-t border-cream-200 bg-cream-50 px-4 py-3">{actions}</div>}
    </article>
  );
}
