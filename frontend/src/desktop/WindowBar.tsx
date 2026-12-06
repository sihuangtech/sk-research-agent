import { useEffect, useRef, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Minus, Square, Copy, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type messages from '../../../shared/locales/en.json';
type Label = keyof typeof messages;
export type Action = 'about' | 'settings' | 'update' | 'new' | 'open';
export function WindowBar({ action }: { action: (name: Action) => void }) {
  const { t } = useTranslation('service');
  const [menu, setMenu] = useState('');
  const [max, setMax] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const target = useRef<HTMLElement | null>(null);
  const win = getCurrentWindow();
  useEffect(() => {
    let live = true;
    const sync = () =>
      void win.isMaximized().then((v) => {
        if (live) setMax(v);
      });
    sync();
    const stop = win.onResized(sync);
    const outside = (e: PointerEvent) => {
      if (!bar.current?.contains(e.target as Node)) setMenu('');
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu('');
      if (
        e.ctrlKey &&
        !e.altKey &&
        !e.shiftKey &&
        ['n', 'o'].includes(e.key.toLowerCase()) &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault();
        action(e.key.toLowerCase() === 'n' ? 'new' : 'open');
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    return () => {
      live = false;
      void stop.then((fn) => fn());
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [action, win.label]);
  function edit(command: string) {
    target.current?.focus();
    if (command === 'paste') {
      if (!document.execCommand('paste') && navigator.clipboard) {
        const dest = document.activeElement;
        void navigator.clipboard
          .readText()
          .then((text) => {
            if (document.activeElement === dest) document.execCommand('insertText', false, text);
          })
          .catch(console.error);
      }
      return;
    }
    document.execCommand(command);
  }
  const bound = (a: Action) => () => action(a);
  type Entry = [Label, () => void];
  const groups: [Label, Entry[]][] = [
    [
      'deskFile',
      [
        ['deskNew', bound('new')],
        ['deskOpen', bound('open')],
        ['deskSettings', bound('settings')],
        ['deskClose', () => void win.close()],
      ],
    ],
    [
      'deskEdit',
      [
        ['deskUndo', () => edit('undo')],
        ['deskRedo', () => edit('redo')],
        ['deskCut', () => edit('cut')],
        ['deskCopy', () => edit('copy')],
        ['deskPaste', () => edit('paste')],
        ['deskSelect', () => edit('selectAll')],
      ],
    ],
    [
      'deskWindow',
      [
        ['deskMin', () => void win.minimize()],
        [max ? 'deskRestore' : 'deskMax', () => void win.toggleMaximize()],
      ],
    ],
    [
      'deskHelp',
      [
        ['deskCheck', bound('update')],
        ['deskAbout', bound('about')],
      ],
    ],
  ];
  return (
    <header ref={bar} className="window-bar">
      {groups.map(([name, items]) => (
        <div className="window-group" key={name}>
          <button
            aria-expanded={menu === name}
            onPointerDown={() => {
              if (!bar.current?.contains(document.activeElement))
                target.current = document.activeElement as HTMLElement;
            }}
            onClick={() => setMenu(menu === name ? '' : name)}
          >
            {t(name)}
          </button>
          {menu === name && (
            <div className="window-popup">
              {items.map(([label, fn]) => (
                <button
                  key={label}
                  onClick={() => {
                    setMenu('');
                    fn();
                  }}
                >
                  {t(label)}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
      <div className="window-drag" data-tauri-drag-region />
      {(
        [
          ['deskMin', Minus, () => win.minimize()],
          [max ? 'deskRestore' : 'deskMax', max ? Copy : Square, () => win.toggleMaximize()],
          ['deskClose', X, () => win.close()],
        ] as const
      ).map(([label, Icon, fn]) => (
        <button
          className="window-control"
          key={label}
          title={t(label)}
          aria-label={t(label)}
          onClick={() => void fn()}
        >
          <Icon size={14} />
        </button>
      ))}
    </header>
  );
}
