import { useCallback, useRef, useState } from 'react';
import type { Conversation } from '../../../shared/contracts';
import {
  type Desk,
  type DeskPanel,
  emptyDesk,
  rememberDesk,
  restoreDesk,
} from '../state/deskNavigation';

export function useProjectDesk(sessions: Conversation[]) {
  const [desk, setDesk] = useState<Desk>(emptyDesk);
  const selection = useRef(desk);
  const sequence = useRef(0);
  const change = useCallback((next: Desk) => {
    selection.current = next;
    rememberDesk(next);
    setDesk(next);
  }, []);
  const update = useCallback(
    (patch: Partial<Desk>) => change({ ...selection.current, ...patch }),
    [change],
  );
  const setProjectId = (id: string) => {
    if (selection.current.projectId !== id) change(restoreDesk(id, sessions));
  };
  const setSessionId = useCallback(
    (sessionId: string, expectedProject?: string) => {
      if (expectedProject === undefined || selection.current.projectId === expectedProject)
        update({ sessionId });
    },
    [update],
  );
  const setMaterialOpen = useCallback(
    (materialOpen: boolean) => update({ materialOpen }),
    [update],
  );
  const setPanel = useCallback(
    (panel: DeskPanel) => update({ panel, materialOpen: true, returnPanel: null }),
    [update],
  );
  const openFile = (path: string, page?: number) => {
    const previous = selection.current;
    const origin =
      previous.panel === 'research' || previous.panel === 'jobs'
        ? previous.panel
        : previous.returnPanel;
    update({
      requestedFile: path,
      requestedPage: page,
      fileRequestId: ++sequence.current,
      panel: 'files',
      materialOpen: true,
      returnPanel: origin,
    });
  };
  const returnToSourcePanel = () => {
    if (selection.current.returnPanel) setPanel(selection.current.returnPanel);
  };
  return {
    ...desk,
    selection,
    setProjectId,
    setSessionId,
    setPanel,
    setMaterialOpen,
    openFile,
    returnToSourcePanel,
  };
}
