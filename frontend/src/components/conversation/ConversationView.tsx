import { X } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useDeskPreference } from '../../hooks/useDeskPreference';
import { formatError } from '../../i18n';
import { useWorkbench } from '../../state/WorkbenchContext';
import Composer from './Composer';
import Messages from './Messages';
import Welcome from './Welcome';

export default function ConversationView({ header }: { header?: ReactNode }) {
  const { t } = useTranslation();
  const chatSize = useDeskPreference('chatSize');

  const { sessionId, error, setError } = useWorkbench();
  return (
    <main className="conversation">
      {header}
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
