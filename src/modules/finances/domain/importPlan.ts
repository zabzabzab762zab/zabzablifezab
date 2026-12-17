/**
 * Import preview: what will be added, what is already there (duplicate), what
 * completes a pending payment, what is skipped. Nothing is written here.
 */
import { revolutToTransaction } from './classify';
import type { RevolutRow } from './revolut';
import type { Category, Rule, Transaction } from './types';

export interface ImportPlan {
  toAdd: Transaction[];
  /** Pending transactions that the file now shows as completed: [existing id, updated tx]. */
  toUpdate: Transaction[];
  duplicates: number;
  skippedReverted: number;
  skippedZero: number;
  currencyIssues: number;
  range: { from: string; to: string } | null;
}

export function planImport(rows: RevolutRow[], existing: Transaction[], rules: Rule[], categories: Category[], newId: () => string): ImportPlan {
  const byFp = new Set<string>();
  const pendingByLoose = new Map<string, Transaction>();
  for (const t of existing) {
    if (t.source.kind !== 'revolut') continue;
    byFp.add(t.source.fingerprint);
    if (t.status === 'pending') pendingByLoose.set(t.source.looseKey, t);
  }
  const plan: ImportPlan = { toAdd: [], toUpdate: [], duplicates: 0, skippedReverted: 0, skippedZero: 0, currencyIssues: 0, range: null };
  const seenInFile = new Set<string>();
  for (const r of rows) {
    if (r.currency && r.currency !== 'EUR') {
      plan.currencyIssues++;
      continue;
    }
    if (r.state === 'reverted') {
      plan.skippedReverted++;
      // A pending payment that was later reverted must disappear.
      continue;
    }
    const tx = revolutToTransaction(r, rules, categories, newId);
    if (!tx || tx.source.kind !== 'revolut') {
      plan.skippedZero++;
      continue;
    }
    const { fingerprint: fp, looseKey } = tx.source;
    if (byFp.has(fp) || seenInFile.has(fp)) {
      plan.duplicates++;
      continue;
    }
    seenInFile.add(fp);
    const pending = pendingByLoose.get(looseKey);
    if (pending) {
      // Keep the user's own choices (category, note) when a pending payment completes.
      plan.toUpdate.push({
        ...tx,
        id: pending.id,
        kind: pending.categorizedBy === 'user' ? pending.kind : tx.kind,
        categoryId: pending.categorizedBy === 'user' ? pending.categoryId : tx.categoryId,
        categorizedBy: pending.categorizedBy === 'user' ? 'user' : tx.categorizedBy,
        note: pending.note,
        planned: pending.planned,
        createdAt: pending.createdAt,
      });
      pendingByLoose.delete(looseKey);
      continue;
    }
    plan.toAdd.push(tx);
  }
  const dates = [...plan.toAdd, ...plan.toUpdate].map((t) => t.date).sort();
  plan.range = dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null;
  return plan;
}

/** Pending transactions that a newer file reports as reverted (to remove after confirmation). */
export function revertedPendingIds(rows: RevolutRow[], existing: Transaction[], looseKeyOf: (r: RevolutRow) => string): string[] {
  const reverted = new Set(rows.filter((r) => r.state === 'reverted').map(looseKeyOf));
  return existing.filter((t) => t.status === 'pending' && t.source.kind === 'revolut' && reverted.has(t.source.looseKey)).map((t) => t.id);
}
