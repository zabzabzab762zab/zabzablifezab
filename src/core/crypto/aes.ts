/**
 * AES-256-GCM primitives (Web Crypto).
 * Every encryption uses a fresh random 96-bit nonce (IV): with random IVs the
 * collision risk stays negligible far beyond the volume a personal app produces.
 * Additional authenticated data (AAD) binds a ciphertext to its context, so a
 * record cannot be swapped with another one without detection.
 */
import { CryptoError } from './errors';
import { randomBytes, utf8 } from './encoding';

export const IV_BYTES = 12;
export const KEY_BYTES = 32;

export interface Sealed {
  iv: Uint8Array<ArrayBuffer>;
  ct: Uint8Array<ArrayBuffer>;
}

export function generateRawKey(): Uint8Array<ArrayBuffer> {
  return randomBytes(KEY_BYTES);
}

/** Imports raw key bytes as an AES-GCM key. `extractable` is only needed to re-wrap the key. */
export async function importAesKey(raw: Uint8Array<ArrayBuffer>, extractable = false): Promise<CryptoKey> {
  if (raw.length !== KEY_BYTES) throw new CryptoError('INVALID_INPUT', 'Key must be 32 bytes');
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, extractable, ['encrypt', 'decrypt']);
}

export async function seal(key: CryptoKey, plaintext: Uint8Array<ArrayBuffer>, aad: string): Promise<Sealed> {
  const iv = randomBytes(IV_BYTES);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8.encode(aad) }, key, plaintext),
  );
  return { iv, ct };
}

export async function open(key: CryptoKey, sealed: Sealed, aad: string): Promise<Uint8Array<ArrayBuffer>> {
  if (sealed.iv.length !== IV_BYTES) throw new CryptoError('INVALID_INPUT', 'Bad IV length');
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: sealed.iv, additionalData: utf8.encode(aad) },
        key,
        sealed.ct,
      ),
    );
  } catch {
    // GCM gives one answer for every failure: wrong key, altered data, or wrong context.
    throw new CryptoError('WRONG_KEY', 'Decryption failed');
  }
}

export async function sealJson(key: CryptoKey, value: unknown, aad: string): Promise<Sealed> {
  return seal(key, utf8.encode(JSON.stringify(value)), aad);
}

export async function openJson<T>(key: CryptoKey, sealed: Sealed, aad: string): Promise<T> {
  return JSON.parse(utf8.decode(await open(key, sealed, aad))) as T;
}
