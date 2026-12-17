/** Honest placeholder for modules not built yet: says which lot delivers them. */
import { Hammer } from 'lucide-react';
import { MODULES, type ModuleId } from '../../core/config/config';
import { Card, Page } from '../../ui/primitives';

export function ModulePage({ id, back }: { id: ModuleId; back?: boolean }) {
  const m = MODULES.find((x) => x.id === id)!;
  return (
    <Page title={m.label} back={back ? { label: 'Plus', href: '/plus' } : undefined}>
      <Card>
        <div className="flex gap-3">
          <Hammer className="mt-0.5 shrink-0 text-ink-3" size={22} />
          <div>
            <h2 className="text-[17px] font-semibold">Arrive au lot {m.lot}</h2>
            <p className="mt-1 text-[15px] text-ink-2">{m.description}. Ce module n’est pas encore construit : rien ici n’est simulé.</p>
          </div>
        </div>
      </Card>
    </Page>
  );
}
