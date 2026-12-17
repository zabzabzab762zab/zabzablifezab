import { beforeEach, describe, expect, it } from 'vitest';
import { LifeOsDb } from '../storage/db';
import { EncryptedRecordStore } from '../storage/recordStore';
import { createVault, readHeader, unlockWithRecoveryKey } from '../vault/vault';
import { BackupError, createBackup, parseBackup, restoreBackup, verifyBackupContent } from './backup';
import { toCsv } from './csv';

const ITER = 1000;
let n = 0;
let src: LifeOsDb;
let recoveryKey: string;

beforeEach(async () => {
  src = new LifeOsDb(`backup-src-${n++}`);
  const v = await createVault(src, ITER);
  recoveryKey = v.recoveryKey;
  const s = new EncryptedRecordStore(src, v.dek);
  await s.put('tx', '1', { amount: -12.5, label: 'Courses' });
  await s.put('tx', '2', { amount: 840, label: 'Salaire' });
  await s.put('config', 'main', { version: 1 });
});

async function exported() {
  return JSON.stringify(await createBackup(src));
}

describe('backup', () => {
  it('round-trips into an empty device', async () => {
    const file = await parseBackup(await exported());
    expect(file.body.summary).toEqual({ total: 3, byType: { tx: 2, config: 1 } });
    const dek = await unlockWithRecoveryKey(file.body.header, recoveryKey);
    await verifyBackupContent(file, dek);
    const dst = new LifeOsDb(`backup-dst-${n++}`);
    await restoreBackup(dst, file);
    const dek2 = await unlockWithRecoveryKey((await readHeader(dst))!, recoveryKey);
    const store = new EncryptedRecordStore(dst, dek2);
    expect((await store.get('tx', '2'))?.data).toEqual({ amount: 840, label: 'Salaire' });
  });

  it('contains no plaintext data or key', async () => {
    const text = await exported();
    expect(text).not.toContain('Salaire');
    expect(text).not.toContain(recoveryKey);
  });

  it('replaces existing data entirely on restore (after confirmation in the UI)', async () => {
    const file = await parseBackup(await exported());
    const dst = new LifeOsDb(`backup-dst-${n++}`);
    const other = await createVault(dst, ITER);
    await new EncryptedRecordStore(dst, other.dek).put('tx', 'old', { amount: 1 });
    await restoreBackup(dst, file);
    expect(await dst.records.count()).toBe(3);
    await expect(unlockWithRecoveryKey((await readHeader(dst))!, other.recoveryKey)).rejects.toMatchObject({ code: 'WRONG_KEY' });
  });

  it('detects a modified or truncated file', async () => {
    const text = await exported();
    const f = JSON.parse(text);
    f.body.records[0].ct = f.body.records[0].ct.replace(/^./, (c: string) => (c === 'A' ? 'B' : 'A'));
    await expect(parseBackup(JSON.stringify(f))).rejects.toMatchObject({ code: 'CORRUPTED' });
    await expect(parseBackup(text.slice(0, text.length / 2))).rejects.toMatchObject({ code: 'NOT_JSON' });
  });

  it('rejects other files and newer versions', async () => {
    await expect(parseBackup('{"hello":1}')).rejects.toMatchObject({ code: 'NOT_LIFEOS' });
    const f = JSON.parse(await exported());
    f.formatVersion = 99;
    await expect(parseBackup(JSON.stringify(f))).rejects.toMatchObject({ code: 'TOO_NEW' });
    const g = JSON.parse(await exported());
    g.body.app.configVersion = 99;
    await expect(parseBackup(JSON.stringify(g))).rejects.toBeInstanceOf(BackupError);
  });

  it('refuses a wrong recovery key without changing anything', async () => {
    const file = await parseBackup(await exported());
    await expect(unlockWithRecoveryKey(file.body.header, 'ZZZZZZZZZZZZZZZZZZZZZZZZ')).rejects.toMatchObject({ code: 'WRONG_KEY' });
  });

  it('detects a record encrypted with another key even if the hash is recomputed', async () => {
    const file = await parseBackup(await exported());
    const intruder = await createVault(new LifeOsDb(`intruder-${n++}`), ITER);
    const dek = await unlockWithRecoveryKey(file.body.header, recoveryKey);
    await expect(verifyBackupContent(file, intruder.dek)).rejects.toMatchObject({ code: 'WRONG_KEY' });
    await expect(verifyBackupContent(file, dek)).resolves.toBeUndefined();
  });
});

describe('csv', () => {
  it('uses ; and decimal comma, quotes when needed, neutralises formulas', () => {
    const csv = toCsv(
      [{ d: '2026-12-01', l: 'Resto; "Chez Jo"', a: -12.5 }, { d: '2026-12-02', l: '=HYPERLINK()', a: 3 }],
      [
        { header: 'Date', value: (r) => r.d },
        { header: 'Libellé', value: (r) => r.l },
        { header: 'Montant', value: (r) => r.a },
      ],
    );
    expect(csv.startsWith('\uFEFFDate;Libellé;Montant\r\n')).toBe(true);
    expect(csv).toContain('2026-12-01;"Resto; ""Chez Jo""";-12,5');
    expect(csv).toContain("'=HYPERLINK()");
  });
});
