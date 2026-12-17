/** First launch: install hint, recovery key, vault creation, Face ID. */
import { CloudOff, KeyRound, Lock, ScanFace, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { CryptoError } from '../core/crypto/errors';
import { isPlatformAuthenticatorAvailable } from '../core/crypto/passkey';
import { generateRecoveryKey, normalizeRecoveryKey } from '../core/crypto/recoveryKey';
import { getDb } from '../core/storage/db';
import { createVault, enrolPasskey } from '../core/vault/vault';
import { Button, Notice, TextField } from '../ui/primitives';
import { isIos, isStandalone } from '../ui/format';
import { useVault } from '../app/vaultContext';
import { RecoveryKeyCard } from './RecoveryKeyCard';
import { RestoreFlow } from './RestoreFlow';

type Step = 'welcome' | 'key' | 'confirm' | 'faceid' | 'restore';

function Screen({ children }: { children: React.ReactNode }) {
  return <main className="fade-in mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pt-safe pb-safe">{children}</main>;
}

export function Onboarding() {
  const { openSession } = useVault();
  const [step, setStep] = useState<Step>('welcome');
  const [recoveryKey] = useState(generateRecoveryKey);
  const [copied, setCopied] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dek, setDek] = useState<CryptoKey | null>(null);
  const [faceIdAvailable, setFaceIdAvailable] = useState(false);

  const expectedEnd = recoveryKey.slice(-8);

  async function create() {
    if (normalizeRecoveryKey(typed) !== expectedEnd) {
      setError('Ce ne sont pas les 8 derniers caractères. Vérifie ta copie sur papier.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const v = await createVault(getDb(), undefined, recoveryKey);
      await navigator.storage?.persist?.().catch(() => false);
      setDek(v.dek);
      setFaceIdAvailable(await isPlatformAuthenticatorAvailable());
      setStep('faceid');
    } catch {
      setError('Impossible de créer le coffre sur cet appareil.');
    } finally {
      setBusy(false);
    }
  }

  async function enableFaceId() {
    if (!dek) return;
    setBusy(true);
    setError(null);
    try {
      await enrolPasskey(getDb(), dek);
      await openSession(dek);
    } catch (e) {
      if (e instanceof CryptoError && e.code === 'CANCELLED') setError('Face ID annulé. Tu peux réessayer ou continuer sans.');
      else setError("Face ID n'a pas pu être activé sur cet appareil. Tu peux continuer avec la clé de secours et réessayer plus tard dans Réglages.");
    } finally {
      setBusy(false);
    }
  }

  if (step === 'restore') {
    return (
      <Screen>
        <RestoreFlow onCancel={() => setStep('welcome')} />
      </Screen>
    );
  }

  if (step === 'welcome') {
    const needsInstall = isIos() && !isStandalone();
    return (
      <Screen>
        <div className="flex flex-1 flex-col justify-center py-10">
          <img src="icons/apple-touch-icon.png" alt="" className="mb-6 size-20 rounded-[22px]" />
          <h1 className="text-[34px] font-bold tracking-tight">Life OS</h1>
          <p className="mt-2 text-[17px] text-ink-2">Ton centre de contrôle personnel. Tes données restent sur cet appareil.</p>
          <ul className="mt-8 space-y-4 text-[15px]">
            <li className="flex gap-3"><Lock className="shrink-0 text-accent" size={22} /> Tout est chiffré (AES-256), et déverrouillé par Face ID.</li>
            <li className="flex gap-3"><CloudOff className="shrink-0 text-accent" size={22} /> Aucun serveur, aucun pisteur : fonctionne hors ligne.</li>
            <li className="flex gap-3"><KeyRound className="shrink-0 text-accent" size={22} /> Une clé de secours sur papier te permet de tout récupérer.</li>
          </ul>
          {needsInstall && (
            <div className="mt-8">
              <Notice tone="warning">
                <strong>Installe d’abord l’appli</strong> : touche Partager, puis « Sur l’écran d’accueil », et ouvre Life OS depuis
                l’icône. Les données de Safari et celles de l’appli installée sont séparées.
              </Notice>
            </div>
          )}
        </div>
        <div className="space-y-2 pb-6">
          <Button className="w-full" onClick={() => setStep('key')}>Créer mon coffre</Button>
          <Button variant="plain" className="w-full" onClick={() => setStep('restore')}>Restaurer une sauvegarde</Button>
        </div>
      </Screen>
    );
  }

  if (step === 'key') {
    return (
      <Screen>
        <div className="flex-1 py-8">
          <ShieldCheck className="mb-4 text-accent" size={40} />
          <h1 className="text-[28px] font-bold tracking-tight">Ta clé de secours</h1>
          <p className="mt-2 text-[15px] leading-snug text-ink-2">
            Recopie-la à la main sur papier et range-la chez toi. Elle sert si Face ID ne marche plus, et pour restaurer une
            sauvegarde. Elle n’est enregistrée nulle part : <strong className="text-ink">sans elle et sans Face ID, personne ne pourra
            récupérer tes données, pas même Claude.</strong>
          </p>
          <div className="mt-6"><RecoveryKeyCard recoveryKey={recoveryKey} /></div>
          <p className="mt-3 text-[13px] text-ink-2">Évite la capture d’écran : elle partirait dans tes photos et iCloud.</p>
          <label className="mt-6 flex min-h-12 items-center gap-3 text-[15px]">
            <input type="checkbox" className="size-6 accent-[var(--accent)]" checked={copied} onChange={(e) => setCopied(e.target.checked)} />
            Je l’ai recopiée sur papier
          </label>
        </div>
        <div className="pb-6"><Button className="w-full" disabled={!copied} onClick={() => setStep('confirm')}>Continuer</Button></div>
      </Screen>
    );
  }

  if (step === 'confirm') {
    return (
      <Screen>
        <div className="flex-1 py-8">
          <h1 className="text-[28px] font-bold tracking-tight">Vérification</h1>
          <p className="mt-2 text-[15px] text-ink-2">Tape les 8 derniers caractères de ta clé, depuis ton papier.</p>
          <div className="mt-6 space-y-3">
            <TextField label="8 derniers caractères" value={typed} onChange={setTyped} mono autoFocus placeholder="XXXX-XXXX" onEnter={create} />
            {error && <Notice tone="danger">{error}</Notice>}
          </div>
        </div>
        <div className="space-y-2 pb-6">
          <Button className="w-full" disabled={busy} onClick={create}>{busy ? 'Création du coffre chiffré…' : 'Créer le coffre'}</Button>
          <Button variant="plain" className="w-full" disabled={busy} onClick={() => setStep('key')}>Revoir la clé</Button>
        </div>
      </Screen>
    );
  }

  return (
    <Screen>
      <div className="flex-1 py-8">
        <ScanFace className="mb-4 text-accent" size={44} />
        <h1 className="text-[28px] font-bold tracking-tight">Déverrouiller avec Face ID</h1>
        <p className="mt-2 text-[15px] leading-snug text-ink-2">
          iOS va te proposer d’enregistrer une clé d’accès « Life OS » dans ton trousseau iCloud. Accepte : c’est elle qui permet
          d’ouvrir l’appli avec ton visage.
        </p>
        {!faceIdAvailable && <div className="mt-4"><Notice tone="warning">Cet appareil ne semble pas proposer Face ID ou Touch ID dans le navigateur.</Notice></div>}
        {error && <div className="mt-4"><Notice tone="danger">{error}</Notice></div>}
      </div>
      <div className="space-y-2 pb-6">
        <Button className="w-full" disabled={busy || !faceIdAvailable} onClick={enableFaceId}>{busy ? 'En attente de Face ID…' : 'Activer Face ID'}</Button>
        <Button variant="plain" className="w-full" disabled={busy} onClick={() => dek && openSession(dek)}>Plus tard</Button>
      </div>
    </Screen>
  );
}
