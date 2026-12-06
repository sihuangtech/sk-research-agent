/** 这里只保存界面偏好；不同窗口共享选择，但不写研究材料、凭证或任何系统权限。每组选项首项是原有默认行为。 */
export const choices = {
  desktopAlerts: ['on', 'off'],
  sendKeys: ['modified', 'enter'],
  chatSize: ['13', '15', '17', '19'],
  toolOutput: ['folded', 'unfolded'],
  editorSize: ['12', '14', '16', '18', '20'],
  wrapLines: ['on', 'off'],
  pdfScale: ['fit', '0.5', '0.75', '1', '1.25', '1.5', '2'],
} as const;
type Key = keyof typeof choices;
export type Choice<K extends Key> = (typeof choices)[K][number];
const prefix = 'second-moon.workbench.';
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function supported<K extends Key>(key: K, value: unknown): value is Choice<K> {
  return (choices[key] as readonly unknown[]).includes(value);
}
export function createWorkbenchPreferences(storage: () => StorageLike) {
  const memory = new Map<Key, string>();
  const listeners = new Set<() => void>();
  function read<K extends Key>(key: K): Choice<K> {
    let value = memory.get(key) ?? null;
    if (value === null) {
      try {
        value = storage().getItem(prefix + key);
      } catch {
        // 无法读取本地存储（例如隐私模式）时保持默认值，而不是让设置页无法打开。
      }
    }
    return supported(key, value) ? value : choices[key][0];
  }
  function write<K extends Key>(key: K, value: string) {
    if (!supported(key, value) || read(key) === value) return;
    memory.set(key, value);
    try {
      storage().setItem(prefix + key, value);
    } catch {
      // 即便磁盘不可写，也让当前窗口立刻生效；不伪造任何服务端或系统权限。
    }
    for (const listener of listeners) listener();
  }
  return {
    read,
    write,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    externalChange(storageKey: string | null) {
      if (storageKey === null) memory.clear();
      else {
        const key = (Object.keys(choices) as Key[]).find((k) => prefix + k === storageKey);
        if (!key) return;
        memory.delete(key);
      }
      for (const listener of listeners) listener();
    },
  };
}

interface SendKeyEvent {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  isComposing: boolean;
  keyCode: number;
  repeat: boolean;
}
export function shouldSubmitTask(shortcut: Choice<'sendKeys'>, event: SendKeyEvent) {
  if (event.key !== 'Enter' || event.repeat || event.shiftKey || event.altKey) return false;
  // 在 WebKit 中，回车确认输入法候选时 isComposing 可能已是 false；229 用来挡住这次确认键。
  if (event.isComposing || event.keyCode === 229) return false;
  return shortcut === 'modified'
    ? event.metaKey || event.ctrlKey
    : !event.metaKey && !event.ctrlKey;
}
