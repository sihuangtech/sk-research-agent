import { isTauri } from '@tauri-apps/api/core';
import { setTheme } from '@tauri-apps/api/app';
import { useSyncExternalStore } from 'react';

const media = matchMedia('(prefers-color-scheme: dark)');
const key = 'second-moon.appearance';
export type Appearance = 'Light' | 'Dark' | 'System';
export function preference(): Appearance {
  const stored = localStorage.getItem(key);
  return stored === 'Light' || stored === 'System' ? stored : 'Dark';
}
function apply() {
  const mode = preference();
  const dark = mode === 'Dark' || (mode === 'System' && media.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  if (isTauri())
    void setTheme(mode === 'System' ? null : dark ? 'dark' : 'light').catch(console.error);
  window.dispatchEvent(new Event(key));
}
export function setAppearance(value: Appearance) {
  localStorage.setItem(key, value);
  apply();
}
export function useDark() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener(key, cb);
      return () => window.removeEventListener(key, cb);
    },
    () => document.documentElement.dataset.theme === 'dark',
  );
}
media.addEventListener('change', apply);
apply();
