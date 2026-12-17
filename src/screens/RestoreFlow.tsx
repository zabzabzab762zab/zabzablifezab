/**
 * Restore a .lifeos backup: pick → check → preview → unlock with the backup's key
 * → decrypt every record → confirm overwrite → replace in one transaction.
 * Nothing on the device changes before the last step.
 */
import { FileUp, ScanFace } from 'lucide-react';
import { useRef, useState } from 'react';
import { BackupError, parseBackup, restoreBackup, verifyBackupContent, type BackupFile } from '../core/backup/backup';
import { CryptoError } from '../core/crypto/errors';
import { getDb } from '../core/storage/db';
import { readHeader, unlockWithPasskey, unlockWithRecoveryKey } from '../core/vault/vault';
import { useVault } from '../app/vaultContext';
import { Button, Card, ConfirmSheet, Notice, TextField } from '../ui/primitives';
import { formatDateTime } from '../ui/format';

const BACKUP_ERRORS: Record<string, string> = {
  NOT_JSON: 'Ce fichier n’est pas une sauvegarde lisible (fichier incomplet ou d’un autre type).',
  NOT_LIFEOS: 'Ce fichier n’est pas une sauvegarde Life OS.',
  TOO_NEW: 'Cette sauvegarde vient d’une version plus récente de Life OS. Mets l’appli à jour avant de restaurer.',
  CORRUPTED: 'Cette sauvegarde est abîmée ou a été modifiée : le contrôle d’intégrité a échoué. Rien n’a été changé.',
};

export function RestoreFlow({ onCancel, onDone }: { onCancel: () => void; onDone?: () => void }) {
  const { reload, openSession } = useVault();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<BackupFile | null>(null);
  const [key, setKey] = useState('');
  const [dek, setDek] = useState<CryptoKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  async function pick(f: File | undefined) {
    if (!f) return;
    setError(null);
    setFile(null);
    try {
      setFile(await parseBackup(await f.text()));
    } catch (e) {
      setError(e instanceof BackupError ? BACKUP_ERRORS[e.code] : 'Lecture du fichier impossible.');
    }
  }

  async function unlock(method: 'key' | 'faceid') {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const k = method === 'key' ? await unlockWithRecoveryKey(file.body.header, key) : await unlockWithPasskey(file.body.header);
      await verifyBackupContent(file, k);
      setDek(k);
      if (await readHeader(getDb())) setConfirm(true);
      else await apply(k);
    } catch (e) {
      if (e instanceof CryptoError && e.code === 'INVALID_INPUT') setError('La clé de secours fait 24 caractères.');
      else if (e instanceof CryptoError && e.code === 'CANCELLED') setError(null);
      else if (e instanceof CryptoError && e.code === 'WRONG_KEY') setError('Clé incorrecte pour cette sauvegarde, ou contenu abîmé. Rien n’a été changé.');
      else setError('Déverrouillage impossible. Utilise la clé de secours de cette sauvegarde.');
    } finally {
      setBusy(false);
    }
  }

  async function apply(k: CryptoKey) {
    if (!file) return;
    setBusy(true);
    try {
      await restoreBackup(getDb(), file);
      await reload();
      await openSession(k);
      onDone?.();
    } catch {
      setError('La restauration a échoué. Tes données actuelles n’ont pas été modifiées.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 py-6">
      <h1 className="text-[28px] font-bold tracking-tight">Restaurer une sauvegarde</h1>
      <input ref={input} type="file" accept=".lifeos,application/json,application/octet-stream" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      {!file && (
        <>
          <p className="text-[15px] text-ink-2">Choisis ton fichier <span className="font-mono">.lifeos</span>, par exemple dans Fichiers &gt; iCloud Drive.</p>
          <Button className="flex w-full items-center justify-center gap-2" onClick={() => input.current?.click()}>
            <FileUp size={20} /> Choisir le fichier
          </Button>
        </>
      )}
      {file && (
        <>
          <Card>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
              <dt className="text-ink-2">Créée le</dt><dd>{formatDateTime(file.body.createdAt)}</dd>
              <dt className="text-ink-2">Éléments</dt><dd className="tabular">{file.body.summary.total}</dd>
              <dt className="text-ink-2">Version</dt><dd>{file.body.app.version}</dd>
              <dt className="text-ink-2">Intégrité</dt><dd className="text-good">Vérifiée</dd>
            </dl>
          </Card>
          <TextField label="Clé de secours de cette sauvegarde" value={key} onChange={setKey} mono placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" onEnter={() => unlock('key')} />
          <Button className="w-full" disabled={busy || !key} onClick={() => unlock('key')}>{busy ? 'Vérification…' : 'Vérifier et continuer'}</Button>
          {file.body.header.passkeys.length > 0 && (
            <Button variant="secondary" className="flex w-full items-center justify-center gap-2" disabled={busy} onClick={() => unlock('faceid')}>
              <ScanFace size={20} /> Utiliser Face ID
            </Button>
          )}
        </>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
      <Button variant="plain" className="w-full" disabled={busy} onClick={onCancel}>Annuler</Button>
      <ConfirmSheet
        open={confirm}
        title="Remplacer toutes les données ?"
        message="Toutes les données actuelles de Life OS sur cet appareil seront remplacées par celles de la sauvegarde. Cette action est définitive. Si tu n’es pas sûr, crée d’abord une sauvegarde de l’état actuel."
        confirmLabel="Remplacer par la sauvegarde"
        destructive
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          if (dek) void apply(dek);
        }}
      />
    </div>
  );
}
