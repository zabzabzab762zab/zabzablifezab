import { describe, expect, it } from 'vitest';
import { classify, reapplyRules } from './classify';
import { parseCsv } from './csvParse';
import { addMonths, diffDays } from './dates';
import { DEFAULT_CATEGORIES, defaultSettings } from './defaults';
import { planImport, revertedPendingIds } from './importPlan';
import { parseAmount } from './money';
import { inPeriod, paydays, periodContaining } from './period';
import { looseKey, parseRevolut } from './revolut';
import { budgetStatuses, detectRecurring, occurrencesInPeriod, recurringStatus, remainingToSpend, spendingByCategory, totals } from './summary';
import type { Recurring, Rule, Transaction } from './types';
import { recurringToIcs } from './ics';

/* Synthetic Revolut export (same columns as a French export; invented data). */
const H = 'Type,Produit,Date de début,Date de fin,Description,Montant,Frais,Devise,État,Solde';
const row = (type: string, product: string, date: string, desc: string, amount: string, state = 'TERMINÉ', balance = '100.00', fee = '0.00') =>
  `${type},${product},${date},${state === 'EN ATTENTE' || state === 'RENVOYÉ' ? '' : date},"${desc}",${amount},${fee},EUR,${state},${state === 'TERMINÉ' ? balance : ''}`;
const FILE = [
  H,
  row('Ajout de fonds', 'Valeur actuelle', '2026-10-28 08:00:00', 'Paiement envoyé par EMPLOYEUR SA', '840.00', 'TERMINÉ', '850.00'),
  row('Ajout de fonds', 'Valeur actuelle', '2026-11-05 08:00:00', 'Paiement envoyé par CAF DE TARN ET GARONNE', '290.00', 'TERMINÉ', '1140.00'),
  row('Virement', 'Valeur actuelle', '2026-11-05 09:00:00', 'Sur la Pocket EUR LOYER depuis EUR', '-500.00', 'TERMINÉ', '640.00'),
  row('Virement', 'Épargne', '2026-11-05 09:00:00', 'Sur la Pocket EUR LOYER depuis EUR', '500.00', 'TERMINÉ', '500.00'),
  row('Virement', 'Épargne', '2026-11-05 10:00:00', 'To SCI EXEMPLE', '-500.00', 'TERMINÉ', '0.00'),
  row('Paiement par carte', 'Valeur actuelle', '2026-11-06 12:00:00', 'Intermarché', '-25.50', 'TERMINÉ', '614.50'),
  row('Paiement par carte', 'Valeur actuelle', '2026-11-06 12:00:00', 'Intermarché', '-25.50', 'TERMINÉ', '589.00'),
  row('Paiement par carte', 'Valeur actuelle', '2026-11-07 20:00:00', 'Café, "Le Divan"', '-4.20', 'TERMINÉ', '584.80'),
  row('Paiement par carte', 'Valeur actuelle', '2026-11-08 20:00:00', 'North Exhibit', '-34.24', 'RENVOYÉ'),
  row('Virement', 'Valeur actuelle', '2026-11-10 10:00:00', 'Remboursement Intermarché', '25.50', 'TERMINÉ', '610.30'),
  row('Valider le paiement', 'Valeur actuelle', '2026-11-21 05:00:00', "Frais d'abonnement Premium", '0.00', 'TERMINÉ', '599.31', '10.99'),
  row('Intérêts', 'Dépôt', '2026-11-22 06:00:00', 'Intérêts nets versés pour Compte d&#39;épargne le Nov 21, 2026', '0.04', 'TERMINÉ', '10.04', '0.01'),
  row('Paiement par carte', 'Valeur actuelle', '2026-11-25 19:00:00', 'Claude', '-21.60', 'EN ATTENTE'),
  row('Ajout de fonds', 'Valeur actuelle', '2026-11-27 08:00:00', 'Paiement envoyé par EMPLOYEUR SA', '850.00', 'TERMINÉ', '1400.00'),
].join('\n');

let n = 0;
const id = () => `t${n++}`;
const salaryRule: Rule = { id: 'r', match: { op: 'contains', value: 'employeur', sign: 'in' }, set: { categoryId: 'salaire' }, createdAt: '' };

function imported(rules: Rule[] = [salaryRule]) {
  return planImport(parseRevolut(FILE), [], rules, DEFAULT_CATEGORIES, id).toAdd;
}

