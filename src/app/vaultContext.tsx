/**
 * App-wide vault state. The data key lives only here, in memory, while unlocked.
 * Locking drops every reference to it (and to the decrypted config).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { applyAppearance, DEFAULT_APPEARANCE, loadAppearance, saveAppearance, type Appearance } from '../core/config/appearance';
import { defaultConfig, migrateConfig, type AppConfig } from '../core/config/config';
import { getDb } from '../core/storage/db';
import { EncryptedRecordStore, type RecordStore } from '../core/storage/recordStore';
import { readHeader, type VaultHeader } from '../core/vault/vault';

export type VaultStatus = 'loading' | 'new' | 'locked' | 'unlocked';

interface VaultCtx {
  status: VaultStatus;
  header: VaultHeader | null;
  dek: CryptoKey | null;
  store: RecordStore | null;
  config: AppConfig;
  appearance: Appearance;
  /** Call after a successful unlock or creation. */
  openSession: (dek: CryptoKey) => Promise<void>;
  lock: () => void;
  refreshHeader: () => Promise<void>;
  /** Re-reads everything from storage (after a restore). */
  reload: () => Promise<void>;
  updateConfig: (fn: (c: AppConfig) => AppConfig) => Promise<void>;
  setAppearance: (a: Appearance) => Promise<void>;
}

const Ctx = createContext<VaultCtx | null>(null);
export const CONFIG_RECORD = { type: 'config', id: 'main' } as const;

export function VaultProvider({ children }: { children: ReactNode }) {
  const db = getDb();
  const [status, setStatus] = useState<VaultStatus>('loading');
  const [header, setHeader] = useState<VaultHeader | null>(null);
  const [dek, setDek] = useState<CryptoKey | null>(null);
  const [config, setConfig] = useState<AppConfig>(defaultConfig);
  const [appearance, setAppearanceState] = useState<Appearance>(DEFAULT_APPEARANCE);

  const reload = useCallback(async () => {
    const [h, a] = await Promise.all([readHeader(db), loadAppearance(db)]);
    setAppearanceState(a);
    applyAppearance(a);
    setHeader(h ?? null);
    setDek(null);
    setConfig(defaultConfig());
    setStatus(h ? 'locked' : 'new');
  }, [db]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Follow the iPhone's light/dark switch live when the theme is "auto".
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const on = () => applyAppearance(appearance);
    mq?.addEventListener('change', on);
    return () => mq?.removeEventListener('change', on);
  }, [appearance]);

  const store = useMemo(() => (dek ? new EncryptedRecordStore(db, dek) : null), [db, dek]);

  const openSession = useCallback(
    async (key: CryptoKey) => {
      const s = new EncryptedRecordStore(db, key);
      const stored = await s.get<unknown>(CONFIG_RECORD.type, CONFIG_RECORD.id);
      const cfg = migrateConfig(stored?.data);
      if (!stored || JSON.stringify(stored.data) !== JSON.stringify(cfg)) {
        await s.put(CONFIG_RECORD.type, CONFIG_RECORD.id, cfg);
      }
      setHeader((await readHeader(db)) ?? null);
      setConfig(cfg);
      setDek(key);
      setStatus('unlocked');
    },
    [db],
  );

  const lock = useCallback(() => {
    setDek(null);
    setConfig(defaultConfig());
    setStatus((s) => (s === 'unlocked' ? 'locked' : s));
  }, []);

  const refreshHeader = useCallback(async () => setHeader((await readHeader(db)) ?? null), [db]);

  const configRef = useRef(config);
  configRef.current = config;
  const updateConfig = useCallback(
    async (fn: (c: AppConfig) => AppConfig) => {
      if (!store) throw new Error('Locked');
      const next = fn(configRef.current);
      await store.put(CONFIG_RECORD.type, CONFIG_RECORD.id, next);
      setConfig(next);
    },
    [store],
  );

  const setAppearance = useCallback(
    async (a: Appearance) => {
      await saveAppearance(db, a);
      setAppearanceState(a);
      applyAppearance(a);
    },
    [db],
  );

  const value: VaultCtx = {
    status, header, dek, store, config, appearance,
    openSession, lock, refreshHeader, reload, updateConfig, setAppearance,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useVault(): VaultCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useVault outside VaultProvider');
  return v;
}
