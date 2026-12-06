import { useRef, useState } from 'react';
import { ChatDrafts, type DraftSource, addSource, draftKey } from '../state/chatDrafts';

export function useChatDraft(projectId: string, sessionId: string) {
  const cache = useRef(new ChatDrafts()).current;
  const [, refresh] = useState(0);
  const key = draftKey(projectId, sessionId);
  const draft = cache.get(key);
  const setText = (text: string) => {
    cache.put(key, { ...cache.get(key), text });
    refresh((n) => n + 1);
  };
  const attachSource = (source: DraftSource) => {
    cache.put(key, addSource(cache.get(key), source));
    refresh((n) => n + 1);
    window.dispatchEvent(new Event('second-moon-discuss-source'));
  };
  const removeSource = (index: number) => {
    const previous = cache.get(key);
    cache.put(key, { ...previous, sources: previous.sources.filter((_, i) => i !== index) });
    refresh((n) => n + 1);
  };
  const clearSent = () => {
    const cleared = cache.clearSent(key, draft);
    refresh((n) => n + 1);
    return cleared;
  };
  return { draft, setText, attachSource, removeSource, clearSent };
}
