'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Lock } from 'lucide-react';
import { BrandMark } from './BrandMark';

interface StaffLoginCardProps {
  title: string;
  subtitle: string;
  defaultEmail: string;
  defaultPassword: string;
  roleHint: string;
  onSuccess: () => void;
}

export function StaffLoginCard({
  title,
  subtitle,
  defaultEmail,
  defaultPassword,
  roleHint,
  onSuccess,
}: StaffLoginCardProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/staff/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Sign in failed');
      } else {
        onSuccess();
      }
    } catch {
      setError('Network error while signing in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream-100 px-4 py-10">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-forest-700 hover:text-forest-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Restaurant Hub
        </Link>

        <div className="card p-7 shadow-card">
          <div className="mb-6 flex flex-col items-center text-center">
            <BrandMark />
            <h1 className="mt-4 font-serif text-2xl font-semibold text-forest-900">
              {title}
            </h1>
            <p className="mt-1 text-sm text-stone-500">{subtitle}</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-600">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={defaultEmail}
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-600">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input-field"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            )}

            <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
              <Lock className="h-4 w-4" />
              {submitting ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          <div className="mt-6 rounded-xl border border-brass-200 bg-brass-100/70 p-3.5 text-xs text-forest-900">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-brass-600">Localhost Demo ({roleHint})</p>
                <p className="mt-0.5 font-mono text-[11px] text-stone-700">
                  {defaultEmail} / {defaultPassword}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEmail(defaultEmail);
                  setPassword(defaultPassword);
                }}
                className="shrink-0 rounded-lg bg-forest-700 px-2.5 py-1.5 text-[11px] font-medium text-cream-50 hover:bg-forest-800"
              >
                Auto-fill
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
