import { beforeEach, describe, expect, it } from 'vitest';
import { generateRawKey, importAesKey } from '../crypto/aes';
import { LifeOsDb } from './db';
import { EncryptedRecordStore } from './recordStore';

let db: LifeOsDb;
let store: EncryptedRecordStore;
let n = 0;
beforeEach(async () => {
  db = new LifeOsDb(`store-test-${n++}`);
  store = new EncryptedRecordStore(db, await importAesKey(generateRawKey()));
});

describe('encrypted record store', () => {
  it('creates, reads, updates, lists and deletes', async () => {
    await store.put('tx', 'a', { amount: 10 });
    await store.put('tx', 'b', { amount: 20 });
    await store.put('goal', 'a', { title: 'Épargne' });
    await store.put('tx', 'a', { amount: 11 });
    expect((await store.get<{ amount: number }>('tx', 'a'))?.data.amount).toBe(11);
    expect((await store.list('tx')).map((r) => r.id).sort()).toEqual(['a', 'b']);
    expect(await store.count()).toBe(3);
    await store.remove('tx', 'a');
    expect(await store.get('tx', 'a')).toBeUndefined();
    expect((await store.get('goal', 'a'))?.data).toEqual({ title: 'Épargne' });
  });

  it('stores no plaintext in IndexedDB', async () => {
    await store.put('tx', 'x', { label: 'RESTAURANT-SECRET', amount: 123.45 });
    const row = (await db.records.toArray())[0];
    const asText = new TextDecoder('latin1').decode(row.ct);
    expect(asText).not.toContain('RESTAURANT');
    expect(asText).not.toContain('123.45');
  });

  it('detects a record swapped with another one', async () => {
    await store.put('tx', 'a', 1);
    await store.put('tx', 'b', 2);
    const a = (await db.records.get('tx:a'))!;
    const b = (await db.records.get('tx:b'))!;
    await db.records.put({ ...a, iv: b.iv, ct: b.ct });
    await expect(store.get('tx', 'a')).rejects.toMatchObject({ code: 'WRONG_KEY' });
  });

  it('cannot read data with another key', async () => {
    await store.put('tx', 'a', 1);
    const other = new EncryptedRecordStore(db, await importAesKey(generateRawKey()));
    await expect(other.get('tx', 'a')).rejects.toMatchObject({ code: 'WRONG_KEY' });
  });
});
