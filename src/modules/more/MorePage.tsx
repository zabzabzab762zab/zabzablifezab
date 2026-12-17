import { Lock } from 'lucide-react';
import { ICON_COLORS, SECONDARY, SETTINGS_ITEM } from '../../app/nav';
import { useVault } from '../../app/vaultContext';
import { Group, Page, Row } from '../../ui/primitives';

export function MorePage() {
  const { config, lock } = useVault();
  const items = SECONDARY.filter((i) => !i.module || config.modules[i.module].enabled);
  return (
    <Page title="Plus">
      {items.length > 0 && (
        <Group>
          {items.map((i) => (
            <Row key={i.path} icon={i.icon} iconColor={i.module && ICON_COLORS[i.module]} label={i.label} href={i.path} />
          ))}
        </Group>
      )}
      <Group>
        <Row icon={SETTINGS_ITEM.icon} iconColor="#8e8e93" label="Réglages" href="/reglages" />
        <Row icon={Lock} iconColor="#48484a" label="Verrouiller maintenant" onClick={lock} />
      </Group>
    </Page>
  );
}
