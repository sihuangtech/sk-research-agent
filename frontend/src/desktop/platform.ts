import { invoke, isTauri } from '@tauri-apps/api/core';
export const desktop = isTauri();
export let windows = false;
export let macos = false;
export async function identifyPlatform() {
  if (!desktop) return;
  const platform = await invoke<string>('desktop_platform');
  windows = platform === 'windows';
  macos = platform === 'macos';
  if (windows) document.documentElement.dataset.frame = 'custom';
  if (macos) document.documentElement.dataset.frame = 'mac-overlay';
}
