'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  ChefHat,
  ClipboardList,
  History,
  LogOut,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Store,
  Trash2,
  UserPlus,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { BrandMark, VegIndicator } from '@/components/BrandMark';
import { LiveIndicator, StatusBadge } from '@/components/StatusBadge';
import { QrModal } from '@/components/QrModal';
import { StaffLoginCard } from '@/components/StaffLoginCard';
import { ToastContainer, type ToastMessage } from '@/components/Toast';
import { useRealtime } from '@/hooks/useRealtime';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type {
  MenuCategoryDTO,
  MenuItemDTO,
  OrderDTO,
  RestaurantDTO,
  StaffDTO,
  TableDTO,
} from '@/lib/types';

type AdminTab = 'reports' | 'profile' | 'tables' | 'menu' | 'staff' | 'history';

interface ReportData {
  kpis: {
    totalRevenue: number;
    totalSubtotal: number;
    totalTax: number;
    billsCount: number;
    avgBillValue: number;
    totalOrders: number;
    servedOrders: number;
    rejectedOrders: number;
    activeSessions: number;
    totalTables: number;
    availableMenuItems: number;
  };
  statusCounts: Record<string, number>;
  topDishes: Array<{ dishName: string; quantity: number; revenue: number }>;
  dailyRevenue: Array<{ date: string; revenue: number; bills: number }>;
}

