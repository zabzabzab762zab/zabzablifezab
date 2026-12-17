import { describe, expect, it } from 'vitest';
import { generateRawKey, importAesKey, open, openJson, seal, sealJson } from './aes';
import { utf8 } from './encoding';
import { CryptoError } from './errors';
import { formatRecoveryKey, generateRecoveryKey, isWellFormedRecoveryKey, normalizeRecoveryKey } from './recoveryKey';

const key = () => importAesKey(generateRawKey());

describe('AES-GCM', () => {
  it('round-trips JSON', async () => {
    const k = await key();
    const s = await sealJson(k, { amount: 12.5, label: 'Café' }, 'ctx');
    expect(await openJson(k, s, 'ctx')).toEqual({ amount: 12.5, label: 'Café' });
  });

  it('uses a fresh 12-byte IV every time', async () => {
    const k = await key();
    const ivs = new Set<string>();
    for (let i = 0; i < 200; i++) ivs.add((await seal(k, utf8.encode('x'), 'c')).iv.join(','));
    expect(ivs.size).toBe(200);
  });

  it('rejects a wrong key', async () => {
    const s = await sealJson(await key(), 'secret', 'c');
    await expect(open(await key(), s, 'c')).rejects.toMatchObject({ code: 'WRONG_KEY' });
  });

  it('rejects altered ciphertext', async () => {
    const k = await key();
    const s = await sealJson(k, 'secret', 'c');
    s.ct[3] ^= 1;
    await expect(open(k, s, 'c')).rejects.toBeInstanceOf(CryptoError);
  });

  it('rejects a ciphertext moved to another context (AAD)', async () => {
    const k = await key();
    const s = await sealJson(k, 'secret', 'record/a');
    await expect(open(k, s, 'record/b')).rejects.toMatchObject({ code: 'WRONG_KEY' });
  });

  it('refuses keys of the wrong size', async () => {
    await expect(importAesKey(new Uint8Array(16))).rejects.toThrow();
  });
});

describe('recovery key', () => {
  it('is 24 well-formed characters and differs each time', () => {
    const a = generateRecoveryKey();
    expect(isWellFormedRecoveryKey(a)).toBe(true);
    expect(a).not.toBe(generateRecoveryKey());
    expect(formatRecoveryKey(a)).toMatch(/^([0-9A-Z]{4}-){5}[0-9A-Z]{4}$/);
  });

  it('accepts what a human types', () => {
    const k = 'ABCD0123EFGH4567JKMN89PQ';
    expect(normalizeRecoveryKey('abcd-o123 efgh-4567 jkmn 89pq')).toBe(k);
    expect(normalizeRecoveryKey(formatRecoveryKey(k).toLowerCase())).toBe(k);
  });

  it('flags malformed input', () => {
    expect(isWellFormedRecoveryKey('ABC')).toBe(false);
    expect(isWellFormedRecoveryKey('ABCD0123EFGH4567JKMN89P!')).toBe(false);
  });
});
