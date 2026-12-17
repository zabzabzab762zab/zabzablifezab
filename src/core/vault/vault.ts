/**
 * The vault: creation, unlock, Face ID enrolment and brute-force throttling.
 * The header (stored in `meta`) contains only salts, parameters and wrapped keys:
 * without the recovery key or the passkey, it reveals nothing.
 */
import { generateRawKey, importAesKey, type Sealed } from '../crypto/aes';
import { fromBase64, randomBytes, toBase64 } from '../crypto/encoding';
import { CryptoError } from '../crypto/errors';
import { kekFromPrf, kekFromRecoveryKey, PBKDF2_ITERATIONS, unwrapDek, wrapDek } from '../crypto/kdf';
import { createPasskey, evaluatePrf, passkeyLabel } from '../crypto/passkey';
import { generateRecoveryKey, isWellFormedRecoveryKey, normalizeRecoveryKey } from '../crypto/recoveryKey';
import { getMeta, setMeta, type LifeOsDb } from '../storage/db';

export const VAULT_HEADER_VERSION = 1;
const HEADER_KEY = 'vault.header';
const ATTEMPTS_KEY = 'vault.attempts';

interface SealedB64 {
  iv: string;
  ct: string;
}

export interface PasskeySlot {
  credentialId: string;
  prfSalt: string;
  hkdfSalt: string;
  wrapped: SealedB64;
  label: string;
  createdAt: string;
}

export interface VaultHeader {
  version: number;
  createdAt: string;
  recovery: { kdf: 'PBKDF2-SHA256'; iterations: number; salt: string; wrapped: SealedB64 };
  passkeys: PasskeySlot[];
}

const toB64 = (s: Sealed): SealedB64 => ({ iv: toBase64(s.iv), ct: toBase64(s.ct) });
const fromB64 = (s: SealedB64): Sealed => ({ iv: fromBase64(s.iv), ct: fromBase64(s.ct) });

export function readHeader(db: LifeOsDb) {
  return getMeta<VaultHeader>(db, HEADER_KEY);
}

export function writeHeader(db: LifeOsDb, header: VaultHeader) {
  return setMeta(db, HEADER_KEY, header);
}

export function isValidHeader(h: unknown): h is VaultHeader {
  const x = h as VaultHeader;
  return (
    !!x &&
    typeof x.version === 'number' &&
    typeof x.recovery?.salt === 'string' &&
    typeof x.recovery?.iterations === 'number' &&
    typeof x.recovery?.wrapped?.iv === 'string' &&
    typeof x.recovery?.wrapped?.ct === 'string' &&
    Array.isArray(x.passkeys)
  );
}

export interface CreatedVault {
  recoveryKey: string;
  dek: CryptoKey;
}

/** Creates a new vault. The recovery key is returned once, to be shown to the user, and never stored. */
export async function createVault(
  db: LifeOsDb,
  iterations = PBKDF2_ITERATIONS,
  recoveryKey = generateRecoveryKey(),
): Promise<CreatedVault> {
  if (await readHeader(db)) throw new Error('A vault already exists');
  if (!isWellFormedRecoveryKey(recoveryKey)) throw new CryptoError('INVALID_INPUT', 'Malformed recovery key');
  const dekRaw = generateRawKey();
  const salt = randomBytes(16);
  const kek = await kekFromRecoveryKey(recoveryKey, salt, iterations);
  const header: VaultHeader = {
    version: VAULT_HEADER_VERSION,
    createdAt: new Date().toISOString(),
    recovery: { kdf: 'PBKDF2-SHA256', iterations, salt: toBase64(salt), wrapped: toB64(await wrapDek(kek, dekRaw)) },
    passkeys: [],
  };
  const dek = await importAesKey(dekRaw, true);
  dekRaw.fill(0);
  await writeHeader(db, header);
  await resetAttempts(db);
  return { recoveryKey, dek };
}

/** Unlock with the recovery key. Pure: does not touch the attempt counter (see `guardedUnlock`). */
export async function unlockWithRecoveryKey(header: VaultHeader, input: string): Promise<CryptoKey> {
  const key = normalizeRecoveryKey(input);
  if (!isWellFormedRecoveryKey(key)) throw new CryptoError('INVALID_INPUT', 'Malformed recovery key');
  const kek = await kekFromRecoveryKey(key, fromBase64(header.recovery.salt), header.recovery.iterations);
  return unwrapDek(kek, fromB64(header.recovery.wrapped));
}

