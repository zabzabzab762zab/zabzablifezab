/** The paper recovery key: 24 Crockford base32 characters = 120 random bits. */
import { CROCKFORD } from './encoding';

export const RECOVERY_KEY_LENGTH = 24;

export function generateRecoveryKey(): string {
  // 32 symbols: take 5 random bits per character from fresh random bytes (no modulo bias).
  const bytes = new Uint8Array(RECOVERY_KEY_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CROCKFORD[b & 31]).join('');
}

/** Groups of 4 for display: "ABCD-EFGH-…". */
export function formatRecoveryKey(key: string): string {
  return key.match(/.{1,4}/g)?.join('-') ?? key;
}

/** Accepts what a human types: lower case, spaces, dashes, and the usual look-alikes. */
export function normalizeRecoveryKey(input: string): string {
  return input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/U/g, 'V');
}

export function isWellFormedRecoveryKey(normalized: string): boolean {
  return normalized.length === RECOVERY_KEY_LENGTH && [...normalized].every((c) => CROCKFORD.includes(c));
}
