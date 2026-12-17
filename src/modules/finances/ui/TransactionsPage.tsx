import { Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Page } from '../../../ui/primitives';
import { useFinance } from '../data/financeContext';
import { formatLong } from '../domain/dates';
import { inPeriod } from '../domain/period';
import { normalizeText } from '../domain/text';
import type { Transaction, TxKind } from '../domain/types';
import { Dot, Loading, Money, PeriodNav, usePeriodNav } from './common';
import { TransactionSheet } from './TransactionSheet';

type Filter = 'all' | TxKind | 'uncategorized' | 'pending';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Tout' },
  { id: 'expense', label: 'Dépenses' },
  { id: 'income', label: 'Revenus' },
  { id: 'uncategorized', label: 'À catégoriser' },
  { id: 'transfer', label: 'Virements' },
  { id: 'refund', label: 'Remboursements' },
  { id: 'pending', label: 'En attente' },
];

export function TransactionsPage() {
  const { data, categoryById } = useFinance();
  const params = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const nav = usePeriodNav(Number(params.get('periode')) || 0);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>(() =>
    params.get('filtre') === 'a-categoriser' || params.get('categorie') === 'aucune' ? 'uncategorized' : 'all',
  );
  const [categoryId, setCategoryId] = useState<string>(() => (params.get('categorie') && params.get('categorie') !== 'aucune' ? params.get('categorie')! : ''));
  const [wholeHistory, setWholeHistory] = useState(false);
  const [open, setOpen] = useState<Transaction | null | 'new'>(null);

  const list = useMemo(() => {
    if (!data || !nav.period) return [];
    const nq = normalizeText(q);
    return data.transactions.filter((t) => {
      if (!wholeHistory && !inPeriod(t, nav.period!)) return false;
      if (filter === 'uncategorized' && (t.kind === 'transfer' || t.categoryId)) return false;
      if (filter === 'pending' && t.status !== 'pending') return false;
      if (filter !== 'all' && filter !== 'uncategorized' && filter !== 'pending' && t.kind !== filter) return false;
      if (categoryId && t.categoryId !== categoryId && categoryById.get(t.categoryId ?? '')?.parentId !== categoryId) return false;
      if (nq && !normalizeText(`${t.description} ${t.note ?? ''} ${categoryById.get(t.categoryId ?? '')?.name ?? ''}`).includes(nq)) return false;
      return true;
    });
  }, [data, nav.period, q, filter, categoryId, wholeHistory, categoryById]);

  if (!data || !nav.period) return <Loading />;
  const groups = new Map<string, Transaction[]>();
  for (const t of list.slice(0, 600)) groups.set(t.date.slice(0, 10), [...(groups.get(t.date.slice(0, 10)) ?? []), t]);

  return (
    <Page title="Opérations" back={{ label: 'Finances', href: '/finances' }}>
      <div className="space-y-3">
        <label className="flex min-h-11 items-center gap-2 rounded-xl bg-surface-2 px-3">
          <Search size={18} className="text-ink-3" />
          <input className="w-full bg-transparent outline-none" placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher" />
        </label>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Filtres">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} onClick={() => setFilter(f.id)}
              className={`min-h-9 shrink-0 rounded-full px-3.5 text-[14px] ${filter === f.id ? 'bg-accent text-accent-ink' : 'bg-surface text-ink'}`}>
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <select aria-label="Filtrer par catégorie" className="min-h-10 min-w-0 flex-1 rounded-xl bg-surface px-3 text-[15px]" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Toutes les catégories</option>
            {data.categories.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button type="button" onClick={() => setWholeHistory(!wholeHistory)} className={`min-h-10 shrink-0 rounded-xl px-3 text-[14px] ${wholeHistory ? 'bg-accent-soft text-accent' : 'bg-surface'}`}>
            {wholeHistory ? 'Tout l’historique' : 'Cette période'}
          </button>
        </div>
        {!wholeHistory && <PeriodNav {...nav} period={nav.period} />}
      </div>

      {list.length === 0 ? (
        <p className="py-10 text-center text-ink-2">Aucune opération.</p>
      ) : (
        [...groups].map(([day, txs]) => (
          <section key={day}>
            <h2 className="mb-1 px-4 text-[13px] text-ink-2">{formatLong(day)}</h2>
            <div className="divide-y divide-sep overflow-hidden rounded-2xl bg-surface">
              {txs.map((t) => {
                const cat = categoryById.get(t.categoryId ?? '');
                return (
                  <button key={t.id} type="button" onClick={() => setOpen(t)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-surface-2">
                    <Dot color={t.kind === 'transfer' ? 'var(--ink-3)' : cat?.color} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px]">{t.description}</span>
                      <span className="block truncate text-[13px] text-ink-2">
                        {t.kind === 'transfer' ? 'Virement entre mes comptes' : t.kind === 'refund' ? `Remboursement · ${cat?.name ?? ''}` : (cat?.name ?? 'À catégoriser')}
                        {t.status === 'pending' ? ' · en attente' : ''}
                      </span>
                    </span>
                    <Money cents={t.amount} signed className={`text-[16px] ${t.kind === 'transfer' ? '!text-ink-3' : ''}`} />
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}
      {list.length > 600 && <p className="text-center text-[13px] text-ink-2">600 premières opérations affichées. Affine ta recherche.</p>}
      <AddButton onClick={() => setOpen('new')} />
      <TransactionSheet open={open !== null} tx={open === 'new' ? null : open} onClose={() => setOpen(null)} />
    </Page>
  );
}

export function AddButton({ onClick }: { onClick: () => void }) {
  return (
    <>
    <div aria-hidden className="h-16" />
    <button type="button" aria-label="Ajouter une opération" onClick={onClick}
      className="fixed right-5 bottom-[calc(76px+env(safe-area-inset-bottom))] z-30 flex size-14 items-center justify-center rounded-full bg-accent text-accent-ink shadow-lg active:opacity-80 md:bottom-8">
      <Plus size={28} />
    </button>
    </>
  );
}
