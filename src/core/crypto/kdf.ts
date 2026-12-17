/**
 * Key-encryption keys (KEK). The data key (DEK) is never stored in clear: it is
 * stored wrapped by each KEK below, and unwrapped in memory on unlock.
 *  - Recovery key: PBKDF2-HMAC-SHA256 (600 000 iterations, OWASP 2023 figure).
 *    The recovery key already carries 120 random bits, so the iterations are
 *    extra margin, not the main defence.
 *  - Passkey (Face ID): the WebAuthn PRF output (32 secret bytes produced by
 *    the Secure Enclave-backed passkey) goes through HKDF-SHA256.
 */
import { importAesKey, open, seal, type Sealed } from './aes';
import { utf8 } from './encoding';

export const PBKDF2_ITERATIONS = 600_000;

export async function kekFromRecoveryKey(
  normalizedKey: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', utf8.encode(normalizedKey), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function kekFromPrf(prfOutput: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', prfOutput, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: utf8.encode('lifeos/kek/passkey/v1') },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

const WRAP_AAD = 'lifeos/dek/v1';

export function wrapDek(kek: CryptoKey, dekRaw: Uint8Array<ArrayBuffer>): Promise<Sealed> {
  return seal(kek, dekRaw, WRAP_AAD);
}

/** Returns the DEK as a usable key (extractable so another unlock method can be added later). */
export async function unwrapDek(kek: CryptoKey, wrapped: Sealed): Promise<CryptoKey> {
  const raw = await open(kek, wrapped, WRAP_AAD);
  try {
    return await importAesKey(raw, true);
  } finally {
    raw.fill(0);
  }
}
