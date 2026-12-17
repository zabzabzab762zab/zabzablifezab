/** Layout: sidebar on computers (≥ 768 px), bottom tab bar on iPhone. */
import { Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { SECONDARY, SETTINGS_ITEM, TABS, type NavItem } from './nav';
import { useVault } from './vaultContext';

const isActive = (path: string, item: NavItem) =>
  item.path === '/' ? path === '/' : path === item.path || path.startsWith(item.path + '/');

export function Shell({ path, children }: { path: string; children: ReactNode }) {
  const { config, lock } = useVault();
  const visible = (i: NavItem) => !i.module || config.modules[i.module].enabled;
  const tabs = TABS.filter(visible);
  const sideItems = [...TABS.filter((t) => t.path !== '/plus'), ...SECONDARY].filter(visible);
  const moreActive = !tabs.some((t) => t.path !== '/plus' && isActive(path, t));

  return (
    <div className="min-h-dvh md:flex">
      <nav aria-label="Navigation principale" className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-sep bg-surface/60 px-3 py-6 md:flex">
        <div className="mb-6 px-3 text-[20px] font-bold tracking-tight">Life OS</div>
        <ul className="flex-1 space-y-0.5 overflow-y-auto">
          {[...sideItems, SETTINGS_ITEM].map((i) => (
            <li key={i.path}>
              <a
                href={`#${i.path}`}
                aria-current={isActive(path, i) ? 'page' : undefined}
                className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-[15px] ${isActive(path, i) ? 'bg-accent-soft font-semibold text-accent' : 'text-ink hover:bg-surface-2'}`}
              >
                <i.icon size={18} /> {i.label}
              </a>
            </li>
          ))}
        </ul>
        <button type="button" onClick={lock} className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-[15px] text-ink-2 hover:bg-surface-2">
          <Lock size={18} /> Verrouiller
        </button>
      </nav>

      <div className="min-w-0 flex-1">{children}</div>

      <nav
        aria-label="Onglets"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-sep bg-surface/85 pb-safe backdrop-blur-xl md:hidden"
      >
        <ul className="mx-auto flex max-w-lg">
          {tabs.map((t) => {
            const active = t.path === '/plus' ? moreActive : isActive(path, t);
            return (
              <li key={t.path} className="flex-1">
                <a
                  href={`#${t.path}`}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 pt-1.5 text-[10.5px] font-medium ${active ? 'text-accent' : 'text-ink-3'}`}
                >
                  <t.icon size={24} strokeWidth={active ? 2.3 : 1.9} />
                  {t.label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