describe('amounts and CSV', () => {
  it('parses amounts exactly in cents', () => {
    expect(parseAmount('-25.50')).toBe(-2550);
    expect(parseAmount('1 234,56 €')).toBe(123456);
    expect(parseAmount('1.234,56')).toBe(123456);
    expect(parseAmount('1,234.56')).toBe(123456);
    expect(parseAmount('0.1')).toBe(10);
    expect(parseAmount('abc')).toBeNull();
  });
  it('handles quotes, commas and semicolons', () => {
    expect(parseCsv('a,b\n"x, ""y""",2\n')).toEqual([['a', 'b'], ['x, "y"', '2']]);
    expect(parseCsv('a;b\r\n1,5;2')).toEqual([['a', 'b'], ['1,5', '2']]);
  });
});

describe('Revolut import', () => {
  it('reads the French export, decodes entities and applies fees', () => {
    const rows = parseRevolut(FILE);
    expect(rows).toHaveLength(14);
    expect(rows[11].description).toContain("Compte d'épargne");
    const txs = imported();
    const premium = txs.find((t) => t.description.includes('Premium'))!;
    expect(premium.amount).toBe(-1099);
    expect(premium.categoryId).toBe('abonnements');
    expect(txs.find((t) => t.categoryId === 'interets')!.amount).toBe(3);
  });

  it('skips reverted payments and keeps pending ones flagged', () => {
    const plan = planImport(parseRevolut(FILE), [], [], DEFAULT_CATEGORIES, id);
    expect(plan.skippedReverted).toBe(1);
    expect(plan.toAdd.find((t) => t.description === 'Claude')!.status).toBe('pending');
  });

  it('marks moves between pockets and the current account as transfers', () => {
    const txs = imported();
    const pocket = txs.filter((t) => t.description.startsWith('Sur la Pocket'));
    expect(pocket).toHaveLength(2);
    expect(pocket.every((t) => t.kind === 'transfer')).toBe(true);
  });

  it('keeps two identical purchases (different balance) but ignores a re-import', () => {
    const txs = imported();
    expect(txs.filter((t) => t.description === 'Intermarché')).toHaveLength(2);
    const again = planImport(parseRevolut(FILE), txs, [], DEFAULT_CATEGORIES, id);
    expect(again.toAdd).toHaveLength(0);
    expect(again.duplicates).toBe(13);
  });

  it('updates a pending payment once completed, keeping the user category', () => {
    const txs = imported().map((t) => (t.description === 'Claude' ? { ...t, categoryId: 'etudes', categorizedBy: 'user' as const } : t));
    const later = FILE.replace(row('Paiement par carte', 'Valeur actuelle', '2026-11-25 19:00:00', 'Claude', '-21.60', 'EN ATTENTE'),
      row('Paiement par carte', 'Valeur actuelle', '2026-11-25 19:00:00', 'Claude', '-21.60', 'TERMINÉ', '578.00'));
    const plan = planImport(parseRevolut(later), txs, [], DEFAULT_CATEGORIES, id);
    expect(plan.toAdd).toHaveLength(0);
    expect(plan.toUpdate).toHaveLength(1);
    expect(plan.toUpdate[0]).toMatchObject({ status: 'done', categoryId: 'etudes', id: txs.find((t) => t.description === 'Claude')!.id });
  });

  it('finds pending payments that were later reverted', () => {
    const txs = imported();
    const later = FILE.replace(row('Paiement par carte', 'Valeur actuelle', '2026-11-25 19:00:00', 'Claude', '-21.60', 'EN ATTENTE'),
      row('Paiement par carte', 'Valeur actuelle', '2026-11-25 19:00:00', 'Claude', '-21.60', 'RENVOYÉ'));
    expect(revertedPendingIds(parseRevolut(later), txs, looseKey)).toHaveLength(1);
  });

  it('rejects other files', () => {
    expect(() => parseRevolut('foo,bar\n1,2')).toThrow();
  });
});

