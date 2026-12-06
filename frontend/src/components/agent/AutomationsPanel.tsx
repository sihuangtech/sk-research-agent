import { useTranslation } from 'react-i18next';
import { request } from '../../api';
import { formatDate } from '../../i18n';

import { useWorkbench } from '../../state/WorkbenchContext';

export default function AutomationsPanel({ onOpenResults }: { onOpenResults?: () => void } = {}) {
  const { t } = useTranslation();
  const { t: partner } = useTranslation('partner');
  const { t: settings } = useTranslation('settings');

  const { data, projectId, setSessionId, providerId, project, act } = useWorkbench();
  // 与服务端相同：定时任务不能消耗交互订阅额度。禁用创建，不影响查看或暂停已有任务。
  const billing = data.providers.find((p) => p.id === providerId)?.billing;
  const interactiveOnly = billing === 'subscription' || billing === 'coding-plan';
  return (
    <section className="panel-content">
      <h2>{t('automationsTitle')}</h2>
      <p className="muted">{t('automationsDescription')}</p>
      {interactiveOnly && <p className="settings-empty">{settings('interactiveOnly')}</p>}
      <div className="record brief-card">
        <strong>{partner('briefTitle')}</strong>
        <p>{partner('briefDescription')}</p>
        {data.automations.some((a) => a.projectId === projectId && a.profile === 'review') ? (
          <small>{partner('briefEnabled')}</small>
        ) : (
          <button
            className="primary"
            disabled={!project || !providerId || interactiveOnly}
            onClick={() =>
              void act(() => request(`/projects/${projectId}/brief`, 'POST', { providerId }))
            }
          >
            {partner('briefEnable')}
          </button>
        )}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const form = e.currentTarget;
          void act(async () => {
            await request('/automations', 'POST', {
              projectId,
              providerId,
              name: f.get('name'),
              prompt: f.get('prompt'),
              intervalMinutes: Number(f.get('interval')),
            });
            form.reset();
          });
        }}
      >
        <input name="name" aria-label={t('taskName')} placeholder={t('taskName')} required />
        <textarea
          name="prompt"
          aria-label={t('automationPrompt')}
          placeholder={t('automationPlaceholder')}
          required
        />
        <label>
          {t('interval')}
          <input type="number" name="interval" min={5} max={525600} defaultValue={1440} required />
        </label>
        <button className="primary" disabled={!project || !providerId || interactiveOnly}>
          {t('createAutomation')}
        </button>
      </form>
      {data.automations
        .filter((a) => a.projectId === projectId)
        .map((a) => (
          <div className="record" key={a.id}>
            <strong>{a.name}</strong>
            <p>{a.prompt}</p>
            <small>
              {a.enabled ? t('nextRun', { date: formatDate(a.nextRunAt) }) : t('paused')}
            </small>
            <div className="record-actions">
              <button
                onClick={() =>
                  void act(() => request(`/automations/${a.id}`, 'PATCH', { enabled: !a.enabled }))
                }
              >
                {a.enabled ? t('pause') : t('enable')}
              </button>
              {a.lastSessionId && (
                <button
                  onClick={() => {
                    setSessionId(a.lastSessionId!);
                    onOpenResults?.();
                  }}
                >
                  {t('viewResults')}
                </button>
              )}
              <button onClick={() => void act(() => request(`/automations/${a.id}`, 'DELETE'))}>
                {t('delete')}
              </button>
            </div>
          </div>
        ))}
    </section>
  );
}
