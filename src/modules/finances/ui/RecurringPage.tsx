/** Fixed charges (loyer, abonnements) and recurring incomes (salaire, aides). */
import { CalendarPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { saveFile } from '../../../core/backup/download';
import { Button, Group, Notice, Page, Row, Segmented, Sheet, Toggle } from '../../../ui/primitives';
import { newId, useFinance } from '../data/financeContext';
import { formatShort } from '../domain/dates';
import { recurringToIcs } from '../domain/ics';
import { formatMoney, parseAmount } from '../domain/money';
import { detectRecurring, recurringStatus } from '../domain/summary';
import type { Frequency, Recurring } from '../domain/types';
import { CategorySelect, ConfirmDeleteButton, Field, inputCls, Loading, MoneyInput, usePeriodNav } from './common';

const FREQ: { id: Frequency; label: string }[] = [
  { id: 'monthly', label: 'Mensuel' },
  { id: 'quarterly', label: 'Trimestriel' },
  { id: 'yearly', label: 'Annuel' },
];
const CERTAINTY = [
  { id: 'sure' as const, label: 'Sûr' },
  { id: 'probable' as const, label: 'Probable' },
  { id: 'uncertain' as const, label: 'Incertain' },
];
const STATUS = { done: 'payé', upcoming: 'à venir', late: 'en retard' } as const;

type Draft = Omit<Recurring, 'amount'> & { amountText: string };
const blank = (kind: Recurring['kind']): Draft => ({
  id: newId(), kind, name: '', amountText: '', dayOfMonth: 5, frequency: 'monthly', categoryId: null, active: true,
  certainty: kind === 'income' ? 'sure' : undefined, reminderDaysBefore: 1,
});

export function RecurringPage() {
  const { data, setRecurring } = useFinance();
  const { period, today } = usePeriodNav();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const suggestions = useMemo(() => (data ? detectRecurring(data.transactions, data.recurring) : []), [data]);
  if (!data || !period) return <Loading />;
  const statuses = new Map(recurringStatus(data.recurring.filter((r) => r.active), data.transactions, period, today).map((s) => [s.item.id, s]));

  function open(r: Recurring) {
    setIsNew(false);
    setDraft({ ...r, amountText: String(r.amount / 100).replace('.', ',') });
  }
  async function save() {
    if (!draft) return;
    const amount = parseAmount(draft.amountText);
    if (!draft.name.trim() || amount === null || amount === 0) return;
    const { amountText: _, ...rest } = draft;
    const item: Recurring = { ...rest, name: draft.name.trim(), amount: Math.abs(amount), dayOfMonth: Math.min(31, Math.max(1, draft.dayOfMonth || 1)) };
    await setRecurring([...data!.recurring.filter((r) => r.id !== item.id), item]);
    setDraft(null);
  }
  async function remove(id: string) {
    await setRecurring(data!.recurring.filter((r) => r.id !== id));
    setDraft(null);
  }
  async function exportIcs() {
    const res = await saveFile('life-os-finances.ics', recurringToIcs(data!.recurring, today), 'text/calendar');
    if (res !== 'cancelled') setMsg('Ouvre le fichier puis « Ajouter tout » pour l’ajouter à Calendrier. Réimporter crée des doublons : supprime d’abord l’ancien calendrier.');
  }

  const list = (kind: Recurring['kind']) =>
    data.recurring.filter((r) => r.kind === kind).sort((a, b) => a.dayOfMonth - b.dayOfMonth).map((r) => {
      const s = statuses.get(r.id);
      return (
        <Row key={r.id} label={<span className={r.active ? '' : 'text-ink-3'}>{r.name}</span>} onClick={() => open(r)}
          detail={
            <span className="text-right">
              <span className="tabular">{formatMoney(r.amount)}</span>
              <span className={`block text-[12px] ${s?.status === 'late' ? 'text-danger' : s?.status === 'done' ? 'text-good' : ''}`}>
                {!r.active ? 'désactivé' : s ? `${r.kind === 'income' && s.status === 'done' ? 'reçu' : STATUS[s.status]} · ${formatShort(s.due)}` : `le ${r.dayOfMonth}`}
                {r.certainty && r.certainty !== 'sure' ? ` · ${r.certainty === 'probable' ? 'probable' : 'incertain'}` : ''}
              </span>
            </span>
          } />
      );
    });

  return (
    <Page title="Charges et revenus fixes" back={{ label: 'Finances', href: '/finances' }}>
      <Notice>Les charges à venir sont déduites du reste à dépenser. Les revenus incertains ne sont jamais comptés d’avance.</Notice>
      <Group title="Charges fixes">
        {list('expense')}
        <Row label="Ajouter une charge" onClick={() => { setIsNew(true); setDraft(blank('expense')); }} />
      </Group>
      <Group title="Revenus réguliers">
        {list('income')}
        <Row label="Ajouter un revenu" onClick={() => { setIsNew(true); setDraft(blank('income')); }} />
      </Group>
      {suggestions.length > 0 && (
        <Group title="Détectés dans tes relevés" footer="Opérations revenues au moins 2 mois de suite. Touche pour vérifier et ajouter.">
          {suggestions.slice(0, 8).map((s) => (
            <Row key={s.matchText + s.kind} label={s.name} detail={`${s.kind === 'income' ? '+' : ''}${formatMoney(s.amount)} · le ${s.dayOfMonth}`}
              onClick={() => { setIsNew(true); setDraft({ ...blank(s.kind), name: s.name, amountText: String(s.amount / 100).replace('.', ','), dayOfMonth: s.dayOfMonth, categoryId: s.categoryId, matchText: s.matchText }); }} />
          ))}
        </Group>
      )}
      {data.recurring.some((r) => r.active) && (
        <Group footer="Rappels dans l’app Calendrier de l’iPhone, sans compte ni serveur.">
          <Row icon={CalendarPlus} iconColor="#ff3b30" label="Ajouter à Calendrier (.ics)" onClick={exportIcs} />
        </Group>
      )}
      {msg && <Notice tone="good">{msg}</Notice>}

      <Sheet open={draft !== null} onClose={() => setDraft(null)} title={isNew ? (draft?.kind === 'income' ? 'Nouveau revenu' : 'Nouvelle charge') : 'Modifier'}>
        {draft && (
          <>
            <Field label="Nom"><input className={inputCls} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder={draft.kind === 'income' ? 'Salaire, CAF…' : 'Loyer, Spotify…'} /></Field>
            <MoneyInput label="Montant" value={draft.amountText} onChange={(v) => setDraft({ ...draft, amountText: v })} />
            <Field label="Jour du mois"><input className={inputCls} inputMode="numeric" value={draft.dayOfMonth || ''} onChange={(e) => setDraft({ ...draft, dayOfMonth: Number(e.target.value.replace(/\D/g, '').slice(0, 2)) })} /></Field>
            <Segmented label="Fréquence" value={draft.frequency === 'weekly' ? 'monthly' : draft.frequency} options={FREQ} onChange={(v) => setDraft({ ...draft, frequency: v })} />
            <CategorySelect kind={draft.kind} categories={data.categories} value={draft.categoryId} onChange={(v) => setDraft({ ...draft, categoryId: v })} />
            <Field label="Texte reconnu sur le relevé (pour cocher « payé » tout seul)"><input className={inputCls} value={draft.matchText ?? ''} onChange={(e) => setDraft({ ...draft, matchText: e.target.value || undefined })} placeholder="ex. spotify" autoCapitalize="none" /></Field>
            {draft.kind === 'income' && <Segmented label="Certitude" value={draft.certainty ?? 'sure'} options={CERTAINTY} onChange={(v) => setDraft({ ...draft, certainty: v })} />}
            <Field label="Se termine le (facultatif)"><input type="date" className={inputCls} value={draft.endDate ?? ''} onChange={(e) => setDraft({ ...draft, endDate: e.target.value || undefined })} /></Field>
            <Field label="Rappel (jours avant)"><input className={inputCls} inputMode="numeric" value={draft.reminderDaysBefore ?? 1} onChange={(e) => setDraft({ ...draft, reminderDaysBefore: Number(e.target.value.replace(/\D/g, '').slice(0, 2)) })} /></Field>
            <Toggle label="Actif" checked={draft.active} onChange={(v) => setDraft({ ...draft, active: v })} />
            <Button className="w-full" disabled={!draft.name.trim() || !(parseAmount(draft.amountText) ?? 0)} onClick={save}>Enregistrer</Button>
            {!isNew && <ConfirmDeleteButton label="Supprimer" confirmLabel={`Supprimer « ${draft.name} » ? Les opérations déjà importées ne sont pas touchées.`} onConfirm={() => remove(draft.id)} />}
          </>
        )}
      </Sheet>
    </Page>
  );
}
