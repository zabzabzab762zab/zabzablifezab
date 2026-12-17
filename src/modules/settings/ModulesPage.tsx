import { MODULES } from '../../core/config/config';
import { useVault } from '../../app/vaultContext';
import { Group, Page, Row, Toggle } from '../../ui/primitives';

export function ModulesPage() {
  const { config, updateConfig } = useVault();
  return (
    <Page title="Modules" back={{ label: 'Réglages', href: '/reglages' }}>
      <Group footer="Désactiver un module le masque seulement : aucune donnée n’est supprimée, et tu peux le réactiver à tout moment.">
        {MODULES.map((m) => (
          <Row
            key={m.id}
            label={<span>{m.label}<span className="block text-[13px] text-ink-2">{m.description}</span></span>}
            right={
              <Toggle
                label={m.label}
                checked={config.modules[m.id].enabled}
                onChange={(enabled) => updateConfig((c) => ({ ...c, modules: { ...c.modules, [m.id]: { enabled } } }))}
              />
            }
          />
        ))}
      </Group>
    </Page>
  );
}
