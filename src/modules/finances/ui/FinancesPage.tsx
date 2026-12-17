/** Finances overview: one honest number first (reste à dépenser), then details. */
import { CalendarClock, Download, FileUp, HandCoins, List, PiggyBank, Settings2, Tags } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toCsv } from '../../../core/backup/csv';
import { saveFile } from '../../../core/backup/download';
import { Card, Group, Notice, Page, Row } from '../../../ui/primitives';
import { useFinance } from '../data/financeContext';
import { addDays, formatShort, todayIso } from '../domain/dates';
import { formatMoney } from '../domain/money';
import { inPeriod, periodContaining, previousPeriod, type Period } from '../domain/period';
import { budgetStatuses, categorySpending, recurringStatus, remainingToSpend, spendingByCategory, totals } from '../domain/summary';
import type { Transaction } from '../domain/types';
import { Bar, Dot, Loading, Money, PeriodNav, StatTile, usePeriodNav } from './common';
import { AddButton } from './TransactionsPage';
import { TransactionSheet } from './TransactionSheet';

const KIND_FR: Record<Transaction['kind'], string> = { expense: 'Dépense', income: 'Revenu', transfer: 'Virement interne', refund: 'Remboursement' };

export function FinancesPage() {
  const { data, categoryById } = useFinance();
  const { period, offset, setOffset, today, isCurrent } = usePeriodNav();
  const [adding, setAdding] = useState(false);
  const [showCalc, setShowCalc] = useState(false);

  const view = useMemo(() => {
    if (!data || !period) return null;
    const ptx = data.transactions.filter((t) => inPeriod(t, period));
    const prev = previousPeriod(period, data.transactions, data.settings);
    const prevTx = data.transactions.filter((t) => inPeriod(t, prev));
    const byCat = spendingByCategory(ptx);
    const prevByCat = spendingByCategory(prevTx);
    const parents = new Map<string | null, number>();
    for (const [id, v] of byCat) {
      const c = id ? categoryById.get(id) : undefined;
      const key = c?.parentId ?? id;
      parents.set(key, (parents.get(key) ?? 0) + v);
    }
    const cats = [...parents.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    // Last 4 periods for the trend.
    const history: { p: Period; spending: number; income: number }[] = [];
    let p = period;
    for (let i = 0; i < 4; i++) {
      const t = totals(data.transactions.filter((x) => inPeriod(x, p)));
      history.unshift({ p, spending: t.spending, income: t.income });
      p = previousPeriod(p, data.transactions, data.settings);
    }
    return {
      ptx,
      t: totals(ptx),
      cats,
      prevByCat,
      history,
      remaining: remainingToSpend(data.transactions, data.recurring.filter((r) => r.active), period, today, data.settings),
      fixed: recurringStatus(data.recurring.filter((r) => r.active), data.transactions, period, today),
      budgets: budgetStatuses(data.budgets, ptx, data.categories, data.settings.budgetAlertThresholds).filter((b) => b.level > 0),
      uncategorized: data.transactions.filter((x) => x.kind !== 'transfer' && !x.categoryId).length,
      pending: ptx.filter((x) => x.status === 'pending').length,
    };
  }, [data, period, today, categoryById]);

  if (!data || !period || !view) return <Loading />;

  if (data.transactions.length === 0)
    return (
      <Page title="Finances">
        <Card>
          <p className="text-[17px] font-semibold">Commence par importer ton relevé Revolut</p>
          <p className="mt-1 text-[15px] text-ink-2">L’app calcule ensuite ce qu’il te reste à dépenser jusqu’à ta prochaine paie. Tu peux aussi saisir des opérations à la main.</p>
        </Card>
        <Group>
          <Row icon={FileUp} label="Importer un relevé" href="/finances/import" />
          <Row icon={Settings2} iconColor="#8e8e93" label="Réglages des finances" href="/finances/reglages" />
        </Group>
        <AddButton onClick={() => setAdding(true)} />
        <TransactionSheet open={adding} tx={null} onClose={() => setAdding(false)} />
      </Page>
    );

  const r = view.remaining;
  const maxHist = Math.max(1, ...view.history.map((h) => Math.max(h.spending, h.income)));
  const upcomingFixed = view.fixed.filter((f) => f.status !== 'done').sort((a, b) => a.due.localeCompare(b.due));

  async function exportCsv() {
    const csv = toCsv(
      [...data!.transactions].sort((a, b) => a.date.localeCompare(b.date)),
      [
        { header: 'Date', value: (t) => t.date.replace('T', ' ') },
        { header: 'Description', value: (t) => t.description },
        { header: 'Montant', value: (t) => t.amount / 100 },
        { header: 'Type', value: (t) => KIND_FR[t.kind] },
        { header: 'Catégorie', value: (t) => (t.categoryId ? categoryById.get(t.categoryId)?.name : '') },
        { header: 'Compte', value: (t) => t.account },
        { header: 'Statut', value: (t) => (t.status === 'pending' ? 'En attente' : 'Effectuée') },
        { header: 'Note', value: (t) => t.note ?? '' },
      ],
    );
    await saveFile(`life-os-operations-${today}.csv`, csv, 'text/csv');
  }

  return (
    <Page title="Finances">
      <PeriodNav period={period} offset={offset} setOffset={setOffset} />

      {isCurrent && (
        <Card>
          <div className="text-[13px] text-ink-2">Reste à dépenser aujourd’hui</div>
          <div className={`text-[40px] leading-tight font-bold tabular ${r.perDay < 0 ? 'text-danger' : ''}`} data-testid="per-day">{formatMoney(r.perDay)}</div>
          <div className="text-[15px] text-ink-2">
            <Money cents={r.remaining} className={r.remaining < 0 ? 'text-danger' : 'text-ink'} /> pour {r.daysLeft} jour{r.daysLeft > 1 ? 's' : ''}
            {period.estimatedEnd ? ' (fin de période estimée)' : ''}
          </div>
          <button type="button" className="mt-2 min-h-11 text-[15px] text-accent" onClick={() => setShowCalc(!showCalc)} aria-expanded={showCalc}>
            {showCalc ? 'Masquer le calcul' : 'Voir le calcul'}
          </button>
          {showCalc && (
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 border-t border-sep pt-2 text-[15px]">
              <dt>Reçu cette période</dt><dd className="tabular">{formatMoney(r.received)}</dd>
              <dt>Revenus sûrs attendus</dt><dd className="tabular">+ {formatMoney(r.expectedIncome)}</dd>
              <dt>Déjà dépensé</dt><dd className="tabular">− {formatMoney(r.spent)}</dd>
              <dt>Charges fixes à venir</dt><dd className="tabular">− {formatMoney(r.upcomingFixed)}</dd>
              {r.savingsTarget > 0 && (<><dt>Épargne prévue</dt><dd className="tabular">− {formatMoney(r.savingsTarget)}</dd></>)}
              <dt className="font-semibold">Reste</dt><dd className="font-semibold tabular">{formatMoney(r.remaining)}</dd>
              {r.uncertainIncome > 0 && <dd className="col-span-2 text-[13px] text-ink-2">Non compté : {formatMoney(r.uncertainIncome)} d’aides incertaines.</dd>}
              <dd className="col-span-2 text-[13px] text-ink-2">Les virements entre tes comptes et poches ne comptent pas.</dd>
            </dl>
          )}
        </Card>
      )}

      <div className="grid grid-cols-3 gap-2">
        <StatTile label="Revenus" cents={view.t.income} tone="good" />
        <StatTile label="Dépenses" cents={view.t.spending} />
        <StatTile label="Solde" cents={view.t.income - view.t.spending} tone={view.t.income - view.t.spending < 0 ? 'danger' : undefined} />
      </div>

      {view.uncategorized > 0 && <Notice tone="warning"><a href="#/finances/import" className="underline">{view.uncategorized} opération{view.uncategorized > 1 ? 's' : ''} à catégoriser</a></Notice>}
      {view.pending > 0 && <Notice>{view.pending} paiement{view.pending > 1 ? 's' : ''} encore en attente chez Revolut (comptés quand même).</Notice>}
      {view.budgets.map((b) => (
        <Notice key={b.budget.categoryId} tone={b.level >= 100 ? 'danger' : 'warning'}>
          {categoryById.get(b.budget.categoryId)?.name ?? 'Budget'} : {Math.round(b.ratio * 100)} % du budget utilisé ({formatMoney(b.spent)} sur {formatMoney(b.budget.limit)}).
        </Notice>
      ))}

      {upcomingFixed.length > 0 && (
        <Group title="Charges et revenus fixes à venir">
          {upcomingFixed.slice(0, 6).map((f) => (
            <Row key={f.item.id + f.due} label={f.item.name}
              detail={<span className={f.status === 'late' ? 'text-danger' : ''}>{f.status === 'late' ? 'en retard · ' : ''}{formatShort(f.due)} · {f.item.kind === 'income' ? '+' : '−'}{formatMoney(f.item.amount)}</span>} />
          ))}
        </Group>
      )}

      <Group title="Dépenses par catégorie" footer="Comparé à la période précédente.">
        {view.cats.length === 0 && <Row label="Aucune dépense" />}
        {view.cats.map(([id, v]) => {
          const c = id ? categoryById.get(id) : undefined;
          const prev = id ? categorySpending(view.prevByCat, id, data.categories) : (view.prevByCat.get(null) ?? 0);
          const diff = v - prev;
          return (
            <a key={id ?? 'none'} href={`#/finances/transactions?categorie=${id ?? 'aucune'}${offset ? `&periode=${offset}` : ''}`} className="block px-4 py-2.5 active:bg-surface-2">
              <div className="flex items-center gap-2 text-[15px]">
                <Dot color={c?.color} />
                <span className="flex-1 truncate">{c?.name ?? 'À catégoriser'}</span>
                <span className="font-semibold tabular">{formatMoney(v)}</span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <Bar ratio={v / Math.max(1, view.t.spending)} color={c?.color ?? 'var(--ink-3)'} />
                <span className={`w-20 shrink-0 text-right text-[12px] tabular ${diff > 0 ? 'text-danger' : 'text-ink-2'}`}>{prev ? `${diff > 0 ? '+' : ''}${formatMoney(diff)}` : 'nouveau'}</span>
              </div>
            </a>
          );
        })}
      </Group>

      <Group title="Évolution (4 dernières périodes)">
        <div className="space-y-2 px-4 py-3">
          {view.history.map((h) => (
            <div key={h.p.start} className="text-[13px]">
              <div className="flex justify-between text-ink-2"><span>{formatShort(h.p.start)} – {formatShort(addDays(h.p.end, -1))}</span><span className="tabular">{formatMoney(h.spending)} dépensés</span></div>
              <div className="mt-1 space-y-0.5">
                <Bar ratio={h.income / maxHist} color="var(--good)" />
                <Bar ratio={h.spending / maxHist} color="var(--danger)" />
              </div>
            </div>
          ))}
          <p className="text-[12px] text-ink-2"><Dot color="var(--good)" /> revenus  <Dot color="var(--danger)" /> dépenses</p>
        </div>
      </Group>

      <Group>
        <Row icon={List} label="Toutes les opérations" href="/finances/transactions" />
        <Row icon={FileUp} label="Importer un relevé" href="/finances/import" />
        <Row icon={PiggyBank} iconColor="#ff9500" label="Budgets" href="/finances/budgets" />
        <Row icon={CalendarClock} iconColor="#5856d6" label="Charges et revenus fixes" href="/finances/fixes" />
        <Row icon={HandCoins} iconColor="#ff3b30" label="Dettes" href="/finances/dettes" />
        <Row icon={Tags} iconColor="#34aadc" label="Catégories et règles" href="/finances/categories" />
        <Row icon={Settings2} iconColor="#8e8e93" label="Réglages des finances" href="/finances/reglages" />
        <Row icon={Download} iconColor="#8e8e93" label="Exporter les opérations (CSV)" onClick={exportCsv} />
      </Group>

      <AddButton onClick={() => setAdding(true)} />
      <TransactionSheet open={adding} tx={null} onClose={() => setAdding(false)} />
    </Page>
  );
}

/** Small summary for the home screen. */
export function FinanceHomeCard() {
  const { data } = useFinance();
  const today = todayIso();
  const r = useMemo(() => {
    if (!data || data.transactions.length === 0) return null;
    const p = periodContaining(today, data.transactions, data.settings);
    return remainingToSpend(data.transactions, data.recurring.filter((x) => x.active), p, today, data.settings);
  }, [data, today]);
  if (!data) return null;
  return (
    <a href="#/finances" className="block rounded-2xl bg-surface p-4 active:opacity-80">
      <div className="text-[13px] text-ink-2">Reste à dépenser aujourd’hui</div>
      {r ? (
        <>
          <div className={`text-[32px] leading-tight font-bold tabular ${r.perDay < 0 ? 'text-danger' : ''}`}>{formatMoney(r.perDay)}</div>
          <div className="text-[15px] text-ink-2">{formatMoney(r.remaining)} jusqu’à la paie · {r.daysLeft} j</div>
        </>
      ) : (
        <div className="mt-1 text-[17px]">Importe ton relevé Revolut pour commencer →</div>
      )}
    </a>
  );
}
