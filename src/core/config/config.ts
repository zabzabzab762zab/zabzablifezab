/**
 * Central, versioned configuration. Stored encrypted as the record ("config", "main").
 * The interface reads from it; changing it never deletes data.
 * Add a step to MIGRATIONS whenever the shape changes, and bump CONFIG_VERSION.
 */
export const CONFIG_VERSION = 1;

export type ModuleId =
  | 'finances'
  | 'goals'
  | 'sport'
  | 'culture'
  | 'organisation'
  | 'projects'
  | 'admin'
  | 'stats'
  | 'habits'
  | 'journal'
  | 'mood';

export interface ModuleInfo {
  id: ModuleId;
  label: string;
  description: string;
  /** Build lot in which the module becomes usable. */
  lot: number;
  defaultEnabled: boolean;
}

export const MODULES: ModuleInfo[] = [
  { id: 'finances', label: 'Finances', description: 'Budget, dépenses, épargne, prévisions', lot: 2, defaultEnabled: true },
  { id: 'goals', label: 'Objectifs', description: 'Objectifs, étapes et vision', lot: 4, defaultEnabled: true },
  { id: 'sport', label: 'Sport', description: 'Séances, programmes et records', lot: 4, defaultEnabled: true },
  { id: 'organisation', label: 'Organisation', description: 'Tâches, aujourd’hui, calendrier', lot: 5, defaultEnabled: true },
  { id: 'projects', label: 'Projets et voyages', description: 'Étapes, budget, voyages', lot: 5, defaultEnabled: true },
  { id: 'admin', label: 'Administratif et dates', description: 'Échéances, anniversaires, cadeaux', lot: 5, defaultEnabled: true },
  { id: 'culture', label: 'Culture et quiz', description: 'Quiz pour apprendre et révisions', lot: 6, defaultEnabled: true },
  { id: 'stats', label: 'Statistiques', description: 'Bilans et évolution', lot: 7, defaultEnabled: true },
  { id: 'habits', label: 'Habitudes', description: 'Suivi d’habitudes', lot: 7, defaultEnabled: false },
  { id: 'journal', label: 'Journal', description: 'Notes personnelles privées', lot: 7, defaultEnabled: false },
  { id: 'mood', label: 'Humeur', description: 'Humeur en un geste', lot: 7, defaultEnabled: false },
];

export interface AppConfig {
  version: number;
  modules: Record<ModuleId, { enabled: boolean }>;
  security: { autoLockMinutes: number; backgroundGraceSeconds: number };
  backup: { reminderWeekday: number; lastBackupAt: string | null };
}

export function defaultConfig(): AppConfig {
  return {
    version: CONFIG_VERSION,
    modules: Object.fromEntries(MODULES.map((m) => [m.id, { enabled: m.defaultEnabled }])) as AppConfig['modules'],
    security: { autoLockMinutes: 5, backgroundGraceSeconds: 60 },
    backup: { reminderWeekday: 0, lastBackupAt: null },
  };
}

type Migration = (c: Record<string, unknown>) => Record<string, unknown>;
/** MIGRATIONS[n] upgrades a config from version n to n + 1. */
const MIGRATIONS: Record<number, Migration> = {};

export class ConfigTooNewError extends Error {}

/** Brings any stored config to the current version, keeping every known value and filling the gaps. */
export function migrateConfig(stored: unknown): AppConfig {
  if (!stored || typeof stored !== 'object') return defaultConfig();
  let c = { ...(stored as Record<string, unknown>) };
  let v = typeof c.version === 'number' ? c.version : 1;
  if (v > CONFIG_VERSION) throw new ConfigTooNewError(`Config v${v} is newer than this app (v${CONFIG_VERSION})`);
  while (v < CONFIG_VERSION) {
    c = MIGRATIONS[v](c);
    v += 1;
  }
  const d = defaultConfig();
  const s = c as Partial<AppConfig>;
  return {
    version: CONFIG_VERSION,
    modules: { ...d.modules, ...(s.modules ?? {}) },
    security: { ...d.security, ...(s.security ?? {}) },
    backup: { ...d.backup, ...(s.backup ?? {}) },
  };
}
