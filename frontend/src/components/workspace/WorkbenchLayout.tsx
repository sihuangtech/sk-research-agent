import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWorkbench } from '../../state/WorkbenchContext';
import ConversationView from '../conversation/ConversationView';
import Inspector from './Inspector';
import ReadingDivider from '../reader/ReadingDivider';
import Sidebar from './Sidebar';

export default function WorkbenchLayout() {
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
  return (
    <>
      <div className="workbench-navigation" data-shown={navigation}>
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
          <ConversationView onNavigation={() => setNavigation(true)} />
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
