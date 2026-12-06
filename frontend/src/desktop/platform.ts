import { invoke, isTauri } from '@tauri-apps/api/core';
export const desktop = isTauri();
export let windows = false;
export async function identifyPlatform() {
  windows = desktop && (await invoke<string>('desktop_platform')) === 'windows';
  if (windows) document.documentElement.dataset.frame = 'custom';
}
