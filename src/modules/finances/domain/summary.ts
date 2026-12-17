/**
 * Period figures. Rules that keep totals honest:
 *  - transfers between my own accounts are never income nor spending;
 *  - a refund reduces spending in its category (it is not income);
 *  - pending card payments count (the money is already gone), and are flagged.
 */
import { addDays, dayInMonth, type IsoDate } from './dates';
import { daysLeft, inPeriod, type Period } from './period';
import { normalizeText } from './text';
import type { Budget, Category, Cents, FinanceSettings, Recurring, Transaction } from './types';

export interface Totals {
  income: Cents;
  spending: Cents;
  refunds: Cents;
  net: Cents;
  transfersCount: number;
  pendingCount: number;
  uncategorizedCount: number;
}

export function totals(txs: Transaction[]): Totals {
  const r: Totals = { income: 0, spending: 0, refunds: 0, net: 0, transfersCount: 0, pendingCount: 0, uncategorizedCount: 0 };
  for (const t of txs) {
    if (t.status === 'pending') r.pendingCount++;
    if (t.kind === 'transfer') {
      r.transfersCount++;
      continue;
    }
    if (t.categoryId === null) r.uncategorizedCount++;
    if (t.kind === 'income') r.income += t.amount;
    else if (t.kind === 'expense') r.spending += -t.amount;
    else if (t.kind === 'refund') r.refunds += t.amount;
  }
  r.spending -= r.refunds;
  r.net = r.income - r.spending;
  return r;
}

/** Net spending per expense category (refunds deducted). Key null = "à catégoriser". */
export function spendingByCategory(txs: Transaction[]): Map<string | null, Cents> {
  const m = new Map<string | null, Cents>();
  for (const t of txs) {
    if (t.kind !== 'expense' && t.kind !== 'refund') continue;
    m.set(t.categoryId, (m.get(t.categoryId) ?? 0) - t.amount);
  }
  return m;
}

export function incomeByCategory(txs: Transaction[]): Map<string | null, Cents> {
  const m = new Map<string | null, Cents>();
  for (const t of txs) if (t.kind === 'income') m.set(t.categoryId, (m.get(t.categoryId) ?? 0) + t.amount);
  return m;
}

/** Spending of a category including its sub-categories. */
export function categorySpending(byCat: Map<string | null, Cents>, categoryId: string, categories: Category[]): Cents {
  const ids = new Set([categoryId, ...categories.filter((c) => c.parentId === categoryId).map((c) => c.id)]);
  let sum = 0;
  for (const [k, v] of byCat) if (k && ids.has(k)) sum += v;
  return sum;
}

/* ---------- Recurring charges and incomes ---------- */

export function occurrencesInPeriod(r: Recurring, p: Period): IsoDate[] {
  const out: IsoDate[] = [];
  const startY = Number(p.start.slice(0, 4));
  const startM = Number(p.start.slice(5, 7));
  for (let k = -1; k <= 2; k++) {
    const mIdx = startM - 1 + k;
    const y = startY + Math.floor(mIdx / 12);
    const m = ((mIdx % 12) + 12) % 12 + 1;
    if (r.frequency === 'weekly') continue;
    const d = dayInMonth(y, m, r.dayOfMonth);
    if (d < p.start || d >= p.end) continue;
    if (r.frequency !== 'monthly') {
      const anchor = r.startDate ?? d;
      const monthsFromAnchor = (y - Number(anchor.slice(0, 4))) * 12 + (m - Number(anchor.slice(5, 7)));
      const step = r.frequency === 'quarterly' ? 3 : 12;
      if (((monthsFromAnchor % step) + step) % step !== 0) continue;
    }
    out.push(d);
  }
  if (r.frequency === 'weekly' && r.startDate) {
    let d = r.startDate;
    while (d < p.start) d = addDays(d, 7);
    for (; d < p.end; d = addDays(d, 7)) out.push(d);
  }
  return out.filter((d) => (!r.startDate || d >= r.startDate) && (!r.endDate || d <= r.endDate));
}

function matchesRecurring(t: Transaction, r: Recurring): boolean {
  if (t.kind === 'transfer') return false;
  if (r.kind === 'expense' ? t.amount >= 0 : t.amount <= 0) return false;
  const close = Math.abs(Math.abs(t.amount) - r.amount) <= Math.max(100, r.amount * 0.15);
  if (r.matchText && normalizeText(r.matchText)) return normalizeText(t.description).includes(normalizeText(r.matchText)) && (close || r.kind === 'income');
  return !!r.categoryId && t.categoryId === r.categoryId && close;
}

export interface RecurringStatus {
  item: Recurring;
  due: IsoDate;
  status: 'done' | 'upcoming' | 'late';
  /** Actual amount when found. */
  actual?: Cents;
}

