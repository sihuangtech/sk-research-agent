import { ChevronRight, HardDrive, KeyRound, Plus, Search, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ProviderPreset } from '../../../../shared/providers';
import { type ProviderGroup, searchProviderGroups } from '../../../../shared/provider-catalog';
import { ProviderBrandMark } from './ProviderBrandMark';
import { billingLabel, type CatalogFilter } from './connectionState';

export default function ProviderLibrary({
  groups,
  brand,
  query,
  setQuery,
  filter,
  setFilter,
  onBrand,
  onSelect,
}: {
  groups: ProviderGroup[];
  brand?: ProviderGroup;
  query: string;
  setQuery: (value: string) => void;
  filter: CatalogFilter;
  setFilter: (filter: CatalogFilter) => void;
  onBrand: (id: string) => void;
  onSelect: (preset?: ProviderPreset) => void;
}) {
  const { t } = useTranslation('settings');
  if (brand)
    return (
      <section className="provider-library">
        <header className="settings-heading connection-heading">
          <span className="connection-mark">
            <ProviderBrandMark id={brand.id} size={28} />
          </span>
          <div>
            <h2>{brand.name}</h2>
            <p>{t('methodHint')}</p>
          </div>
        </header>
        {(['oauth', 'api_key', 'none'] as const).map((method) => {
          const choices = brand.presets.filter((p) => p.authMethod === method);
          if (!choices.length) return null;
          const Icon = method === 'oauth' ? UserRound : method === 'none' ? HardDrive : KeyRound;
          return (
            <section className="auth-method-group" key={method}>
              <h3>
                <Icon size={16} />
                {t(method === 'oauth' ? 'oauth' : method === 'none' ? 'local' : 'keySignIn')}
              </h3>
              <div className="auth-choice-list">
                {choices.map((p) => (
                  <button className="auth-choice" key={p.id} onClick={() => onSelect(p)}>
                    <span>
                      <strong>{p.id === 'chatgpt' ? t('continueChatGPT') : p.name}</strong>
                      <small>{t(billingLabel(p.id, p.billing))}</small>
                    </span>
                    <ChevronRight size={16} />
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </section>
    );
  const visible = searchProviderGroups(groups, query);
  return (
    <section className="provider-library">
      <header className="settings-heading">
        <h2>{t('add')}</h2>
        <p>{t('catalogHint')}</p>
      </header>
      <label className="provider-search">
        <Search size={16} />
        <input
          aria-label={t('search')}
          placeholder={t('search')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="catalog-filters" role="group" aria-label={t('allMethods')}>
        {(['allMethods', 'oauth', 'coding-plan', 'api', 'local'] as const).map((id) => (
          <button key={id} type="button" aria-pressed={id === filter} onClick={() => setFilter(id)}>
            {t(id === 'coding-plan' ? 'planKey' : id)}
          </button>
        ))}
      </div>
      <div className="provider-grid">
        {visible.map((g) => (
          <button
            key={g.id}
            className="provider-tile"
            onClick={() => {
              if (g.presets.length === 1) onSelect(g.presets[0]);
              else onBrand(g.id);
            }}
          >
            <span className="connection-mark">
              <ProviderBrandMark id={g.id} size={24} />
            </span>
            <strong>{g.name}</strong>
            <small>
              {[...new Set(g.presets.map((p) => t(billingLabel(p.id, p.billing))))].join(' · ')}
            </small>
            <ChevronRight size={15} />
          </button>
        ))}
      </div>
      {!visible.length && <p className="muted">{t('noMatches')}</p>}
      {(filter === 'allMethods' || filter === 'api') && (
        <button className="settings-custom" onClick={() => onSelect()}>
          <Plus size={15} />
          {t('custom')}
        </button>
      )}
    </section>
  );
}
