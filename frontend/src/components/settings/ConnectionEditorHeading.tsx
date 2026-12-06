import { useTranslation } from 'react-i18next';
import type { Provider } from '../../../../shared/contracts';
import type { ProviderPreset } from '../../../../shared/providers';
import { ProviderBrandMark } from './ProviderBrandMark';
import ConnectionLinks from './ConnectionLinks';
import { billingLabel } from './connectionState';

export default function ConnectionEditorHeading({
  provider,
  preset,
  act,
}: {
  provider: Provider;
  preset?: ProviderPreset;
  act: (work: () => Promise<void>) => Promise<void>;
}) {
  const { t } = useTranslation('settings');
  const billing = preset?.billing || provider.billing || 'api';
  const auth = preset?.authMethod || provider.authMethod;
  return (
    <>
      <header className="settings-heading connection-heading">
        <span className="connection-mark">
          <ProviderBrandMark id={preset?.id || provider.presetId} size={32} />
        </span>
        <div>
          <h2>{preset?.name || t('custom')}</h2>
          <span className="ledger-source">
            {auth !== 'none' && `${t(auth === 'oauth' ? 'oauth' : 'apiKey')} — `}
            {t(billingLabel(provider.presetId || preset?.id, billing))}
          </span>
        </div>
      </header>
      <div className="connection-explainer">
        <p>
          {t(
            preset?.id === 'poe-plan'
              ? 'poeHint'
              : billing === 'subscription'
                ? 'subscriptionHint'
                : billing === 'coding-plan'
                  ? 'planHint'
                  : billing === 'local'
                    ? 'localHint'
                    : 'apiHint',
          )}
        </p>
        {preset?.interactiveOnly && <small>{t('interactiveOnly')}</small>}
        {preset?.id === 'opencode-go' && <small>{t('planOverage')}</small>}
        {preset && <ConnectionLinks preset={preset} act={act} />}
      </div>
    </>
  );
}