export default function AdminDashboardPage() {
  const [admin, setAdmin] = useState<{ id: string; name: string; email: string; role: string } | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [tab, setTab] = useState<AdminTab>('reports');
  const [restaurant, setRestaurant] = useState<RestaurantDTO | null>(null);
  const [tables, setTables] = useState<TableDTO[]>([]);
  const [categories, setCategories] = useState<MenuCategoryDTO[]>([]);
  const [staffList, setStaffList] = useState<StaffDTO[]>([]);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [reports, setReports] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  const [qrTable, setQrTable] = useState<TableDTO | null>(null);
  const [historyFilter, setHistoryFilter] = useState('ALL');
  const [cleanupBusy, setCleanupBusy] = useState(false);
  const [lastCleanup, setLastCleanup] = useState<{
    deletedOtpRows: number;
    anonymizedCustomers: number;
    executedAt: string;
  } | null>(null);

  // Forms / modals
  const [profileForm, setProfileForm] = useState<RestaurantDTO | null>(null);
  const [newTable, setNewTable] = useState({ tableNumber: '', capacity: '4', section: 'Main Hall' });
  const [newCategory, setNewCategory] = useState({ name: '', description: '' });
  const [dishModal, setDishModal] = useState<{
    mode: 'create' | 'edit';
    item?: MenuItemDTO;
  } | null>(null);
  const [dishForm, setDishForm] = useState({
    categoryId: '',
    name: '',
    description: '',
    price: '',
    isVeg: true,
    spiceLevel: 'MILD' as 'MILD' | 'MEDIUM' | 'HOT',
    prepTimeMins: '15',
    isFeatured: false,
    imageUrl: '/images/dishes/paneer-tikka.svg',
  });
  const [newStaff, setNewStaff] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'WAITER' as 'WAITER' | 'KITCHEN' | 'ADMIN',
  });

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
      if (json.staff && json.staff.role === 'ADMIN') {
        setAdmin(json.staff);
      } else {
        setAdmin(null);
      }
    } finally {
      setAuthChecked(true);
    }
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [restRes, tblRes, menuRes, staffRes, ordRes, repRes] = await Promise.all([
        fetch('/api/restaurant', { cache: 'no-store' }),
        fetch('/api/tables?includeInactive=1', { cache: 'no-store' }),
        fetch('/api/menu?includeUnavailable=1', { cache: 'no-store' }),
        fetch('/api/admin/staff', { cache: 'no-store' }),
        fetch('/api/orders?scope=admin', { cache: 'no-store' }),
        fetch('/api/admin/reports', { cache: 'no-store' }),
      ]);

      if (restRes.ok) {
        const j = await restRes.json();
        setRestaurant(j.restaurant);
        setProfileForm((prev) => prev ?? j.restaurant);
      }
      if (tblRes.ok) setTables((await tblRes.json()).tables || []);
      if (menuRes.ok) setCategories((await menuRes.json()).categories || []);
      if (staffRes.ok) setStaffList((await staffRes.json()).staff || []);
      if (ordRes.ok) setOrders((await ordRes.json()).orders || []);
      if (repRes.ok) setReports(await repRes.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (admin) loadAll();
  }, [admin, loadAll]);

  const { connected } = useRealtime(admin ? ['admin'] : [], () => {
    loadAll();
  });

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileForm) return;
    const res = await fetch('/api/admin/restaurant', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: profileForm.name,
        tagline: profileForm.tagline,
        address: profileForm.address,
        phone: profileForm.phone,
        email: profileForm.email,
        currencySymbol: profileForm.currencySymbol,
        taxRate: Number(profileForm.taxRate),
        serviceChargeRate: Number(profileForm.serviceChargeRate),
        openingHours: profileForm.openingHours,
      }),
    });
    const json = await res.json();
    if (!res.ok) addToast('error', json.error || 'Failed to save profile');
    else {
      setRestaurant(json.restaurant);
      setProfileForm(json.restaurant);
      addToast('success', 'Restaurant profile updated!');
    }
  };

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/tables', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tableNumber: parseInt(newTable.tableNumber, 10),
        capacity: parseInt(newTable.capacity, 10),
        section: newTable.section,
      }),
    });
    const json = await res.json();
    if (!res.ok) addToast('error', json.error || 'Failed to add table');
    else {
      setNewTable({ tableNumber: '', capacity: '4', section: 'Main Hall' });
      addToast('success', `Table ${json.table.tableNumber} created with QR token!`);
      loadAll();
    }
  };

  const handleRegenerateQr = async (tableId: string, label: string) => {
    const res = await fetch(`/api/admin/tables/${tableId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ regenerateQr: true }),
    });
    if (res.ok) {
      addToast('success', `QR code regenerated for ${label}`);
      loadAll();
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newCategory.name,
        description: newCategory.description || null,
        sortOrder: categories.length + 1,
      }),
    });
    const json = await res.json();
    if (!res.ok) addToast('error', json.error || 'Could not create category');
    else {
      setNewCategory({ name: '', description: '' });
      addToast('success', `Added category "${json.category.name}"`);
      loadAll();
    }
  };

  const openCreateDish = (categoryId?: string) => {
    setDishForm({
      categoryId: categoryId || categories[0]?.id || '',
      name: '',
      description: '',
      price: '',
      isVeg: true,
      spiceLevel: 'MILD',
      prepTimeMins: '15',
      isFeatured: false,
      imageUrl: '/images/dishes/paneer-tikka.svg',
    });
    setDishModal({ mode: 'create' });
  };

  const openEditDish = (item: MenuItemDTO) => {
    setDishForm({
      categoryId: item.categoryId,
      name: item.name,
      description: item.description || '',
      price: String(item.price),
      isVeg: item.isVeg,
      spiceLevel: item.spiceLevel,
      prepTimeMins: String(item.prepTimeMins),
      isFeatured: item.isFeatured,
      imageUrl: item.imageUrl || '/images/dishes/paneer-tikka.svg',
    });
    setDishModal({ mode: 'edit', item });
  };

  const handleSaveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      categoryId: dishForm.categoryId,
      name: dishForm.name,
      description: dishForm.description || null,
      price: parseFloat(dishForm.price),
      isVeg: dishForm.isVeg,
      spiceLevel: dishForm.spiceLevel,
      prepTimeMins: parseInt(dishForm.prepTimeMins, 10) || 15,
      isFeatured: dishForm.isFeatured,
      imageUrl: dishForm.imageUrl || '/images/dishes/paneer-tikka.svg',
    };

    const url =
      dishModal?.mode === 'edit' && dishModal.item
        ? `/api/admin/menu-items/${dishModal.item.id}`
        : '/api/admin/menu-items';
    const method = dishModal?.mode === 'edit' ? 'PATCH' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) addToast('error', json.error || 'Could not save dish');
    else {
      addToast('success', dishModal?.mode === 'edit' ? 'Dish updated!' : 'Dish added to menu!');
      setDishModal(null);
      loadAll();
    }
  };

  const handleToggleDishAvailability = async (item: MenuItemDTO) => {
    const res = await fetch(`/api/admin/menu-items/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isAvailable: !item.isAvailable }),
    });
    if (res.ok) {
      addToast(
        'info',
        `${item.name} marked ${!item.isAvailable ? 'available' : 'sold out'}`
      );
      loadAll();
    }
  };

  const handleDeleteDish = async (item: MenuItemDTO) => {
    const res = await fetch(`/api/admin/menu-items/${item.id}`, { method: 'DELETE' });
    if (res.ok) {
      addToast('info', `Removed ${item.name}`);
      loadAll();
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newStaff),
    });
    const json = await res.json();
    if (!res.ok) addToast('error', json.error || 'Failed to add staff');
    else {
      setNewStaff({ name: '', email: '', phone: '', password: '', role: 'WAITER' });
      addToast('success', `Added ${json.staff.name} (${json.staff.role})`);
      loadAll();
    }
  };

  const handleToggleStaffActive = async (member: StaffDTO) => {
    const res = await fetch(`/api/admin/staff/${member.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !member.isActive }),
    });
    if (res.ok) {
      addToast('info', `${member.name} ${!member.isActive ? 'activated' : 'deactivated'}`);
      loadAll();
    }
  };

  const handleRunPrivacyCleanup = async () => {
    setCleanupBusy(true);
    try {
      const res = await fetch('/api/admin/privacy/cleanup', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) {
        addToast('error', json.error || 'Cleanup failed');
      } else {
        setLastCleanup({
          deletedOtpRows: json.deletedOtpRows,
          anonymizedCustomers: json.anonymizedCustomers,
          executedAt: json.executedAt,
        });
        addToast(
          'success',
          `Cleanup complete: ${json.deletedOtpRows} OTP row(s) deleted, ${json.anonymizedCustomers} phone(s) anonymized.`
        );
      }
    } finally {
      setCleanupBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/staff/logout', { method: 'POST' });
    setAdmin(null);
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream-100 text-sm text-forest-800">
        Loading Admin Dashboard…
      </div>
    );
  }

  if (!admin) {
    return (
      <StaffLoginCard
        title="Restaurant Admin Dashboard"
        subtitle="Manage menu, prices, tables, QR standees, staff & sales reports."
        defaultEmail="admin@verandah.local"
        defaultPassword="admin123"
        roleHint="Restaurant Admin"
        onSuccess={checkAuth}
      />
    );
  }

  const currency = restaurant?.currencySymbol || '₹';
  const filteredHistory = orders.filter((o) => historyFilter === 'ALL' || o.status === historyFilter);
  const maxDishRevenue = Math.max(1, ...(reports?.topDishes.map((d) => d.revenue) ?? [1]));

  return (
    <div className="min-h-screen bg-cream-100 pb-12">
      <header className="no-print sticky top-0 z-30 border-b border-forest-800 bg-forest-800 text-cream-50">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/">
              <BrandMark size="sm" />
            </Link>
            <div>
              <h1 className="font-serif text-lg font-semibold leading-tight">
                Admin Console
              </h1>
              <p className="text-[11px] text-forest-200">
                {restaurant?.name || 'The Verandah Kitchen'} · {admin.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LiveIndicator connected={connected} />
            <Link
              href="/staff"
              className="hidden items-center gap-1.5 rounded-xl border border-forest-600 bg-forest-700 px-3 py-1.5 text-xs font-medium hover:bg-forest-600 sm:inline-flex"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              Staff
            </Link>
            <Link
              href="/kitchen"
              className="hidden items-center gap-1.5 rounded-xl border border-forest-600 bg-forest-700 px-3 py-1.5 text-xs font-medium hover:bg-forest-600 sm:inline-flex"
            >
              <ChefHat className="h-3.5 w-3.5" />
              Kitchen
            </Link>
            <button
              onClick={loadAll}
              className="rounded-xl border border-forest-600 bg-forest-700 p-2 hover:bg-forest-600"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-xl border border-forest-600 px-3 py-1.5 text-xs font-medium hover:bg-forest-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        <div className="border-t border-forest-700 bg-forest-900/40">
          <div className="no-scrollbar mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6">
            {[
              { id: 'reports' as const, label: 'Sales Reports', icon: BarChart3 },
              { id: 'menu' as const, label: 'Menu & Prices', icon: UtensilsCrossed },
              { id: 'tables' as const, label: 'Tables & QR', icon: QrCode },
              { id: 'staff' as const, label: 'Staff', icon: Users },
              { id: 'history' as const, label: 'Order History', icon: History },
              { id: 'profile' as const, label: 'Restaurant Profile', icon: Store },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`relative inline-flex shrink-0 items-center gap-2 px-4 py-3 text-xs font-semibold transition ${
                  tab === item.id ? 'text-brass-200' : 'text-forest-200 hover:text-cream-50'
                }`}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
                {tab === item.id && (
                  <span className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-brass-400" />
                )}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {loading ? (
          <div className="card p-10 text-center text-sm text-stone-500">Loading admin console…</div>
        ) : (
          <>
            {/* SALES REPORTS TAB */}
            {tab === 'reports' && reports && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  {[
                    { label: 'Total Revenue', value: formatCurrency(reports.kpis.totalRevenue, currency), sub: `${reports.kpis.billsCount} closed bills` },
                    { label: 'Average Bill', value: formatCurrency(reports.kpis.avgBillValue, currency), sub: `GST collected: ${formatCurrency(reports.kpis.totalTax, currency)}` },
                    { label: 'Served Orders', value: reports.kpis.servedOrders, sub: `${reports.kpis.totalOrders} total orders` },
                    { label: 'Active Tables', value: `${reports.kpis.activeSessions} / ${reports.kpis.totalTables}`, sub: `${reports.kpis.availableMenuItems} dishes live` },
                  ].map((k) => (
                    <div key={k.label} className="card p-5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                        {k.label}
                      </p>
                      <p className="mt-1 font-serif text-3xl font-bold tabular-nums text-forest-900">
                        {k.value}
                      </p>
                      <p className="mt-1 text-xs text-stone-500">{k.sub}</p>
                    </div>
                  ))}
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Top Dishes */}
                  <div className="card p-6">
                    <h2 className="font-serif text-xl font-semibold text-forest-900">
                      Top Selling Dishes
                    </h2>
                    <p className="text-xs text-stone-500">By revenue (rejected orders excluded)</p>
                    <div className="mt-4 space-y-3">
                      {reports.topDishes.length === 0 ? (
                        <p className="py-8 text-center text-sm text-stone-400">No sales data yet.</p>
                      ) : (
                        reports.topDishes.map((d) => {
                          const pct = Math.max(6, Math.round((d.revenue / maxDishRevenue) * 100));
                          return (
                            <div key={d.dishName}>
                              <div className="flex justify-between text-xs font-medium text-forest-900">
                                <span>
                                  {d.dishName}{' '}
                                  <span className="text-stone-400">({d.quantity} sold)</span>
                                </span>
                                <span className="tabular-nums font-semibold">
                                  {formatCurrency(d.revenue, currency)}
                                </span>
                              </div>
                              <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-cream-200">
                                <div
                                  className="h-full rounded-full bg-forest-700"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Order Status Breakdown */}
                  <div className="card p-6">
                    <h2 className="font-serif text-xl font-semibold text-forest-900">
                      Order Status Breakdown
                    </h2>
                    <p className="text-xs text-stone-500">Across all dining sessions</p>
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {Object.entries(reports.statusCounts).map(([st, count]) => (
                        <div
                          key={st}
                          className="rounded-xl border border-cream-300 bg-white p-3.5 text-center"
                        >
                          <StatusBadge status={st} compact />
                          <p className="mt-2 font-serif text-2xl font-bold tabular-nums text-forest-900">
                            {count}
                          </p>
                        </div>
                      ))}
                    </div>

                    {reports.dailyRevenue.length > 0 && (
                      <div className="mt-6 border-t border-cream-200 pt-4">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                          Daily Closed Bill Revenue
                        </h3>
                        <div className="mt-3 space-y-2">
                          {reports.dailyRevenue.map((day) => (
                            <div key={day.date} className="flex items-center justify-between text-xs">
                              <span className="font-mono text-stone-600">{day.date}</span>
                              <span className="text-stone-400">{day.bills} bill(s)</span>
                              <span className="font-semibold tabular-nums text-forest-900">
                                {formatCurrency(day.revenue, currency)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* MENU & PRICES TAB */}
            {tab === 'menu' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-forest-900">
                      Menu Management
                    </h2>
                    <p className="text-xs text-stone-500">
                      Create categories, manage dishes, update prices & toggle availability.
                    </p>
                  </div>
                  <button onClick={() => openCreateDish()} className="btn-primary text-xs">
                    <Plus className="h-4 w-4" />
                    Add New Dish
                  </button>
                </div>

                {/* Add Category Form */}
                <form onSubmit={handleAddCategory} className="card flex flex-wrap items-end gap-3 p-4">
                  <div className="min-w-[180px] flex-1">
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                      New Category Name
                    </label>
                    <input
                      required
                      value={newCategory.name}
                      onChange={(e) => setNewCategory((p) => ({ ...p, name: e.target.value }))}
                      placeholder="e.g., Wood-Fired Pizzas"
                      className="input-field py-2"
                    />
                  </div>
                  <div className="min-w-[220px] flex-[2]">
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                      Description (optional)
                    </label>
                    <input
                      value={newCategory.description}
                      onChange={(e) =>
                        setNewCategory((p) => ({ ...p, description: e.target.value }))
                      }
                      placeholder="Short subtitle shown under the category header"
                      className="input-field py-2"
                    />
                  </div>
                  <button type="submit" className="btn-secondary py-2 text-xs">
                    <Plus className="h-4 w-4" />
                    Add Category
                  </button>
                </form>

                {/* Categories & Dishes */}
                {categories.map((cat) => (
                  <div key={cat.id} className="card overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream-300 bg-cream-200/60 px-5 py-3.5">
                      <div>
                        <h3 className="font-serif text-lg font-semibold text-forest-900">
                          {cat.name}{' '}
                          <span className="font-sans text-xs font-normal text-stone-500">
                            ({cat.items.length} dishes)
                          </span>
                        </h3>
                        {cat.description && (
                          <p className="text-xs text-stone-500">{cat.description}</p>
                        )}
                      </div>
                      <button
                        onClick={() => openCreateDish(cat.id)}
                        className="btn-secondary px-3 py-1.5 text-xs"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Dish
                      </button>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-cream-200 text-[11px] uppercase tracking-wider text-stone-500">
                          <tr>
                            <th className="px-5 py-2.5">Dish</th>
                            <th className="px-3 py-2.5 text-right">Price</th>
                            <th className="px-3 py-2.5 text-center">Availability</th>
                            <th className="px-5 py-2.5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-cream-200">
                          {cat.items.map((item) => (
                            <tr key={item.id} className={item.isAvailable ? '' : 'bg-stone-50/70 opacity-75'}>
                              <td className="px-5 py-3">
                                <div className="flex items-center gap-3">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={item.imageUrl || '/images/dishes/paneer-tikka.svg'}
                                    alt={item.name}
                                    className="h-10 w-10 rounded-lg border border-cream-200 object-cover"
                                  />
                                  <div>
                                    <div className="flex items-center gap-1.5">
                                      <VegIndicator isVeg={item.isVeg} />
                                      <span className="font-semibold text-forest-900">
                                        {item.name}
                                      </span>
                                    </div>
                                    <p className="line-clamp-1 max-w-md text-xs text-stone-500">
                                      {item.description}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-3 text-right font-semibold tabular-nums text-forest-900">
                                {formatCurrency(item.price, currency)}
                              </td>
                              <td className="px-3 py-3 text-center">
                                <button
                                  onClick={() => handleToggleDishAvailability(item)}
                                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                                    item.isAvailable
                                      ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                      : 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                                  }`}
                                >
                                  {item.isAvailable ? 'Available' : 'Sold Out'}
                                </button>
                              </td>
                              <td className="px-5 py-3 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    onClick={() => openEditDish(item)}
                                    className="rounded-lg border border-cream-300 px-2.5 py-1 text-xs font-medium text-forest-800 hover:bg-forest-50"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    onClick={() => handleDeleteDish(item)}
                                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                                    title="Delete dish"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* TABLES & QR TAB */}
            {tab === 'tables' && (
              <div className="space-y-6">
                <div className="no-print flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-forest-900">
                      Tables & QR Standees ({tables.length})
                    </h2>
                    <p className="text-xs text-stone-500">
                      Add tables, regenerate QR tokens, or print all standees at once.
                    </p>
                  </div>
                  <button onClick={() => window.print()} className="btn-secondary text-xs">
                    <Printer className="h-4 w-4" />
                    Print All QR Codes
                  </button>
                </div>

                <form onSubmit={handleAddTable} className="no-print card flex flex-wrap items-end gap-3 p-4">
                  <div className="w-28">
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-stone-500">
                      Table #
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={newTable.tableNumber}
                      onChange={(e) => setNewTable((p) => ({ ...p, tableNumber: e.target.value }))}
                      placeholder="21"
                      className="input-field py-2"
                    />
                  </div>
                  <div className="w-28">
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-stone-500">
                      Seats
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      required
                      value={newTable.capacity}
                      onChange={(e) => setNewTable((p) => ({ ...p, capacity: e.target.value }))}
                      className="input-field py-2"
                    />
                  </div>
                  <div className="min-w-[160px] flex-1">
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-stone-500">
                      Section
                    </label>
                    <input
                      required
                      value={newTable.section}
                      onChange={(e) => setNewTable((p) => ({ ...p, section: e.target.value }))}
                      className="input-field py-2"
                    />
                  </div>
                  <button type="submit" className="btn-primary py-2 text-xs">
                    <Plus className="h-4 w-4" />
                    Add Table
                  </button>
                </form>

                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-5">
                  {tables.map((t) => (
                    <div key={t.id} className="card flex flex-col items-center p-4 text-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/tables/${t.tableNumber}/qr?format=svg`}
                        alt={`QR for ${t.label}`}
                        className="h-28 w-28 rounded-lg border border-cream-200 bg-white p-1"
                      />
                      <p className="mt-2 font-serif text-base font-semibold text-forest-900">
                        {t.label}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {t.section} · {t.capacity} seats
                      </p>
                      <div className="no-print mt-3 flex w-full gap-1.5">
                        <button
                          onClick={() => setQrTable(t)}
                          className="btn-secondary flex-1 px-2 py-1.5 text-[11px]"
                        >
                          View QR
                        </button>
                        <button
                          onClick={() => handleRegenerateQr(t.id, t.label)}
                          className="btn-secondary px-2 py-1.5 text-[11px]"
                          title="Regenerate QR token"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* STAFF TAB */}
            {tab === 'staff' && (
              <div className="grid gap-6 lg:grid-cols-3">
                <div className="card p-5 lg:col-span-1">
                  <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-forest-900">
                    <UserPlus className="h-5 w-5 text-brass-600" />
                    Add Staff Account
                  </h2>
                  <form onSubmit={handleAddStaff} className="mt-4 space-y-3">
                    <input
                      required
                      value={newStaff.name}
                      onChange={(e) => setNewStaff((p) => ({ ...p, name: e.target.value }))}
                      placeholder="Full name"
                      className="input-field"
                    />
                    <input
                      required
                      type="email"
                      value={newStaff.email}
                      onChange={(e) => setNewStaff((p) => ({ ...p, email: e.target.value }))}
                      placeholder="Email address"
                      className="input-field"
                    />
                    <input
                      value={newStaff.phone}
                      onChange={(e) => setNewStaff((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="Phone number"
                      className="input-field"
                    />
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={newStaff.password}
                      onChange={(e) => setNewStaff((p) => ({ ...p, password: e.target.value }))}
                      placeholder="Password (min 6 chars)"
                      className="input-field"
                    />
                    <select
                      value={newStaff.role}
                      onChange={(e) =>
                        setNewStaff((p) => ({
                          ...p,
                          role: e.target.value as 'WAITER' | 'KITCHEN' | 'ADMIN',
                        }))
                      }
                      className="input-field"
                    >
                      <option value="WAITER">Waiter / Staff</option>
                      <option value="KITCHEN">Kitchen Staff</option>
                      <option value="ADMIN">Restaurant Admin</option>
                    </select>
                    <button type="submit" className="btn-primary w-full">
                      Create Account
                    </button>
                  </form>
                </div>

                <div className="card overflow-hidden lg:col-span-2">
                  <div className="border-b border-cream-300 bg-cream-200/60 px-5 py-3.5">
                    <h2 className="font-serif text-lg font-semibold text-forest-900">
                      Team Directory ({staffList.length})
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-cream-200 text-[11px] uppercase tracking-wider text-stone-500">
                        <tr>
                          <th className="px-5 py-2.5">Name</th>
                          <th className="px-3 py-2.5">Role</th>
                          <th className="px-3 py-2.5 text-center">Status</th>
                          <th className="px-5 py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-cream-200">
                        {staffList.map((m) => (
                          <tr key={m.id}>
                            <td className="px-5 py-3">
                              <p className="font-semibold text-forest-900">{m.name}</p>
                              <p className="text-xs text-stone-500">{m.email}</p>
                            </td>
                            <td className="px-3 py-3">
                              <span className="rounded-full bg-forest-50 px-2.5 py-0.5 text-[11px] font-semibold text-forest-800">
                                {m.role}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-center">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                  m.isActive
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-stone-200 text-stone-600'
                                }`}
                              >
                                {m.isActive ? 'Active' : 'Disabled'}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-right">
                              <button
                                onClick={() => handleToggleStaffActive(m)}
                                className="rounded-lg border border-cream-300 px-2.5 py-1 text-xs font-medium text-forest-800 hover:bg-forest-50"
                              >
                                {m.isActive ? 'Disable' : 'Activate'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ORDER HISTORY TAB */}
            {tab === 'history' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-serif text-2xl font-semibold text-forest-900">
                    Order History ({filteredHistory.length})
                  </h2>
                  <div className="flex flex-wrap gap-1.5">
                    {['ALL', 'PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED', 'REJECTED'].map(
                      (st) => (
                        <button
                          key={st}
                          onClick={() => setHistoryFilter(st)}
                          className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                            historyFilter === st
                              ? 'bg-forest-700 text-cream-50'
                              : 'border border-cream-300 bg-cream-50 text-stone-600 hover:bg-forest-50'
                          }`}
                        >
                          {st}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="card overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-cream-300 bg-cream-200/70 text-[11px] uppercase tracking-wider text-forest-800">
                        <tr>
                          <th className="px-4 py-3">Order</th>
                          <th className="px-3 py-3">Table</th>
                          <th className="px-3 py-3">Diner</th>
                          <th className="px-3 py-3">Items</th>
                          <th className="px-3 py-3 text-center">Status</th>
                          <th className="px-4 py-3 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-cream-200">
                        {filteredHistory.map((ord) => (
                          <tr key={ord.id}>
                            <td className="px-4 py-3">
                              <p className="font-semibold text-forest-900">#{ord.orderNumber}</p>
                              <p className="text-[11px] text-stone-500">
                                {formatDateTime(ord.createdAt)}
                              </p>
                            </td>
                            <td className="px-3 py-3 font-medium">Table {ord.tableNumber}</td>
                            <td className="px-3 py-3 text-stone-700">{ord.customerName}</td>
                            <td className="px-3 py-3 text-xs text-stone-600">
                              {ord.items.map((i) => `${i.dishName} ×${i.quantity}`).join(', ')}
                            </td>
                            <td className="px-3 py-3 text-center">
                              <StatusBadge status={ord.status} compact />
                            </td>
                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-forest-900">
                              {formatCurrency(ord.totalAmount, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* RESTAURANT PROFILE TAB */}
            {tab === 'profile' && profileForm && (
              <div className="max-w-2xl space-y-6">
              <form onSubmit={handleSaveProfile} className="card space-y-4 p-6">
                <h2 className="font-serif text-2xl font-semibold text-forest-900">
                  Restaurant Profile
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold uppercase text-stone-500">
                      Restaurant Name
                    </label>
                    <input
                      required
                      value={profileForm.name}
                      onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                      className="input-field"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold uppercase text-stone-500">
                      Tagline
                    </label>
                    <input
                      value={profileForm.tagline || ''}
                      onChange={(e) => setProfileForm({ ...profileForm, tagline: e.target.value })}
                      className="input-field"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold uppercase text-stone-500">
                      Address
                    </label>
                    <input
                      value={profileForm.address || ''}
                      onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-stone-500">
                      Phone
                    </label>
                    <input
                      value={profileForm.phone || ''}
                      onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-stone-500">
                      Email
                    </label>
                    <input
                      value={profileForm.email || ''}
                      onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-stone-500">
                      Currency Symbol
                    </label>
                    <input
                      required
                      value={profileForm.currencySymbol}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, currencySymbol: e.target.value })
                      }
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-stone-500">
                      GST Tax Rate (%)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={30}
                      value={profileForm.taxRate}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          taxRate: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="input-field"
                    />
                    <p className="mt-1 text-[11px] text-stone-500">
                      Split equally on bills: {(Number(profileForm.taxRate || 0) / 2).toFixed(2).replace(/\.00$/, '')}% CGST + {(Number(profileForm.taxRate || 0) / 2).toFixed(2).replace(/\.00$/, '')}% SGST
                    </p>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-stone-500">
                      Service Charge (%)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={25}
                      value={profileForm.serviceChargeRate}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          serviceChargeRate: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-stone-500">
                      Opening Hours
                    </label>
                    <input
                      value={profileForm.openingHours || ''}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, openingHours: e.target.value })
                      }
                      className="input-field"
                    />
                  </div>
                </div>
                <button type="submit" className="btn-primary px-6">
                  Save Restaurant Profile
                </button>
              </form>

              <section className="card space-y-3 p-6">
                <h3 className="font-serif text-xl font-semibold text-forest-900">
                  Data Retention &amp; Privacy
                </h3>
                <ul className="space-y-1.5 text-sm text-stone-600">
                  <li>
                    • Expired / consumed <strong>OTP codes</strong> are automatically deleted after{' '}
                    <strong>24 hours</strong>.
                  </li>
                  <li>
                    • Inactive <strong>customer phone numbers</strong> are anonymized after{' '}
                    <strong>7 days</strong> while keeping bills, orders &amp; sales totals intact.
                  </li>
                  <li>
                    • Customer login cookies &amp; tokens expire automatically after{' '}
                    <strong>24 hours</strong>.
                  </li>
                </ul>
                <p className="text-xs text-stone-500">
                  Automated cleanup runs every 6 hours on the server.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={cleanupBusy}
                    onClick={handleRunPrivacyCleanup}
                    className="btn-secondary text-xs"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${cleanupBusy ? 'animate-spin' : ''}`} />
                    {cleanupBusy ? 'Running Cleanup…' : 'Run Privacy Cleanup Now'}
                  </button>
                  {lastCleanup && (
                    <span className="text-xs text-emerald-800">
                      Last run: {lastCleanup.deletedOtpRows} OTP row(s) removed,{' '}
                      {lastCleanup.anonymizedCustomers} phone(s) anonymized.
                    </span>
                  )}
                </div>
              </section>
              </div>
            )}
          </>
        )}
      </main>

      {/* Add / Edit Dish Modal */}
      {dishModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-forest-900/50 p-4 backdrop-blur-sm">
          <form onSubmit={handleSaveDish} className="card w-full max-w-md space-y-3 p-6 shadow-elevated">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-semibold text-forest-900">
                {dishModal.mode === 'edit' ? 'Edit Dish' : 'Add New Dish'}
              </h3>
              <button
                type="button"
                onClick={() => setDishModal(null)}
                className="text-stone-400 hover:text-forest-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-stone-500">
                Category
              </label>
              <select
                required
                value={dishForm.categoryId}
                onChange={(e) => setDishForm((p) => ({ ...p, categoryId: e.target.value }))}
                className="input-field"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <input
              required
              value={dishForm.name}
              onChange={(e) => setDishForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Dish name"
              className="input-field"
            />
            <textarea
              rows={2}
              value={dishForm.description}
              onChange={(e) => setDishForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Short appetizing description"
              className="input-field"
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-stone-500">
                  Price ({currency})
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  step="0.5"
                  value={dishForm.price}
                  onChange={(e) => setDishForm((p) => ({ ...p, price: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-stone-500">
                  Prep Time (min)
                </label>
                <input
                  type="number"
                  min={1}
                  value={dishForm.prepTimeMins}
                  onChange={(e) => setDishForm((p) => ({ ...p, prepTimeMins: e.target.value }))}
                  className="input-field"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <select
                value={dishForm.spiceLevel}
                onChange={(e) =>
                  setDishForm((p) => ({
                    ...p,
                    spiceLevel: e.target.value as 'MILD' | 'MEDIUM' | 'HOT',
                  }))
                }
                className="input-field"
              >
                <option value="MILD">Mild Spice</option>
                <option value="MEDIUM">Medium Spice</option>
                <option value="HOT">Hot & Spicy</option>
              </select>
              <label className="flex items-center gap-2 rounded-xl border border-cream-300 bg-white px-3 text-sm">
                <input
                  type="checkbox"
                  checked={dishForm.isVeg}
                  onChange={(e) => setDishForm((p) => ({ ...p, isVeg: e.target.checked }))}
                  className="accent-emerald-700"
                />
                Vegetarian
              </label>
            </div>

            <input
              value={dishForm.imageUrl}
              onChange={(e) => setDishForm((p) => ({ ...p, imageUrl: e.target.value }))}
              placeholder="/images/dishes/paneer-tikka.svg"
              className="input-field text-xs"
            />

            <label className="flex items-center gap-2 text-xs text-stone-600">
              <input
                type="checkbox"
                checked={dishForm.isFeatured}
                onChange={(e) => setDishForm((p) => ({ ...p, isFeatured: e.target.checked }))}
                className="accent-forest-700"
              />
              Mark as Chef Pick (featured badge on customer menu)
            </label>

            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setDishModal(null)} className="btn-secondary flex-1">
                Cancel
              </button>
              <button type="submit" className="btn-primary flex-1">
                {dishModal.mode === 'edit' ? 'Save Changes' : 'Add Dish'}
              </button>
            </div>
          </form>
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
