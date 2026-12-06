import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { request } from '../../api';
import { formatError } from '../../i18n';
import { desktop } from '../../desktop/platform';

type Access = { available: boolean; enabled: boolean };
const endpoint = '/desktop/file-manager';
export default function ComputerUsePreference() {
  const { t } = useTranslation('settings');
  const id = useId();
  const [access, setAccess] = useState<Access>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    if (!desktop) return;
    const controller = new AbortController();
    void request<Access>(endpoint, 'GET', undefined, controller.signal)
      .then((state) => {
        if (!controller.signal.aborted) setAccess(state);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e);
      });
    return () => controller.abort();
  }, []);
  const toggle = async () => {
    if (busy || !access?.available) return;
    setError(undefined);
    setBusy(true);
    try {
      // 权限由本机服务持久化。只有服务写入成功才显示为开启；浏览器预览没有这个能力。
      setAccess(await request<Access>(endpoint, 'PUT', { enabled: !access.enabled }));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="settings-row reading-preference" data-pref="computerUse">
      <div>
        <h3>
          <label htmlFor={id}>{t('computerUse')}</label>
        </h3>
        <p id={`${id}-hint`}>{t('computerUseHint')}</p>
        {(!desktop || access?.available === false) && <p>{t('computerUseUnavailable')}</p>}
        {Boolean(error) && <p role="alert">{formatError(error)}</p>}
      </div>
      <button
        id={id}
        type="button"
        className="preference-switch"
        role="switch"
        aria-checked={access?.enabled === true}
        aria-describedby={`${id}-hint`}
        disabled={busy || !access?.available}
        onClick={() => void toggle()}
      />
    </div>
  );
}
