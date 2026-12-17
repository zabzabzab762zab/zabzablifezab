/** Spending limits per category and per pay period. */
import { useMemo, useState } from 'react';
import { Button, Group, Notice, Page, Row, Sheet } from '../../../ui/primitives';
import { useFinance } from '../data/financeContext';
import { formatMoney, parseAmount } from '../domain/money';
import { inPeriod, previousPeriod } from '../domain/period';
import { budgetStatuses, categorySpending, spendingByCategory } from '../domain/summary';
import { Bar, CategorySelect, ConfirmDeleteButton, Loading, MoneyInput, usePeriodNav } from './common';

export function BudgetsPage() {
  const { data, setBudgets, categoryById } = useFinance();
  const { period } = usePeriodNav();
  const [edit, setEdit] = useState<{ categoryId: string | null; amount: string; isNew: boolean } | null>(null);

  /** Average spending per category over the 3 previous periods, as a starting point. */
  const average = useMemo(() => {
    if (!data || !period) return (_: string) => 0;
    const maps: Map<string | null, number>[] = [];
    let p = period;
    for (let i = 0; i < 3; i++) {
      p = previousPeriod(p, data.transactions, data.settings);
      const txs = data.transactions.filter((t) => inPeriod(t, p));
      if (txs.length) maps.push(spendingByCategory(txs));
    }
    return (id: string) => (maps.length ? Math.round(maps.reduce((s, m) => s + categorySpending(m, id, data.categories), 0) / maps.length) : 0);
  }, [data, period]);

  if (!data || !period) return <Loading />;
  const statuses = budgetStatuses(data.budgets, data.transactions.filter((t) => inPeriod(t, period)), data.categories, data.settings.budgetAlertThresholds);
  const total = data.budgets.reduce((s, b) => s + b.limit, 0);

  async function save() {
    if (!edit?.categoryId) return;
    const limit = parseAmount(edit.amount);
    if (limit === null || limit <= 0) return;
    const others = data!.budgets.filter((b) => b.categoryId !== edit.categoryId);
    await setBudgets([...others, { categoryId: edit.categoryId, limit: Math.abs(limit) }]);
    setEdit(null);
  }
  async function remove(id: string) {
    await setBudgets(data!.budgets.filter((b) => b.categoryId !== id));
    setEdit(null);
  }
  const avg = edit?.categoryId ? average(edit.categoryId) : 0;

  return (
    <Page title="Budgets" subtitle="Limites par période de paie" back={{ label: 'Finances', href: '/finances' }}>
      {data.budgets.length === 0 && <Notice>Fixe une limite pour les catégories où tu dépenses trop (restaurants, shopping…). Tu seras alerté à {data.settings.budgetAlertThresholds.join(', ')} %.</Notice>}
      {statuses.length > 0 && (
        <Group footer={`Total des budgets : ${formatMoney(total)} par période.`}>
          {statuses.map((s) => {
            const c = categoryById.get(s.budget.categoryId);
            return (
              <button key={s.budget.categoryId} type="button" className="block w-full px-4 py-3 text-left active:bg-surface-2"
                onClick={() => setEdit({ categoryId: s.budget.categoryId, amount: String(s.budget.limit / 100).replace('.', ','), isNew: false })}>
                <div className="flex justify-between text-[15px]">
                  <span>{c?.name ?? 'Catégorie supprimée'}</span>
                  <span className="tabular"><b>{formatMoney(s.spent)}</b> / {formatMoney(s.budget.limit)}</span>
                </div>
                <div className="mt-1.5"><Bar ratio={s.ratio} color={c?.color} warn={s.level >= 100 ? 'danger' : s.level >= 75 ? 'warning' : null} /></div>
                <div className={`mt-1 text-[13px] ${s.left < 0 ? 'text-danger' : 'text-ink-2'}`}>{s.left < 0 ? `Dépassé de ${formatMoney(-s.left)}` : `Reste ${formatMoney(s.left)}`}</div>
              </button>
            );
          })}
        </Group>
      )}
      <Group>
        <Row label="Ajouter un budget" onClick={() => setEdit({ categoryId: null, amount: '', isNew: true })} />
      </Group>
      <Sheet open={edit !== null} onClose={() => setEdit(null)} title={edit?.isNew ? 'Nouveau budget' : 'Modifier le budget'}>
        {edit && (
          <>
            <CategorySelect label="Catégorie" kind="expense" categories={data.categories} value={edit.categoryId}
              onChange={(v) => setEdit({ ...edit, categoryId: v, amount: edit.amount || (v && average(v) ? String(Math.ceil(average(v) / 100)) : '') })} />
            <MoneyInput label="Limite par période" value={edit.amount} onChange={(v) => setEdit({ ...edit, amount: v })} />
            {edit.categoryId && <p className="px-1 text-[13px] text-ink-2">{avg ? `Moyenne des 3 dernières périodes : ${formatMoney(avg)}.` : 'Pas encore d’historique pour cette catégorie.'}</p>}
            <Button className="w-full" disabled={!edit.categoryId || !(parseAmount(edit.amount) ?? 0)} onClick={save}>Enregistrer</Button>
            {!edit.isNew && edit.categoryId && <ConfirmDeleteButton label="Supprimer ce budget" confirmLabel="Supprimer ce budget ? Tes opérations ne sont pas touchées." onConfirm={() => remove(edit.categoryId!)} />}
          </>
        )}
      </Sheet>
    </Page>
  );
}
