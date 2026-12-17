/**
 * The storage boundary. Modules talk to a RecordStore and never to IndexedDB:
 * a future sync or remote backend only needs another implementation of this interface.
 */
import { openJson, sealJson } from '../crypto/aes';
import type { EncryptedRow, LifeOsDb } from './db';

export interface StoredRecord<T> {
  id: string;
  type: string;
  updatedAt: number;
  data: T;
}

export interface RecordStore {
  get<T>(type: string, id: string): Promise<StoredRecord<T> | undefined>;
  list<T>(type: string): Promise<StoredRecord<T>[]>;
  put<T>(type: string, id: string, data: T): Promise<StoredRecord<T>>;
  remove(type: string, id: string): Promise<void>;
  count(): Promise<number>;
  /** Writes many records of one type in a single transaction (all or nothing). */
  putMany<T>(type: string, items: { id: string; data: T }[]): Promise<void>;
  removeMany(type: string, ids: string[]): Promise<void>;
}

export const RECORD_ENVELOPE_VERSION = 1;

/** Binds each ciphertext to its own type and id. */
export const recordAad = (type: string, id: string) => `lifeos/record/v1/${type}/${id}`;
const rowKey = (type: string, id: string) => `${type}:${id}`;

export function newId(): string {
  return crypto.randomUUID();
}

export class EncryptedRecordStore implements RecordStore {
  constructor(private readonly db: LifeOsDb, private readonly dek: CryptoKey) {}

  private async decode<T>(row: EncryptedRow): Promise<StoredRecord<T>> {
    const id = row.id.slice(row.type.length + 1);
    const data = await openJson<T>(this.dek, { iv: row.iv, ct: row.ct }, recordAad(row.type, id));
    return { id, type: row.type, updatedAt: row.updatedAt, data };
  }

  async get<T>(type: string, id: string) {
    const row = await this.db.records.get(rowKey(type, id));
    return row ? this.decode<T>(row) : undefined;
  }

  async list<T>(type: string) {
    const rows = await this.db.records.where('type').equals(type).toArray();
    return Promise.all(rows.map((r) => this.decode<T>(r)));
  }

  async put<T>(type: string, id: string, data: T) {
    if (type.includes(':')) throw new Error('Record type cannot contain ":"');
    const updatedAt = Date.now();
    const { iv, ct } = await sealJson(this.dek, data, recordAad(type, id));
    await this.db.records.put({ id: rowKey(type, id), type, updatedAt, v: RECORD_ENVELOPE_VERSION, iv, ct });
    return { id, type, updatedAt, data };
  }

  async remove(type: string, id: string) {
    await this.db.records.delete(rowKey(type, id));
  }

  count() {
    return this.db.records.count();
  }

  async putMany<T>(type: string, items: { id: string; data: T }[]) {
    if (type.includes(':')) throw new Error('Record type cannot contain ":"');
    const updatedAt = Date.now();
    // Encrypt first (async crypto cannot run inside an IndexedDB transaction), then write at once.
    const rows: EncryptedRow[] = await Promise.all(
      items.map(async ({ id, data }) => {
        const { iv, ct } = await sealJson(this.dek, data, recordAad(type, id));
        return { id: rowKey(type, id), type, updatedAt, v: RECORD_ENVELOPE_VERSION, iv, ct };
      }),
    );
    await this.db.records.bulkPut(rows);
  }

  async removeMany(type: string, ids: string[]) {
    await this.db.records.bulkDelete(ids.map((id) => rowKey(type, id)));
  }
}