describe('classification', () => {
  it('user rules win over hints, by sign', () => {
    const rule: Rule = { id: 'x', match: { op: 'contains', value: 'intermarche' }, set: { categoryId: 'sorties' }, createdAt: '' };
    expect(classify('INTERMARCHÉ SUPER', -100, 'revolut:current', [rule]).categoryId).toBe('sorties');
    expect(classify('Intermarché', -100, 'revolut:current', []).categoryId).toBe('courses');
  });
  it('a positive amount in an expense category is a refund', () => {
    const rule: Rule = { id: 'x', match: { op: 'contains', value: 'remboursement intermarche' }, set: { categoryId: 'courses' }, createdAt: '' };
    expect(classify('Remboursement Intermarché', 2550, 'revolut:current', [rule])).toMatchObject({ kind: 'refund', categoryId: 'courses' });
  });
  it('a rule can mark my own transfers', () => {
    const rule: Rule = { id: 'x', match: { op: 'contains', value: 'to jean dupont' }, set: { kind: 'transfer' }, createdAt: '' };
    expect(classify('To Jean Dupont', -5000, 'revolut:current', [rule])).toMatchObject({ kind: 'transfer', categoryId: null });
  });
  it('matches whole words only', () => {
    expect(classify('Virement à PAULO', -100, 'revolut:current', []).categoryId).toBeNull();
  });
  it('re-applying rules never overrides a manual choice', () => {
    const txs = imported([]);
    const manual = { ...txs.find((t) => t.description === 'Intermarché')!, categoryId: 'cadeaux', categorizedBy: 'user' as const };
    const rule: Rule = { id: 'x', match: { op: 'contains', value: 'intermarche' }, set: { categoryId: 'sorties' }, createdAt: '' };
    const out = reapplyRules([manual, ...txs.filter((t) => t.id !== manual.id)], [rule], DEFAULT_CATEGORIES);
    expect(out[0].categoryId).toBe('cadeaux');
    expect(out.filter((t) => t.categoryId === 'sorties' && t.kind === 'expense')).toHaveLength(1);
  });
});

describe('periods (paie à paie)', () => {
  const s = defaultSettings();
  it('starts each period on payday', () => {
    const txs = imported();
    expect(paydays(txs, s)).toEqual(['2026-10-28', '2026-11-27']);
    expect(periodContaining('2026-11-15', txs, s)).toEqual({ start: '2026-10-28', end: '2026-11-27', estimatedEnd: false });
    const cur = periodContaining('2026-12-10', txs, s);
    expect(cur).toMatchObject({ start: '2026-11-27', end: '2026-12-25', estimatedEnd: true });
  });
  it('falls back to the configured day without salary', () => {
    expect(periodContaining('2026-03-10', [], s)).toMatchObject({ start: '2026-02-25', end: '2026-03-25' });
    expect(periodContaining('2026-01-05', [], s)).toMatchObject({ start: '2025-12-25' });
  });
  it('handles month lengths', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(diffDays('2027-03-01', '2027-02-27')).toBe(2);
  });
});

describe('totals', () => {
  it('excludes transfers, counts pending; an unknown credit is income until categorized', () => {
    const txs = imported();
    const p = periodContaining('2026-11-15', txs, defaultSettings());
    const t = totals(txs.filter((x) => inPeriod(x, p)));
    // income 840 + 290 + 0.03 + 25.50 (not yet marked as refund) ; spending: rent 500 + 25.5*2 + 4.20 + 10.99 + 21.60
    expect(t.income).toBe(84000 + 29000 + 3 + 2550);
    expect(t.spending).toBe(50000 + 5100 + 420 + 1099 + 2160);
    expect(t.transfersCount).toBe(2);
    expect(t.pendingCount).toBe(1);
  });
  it('sums by category with refunds deducted', () => {
    const txs = imported([salaryRule, { id: 'r2', match: { op: 'contains', value: 'remboursement' }, set: { categoryId: 'courses' }, createdAt: '' }]);
    const by = spendingByCategory(txs);
    expect(by.get('courses')).toBe(2550);
  });
});

