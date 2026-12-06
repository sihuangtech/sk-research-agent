import { ChevronRight } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Provider } from '../../../../shared/contracts';
import { groupProviderPresets } from '../../../../shared/provider-catalog';
import type { ProviderPreset } from '../../../../shared/providers';
import { request } from '../../api';
import { formatError } from '../../i18n';
import { defaultConnectionKey, preferredConnection } from '../../preferences';
import ConnectionEditor from './ConnectionEditor';
import ConnectionLedger from './ConnectionLedger';
import ProviderLibrary from './ProviderLibrary';
import { type CatalogFilter, filterCatalog } from './connectionState';
import { useConnectionChecks } from './useConnectionChecks';
import '../../styles/connection-ledger.css';

// 把“现有连接 → 编辑”与“添加 → 供应商 → 接入方式”分成两条路径。
// 搜索词及接入筛选留在父层，返回目录能恢复位置；凭据草稿仅存在编辑器内存中。
type Page =
  | { page: 'ledger' }
  | { page: 'catalog'; brand?: string }
  | { page: 'edit'; provider: Provider }
  | { page: 'create'; preset?: ProviderPreset; brand?: string };

export default function Connections({
  providers,
  onSaved,
  onNavigate,
}: {
  providers: Provider[];
  onSaved: () => Promise<void>;
  onNavigate: () => void;
}) {
  const { t } = useTranslation('settings');
  const [presets, setPresets] = useState<ProviderPreset[]>([]);
  const [page, setPage] = useState<Page>({ page: 'ledger' });
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CatalogFilter>('allMethods');
  const [error, setError] = useState<unknown>('');
  const checks = useConnectionChecks();
  useEffect(() => {
    let cancelled = false;
    void request<ProviderPreset[]>('/provider-presets')
      .then((items) => {
        if (!cancelled) setPresets(items);
      })
      .catch((e) => {
        if (!cancelled) setError(e);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const go = (next: Page) => {
    setPage(next);
    onNavigate();
  };
  const ledger = () => go({ page: 'ledger' });
  const catalog = () => go({ page: 'catalog' });
  const groups = filterCatalog(groupProviderPresets(presets), filter);
  const brand = 'brand' in page ? groups.find((g) => g.id === page.brand) : undefined;
  const provider =
    page.page === 'edit'
      ? providers.find((p) => p.id === page.provider.id) || page.provider
      : undefined;
  const preset =
    page.page === 'create' ? page.preset : presets.find((p) => p.id === provider?.presetId);
  const crumbs: { name: string; action?: () => void }[] = [
    { name: t('connections'), action: ledger },
  ];
  if (page.page === 'catalog' || page.page === 'create') {
    crumbs.push({ name: t('selectProvider'), action: catalog });
    if (brand)
      crumbs.push({ name: brand.name, action: () => go({ page: 'catalog', brand: brand.id }) });
  }
  if (page.page === 'create' || page.page === 'edit') {
    crumbs.push({ name: provider?.name || preset?.name || t('custom') });
  }
  return (
    <>
      {page.page !== 'ledger' && (
        <nav className="connection-crumbs" aria-label={t('connections')}>
          {crumbs.map((c, index) => (
            <Fragment key={index}>
              {index > 0 && <ChevronRight size={12} aria-hidden="true" />}
              {index === crumbs.length - 1 ? (
                <span aria-current="page">{c.name}</span>
              ) : (
                <button type="button" onClick={c.action}>
                  {c.name}
                </button>
              )}
            </Fragment>
          ))}
        </nav>
      )}
      {page.page === 'ledger' && (
        <ConnectionLedger
          providers={providers}
          presets={presets}
          checks={checks}
          onEdit={(p) => go({ page: 'edit', provider: p })}
          onAdd={() => {
            setQuery('');
            setFilter('allMethods');
            catalog();
          }}
        />
      )}
      {page.page === 'catalog' && (
        <ProviderLibrary
          groups={groups}
          brand={brand}
          query={query}
          setQuery={setQuery}
          filter={filter}
          setFilter={setFilter}
          onBrand={(id) => go({ page: 'catalog', brand: id })}
          onSelect={(choice) => go({ page: 'create', preset: choice, brand: brand?.id })}
        />
      )}
      {(page.page === 'edit' || page.page === 'create') && (
        <ConnectionEditor
          key={provider?.id || preset?.id || 'custom'}
          provider={provider}
          preset={preset}
          checks={checks}
          onSaved={onSaved}
          onRemoved={(id) => {
            checks.clear(id);
            if (preferredConnection() === id) {
              localStorage.removeItem(defaultConnectionKey);
              window.dispatchEvent(new Event('second-moon-preferences'));
            }
            ledger();
            void onSaved();
          }}
        />
      )}
      {Boolean(error) && (
        <p role="alert" className="settings-error">
          {formatError(error)}
        </p>
      )}
    </>
  );
}
