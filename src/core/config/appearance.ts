/**
 * Look and feel. Kept in clear in `meta` (not personal) so the lock screen
 * already has the right theme before the vault is unlocked.
 */
import { getMeta, setMeta, type LifeOsDb } from '../storage/db';

export type ThemeMode = 'auto' | 'light' | 'dark';
export type Accent = 'green' | 'blue' | 'violet' | 'orange' | 'graphite';
export type TextSize = 'normal' | 'large';

export interface Appearance {
  theme: ThemeMode;
  accent: Accent;
  textSize: TextSize;
}

export const ACCENTS: { id: Accent; label: string }[] = [
  { id: 'green', label: 'Vert' },
  { id: 'blue', label: 'Bleu' },
  { id: 'violet', label: 'Violet' },
  { id: 'orange', label: 'Orange' },
  { id: 'graphite', label: 'Graphite' },
];

export const DEFAULT_APPEARANCE: Appearance = { theme: 'auto', accent: 'green', textSize: 'normal' };
const KEY = 'appearance';

export async function loadAppearance(db: LifeOsDb): Promise<Appearance> {
  return { ...DEFAULT_APPEARANCE, ...((await getMeta<Partial<Appearance>>(db, KEY)) ?? {}) };
}

export function saveAppearance(db: LifeOsDb, a: Appearance) {
  return setMeta(db, KEY, a);
}

/** Applies the appearance to <html> (data attributes read by the CSS). */
export function applyAppearance(a: Appearance) {
  const root = document.documentElement;
  const dark = a.theme === 'dark' || (a.theme === 'auto' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.accent = a.accent;
  root.dataset.textSize = a.textSize;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#f5f5f7');
}
