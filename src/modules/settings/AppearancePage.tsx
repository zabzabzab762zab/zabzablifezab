import { ACCENTS, type Accent, type TextSize, type ThemeMode } from '../../core/config/appearance';
import { useVault } from '../../app/vaultContext';
import { Page, Segmented } from '../../ui/primitives';

const SWATCH: Record<Accent, string> = { green: '#0f9d58', blue: '#0a7aff', violet: '#7c4dff', orange: '#f07800', graphite: '#48484a' };

export function AppearancePage() {
  const { appearance, setAppearance } = useVault();
  return (
    <Page title="Apparence" back={{ label: 'Réglages', href: '/reglages' }}>
      <section className="space-y-2">
        <h2 className="px-4 text-[13px] uppercase tracking-wide text-ink-2">Thème</h2>
        <Segmented<ThemeMode>
          label="Thème"
          value={appearance.theme}
          options={[{ id: 'auto', label: 'Auto' }, { id: 'light', label: 'Clair' }, { id: 'dark', label: 'Sombre' }]}
          onChange={(theme) => setAppearance({ ...appearance, theme })}
        />
      </section>
      <section className="space-y-2">
        <h2 className="px-4 text-[13px] uppercase tracking-wide text-ink-2">Couleur</h2>
        <div role="radiogroup" aria-label="Couleur d’accent" className="flex gap-4 rounded-2xl bg-surface p-4">
          {ACCENTS.map((a) => (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={appearance.accent === a.id}
              aria-label={a.label}
              onClick={() => setAppearance({ ...appearance, accent: a.id })}
              className="flex size-11 items-center justify-center rounded-full"
              style={{ background: SWATCH[a.id], boxShadow: appearance.accent === a.id ? `0 0 0 3px var(--surface), 0 0 0 5px ${SWATCH[a.id]}` : undefined }}
            />
          ))}
        </div>
      </section>
      <section className="space-y-2">
        <h2 className="px-4 text-[13px] uppercase tracking-wide text-ink-2">Taille du texte</h2>
        <Segmented<TextSize>
          label="Taille du texte"
          value={appearance.textSize}
          options={[{ id: 'normal', label: 'Normale' }, { id: 'large', label: 'Grande' }]}
          onChange={(textSize) => setAppearance({ ...appearance, textSize })}
        />
      </section>
    </Page>
  );
}
