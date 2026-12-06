export interface DraftSource {
  path: string;
  page?: number;
  quote?: string;
}
export interface ChatDraft {
  text: string;
  sources: readonly DraftSource[];
}
const blank: ChatDraft = { text: '', sources: [] };
export const draftKey = (projectId: string, sessionId: string) =>
  JSON.stringify([projectId, sessionId]);
export const sourceLabel = (source: DraftSource) =>
  source.path + (source.page ? ' · p. ' + source.page : '');
export const sameSource = (a: DraftSource, b: DraftSource) =>
  a.path === b.path && a.page === b.page && a.quote === b.quote;
export const addSource = (draft: ChatDraft, source: DraftSource): ChatDraft =>
  draft.sources.some((s) => sameSource(s, source))
    ? draft
    : { ...draft, sources: [...draft.sources, source] };
export function composeMessage(draft: ChatDraft) {
  return [
    draft.text,
    ...draft.sources.map((s) =>
      [
        sourceLabel(s),
        ...(s.quote || '')
          .split('\n')
          .filter(Boolean)
          .map((line) => '> ' + line),
      ].join('\n'),
    ),
  ].join('\n\n');
}
/** Intentionally not backed by disk: conversations can contain unpublished research. */
export class ChatDrafts {
  private entries = new Map<string, ChatDraft>();
  get(key: string) {
    return this.entries.get(key) ?? blank;
  }
  put(key: string, draft: ChatDraft) {
    if (draft.text || draft.sources.length) this.entries.set(key, draft);
    else this.entries.delete(key);
  }
  clearSent(key: string, sent: ChatDraft) {
    if (this.get(key) !== sent) return false;
    this.entries.delete(key);
    return true;
  }
}
