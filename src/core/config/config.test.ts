import { describe, expect, it } from 'vitest';
import { ConfigTooNewError, defaultConfig, migrateConfig } from './config';

describe('config', () => {
  it('starts with habits, journal and mood disabled', () => {
    const c = defaultConfig();
    expect(c.modules.finances.enabled).toBe(true);
    expect([c.modules.habits, c.modules.journal, c.modules.mood].every((m) => !m.enabled)).toBe(true);
    expect(c.security.autoLockMinutes).toBe(5);
  });

  it('keeps stored values and fills missing ones', () => {
    const c = migrateConfig({ version: 1, modules: { sport: { enabled: false } }, security: { autoLockMinutes: 15 } });
    expect(c.modules.sport.enabled).toBe(false);
    expect(c.modules.finances.enabled).toBe(true);
    expect(c.security).toEqual({ autoLockMinutes: 15, backgroundGraceSeconds: 60 });
  });

  it('refuses a config from a newer app', () => {
    expect(() => migrateConfig({ version: 99 })).toThrow(ConfigTooNewError);
  });

  it('recovers from garbage', () => {
    expect(migrateConfig(null)).toEqual(defaultConfig());
  });
});
