'use client';

import { useEffect } from 'react';

const CURRENT_BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? 'dev';
const CHECK_EVERY_MS = 30 * 60 * 1000;

/**
 * Reloads the page when a newer deploy is live. A fresh visit already gets
 * the latest version; this covers tabs and home-screen apps left open in
 * the background. It checks when the app comes back into view (and every
 * 30 minutes while visible), and never reloads over an open dialog, form
 * or statement review.
 */
export function UpdateWatcher() {
  useEffect(() => {
    if (CURRENT_BUILD === 'dev') return;
    let pending = false;
    let checking = false;

    const tryReload = () => {
      // Don't throw away a half-filled entry: wait until dialogs are closed
      // and any statement review is finished
      if (document.querySelector('[role="dialog"], [data-hold-reload]')) return;
      window.location.reload();
    };

    const check = async () => {
      if (pending) return tryReload();
      if (checking || document.visibilityState !== 'visible') return;
      checking = true;
      try {
        const res = await fetch('/api/version', { cache: 'no-store' });
        if (!res.ok) return;
        const { buildId } = (await res.json()) as { buildId?: string };
        if (buildId && buildId !== 'dev' && buildId !== CURRENT_BUILD) {
          pending = true;
          tryReload();
        }
      } catch {
        /* offline or blocked: try again next time */
      } finally {
        checking = false;
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') void check();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener('pageshow', onVisible);
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('pageshow', onVisible);
      window.clearInterval(timer);
    };
  }, []);

  return null;
}
