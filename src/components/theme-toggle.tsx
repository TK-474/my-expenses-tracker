'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { STORAGE_KEYS } from '@/lib/constants';

export type ThemePreference = 'light' | 'dark' | 'system';

const PREF_EVENT = 'ledger:theme-pref';
const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.THEME);
    return stored === 'light' || stored === 'dark' ? stored : 'system';
  } catch {
    return 'system';
  }
}

function applyPreference(pref: ThemePreference) {
  const dark = pref === 'dark' || (pref === 'system' && darkQuery().matches);
  document.documentElement.classList.toggle('dark', dark);
}

/** Save and apply a theme choice; "system" follows the device setting */
export function setThemePreference(pref: ThemePreference) {
  try {
    if (pref === 'system') localStorage.removeItem(STORAGE_KEYS.THEME);
    else localStorage.setItem(STORAGE_KEYS.THEME, pref);
  } catch {
    /* storage unavailable: still apply for this session */
  }
  applyPreference(pref);
  window.dispatchEvent(new Event(PREF_EVENT));
}

function subscribePreference(callback: () => void) {
  window.addEventListener(PREF_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(PREF_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribePreference, readPreference, () => 'system');
}

/** Keeps the page in step with the device when the preference is "system" */
export function useSystemThemeSync() {
  useEffect(() => {
    const query = darkQuery();
    const onChange = () => {
      if (readPreference() === 'system') applyPreference('system');
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
}

function subscribeClass(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
  return () => observer.disconnect();
}

/** Single-tap light/dark switch, used on the public pages */
export function ThemeToggle() {
  const isDark = useSyncExternalStore(
    subscribeClass,
    () => document.documentElement.classList.contains('dark'),
    () => false
  );

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setThemePreference(isDark ? 'light' : 'dark')}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {isDark ? <Sun /> : <Moon />}
    </Button>
  );
}
