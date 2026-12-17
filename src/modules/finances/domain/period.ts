/**
 * Budget periods run from one payday to the next,
 * not from the 1st to the 30th. A period starts on the day a salary arrives; before the
 * first salary, or when it is late, the configured start day is used.
 */
import { addDays, addMonths, dayInMonth, diffDays, type IsoDate } from './dates';
import type { FinanceSettings, Transaction } from './types';

export interface Period {
  start: IsoDate;
  /** Exclusive. */
  end: IsoDate;
  /** True when the end is an estimate (next salary not received yet). */
  estimatedEnd: boolean;
}

/** Days on which a salary arrived (payments a few days apart count as one payday). */
export function paydays(txs: Transaction[], s: FinanceSettings): IsoDate[] {
  const days = txs
    .filter((t) => t.kind === 'income' && t.categoryId === s.salaryCategoryId && t.amount >= s.salaryMinAmount)
    .map((t) => t.date.slice(0, 10))
    .sort();
  const out: IsoDate[] = [];
  for (const d of days) if (!out.length || diffDays(d, out[out.length - 1]) > 10) out.push(d);
  return out;
}

function fallbackStart(date: IsoDate, startDay: number): IsoDate {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  const thisMonth = dayInMonth(y, m, startDay);
  return thisMonth <= date ? thisMonth : dayInMonth(m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1, startDay);
}

/** Expected next payday: the configured day of next month, unless that is too close. */
function expectedEnd(start: IsoDate, startDay: number): IsoDate {
  const next = addMonths(start, 1);
  const candidate = dayInMonth(Number(next.slice(0, 4)), Number(next.slice(5, 7)), startDay);
  return diffDays(candidate, start) >= 20 ? candidate : next;
}

export function periodContaining(date: IsoDate, txs: Transaction[], s: FinanceSettings): Period {
  const days = paydays(txs, s);
  const before = days.filter((d) => d <= date);
  let start = before.length ? before[before.length - 1] : fallbackStart(date, s.periodStartDay);
  // A salary more than ~35 days old means this month's one is late: fall back to the configured day.
  if (before.length && diffDays(date, start) > 35) start = fallbackStart(date, s.periodStartDay);
  const after = days.find((d) => d > start);
  if (after && diffDays(after, start) <= 40) return { start, end: after, estimatedEnd: false };
  const end = expectedEnd(start, s.periodStartDay);
  return { start, end: end > date ? end : addDays(date, 1), estimatedEnd: true };
}

/** The period before `p`. */
export function previousPeriod(p: Period, txs: Transaction[], s: FinanceSettings): Period {
  return periodContaining(addDays(p.start, -1), txs, s);
}

export function inPeriod(t: Transaction, p: Period): boolean {
  const d = t.date.slice(0, 10);
  return d >= p.start && d < p.end;
}

/** Days left including today (at least 1). */
export function daysLeft(p: Period, today: IsoDate): number {
  return Math.max(1, diffDays(p.end, today));
}
