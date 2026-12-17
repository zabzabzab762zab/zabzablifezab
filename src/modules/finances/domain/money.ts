import type { Cents } from './types';

/** "12.5", "-1 234,56", "1,5" → cents. Returns null when unreadable. */
export function parseAmount(input: string): Cents | null {
  let s = input.trim().replace(/[\s\u00a0\u202f€]/g, '');
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) {
    // "1.234,56" (fr) or "1,234.56" (en): the last separator is the decimal one.
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else s = s.replace(',', '.');
  if (!/^[-+]?\d+(\.\d+)?$/.test(s)) return null;
  const neg = s.startsWith('-');
  const [int, frac = ''] = s.replace(/^[-+]/, '').split('.');
  const cents = Number(int) * 100 + Number((frac + '00').slice(0, 2)) + (Number(frac[2] ?? 0) >= 5 ? 1 : 0);
  return neg ? -cents : cents;
}

const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const eur0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

export const formatMoney = (c: Cents) => eur.format(c / 100);
/** Rounded to the euro, for big headline numbers. */
export const formatMoneyShort = (c: Cents) => eur0.format(Math.round(c / 100));
export const formatSigned = (c: Cents) => (c > 0 ? '+' : '') + eur.format(c / 100);
