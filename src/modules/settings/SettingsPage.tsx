import { Info, LayoutGrid, Palette, Shield, UploadCloud } from 'lucide-react';
import { Group, Page, Row } from '../../ui/primitives';

export function SettingsPage() {
  return (
    <Page title="Réglages">
      <Group>
        <Row icon={Shield} iconColor="#0a7aff" label="Sécurité" href="/reglages/securite" />
        <Row icon={UploadCloud} iconColor="#0f9d58" label="Sauvegarde et restauration" href="/reglages/sauvegarde" />
      </Group>
      <Group>
        <Row icon={Palette} iconColor="#d6336c" label="Apparence" href="/reglages/apparence" />
        <Row icon={LayoutGrid} iconColor="#f07800" label="Modules" href="/reglages/modules" />
      </Group>
      <Group>
        <Row icon={Info} iconColor="#8e8e93" label="À propos et confidentialité" href="/reglages/a-propos" />
      </Group>
    </Page>
  );
}
