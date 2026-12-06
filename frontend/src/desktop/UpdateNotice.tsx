import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { request } from '../api';
import { desktop } from './platform';

export function checkUpdates() {
  window.dispatchEvent(new Event('desktop-check'));
}
type Status = 'idle' | 'Checking' | 'Current' | 'Failed' | 'Available';
export default function UpdateNotice() {
  const { t } = useTranslation('service');
  const [status, setStatus] = useState<Status>('idle');
  const [version, setVersion] = useState('');
  useEffect(() => {
    if (!desktop) return;
    let active = true,
      running = false,
      manual = false;
    let dismiss: ReturnType<typeof setTimeout>;
    const check = async (explicit: boolean) => {
      if (explicit) {
        clearTimeout(dismiss);
        manual = true;
        setStatus('Checking');
      }
      if (running) return;
      running = true;
      try {
        const result = await request<{ version: string | null }>('/desktop/update');
        if (!active) return;
        if (result.version) {
          setVersion(result.version);
          setStatus('Available');
        } else if (manual) {
          setStatus('Current');
          dismiss = setTimeout(() => setStatus('idle'), 3500);
        } else setStatus('idle');
      } catch {
        if (active && manual) setStatus('Failed');
      } finally {
        running = false;
        manual = false;
      }
    };
    const userCheck = () => void check(true);
    const initial = setTimeout(() => void check(false), 500);
    const periodic = setInterval(() => void check(false), 24 * 60 * 60 * 1000);
    window.addEventListener('desktop-check', userCheck);
    return () => {
      active = false;
      clearTimeout(initial);
      clearTimeout(dismiss);
      clearInterval(periodic);
      window.removeEventListener('desktop-check', userCheck);
    };
  }, []);
  if (status === 'idle') return null;
  return (
    <section className="update-notice" role="status" aria-live="polite">
      <span>
        {t(`desk${status}`)} {status === 'Available' && version}
      </span>
      {status === 'Failed' && <button onClick={checkUpdates}>{t('deskRetry')}</button>}
      {status === 'Available' && (
        <button
          onClick={() =>
            void request('/desktop/release-page', 'POST').catch(() => setStatus('Failed'))
          }
        >
          {t('deskDownload')}
        </button>
      )}
    </section>
  );
}
