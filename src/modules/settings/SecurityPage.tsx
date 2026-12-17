import { useEffect, useState } from 'react';
import { CryptoError } from '../../core/crypto/errors';
import { isPlatformAuthenticatorAvailable } from '../../core/crypto/passkey';
import { getDb } from '../../core/storage/db';
import { enrolPasskey, removePasskeys, rotateRecoveryKey } from '../../core/vault/vault';
import { useVault } from '../../app/vaultContext';
import { RecoveryKeyCard } from '../../screens/RecoveryKeyCard';
import { Button, ConfirmSheet, Group, Notice, Page, Row, Segmented, Sheet } from '../../ui/primitives';
import { formatDate } from '../../ui/format';

const DELAYS = [1, 5, 15, 30].map((m) => ({ id: String(m), label: `${m} min` }));

export function SecurityPage() {
  const { header, dek, config, updateConfig, refreshHeader, lock } = useVault();
  const [available, setAvailable] = useState(false);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [msg, setMsg] = useState<{ tone: 'good' | 'danger'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const slot = header?.passkeys[0];

  useEffect(() => {
    void isPlatformAuthenticatorAvailable().then(setAvailable);
    void navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
  }, []);

  async function enable() {
    if (!dek) return;
    setBusy(true);
    setMsg(null);
    try {
      await enrolPasskey(getDb(), dek);
      await refreshHeader();
      setMsg({ tone: 'good', text: 'Face ID est activé. Verrouille puis rouvre l’appli pour le tester.' });
    } catch (e) {
      if (!(e instanceof CryptoError && e.code === 'CANCELLED')) {
        setMsg({ tone: 'danger', text: 'Face ID n’a pas pu être activé : cet appareil ne fournit pas le secret nécessaire (extension PRF).' });
      }
    } finally {
      setBusy(false);
    }
  }

  async function requestPersist() {
    setPersisted((await navigator.storage?.persist?.()) ?? null);
  }

  return (
    <Page title="Sécurité" back={{ label: 'Réglages', href: '/reglages' }}>
      <Group
        title="Face ID"
        footer={
          available
            ? 'Face ID utilise une clé d’accès « Life OS » de ton trousseau iCloud. Toute personne qui connaît le code de ton iPhone peut aussi l’utiliser.'
            : 'Face ID n’est pas disponible dans ce navigateur. Ta clé de secours reste utilisable.'
        }
      >
        <Row label="État" detail={slot ? `Activé le ${formatDate(slot.createdAt)}` : 'Désactivé'} />
        <Row label={slot ? 'Réenregistrer Face ID' : 'Activer Face ID'} onClick={enable} disabled={busy || !available} />
        {slot && <Row label="Désactiver Face ID" destructive onClick={() => setConfirmRemove(true)} />}
      </Group>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      <section>
        <h2 className="mb-1.5 px-4 text-[13px] uppercase tracking-wide text-ink-2">Verrouillage automatique</h2>
        <Segmented
          label="Délai de verrouillage"
          value={String(config.security.autoLockMinutes)}
          options={DELAYS}
          onChange={(v) => updateConfig((c) => ({ ...c, security: { ...c.security, autoLockMinutes: Number(v) } }))}
        />
        <p className="mt-1.5 px-4 text-[13px] text-ink-2">
          Sans interaction pendant ce délai, l’appli se verrouille. Elle se verrouille aussi si elle reste plus d’une minute en arrière-plan.
        </p>
      </section>

      <Group>
        <Row label="Verrouiller maintenant" onClick={lock} />
      </Group>

      <Group title="Clé de secours" footer="Elle n’est enregistrée nulle part. Si tu l’as perdue, génère-en une nouvelle tant que l’appli est déverrouillée.">
        <Row label="Générer une nouvelle clé de secours" onClick={() => setConfirmRotate(true)} />
      </Group>

      <Group title="Stockage" footer="Le stockage persistant demande à iOS de ne pas effacer les données en cas de manque de place. Ce n’est pas une garantie : fais tes sauvegardes.">
        <Row
          label="Stockage persistant"
          detail={persisted === null ? 'Inconnu' : persisted ? 'Accordé' : 'Non accordé'}
          onClick={persisted ? undefined : requestPersist}
        />
      </Group>

      <ConfirmSheet
        open={confirmRemove}
        title="Désactiver Face ID ?"
        message="Tu devras taper ta clé de secours à chaque ouverture. Vérifie que tu l’as bien sur papier."
        confirmLabel="Désactiver"
        destructive
        onCancel={() => setConfirmRemove(false)}
        onConfirm={async () => {
          setConfirmRemove(false);
          await removePasskeys(getDb());
          await refreshHeader();
        }}
      />
      <ConfirmSheet
        open={confirmRotate}
        title="Nouvelle clé de secours ?"
        message="L’ancienne clé ne permettra plus d’ouvrir l’appli. Les sauvegardes déjà faites gardent leur ancienne clé : refais une sauvegarde juste après."
        confirmLabel="Générer"
        onCancel={() => setConfirmRotate(false)}
        onConfirm={async () => {
          setConfirmRotate(false);
          if (dek) {
            setNewKey(await rotateRecoveryKey(getDb(), dek));
            await refreshHeader();
          }
        }}
      />
      <Sheet open={!!newKey} onClose={() => setNewKey(null)} title="Ta nouvelle clé de secours">
        <p className="text-[15px] text-ink-2">Recopie-la sur papier maintenant. Elle ne sera plus jamais affichée.</p>
        {newKey && <RecoveryKeyCard recoveryKey={newKey} />}
        <Button className="w-full" onClick={() => setNewKey(null)}>Je l’ai recopiée</Button>
      </Sheet>
    </Page>
  );
}
