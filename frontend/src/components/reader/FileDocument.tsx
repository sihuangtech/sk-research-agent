import { Check, Download, Undo2 } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { fileBlob, request } from '../../api';
import { formatError } from '../../i18n';
import { editorBuffers, fileKey } from '../../state/reader';
import { useWorkbench } from '../../state/WorkbenchContext';
import ArtifactHistory from './ArtifactHistory';
import SelectionEvidenceDialog, { type EvidenceSelection } from './SelectionEvidenceDialog';

const ResearchEditor = lazy(() => import('./ResearchEditor'));
const PdfViewer = lazy(() => import('./PdfViewer'));

interface Props {
  projectId: string;
  path: string;
  page: number;
  onPage: (page: number) => void;
  onDiscuss: (quote: string) => void;
  onError: (error: unknown) => void;
}
export default function FileDocument({ projectId, path, page, onPage, onDiscuss, onError }: Props) {
  const { t } = useTranslation();
  const { t: partner } = useTranslation('partner');
  const { sessionId, refresh } = useWorkbench();
  const [evidence, setEvidence] = useState<EvidenceSelection>();
  const [saved, setSaved] = useState<{ id: string; title: string }>();
  const key = fileKey(projectId, path);
  const subscribe = useCallback((f: () => void) => editorBuffers.subscribe(key, f), [key]);
  const buffer = useSyncExternalStore(subscribe, () => editorBuffers.get(key));
  const [preview, setPreview] = useState('');
  const [error, setError] = useState<unknown>();
  const binary = /\.(pdf|png|jpe?g|webp)$/i.test(path);
  const isPdf = /\.pdf$/i.test(path);
  const url = `/projects/${projectId}/file`;
  const read = useCallback(
    (signal?: AbortSignal) =>
      request<{ content: string }>(
        `${url}?path=${encodeURIComponent(path)}`,
        'GET',
        undefined,
        signal,
      ),
    [url, path],
  );
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    (async () => {
      if (binary) {
        const blob = await fileBlob(projectId, path);
        if (!controller.signal.aborted) {
          objectUrl = URL.createObjectURL(blob);
          setPreview(objectUrl);
        }
      } else if (!editorBuffers.get(key)) {
        const result = await read(controller.signal);
        if (!controller.signal.aborted) editorBuffers.load(key, result.content);
      }
    })().catch((e) => {
      if (!controller.signal.aborted) setError(e);
    });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [key, binary, read, path, projectId]);
  const dirty = buffer && buffer.original !== buffer.content;
  return (
    <div className="file-editor">
      <div className="editor-toolbar">
        <span title={path}>
          {path.split(/[/\\]/).at(-1)}
          {dirty && t('unsaved')}
        </span>
        {preview && (
          <a href={preview} download={path.split(/[/\\]/).at(-1)} aria-label={t('download')}>
            <Download size={15} />
          </a>
        )}
        {dirty && (
          <button
            aria-label={t('discardDraft')}
            title={t('discardDraft')}
            disabled={buffer.saving}
            onClick={() => {
              if (window.confirm(t('discardChanges')))
                void read()
                  .then((r) => editorBuffers.discard(key, buffer, r.content))
                  .catch(onError);
            }}
          >
            <Undo2 size={14} />
          </button>
        )}
        {buffer && (
          <button
            aria-label={t('saveFile')}
            disabled={!dirty || buffer.saving}
            onClick={() =>
              void editorBuffers
                .save(key, (content, original) => request(url, 'PUT', { path, content, original }))
                .catch(onError)
            }
          >
            <Check size={14} />
            {t('save')}
          </button>
        )}
      </div>
      <ArtifactHistory projectId={projectId} path={path} />
      {Boolean(error) && (
        <p role="alert" className="padded">
          {formatError(error)}
        </p>
      )}
      <Suspense
        fallback={<p className="padded muted">{t(isPdf ? 'loadingPdf' : 'loadingEditor')}</p>}
      >
        {preview &&
          (isPdf ? (
            <PdfViewer
              url={preview}
              page={page}
              onPage={onPage}
              onDiscuss={onDiscuss}
              onRecord={(quote, selectedPage) =>
                setEvidence({
                  projectId,
                  sessionId: sessionId || null,
                  path,
                  page: selectedPage,
                  quote,
                })
              }
            />
          ) : (
            <img alt={path} src={preview} />
          ))}
        {buffer && (
          <ResearchEditor
            path={`${projectId}/${path}`}
            value={buffer.content}
            onChange={(value) => editorBuffers.edit(key, value)}
          />
        )}
      </Suspense>
      {saved && (
        <p className="evidence-receipt" role="status">
          {t('research.kind.evidence')} · {saved.title} ·{' '}
          {partner('recordId', { id: saved.id.slice(0, 8) })}
        </p>
      )}
      {evidence && (
        <SelectionEvidenceDialog
          source={evidence}
          onCancel={() => setEvidence(undefined)}
          onSaved={(record) => {
            setSaved({ id: record.id, title: record.title });
            setEvidence(undefined);
            void refresh();
          }}
        />
      )}
    </div>
  );
}
