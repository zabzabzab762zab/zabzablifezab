/** Debts: what's left to repay, repayment history, link to a fixed charge. */
import { useState } from 'react';
import { Button, Card, Group, Notice, Page, Row, Sheet } from '../../../ui/primitives';
import { newId, useFinance } from '../data/financeContext';
import { formatShort, todayIso } from '../domain/dates';
import { formatMoney, parseAmount } from '../domain/money';
import type { Debt } from '../domain/types';
import { Bar, ConfirmDeleteButton, Field, inputCls, Loading, MoneyInput } from './common';

type Draft = { id: string; name: string; lender: string; initial: string; remaining: string; monthly: string; dueDay: string; notes: string; isNew: boolean };
const toText = (c: number) => (c ? String(c / 100).replace('.', ',') : '');

export function DebtsPage() {
  const { data, setDebts, setRecurring } = useFinance();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pay, setPay] = useState<{ debt: Debt; amount: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  if (!data) return <Loading />;
  const total = data.debts.reduce((s, d) => s + d.remaining, 0);

  async function save() {
    if (!draft) return;
    const initial = parseAmount(draft.initial) ?? 0;
    const remaining = draft.remaining.trim() ? (parseAmount(draft.remaining) ?? 0) : initial;
    const old = data!.debts.find((d) => d.id === draft.id);
    const debt: Debt = {
      id: draft.id, name: draft.name.trim(), lender: draft.lender.trim() || undefined, initial: Math.abs(initial), remaining: Math.abs(remaining),
      monthlyPayment: Math.abs(parseAmount(draft.monthly) ?? 0), dueDay: Number(draft.dueDay) || undefined, notes: draft.notes.trim() || undefined, history: old?.history ?? [],
    };
    await setDebts([...data!.debts.filter((d) => d.id !== debt.id), debt]);
    setDraft(null);
  }
  async function recordPayment() {
    if (!pay) return;
    const amount = Math.abs(parseAmount(pay.amount) ?? 0);
    if (!amount) return;
    const d = pay.debt;
    const next = { ...d, remaining: Math.max(0, d.remaining - amount), history: [...d.history, { date: todayIso(), amount }] };
    await setDebts(data!.debts.map((x) => (x.id === d.id ? next : x)));
    setPay(null);
    if (next.remaining === 0) setMsg(`« ${d.name} » est remboursé. Bravo !`);
  }
  async function makeRecurring(d: Debt) {
    if (data!.recurring.some((r) => r.name === d.name)) return setMsg('Une charge fixe avec ce nom existe déjà.');
    await setRecurring([...data!.recurring, { id: newId(), kind: 'expense', name: d.name, amount: d.monthlyPayment, dayOfMonth: d.dueDay ?? 5, frequency: 'monthly', categoryId: 'dettes', active: true, reminderDaysBefore: 1 }]);
    setMsg(`Charge fixe « ${d.name} » créée : elle est déduite de ton reste à dépenser.`);
  }
  async function remove(id: string) {
    await setDebts(data!.debts.filter((d) => d.id !== id));
    setDraft(null);
  }

  return (
    <Page title="Dettes" back={{ label: 'Finances', href: '/finances' }}>
      {data.debts.length > 0 && (
        <Card>
          <div className="text-[13px] text-ink-2">Total restant à rembourser</div>
          <div className="text-[28px] font-bold tabular">{formatMoney(total)}</div>
        </Card>
      )}
      {msg && <Notice tone="good">{msg}</Notice>}
      {data.debts.map((d) => {
        const months = d.monthlyPayment ? Math.ceil(d.remaining / d.monthlyPayment) : null;
        return (
          <Group key={d.id} title={d.lender ? `${d.name} · ${d.lender}` : d.name}>
            <div className="px-4 py-3">
              <div className="flex justify-between text-[15px]"><span>Reste <b className="tabular">{formatMoney(d.remaining)}</b></span><span className="text-ink-2 tabular">sur {formatMoney(d.initial)}</span></div>
              <div className="mt-1.5"><Bar ratio={d.initial ? 1 - d.remaining / d.initial : 0} color="var(--good)" /></div>
              {months !== null && d.remaining > 0 && <div className="mt-1 text-[13px] text-ink-2">{formatMoney(d.monthlyPayment)} par mois · environ {months} mois restant{months > 1 ? 's' : ''} (estimation)</div>}
              {d.history.length > 0 && <div className="mt-1 text-[13px] text-ink-2">Dernier remboursement : {formatMoney(d.history[d.history.length - 1].amount)} le {formatShort(d.history[d.history.length - 1].date)}</div>}
            </div>
            {d.remaining > 0 && <Row label="Noter un remboursement" onClick={() => setPay({ debt: d, amount: toText(d.monthlyPayment) })} />}
            {d.monthlyPayment > 0 && !data.recurring.some((r) => r.name === d.name) && <Row label="Créer la charge fixe mensuelle" onClick={() => makeRecurring(d)} />}
            <Row label="Modifier" onClick={() => setDraft({ id: d.id, name: d.name, lender: d.lender ?? '', initial: toText(d.initial), remaining: toText(d.remaining), monthly: toText(d.monthlyPayment), dueDay: d.dueDay ? String(d.dueDay) : '', notes: d.notes ?? '', isNew: false })} />
          </Group>
        );
      })}
      <Group>
        <Row label="Ajouter une dette" onClick={() => setDraft({ id: newId(), name: '', lender: '', initial: '', remaining: '', monthly: '', dueDay: '', notes: '', isNew: true })} />
      </Group>

      <Sheet open={draft !== null} onClose={() => setDraft(null)} title={draft?.isNew ? 'Nouvelle dette' : 'Modifier la dette'}>
        {draft && (
          <>
            <Field label="Nom"><input className={inputCls} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Prêt permis, Klarna…" /></Field>
            <Field label="Prêteur (facultatif)"><input className={inputCls} value={draft.lender} onChange={(e) => setDraft({ ...draft, lender: e.target.value })} /></Field>
            <MoneyInput label="Montant emprunté" value={draft.initial} onChange={(v) => setDraft({ ...draft, initial: v })} />
            <MoneyInput label="Reste à rembourser (vide = tout)" value={draft.remaining} onChange={(v) => setDraft({ ...draft, remaining: v })} />
            <MoneyInput label="Mensualité" value={draft.monthly} onChange={(v) => setDraft({ ...draft, monthly: v })} />
            <Field label="Jour de prélèvement (facultatif)"><input className={inputCls} inputMode="numeric" value={draft.dueDay} onChange={(e) => setDraft({ ...draft, dueDay: e.target.value.replace(/\D/g, '').slice(0, 2) })} /></Field>
            <Field label="Notes"><input className={inputCls} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} /></Field>
            <Button className="w-full" disabled={!draft.name.trim() || !(parseAmount(draft.initial) ?? 0)} onClick={save}>Enregistrer</Button>
            {!draft.isNew && <ConfirmDeleteButton label="Supprimer cette dette" confirmLabel="Supprimer cette dette et son historique de remboursements ?" onConfirm={() => remove(draft.id)} />}
          </>
        )}
      </Sheet>
      <Sheet open={pay !== null} onClose={() => setPay(null)} title="Remboursement">
        {pay && (
          <>
            <MoneyInput label="Montant remboursé" value={pay.amount} onChange={(v) => setPay({ ...pay, amount: v })} autoFocus />
            <Button className="w-full" disabled={!(parseAmount(pay.amount) ?? 0)} onClick={recordPayment}>Enregistrer</Button>
          </>
        )}
      </Sheet>
    </Page>
  );
}
