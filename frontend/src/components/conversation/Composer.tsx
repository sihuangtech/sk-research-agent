import { ArrowUp, Quote, Square, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { request } from '../../api';
import { useDeskPreference } from '../../hooks/useDeskPreference';
import { shouldSubmitTask } from '../../state/workbenchPreferences';

import { useWorkbench } from '../../state/WorkbenchContext';
import { sourceLabel } from '../../state/chatDrafts';

export default function Composer() {
  const { t } = useTranslation();
  const sendKeys = useDeskPreference('sendKeys');

  const {
    data,
    projectId,
    sessionId,
    snapshot,
    providerId,
    setProviderId,
    text,
    setText,
    sources,
    removeSource,
    mode,
    setMode,
    online,
    sending,
    project,
    running,
    act,
    send,
  } = useWorkbench();
  const canSend = Boolean(text.trim() && projectId && providerId && !sending && online);
  return (
    <>
      <form className="composer" onSubmit={(e) => void send(e)}>
        {sources.length > 0 && (
          <ul className="composer-sources" aria-label={t('researchSources')}>
            {sources.map((source, index) => (
              <li key={JSON.stringify(source)}>
                <Quote size={13} aria-hidden="true" />
                <details>
                  <summary>{sourceLabel(source)}</summary>
                  <p>{source.quote || source.path}</p>
                </details>
                <button
                  type="button"
                  title={t('removeDraftSource', { source: sourceLabel(source) })}
                  aria-label={t('removeDraftSource', { source: sourceLabel(source) })}
                  onClick={() => removeSource(index)}
                >
                  <X size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <textarea
          aria-label={t('task')}
          placeholder={project ? t('taskPlaceholder') : t('openProjectFirst')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (canSend && shouldSubmitTask(sendKeys, e.nativeEvent)) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <div className="composer-toolbar">
          <select
            aria-label={t('modelConfig')}
            value={snapshot?.conversation.providerId || providerId}
            disabled={Boolean(sessionId)}
            onChange={(e) => setProviderId(e.target.value)}
          >
            <option value="">{t('selectModel')}</option>
            {data.providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {p.model}
              </option>
            ))}
          </select>
          <span className="composer-space" />
          {running && (
            <>
              <select
                aria-label={t('sendMode')}
                value={mode}
                onChange={(e) => setMode(e.target.value as typeof mode)}
              >
                <option value="steer">{t('steer')}</option>
                <option value="followUp">{t('followUp')}</option>
              </select>
              <button
                type="button"
                className="icon-button"
                aria-label={t('stop')}
                onClick={() => void act(() => request(`/sessions/${sessionId}/abort`, 'POST'))}
              >
                <Square size={15} />
              </button>
            </>
          )}
          <button className="send-button" aria-label={t('send')} type="submit" disabled={!canSend}>
            <ArrowUp size={19} />
          </button>
        </div>
      </form>
      <footer className="composer-caption">
        {online || !text.trim() ? t('executionNotice') : <span role="status">{t('connecting')}</span>}
        <span>
          {sendKeys === 'modified' ? t('sendShortcut') : t('enterSends', { ns: 'settings' })}
        </span>
      </footer>
    </>
  );
}
