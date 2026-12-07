import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SandboxState } from '../../../../shared/partner';
import { request } from '../../api';
import { useWorkbench } from '../../state/WorkbenchContext';

const modeNames = { seatbelt: 'macOS Seatbelt', bwrap: 'bubblewrap' } as const;

/** Whether agent shell commands run in the operating system's sandbox. */
export default function SandboxSetting() {
  const { t } = useTranslation('partner');
  const { setError } = useWorkbench();
  const [state, setState] = useState<SandboxState | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void request<SandboxState>('/sandbox', 'GET', undefined, controller.signal)
      .then(setState)
      .catch((error) => {
        if (!controller.signal.aborted) setError(error);
      });
    return () => controller.abort();
  }, [setError]);
  if (!state) return null;
  const change = (enabled: boolean) => {
    setSaving(true);
    void request<SandboxState>('/sandbox', 'PUT', { enabled })
      .then(setState)
      .catch(setError)
      .finally(() => setSaving(false));
  };
  return (
    <>
      <h3>{t('sandboxTitle')}</h3>
      {state.mode ? (
        <>
          <label className="checkbox-label sandbox-toggle">
            <input
              type="checkbox"
              checked={state.enabled}
              disabled={saving}
              onChange={(event) => change(event.target.checked)}
            />
            {t('sandboxToggle')}
          </label>
          <p className={state.enabled ? 'muted' : 'muted sandbox-off'}>
            {state.enabled
              ? t('sandboxHelp', { mode: modeNames[state.mode] })
              : t('sandboxOffHelp')}
          </p>
        </>
      ) : (
        <p className="muted">{t('sandboxUnavailableHelp')}</p>
      )}
    </>
  );
}
