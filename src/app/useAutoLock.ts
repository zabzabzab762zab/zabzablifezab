/**
 * Locks after N minutes without interaction, and when the app comes back after
 * more than `graceSeconds` in the background. The grace period lets you switch
 * to Revolut or Fichiers (to export or pick a CSV) without being locked out.
 */
import { useEffect } from 'react';

export function useAutoLock(active: boolean, minutes: number, graceSeconds: number, lock: () => void) {
  useEffect(() => {
    if (!active) return;
    let last = Date.now();
    let hiddenAt: number | null = null;
    const touch = () => (last = Date.now());
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const timer = window.setInterval(() => {
      if (Date.now() - last > minutes * 60_000) lock();
    }, 5_000);
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt !== null) {
        if (Date.now() - hiddenAt > graceSeconds * 1000) lock();
        hiddenAt = null;
        touch();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    // pagehide: the app is being closed or frozen by iOS.
    const onHide = () => (hiddenAt ??= Date.now());
    window.addEventListener('pagehide', onHide);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch));
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onHide);
    };
  }, [active, minutes, graceSeconds, lock]);
}
