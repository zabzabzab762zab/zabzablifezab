/** Categories (add, rename, colour, archive) and automatic rules (list, delete). */
import { useState } from 'react';
import { Button, Group, Notice, Page, Row, Segmented, Sheet, Toggle } from '../../../ui/primitives';
import { newId, useFinance } from '../data/financeContext';
import type { Category, Rule } from '../domain/types';
import { ConfirmDeleteButton, Dot, Field, inputCls, Loading } from './common';

const COLORS = ['#34c759', '#30b0c7', '#007aff', '#5856d6', '#af52de', '#ff2d55', '#ff3b30', '#ff9500', '#ffcc00', '#a2845e', '#8e8e93'];
const OPS: Record<Rule['match']['op'], string> = { contains: 'contient', equals: 'est exactement', startsWith: 'commence par' };

export function CategoriesPage() {
  const { data, setCategories, setRules, categoryById } = useFinance();
  const [kind, setKind] = useState<Category['kind']>('expense');
  const [edit, setEdit] = useState<(Category & { isNew: boolean }) | null>(null);
  const [rule, setRule] = useState<Rule | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  if (!data) return <Loading />;

  const list = data.categories.filter((c) => c.kind === kind);
  const roots = list.filter((c) => !c.parentId);
  const used = (id: string) => data.transactions.filter((t) => t.categoryId === id).length;

  async function save() {
    if (!edit || !edit.name.trim()) return;
    const { isNew: _, ...c } = edit;
    const next = { ...c, name: c.name.trim() };
    await setCategories(data!.categories.some((x) => x.id === c.id) ? data!.categories.map((x) => (x.id === c.id ? next : x)) : [...data!.categories, next]);
    setEdit(null);
  }
  async function deleteRule(r: Rule) {
    const n = await setRules(data!.rules.filter((x) => x.id !== r.id));
    setRule(null);
    setMsg(`Règle supprimée. ${n} opération${n > 1 ? 's' : ''} reclassée${n > 1 ? 's' : ''} (celles que tu as classées à la main ne bougent pas).`);
  }
  const ruleTarget = (r: Rule) =>
    r.set.kind === 'transfer' ? 'Virement interne' : `${r.set.kind === 'refund' ? 'Remboursement · ' : ''}${r.set.categoryId ? (categoryById.get(r.set.categoryId)?.name ?? '?') : 'À catégoriser'}`;

  return (
    <Page title="Catégories et règles" back={{ label: 'Finances', href: '/finances' }}>
      <Segmented label="Type" value={kind} options={[{ id: 'expense', label: 'Dépenses' }, { id: 'income', label: 'Revenus' }]} onChange={setKind} />
      <Group>
        {roots.map((c) => [
          <Row key={c.id} label={<span className={`flex items-center gap-2 ${c.archived ? 'text-ink-3' : ''}`}><Dot color={c.color} />{c.name}{c.archived ? ' (archivée)' : ''}</span>} onClick={() => setEdit({ ...c, isNew: false })} />,
          ...list.filter((s) => s.parentId === c.id).map((s) => (
            <Row key={s.id} label={<span className={`flex items-center gap-2 pl-5 ${s.archived ? 'text-ink-3' : ''}`}><Dot color={s.color} />{s.name}</span>} onClick={() => setEdit({ ...s, isNew: false })} />
          )),
        ])}
        <Row label="Ajouter une catégorie" onClick={() => setEdit({ id: newId(), name: '', kind, color: COLORS[0], parentId: null, isNew: true })} />
      </Group>

      {msg && <Notice tone="good">{msg}</Notice>}
      <Group title="Règles automatiques" footer="Créées quand tu choisis « toujours classer ainsi ». Elles s’appliquent aux prochains imports.">
        {data.rules.length === 0 && <Row label="Aucune règle pour l’instant" />}
        {[...data.rules].sort((a, b) => a.match.value.localeCompare(b.match.value)).map((r) => (
          <Row key={r.id} onClick={() => setRule(r)}
            label={<span className="block truncate text-[15px]">« {r.match.value} »</span>}
            detail={<span className="text-[13px]">{ruleTarget(r)}</span>} />
        ))}
      </Group>

      <Sheet open={edit !== null} onClose={() => setEdit(null)} title={edit?.isNew ? 'Nouvelle catégorie' : 'Modifier la catégorie'}>
        {edit && (
          <>
            <Field label="Nom"><input className={inputCls} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Sous-catégorie de">
              <select className={inputCls} value={edit.parentId ?? ''} onChange={(e) => setEdit({ ...edit, parentId: e.target.value || null })}
                disabled={data.categories.some((c) => c.parentId === edit.id)}>
                <option value="">Aucune (catégorie principale)</option>
                {roots.filter((c) => c.id !== edit.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <div role="radiogroup" aria-label="Couleur" className="flex flex-wrap gap-2 px-1">
              {COLORS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={edit.color === c} aria-label={c} onClick={() => setEdit({ ...edit, color: c })}
                  className={`size-9 rounded-full ${edit.color === c ? 'ring-2 ring-ink ring-offset-2 ring-offset-bg' : ''}`} style={{ background: c }} />
              ))}
            </div>
            {!edit.isNew && <Toggle label="Archivée (cachée des choix, l’historique reste)" checked={!!edit.archived} onChange={(v) => setEdit({ ...edit, archived: v })} />}
            {!edit.isNew && <p className="px-1 text-[13px] text-ink-2">{used(edit.id)} opération(s) dans cette catégorie. On archive au lieu de supprimer pour ne rien perdre.</p>}
            <Button className="w-full" disabled={!edit.name.trim()} onClick={save}>Enregistrer</Button>
          </>
        )}
      </Sheet>
      <Sheet open={rule !== null} onClose={() => setRule(null)} title="Règle">
        {rule && (
          <>
            <p className="text-[15px]">Si la description {OPS[rule.match.op]} « {rule.match.value} »{rule.match.sign ? (rule.match.sign === 'in' ? ' (argent reçu)' : ' (argent dépensé)') : ''}, classer en <b>{ruleTarget(rule)}</b>.</p>
            <ConfirmDeleteButton label="Supprimer cette règle" confirmLabel="Supprimer cette règle ? Les opérations qu’elle classait redeviendront « à catégoriser »." onConfirm={() => deleteRule(rule)} />
          </>
        )}
      </Sheet>
    </Page>
  );
}
