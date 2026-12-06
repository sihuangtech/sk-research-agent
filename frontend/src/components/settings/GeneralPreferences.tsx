import { Check } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { preference, setAppearance } from '../../desktop/appearance';
import { deskPreferences, useDeskPreference } from '../../hooks/useDeskPreference';
import LanguageSwitcher from './LanguageSwitcher';

/** 标签、说明和开关共用同一个键；键盘和读屏用户操作的就是实际存储的选项。 */
function DeviceToggle({ name }: { name: 'desktopAlerts' }) {
  const { t } = useTranslation('settings');
  const checked = useDeskPreference(name) === 'on';
  return (
    <div className="settings-row" data-pref={name}>
      <div>
        <h3 id={name}>{t(name)}</h3>
        <p id={name + '-hint'}>{t('desktopAlertsHint')}</p>
      </div>
      <button
        type="button"
        role="switch"
        className="preference-switch"
        aria-checked={checked}
        aria-labelledby={name}
        aria-describedby={name + '-hint'}
        onClick={() => deskPreferences.write(name, checked ? 'off' : 'on')}
      />
    </div>
  );
}

export default function GeneralPreferences() {
  const { t } = useTranslation('settings');
  const { t: d } = useTranslation('service');
  const [theme, setTheme] = useState(preference);
  return (
    <>
      <div className="pref-group-label">{t('appearance')}</div>
      <div
        className="theme-options"
        data-pref="appearance"
        role="group"
        aria-label={t('appearance')}
      >
        {(['System', 'Light', 'Dark'] as const).map((item) => (
          <button
            type="button"
            key={item}
            data-mode={item}
            aria-pressed={theme === item}
            onClick={() => {
              setAppearance(item);
              setTheme(item);
            }}
          >
            <span className="theme-sample" aria-hidden="true">
              <i />
              <b />
              <em />
            </span>
            <span>
              {d(`desk${item}`)}
              {theme === item && <Check size={14} />}
            </span>
          </button>
        ))}
      </div>
      <div className="settings-row" data-pref="language">
        <div>
          <h3>{t('language')}</h3>
          <p>{t('languageHint')}</p>
        </div>
        <LanguageSwitcher />
      </div>
      <DeviceToggle name="desktopAlerts" />
    </>
  );
}
