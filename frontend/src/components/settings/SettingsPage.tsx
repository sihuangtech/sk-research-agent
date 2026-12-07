import { ArrowLeft, ChevronRight, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Provider } from '../../../../shared/contracts';
import { macos, windows } from '../../desktop/platform';
import Connections from './Connections';
import SettingsContent from './SettingsContent';
import { useSettingsPages, type PageId, type Entry } from './useSettingsPages';
import '../../styles/settings-center.css';

export default function SettingsPage({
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
  const pages = useSettingsPages();
  const [section, setSection] = useState<PageId>(about ? 'about' : 'general');
  const [query, setQuery] = useState('');
  const back = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const active = pages.find((p) => p.id === section)!;
  const term = query.trim().toLocaleLowerCase();
  const results: { page: (typeof pages)[number]; item: Entry }[] = term
    ? pages.flatMap((page) => {
        const items = page.items.filter((item) => item.label.toLocaleLowerCase().includes(term));
        return items.length
          ? items.map((item) => ({ page, item }))
          : page.label.toLocaleLowerCase().includes(term)
            ? [{ page, item: { label: page.label } }]
            : [];
      })
    : [];
  const navigate = () => {
    content.current?.scrollTo({ top: 0 });
    content.current?.focus({ preventScroll: true });
  };
  function go(id: PageId, anchor?: string) {
    setSection(id);
    setQuery('');
    // 等 React 挂载目标页再定位；只接受内建索引键，绝不把用户搜索文字拼进选择器。
    requestAnimationFrame(() => {
      const row = anchor && content.current?.querySelector<HTMLElement>(`[data-pref="${anchor}"]`);
      if (!row) {
        navigate();
        return;
      }
      row.scrollIntoView({ block: 'nearest' });
      (row.querySelector<HTMLElement>('button:not(:disabled),select,input') || row).focus({
        preventScroll: true,
      });
    });
  }
  useEffect(() => {
    (windows ? search.current : back.current)?.focus({ preventScroll: true });
  }, []);
  const intro =
    section === 'general'
      ? 'generalIntro'
      : section === 'conversation'
        ? 'conversationIntro'
        : section === 'reading'
          ? 'readingIntro'
          : section === 'privacy'
            ? 'privacyIntro'
            : null;
  return (
    <section
      className="settings-center"
      aria-label={t('title')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (query) {
            setQuery('');
            search.current?.focus();
          } else onClose();
        }
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
          e.preventDefault();
          search.current?.focus();
          search.current?.select();
        }
      }}
    >
      {!windows && (
        <div className="settings-return">
          <button
            ref={back}
            className="settings-return-button"
            title={t('backToWorkbench')}
            onClick={onClose}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>{t('backToWorkbench')}</span>
          </button>
          {macos && <div className="workspace-drag" data-tauri-drag-region />}
        </div>
      )}
      <aside className="settings-nav">
        <div className="settings-signature">
          <h2>{t('title')}</h2>
        </div>
        <label className="settings-find">
          <Search size={15} aria-hidden="true" />
          <input
            ref={search}
            type="search"
            value={query}
            aria-label={t('findSetting')}
            placeholder={t('findSetting')}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results[0])
                go(
                  results[0].page.id,
                  'anchor' in results[0].item ? results[0].item.anchor : undefined,
                );
            }}
          />
        </label>
        <nav aria-label={t('title')}>
          {pages.map((p, i) => (
            <div key={p.id}>
              {p.group !== pages[i - 1]?.group && <div className="nav-group-label">{p.group}</div>}
              <button
                className={section === p.id && !term ? 'active' : ''}
                aria-current={section === p.id && !term ? 'page' : undefined}
                onClick={() => go(p.id)}
              >
                <p.icon size={17} aria-hidden="true" />
                {p.label}
              </button>
            </div>
          ))}
        </nav>
        <select
          className="compact-page-picker"
          aria-label={t('title')}
          value={section}
          onChange={(e) => go(e.target.value as PageId)}
        >
          {Array.from(new Set(pages.map((p) => p.group))).map((group) => (
            <optgroup key={group} label={group}>
              {pages
                .filter((p) => p.group === group)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </aside>
      {!windows && (
        <header className="settings-toolbar">
          <span>{term ? t('title') : active.group}</span>
          <ChevronRight size={13} />
          <strong>{term ? t('findSetting') : active.label}</strong>
          {macos && <div className="workspace-drag" data-tauri-drag-region />}
        </header>
      )}
      <div className="settings-content" ref={content} tabIndex={-1}>
        {term ? (
          <section className="settings-results">
            <h2>{t('findSetting')}</h2>
            {results.length === 0 && <p role="status">{t('noSettings')}</p>}
            {results.map(({ page, item }) => (
              <button
                key={page.id + item.label}
                onClick={() => go(page.id, 'anchor' in item ? item.anchor : undefined)}
              >
                <page.icon size={16} />
                <span>
                  {item.label}
                  <small>{page.label}</small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
          </section>
        ) : null}
        {/* 搜索是临时覆盖层：清空查询后，未保存的连接表单和当前目录位置仍在。 */}
        <div hidden={Boolean(term)}>
          {section === 'connections' ? (
            <Connections providers={providers} onSaved={onSaved} onNavigate={navigate} />
          ) : (
            <>
              <header className="settings-heading">
                <h2>{active.label}</h2>
                {intro && <p>{t(intro)}</p>}
              </header>
              <SettingsContent page={section} onClose={onClose} />
            </>
          )}
        </div>
      </div>
    </section>
  );
}
