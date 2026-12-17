/**
 * Encrypted backup file (.lifeos).
 * It carries the vault header (wrapped keys) and the records exactly as stored
 * (still encrypted), plus a SHA-256 of the body. So:
 *  - creating a backup needs no password and never decrypts anything;
 *  - restoring needs the recovery key (or the same Face ID passkey);
 *  - a damaged, edited or incomplete file is detected before anything is replaced.
 * In clear: creation date, app version and record counts per type (for the preview).
 */
import { open } from '../crypto/aes';
import { fromBase64, sha256Hex, toBase64, utf8 } from '../crypto/encoding';
import { CONFIG_VERSION } from '../config/config';
import type { EncryptedRow, LifeOsDb } from '../storage/db';
import { RECORD_ENVELOPE_VERSION, recordAad } from '../storage/recordStore';
import { isValidHeader, readHeader, resetAttempts, writeHeader, type VaultHeader } from '../vault/vault';

export const BACKUP_FORMAT = 'lifeos-backup';
export const BACKUP_FORMAT_VERSION = 1;
export const APP_VERSION = '0.1.0';

interface BackupRow {
  id: string;
  type: string;
  updatedAt: number;
  v: number;
  iv: string;
  ct: string;
}

export interface BackupBody {
  createdAt: string;
  app: { version: string; configVersion: number; recordVersion: number };
  summary: { total: number; byType: Record<string, number> };
  header: VaultHeader;
  records: BackupRow[];
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  integrity: { alg: 'SHA-256'; hash: string };
  body: BackupBody;
}

export type BackupErrorCode = 'NOT_JSON' | 'NOT_LIFEOS' | 'TOO_NEW' | 'CORRUPTED' | 'NO_VAULT';

export class BackupError extends Error {
  constructor(public readonly code: BackupErrorCode, message: string) {
    super(message);
    this.name = 'BackupError';
  }
}

const hashBody = (body: BackupBody) => sha256Hex(utf8.encode(JSON.stringify(body)));

export async function createBackup(db: LifeOsDb, now = new Date()): Promise<BackupFile> {
  const header = await readHeader(db);
  if (!header) throw new BackupError('NO_VAULT', 'Nothing to back up');
  const rows = await db.records.toArray();
  const byType: Record<string, number> = {};
  for (const r of rows) byType[r.type] = (byType[r.type] ?? 0) + 1;
  const body: BackupBody = {
    createdAt: now.toISOString(),
    app: { version: APP_VERSION, configVersion: CONFIG_VERSION, recordVersion: RECORD_ENVELOPE_VERSION },
    summary: { total: rows.length, byType },
    header,
    records: rows.map((r) => ({ id: r.id, type: r.type, updatedAt: r.updatedAt, v: r.v, iv: toBase64(r.iv), ct: toBase64(r.ct) })),
  };
  return { format: BACKUP_FORMAT, formatVersion: BACKUP_FORMAT_VERSION, integrity: { alg: 'SHA-256', hash: await hashBody(body) }, body };
}

export function backupFileName(date = new Date()): string {
  const d = date.toISOString().slice(0, 10);
  return `life-os-sauvegarde-${d}.lifeos`;
}

/** Parses and checks a file. Throws a BackupError with a precise code; never touches the database. */
export async function parseBackup(text: string): Promise<BackupFile> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('NOT_JSON', 'Not a JSON file');
  }
  const f = raw as Partial<BackupFile>;
  if (!f || f.format !== BACKUP_FORMAT) throw new BackupError('NOT_LIFEOS', 'Not a Life OS backup');
  if (typeof f.formatVersion !== 'number' || f.formatVersion > BACKUP_FORMAT_VERSION) {
    throw new BackupError('TOO_NEW', 'Backup made by a newer version');
  }
  const b = f.body;
  if (!b || !f.integrity?.hash || !isValidHeader(b.header) || !Array.isArray(b.records) || !b.app) {
    throw new BackupError('CORRUPTED', 'Missing parts');
  }
  if (b.app.configVersion > CONFIG_VERSION || b.app.recordVersion > RECORD_ENVELOPE_VERSION) {
    throw new BackupError('TOO_NEW', 'Backup made by a newer version');
  }
  if ((await hashBody(b)) !== f.integrity.hash) throw new BackupError('CORRUPTED', 'Integrity check failed');
  for (const r of b.records) {
    if (typeof r.id !== 'string' || typeof r.type !== 'string' || typeof r.iv !== 'string' || typeof r.ct !== 'string') {
      throw new BackupError('CORRUPTED', 'Malformed record');
    }
  }
  return f as BackupFile;
}

function toRow(r: BackupRow): EncryptedRow {
  return { id: r.id, type: r.type, updatedAt: r.updatedAt, v: r.v, iv: fromBase64(r.iv), ct: fromBase64(r.ct) };
}

/**
 * Decrypts every record with the key unlocked from the backup's own header.
 * Throws CryptoError WRONG_KEY if any record cannot be read: nothing is restored then.
 */
export async function verifyBackupContent(file: BackupFile, dek: CryptoKey): Promise<void> {
  for (const r of file.body.records) {
    const id = r.id.slice(r.type.length + 1);
    await open(dek, { iv: fromBase64(r.iv), ct: fromBase64(r.ct) }, recordAad(r.type, id));
  }
}

/** Replaces the whole vault by the backup, in one transaction (all or nothing). Look and feel is kept. */
export async function restoreBackup(db: LifeOsDb, file: BackupFile): Promise<void> {
  const rows = file.body.records.map(toRow);
  await db.transaction('rw', db.meta, db.records, async () => {
    await db.records.clear();
    await db.records.bulkAdd(rows);
    await writeHeader(db, file.body.header);
  });
  await resetAttempts(db);
}
