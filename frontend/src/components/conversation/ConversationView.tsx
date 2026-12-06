import { ChevronRight, Menu, PanelsTopLeft, RefreshCw, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CSSProperties } from 'react';
import { useDeskPreference } from '../../hooks/useDeskPreference';
import { formatError } from '../../i18n';
import { useWorkbench } from '../../state/WorkbenchContext';
import Composer from './Composer';
import Messages from './Messages';
import Welcome from './Welcome';

export default function ConversationView({ onNavigation }: { onNavigation: () => void }) {
  const { t } = useTranslation();
  const chatSize = useDeskPreference('chatSize');

  const { sessionId, error, setError, refresh, project, materialOpen, setMaterialOpen } =
    useWorkbench();
  return (
    <main className="conversation">
      <header className="workspace-header">
        <div className="workspace-location">
          <button
            className="icon-button mobile-navigation"
            onClick={onNavigation}
            aria-label={t('projectNavigation')}
            title={t('projectNavigation')}
          >
            <Menu size={17} />
          </button>
          <span className="muted">{t('workspace')}</span>
          <ChevronRight size={14} />
          <strong>{project?.name || t('noProject')}</strong>
        </div>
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
      </header>
      {Boolean(error) && (
        <div role="alert" className="error-banner">
          {formatError(error)}
          <button aria-label={t('dismiss')} onClick={() => setError('')}>
            <X size={16} />
          </button>
        </div>
      )}
      <div
        className="chat-scroll"
        style={{ '--message-text-size': `${chatSize}px` } as CSSProperties}
      >
        {!sessionId && <Welcome />}
        <Messages />
      </div>
      <Composer />
    </main>
  );
}
