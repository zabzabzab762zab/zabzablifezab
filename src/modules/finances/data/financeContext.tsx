/**
 * Finance state, loaded from the encrypted store once unlocked and kept in memory.
 * Every change is written to the store first, then shown.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useVault } from '../../../app/vaultContext';
import { newId, type RecordStore } from '../../../core/storage/recordStore';
import { reapplyRules } from '../domain/classify';
import { DEFAULT_CATEGORIES, defaultSettings } from '../domain/defaults';
import type { Budget, Category, Debt, FinanceData, FinanceSettings, Recurring, Rule, Transaction } from '../domain/types';

export const T = {
  tx: 'fin.tx',
  categories: 'fin.categories',
  rules: 'fin.rules',
  recurring: 'fin.recurring',
  debts: 'fin.debts',
  budgets: 'fin.budgets',
  settings: 'fin.settings',
} as const;
const MAIN = 'main';

async function loadList<X>(store: RecordStore, type: string, fallback: X): Promise<X> {
  return (await store.get<X>(type, MAIN))?.data ?? fallback;
}

export async function loadFinance(store: RecordStore): Promise<FinanceData> {
  const [txs, categories, rules, recurring, debts, budgets, settings] = await Promise.all([
    store.list<Transaction>(T.tx),
    loadList<Category[]>(store, T.categories, DEFAULT_CATEGORIES),
    loadList<Rule[]>(store, T.rules, []),
    loadList<Recurring[]>(store, T.recurring, []),
    loadList<Debt[]>(store, T.debts, []),
    loadList<Budget[]>(store, T.budgets, []),
    loadList<FinanceSettings>(store, T.settings, defaultSettings()),
  ]);
  // New default categories added by app updates are merged in; the user's edits win.
  const known = new Set(categories.map((c) => c.id));
  const mergedCats = [...categories, ...DEFAULT_CATEGORIES.filter((c) => !known.has(c.id))];
  return {
    transactions: txs.map((r) => r.data).sort((a, b) => b.date.localeCompare(a.date)),
    categories: mergedCats,
    rules,
    recurring,
    debts,
    budgets,
    settings: { ...defaultSettings(), ...settings },
  };
}

interface FinanceCtx {
  data: FinanceData | null;
  loading: boolean;
  saveTransactions: (txs: Transaction[]) => Promise<void>;
  deleteTransactions: (ids: string[]) => Promise<void>;
  setCategories: (c: Category[]) => Promise<void>;
  setRules: (r: Rule[], reapply?: boolean) => Promise<number>;
  setRecurring: (r: Recurring[]) => Promise<void>;
  setDebts: (d: Debt[]) => Promise<void>;
  setBudgets: (b: Budget[]) => Promise<void>;
  setSettings: (s: FinanceSettings) => Promise<void>;
  categoryById: Map<string, Category>;
}

const Ctx = createContext<FinanceCtx | null>(null);

export function FinanceProvider({ children }: { children: ReactNode }) {
  const { store } = useVault();
  const [data, setData] = useState<FinanceData | null>(null);

  useEffect(() => {
    let alive = true;
    setData(null);
    if (store) void loadFinance(store).then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, [store]);

  const need = () => {
    if (!store || !data) throw new Error('Finance not loaded');
    return { store, data };
  };

  const saveTransactions = useCallback(
    async (txs: Transaction[]) => {
      const { store } = need();
      await store.putMany(T.tx, txs.map((t) => ({ id: t.id, data: t })));
      setData((d) => {
        if (!d) return d;
        const byId = new Map(d.transactions.map((t) => [t.id, t]));
        for (const t of txs) byId.set(t.id, t);
        return { ...d, transactions: [...byId.values()].sort((a, b) => b.date.localeCompare(a.date)) };
      });
    },
    [store, data],
  );

  const deleteTransactions = useCallback(
    async (ids: string[]) => {
      const { store } = need();
      await store.removeMany(T.tx, ids);
      const gone = new Set(ids);
      setData((d) => (d ? { ...d, transactions: d.transactions.filter((t) => !gone.has(t.id)) } : d));
    },
    [store, data],
  );

  const setList = useCallback(
    <K extends keyof FinanceData>(key: K, type: string) =>
      async (value: FinanceData[K]) => {
        const { store } = need();
        await store.put(type, MAIN, value);
        setData((d) => (d ? { ...d, [key]: value } : d));
      },
    [store, data],
  );

  const setRules = useCallback(
    async (rules: Rule[], reapply = true) => {
      const { store, data } = need();
      await store.put(T.rules, MAIN, rules);
      let changed: Transaction[] = [];
      if (reapply) {
        const next = reapplyRules(data.transactions, rules, data.categories);
        changed = next.filter((t, i) => t !== data.transactions[i]);
        if (changed.length) await store.putMany(T.tx, changed.map((t) => ({ id: t.id, data: t })));
        setData((d) => (d ? { ...d, rules, transactions: next } : d));
      } else setData((d) => (d ? { ...d, rules } : d));
      return changed.length;
    },
    [store, data],
  );

  const categoryById = useMemo(() => new Map((data?.categories ?? DEFAULT_CATEGORIES).map((c) => [c.id, c])), [data?.categories]);

  const value: FinanceCtx = {
    data,
    loading: !data,
    saveTransactions,
    deleteTransactions,
    setCategories: setList('categories', T.categories),
    setRules,
    setRecurring: setList('recurring', T.recurring),
    setDebts: setList('debts', T.debts),
    setBudgets: setList('budgets', T.budgets),
    setSettings: setList('settings', T.settings),
    categoryById,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFinance(): FinanceCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useFinance outside FinanceProvider');
  return v;
}

export { newId };