export function recurringStatus(items: Recurring[], txs: Transaction[], p: Period, today: IsoDate): RecurringStatus[] {
  const periodTx = txs.filter((t) => inPeriod(t, p));
  const used = new Set<string>();
  const out: RecurringStatus[] = [];
  for (const item of items.filter((i) => i.active)) {
    for (const due of occurrencesInPeriod(item, p)) {
      const match = periodTx.find((t) => !used.has(t.id) && matchesRecurring(t, item));
      if (match) {
        used.add(match.id);
        out.push({ item, due, status: 'done', actual: Math.abs(match.amount) });
      } else out.push({ item, due, status: due < today ? 'late' : 'upcoming' });
    }
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

/* ---------- Reste à dépenser ---------- */

export interface Remaining {
  received: Cents;
  expectedIncome: Cents;
  uncertainIncome: Cents;
  spent: Cents;
  upcomingFixed: Cents;
  savingsTarget: Cents;
  remaining: Cents;
  daysLeft: number;
  perDay: Cents;
}

/**
 * What can still be spent in this period without touching next month:
 * received + expected sure incomes − already spent − fixed charges still to come − savings target.
 * Uncertain aides are shown apart and never counted.
 */
export function remainingToSpend(txs: Transaction[], recurring: Recurring[], p: Period, today: IsoDate, s: FinanceSettings): Remaining {
  const t = totals(txs.filter((x) => inPeriod(x, p)));
  const statuses = recurringStatus(recurring, txs, p, today);
  let expectedIncome = 0;
  let uncertainIncome = 0;
  let upcomingFixed = 0;
  for (const st of statuses) {
    if (st.status === 'done') continue;
    if (st.item.kind === 'income') {
      if (st.item.certainty === 'uncertain') uncertainIncome += st.item.amount;
      else expectedIncome += st.item.amount;
    } else upcomingFixed += st.item.amount;
  }
  const remaining = t.income + expectedIncome - t.spending - upcomingFixed - s.savingsTarget;
  const dl = daysLeft(p, today);
  return {
    received: t.income,
    expectedIncome,
    uncertainIncome,
    spent: t.spending,
    upcomingFixed,
    savingsTarget: s.savingsTarget,
    remaining,
    daysLeft: dl,
    perDay: remaining > 0 ? Math.floor(remaining / dl) : 0,
  };
}

/* ---------- Budgets ---------- */

export interface BudgetStatus {
  budget: Budget;
  spent: Cents;
  left: Cents;
  ratio: number;
  /** Highest alert threshold reached (e.g. 75), or 0. */
  level: number;
}

export function budgetStatuses(budgets: Budget[], periodTxs: Transaction[], categories: Category[], thresholds: number[]): BudgetStatus[] {
  const byCat = spendingByCategory(periodTxs);
  const sorted = [...thresholds].sort((a, b) => a - b);
  return budgets
    .filter((b) => b.limit > 0)
    .map((budget) => {
      const spent = Math.max(0, categorySpending(byCat, budget.categoryId, categories));
      const ratio = spent / budget.limit;
      const level = sorted.filter((th) => ratio * 100 >= th).pop() ?? 0;
      return { budget, spent, left: budget.limit - spent, ratio, level };
    });
}

/* ---------- Detection of recurring payments ---------- */

export interface RecurringSuggestion {
  name: string;
  kind: 'expense' | 'income';
  amount: Cents;
  dayOfMonth: number;
  categoryId: string | null;
  matchText: string;
  months: number;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/** Same description in at least 2 different months with similar amounts = probably recurring. */
export function detectRecurring(txs: Transaction[], existing: Recurring[]): RecurringSuggestion[] {
  const groups = new Map<string, Transaction[]>();
  for (const t of txs) {
    if (t.kind === 'transfer' || t.status === 'pending') continue;
    const key = normalizeText(t.description).replace(/[0-9#*]+/g, '').replace(/\s+/g, ' ').trim();
    if (key.length < 3) continue;
    groups.set(key + (t.amount < 0 ? '|out' : '|in'), [...(groups.get(key + (t.amount < 0 ? '|out' : '|in')) ?? []), t]);
  }
  const covered = existing.map((e) => normalizeText(e.matchText ?? e.name)).filter(Boolean);
  const out: RecurringSuggestion[] = [];
  for (const [key, list] of groups) {
    const months = new Set(list.map((t) => t.date.slice(0, 7)));
    if (months.size < 2 || list.length > months.size * 2) continue; // frequent shops are not subscriptions
    const amounts = list.map((t) => Math.abs(t.amount));
    const med = median(amounts);
    if (amounts.filter((a) => Math.abs(a - med) <= Math.max(100, med * 0.2)).length < Math.max(2, list.length * 0.6)) continue;
    const text = key.split('|')[0];
    if (covered.some((c) => text.includes(c) || c.includes(text))) continue;
    const last = list[list.length - 1];
    out.push({
      name: last.description,
      kind: last.amount < 0 ? 'expense' : 'income',
      amount: med,
      dayOfMonth: median(list.map((t) => Number(t.date.slice(8, 10)))),
      categoryId: last.categoryId,
      matchText: text,
      months: months.size,
    });
  }
  return out.sort((a, b) => b.amount - a.amount);
}

