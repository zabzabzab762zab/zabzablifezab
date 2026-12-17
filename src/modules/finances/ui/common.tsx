/** Small finance UI pieces shared by the finance screens. */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { todayIso, addDays, formatShort } from '../domain/dates';
import { formatMoney, parseAmount } from '../domain/money';
import { periodContaining, type Period } from '../domain/period';
import type { Category, Cents } from '../domain/types';
import { useFinance } from '../data/financeContext';
import { Button } from '../../../ui/primitives';

export function Money({ cents, signed, className }: { cents: Cents; signed?: boolean; className?: string }) {
  const tone = signed ? (cents > 0 ? 'text-good' : cents < 0 ? 'text-ink' : 'text-ink-2') : '';
  return <span className={`tabular ${tone} ${className ?? ''}`}>{signed && cents > 0 ? '+' : ''}{formatMoney(cents)}</span>;
}

export function Dot({ color }: { color?: string }) {
  return <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: color ?? 'var(--ink-3)' }} />;
}

export function Bar({ ratio, color, warn }: { ratio: number; color?: string; warn?: 'warning' | 'danger' | null }) {
  const bg = warn === 'danger' ? 'var(--danger)' : warn === 'warning' ? 'var(--warning)' : (color ?? 'var(--accent)');
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2" role="presentation">
      <div className="h-full rounded-full transition-[width]" style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%`, background: bg }} />
    </div>
  );
}

/** Amount field: decimal keyboard on iPhone, accepts "12,5" or "12.50". */
export function MoneyInput({ label, value, onChange, autoFocus }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const invalid = value.trim() !== '' && parseAmount(value) === null;
  return (
    <label className="block">
      <span className="mb-1 block px-1 text-[13px] text-ink-2">{label}</span>
      <div className={`flex min-h-12 items-center rounded-xl border bg-surface px-4 ${invalid ? 'border-danger' : 'border-sep focus-within:border-accent'}`}>
        <input
          className="w-full bg-transparent text-[20px] font-semibold tabular text-ink outline-none"
          inputMode="decimal"
          autoComplete="off"
          autoFocus={autoFocus}
          placeholder="0,00"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <span className="text-ink-2">€</span>
      </div>
    </label>
  );
}

export function CategorySelect({ label = 'Catégorie', value, onChange, kind, categories, allowNone = true }: {
  label?: string;
  value: string | null;
  onChange: (v: string | null) => void;
  kind: 'expense' | 'income';
  categories: Category[];
  allowNone?: boolean;
}) {
  const list = categories.filter((c) => c.kind === kind && !c.archived);
  const roots = list.filter((c) => !c.parentId);
  return (
    <label className="block">
      <span className="mb-1 block px-1 text-[13px] text-ink-2">{label}</span>
      <select
        className="min-h-12 w-full rounded-xl border border-sep bg-surface px-3 text-ink outline-none focus:border-accent"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
      >
        {allowNone && <option value="">À catégoriser</option>}
        {roots.map((c) => [
          <option key={c.id} value={c.id}>{c.name}</option>,
          ...list.filter((s) => s.parentId === c.id).map((s) => <option key={s.id} value={s.id}>{'   ↳ ' + s.name}</option>),
        ])}
      </select>
    </label>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block px-1 text-[13px] text-ink-2">{label}</span>
      {children}
    </label>
  );
}
export const inputCls = 'min-h-12 w-full rounded-xl border border-sep bg-surface px-4 text-ink outline-none focus:border-accent';

/** Current period and navigation to previous ones. */
export function usePeriodNav(initialOffset = 0) {
  const { data } = useFinance();
  const [offset, setOffset] = useState(initialOffset);
  const today = todayIso();
  const period = useMemo<Period | null>(() => {
    if (!data) return null;
    let p = periodContaining(today, data.transactions, data.settings);
    for (let i = 0; i < offset; i++) p = periodContaining(addDays(p.start, -1), data.transactions, data.settings);
    return p;
  }, [data, offset, today]);
  return { period, offset, setOffset, today, isCurrent: offset === 0 };
}

export function PeriodNav({ period, offset, setOffset }: { period: Period; offset: number; setOffset: (n: number) => void }) {
  const label = `${formatShort(period.start)} – ${formatShort(addDays(period.end, -1))}${period.estimatedEnd && offset === 0 ? ' (estimée)' : ''}`;
  return (
    <div className="flex items-center justify-between rounded-2xl bg-surface px-1">
      <button type="button" aria-label="Période précédente" className="flex size-11 items-center justify-center text-accent" onClick={() => setOffset(offset + 1)}>
        <ChevronLeft size={22} />
      </button>
      <div className="text-center">
        <div className="text-[13px] text-ink-2">{offset === 0 ? 'Période de paie en cours' : `Il y a ${offset} période${offset > 1 ? 's' : ''}`}</div>
        <div className="text-[15px] font-semibold">{label}</div>
      </div>
      <button type="button" aria-label="Période suivante" disabled={offset === 0} className="flex size-11 items-center justify-center text-accent disabled:text-ink-3" onClick={() => setOffset(Math.max(0, offset - 1))}>
        <ChevronRight size={22} />
      </button>
    </div>
  );
}

export function StatTile({ label, cents, tone }: { label: string; cents: Cents; tone?: 'good' | 'danger' }) {
  return (
    <div className="rounded-2xl bg-surface p-3">
      <div className="text-[12px] text-ink-2">{label}</div>
      <div className={`mt-0.5 text-[17px] font-semibold tabular ${tone === 'good' ? 'text-good' : tone === 'danger' ? 'text-danger' : ''}`}>{formatMoney(cents)}</div>
    </div>
  );
}

export function Loading() {
  return <div className="p-8 text-center text-ink-2" aria-busy="true">Déchiffrement…</div>;
}

/** Two-step delete inside a sheet: first tap asks, second tap deletes. */
export function ConfirmDeleteButton({ label, confirmLabel, onConfirm }: { label: string; confirmLabel: string; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return <Button variant="plain" className="w-full text-danger" onClick={() => setAsking(true)}>{label}</Button>;
  return (
    <div className="space-y-2 rounded-xl bg-surface-2 p-3">
      <p className="text-[15px]">{confirmLabel}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="plain" onClick={() => setAsking(false)}>Annuler</Button>
        <Button variant="destructive" onClick={onConfirm}>Supprimer</Button>
      </div>
    </div>
  );
}
