import { Activity, Check, Circle, CircleAlert, PencilLine, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Provider } from '../../../../shared/contracts';
import type { ProviderPreset } from '../../../../shared/providers';
import { formatError } from '../../i18n';
import { defaultConnectionKey, preferredConnection } from '../../preferences';
import { ProviderBrandMark } from './ProviderBrandMark';
import { billingLabel, canTestConnection, missingCredentials } from './connectionState';
import type { ConnectionChecks } from './useConnectionChecks';

export function ConnectionCheckStatus({
  provider,
  checks,
}: {
  provider: Provider;
  checks: ConnectionChecks;
}) {
  const { t } = useTranslation('settings');
  const status = checks.current(provider);
  const Icon =
    status?.status === 'passed' ? Check : status?.status === 'failed' ? CircleAlert : Circle;
  return (
    <span className={`ledger-check ${status?.status || ''}`} role="status">
      <Icon size={13} aria-hidden="true" />
      {status?.status === 'passed'
        ? t('testSuccess', { latency: status.latency })
        : status?.status === 'failed'
          ? `${t('testFailed')}: ${formatError(status.error)}`
          : status?.status === 'testing'
            ? t('testing')
            : missingCredentials(provider)
              ? t('credentialMissing')
              : !provider.model
                ? t('chooseModel')
                : t('notTested')}
    </span>
  );
}

export default function ConnectionLedger({
  providers,
  presets,
  onEdit,
  onAdd,
  checks,
}: {
  providers: Provider[];
  presets: ProviderPreset[];
  onEdit: (p: Provider) => void;
  onAdd: () => void;
  checks: ConnectionChecks;
}) {
  const { t } = useTranslation('settings');
  const [defaultId, setDefaultId] = useState(preferredConnection);
  return (
    <>
      <header className="settings-heading">
        <h2>{t('connections')}</h2>
        <p>{t('ledgerIntro')}</p>
      </header>
      {providers.length > 0 && (
        <div className="settings-row ledger-default">
          <div>
            <h3>{t('defaultConnection')}</h3>
            <p>{t('defaultHint')}</p>
          </div>
          <select
            value={providers.some((p) => p.id === defaultId) ? defaultId : ''}
            aria-label={t('defaultConnection')}
            onChange={(e) => {
              const id = e.target.value;
              localStorage.setItem(defaultConnectionKey, id);
              setDefaultId(id);
              window.dispatchEvent(new Event('second-moon-preferences'));
            }}
          >
            <option value="">{t('lastSelected')}</option>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="settings-section-title ledger-heading">
        <h3>
          {t('yourConnections')} <span>{providers.length}</span>
        </h3>
        <button type="button" className="primary" onClick={onAdd}>
          <Plus size={15} />
          {t('add')}
        </button>
      </div>
      {providers.length === 0 ? (
        <p className="ledger-empty">{t('empty')}</p>
      ) : (
        <>
          <ul className="connection-ledger">
            {providers.map((p) => {
              const preset = presets.find((s) => s.id === p.presetId);
              const auth = p.authMethod || preset?.authMethod;
              const billing = p.billing || preset?.billing || 'api';
              return (
                <li key={p.id}>
                  <span className="connection-mark">
                    <ProviderBrandMark id={p.presetId} size={25} />
                  </span>
                  <div className="ledger-entry">
                    <div className="ledger-name">
                      <strong>{p.name}</strong>
                      {p.id === defaultId && (
                        <span className="ledger-default-tag">{t('defaultConnection')}</span>
                      )}
                    </div>
                    <span className="ledger-source">
                      {preset?.name || t('custom')} ·{' '}
                      {auth !== 'none' && `${t(auth === 'oauth' ? 'oauth' : 'apiKey')} · `}
                      {t(billingLabel(p.presetId, billing))}
                    </span>
                    <dl className="ledger-facts">
                      {p.accountLabel && (
                        <>
                          <dt>{t('account')}</dt>
                          <dd>{p.accountLabel}</dd>
                        </>
                      )}
                      <dt>{t('model')}</dt>
                      <dd>{p.model || t('chooseModel')}</dd>
                    </dl>
                    <ConnectionCheckStatus provider={p} checks={checks} />
                  </div>
                  <div className="ledger-actions">
                    <button onClick={() => onEdit(p)}>
                      <PencilLine size={14} />
                      {t('editConnection')}
                    </button>
                    <button
                      aria-describedby="ledger-test-hint"
                      disabled={!canTestConnection(p) || checks.current(p)?.status === 'testing'}
                      onClick={() => void checks.test(p)}
                    >
                      <Activity size={14} />
                      {t('test')}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="ledger-test-hint" id="ledger-test-hint">
            {t('testHint')}
          </p>
        </>
      )}
      <p className="settings-footnote">{t('billingBoundary')}</p>
    </>
  );
}
