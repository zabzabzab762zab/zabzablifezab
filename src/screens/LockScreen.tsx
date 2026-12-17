import { KeyRound, Lock, ScanFace } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CryptoError } from '../core/crypto/errors';
import { getDb } from '../core/storage/db';
import { guardedUnlock, LockedOutError, remainingLockout, unlockWithPasskey } from '../core/vault/vault';
import { useVault } from '../app/vaultContext';
import { Button, Notice, TextField } from '../ui/primitives';
import { formatDuration } from '../ui/format';
import { RestoreFlow } from './RestoreFlow';

export function LockScreen() {
  const { header, openSession } = useVault();
  const hasFaceId = (header?.passkeys.length ?? 0) > 0;
  const [mode, setMode] = useState<'main' | 'key' | 'restore'>(hasFaceId ? 'main' : 'key');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    const tick = async () => setWait(await remainingLockout(getDb()));
    void tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, []);

  async function faceId() {
    if (!header) return;
    setBusy(true);
    setError(null);
    try {
      await openSession(await unlockWithPasskey(header));
    } catch (e) {
      if (!(e instanceof CryptoError && e.code === 'CANCELLED')) {
        setError('Face ID n’a pas pu déverrouiller le coffre. Utilise ta clé de secours.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function withKey() {
    setBusy(true);
    setError(null);
    try {
      await openSession(await guardedUnlock(getDb(), key));
    } catch (e) {
      if (e instanceof LockedOutError) setError(`Trop d’essais. Réessaie dans ${formatDuration(e.waitMs)}.`);
      else if (e instanceof CryptoError && e.code === 'INVALID_INPUT') setError('La clé de secours fait 24 caractères (lettres et chiffres).');
      else if (e instanceof CryptoError && e.code === 'WRONG_KEY') setError('Clé incorrecte.');
      else setError('Déverrouillage impossible.');
      setWait(await remainingLockout(getDb()));
    } finally {
      setBusy(false);
    }
  }

  if (mode === 'restore') {
    return <main className="mx-auto max-w-md px-6 pt-safe pb-safe"><RestoreFlow onCancel={() => setMode(hasFaceId ? 'main' : 'key')} /></main>;
  }

  return (
    <main className="fade-in mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-safe pb-safe">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="mb-5 flex size-16 items-center justify-center rounded-2xl bg-accent-soft text-accent"><Lock size={30} /></div>
        <h1 className="text-[26px] font-bold tracking-tight">Life OS est verrouillé</h1>
        <p className="mt-1 text-[15px] text-ink-2">Tes données sont chiffrées sur cet appareil.</p>
      </div>
      <div className="space-y-3 pb-8">
        {mode === 'main' && (
          <>
            <Button className="flex w-full items-center justify-center gap-2" disabled={busy} onClick={faceId}>
              <ScanFace size={22} /> {busy ? 'En attente de Face ID…' : 'Déverrouiller avec Face ID'}
            </Button>
            <Button variant="plain" className="flex w-full items-center justify-center gap-2" onClick={() => setMode('key')}>
              <KeyRound size={18} /> Utiliser la clé de secours
            </Button>
          </>
        )}
        {mode === 'key' && (
          <>
            <TextField label="Clé de secours" value={key} onChange={setKey} mono placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" onEnter={withKey} />
            <Button className="w-full" disabled={busy || wait > 0 || !key} onClick={withKey}>
              {wait > 0 ? `Patiente ${formatDuration(wait)}` : busy ? 'Vérification…' : 'Déverrouiller'}
            </Button>
            {hasFaceId && <Button variant="plain" className="w-full" onClick={() => setMode('main')}>Revenir à Face ID</Button>}
          </>
        )}
        {error && <Notice tone="danger">{error}</Notice>}
        <button type="button" className="min-h-11 w-full text-[13px] text-ink-2" onClick={() => setMode('restore')}>Restaurer une sauvegarde</button>
      </div>
    </main>
  );
}
