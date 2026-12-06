import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { ResearchEntry } from '../../../../shared/research';
import { request } from '../../api';
import { formatError } from '../../i18n';

export interface EvidenceSelection {
  projectId: string;
  sessionId: string | null;
  path: string;
  page: number;
  quote: string;
}
interface Props {
  source: EvidenceSelection;
  onCancel: () => void;
  onSaved: (entry: ResearchEntry) => void;
}
/** Independent of the notebook's editor: recording an excerpt never replaces a note in progress. */
export default function SelectionEvidenceDialog({ source, onCancel, onSaved }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [quote, setQuote] = useState(source.quote);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current || !quote.trim() || quote.length > 8000) return;
    const values = new FormData(e.currentTarget);
    submitting.current = true;
    setBusy(true);
    setError(undefined);
    try {
      // The service checks this excerpt against this page of the actual local PDF before saving.
      const entry = await request<ResearchEntry>(`/projects/${source.projectId}/research`, 'POST', {
        kind: 'evidence',
        status: 'open',
        sessionId: source.sessionId,
        title: String(values.get('title') ?? '').trim(),
        content: String(values.get('content') ?? '').trim(),
        sources: [{ role: 'source', path: source.path, page: source.page, quote: quote.trim() }],
      });
      onSaved(entry);
    } catch (e) {
      setError(e);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="modal selection-evidence"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!submitting.current) onCancel();
      }}
    >
      <h2 id={titleId}>{t('recordSelection')}</h2>
      <p className="evidence-origin">
        <bdi>{source.path}</bdi> — {t('researchSourcePage')} {source.page}
      </p>
      <form onSubmit={(e) => void save(e)}>
        <label>
          {t('researchEntryTitle')}
          <input name="title" required maxLength={200} autoFocus />
        </label>
        <label>
          {t('researchContent')}
          <textarea name="content" required maxLength={12000} rows={3} />
        </label>
        <label>
          {t('researchQuote')}
          <textarea
            name="quote"
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            required
            rows={3}
          />
        </label>
        {quote.length > 8000 && <small role="alert">{quote.length} / 8000</small>}
        {Boolean(error) && <p role="alert">{formatError(error)}</p>}
        <div className="record-actions">
          <button className="primary" disabled={busy || !quote.trim() || quote.length > 8000}>
            {t('save')}
          </button>
          <button type="button" onClick={onCancel} disabled={busy}>
            {t('researchCancel')}
          </button>
        </div>
      </form>
    </dialog>
  );
}
