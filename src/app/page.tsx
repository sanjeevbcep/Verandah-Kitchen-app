'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ChefHat,
  ClipboardList,
  LayoutDashboard,
  QrCode,
  ShieldCheck,
  Smartphone,
  Users,
  UtensilsCrossed,
  ArrowRight,
  KeyRound,
} from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { LiveIndicator } from '@/components/StatusBadge';
import { QrModal } from '@/components/QrModal';
import { useRealtime } from '@/hooks/useRealtime';
import type { TableDTO } from '@/lib/types';

export default function HomePage() {
  const [tables, setTables] = useState<TableDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);
  const [qrTable, setQrTable] = useState<TableDTO | null>(null);

  const loadTables = useCallback(async () => {
    try {
      const res = await fetch('/api/tables', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        setDbError(json.error || 'Database not connected yet');
      } else {
        setDbError(null);
        setTables(json.tables || []);
      }
    } catch {
      setDbError('Could not connect to server API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTables();
  }, [loadTables]);

  const { connected } = useRealtime(['staff', 'admin'], () => {
    loadTables();
  });

  const activeCount = tables.filter((t) => t.status === 'ACTIVE').length;

  return (
    <div className="min-h-screen bg-cream-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-cream-300 bg-cream-100/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <p className="font-serif text-lg font-semibold leading-tight text-forest-900">
                The Verandah Kitchen
              </p>
              <p className="text-[11px] uppercase tracking-[0.16em] text-brass-600">
                QR Table Ordering Suite
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <LiveIndicator connected={connected} />
            <Link href="/staff" className="btn-secondary hidden px-3.5 py-2 text-xs sm:inline-flex">
              Staff Portal
            </Link>
            <Link href="/admin" className="btn-primary px-3.5 py-2 text-xs">
              Admin
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-forest-800 bg-forest-800 px-6 py-10 text-cream-50 shadow-elevated sm:px-10 sm:py-14">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brass-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-forest-500/30 blur-3xl" />

          <div className="relative max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brass-400/40 bg-forest-900/60 px-3 py-1 text-xs font-medium text-brass-200">
              <QrCode className="h-3.5 w-3.5" />
              Scan · Share · Order · Dine
            </span>
            <h1 className="mt-4 font-serif text-3xl font-semibold leading-tight sm:text-5xl">
              Effortless table ordering for diners, floor staff &amp; kitchen.
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-forest-100 sm:text-base">
              First diner scans a table QR to become the Table Host and receives a 4-digit joining
              code. Friends join the shared session with individual carts, staff confirms before the
              kitchen fires, and itemized bills update in real time.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/t/1"
                className="inline-flex items-center gap-2 rounded-xl bg-brass-400 px-5 py-3 text-sm font-semibold text-forest-900 transition hover:bg-brass-200"
              >
                <Smartphone className="h-4 w-4" />
                Try Customer View (Table 1)
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/staff"
                className="inline-flex items-center gap-2 rounded-xl border border-forest-400/50 bg-forest-700/70 px-5 py-3 text-sm font-medium text-cream-50 transition hover:bg-forest-600"
              >
                Open Staff Dashboard
              </Link>
            </div>
          </div>
        </section>

        {/* Role Dashboards */}
        <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              href: '/t/1',
              icon: Smartphone,
              title: 'Customer App',
              desc: 'Mobile-first QR menu, OTP login, shared table & individual cart.',
              badge: 'Demo OTP: 123456',
            },
            {
              href: '/staff',
              icon: ClipboardList,
              title: 'Staff Dashboard',
              desc: 'Confirm or reject orders, mark served, manage tables & close bills.',
              badge: 'waiter@verandah.local',
            },
            {
              href: '/kitchen',
              icon: ChefHat,
              title: 'Kitchen Display',
              desc: 'Real-time queue of confirmed orders only. Start prep & mark ready.',
              badge: 'kitchen@verandah.local',
            },
            {
              href: '/admin',
              icon: LayoutDashboard,
              title: 'Admin Console',
              desc: 'Menu & prices, 20 tables, QR printables, staff & sales reports.',
              badge: 'admin@verandah.local',
            },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="card group flex flex-col justify-between p-5 transition hover:-translate-y-0.5 hover:border-forest-300 hover:shadow-card"
            >
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-50 text-forest-700 transition group-hover:bg-forest-700 group-hover:text-cream-50">
                  <item.icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 font-serif text-lg font-semibold text-forest-900">
                  {item.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">{item.desc}</p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-cream-200 pt-3">
                <span className="font-mono text-[10px] font-medium text-brass-600">
                  {item.badge}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-forest-600 transition group-hover:translate-x-0.5" />
              </div>
            </Link>
          ))}
        </section>

        {/* Live Table QR Simulator */}
        <section className="mt-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brass-600">
                Simulate Scanning a QR Code
              </p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-forest-900">
                Restaurant Tables ({tables.length || 20})
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs text-stone-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-cream-400 bg-white" />
                Available ({Math.max(0, tables.length - activeCount)})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-forest-600" />
                Active ({activeCount})
              </span>
            </div>
          </div>

          {dbError ? (
            <div className="card mt-4 border-amber-200 bg-amber-50/70 p-6">
              <h3 className="font-serif text-lg font-semibold text-amber-900">
                Database setup needed
              </h3>
              <p className="mt-1 text-sm text-amber-800">
                {dbError}. Make sure PostgreSQL is running and run the setup command:
              </p>
              <pre className="mt-3 overflow-x-auto rounded-xl bg-forest-900 p-3 font-mono text-xs text-cream-50">
                npm run db:setup
              </pre>
            </div>
          ) : loading ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i} className="card h-28 animate-pulse bg-cream-200/70" />
              ))}
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {tables.map((t) => {
                const isActive = t.status === 'ACTIVE';
                return (
                  <div
                    key={t.id}
                    className={`card flex flex-col justify-between p-4 transition ${
                      isActive
                        ? 'border-forest-500 bg-forest-50/70 shadow-card'
                        : 'hover:border-forest-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-serif text-base font-semibold text-forest-900">
                          {t.label}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {t.section} · {t.capacity} seats
                        </p>
                      </div>
                      <button
                        onClick={() => setQrTable(t)}
                        className="rounded-lg border border-cream-300 bg-white p-1.5 text-forest-700 transition hover:bg-forest-700 hover:text-cream-50"
                        title={`View QR for ${t.label}`}
                      >
                        <QrCode className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          isActive
                            ? 'bg-forest-700 text-cream-50'
                            : 'bg-cream-200 text-stone-700'
                        }`}
                      >
                        {isActive ? (
                          <>
                            <Users className="h-2.5 w-2.5" />
                            {t.activeSession?.dinerCount ?? 1} dining
                          </>
                        ) : (
                          'Available'
                        )}
                      </span>
                      <Link
                        href={`/t/${t.tableNumber}`}
                        className="text-xs font-semibold text-forest-700 hover:text-forest-900"
                      >
                        Scan →
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Demo Walkthrough */}
        <section className="mt-10 grid gap-4 md:grid-cols-3">
          <div className="card p-5">
            <div className="flex items-center gap-2 text-forest-800">
              <KeyRound className="h-4 w-4 text-brass-600" />
              <h3 className="font-serif text-base font-semibold">Demo Credentials</h3>
            </div>
            <ul className="mt-3 space-y-1.5 text-xs text-stone-700">
              <li>
                <strong>Customer OTP:</strong>{' '}
                <code className="rounded bg-cream-200 px-1.5 py-0.5 font-mono">123456</code> (any
                10-digit phone)
              </li>
              <li>
                <strong>Waiter / Staff:</strong>{' '}
                <code className="rounded bg-cream-200 px-1 py-0.5 font-mono">
                  waiter@verandah.local
                </code>{' '}
                / <code>staff123</code>
              </li>
              <li>
                <strong>Kitchen Display:</strong>{' '}
                <code className="rounded bg-cream-200 px-1 py-0.5 font-mono">
                  kitchen@verandah.local
                </code>{' '}
                / <code>kitchen123</code>
              </li>
              <li>
                <strong>Restaurant Admin:</strong>{' '}
                <code className="rounded bg-cream-200 px-1 py-0.5 font-mono">
                  admin@verandah.local
                </code>{' '}
                / <code>admin123</code>
              </li>
            </ul>
          </div>

          <div className="card p-5">
            <div className="flex items-center gap-2 text-forest-800">
              <Users className="h-4 w-4 text-brass-600" />
              <h3 className="font-serif text-base font-semibold">Test Multiple Diners</h3>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-stone-600">
              Open <code className="rounded bg-cream-200 px-1 py-0.5">/t/1</code> in two browser
              tabs or separate windows. First diner gets a <strong>4-digit Table Host code</strong>.
              Second diner enters that code to share the session while keeping an individual cart.
              You can also use the in-app <strong>Switch Diner</strong> control!
            </p>
          </div>

          <div className="card p-5">
            <div className="flex items-center gap-2 text-forest-800">
              <ShieldCheck className="h-4 w-4 text-brass-600" />
              <h3 className="font-serif text-base font-semibold">End-to-End Business Rules</h3>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-stone-600">
              Orders stay <strong>Pending</strong> until Staff confirms. Only{' '}
              <strong>Confirmed</strong> orders reach the Kitchen Display. Tables cannot close while
              orders are open. Rejected orders are excluded from the final itemized bill, which
              persists after closure.
            </p>
          </div>
        </section>
      </main>

      <footer className="mt-10 border-t border-cream-300 bg-cream-50 py-6 text-center text-xs text-stone-500">
        <span className="inline-flex items-center gap-1.5">
          <UtensilsCrossed className="h-3.5 w-3.5 text-forest-700" />
          The Verandah Kitchen · Full-Stack QR Restaurant Ordering · PostgreSQL + Prisma + WebSockets
        </span>
      </footer>

      {qrTable && (
        <QrModal
          tableNumber={qrTable.tableNumber}
          label={qrTable.label}
          onClose={() => setQrTable(null)}
        />
      )}
    </div>
  );
}