describe('recurring, remaining and budgets', () => {
  const s = defaultSettings();
  const rent: Recurring = { id: 'rent', kind: 'expense', name: 'Loyer', amount: 50000, dayOfMonth: 5, frequency: 'monthly', categoryId: 'logement', matchText: 'SCI EXEMPLE', active: true };
  const caf: Recurring = { id: 'caf', kind: 'income', name: 'CAF', amount: 29000, dayOfMonth: 5, frequency: 'monthly', categoryId: 'caf', matchText: 'CAF', active: true, certainty: 'sure', endDate: '2027-06-30' };
  const bonus: Recurring = { id: 'b', kind: 'income', name: 'Aide incertaine', amount: 10000, dayOfMonth: 20, frequency: 'monthly', categoryId: null, active: true, certainty: 'uncertain' };

  it('finds occurrences, respects end dates and frequencies', () => {
    const p = { start: '2026-11-27', end: '2026-12-25', estimatedEnd: true };
    expect(occurrencesInPeriod(rent, p)).toEqual(['2026-12-05']);
    expect(occurrencesInPeriod({ ...caf, endDate: '2026-11-30' }, p)).toEqual([]);
    expect(occurrencesInPeriod({ ...rent, frequency: 'yearly', startDate: '2026-01-05' }, p)).toEqual([]);
    expect(occurrencesInPeriod({ ...rent, frequency: 'yearly', startDate: '2025-12-05' }, p)).toEqual(['2026-12-05']);
  });

  it('marks paid / received / late', () => {
    const txs = imported();
    const p = periodContaining('2026-11-15', txs, s);
    const st = recurringStatus([rent, caf], txs, p, '2026-11-15');
    expect(st.map((x) => [x.item.id, x.status])).toEqual([['rent', 'done'], ['caf', 'done']]);
    const late = recurringStatus([{ ...rent, matchText: 'AUTRE' }], txs, p, '2026-11-15');
    expect(late[0].status).toBe('late');
  });

  it('computes what is left per day, without uncertain aides', () => {
    const txs = imported().filter((t) => t.date < '2026-11-28');
    const p = periodContaining('2026-12-01', txs, s);
    const r = remainingToSpend(txs, [rent, caf, bonus], p, '2026-12-01', { ...s, savingsTarget: 10000 });
    expect(r.received).toBe(85000);
    expect(r.expectedIncome).toBe(29000);
    expect(r.uncertainIncome).toBe(10000);
    expect(r.upcomingFixed).toBe(50000);
    expect(r.remaining).toBe(85000 + 29000 - 0 - 50000 - 10000);
    expect(r.daysLeft).toBe(24);
    expect(r.perDay).toBe(Math.floor(54000 / 24));
  });

  it('never shows a negative daily amount', () => {
    const p = { start: '2026-12-01', end: '2026-12-11', estimatedEnd: true };
    const spend: Transaction = { ...imported()[0], id: 'z', date: '2026-12-02T10:00', amount: -10000, kind: 'expense', categoryId: 'courses' };
    const r = remainingToSpend([spend], [], p, '2026-12-05', s);
    expect(r.remaining).toBe(-10000);
    expect(r.perDay).toBe(0);
  });

  it('applies budget thresholds as in the spec (100 € restaurants)', () => {
    const mk = (cents: number): Transaction => ({ ...imported()[0], id: `b${cents}`, amount: -cents, kind: 'expense', categoryId: 'restaurants' });
    const cases: [number, number, number][] = [[2500, 7500, 0], [6000, 4000, 50], [10000, 0, 100], [13000, -3000, 100]];
    for (const [spent, left, level] of cases) {
      const [b] = budgetStatuses([{ categoryId: 'restaurants', limit: 10000 }], [mk(spent)], DEFAULT_CATEGORIES, [50, 75, 90, 100]);
      expect([b.left, b.level]).toEqual([left, level]);
    }
  });

  it('suggests recurring payments seen in several months', () => {
    const base = imported()[0];
    const mk = (d: string, desc: string, a: number): Transaction => ({ ...base, id: d + desc, date: `${d}T10:00`, description: desc, amount: a, kind: 'expense', categoryId: null });
    const txs = [mk('2026-09-28', 'Spotify', -1214), mk('2026-10-28', 'Spotify', -1214), mk('2026-11-28', 'Spotify', -1214), mk('2026-11-03', 'Boulangerie', -120)];
    const sug = detectRecurring(txs, []);
    expect(sug).toHaveLength(1);
    expect(sug[0]).toMatchObject({ matchText: 'spotify', amount: 1214, dayOfMonth: 28, months: 3 });
    expect(detectRecurring(txs, [{ ...rent, matchText: 'Spotify' }])).toHaveLength(0);
  });
});

describe('export calendrier (.ics)', () => {
  const base = { id: 'r1', kind: 'expense' as const, name: 'Loyer; appart', amount: 50_000, dayOfMonth: 5, frequency: 'monthly' as const, categoryId: 'logement', active: true, reminderDaysBefore: 2 };
  it('crée un événement mensuel avec rappel la veille à 9 h', () => {
    const ics = recurringToIcs([base], '2026-12-17', new Date('2026-12-17T10:00:00Z'));
    expect(ics).toContain('DTSTART;VALUE=DATE:20270105');
    expect(ics).toContain('RRULE:FREQ=MONTHLY;BYMONTHDAY=5');
    expect(ics).toContain('TRIGGER:-PT39H');
    expect(ics).toContain('SUMMARY:Loyer\\; appart −500\\,00');
    expect(ics.split('\r\n').every((l) => l.length <= 75)).toBe(true);
  });
  it('gère la fin de mois, la date de fin et ignore les inactifs', () => {
    const ics = recurringToIcs([{ ...base, dayOfMonth: 31, endDate: '2027-06-30' }, { ...base, id: 'r2', active: false }], '2027-02-01');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270228');
    expect(ics).toContain('BYMONTHDAY=-1;UNTIL=20270630');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  });
});
