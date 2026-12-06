// Only coordinates are persisted. Project text (including unsaved edits) stays in memory.
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
export const fileKey = (projectId: string, path: string) => JSON.stringify([projectId, path]);
export function validPage(page?: number, maximum = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(page) && page! > 0 ? Math.min(page!, maximum) : 1;
}
export function createReadingMemory(storage: () => StorageLike) {
  const cache = new Map<string, string>();
  const lastRequest = new Map<string, string>();
  function read(key: string) {
    try {
      return cache.get(key) ?? storage().getItem(key) ?? '';
    } catch {
      return cache.get(key) ?? '';
    }
  }
  function write(key: string, value: string) {
    cache.set(key, value);
    try {
      storage().setItem(key, value);
    } catch {
      /* The current window still remembers when storage is unavailable. */
    }
  }
  const pathKey = (id: string) => `second-moon.reader.file.${id}`;
  const pageKey = (id: string, path: string) => `second-moon.reader.page.${fileKey(id, path)}`;
  return {
    lastFile: (id: string) => read(pathKey(id)),
    page: (id: string, path: string) => validPage(Number(read(pageKey(id, path)))),
    rememberFile: (id: string, path: string) => write(pathKey(id), path),
    rememberPage: (id: string, path: string, page: number) =>
      write(pageKey(id, path), String(validPage(page))),
    consume(id: string, path: string, page?: number, requestId?: number) {
      const signature = JSON.stringify([path, page, requestId]);
      if (lastRequest.get(id) === signature) return false;
      lastRequest.set(id, signature);
      return true;
    },
  };
}
export const readingMemory = createReadingMemory(() => window.localStorage);

type BufferState = { original: string; content: string; saving: boolean };
/** Retain dirty files across navigation; drop clean text when its last editor leaves. */
export class EditorBuffers {
  private buffers = new Map<string, BufferState>();
  private observers = new Map<string, Set<() => void>>();
  get = (key: string) => this.buffers.get(key);
  private set(key: string, next: BufferState) {
    this.buffers.set(key, next);
    for (const listener of this.observers.get(key) ?? []) listener();
    this.releaseClean(key);
  }
  private releaseClean(key: string) {
    const b = this.get(key);
    if (b && !this.observers.has(key) && !b.saving && b.original === b.content)
      this.buffers.delete(key);
  }
  subscribe(key: string, listener: () => void) {
    const group = this.observers.get(key) ?? new Set();
    this.observers.set(key, group);
    group.add(listener);
    return () => {
      group.delete(listener);
      if (!group.size) this.observers.delete(key);
      this.releaseClean(key);
    };
  }
  load(key: string, text: string) {
    if (!this.get(key)) this.set(key, { content: text, original: text, saving: false });
  }
  edit(key: string, text: string) {
    const b = this.get(key);
    if (b && b.content !== text) this.set(key, { ...b, content: text });
  }
  discard(key: string, expected: BufferState, disk: string) {
    // If the user kept typing during the disk read, keep those newer edits.
    if (this.get(key) === expected && !expected.saving)
      this.set(key, { content: disk, original: disk, saving: false });
  }
  async save(key: string, write: (content: string, original: string) => Promise<unknown>) {
    const b = this.get(key);
    if (!b || b.saving || b.content === b.original) return;
    this.set(key, { ...b, saving: true });
    try {
      await write(b.content, b.original);
      this.set(key, { content: this.get(key)!.content, original: b.content, saving: false });
    } catch (error) {
      this.set(key, { ...this.get(key)!, saving: false });
      throw error;
    }
  }
}
export const editorBuffers = new EditorBuffers();
