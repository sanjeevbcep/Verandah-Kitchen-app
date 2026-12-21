'use client';

export function BrandMark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dim =
    size === 'sm' ? 'h-8 w-8 text-sm' : size === 'lg' ? 'h-12 w-12 text-xl' : 'h-10 w-10 text-base';
  return (
    <div
      className={`inline-flex ${dim} items-center justify-center rounded-xl bg-forest-700 font-serif font-semibold text-cream-50 shadow-soft ring-1 ring-brass-400/40`}
    >
      V
    </div>
  );
}

export function VegIndicator({ isVeg }: { isVeg: boolean }) {
  return (
    <span
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border ${
        isVeg ? 'border-emerald-700' : 'border-rose-700'
      }`}
      title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
    >
      <span
        className={`h-2 w-2 rounded-full ${isVeg ? 'bg-emerald-700' : 'bg-rose-700'}`}
      />
    </span>
  );
}
