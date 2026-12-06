import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

const clamp = (value: number) => Math.max(30, Math.min(70, Math.round(value)));

/** Persist only geometry, never paths or research contents. The split must also work without storage. */
function preferred(key: string, fallback: number) {
  try {
    const raw = localStorage.getItem(key);
    return raw && Number.isFinite(Number(raw)) ? clamp(Number(raw)) : fallback;
  } catch {
    return fallback;
  }
}

export default function ReadingDivider({ focused }: { focused: boolean }) {
  const { t } = useTranslation();
  const divider = useRef<HTMLDivElement>(null);
  const activePointer = useRef<number | null>(null);
  const key = `second-moon.split.${focused ? 'reader' : 'discussion'}`;
  const fallback = focused ? 64 : 40;
  const current = useRef(fallback);

  function apply(value: number) {
    current.current = clamp(value);
    divider.current?.parentElement?.style.setProperty('--material-share', `${current.current}%`);
    divider.current?.setAttribute('aria-valuenow', String(current.current));
  }
  function save() {
    try {
      localStorage.setItem(key, String(current.current));
    } catch {
      // The current window still retains its chosen width.
    }
  }
  useEffect(() => {
    apply(preferred(key, fallback));
  }, [key, fallback]);
  function move(event: PointerEvent<HTMLDivElement>) {
    if (activePointer.current !== event.pointerId) return;
    const box = event.currentTarget.parentElement?.getBoundingClientRect();
    if (box?.width)
      apply((100 * (focused ? event.clientX - box.left : box.right - event.clientX)) / box.width);
  }
  function finish(event: PointerEvent<HTMLDivElement>) {
    if (activePointer.current !== event.pointerId) return;
    activePointer.current = null;
    event.currentTarget.classList.remove('dragging');
    save();
  }
  function adjust(event: KeyboardEvent) {
    const dir = focused ? 1 : -1;
    if (event.key === 'ArrowLeft') apply(current.current - dir * 3);
    else if (event.key === 'ArrowRight') apply(current.current + dir * 3);
    else if (event.key === 'Home') apply(30);
    else if (event.key === 'End') apply(70);
    else return;
    event.preventDefault();
    save();
  }
  return (
    <div
      ref={divider}
      className="reading-divider"
      role="separator"
      tabIndex={0}
      aria-label={t('resizeMaterials')}
      title={t('resizeMaterials')}
      aria-controls="materials"
      aria-orientation="vertical"
      aria-valuemin={30}
      aria-valuemax={70}
      aria-valuenow={current.current}
      onKeyDown={adjust}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        activePointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.classList.add('dragging');
      }}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
    />
  );
}
