export const panels = ['files', 'research', 'jobs', 'memory', 'automations', 'safeguards'] as const;
export type DeskPanel = (typeof panels)[number];
export type SourcePanel = Extract<DeskPanel, 'research' | 'jobs'>;
export interface Desk {
  projectId: string;
  sessionId: string;
  panel: DeskPanel;
  materialOpen: boolean;
  requestedFile: string;
  requestedPage?: number;
  fileRequestId: number;
  returnPanel: SourcePanel | null;
}
export const emptyDesk: Desk = {
  projectId: '',
  sessionId: '',
  panel: 'files',
  materialOpen: false,
  requestedFile: '',
  fileRequestId: 0,
  returnPanel: null,
};
const prefix = 'second-moon.desk.v1.';
export function lastProject(): string {
  try {
    return localStorage.getItem(prefix + 'active') || '';
  } catch {
    return '';
  }
}
/** Store navigation metadata only. A researcher's text and selected quotes stay in memory. */
export function rememberDesk(desk: Desk) {
  if (!desk.projectId) return;
  try {
    localStorage.setItem(prefix + 'active', desk.projectId);
    const { sessionId, panel, materialOpen } = desk;
    localStorage.setItem(
      prefix + 'project.' + desk.projectId,
      JSON.stringify({ sessionId, panel, materialOpen }),
    );
  } catch {
    /* Navigation also works when storage is unavailable. */
  }
}
export function restoreDesk(
  projectId: string,
  availableSessions: readonly { id: string; projectId: string }[],
): Desk {
  const result = { ...emptyDesk, projectId };
  try {
    const stored = JSON.parse(localStorage.getItem(prefix + 'project.' + projectId) || '{}');
    if (availableSessions.some((s) => s.projectId === projectId && s.id === stored.sessionId))
      result.sessionId = stored.sessionId;
    if (panels.includes(stored.panel)) result.panel = stored.panel;
    result.materialOpen = stored.materialOpen === true;
  } catch {
    /* Ignore stale or corrupt preferences. */
  }
  return result;
}
