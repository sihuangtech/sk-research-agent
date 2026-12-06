import { ChevronDown, ChevronRight, FileText, Folder } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FileEntry, Project } from '../../../../shared/contracts';
import { request } from '../../api';
import { readingMemory, validPage } from '../../state/reader';
import { useWorkbench } from '../../state/WorkbenchContext';
import FileDocument from './FileDocument';

interface Props {
  project?: Project;
  revision: number;
  onError: (error: unknown) => void;
  initialPath?: string;
  initialPage?: number;
  requestId?: number;
}
const parent = (path: string) => path.replace(/[^/\\]+$/, '').replace(/[/\\]$/, '') || '.';

function ProjectFiles({
  project,
  revision,
  onError,
  initialPath,
  initialPage,
  requestId,
}: Props & { project: Project }) {
  const { t } = useTranslation();
  const { attachSource } = useWorkbench();
  const id = project.id;
  const [selected, setSelected] = useState(() => {
    const path = readingMemory.lastFile(id);
    return { path, page: readingMemory.page(id, path) };
  });
  const [directory, setDirectory] = useState(() => parent(selected.path));
  const [browsing, setBrowsing] = useState(!selected.path);
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const open = useCallback(
    (path: string, requestedPage?: number) => {
      const page =
        requestedPage === undefined ? readingMemory.page(id, path) : validPage(requestedPage);
      readingMemory.rememberFile(id, path);
      if (requestedPage !== undefined) readingMemory.rememberPage(id, path, page);
      setSelected({ path, page });
      setDirectory(parent(path));
      setBrowsing(false);
    },
    [id],
  );
  useEffect(() => {
    if (initialPath && readingMemory.consume(id, initialPath, initialPage, requestId))
      open(initialPath, initialPage);
  }, [id, initialPath, initialPage, requestId, open]);
  useEffect(() => {
    if (!browsing) return;
    const controller = new AbortController();
    setEntries([]);
    void request<FileEntry[]>(
      `/projects/${id}/files?path=${encodeURIComponent(directory)}`,
      'GET',
      undefined,
      controller.signal,
    )
      .then((items) => {
        if (!controller.signal.aborted) setEntries(items);
      })
      .catch((e) => {
        if (!controller.signal.aborted) onError(e);
      });
    return () => controller.abort();
  }, [id, browsing, directory, revision, onError]);
  const changePage = useCallback(
    (page: number) => {
      readingMemory.rememberPage(id, selected.path, page);
      setSelected((current) => (current.path === selected.path ? { ...current, page } : current));
    },
    [id, selected.path],
  );
  return (
    <section className="file-panel">
      <div className="panel-heading">
        <h2>
          <button
            type="button"
            disabled={!selected.path}
            aria-expanded={browsing}
            onClick={() => setBrowsing(!browsing)}
          >
            {browsing ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {t('projectFiles')}
          </button>
        </h2>
        <span>{t('local')}</span>
      </div>
      {browsing && (
        <>
          <div className="file-breadcrumb">
            <button onClick={() => setDirectory('.')}>{project.name}</button>
            {directory !== '.' && (
              <>
                <ChevronRight size={13} />
                <span>{directory}</span>
                <button onClick={() => setDirectory(parent(directory))}>{t('parentFolder')}</button>
              </>
            )}
          </div>
          <div className="file-list">
            {entries.map((entry) => (
              <button
                title={entry.path}
                key={entry.path}
                className={selected.path === entry.path ? 'active' : ''}
                onClick={() => (entry.directory ? setDirectory(entry.path) : open(entry.path))}
              >
                {entry.directory ? <Folder size={14} /> : <FileText size={14} />}
                <span>{entry.name}</span>
                {!entry.directory && (
                  <small>
                    {entry.size < 1024 ? `${entry.size} B` : `${Math.round(entry.size / 1024)} KB`}
                  </small>
                )}
              </button>
            ))}
          </div>
        </>
      )}
      {selected.path && (
        <FileDocument
          key={selected.path}
          projectId={id}
          path={selected.path}
          page={selected.page}
          onPage={changePage}
          onError={onError}
          onDiscuss={(quote) => attachSource({ path: selected.path, page: selected.page, quote })}
        />
      )}
    </section>
  );
}
export default function FilePanel(props: Props) {
  const { t } = useTranslation();
  return props.project ? (
    <ProjectFiles key={props.project.id} {...props} project={props.project} />
  ) : (
    <section className="file-panel">
      <p className="muted padded">{t('fileEmpty')}</p>
    </section>
  );
}
