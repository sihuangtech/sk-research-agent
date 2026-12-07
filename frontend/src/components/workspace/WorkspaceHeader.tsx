import { ChevronRight, Menu, PanelsTopLeft, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { macos } from '../../desktop/platform';
import { useWorkbench } from '../../state/WorkbenchContext';

export function WorkspaceLocation({ onNavigation }: { onNavigation?: () => void }) {
  const { t } = useTranslation();
  const { project } = useWorkbench();
  return (
    <div className="workspace-location">
      {onNavigation && (
        <button
          className="icon-button mobile-navigation"
          onClick={onNavigation}
          aria-label={t('projectNavigation')}
          title={t('projectNavigation')}
        >
          <Menu size={17} />
        </button>
      )}
      <span className="muted">{t('workspace')}</span>
      <ChevronRight size={14} />
      <strong>{project?.name || t('noProject')}</strong>
    </div>
  );
}

export function WorkspaceActions() {
  const { t } = useTranslation();
  const { refresh, materialOpen, setMaterialOpen } = useWorkbench();
  return (
    <div className="workspace-actions">
      <button
        id="open-materials"
        className="materials-toggle"
        aria-controls="materials"
        aria-expanded={materialOpen}
        title={t('workbenchMaterials')}
        onClick={() => setMaterialOpen(!materialOpen)}
      >
        <PanelsTopLeft size={16} />
        <span>{t('workbenchMaterials')}</span>
      </button>
      <button
        className="icon-button"
        title={t('refresh')}
        aria-label={t('refresh')}
        onClick={() => void refresh()}
      >
        <RefreshCw size={16} />
      </button>
    </div>
  );
}

export default function WorkspaceHeader({ onNavigation }: { onNavigation: () => void }) {
  return (
    <header className="workspace-header">
      <WorkspaceLocation onNavigation={macos ? undefined : onNavigation} />
      {/* 拖动仅命中空白区域；导航、资料和刷新按钮仍是普通的键盘可达控件。 */}
      {macos && <div className="workspace-drag" data-tauri-drag-region />}
      <WorkspaceActions />
    </header>
  );
}
