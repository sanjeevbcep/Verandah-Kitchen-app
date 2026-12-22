'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  KeyRound,
  Minus,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  UserPlus,
  Users,
  UtensilsCrossed,
  X,
  Flame,
} from 'lucide-react';
import { BrandMark, VegIndicator } from '@/components/BrandMark';
import { LiveIndicator, StatusBadge } from '@/components/StatusBadge';
import { ToastContainer, type ToastMessage } from '@/components/Toast';
import { TableOrdersTable } from './TableOrdersTable';
import { useRealtime } from '@/hooks/useRealtime';
import { formatCurrency, formatDateTime, formatTime } from '@/lib/format';
import type {
  BillDTO,
  CartItemDTO,
  MenuCategoryDTO,
  OrderDTO,
  RestaurantDTO,
  SavedDinerIdentity,
  SessionMemberDTO,
} from '@/lib/types';

const TOKEN_STORAGE_KEY = 'verandah_customer_token';
const SAVED_DINERS_KEY = 'verandah_saved_diners';
const LAST_SESSION_PREFIX = 'verandah_last_session_t';

interface TableStatePayload {
  restaurant: RestaurantDTO;
  table: {
    id: string;
    tableNumber: number;
    label: string;
    capacity: number;
    section: string;
    status: 'AVAILABLE' | 'ACTIVE';
  };
  customer: { id: string; phone: string; name: string } | null;
  activeSession: {
    id: string;
    status: 'ACTIVE' | 'CLOSED';
    startedAt: string;
    hostName: string;
    dinerCount: number;
    isMember: boolean;
    memberRole: 'HOST' | 'MEMBER' | null;
    joinCode: string | null;
    members: SessionMemberDTO[];
    orders: OrderDTO[];
  } | null;
  cartItems: CartItemDTO[];
  lastClosedBill: BillDTO | null;
}

type ActiveTab = 'menu' | 'cart' | 'orders' | 'bill';

