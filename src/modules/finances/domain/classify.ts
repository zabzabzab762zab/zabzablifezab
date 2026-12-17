/**
 * Turns bank rows into transactions: internal moves → transfer, then the user's
 * rules, then generic hints, else "à catégoriser". Pure functions, fully tested.
 */
import { DEFAULT_CATEGORIES, MERCHANT_HINTS } from './defaults';
import { isInternalDescription, isInternalRevolutMove, revolutAccount, toLocalDateTime, fingerprint, looseKey, type RevolutRow } from './revolut';
import { normalizeText } from './text';
import type { Category, Rule, Transaction, TxKind } from './types';

const word = (hint: string) => new RegExp(`(^|[^a-z0-9])${hint.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`);
const HINTS = MERCHANT_HINTS.map(([h, c]) => ({ re: word(h), categoryId: c }));

export function ruleMatches(rule: Rule, description: string, amount: number, account: string): boolean {
  const d = normalizeText(description);
  const v = normalizeText(rule.match.value);
  if (!v) return false;
  if (rule.match.account && rule.match.account !== account) return false;
  if (rule.match.sign === 'in' && amount <= 0) return false;
  if (rule.match.sign === 'out' && amount >= 0) return false;
  if (rule.match.op === 'equals') return d === v;
  if (rule.match.op === 'startsWith') return d.startsWith(v);
  return d.includes(v);
}

export interface Classification {
  kind: TxKind;
  categoryId: string | null;
  categorizedBy: Transaction['categorizedBy'];
}

export function classify(
  description: string,
  amount: number,
  account: string,
  rules: Rule[],
  categories: Category[] = DEFAULT_CATEGORIES,
  revolutType?: string,
): Classification {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const defaultKind: TxKind = amount < 0 ? 'expense' : 'income';

  for (const r of rules) {
    if (ruleMatches(r, description, amount, account)) {
      const kind = r.set.kind ?? (r.set.categoryId && byId.get(r.set.categoryId)?.kind === 'expense' && amount > 0 ? 'refund' : defaultKind);
      return { kind, categoryId: kind === 'transfer' ? null : (r.set.categoryId ?? null), categorizedBy: 'rule' };
    }
  }

  const t = normalizeText(revolutType ?? '');
  if (t === 'interets' || t === 'interest') return { kind: 'income', categoryId: 'interets', categorizedBy: 'rule' };
  if (t === 'dab' || t === 'atm') return { kind: 'expense', categoryId: 'especes', categorizedBy: 'rule' };

  const d = normalizeText(description);
  for (const h of HINTS) {
    if (!h.re.test(d)) continue;
    const cat = byId.get(h.categoryId);
    if (!cat || cat.archived) continue;
    if (cat.kind === 'income' && amount > 0) return { kind: 'income', categoryId: cat.id, categorizedBy: 'rule' };
    if (cat.kind === 'expense' && amount < 0) return { kind: 'expense', categoryId: cat.id, categorizedBy: 'rule' };
  }
  return { kind: defaultKind, categoryId: null, categorizedBy: 'none' };
}

/** A Revolut row → a transaction (not yet saved). Returns null for reverted/declined rows. */
export function revolutToTransaction(
  r: RevolutRow,
  rules: Rule[],
  categories: Category[],
  newId: () => string,
  now = new Date(),
): Transaction | null {
  if (r.state === 'reverted') return null;
  const account = revolutAccount(r.product);
  const amount = r.amount - r.fee;
  if (amount === 0) return null;
  const base: Classification = isInternalRevolutMove(r)
    ? { kind: 'transfer', categoryId: null, categorizedBy: 'rule' }
    : classify(r.description, amount, account, rules, categories, r.type);
  const t = normalizeText(r.type);
  return {
    id: newId(),
    date: toLocalDateTime(r.started),
    amount,
    description: r.description || r.type,
    ...base,
    account,
    paymentMethod: t.includes('carte') || t.includes('card') ? 'card' : t === 'dab' || t === 'atm' ? 'cash' : t.includes('virement') || t.includes('transfer') || t.includes('ajout') || t.includes('topup') ? 'transfer' : 'other',
    status: r.state === 'pending' ? 'pending' : 'done',
    source: { kind: 'revolut', fingerprint: fingerprint(r), looseKey: looseKey(r) },
    createdAt: now.toISOString(),
  };
}

/** Re-applies rules to every transaction the user did not categorize by hand. */
export function reapplyRules(txs: Transaction[], rules: Rule[], categories: Category[]): Transaction[] {
  return txs.map((tx) => {
    if (tx.categorizedBy === 'user' || tx.source.kind !== 'revolut') return tx;
    if (isInternalDescription(tx.description)) return tx;
    const c = classify(tx.description, tx.amount, tx.account, rules, categories);
    return c.kind === tx.kind && c.categoryId === tx.categoryId && c.categorizedBy === tx.categorizedBy ? tx : { ...tx, ...c };
  });
}
