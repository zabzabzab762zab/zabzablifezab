import { APP_VERSION } from '../../core/backup/backup';
import { Card, Group, Page, Row } from '../../ui/primitives';

export function AboutPage() {
  return (
    <Page title="À propos" back={{ label: 'Réglages', href: '/reglages' }}>
      <Group>
        <Row label="Version" detail={APP_VERSION} />
      </Group>
      <Card>
        <h2 className="text-[17px] font-semibold">Confidentialité</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] leading-snug text-ink-2">
          <li>Tes données sont chiffrées (AES-256-GCM) et restent sur cet appareil.</li>
          <li>L’appli n’a ni serveur, ni compte, ni pisteur, ni statistiques d’usage.</li>
          <li>Une règle de sécurité (Content Security Policy) interdit à l’appli d’envoyer des données vers un autre site.</li>
          <li>Aucune donnée n’est envoyée à une intelligence artificielle.</li>
          <li>Le code de l’appli est public sur GitHub ; tes données n’y sont jamais.</li>
        </ul>
      </Card>
    </Page>
  );
}
