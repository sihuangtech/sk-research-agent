import {
  GlobalWorkerOptions,
  getDocument,
  TextLayer,
  type PDFDocumentProxy,
} from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { validPage } from '../../state/reader';
import { choices } from '../../state/workbenchPreferences';
import { useDeskPreference } from '../../hooks/useDeskPreference';
import '../../styles/reading-sheet.css';

GlobalWorkerOptions.workerSrc = workerUrl;
interface Props {
  url: string;
  page: number;
  onPage: (page: number) => void;
  onDiscuss: (quote: string) => void;
  onRecord: (quote: string, page: number) => void;
}
export default function PdfViewer({ url, page, onPage, onDiscuss, onRecord }: Props) {
  const { t } = useTranslation();
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const preferredZoom = useDeskPreference('pdfScale');
  // 手动缩放仅覆盖当前打开的文档；切换文档会重新挂载，继续遵循全局阅读偏好。
  const [documentZoom, setZoom] = useState<string>();
  const zoom = documentZoom ?? preferredZoom;
  const [error, setError] = useState('');
  const [selection, setSelection] = useState<{ page: number; text: string }>();
  const [width, setWidth] = useState(0);
  const scroll = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    const loading = getDocument({
      url,
      cMapUrl: '/pdfjs/cmaps/',
      cMapPacked: true,
      standardFontDataUrl: '/pdfjs/standard_fonts/',
      wasmUrl: '/pdfjs/wasm/',
    });
    void loading.promise
      .then((doc) => {
        if (active) setPdf(doc);
      })
      .catch((e) => {
        if (active) setError(String(e));
      });
    return () => {
      active = false;
      void loading.destroy().catch(() => {});
    };
  }, [url]);
  useEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const fitWidth = zoom === 'fit' ? width : 0;
  const resolved = validPage(page, pdf?.numPages);
  useEffect(() => {
    if (pdf && resolved !== page) onPage(resolved);
  }, [pdf, resolved, page, onPage]);
  useEffect(() => {
    if (!pdf || (zoom === 'fit' && !fitWidth)) return;
    let active = true;
    let rendering:
      | ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']>
      | undefined;
    let layer: TextLayer | undefined;
    setError('');
    setSelection(undefined);
    const container = text.current;
    const paper = sheet.current;
    const target = canvas.current;
    if (!container || !paper || !target) return;
    void pdf
      .getPage(resolved)
      .then(async (p) => {
        if (!active) return;
        const base = p.getViewport({ scale: 1 });
        const scale = zoom === 'fit' ? fitWidth / base.width : Number(zoom);
        const viewport = p.getViewport({ scale });
        // Stay below platform canvas texture limits for poster pages and HiDPI displays.
        const ratio = Math.min(
          devicePixelRatio,
          8192 / Math.max(viewport.width, viewport.height),
          Math.sqrt(12_000_000 / (viewport.width * viewport.height)),
        );
        paper.style.width = `${viewport.width}px`;
        paper.style.height = `${viewport.height}px`;
        container.style.setProperty('--total-scale-factor', String(scale * p.userUnit));
        target.width = Math.max(1, Math.round(viewport.width * ratio));
        target.height = Math.max(1, Math.round(viewport.height * ratio));
        rendering = p.render({ canvas: target, viewport, transform: [ratio, 0, 0, ratio, 0, 0] });
        // A PDF with a broken/absent text layer must remain readable as an image.
        layer = new TextLayer({ container, viewport, textContentSource: p.streamTextContent() });
        await Promise.all([rendering.promise, layer.render().catch(() => {})]);
      })
      .catch((e) => {
        if (active) setError(String(e));
      });
    return () => {
      active = false;
      rendering?.cancel();
      layer?.cancel();
      container.replaceChildren();
    };
  }, [pdf, resolved, zoom, fitWidth]);
  useEffect(() => {
    scroll.current?.scrollTo(0, 0);
  }, [resolved]);
  function capture() {
    const s = window.getSelection();
    const value =
      s &&
      !s.isCollapsed &&
      text.current?.contains(s.anchorNode) &&
      text.current.contains(s.focusNode)
        ? s.toString().trim()
        : '';
    setSelection(value ? { page: resolved, text: value } : undefined);
  }
  const quote = selection?.page === resolved ? selection.text : '';
  return (
    <div className="pdf-viewer">
      <div className="pdf-toolbar">
        <button disabled={!pdf || resolved <= 1} onClick={() => onPage(resolved - 1)}>
          {t('previousPage')}
        </button>
        <span>
          {resolved} / {pdf?.numPages || '…'}
        </span>
        <button disabled={!pdf || resolved >= pdf.numPages} onClick={() => onPage(resolved + 1)}>
          {t('nextPage')}
        </button>
        <select aria-label={t('pdfZoom')} value={zoom} onChange={(e) => setZoom(e.target.value)}>
          <option value="fit">{t('pdfFitWidth')}</option>
          {choices.pdfScale
            .filter((v) => v !== 'fit')
            .map((v) => (
              <option key={v} value={v}>
                {Number(v) * 100}%
              </option>
            ))}
        </select>
        {quote && (
          <>
            <button
              className="pdf-discuss"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onDiscuss(quote)}
            >
              {t('discussSource')}
            </button>
            <button
              className="pdf-discuss"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onRecord(quote, resolved)}
            >
              {t('recordSelection')}
            </button>
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="pdf-canvas" ref={scroll}>
        <div className="reader-sheet" ref={sheet} onPointerUp={capture} onKeyUp={capture}>
          <canvas ref={canvas} />
          <div className="reader-text" ref={text} />
        </div>
      </div>
    </div>
  );
}
