import { useState } from 'react';
import { backupFileName, createBackup } from '../../core/backup/backup';
import { saveFile } from '../../core/backup/download';
import { getDb } from '../../core/storage/db';
import { useVault } from '../../app/vaultContext';
import { Button, ConfirmSheet, Group, Notice, Page, Row } from '../../ui/primitives';
import { formatDateTime } from '../../ui/format';

export function BackupPage() {
  const { config, updateConfig, store } = useVault();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'good' | 'danger'; text: string } | null>(null);
  const [confirmPlain, setConfirmPlain] = useState(false);

  async function backup() {
    setBusy(true);
    setMsg(null);
    try {
      const file = await createBackup(getDb());
      const r = await saveFile(backupFileName(), JSON.stringify(file), 'application/octet-stream');
      if (r === 'cancelled') return;
      const now = new Date().toISOString();
      await updateConfig((c) => ({ ...c, backup: { ...c.backup, lastBackupAt: now } }));
      setMsg({ tone: 'good', text: `Sauvegarde créée (${file.body.summary.total} éléments). Vérifie qu’elle est bien dans iCloud Drive.` });
    } catch {
      setMsg({ tone: 'danger', text: 'La sauvegarde a échoué.' });
    } finally {
      setBusy(false);
    }
  }

  async function exportPlain() {
    if (!store) return;
    const db = getDb();
    const types = [...new Set((await db.records.toArray()).map((r) => r.type))];
    const data: Record<string, unknown[]> = {};
    for (const t of types) data[t] = (await store.list(t)).map((r) => ({ id: r.id, updatedAt: r.updatedAt, ...((r.data ?? {}) as object) }));
    await saveFile(`life-os-export-dechiffre-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), data }, null, 2), 'application/json');
  }

  return (
    <Page title="Sauvegarde" back={{ label: 'Réglages', href: '/reglages' }}>
      <Group
        title="Sauvegarde chiffrée"
        footer="Sur iPhone : choisis « Enregistrer dans Fichiers », puis iCloud Drive. Le fichier ne s’ouvre qu’avec ta clé de secours (ou ton Face ID)."
      >
        <Row label="Dernière sauvegarde" detail={config.backup.lastBackupAt ? formatDateTime(config.backup.lastBackupAt) : 'Jamais'} />
      </Group>
      <Button className="w-full" disabled={busy} onClick={backup}>{busy ? 'Préparation…' : 'Créer une sauvegarde'}</Button>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      <Group title="Restauration" footer="Remplace toutes les données de cet appareil par celles d’une sauvegarde, après vérification et confirmation.">
        <Row label="Restaurer une sauvegarde" href="/reglages/sauvegarde/restaurer" />
      </Group>

      <Group title="Export lisible" footer="Fichier en clair, lisible par n’importe qui. L’export CSV des transactions arrive avec le module Finances.">
        <Row label="Exporter mes données (JSON non chiffré)" onClick={() => setConfirmPlain(true)} />
      </Group>

      <ConfirmSheet
        open={confirmPlain}
        title="Exporter en clair ?"
        message="Ce fichier ne sera pas chiffré : quiconque y a accès pourra lire tes données. Ne l’envoie à personne et supprime-le après usage."
        confirmLabel="Exporter quand même"
        onCancel={() => setConfirmPlain(false)}
        onConfirm={() => {
          setConfirmPlain(false);
          void exportPlain();
        }}
      />
    </Page>
  );
}
