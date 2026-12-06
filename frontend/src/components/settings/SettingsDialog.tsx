import { ChevronRight, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Provider } from '../../../../shared/contracts';
import { windows } from '../../desktop/platform';
import Connections from './Connections';
import SettingsContent from './SettingsContent';
import { useSettingsPages, type PageId, type Entry } from './useSettingsPages';
import '../../styles/settings-center.css';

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
  const pages = useSettingsPages();
  const [section, setSection] = useState<PageId>(about ? 'about' : 'general');
  const [query, setQuery] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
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
    const original = document.activeElement as HTMLElement | null;
    const el = dialog.current;
    // Windows 使用自绘标题栏，不可把整个窗口变成原生模态；仅冻结同级工作台并在关闭时恢复。
    const peers = windows
      ? Array.from(el?.parentElement?.children ?? []).filter(
          (peer): peer is HTMLElement => peer instanceof HTMLElement && peer !== el && !peer.inert,
        )
      : [];
    peers.forEach((peer) => {
      peer.inert = true;
    });
    if (windows) el?.show();
    else el?.showModal();
    el?.querySelector<HTMLButtonElement>('nav [aria-current="page"]')?.focus({
      preventScroll: true,
    });
    return () => {
      peers.forEach((peer) => {
        peer.inert = false;
      });
      el?.close();
      original?.focus({ preventScroll: true });
    };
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
    <dialog
      ref={dialog}
      className="settings-dialog settings-center"
      aria-labelledby="settings-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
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
      <aside className="settings-nav">
        <div className="settings-signature">
          <img src="/brand/app-icon.png?v=2" alt="" />
          <h2 id="settings-title">{t('title')}</h2>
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
      <div className="settings-main">
        <div className="settings-toolbar">
          <span>{term ? t('title') : active.group}</span>
          <ChevronRight size={13} />
          <strong>{term ? t('findSetting') : active.label}</strong>
          <button className="settings-close" onClick={onClose} aria-label={t('close')}>
            <X size={18} />
          </button>
        </div>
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
      </div>
    </dialog>
  );
}
