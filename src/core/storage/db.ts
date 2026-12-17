/**
 * IndexedDB schema (via Dexie). Two tables:
 *  - meta: small clear-text items needed before unlock (vault header, look & feel,
 *    failed-attempt counter). Nothing personal or financial goes here.
 *  - records: every user record, encrypted. Only id, type and updatedAt are in clear
 *    (needed to list and sync); the content is an AES-GCM ciphertext.
 */
import Dexie, { type Table } from 'dexie';

export interface MetaRow {
  key: string;
  value: unknown;
}

export interface EncryptedRow {
  id: string;
  type: string;
  updatedAt: number;
  /** Record envelope version, for future migrations. */
  v: number;
  iv: Uint8Array<ArrayBuffer>;
  ct: Uint8Array<ArrayBuffer>;
}

export class LifeOsDb extends Dexie {
  meta!: Table<MetaRow, string>;
  records!: Table<EncryptedRow, string>;

  constructor(name = 'lifeos') {
    super(name);
    this.version(1).stores({
      meta: 'key',
      records: 'id, type, updatedAt',
    });
  }
}

let shared: LifeOsDb | null = null;
export function getDb(): LifeOsDb {
  shared ??= new LifeOsDb();
  return shared;
}

export async function getMeta<T>(db: LifeOsDb, key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined;
}

export async function setMeta(db: LifeOsDb, key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}
