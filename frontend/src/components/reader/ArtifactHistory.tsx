import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ArtifactRun } from '../../../../shared/research';
import { request } from '../../api';
import { formatDate, formatError } from '../../i18n';
import { useWorkbench } from '../../state/WorkbenchContext';

export default function ArtifactHistory({ projectId, path }: { projectId: string; path: string }) {
  const { t } = useTranslation();
  const { researchRevision, setSessionId } = useWorkbench();
  const [open, setOpen] = useState(false);
  const [runs, setRuns] = useState<ArtifactRun[]>();
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setError(undefined);
    void request<ArtifactRun[]>(
      `/projects/${projectId}/artifact-runs?path=${encodeURIComponent(path)}`,
      'GET',
      undefined,
      controller.signal,
    )
      .then((next) => {
        if (!controller.signal.aborted) setRuns(next);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e);
      });
    return () => controller.abort();
  }, [projectId, path, open, researchRevision]);
  return (
    <details className="artifact-history" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t('artifactHistory')}</summary>
      {open &&
        (error ? (
          <p role="alert">{formatError(error)}</p>
        ) : !runs ? (
          <p>{t('researchLoading')}</p>
        ) : !runs.length ? (
          <p>{t('noArtifactRuns')}</p>
        ) : (
          <ul>
            {runs.map((run) => (
              <li key={run.id}>
                <small>
                  {formatDate(run.createdAt)} · {t(`research.execution.${run.phase}`)}
                </small>
                <code>{run.command || run.tool}</code>
                {run.sessionId && (
                  <button
                    onClick={() => {
                      setSessionId(run.sessionId!);
                      window.dispatchEvent(new Event('second-moon-discuss-source'));
                    }}
                  >
                    {t('researchOpenSession')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        ))}
    </details>
  );
}
