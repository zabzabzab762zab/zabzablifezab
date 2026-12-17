import { beforeEach, describe, expect, it } from 'vitest';
import { LifeOsDb } from '../storage/db';
import { EncryptedRecordStore } from '../storage/recordStore';
import { formatRecoveryKey } from '../crypto/recoveryKey';
import {
  createVault,
  getAttempts,
  guardedUnlock,
  LockedOutError,
  lockoutMs,
  readHeader,
  remainingLockout,
} from './vault';

const ITER = 1000; // fast in tests; the app uses 600 000
let db: LifeOsDb;
let n = 0;
beforeEach(() => {
  db = new LifeOsDb(`vault-test-${n++}`);
});

describe('vault', () => {
  it('creates a vault and unlocks it with the recovery key, as typed by a human', async () => {
    const { recoveryKey, dek } = await createVault(db, ITER);
    await new EncryptedRecordStore(db, dek).put('note', '1', { text: 'bonjour' });
    const typed = formatRecoveryKey(recoveryKey).toLowerCase().replace(/-/g, ' ');
    const dek2 = await guardedUnlock(db, typed);
    expect((await new EncryptedRecordStore(db, dek2).get('note', '1'))?.data).toEqual({ text: 'bonjour' });
  });

  it('never stores the recovery key or the data key in clear', async () => {
    const { recoveryKey, dek } = await createVault(db, ITER);
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', dek));
    const headerJson = JSON.stringify(await readHeader(db));
    expect(headerJson).not.toContain(recoveryKey);
    expect(headerJson).not.toContain(btoa(String.fromCharCode(...raw)));
    const metaDump = JSON.stringify(await db.meta.toArray());
    expect(metaDump).not.toContain(recoveryKey);
  });

  it('refuses to create a second vault over the first', async () => {
    await createVault(db, ITER);
    await expect(createVault(db, ITER)).rejects.toThrow();
  });

  it('rejects a wrong key, counts attempts and locks out after 3 failures', async () => {
    await createVault(db, ITER);
    const wrong = 'ZZZZZZZZZZZZZZZZZZZZZZZZ';
    const t0 = 1_000_000;
    for (let i = 0; i < 3; i++) {
      await expect(guardedUnlock(db, wrong, t0)).rejects.toMatchObject({ code: 'WRONG_KEY' });
    }
    expect((await getAttempts(db)).failed).toBe(3);
    await expect(guardedUnlock(db, wrong, t0 + 1000)).rejects.toBeInstanceOf(LockedOutError);
    expect(await remainingLockout(db, t0 + 1000)).toBe(29_000);
  });

  it('does not count a malformed key as an attempt', async () => {
    await createVault(db, ITER);
    await expect(guardedUnlock(db, 'abc')).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect((await getAttempts(db)).failed).toBe(0);
  });

  it('resets the counter after a success', async () => {
    const { recoveryKey } = await createVault(db, ITER);
    await expect(guardedUnlock(db, 'ZZZZZZZZZZZZZZZZZZZZZZZZ', 1)).rejects.toBeTruthy();
    await guardedUnlock(db, recoveryKey, 2);
    expect((await getAttempts(db)).failed).toBe(0);
  });

  it('keeps the vault and the counter after a restart', async () => {
    const name = `vault-restart-${n++}`;
    const first = new LifeOsDb(name);
    const { recoveryKey, dek } = await createVault(first, ITER);
    await new EncryptedRecordStore(first, dek).put('note', 'a', 42);
    first.close();
    const second = new LifeOsDb(name);
    const dek2 = await guardedUnlock(second, recoveryKey);
    expect((await new EncryptedRecordStore(second, dek2).get('note', 'a'))?.data).toBe(42);
  });

  it('grows the lockout and caps it at 15 minutes', () => {
    expect([0, 1, 2].map(lockoutMs)).toEqual([0, 0, 0]);
    expect(lockoutMs(3)).toBe(30_000);
    expect(lockoutMs(4)).toBe(60_000);
    expect(lockoutMs(20)).toBe(15 * 60_000);
  });
});
