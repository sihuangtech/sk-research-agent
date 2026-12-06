import { CircleUserRound, Globe2, Info, ShieldCheck, X } from 'lucide-react';
import info from '../../../../package.json';
import { preference, setAppearance, type Appearance } from '../../desktop/appearance';
import { windows } from '../../desktop/platform';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Provider } from '../../../../shared/contracts';
import LanguageSwitcher from '../LanguageSwitcher';
import Connections from './Connections';
import { defaultConnectionKey, preferredConnection } from '../../preferences';

export default function SettingsDialog({
  about,
  providers,
  onClose,
  onSaved,
}: {
  about: boolean;
  providers: Provider[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation('settings');
  const { t: d } = useTranslation('service');
  const [theme, setTheme] = useState(preference);
  const [section, setSection] = useState<'connections' | 'general' | 'privacy' | 'about'>(
    about ? 'about' : 'connections',
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const navigate = () => {
    content.current?.scrollTo({ top: 0 });
    content.current?.focus({ preventScroll: true });
  };
  const [defaultId, setDefaultId] = useState(preferredConnection);
  useEffect(() => {
    const focus = document.activeElement as HTMLElement | null;
    const peers = windows
      ? Array.from(dialog.current?.parentElement?.children ?? []).filter(
          (el): el is HTMLElement =>
            el instanceof HTMLElement && el !== dialog.current && !el.inert,
        )
      : [];
    if (windows) {
      peers.forEach((el) => {
        el.inert = true;
      });
      dialog.current?.show();
      dialog.current?.querySelector<HTMLButtonElement>('nav button.active')?.focus();
    } else dialog.current?.showModal();
    return () => {
      peers.forEach((el) => {
        el.inert = false;
      });
      dialog.current?.close();
      focus?.focus();
    };
  }, []);
  const sections = [
    { id: 'general', label: t('general'), icon: Globe2 },
    { id: 'connections', label: t('connections'), icon: CircleUserRound },
    { id: 'privacy', label: t('privacy'), icon: ShieldCheck },
    { id: 'about', label: d('deskAbout'), icon: Info },
  ] as const;
  return (
    <dialog
      ref={dialog}
      className="settings-dialog"
      aria-labelledby="settings-title"
      onKeyDown={(event) => {
        if (windows && event.key === 'Escape') onClose();
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <aside className="settings-nav">
        <div className="settings-brand">
          <img src="/brand/app-icon.png?v=2" alt="" />
          <span>{t('workspaceSettings')}</span>
        </div>
        <h2 id="settings-title">{t('title')}</h2>
        <nav aria-label={t('title')}>
          {sections.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={section === id ? 'active' : ''}
              aria-current={section === id ? 'page' : undefined}
              onClick={() => {
                setSection(id);
                navigate();
              }}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        </nav>
        <div className="settings-nav-foot">
          <span className="settings-dot" />
          {t('localFirst')}
        </div>
      </aside>
      <button className="settings-close" onClick={onClose} aria-label={t('close')}>
        <X size={19} />
      </button>
      <div className="settings-content" ref={content} tabIndex={-1}>
        {section === 'connections' && (
          <Connections providers={providers} onSaved={onSaved} onNavigate={navigate} />
        )}
        {section === 'about' && (
          <header className="settings-heading">
            <img width={56} height={56} src="/brand/app-icon.png?v=2" alt="" />
            <h2>{d('windowTitle')}</h2>
            <p>{info.version} · GPL-3.0-only</p>
          </header>
        )}
        {section === 'general' && (
          <>
            <header className="settings-heading">
              <span className="eyebrow">{t('workspaceSettings')}</span>
              <h2>{t('general')}</h2>
              <p>{t('generalIntro')}</p>
            </header>
            <div className="settings-row">
              <div>
                <h3>{t('language')}</h3>
                <p>{t('languageHint')}</p>
              </div>
              <LanguageSwitcher />
            </div>
            <div className="settings-row">
              <div>
                <h3>{t('defaultConnection')}</h3>
                <p>{t('defaultHint')}</p>
              </div>
              <select
                value={defaultId}
                aria-label={t('defaultConnection')}
                onChange={(event) => {
                  setDefaultId(event.target.value);
                  localStorage.setItem(defaultConnectionKey, event.target.value);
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
            <div className="settings-row">
              <div>
                <h3>{t('appearance')}</h3>
              </div>
              <select
                aria-label={t('appearance')}
                value={theme}
                onChange={(e) => {
                  const next = e.target.value as Appearance;
                  setAppearance(next);
                  setTheme(next);
                }}
              >
                {(['Light', 'Dark', 'System'] as const).map((v) => (
                  <option key={v} value={v}>
                    {d(`desk${v}`)}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
        {section === 'privacy' && (
          <>
            <header className="settings-heading">
              <span className="eyebrow">{t('localFirst')}</span>
              <h2>{t('privacy')}</h2>
              <p>{t('privacyIntro')}</p>
            </header>
            {(
              [
                'credentialSafety',
                'networkBoundary',
                'executionBoundary',
                'billingBoundary',
              ] as const
            ).map((key) => (
              <div className="settings-policy" key={key}>
                <ShieldCheck size={18} />
                <p>{t(key)}</p>
              </div>
            ))}
          </>
        )}
      </div>
    </dialog>
  );
}
