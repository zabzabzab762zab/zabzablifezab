/** Add or edit a transaction, in a bottom sheet. Optional rule creation when re-categorizing an import. */
import { useEffect, useState } from 'react';
import { newId } from '../../../core/storage/recordStore';
import { Button, ConfirmSheet, Notice, Segmented, Sheet, Toggle } from '../../../ui/primitives';
import { useFinance } from '../data/financeContext';
import { todayIso } from '../domain/dates';
import { formatMoney, parseAmount } from '../domain/money';
import type { Transaction, TxKind } from '../domain/types';
import { CategorySelect, Field, inputCls, MoneyInput } from './common';

const KINDS: { id: TxKind; label: string }[] = [
  { id: 'expense', label: 'Dépense' },
  { id: 'income', label: 'Revenu' },
  { id: 'refund', label: 'Rembours.' },
  { id: 'transfer', label: 'Virement' },
];

export function TransactionSheet({ open, onClose, tx }: { open: boolean; onClose: () => void; tx: Transaction | null }) {
  const { data, saveTransactions, deleteTransactions, setRules } = useFinance();
  const [kind, setKind] = useState<TxKind>('expense');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [date, setDate] = useState(todayIso());
  const [planned, setPlanned] = useState<boolean | undefined>(undefined);
  const [note, setNote] = useState('');
  const [makeRule, setMakeRule] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setKind(tx?.kind ?? 'expense');
    setAmount(tx ? (Math.abs(tx.amount) / 100).toFixed(2).replace('.', ',') : '');
    setDescription(tx?.description ?? '');
    setCategoryId(tx?.categoryId ?? null);
    setDate(tx?.date.slice(0, 10) ?? todayIso());
    setPlanned(tx?.planned);
    setNote(tx?.note ?? '');
    setMakeRule(false);
    setError(null);
  }, [open, tx]);

  if (!data) return null;
  const imported = tx?.source.kind === 'revolut';
  const catKind = kind === 'income' ? 'income' : 'expense';
  const categoryChanged = !!tx && (categoryId !== tx.categoryId || kind !== tx.kind);

  async function save() {
    const cents = parseAmount(amount);
    if (cents === null || cents === 0) return setError('Indique un montant.');
    if (!description.trim()) return setError('Indique une description.');
    const abs = Math.abs(cents);
    // Imported amounts keep their bank sign; a manual one gets its sign from the type.
    const signed = imported && tx ? Math.sign(tx.amount) * abs : kind === 'expense' || (kind === 'transfer' && cents < 0) ? -abs : abs;
    const next: Transaction = {
      ...(tx ?? {
        id: newId(),
        account: 'manual',
        status: 'done',
        source: { kind: 'manual' },
        createdAt: new Date().toISOString(),
        paymentMethod: 'card',
      }),
      kind,
      amount: signed,
      description: description.trim(),
      categoryId: kind === 'transfer' ? null : categoryId,
      categorizedBy: kind === 'transfer' || categoryId ? 'user' : 'none',
      date: `${date}T${tx?.date.slice(11, 16) || new Date().toTimeString().slice(0, 5)}`,
      planned,
      note: note.trim() || undefined,
    } as Transaction;
    await saveTransactions([next]);
    if (makeRule && imported && data) {
      await setRules([
        { id: newId(), match: { op: 'contains', value: next.description, sign: next.amount < 0 ? 'out' : 'in' }, set: { kind, categoryId: next.categoryId }, createdAt: new Date().toISOString() },
        ...data.rules,
      ]);
    }
    onClose();
  }

  return (
    <>
      <Sheet open={open && !confirmDelete} onClose={onClose} title={tx ? 'Opération' : 'Nouvelle opération'}>
        <Segmented<TxKind> label="Type" value={kind} options={KINDS} onChange={setKind} />
        <MoneyInput label="Montant" value={amount} onChange={setAmount} autoFocus={!tx} />
        <Field label="Description">
          <input className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex. Boulangerie" />
        </Field>
        {kind !== 'transfer' && <CategorySelect value={categoryId} onChange={setCategoryId} kind={catKind} categories={data.categories} />}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          {kind === 'expense' && (
            <Field label="Prévue ?">
              <div className="flex min-h-12 items-center justify-between rounded-xl border border-sep px-3">
                <span className="text-[15px]">{planned === undefined ? '—' : planned ? 'Prévue' : 'Imprévue'}</span>
                <Toggle label="Dépense prévue" checked={planned === true} onChange={(v) => setPlanned(v)} />
              </div>
            </Field>
          )}
        </div>
        <Field label="Note (facultatif)">
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {imported && categoryChanged && kind !== 'transfer' && categoryId && (
          <label className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="checkbox" className="size-5 accent-[var(--accent)]" checked={makeRule} onChange={(e) => setMakeRule(e.target.checked)} />
            Toujours classer « {description.slice(0, 28)} » ainsi
          </label>
        )}
        {imported && kind === 'transfer' && categoryChanged && (
          <label className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="checkbox" className="size-5 accent-[var(--accent)]" checked={makeRule} onChange={(e) => setMakeRule(e.target.checked)} />
            Toujours traiter « {description.slice(0, 28)} » comme un virement entre mes comptes
          </label>
        )}
        {tx?.status === 'pending' && <Notice tone="warning">Paiement en attente chez Revolut : il sera mis à jour au prochain import.</Notice>}
        {imported && <p className="px-1 text-[13px] text-ink-2">Importée de Revolut · montant d’origine {formatMoney(tx!.amount)}</p>}
        {error && <Notice tone="danger">{error}</Notice>}
        <Button className="w-full" onClick={save}>Enregistrer</Button>
        {tx && <Button variant="plain" className="w-full !text-danger" onClick={() => setConfirmDelete(true)}>Supprimer</Button>}
      </Sheet>
      <ConfirmSheet
        open={confirmDelete}
        title="Supprimer cette opération ?"
        message={imported ? 'Elle reviendra si tu réimportes un relevé qui la contient.' : 'Cette action est définitive.'}
        confirmLabel="Supprimer"
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false);
          if (tx) await deleteTransactions([tx.id]);
          onClose();
        }}
      />
    </>
  );
}
