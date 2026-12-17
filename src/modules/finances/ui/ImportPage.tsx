/** Revolut CSV import: preview first, nothing is written before "Importer". */
import { FileUp } from 'lucide-react';
import { useRef, useState } from 'react';
import { newId } from '../../../core/storage/recordStore';
import { Button, Card, Notice, Page } from '../../../ui/primitives';
import { useFinance } from '../data/financeContext';
import { formatShort } from '../domain/dates';
import { planImport, revertedPendingIds, type ImportPlan } from '../domain/importPlan';
import { formatMoney } from '../domain/money';
import { looseKey, parseRevolut, StatementError, type RevolutRow } from '../domain/revolut';
import { totals } from '../domain/summary';
import { CategorizeGroups } from './CategorizeGroups';
import { Loading } from './common';

export function ImportPage() {
  const { data, saveTransactions, deleteTransactions } = useFinance();
  const input = useRef<HTMLInputElement>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [toRemove, setToRemove] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!data) return <Loading />;

  async function pick(f?: File) {
    if (!f || !data) return;
    setError(null);
    setResult(null);
    setPlan(null);
    try {
      const rows: RevolutRow[] = parseRevolut(await f.text());
      setPlan(planImport(rows, data.transactions, data.rules, data.categories, newId));
      setToRemove(revertedPendingIds(rows, data.transactions, looseKey));
    } catch (e) {
      setError(e instanceof StatementError ? e.message : 'Ce fichier n’a pas pu être lu. Choisis le relevé CSV exporté depuis Revolut.');
    } finally {
      if (input.current) input.current.value = '';
    }
  }

  async function run() {
    if (!plan) return;
    setBusy(true);
    try {
      await saveTransactions([...plan.toAdd, ...plan.toUpdate]);
      if (toRemove.length) await deleteTransactions(toRemove);
      setResult(`${plan.toAdd.length} opérations ajoutées, ${plan.toUpdate.length} mises à jour${toRemove.length ? `, ${toRemove.length} annulée(s) retirée(s)` : ''}.`);
      setPlan(null);
    } catch {
      setError('L’import a échoué. Rien n’a été modifié.');
    } finally {
      setBusy(false);
    }
  }

  const t = plan ? totals(plan.toAdd) : null;
  const uncategorized = plan ? plan.toAdd.filter((x) => x.kind !== 'transfer' && !x.categoryId).length : 0;
  return (
    <Page title="Importer" subtitle="Relevé Revolut au format CSV ou Excel (.csv)" back={{ label: 'Finances', href: '/finances' }}>
      <input ref={input} type="file" accept=".csv,text/csv,text/comma-separated-values" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      {!plan && (
        <>
          <Card>
            <ol className="list-decimal space-y-1 pl-5 text-[15px] text-ink-2">
              <li>Dans Revolut : Accueil, Comptes, compte EUR.</li>
              <li>Plus (…), Relevé, choisis la période, format Excel.</li>
              <li>Enregistre le fichier dans Fichiers, puis choisis-le ici.</li>
            </ol>
            <p className="mt-2 text-[13px] text-ink-2">Les opérations déjà importées sont reconnues : tu peux importer des périodes qui se chevauchent.</p>
          </Card>
          <Button className="flex w-full items-center justify-center gap-2" onClick={() => input.current?.click()}>
            <FileUp size={20} /> Choisir le fichier
          </Button>
        </>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
      {result && <Notice tone="good">{result}</Notice>}
      {plan && t && (
        <>
          <Card>
            <h2 className="text-[17px] font-semibold">Aperçu</h2>
            {plan.range && <p className="text-[15px] text-ink-2">Du {formatShort(plan.range.from.slice(0, 10))} au {formatShort(plan.range.to.slice(0, 10))}</p>}
            <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1.5 text-[15px]">
              <dt>Nouvelles opérations</dt><dd className="font-semibold tabular">{plan.toAdd.length}</dd>
              <dt className="pl-3 text-ink-2">dont virements entre tes comptes</dt><dd className="tabular text-ink-2">{plan.toAdd.filter((x) => x.kind === 'transfer').length}</dd>
              <dt className="pl-3 text-ink-2">dont à catégoriser</dt><dd className="tabular text-ink-2">{uncategorized}</dd>
              <dt className="pl-3 text-ink-2">dont en attente</dt><dd className="tabular text-ink-2">{plan.toAdd.filter((x) => x.status === 'pending').length}</dd>
              <dt>Paiements en attente devenus définitifs</dt><dd className="tabular">{plan.toUpdate.length}</dd>
              <dt>Déjà importées (ignorées)</dt><dd className="tabular">{plan.duplicates}</dd>
              <dt>Annulées par Revolut (ignorées)</dt><dd className="tabular">{plan.skippedReverted}</dd>
              {toRemove.length > 0 && (<><dt>En attente puis annulées (retirées)</dt><dd className="tabular">{toRemove.length}</dd></>)}
              {plan.currencyIssues > 0 && (<><dt className="text-warning">Autres devises (ignorées)</dt><dd className="tabular">{plan.currencyIssues}</dd></>)}
            </dl>
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-sep pt-3 text-[15px]">
              <div><div className="text-[12px] text-ink-2">Revenus</div><div className="font-semibold tabular text-good">{formatMoney(t.income)}</div></div>
              <div><div className="text-[12px] text-ink-2">Dépenses</div><div className="font-semibold tabular">{formatMoney(t.spending)}</div></div>
            </div>
          </Card>
          <Button className="w-full" disabled={busy || plan.toAdd.length + plan.toUpdate.length + toRemove.length === 0} onClick={run}>
            {busy ? 'Chiffrement et enregistrement…' : `Importer ${plan.toAdd.length + plan.toUpdate.length} opérations`}
          </Button>
          <Button variant="plain" className="w-full" onClick={() => setPlan(null)}>Annuler</Button>
        </>
      )}
      {(result || (!plan && data.transactions.some((x) => x.kind !== 'transfer' && !x.categoryId))) && (
        <section className="space-y-2">
          <h2 className="px-4 text-[13px] uppercase tracking-wide text-ink-2">À catégoriser</h2>
          <p className="px-4 text-[13px] text-ink-2">Un choix classe toutes les opérations identiques, et les prochaines.</p>
          <CategorizeGroups />
        </section>
      )}
    </Page>
  );
}
