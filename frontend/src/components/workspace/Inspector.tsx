import {
  ArrowLeft,
  BookOpen,
  Brain,
  Clock3,
  Folder,
  Maximize2,
  Minimize2,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWorkbench } from '../../state/WorkbenchContext';
import AutomationsPanel from '../agent/AutomationsPanel';
import FilePanel from '../reader/FilePanel';
import JobsPanel from '../agent/JobsPanel';
import MemoryPanel from '../agent/MemoryPanel';
import ResearchPanel from '../research/ResearchPanel';
import SafeguardsPanel from '../agent/SafeguardsPanel';

type Controls = { focused: boolean; onFocus: () => void; onClose: () => void };

export default function Inspector({ focused, onFocus, onClose }: Controls) {
  const { t } = useTranslation();
  const { t: partner } = useTranslation('partner');

  const {
    panel,
    setPanel,
    project,
    filesRevision,
    setError,
    requestedFile,
    requestedPage,
    fileRequestId,
    materialOpen,
    returnPanel,
    returnToSourcePanel,
  } = useWorkbench();
  // Keep visited panels in place. Following a citation should not discard a record search,
  // an open job, a note being edited, or the scroll position in either surface.
  const [visited, setVisited] = useState<ReadonlySet<typeof panel>>(() => new Set());
  useEffect(() => {
    if (materialOpen) setVisited((old) => (old.has(panel) ? old : new Set([...old, panel])));
  }, [panel, materialOpen]);
  const tabs = [
    ['files', Folder, t('files')],
    ['research', BookOpen, t('researchTab')],
    ['jobs', Terminal, t('jobs')],
    ['memory', Brain, t('memory')],
    ['automations', Clock3, t('automations')],
    ['safeguards', ShieldCheck, partner('tab')],
  ] as const;
  return (
    <aside
      className="inspector"
      id="materials"
      aria-label={t('workbenchMaterials')}
      hidden={!materialOpen}
    >
      <header className="materials-header">
        <strong>{t('workbenchMaterials')}</strong>
        <div className="materials-actions">
          {returnPanel && panel === 'files' && (
            <button className="source-back" onClick={returnToSourcePanel}>
              <ArrowLeft size={15} />
              {t(returnPanel === 'research' ? 'researchTab' : 'jobs')}
            </button>
          )}
          <button
            className="material-focus icon-button"
            onClick={onFocus}
            aria-pressed={focused}
            title={t('focusMaterials')}
            aria-label={t('focusMaterials')}
          >
            {focused ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
          <button
            className="material-close icon-button"
            onClick={onClose}
            title={t('returnToChat')}
            aria-label={t('returnToChat')}
          >
            <X size={17} />
            <span>{t('returnToChat')}</span>
          </button>
        </div>
      </header>
      <nav className="inspector-tabs" aria-label={t('workbenchMaterials')}>
        {tabs.map(([key, Icon, label]) => (
          <button
            className={panel === key ? 'active' : ''}
            aria-current={panel === key ? 'page' : undefined}
            onClick={() => setPanel(key)}
            key={key}
            title={label}
          >
            <Icon size={15} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      {tabs.map(
        ([key]) =>
          (visited.has(key) || (materialOpen && panel === key)) && (
            <div key={key} className="inspector-surface" hidden={panel !== key}>
              {key === 'files' && (
                <FilePanel
                  project={project}
                  revision={filesRevision}
                  onError={setError}
                  initialPath={requestedFile}
                  initialPage={requestedPage}
                  requestId={fileRequestId}
                />
              )}
              {key === 'research' && <ResearchPanel />}
              {key === 'jobs' && <JobsPanel />}
              {key === 'memory' && <MemoryPanel />}
              {key === 'automations' && <AutomationsPanel />}
              {key === 'safeguards' && <SafeguardsPanel />}
            </div>
          ),
      )}
    </aside>
  );
}
