import { Folder, KeyRound, Network, Terminal, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import info from '../../../../package.json';
import { formatError } from '../../i18n';
import { useWorkbench } from '../../state/WorkbenchContext';
import AutomationsPanel from '../agent/AutomationsPanel';
import MemoryPanel from '../agent/MemoryPanel';
import SafeguardsPanel from '../agent/SafeguardsPanel';
import ComputerUsePreference from './ComputerUsePreference';
import GeneralPreferences from './GeneralPreferences';
import WorkbenchPreferenceRows from './WorkbenchPreferenceRows';
import type { PageId } from './useSettingsPages';

export default function SettingsContent({ page, onClose }: { page: PageId; onClose: () => void }) {
  const { t } = useTranslation('settings');
  const { t: a } = useTranslation();
  const { t: d } = useTranslation('service');
  const { project, error, chooseProject } = useWorkbench();
  if (page === 'general') return <GeneralPreferences />;
  if (page === 'conversation' || page === 'reading')
    return <WorkbenchPreferenceRows section={page} />;
  if (page === 'about')
    return (
      <div className="settings-about">
        <img src="/brand/app-icon.png?v=2" width="68" height="68" alt="" />
        <h3>{d('windowTitle')}</h3>
        <p className="about-subtitle">{a('agent')}</p>
        <p className="about-purpose">{t('aboutPurpose')}</p>
        <p className="about-evidence">{t('aboutEvidence')}</p>
        <dl>
          <dt>{t('versionLabel')}</dt>
          <dd>{info.version}</dd>
          <dt>{t('licenseLabel')}</dt>
          <dd>GPL-3.0-only</dd>
        </dl>
      </div>
    );
  if (page === 'privacy')
    return (
      <>
        <ComputerUsePreference />
        {(
          [
            [KeyRound, 'credentialLabel', 'credentialSafety'],
            [Network, 'networkLabel', 'networkBoundary'],
            [Terminal, 'executionLabel', 'executionBoundary'],
            [Wallet, 'billingLabel', 'billingBoundary'],
          ] as const
        ).map(([Icon, label, hint]) => (
          <div className="settings-policy" data-pref={label} tabIndex={-1} key={label}>
            <Icon size={18} aria-hidden="true" />
            <div>
              <h3>{t(label)}</h3>
              <p>{t(hint)}</p>
            </div>
          </div>
        ))}
      </>
    );
  // 三个项目分区使用与工作台相同的组件与后端。明确显示目录，避免把课题 A 的保护配置改在课题 B。
  if (!project)
    return (
      <div className="settings-project-empty">
        <Folder size={28} />
        <h3>{a('noProject')}</h3>
        <button
          className="primary"
          onClick={() => {
            onClose();
            void chooseProject();
          }}
        >
          {a('openLocalProject')}
        </button>
      </div>
    );
  return (
    <div className="settings-project" key={project.id}>
      <div className="settings-project-path">
        <Folder size={16} />
        <div>
          <strong>{project.name}</strong>
          <small>{project.path}</small>
        </div>
      </div>
      {Boolean(error) && (
        <p role="alert" className="settings-error">
          {formatError(error)}
        </p>
      )}
      {page === 'memory' && <MemoryPanel />}
      {page === 'safeguards' && <SafeguardsPanel />}
      {page === 'automations' && <AutomationsPanel onOpenResults={onClose} />}
    </div>
  );
}