/** Unlock with Face ID, trying each enrolled passkey (normally one). */
export async function unlockWithPasskey(header: VaultHeader, slot = header.passkeys[0]): Promise<CryptoKey> {
  if (!slot) throw new CryptoError('UNSUPPORTED', 'No passkey enrolled');
  const prf = await evaluatePrf(fromBase64(slot.credentialId), fromBase64(slot.prfSalt));
  try {
    const kek = await kekFromPrf(prf, fromBase64(slot.hkdfSalt));
    return await unwrapDek(kek, fromB64(slot.wrapped));
  } finally {
    prf.fill(0);
  }
}

/** Enrols Face ID: needs the vault unlocked (the DEK in memory). */
export async function enrolPasskey(db: LifeOsDb, dek: CryptoKey): Promise<VaultHeader> {
  const header = await readHeader(db);
  if (!header) throw new Error('No vault');
  const { credentialId, prfSalt, prfOutput } = await createPasskey();
  const hkdfSalt = randomBytes(16);
  const dekRaw = new Uint8Array(await crypto.subtle.exportKey('raw', dek));
  try {
    const kek = await kekFromPrf(prfOutput, hkdfSalt);
    const slot: PasskeySlot = {
      credentialId: toBase64(credentialId),
      prfSalt: toBase64(prfSalt),
      hkdfSalt: toBase64(hkdfSalt),
      wrapped: toB64(await wrapDek(kek, dekRaw)),
      label: passkeyLabel(),
      createdAt: new Date().toISOString(),
    };
    // One Face ID slot: a new enrolment replaces the previous one.
    const next = { ...header, passkeys: [slot] };
    await writeHeader(db, next);
    return next;
  } finally {
    dekRaw.fill(0);
    prfOutput.fill(0);
  }
}

export async function removePasskeys(db: LifeOsDb): Promise<void> {
  const header = await readHeader(db);
  if (header) await writeHeader(db, { ...header, passkeys: [] });
}

/** Replaces the recovery key (vault unlocked). Old backups still need the OLD key. */
export async function rotateRecoveryKey(db: LifeOsDb, dek: CryptoKey, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const header = await readHeader(db);
  if (!header) throw new Error('No vault');
  const recoveryKey = generateRecoveryKey();
  const salt = randomBytes(16);
  const kek = await kekFromRecoveryKey(recoveryKey, salt, iterations);
  const dekRaw = new Uint8Array(await crypto.subtle.exportKey('raw', dek));
  try {
    const wrapped = toB64(await wrapDek(kek, dekRaw));
    await writeHeader(db, { ...header, recovery: { kdf: 'PBKDF2-SHA256', iterations, salt: toBase64(salt), wrapped } });
  } finally {
    dekRaw.fill(0);
  }
  return recoveryKey;
}

/* ---------- Throttling of recovery-key attempts ---------- */

export interface Attempts {
  failed: number;
  lastFailedAt: number;
}

export function lockoutMs(failed: number): number {
  if (failed < 3) return 0;
  return Math.min(30_000 * 2 ** (failed - 3), 15 * 60_000);
}

export async function getAttempts(db: LifeOsDb): Promise<Attempts> {
  return (await getMeta<Attempts>(db, ATTEMPTS_KEY)) ?? { failed: 0, lastFailedAt: 0 };
}

export function resetAttempts(db: LifeOsDb) {
  return setMeta(db, ATTEMPTS_KEY, { failed: 0, lastFailedAt: 0 });
}

export async function remainingLockout(db: LifeOsDb, now = Date.now()): Promise<number> {
  const a = await getAttempts(db);
  return Math.max(0, a.lastFailedAt + lockoutMs(a.failed) - now);
}

/** Recovery-key unlock with the attempt counter (persisted, survives a restart). */
export async function guardedUnlock(db: LifeOsDb, input: string, now = Date.now()): Promise<CryptoKey> {
  const wait = await remainingLockout(db, now);
  if (wait > 0) throw new LockedOutError(wait);
  const header = await readHeader(db);
  if (!header) throw new Error('No vault');
  try {
    const dek = await unlockWithRecoveryKey(header, input);
    await resetAttempts(db);
    return dek;
  } catch (e) {
    if (e instanceof CryptoError && e.code === 'WRONG_KEY') {
      const a = await getAttempts(db);
      await setMeta(db, ATTEMPTS_KEY, { failed: a.failed + 1, lastFailedAt: now });
    }
    throw e;
  }
}

export class LockedOutError extends Error {
  constructor(public readonly waitMs: number) {
    super('Too many attempts');
    this.name = 'LockedOutError';
  }
}
