import { useEffect, useRef, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { ArrowLeft, Copy, Minus, PanelLeft, Square, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type messages from '../../../shared/locales/en.json';
import { WorkspaceActions, WorkspaceLocation } from '../components/workspace/WorkspaceHeader';
type Label = keyof typeof messages;
export type Action = 'about' | 'settings' | 'new' | 'open';
export function WindowBar({
  action,
  sidebarOpen,
  onToggleSidebar,
  onBack,
}: {
  action: (name: Action) => void;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onBack?: () => void;
}) {
  const { t } = useTranslation('service');
  const { t: ui } = useTranslation();
  const { t: settings } = useTranslation('settings');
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
      const element = e.target;
      if (!(element instanceof Element) || !element.closest('.window-group')) setMenu('');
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
    ['deskHelp', [['deskAbout', bound('about')]]],
  ];
  return (
    <header ref={bar} className="window-bar">
      {onBack ? (
        <button type="button" className="window-leading window-back" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{settings('backToWorkbench')}</span>
        </button>
      ) : (
        <button
          type="button"
          className="window-leading"
          title={ui('projectNavigation')}
          aria-label={ui('projectNavigation')}
          aria-controls="workbench-navigation"
          aria-expanded={sidebarOpen}
          onClick={onToggleSidebar}
        >
          <PanelLeft size={16} aria-hidden="true" />
        </button>
      )}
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
      {!onBack && <WorkspaceLocation />}
      {/* 只把空白留给系统拖动和双击最大化，避免菜单和面板开关吞掉鼠标事件。 */}
      <div className="window-drag" data-tauri-drag-region />
      {!onBack && <WorkspaceActions />}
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
