import { useSyncExternalStore } from 'react';
import { type choices, createWorkbenchPreferences } from '../state/workbenchPreferences';

export const deskPreferences = createWorkbenchPreferences(() => window.localStorage);
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.storageArea === window.localStorage) deskPreferences.externalChange(event.key);
  });
}
export function useDeskPreference<K extends keyof typeof choices>(key: K) {
  return useSyncExternalStore(deskPreferences.subscribe, () => deskPreferences.read(key));
}
