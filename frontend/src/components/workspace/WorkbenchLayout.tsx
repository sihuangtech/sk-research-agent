import { PanelLeft, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWorkbench } from '../../state/WorkbenchContext';
import { macos, windows } from '../../desktop/platform';
import ConversationView from '../conversation/ConversationView';
import Inspector from './Inspector';
import ReadingDivider from '../reader/ReadingDivider';
import Sidebar from './Sidebar';
import WorkspaceHeader from './WorkspaceHeader';

export default function WorkbenchLayout({
  sidebarOpen,
  onToggleSidebar,
}: {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
}) {
  const { t } = useTranslation();
  const {
    projectId,
    sessionId,
    fileRequestId,
    materialOpen,
    setMaterialOpen,
    settings,
    addingProject,
  } = useWorkbench();
  const [readingProject, setReadingProject] = useState<string | null>(null);
  const [navigation, setNavigation] = useState(false);
  const desk = useRef<HTMLDivElement>(null);
  const focused = Boolean(projectId) && readingProject === projectId;

  useEffect(() => {
    setReadingProject(fileRequestId ? projectId : null);
  }, [projectId, fileRequestId]);
  useEffect(() => {
    setNavigation(false);
  }, [projectId, sessionId, settings, addingProject]);
  function closeMaterials() {
    setMaterialOpen(false);
    setReadingProject(null);
    requestAnimationFrame(() => document.getElementById('open-materials')?.focus());
  }
  useEffect(() => {
    const discuss = () => {
      setReadingProject(null);
      if (desk.current && desk.current.clientWidth <= 760) setMaterialOpen(false);
      requestAnimationFrame(() =>
        desk.current?.querySelector<HTMLTextAreaElement>('.composer textarea')?.focus(),
      );
    };
    window.addEventListener('second-moon-discuss-source', discuss);
    return () => window.removeEventListener('second-moon-discuss-source', discuss);
  }, [setMaterialOpen]);
  useEffect(() => {
    if (materialOpen && desk.current && desk.current.clientWidth <= 760) {
      desk.current.querySelector<HTMLButtonElement>('.material-close')?.focus();
    }
  }, [materialOpen, fileRequestId]);
  const header = <WorkspaceHeader onNavigation={() => setNavigation(true)} />;
  return (
    <>
      {macos && (
        <>
          <div className="mac-window-controls">
            <button
              type="button"
              className="icon-button mac-sidebar-toggle"
              aria-label={t('projectNavigation')}
              title={t('projectNavigation')}
              aria-controls="workbench-navigation"
              aria-expanded={sidebarOpen}
              onClick={onToggleSidebar}
            >
              <PanelLeft size={17} aria-hidden="true" />
            </button>
            <div className="mac-window-drag" data-tauri-drag-region />
          </div>
          {header}
        </>
      )}
      <div
        className="workbench-navigation"
        id="workbench-navigation"
        data-shown={navigation}
        hidden={(macos || windows) && !sidebarOpen}
      >
        <Sidebar />
        <button
          type="button"
          className="nav-close icon-button"
          aria-label={t('close')}
          onClick={() => setNavigation(false)}
        >
          <X size={16} />
        </button>
      </div>
      <div className="reading-desk" ref={desk}>
        <div className="desk-split" data-material={materialOpen} data-focus={focused}>
          {/* 桌面合并工具栏在阅读区之外：资料占满窄窗时，仍可切换两侧面板。 */}
          <ConversationView header={macos || windows ? undefined : header} />
          <ReadingDivider focused={focused} />
          <Inspector
            key={projectId}
            focused={focused}
            onFocus={() => setReadingProject(focused ? null : projectId)}
            onClose={closeMaterials}
          />
        </div>
      </div>
    </>
  );
}
