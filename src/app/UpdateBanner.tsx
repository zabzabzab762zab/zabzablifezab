/** Shows when a new version of the app has been downloaded. Updating never touches the data. */
import { useRegisterSW } from 'virtual:pwa-register/react';

export function UpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  if (!needRefresh) return null;
  return (
    <div role="status" className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+8px)] z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-surface p-3 shadow-lg">
      <span className="flex-1 text-[15px]">Nouvelle version disponible.</span>
      <button type="button" className="min-h-10 px-2 text-[15px] text-ink-2" onClick={() => setNeedRefresh(false)}>Plus tard</button>
      <button type="button" className="min-h-10 rounded-lg bg-accent px-3 text-[15px] font-semibold text-accent-ink" onClick={() => updateServiceWorker(true)}>
        Mettre à jour
      </button>
    </div>
  );
}