export function CustomerApp({ tableNumber }: { tableNumber: number }) {
  const [token, setToken] = useState<string | null>(null);
  const [savedDiners, setSavedDiners] = useState<SavedDinerIdentity[]>([]);
  const [tokenReady, setTokenReady] = useState(false);

  const [state, setState] = useState<TableStatePayload | null>(null);
  const [categories, setCategories] = useState<MenuCategoryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Navigation tab inside active session
  const [tab, setTab] = useState<ActiveTab>('menu');

  // Menu filters
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [vegOnly, setVegOnly] = useState(false);
  const [search, setSearch] = useState('');

  // Login & OTP wizard state
  const [loginStep, setLoginStep] = useState<'phone' | 'otp'>('phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  // Join table code state
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [guestNameInput, setGuestNameInput] = useState('');
  const [useHostOtpLogin, setUseHostOtpLogin] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinBusy, setJoinBusy] = useState(false);

  // Cart & order submission state
  const [cartNote, setCartNote] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  // Switch diner modal
  const [switchModalOpen, setSwitchModalOpen] = useState(false);
  const [addingNewDiner, setAddingNewDiner] = useState(false);
  const [dismissedClosedBillId, setDismissedClosedBillId] = useState<string | null>(null);

  // Copy feedback
  const [copiedCode, setCopiedCode] = useState(false);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const addToast = useCallback((kind: ToastMessage['kind'], text: string) => {
    setToasts((prev) => [...prev.slice(-3), { id: Date.now() + Math.random(), kind, text }]);
  }, []);
  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load saved token (per-tab sessionStorage so two tabs in the same browser can be two diners!)
  useEffect(() => {
    try {
      const t = window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
      if (t) setToken(t);
      const rawList = window.localStorage.getItem(SAVED_DINERS_KEY);
      if (rawList) {
        const parsed = JSON.parse(rawList) as SavedDinerIdentity[];
        if (Array.isArray(parsed)) {
          // Drop any stale phone-free guest entries from older sessions
          const clean = parsed.filter(
            (d) => d.phone && !d.phone.startsWith('guest-') && !d.phone.startsWith('deleted-')
          );
          setSavedDiners(clean);
          if (clean.length !== parsed.length) {
            window.localStorage.setItem(SAVED_DINERS_KEY, JSON.stringify(clean));
          }
        }
      }
    } catch {
      // ignore storage restrictions
    } finally {
      setTokenReady(true);
    }
  }, []);

  const persistIdentity = useCallback((identity: SavedDinerIdentity) => {
    setToken(identity.token);
    try {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, identity.token);
    } catch {
      // ignore
    }
    // Only cache OTP-verified diners in localStorage; keep phone-free guests scoped to this tab only
    if (identity.phone.startsWith('guest-') || identity.phone.startsWith('deleted-')) {
      return;
    }
    setSavedDiners((prev) => {
      const next = [identity, ...prev.filter((d) => d.customerId !== identity.customerId)].slice(0, 6);
      try {
        window.localStorage.setItem(SAVED_DINERS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const apiFetch = useCallback(
    async (url: string, init?: RequestInit, overrideToken?: string | null) => {
      const activeToken = overrideToken !== undefined ? overrideToken : token;
      const headers = new Headers(init?.headers || {});
      if (init?.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      if (activeToken) {
        headers.set('x-customer-token', activeToken);
      }
      return fetch(url, { ...init, headers, cache: 'no-store' });
    },
    [token]
  );

  const loadData = useCallback(
    async (overrideToken?: string | null) => {
      try {
        let lastSessionParam = '';
        try {
          const sid = window.sessionStorage.getItem(`${LAST_SESSION_PREFIX}${tableNumber}`);
          if (sid) lastSessionParam = `?sessionId=${encodeURIComponent(sid)}`;
        } catch {
          // ignore
        }

        const [tableRes, menuRes] = await Promise.all([
          apiFetch(`/api/tables/${tableNumber}${lastSessionParam}`, undefined, overrideToken),
          fetch('/api/menu', { cache: 'no-store' }),
        ]);

        const tableJson = await tableRes.json();
        const menuJson = await menuRes.json();

        if (!tableRes.ok) {
          setError(tableJson.error || 'Could not load table');
          return;
        }
        setError(null);
        setState(tableJson as TableStatePayload);
        if (menuRes.ok) setCategories(menuJson.categories || []);

        if (tableJson.activeSession?.isMember && tableJson.activeSession?.id) {
          try {
            window.sessionStorage.setItem(
              `${LAST_SESSION_PREFIX}${tableNumber}`,
              tableJson.activeSession.id
            );
          } catch {
            // ignore
          }
        }
      } catch {
        setError('Unable to reach restaurant server');
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, tableNumber]
  );

  useEffect(() => {
    if (!tokenReady) return;
    loadData();
  }, [tokenReady, token, loadData]);

  // Real-time WebSocket subscriptions
  const wsChannels = useMemo(() => {
    const ch = [`table:${tableNumber}`];
    if (state?.activeSession?.id) {
      ch.push(`session:${state.activeSession.id}`);
    }
    return ch;
  }, [tableNumber, state?.activeSession?.id]);

  const { connected } = useRealtime(wsChannels, (event) => {
    if (event.type === 'TABLE_CLOSED') {
      addToast('info', 'Your table has been closed. Here is your final itemized bill.');
      setTab('bill');
    } else if (event.type === 'ORDER_CONFIRMED') {
      addToast('success', 'Your order was confirmed and sent to the kitchen!');
    } else if (event.type === 'ORDER_UPDATED') {
      const st = String(event.payload?.status || '');
      if (st === 'PREPARING') addToast('info', 'The kitchen has started preparing your order.');
      if (st === 'READY') addToast('success', 'Your dishes are ready and on the way!');
      if (st === 'SERVED') addToast('success', 'Order served — enjoy your meal!');
      if (st === 'REJECTED') addToast('error', 'An order was declined by staff. Check Table Orders.');
    } else if (event.type === 'MEMBER_JOINED') {
      addToast('info', `${String(event.payload?.name || 'A guest')} joined your table!`);
    }
    loadData();
  });

  // Start session helper (called automatically after OTP login when table is AVAILABLE)
  const startTableSession = useCallback(
    async (overrideToken?: string | null) => {
      const res = await apiFetch(
        '/api/sessions/start',
        { method: 'POST', body: JSON.stringify({ tableNumber }) },
        overrideToken
      );
      const json = await res.json();
      if (res.ok) {
        addToast('success', `You are the Table Host! Share code ${json.session.joinCode}`);
        await loadData(overrideToken);
        return true;
      }
      if (res.status === 409) {
        await loadData(overrideToken);
        return false;
      }
      addToast('error', json.error || 'Could not start session');
      return false;
    },
    [apiFetch, tableNumber, loadData, addToast]
  );

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phoneInput }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.retryAfter) setResendCooldown(Number(json.retryAfter));
        setAuthError(json.error || 'Could not send OTP');
        return;
      }
      if (json.existingName && !nameInput) {
        setNameInput(json.existingName);
      }
      setOtpInput('');
      setLoginStep('otp');
      setResendCooldown(Number(json.cooldownSeconds || 60));
      addToast('success', `OTP sent via SMS to +91 ${phoneInput}`);
    } catch {
      setAuthError('Network error sending OTP');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phoneInput,
          otp: otpInput,
          name: nameInput.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAuthError(json.error || 'Invalid OTP');
        return;
      }

      const identity: SavedDinerIdentity = {
        customerId: json.customer.id,
        phone: json.customer.phone,
        name: json.customer.name,
        token: json.token,
      };
      persistIdentity(identity);
      setAddingNewDiner(false);
      setSwitchModalOpen(false);
      setDismissedClosedBillId(null);
      setLoginStep('phone');
      setPhoneInput('');
      setOtpInput('');
      setNameInput('');

      // Refresh state with the new token first
      const checkRes = await apiFetch(`/api/tables/${tableNumber}`, undefined, json.token);
      const checkJson = (await checkRes.json()) as TableStatePayload;
      setState(checkJson);

      if (!checkJson.activeSession) {
        await startTableSession(json.token);
      } else if (checkJson.activeSession.isMember) {
        addToast('success', `Welcome back, ${identity.name}!`);
      } else {
        addToast('info', `Signed in as ${identity.name}. Enter the 4-digit table code.`);
      }
    } catch {
      setAuthError('Network error verifying OTP');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleJoinAsGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinBusy(true);
    setJoinError(null);
    try {
      const res = await fetch('/api/sessions/join-guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableNumber,
          name: guestNameInput.trim(),
          joinCode: joinCodeInput.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.requiresHostLogin) {
          setUseHostOtpLogin(true);
        }
        setJoinError(json.error || 'Could not join table');
        return;
      }

      const identity: SavedDinerIdentity = {
        customerId: json.customer.id,
        phone: json.customer.phone,
        name: json.customer.name,
        token: json.token,
      };
      persistIdentity(identity);
      setAddingNewDiner(false);
      setSwitchModalOpen(false);
      setDismissedClosedBillId(null);
      setGuestNameInput('');
      setJoinCodeInput('');
      setUseHostOtpLogin(false);
      addToast('success', `Welcome ${identity.name}! Joined ${state?.table.label ?? `Table ${tableNumber}`}.`);
      await loadData(json.token);
    } catch {
      setJoinError('Network error joining table');
    } finally {
      setJoinBusy(false);
    }
  };

  const handleJoinTable = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinBusy(true);
    setJoinError(null);
    try {
      const res = await apiFetch('/api/sessions/join', {
        method: 'POST',
        body: JSON.stringify({ tableNumber, joinCode: joinCodeInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setJoinError(json.error || 'Incorrect code');
        return;
      }
      setJoinCodeInput('');
      addToast('success', `Joined Table ${tableNumber}! You have your own cart.`);
      await loadData();
    } catch {
      setJoinError('Network error joining table');
    } finally {
      setJoinBusy(false);
    }
  };

  const handleUpdateCart = async (menuItemId: string, nextQty: number) => {
    if (!state?.activeSession?.id) return;
    setBusyItemId(menuItemId);
    try {
      const res = await apiFetch('/api/cart', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: state.activeSession.id,
          menuItemId,
          quantity: Math.max(0, nextQty),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        addToast('error', json.error || 'Could not update cart');
        return;
      }
      setState((prev) => (prev ? { ...prev, cartItems: json.items } : prev));
    } catch {
      addToast('error', 'Failed to update cart');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleClearCart = async () => {
    if (!state?.activeSession?.id) return;
    await apiFetch(`/api/cart?sessionId=${state.activeSession.id}`, { method: 'DELETE' });
    setState((prev) => (prev ? { ...prev, cartItems: [] } : prev));
  };

  const handleSubmitOrder = async () => {
    if (!state?.activeSession?.id) return;
    setSubmittingOrder(true);
    try {
      const res = await apiFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: state.activeSession.id,
          notes: cartNote.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        addToast('error', json.error || 'Could not submit order');
        return;
      }
      setCartNote('');
      addToast('success', `Order #${json.order.orderNumber} sent to staff for confirmation!`);
      await loadData();
      setTab('orders');
    } catch {
      addToast('error', 'Network error submitting order');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleSwitchDiner = async (diner: SavedDinerIdentity) => {
    persistIdentity(diner);
    setSwitchModalOpen(false);
    setAddingNewDiner(false);
    addToast('info', `Switched diner to ${diner.name}`);
  };

  const handleSignOutCurrent = useCallback(async (clearSavedCustomerId?: string) => {
    try {
      await fetch('/api/auth/customer/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setToken(null);
    try {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      window.sessionStorage.removeItem(`${LAST_SESSION_PREFIX}${tableNumber}`);
    } catch {
      // ignore
    }
    if (clearSavedCustomerId) {
      setSavedDiners((prev) => {
        const next = prev.filter((d) => d.customerId !== clearSavedCustomerId);
        try {
          window.localStorage.setItem(SAVED_DINERS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
    setState((prev) => (prev ? { ...prev, customer: null, cartItems: [] } : prev));
    setSwitchModalOpen(false);
    setAddingNewDiner(false);
    setLoginStep('phone');
    setUseHostOtpLogin(false);
    setAuthError(null);
    setJoinError(null);
    setOtpInput('');
    setPhoneInput('');
    setJoinCodeInput('');
    setGuestNameInput('');
  }, [tableNumber]);

  const handleDownloadBill = (bill: BillDTO) => {
    const restName = state?.restaurant.name || 'The Verandah Kitchen';
    const curr = state?.restaurant.currencySymbol || '₹';
    const rowsHtml = (bill.items ?? [])
      .map(
        (it) =>
          `<tr>
            <td style="padding:8px;border-bottom:1px solid #e8e0d2">${it.dishName}<br><small style="color:#666">#${it.orderNumber} · ${it.dinerName}</small></td>
            <td style="padding:8px;border-bottom:1px solid #e8e0d2;text-align:center">${it.quantity}</td>
            <td style="padding:8px;border-bottom:1px solid #e8e0d2;text-align:right">${formatCurrency(it.unitPrice, curr)}</td>
            <td style="padding:8px;border-bottom:1px solid #e8e0d2;text-align:right;font-weight:600">${formatCurrency(it.lineTotal, curr)}</td>
          </tr>`
      )
      .join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${bill.billNumber} - Table ${bill.tableNumber}</title></head><body style="font-family:system-ui,sans-serif;max-width:560px;margin:24px auto;padding:20px;color:#1c2420;background:#faf7f2"><div style="background:#fff;border:1px solid #e8e0d2;border-radius:16px;padding:24px"><h1 style="margin:0;color:#1b4332;font-family:Georgia,serif">${restName}</h1><p style="margin:4px 0 16px;color:#666;font-size:13px">${bill.billNumber} · Table ${bill.tableNumber} · ${formatDateTime(bill.closedAt)}</p><table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="background:#f3eee5;text-align:left"><th style="padding:8px">Dish</th><th style="padding:8px;text-align:center">Qty</th><th style="padding:8px;text-align:right">Rate</th><th style="padding:8px;text-align:right">Amount</th></tr></thead><tbody>${rowsHtml}</tbody></table><div style="margin-top:16px;font-size:14px;line-height:1.9"><div style="display:flex;justify-content:space-between"><span>Subtotal (${bill.itemCount} items)</span><span>${formatCurrency(bill.subtotal, curr)}</span></div><div style="display:flex;justify-content:space-between"><span>CGST (${bill.cgstRate}%)</span><span>${formatCurrency(bill.cgstAmount, curr)}</span></div><div style="display:flex;justify-content:space-between"><span>SGST (${bill.sgstRate}%)</span><span>${formatCurrency(bill.sgstAmount, curr)}</span></div><div style="display:flex;justify-content:space-between;border-top:2px solid #1b4332;margin-top:8px;padding-top:8px;font-size:18px;font-weight:700;color:#1b4332"><span>Grand Total</span><span>${formatCurrency(bill.totalAmount, curr)}</span></div></div><p style="margin-top:18px;font-size:12px;color:#1b4332;text-align:center">Thank you for dining with us!</p></div></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bill.billNumber}-table-${bill.tableNumber}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Computed values
  const currency = state?.restaurant.currencySymbol || '₹';
  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of state?.cartItems ?? []) {
      map.set(c.menuItemId, c.quantity);
    }
    return map;
  }, [state?.cartItems]);

  const cartTotal = useMemo(
    () => (state?.cartItems ?? []).reduce((sum, c) => sum + c.lineTotal, 0),
    [state?.cartItems]
  );
  const cartCount = useMemo(
    () => (state?.cartItems ?? []).reduce((sum, c) => sum + c.quantity, 0),
    [state?.cartItems]
  );

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories
      .filter((c) => selectedCategory === 'ALL' || c.id === selectedCategory)
      .map((c) => ({
        ...c,
        items: c.items.filter((item) => {
          if (vegOnly && !item.isVeg) return false;
          if (q && !item.name.toLowerCase().includes(q) && !(item.description || '').toLowerCase().includes(q)) {
            return false;
          }
          return true;
        }),
      }))
      .filter((c) => c.items.length > 0);
  }, [categories, selectedCategory, vegOnly, search]);

  const sessionOrders = state?.activeSession?.orders ?? [];
  const runningSubtotal = useMemo(() => {
    return sessionOrders
      .filter((o) => o.status !== 'REJECTED')
      .reduce(
        (sum, o) => sum + o.items.reduce((s, it) => s + it.unitPrice * it.quantity, 0),
        0
      );
  }, [sessionOrders]);
  const taxRate = state?.restaurant.taxRate ?? 5;
  const cgstRate = Math.round((taxRate / 2) * 100) / 100;
  const sgstRate = Math.round((taxRate - cgstRate) * 100) / 100;

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-cream-100 p-6">
        <BrandMark size="lg" />
        <p className="mt-4 font-serif text-lg text-forest-800">Setting Table {tableNumber}…</p>
      </div>
    );
  }

  if (error || !state) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-cream-100 p-6 text-center">
        <div className="card max-w-sm p-6">
          <h1 className="font-serif text-2xl font-semibold text-forest-900">Unable to Load Table</h1>
          <p className="mt-2 text-sm text-stone-600">{error || 'Table not found.'}</p>
          <Link href="/" className="btn-primary mt-5 w-full">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  // Closed bill view (persists after staff closes the table!)
  const showClosedBill =
    state.customer &&
    !state.activeSession?.isMember &&
    state.lastClosedBill &&
    dismissedClosedBillId !== state.lastClosedBill.id &&
    !addingNewDiner;

  if (showClosedBill && state.lastClosedBill) {
    const bill = state.lastClosedBill;
    return (
      <div className="min-h-screen bg-cream-100 pb-12">
        <header className="sticky top-0 z-20 border-b border-cream-300 bg-cream-100/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-lg items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BrandMark size="sm" />
              <div>
                <p className="font-serif text-sm font-semibold text-forest-900">
                  {state.restaurant.name}
                </p>
                <p className="text-[11px] text-stone-500">Table {tableNumber} · Final Bill</p>
              </div>
            </div>
            <LiveIndicator connected={connected} />
          </div>
        </header>

        <main className="mx-auto max-w-lg px-4 pt-6">
          <div className="card overflow-hidden shadow-card">
            <div className="bg-forest-800 px-6 py-6 text-center text-cream-50">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brass-400 text-forest-900">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <p className="mt-3 text-xs uppercase tracking-[0.2em] text-brass-200">
                Thank you for dining with us
              </p>
              <h1 className="mt-1 font-serif text-2xl font-semibold">Final Itemized Bill</h1>
              <p className="mt-1 text-xs text-forest-100">
                {bill.billNumber} · Table {bill.tableNumber} · {formatDateTime(bill.closedAt)}
              </p>
            </div>

            <div className="p-5">
              <div className="overflow-hidden rounded-xl border border-cream-300">
                <table className="w-full text-left text-sm">
                  <thead className="bg-cream-200/70 text-[11px] font-semibold uppercase tracking-wider text-forest-800">
                    <tr>
                      <th className="px-3 py-2.5">Dish</th>
                      <th className="px-2 py-2.5 text-center">Qty</th>
                      <th className="px-2 py-2.5 text-right">Rate</th>
                      <th className="px-3 py-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cream-200">
                    {(bill.items ?? []).map((item, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-forest-900">{item.dishName}</p>
                          <p className="text-[11px] text-stone-500">#{item.orderNumber} · {item.dinerName}</p>
                        </td>
                        <td className="px-2 py-2.5 text-center tabular-nums">{item.quantity}</td>
                        <td className="px-2 py-2.5 text-right tabular-nums text-stone-600">
                          {formatCurrency(item.unitPrice, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-forest-900">
                          {formatCurrency(item.lineTotal, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {(bill.rejectedCount ?? 0) > 0 && (
                <p className="mt-3 rounded-lg bg-cream-200/60 px-3 py-2 text-xs text-stone-600">
                  {bill.rejectedCount} rejected order(s) were automatically excluded from this bill.
                </p>
              )}

              <div className="mt-4 space-y-2 border-t border-cream-300 pt-4 text-sm">
                <div className="flex justify-between text-stone-600">
                  <span>Subtotal ({bill.itemCount} items)</span>
                  <span className="tabular-nums">{formatCurrency(bill.subtotal, currency)}</span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>CGST ({bill.cgstRate}%)</span>
                  <span className="tabular-nums">{formatCurrency(bill.cgstAmount, currency)}</span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>SGST ({bill.sgstRate}%)</span>
                  <span className="tabular-nums">{formatCurrency(bill.sgstAmount, currency)}</span>
                </div>
                {bill.serviceChargeAmount > 0 && (
                  <div className="flex justify-between text-stone-600">
                    <span>Service Charge ({bill.serviceChargeRate}%)</span>
                    <span className="tabular-nums">
                      {formatCurrency(bill.serviceChargeAmount, currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t-2 border-forest-700 pt-3 font-serif text-lg font-bold text-forest-900">
                  <span>Grand Total</span>
                  <span className="tabular-nums">{formatCurrency(bill.totalAmount, currency)}</span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                <span>Bill Status</span>
                <span className="uppercase tracking-wide">
                  {bill.status === 'PAID' ? 'Paid ✓' : 'Awaiting Payment'}
                </span>
              </div>

              <div className="mt-5 flex flex-col gap-2">
                <button
                  onClick={() => handleDownloadBill(bill)}
                  className="btn-secondary w-full"
                >
                  Download Bill
                </button>
                <button
                  onClick={() => window.print()}
                  className="btn-secondary w-full"
                >
                  Print / Save PDF
                </button>
                <button
                  onClick={() => {
                    setDismissedClosedBillId(bill.id);
                    // Log out completely (clear HTTP-only cookie + sessionStorage + saved token)
                    // so starting a fresh session ALWAYS requires a new Phone + OTP login
                    handleSignOutCurrent(state.customer?.id);
                  }}
                  className="btn-primary w-full"
                >
                  Done &amp; Sign Out
                </button>
              </div>
            </div>
          </div>
        </main>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  // Login Screen:
  // - Table ACTIVE  -> default to instant Name + 4-digit Host code (NO OTP / ₹0 SMS cost!)
  // - Table AVAILABLE -> Host signs in with Phone + real SMS OTP
  if (!state.customer || addingNewDiner) {
    const showGuestJoin = state.table.status === 'ACTIVE' && !useHostOtpLogin;
    return (
      <div className="flex min-h-screen flex-col bg-cream-100">
        <header className="border-b border-cream-300 bg-cream-100 px-4 py-3.5">
          <div className="mx-auto flex max-w-md items-center justify-between">
            <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-forest-700">
              <ArrowLeft className="h-3.5 w-3.5" />
              Hub
            </Link>
            <span className="rounded-full bg-forest-700 px-3 py-1 text-xs font-semibold text-cream-50">
              {state.table.label} · {state.table.section}
            </span>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8">
          <div className="card p-6 shadow-card">
            <div className="text-center">
              <div className="mx-auto w-fit">
                <BrandMark size="lg" />
              </div>
              <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-brass-600">
                {state.restaurant.name}
              </p>
              <h1 className="mt-1 font-serif text-2xl font-semibold text-forest-900">
                {showGuestJoin
                  ? `Join ${state.table.label}`
                  : addingNewDiner
                  ? 'Sign In as Another Diner'
                  : state.table.status === 'ACTIVE'
                  ? `Host Login · ${state.table.label}`
                  : `Welcome to ${state.table.label}`}
              </h1>
              <p className="mt-1.5 text-sm text-stone-500">
                {showGuestJoin
                  ? `${state.activeSession?.dinerCount ?? 1} diner(s) already at this table. Enter your name and the host's 4-digit code — no OTP required.`
                  : state.table.status === 'ACTIVE'
                  ? 'Sign in with your phone number and SMS OTP.'
                  : 'First diner becomes Table Host and verifies once with SMS OTP.'}
              </p>
            </div>

            {showGuestJoin ? (
              <form onSubmit={handleJoinAsGuest} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-600">
                    Your Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={guestNameInput}
                    onChange={(e) => setGuestNameInput(e.target.value)}
                    placeholder="e.g., Arjun"
                    className="input-field"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-600">
                    4-Digit Table Code (from {state.activeSession?.hostName || 'Table Host'})
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="input-field py-3 text-center font-mono text-2xl font-bold tracking-[0.45em] text-forest-900"
                  />
                </div>

                {joinError && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-center text-xs text-rose-700">
                    {joinError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={joinBusy || guestNameInput.trim().length < 2 || joinCodeInput.length !== 4}
                  className="btn-primary w-full py-3"
                >
                  {joinBusy ? 'Joining…' : 'Join Table & Order'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setUseHostOtpLogin(true);
                    setJoinError(null);
                  }}
                  className="w-full text-center text-xs font-medium text-forest-700 hover:underline"
                >
                  Are you the Host? Sign in with Phone &amp; OTP
                </button>
              </form>
            ) : loginStep === 'phone' ? (
              <form onSubmit={handleSendOtp} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-600">
                    Mobile Number
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="rounded-xl border border-cream-300 bg-cream-200/70 px-3 py-2.5 text-sm font-medium text-forest-900">
                      +91
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      required
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="9876543210"
                      className="input-field tracking-wider"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-600">
                    Your Name <span className="font-normal text-stone-400">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="e.g., Priya"
                    className="input-field"
                  />
                </div>

                {authError && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {authError}
                  </p>
                )}

                <button type="submit" disabled={authBusy || phoneInput.length < 10} className="btn-primary w-full py-3">
                  {authBusy ? 'Sending OTP…' : 'Send OTP'}
                </button>
                {state.table.status === 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => {
                      setUseHostOtpLogin(false);
                      setAuthError(null);
                    }}
                    className="w-full text-center text-xs font-medium text-forest-700 hover:underline"
                  >
                    Join with Name &amp; 4-Digit Code instead (No OTP)
                  </button>
                )}
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
                <p className="rounded-xl border border-forest-200 bg-forest-50 px-3.5 py-2.5 text-center text-xs text-forest-800">
                  A 6-digit verification code has been sent via SMS to{' '}
                  <strong>+91 {phoneInput}</strong>.
                </p>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-600">
                    Enter 6-Digit OTP
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="input-field text-center font-mono text-xl tracking-[0.4em]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-600">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder={`Diner ${phoneInput.slice(-4)}`}
                    className="input-field"
                  />
                </div>

                {authError && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {authError}
                  </p>
                )}

                <button type="submit" disabled={authBusy || otpInput.length !== 6} className="btn-primary w-full py-3">
                  {authBusy ? 'Verifying…' : 'Verify & Continue'}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={authBusy || resendCooldown > 0}
                    onClick={() => handleSendOtp()}
                    className="btn-secondary py-2.5 text-xs"
                  >
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginStep('phone');
                      setAuthError(null);
                      setResendCooldown(0);
                    }}
                    className="btn-secondary py-2.5 text-xs"
                  >
                    Change Number
                  </button>
                </div>
              </form>
            )}

            {addingNewDiner && (
              <button
                type="button"
                onClick={() => setAddingNewDiner(false)}
                className="mt-4 w-full text-center text-xs font-medium text-stone-500 hover:text-forest-800"
              >
                Cancel
              </button>
            )}

            {!addingNewDiner && savedDiners.filter((d) => d.phone && !d.phone.startsWith('guest-') && !d.phone.startsWith('deleted-')).length > 0 && (
              <div className="mt-6 border-t border-cream-200 pt-4">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Quick Switch Diner
                </p>
                <div className="flex flex-wrap gap-2">
                  {savedDiners
                    .filter((d) => d.phone && !d.phone.startsWith('guest-') && !d.phone.startsWith('deleted-'))
                    .map((d) => (
                    <button
                      key={d.customerId}
                      type="button"
                      onClick={() => handleSwitchDiner(d)}
                      className="rounded-full border border-cream-300 bg-white px-3 py-1.5 text-xs font-medium text-forest-800 hover:border-forest-500 hover:bg-forest-50"
                    >
                      {d.name}
                      {d.phone && !d.phone.startsWith('guest-') && !d.phone.startsWith('deleted-')
                        ? ` · ${d.phone.slice(-4)}`
                        : ' · Guest'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </main>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  const isGuestToken =
    state.customer.phone.startsWith('guest-') || state.customer.phone.startsWith('deleted-');

  // If table session was closed and the customer is a guest (no-OTP) token,
  // log them out immediately so they MUST use Phone + OTP to start a new table session.
  if (!state.activeSession && isGuestToken) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-cream-100 p-4">
        <div className="card w-full max-w-md p-6 text-center shadow-card">
          <div className="mx-auto w-fit">
            <BrandMark size="lg" />
          </div>
          <h1 className="mt-4 font-serif text-2xl font-semibold text-forest-900">
            Session Ended
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Your previous dining session at {state.table.label} has been closed. To start a new
            table session, please sign in with your phone number and OTP.
          </p>
          <button
            onClick={() => handleSignOutCurrent(state.customer?.id)}
            className="btn-primary mt-6 w-full py-3"
          >
            Sign In with Phone &amp; OTP
          </button>
        </div>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  // Signed in with verified OTP, table has NO active session -> button to start session as Host
  if (!state.activeSession) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-cream-100 p-4">
        <div className="card w-full max-w-md p-6 text-center shadow-card">
          <div className="mx-auto w-fit">
            <BrandMark size="lg" />
          </div>
          <h1 className="mt-4 font-serif text-2xl font-semibold text-forest-900">
            Ready to dine at {state.table.label}?
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Signed in as <strong>{state.customer.name}</strong> (+91 {state.customer.phone}). You’ll
            be the <strong>Table Host</strong> and receive a 4-digit code for your group.
          </p>
          <button
            onClick={() => startTableSession()}
            className="btn-primary mt-6 w-full py-3"
          >
            <Crown className="h-4 w-4 text-brass-200" />
            Start Table Session as Host
          </button>
          <button
            onClick={() => setSwitchModalOpen(true)}
            className="mt-3 text-xs font-medium text-forest-700 hover:underline"
          >
            Switch Diner
          </button>
        </div>
        <SwitchDinerModal
          open={switchModalOpen}
          onClose={() => setSwitchModalOpen(false)}
          currentId={state.customer.id}
          savedDiners={savedDiners}
          onSwitch={handleSwitchDiner}
          onAddNew={() => {
            setSwitchModalOpen(false);
            setAddingNewDiner(true);
            setUseHostOtpLogin(false);
            setLoginStep('phone');
          }}
          onSignOut={() => handleSignOutCurrent(state.customer?.id)}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  // If a guest from an old closed table scans a different ACTIVE table, prompt fresh code join
  if (!state.activeSession.isMember && isGuestToken) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-cream-100 p-4">
        <div className="card w-full max-w-md p-6 shadow-card">
          <div className="text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-forest-700 text-cream-50">
              <KeyRound className="h-6 w-6 text-brass-200" />
            </div>
            <h1 className="mt-4 font-serif text-2xl font-semibold text-forest-900">
              Join {state.table.label}
            </h1>
            <p className="mt-1.5 text-sm text-stone-600">
              Your previous table session ended. Enter your name and the 4-digit code from{' '}
              <strong>{state.activeSession.hostName}</strong> to join this table.
            </p>
          </div>
          <form onSubmit={handleJoinAsGuest} className="mt-6 space-y-4">
            <input
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={guestNameInput}
              onChange={(e) => setGuestNameInput(e.target.value)}
              placeholder="Your Name"
              className="input-field"
            />
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              required
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="input-field py-3.5 text-center font-mono text-3xl font-bold tracking-[0.5em] text-forest-900"
            />
            {joinError && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-center text-xs text-rose-700">
                {joinError}
              </p>
            )}
            <button
              type="submit"
              disabled={joinBusy || guestNameInput.trim().length < 2 || joinCodeInput.length !== 4}
              className="btn-primary w-full py-3"
            >
              {joinBusy ? 'Joining…' : 'Join Shared Table'}
            </button>
            <button
              type="button"
              onClick={() => handleSignOutCurrent(state.customer?.id)}
              className="w-full text-center text-xs font-medium text-forest-700 hover:underline"
            >
              Or sign in with Phone &amp; OTP
            </button>
          </form>
        </div>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  // Signed in, table IS active, but this diner has NOT joined yet -> Join Table Screen
  if (!state.activeSession.isMember) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-cream-100 p-4">
        <div className="card w-full max-w-md p-6 shadow-card">
          <div className="text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-forest-700 text-cream-50">
              <KeyRound className="h-6 w-6 text-brass-200" />
            </div>
            <h1 className="mt-4 font-serif text-2xl font-semibold text-forest-900">
              Join {state.table.label}
            </h1>
            <p className="mt-1.5 text-sm text-stone-600">
              Ask Table Host <strong>{state.activeSession.hostName}</strong> for the 4-digit table
              joining code.
            </p>
          </div>

          <form onSubmit={handleJoinTable} className="mt-6 space-y-4">
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              required
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="input-field py-3.5 text-center font-mono text-3xl font-bold tracking-[0.5em] text-forest-900"
            />

            {joinError && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-center text-xs text-rose-700">
                {joinError}
              </p>
            )}

            <button
              type="submit"
              disabled={joinBusy || joinCodeInput.length !== 4}
              className="btn-primary w-full py-3"
            >
              {joinBusy ? 'Joining…' : 'Join Shared Table'}
            </button>
          </form>

          <div className="mt-5 flex items-center justify-between border-t border-cream-200 pt-4 text-xs text-stone-500">
            <span>Signed in as {state.customer.name}</span>
            <button
              onClick={() => setSwitchModalOpen(true)}
              className="font-semibold text-forest-700 hover:underline"
            >
              Switch Diner
            </button>
          </div>
        </div>

        <SwitchDinerModal
          open={switchModalOpen}
          onClose={() => setSwitchModalOpen(false)}
          currentId={state.customer.id}
          savedDiners={savedDiners}
          onSwitch={handleSwitchDiner}
          onAddNew={() => {
            setSwitchModalOpen(false);
            setAddingNewDiner(true);
            setUseHostOtpLogin(false);
            setLoginStep('phone');
          }}
          onSignOut={() => handleSignOutCurrent(state.customer?.id)}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  // Active Dining Session UI
  const isHost = state.activeSession.memberRole === 'HOST';
  const myOrdersCount = sessionOrders.length;

  return (
    <div className="min-h-screen bg-cream-100 pb-24">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-cream-300 bg-cream-100/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Link href="/" className="shrink-0">
              <BrandMark size="sm" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-serif text-base font-semibold text-forest-900">
                  {state.table.label}
                </span>
                <span className="rounded-full bg-forest-100 px-2 py-0.5 text-[10px] font-semibold text-forest-800">
                  {state.activeSession.dinerCount} dining
                </span>
              </div>
              <p className="text-[11px] text-stone-500">{state.restaurant.name}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LiveIndicator connected={connected} />
            <button
              onClick={() => setSwitchModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-cream-300 bg-cream-50 px-2.5 py-1.5 text-xs font-medium text-forest-800 hover:border-forest-400"
              title="Switch Diner"
            >
              {isHost && <Crown className="h-3 w-3 text-brass-500" />}
              <span className="max-w-[76px] truncate">{state.customer.name}</span>
            </button>
          </div>
        </div>

        {/* Host Joining Code Strip */}
        {state.activeSession.joinCode && (
          <div className="border-t border-forest-800/10 bg-forest-800 px-4 py-2 text-cream-50">
            <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                {isHost ? (
                  <Crown className="h-3.5 w-3.5 text-brass-400" />
                ) : (
                  <Users className="h-3.5 w-3.5 text-forest-200" />
                )}
                <span className="text-forest-100">
                  {isHost ? 'Table Host · Share Code:' : 'Table Code:'}
                </span>
                <span className="rounded bg-forest-900/70 px-2 py-0.5 font-mono text-sm font-bold tracking-[0.25em] text-brass-200">
                  {state.activeSession.joinCode}
                </span>
              </div>
              <button
                onClick={() => handleCopyCode(state.activeSession?.joinCode || '')}
                className="inline-flex items-center gap-1 rounded-md bg-forest-700 px-2 py-1 text-[11px] font-medium text-cream-50 hover:bg-forest-600"
              >
                {copiedCode ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedCode ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-4">
        {/* MENU TAB */}
        {tab === 'menu' && (
          <div className="space-y-4">
            {/* Search & Veg Filter */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search paneer, naan, biryani…"
                  className="input-field py-2.5 pl-9"
                />
              </div>
              <button
                type="button"
                onClick={() => setVegOnly((v) => !v)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                  vegOnly
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-cream-300 bg-cream-50 text-stone-600'
                }`}
              >
                <VegIndicator isVeg />
                Veg
              </button>
            </div>

            {/* Category Chips */}
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              <button
                onClick={() => setSelectedCategory('ALL')}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  selectedCategory === 'ALL'
                    ? 'bg-forest-700 text-cream-50 shadow-soft'
                    : 'border border-cream-300 bg-cream-50 text-forest-800 hover:bg-forest-50'
                }`}
              >
                All Dishes
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    selectedCategory === cat.id
                      ? 'bg-forest-700 text-cream-50 shadow-soft'
                      : 'border border-cream-300 bg-cream-50 text-forest-800 hover:bg-forest-50'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Dish Sections */}
            {filteredCategories.length === 0 ? (
              <div className="card py-12 text-center text-sm text-stone-500">
                No dishes match your filter.
              </div>
            ) : (
              filteredCategories.map((cat) => (
                <section key={cat.id} className="space-y-3">
                  <div>
                    <h2 className="font-serif text-xl font-semibold text-forest-900">{cat.name}</h2>
                    {cat.description && (
                      <p className="text-xs text-stone-500">{cat.description}</p>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {cat.items.map((item) => {
                      const qty = cartQtyMap.get(item.id) ?? 0;
                      const isBusy = busyItemId === item.id;
                      return (
                        <article
                          key={item.id}
                          className="card flex gap-3 overflow-hidden p-3 transition hover:border-forest-300"
                        >
                          <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-cream-200 bg-cream-200/60">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.imageUrl || '/images/dishes/paneer-tikka.svg'}
                              alt={item.name}
                              className="h-full w-full object-cover"
                            />
                            {item.isFeatured && (
                              <span className="absolute left-1.5 top-1.5 rounded bg-forest-800/90 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-brass-200">
                                Chef Pick
                              </span>
                            )}
                          </div>

                          <div className="flex flex-1 flex-col justify-between min-w-0">
                            <div>
                              <div className="flex items-start gap-1.5">
                                <span className="mt-1">
                                  <VegIndicator isVeg={item.isVeg} />
                                </span>
                                <h3 className="font-serif text-base font-semibold leading-snug text-forest-900">
                                  {item.name}
                                </h3>
                              </div>
                              {item.description && (
                                <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-stone-500">
                                  {item.description}
                                </p>
                              )}
                              {item.spiceLevel === 'HOT' && (
                                <span className="mt-1 inline-flex items-center gap-0.5 text-[10px] font-semibold text-terracotta-600">
                                  <Flame className="h-3 w-3" /> Spicy
                                </span>
                              )}
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <span className="font-serif text-base font-bold tabular-nums text-forest-900">
                                {formatCurrency(item.price, currency)}
                              </span>

                              {qty === 0 ? (
                                <button
                                  disabled={isBusy}
                                  onClick={() => handleUpdateCart(item.id, 1)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-forest-700 bg-forest-50 px-3 py-1.5 text-xs font-semibold text-forest-800 transition hover:bg-forest-700 hover:text-cream-50 disabled:opacity-50"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  Add
                                </button>
                              ) : (
                                <div className="inline-flex items-center overflow-hidden rounded-lg bg-forest-700 text-cream-50">
                                  <button
                                    disabled={isBusy}
                                    onClick={() => handleUpdateCart(item.id, qty - 1)}
                                    className="px-2 py-1.5 hover:bg-forest-800 disabled:opacity-50"
                                    aria-label="Decrease quantity"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="min-w-[24px] text-center text-xs font-bold tabular-nums">
                                    {qty}
                                  </span>
                                  <button
                                    disabled={isBusy}
                                    onClick={() => handleUpdateCart(item.id, qty + 1)}
                                    className="px-2 py-1.5 hover:bg-forest-800 disabled:opacity-50"
                                    aria-label="Increase quantity"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))
            )}
          </div>
        )}

        {/* CART TAB (Individual Diner Cart) */}
        {tab === 'cart' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-forest-900">Your Cart</h2>
                <p className="text-xs text-stone-500">
                  Individual cart for <strong>{state.customer.name}</strong> · Orders join Table{' '}
                  {tableNumber}
                </p>
              </div>
              {state.cartItems.length > 0 && (
                <button
                  onClick={handleClearCart}
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>

            {state.cartItems.length === 0 ? (
              <div className="card py-12 text-center">
                <ShoppingBag className="mx-auto h-10 w-10 text-stone-300" />
                <p className="mt-3 font-serif text-lg text-forest-900">Your cart is empty</p>
                <p className="mt-1 text-xs text-stone-500">
                  Browse the menu to add dishes to your personal cart.
                </p>
                <button onClick={() => setTab('menu')} className="btn-primary mt-5">
                  Browse Menu
                </button>
              </div>
            ) : (
              <>
                <div className="card divide-y divide-cream-200 overflow-hidden">
                  {state.cartItems.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 p-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <VegIndicator isVeg={item.menuItem.isVeg} />
                        <div className="min-w-0">
                          <p className="truncate font-serif text-base font-semibold text-forest-900">
                            {item.menuItem.name}
                          </p>
                          <p className="text-xs tabular-nums text-stone-500">
                            {formatCurrency(item.menuItem.price, currency)} each
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="inline-flex items-center overflow-hidden rounded-lg border border-forest-700 bg-forest-50 text-forest-900">
                          <button
                            onClick={() => handleUpdateCart(item.menuItemId, item.quantity - 1)}
                            className="px-2 py-1 hover:bg-forest-100"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[26px] text-center text-xs font-bold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => handleUpdateCart(item.menuItemId, item.quantity + 1)}
                            className="px-2 py-1 hover:bg-forest-100"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="w-16 text-right font-semibold tabular-nums text-forest-900">
                          {formatCurrency(item.lineTotal, currency)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="card p-4 space-y-3">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-stone-600">
                    Kitchen Notes (optional)
                  </label>
                  <input
                    type="text"
                    value={cartNote}
                    onChange={(e) => setCartNote(e.target.value)}
                    placeholder="Less spicy, extra mint chutney, no onions…"
                    className="input-field"
                  />

                  <div className="flex items-center justify-between border-t border-cream-200 pt-3">
                    <div>
                      <p className="text-xs text-stone-500">Cart Total ({cartCount} items)</p>
                      <p className="font-serif text-xl font-bold tabular-nums text-forest-900">
                        {formatCurrency(cartTotal, currency)}
                      </p>
                    </div>
                    <button
                      onClick={handleSubmitOrder}
                      disabled={submittingOrder}
                      className="btn-primary px-6 py-3"
                    >
                      {submittingOrder ? 'Submitting…' : 'Submit Order'}
                    </button>
                  </div>
                  <p className="text-[11px] text-stone-500">
                    Orders are sent to restaurant staff for confirmation before kitchen preparation.
                  </p>
                </div>
              </>
            )}
          </div>
        )}

        {/* TABLE ORDERS TAB */}
        {tab === 'orders' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-forest-900">Table Orders</h2>
                <p className="text-xs text-stone-500">
                  All orders for {state.table.label} across {state.activeSession.dinerCount} diner(s)
                </p>
              </div>
              <button onClick={() => loadData()} className="btn-secondary px-3 py-1.5 text-xs">
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>

            {/* Active Diners Strip */}
            <div className="card flex flex-wrap items-center gap-2 p-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                At Table:
              </span>
              {state.activeSession.members.map((m) => (
                <span
                  key={m.id}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                    m.customerId === state.customer?.id
                      ? 'bg-forest-700 text-cream-50'
                      : 'bg-cream-200 text-forest-900'
                  }`}
                >
                  {m.role === 'HOST' && <Crown className="h-3 w-3 text-brass-400" />}
                  {m.displayName}
                </span>
              ))}
            </div>

            {/* Prompt-specified Table Orders Table (One row per dish) */}
            <TableOrdersTable orders={sessionOrders} currencySymbol={currency} />

            {/* Live Order Status Cards */}
            {sessionOrders.length > 0 && (
              <div className="space-y-3">
                <h3 className="font-serif text-lg font-semibold text-forest-900">
                  Live Order Tracker
                </h3>
                {sessionOrders.map((ord) => (
                  <div key={ord.id} className="card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-serif text-base font-semibold text-forest-900">
                          Order #{ord.orderNumber}{' '}
                          <span className="font-sans text-xs font-normal text-stone-500">
                            by {ord.customerName} · {formatTime(ord.createdAt)}
                          </span>
                        </p>
                      </div>
                      <StatusBadge status={ord.status} />
                    </div>

                    {ord.status !== 'REJECTED' ? (
                      <div className="mt-3 grid grid-cols-5 gap-1">
                        {['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED'].map((step, i) => {
                          const currentIdx = [
                            'PENDING',
                            'CONFIRMED',
                            'PREPARING',
                            'READY',
                            'SERVED',
                          ].indexOf(ord.status);
                          const done = i <= currentIdx;
                          return (
                            <div key={step} className="text-center">
                              <div
                                className={`h-1.5 rounded-full ${
                                  done ? 'bg-forest-700' : 'bg-cream-300'
                                }`}
                              />
                              <p
                                className={`mt-1 text-[9px] font-semibold uppercase ${
                                  done ? 'text-forest-800' : 'text-stone-400'
                                }`}
                              >
                                {step}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                        {ord.rejectionReason || 'This order was rejected by staff and excluded from billing.'}
                      </p>
                    )}

                    {ord.notes && (
                      <p className="mt-2 text-xs italic text-stone-500">Note: {ord.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <button onClick={() => setTab('menu')} className="btn-secondary w-full">
              <UtensilsCrossed className="h-4 w-4" />
              Order More Dishes
            </button>
          </div>
        )}

        {/* BILL TAB (Running Estimate) */}
        {tab === 'bill' && (
          <div className="space-y-4">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-forest-900">
                Table Bill Summary
              </h2>
              <p className="text-xs text-stone-500">
                Live estimate for {state.table.label}. Staff will finalize your bill when closing
                the table.
              </p>
            </div>

            <TableOrdersTable orders={sessionOrders} currencySymbol={currency} />

            <div className="card space-y-2.5 p-5 text-sm">
              <div className="flex justify-between border-b-2 border-forest-700 pb-3 font-serif text-lg font-bold text-forest-900">
                <span>Running Subtotal (excl. rejected)</span>
                <span className="tabular-nums">
                  {formatCurrency(runningSubtotal, currency)}
                </span>
              </div>
              <p className="flex items-start gap-1.5 pt-1 text-xs text-stone-500">
                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  GST ({cgstRate}% CGST + {sgstRate}% SGST) is not applied yet — it will be
                  calculated and added to the final bill once staff closes the table.
                </span>
              </p>
            </div>
          </div>
        )}
      </main>

      {/* Sticky Mini Cart Bar on Menu Tab */}
      {tab === 'menu' && cartCount > 0 && (
        <div className="fixed bottom-[72px] left-0 right-0 z-20 px-4">
          <button
            onClick={() => setTab('cart')}
            className="mx-auto flex w-full max-w-2xl items-center justify-between rounded-2xl bg-forest-800 px-5 py-3.5 text-cream-50 shadow-elevated transition hover:bg-forest-900"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brass-400 text-xs font-bold text-forest-900 tabular-nums">
                {cartCount}
              </span>
              <span className="text-sm font-medium">View Your Cart</span>
            </div>
            <span className="font-serif text-base font-bold tabular-nums">
              {formatCurrency(cartTotal, currency)} →
            </span>
          </button>
        </div>
      )}

      {/* Bottom Mobile Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-cream-300 bg-cream-50/95 backdrop-blur-md">
        <div className="mx-auto grid max-w-2xl grid-cols-4">
          {[
            { id: 'menu' as const, label: 'Menu', icon: UtensilsCrossed, badge: 0 },
            { id: 'cart' as const, label: 'Cart', icon: ShoppingBag, badge: cartCount },
            { id: 'orders' as const, label: 'Orders', icon: Clock, badge: myOrdersCount },
            { id: 'bill' as const, label: 'Bill', icon: Receipt, badge: 0 },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold transition ${
                  active ? 'text-forest-800' : 'text-stone-400 hover:text-forest-700'
                }`}
              >
                <span className="relative">
                  <item.icon className="h-5 w-5" />
                  {item.badge > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brass-500 px-1 text-[9px] font-bold text-white tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </span>
                {item.label}
                {active && (
                  <span className="absolute bottom-0 h-0.5 w-8 rounded-full bg-forest-700" />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <SwitchDinerModal
        open={switchModalOpen}
        onClose={() => setSwitchModalOpen(false)}
        currentId={state.customer.id}
        savedDiners={savedDiners}
        onSwitch={handleSwitchDiner}
        onAddNew={() => {
          setSwitchModalOpen(false);
          setAddingNewDiner(true);
          setUseHostOtpLogin(false);
          setLoginStep('phone');
        }}
        onSignOut={() => handleSignOutCurrent(state.customer?.id)}
      />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

function SwitchDinerModal({
  open,
  onClose,
  currentId,
  savedDiners,
  onSwitch,
  onAddNew,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  currentId: string;
  savedDiners: SavedDinerIdentity[];
  onSwitch: (d: SavedDinerIdentity) => void;
  onAddNew: () => void;
  onSignOut: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-forest-900/50 p-4 backdrop-blur-sm sm:items-center">
      <div className="card w-full max-w-sm p-5 shadow-elevated">
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-xl font-semibold text-forest-900">Switch Diner</h3>
          <button
            onClick={onClose}
            className="rounded-full p-1 text-stone-400 hover:bg-cream-200 hover:text-forest-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-1 text-xs text-stone-500">
          Each diner keeps their own individual cart while sharing the same table session.
        </p>

        <div className="mt-4 space-y-2">
          {savedDiners.map((d) => {
            const active = d.customerId === currentId;
            return (
              <button
                key={d.customerId}
                onClick={() => onSwitch(d)}
                className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                  active
                    ? 'border-forest-700 bg-forest-50 text-forest-900'
                    : 'border-cream-300 bg-white text-stone-700 hover:border-forest-400'
                }`}
              >
                <div>
                  <p className="font-semibold">{d.name}</p>
                  <p className="text-xs text-stone-500">
                    {d.phone && !d.phone.startsWith('guest-') && !d.phone.startsWith('deleted-')
                      ? `+91 ${d.phone}`
                      : 'Table Guest (no OTP)'}
                  </p>
                </div>
                {active && (
                  <span className="rounded-full bg-forest-700 px-2 py-0.5 text-[10px] font-semibold text-cream-50">
                    Active
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-4 space-y-2">
          <button onClick={onAddNew} className="btn-primary w-full py-2.5 text-xs">
            <UserPlus className="h-4 w-4" />
            Add / Sign In Another Diner
          </button>
          <button onClick={() => onSignOut()} className="btn-secondary w-full py-2 text-xs">
            Sign Out This Tab
          </button>
        </div>
      </div>
    </div>
  );
}
