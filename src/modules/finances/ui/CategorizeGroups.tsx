/**
 * The fastest way to categorize: uncategorized operations grouped by description.
 * One choice creates a rule and classifies every matching operation, past and future.
 */
import { useMemo, useState } from 'react';
import { newId } from '../../../core/storage/recordStore';
import { Notice } from '../../../ui/primitives';
import { useFinance } from '../data/financeContext';
import { formatMoney } from '../domain/money';
import { normalizeText } from '../domain/text';
import type { Rule } from '../domain/types';

export function CategorizeGroups({ limit = 12 }: { limit?: number }) {
  const { data, setRules } = useFinance();
  const [done, setDone] = useState<string | null>(null);
  const groups = useMemo(() => {
    if (!data) return [];
    const m = new Map<string, { key: string; label: string; count: number; total: number; sign: 'in' | 'out' }>();
    for (const t of data.transactions) {
      if (t.kind === 'transfer' || t.categoryId) continue;
      const sign = t.amount < 0 ? 'out' : 'in';
      const key = `${normalizeText(t.description)}|${sign}`;
      const g = m.get(key) ?? { key, label: t.description, count: 0, total: 0, sign };
      g.count++;
      g.total += t.amount;
      m.set(key, g);
    }
    return [...m.values()].sort((a, b) => b.count - a.count || Math.abs(b.total) - Math.abs(a.total));
  }, [data]);
  if (!data) return null;
  if (!groups.length) return <Notice tone="good">Tout est catégorisé.</Notice>;

  async function apply(g: (typeof groups)[number], choice: string) {
    if (!data || !choice) return;
    const set: Rule['set'] = choice === '__transfer' ? { kind: 'transfer' } : { categoryId: choice };
    const rule: Rule = { id: newId(), match: { op: 'equals', value: g.label, sign: g.sign }, set, createdAt: new Date().toISOString() };
    const n = await setRules([rule, ...data.rules]);
    setDone(`${n} opération${n > 1 ? 's' : ''} classée${n > 1 ? 's' : ''}. La règle s’appliquera aux prochains imports.`);
  }

  const cats = data.categories.filter((c) => !c.archived);
  return (
    <div className="space-y-2">
      {done && <Notice tone="good">{done}</Notice>}
      <div className="divide-y divide-sep overflow-hidden rounded-2xl bg-surface">
        {groups.slice(0, limit).map((g) => (
          <div key={g.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px]">{g.label}</div>
              <div className="text-[13px] text-ink-2">{g.count} × · {formatMoney(g.total)}</div>
            </div>
            <select aria-label={`Catégorie pour ${g.label}`} defaultValue="" onChange={(e) => apply(g, e.target.value)}
              className="min-h-10 max-w-[50%] rounded-lg bg-surface-2 px-2 text-[14px]">
              <option value="" disabled>Classer…</option>
              <option value="__transfer">Virement entre mes comptes</option>
              {cats.filter((c) => c.kind === (g.sign === 'out' ? 'expense' : 'income')).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              {g.sign === 'in' && <optgroup label="Remboursement de…">{cats.filter((c) => c.kind === 'expense').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>}
            </select>
          </div>
        ))}
      </div>
      {groups.length > limit && <p className="px-4 text-[13px] text-ink-2">Et {groups.length - limit} autres descriptions.</p>}
    </div>
  );
}
