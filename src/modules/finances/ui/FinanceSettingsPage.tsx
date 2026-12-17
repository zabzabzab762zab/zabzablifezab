/** How periods and the "reste à dépenser" are computed. */
import { useState } from 'react';
import { Button, Group, Notice, Page } from '../../../ui/primitives';
import { useFinance } from '../data/financeContext';
import { formatMoney, parseAmount } from '../domain/money';
import { paydays } from '../domain/period';
import { formatShort } from '../domain/dates';
import { CategorySelect, Field, inputCls, Loading, MoneyInput } from './common';

const txt = (c: number) => String(c / 100).replace('.', ',');

export function FinanceSettingsPage() {
  const { data, setSettings } = useFinance();
  const [form, setForm] = useState(() => (data ? { day: String(data.settings.periodStartDay), min: txt(data.settings.salaryMinAmount), savings: txt(data.settings.savingsTarget), salaryCat: data.settings.salaryCategoryId } : null));
  const [saved, setSaved] = useState(false);
  if (!data || !form) return <Loading />;
  const days = paydays(data.transactions, data.settings).slice(-4);

  async function save() {
    const day = Math.min(28, Math.max(1, Number(form!.day) || 25));
    await setSettings({
      ...data!.settings,
      periodStartDay: day,
      salaryCategoryId: form!.salaryCat,
      salaryMinAmount: Math.abs(parseAmount(form!.min) ?? data!.settings.salaryMinAmount),
      savingsTarget: Math.abs(parseAmount(form!.savings) ?? 0),
    });
    setSaved(true);
  }

  return (
    <Page title="Réglages des finances" back={{ label: 'Finances', href: '/finances' }}>
      <Group title="Période de paie" footer="Une période commence le jour où ton salaire arrive. Sans salaire détecté, elle commence le jour choisi.">
        <div className="space-y-3 p-4">
          <CategorySelect label="Catégorie du salaire" kind="income" allowNone={false} categories={data.categories} value={form.salaryCat} onChange={(v) => v && setForm({ ...form, salaryCat: v })} />
          <MoneyInput label="Montant minimum d’un salaire" value={form.min} onChange={(v) => setForm({ ...form, min: v })} />
          <Field label="Jour de début par défaut (1 à 28)"><input className={inputCls} inputMode="numeric" value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value.replace(/\D/g, '').slice(0, 2) })} /></Field>
          <p className="text-[13px] text-ink-2">{days.length ? `Paies détectées : ${days.map(formatShort).join(', ')}.` : 'Aucune paie détectée : classe ton salaire dans la bonne catégorie.'}</p>
        </div>
      </Group>
      <Group title="Épargne" footer="Montant mis de côté à chaque paie. Il est retiré du reste à dépenser pour que tu ne le dépenses pas.">
        <div className="p-4"><MoneyInput label="Épargne par période" value={form.savings} onChange={(v) => setForm({ ...form, savings: v })} /></div>
      </Group>
      <Button className="w-full" onClick={save}>Enregistrer</Button>
      {saved && <Notice tone="good">Enregistré. Épargne prévue : {formatMoney(Math.abs(parseAmount(form.savings) ?? 0))} par période.</Notice>}
    </Page>
  );
}
