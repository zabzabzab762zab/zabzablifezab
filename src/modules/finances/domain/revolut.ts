/**
 * Revolut statement reader (French and English exports).
 * One Revolut file mixes several "products": the current account, the pockets
 * ("Épargne") and the savings account ("Dépôt"). Money moving between them appears
 * twice (once on each side): those rows are internal transfers and never count
 * as income or spending.
 */
import { parseCsv } from './csvParse';
import { parseAmount } from './money';
import { decodeEntities, normalizeText } from './text';
import type { Cents } from './types';

export interface RevolutRow {
  type: string;
  product: string;
  started: string; // "YYYY-MM-DD HH:mm:ss"
  completed: string;
  description: string;
  amount: Cents;
  fee: Cents;
  currency: string;
  state: 'done' | 'pending' | 'reverted' | 'other';
  balance: string;
}

const HEADERS: Record<string, keyof RevolutRow> = {
  type: 'type', produit: 'product', product: 'product',
  'date de debut': 'started', 'started date': 'started', 'date de fin': 'completed', 'completed date': 'completed',
  description: 'description', montant: 'amount', amount: 'amount', frais: 'fee', fee: 'fee',
  devise: 'currency', currency: 'currency', etat: 'state', state: 'state', solde: 'balance', balance: 'balance',
};

export class StatementError extends Error {}

function mapState(s: string): RevolutRow['state'] {
  const n = normalizeText(s);
  if (n === 'termine' || n === 'completed') return 'done';
  if (n === 'en attente' || n === 'pending') return 'pending';
  if (n === 'renvoye' || n === 'reverted' || n === 'annule' || n === 'declined' || n === 'failed') return 'reverted';
  return 'other';
}

export function parseRevolut(text: string): RevolutRow[] {
  const rows = parseCsv(text);
  if (rows.length < 1) throw new StatementError('Fichier vide');
  const cols = rows[0].map((h) => HEADERS[normalizeText(h)]);
  for (const need of ['type', 'started', 'description', 'amount'] as const) {
    if (!cols.includes(need)) throw new StatementError('Ce fichier ne ressemble pas à un relevé Revolut');
  }
  return rows.slice(1).map((r, line) => {
    const get = (k: keyof RevolutRow) => {
      const idx = cols.indexOf(k);
      return idx >= 0 ? (r[idx] ?? '').trim() : '';
    };
    const amount = parseAmount(get('amount'));
    if (amount === null) throw new StatementError(`Montant illisible ligne ${line + 2}`);
    return {
      type: get('type'),
      product: get('product'),
      started: get('started'),
      completed: get('completed'),
      description: decodeEntities(get('description')),
      amount,
      fee: parseAmount(get('fee') || '0') ?? 0,
      currency: get('currency') || 'EUR',
      state: mapState(get('state') || 'termine'),
      balance: get('balance'),
    };
  });
}

/** Which Revolut "product" the row belongs to. */
export function revolutAccount(product: string): string {
  const p = normalizeText(product);
  if (p === 'epargne' || p === 'savings' || p === 'pocket') return 'revolut:pocket';
  if (p === 'depot' || p === 'deposit') return 'revolut:savings';
  return 'revolut:current';
}

/** Generic Revolut wording for money moving between the user's own Revolut spaces. */
const INTERNAL_PATTERNS = [
  /^sur la pocket /, /^retrait depuis une pocket/, /^a partir de .*compte d'epargne/, /^a eur compte d'epargne/,
  /^from compte d'epargne/, /^to compte d'epargne/, /^balance migration/, /^to eur personal/, /^from eur personal/,
  /^to pocket/, /^from pocket/, /pocket withdrawal/, /^vers la pocket/, /^depuis la pocket/,
];

export function isInternalDescription(description: string): boolean {
  const d = normalizeText(description);
  return INTERNAL_PATTERNS.some((p) => p.test(d));
}

export const isInternalRevolutMove = (r: RevolutRow) => isInternalDescription(r.description);

/** Exact identity of a row (two identical round-ups differ by their balance). */
export function fingerprint(r: RevolutRow): string {
  return ['rv1', r.product, r.started, r.completed, r.amount, r.fee, normalizeText(r.description), r.balance].join('|');
}

/** Identity that survives "pending → completed" (balance and completion date appear later). */
export function looseKey(r: RevolutRow): string {
  return ['rv1', r.product, r.started, r.amount, normalizeText(r.description)].join('|');
}

/** "2026-12-17 17:18:28" → "2026-12-17T17:18" */
export function toLocalDateTime(s: string): string {
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/);
  if (m) return `${m[1]}T${m[2]}`;
  const d = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}:\d{2}))?/);
  if (d) return `${d[3]}-${d[2]}-${d[1]}T${d[4] ?? '00:00'}`;
  throw new StatementError(`Date illisible : ${s}`);
}
