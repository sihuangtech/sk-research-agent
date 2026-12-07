import { useCallback, useEffect, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { WindowBar, type Action } from './desktop/WindowBar';
import { desktop, windows } from './desktop/platform';
import WorkbenchLayout from './components/workspace/WorkbenchLayout';
import AlertCards from './components/agent/AlertCards';
import ProjectDialog from './components/workspace/ProjectDialog';
import SettingsPage from './components/settings/SettingsPage';
import { useWorkbench, WorkbenchProvider } from './state/WorkbenchContext';

function Workbench() {
  const {
    settings,
    setSettings,
    data,
    refresh,
    addingProject,
    chooseProject,
    setSessionId,
    setSnapshot,
  } = useWorkbench();
  const [about, setAbout] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const toggleSidebar = () => setSidebarOpen((open) => !open);
  const closeSettings = () => {
    setAbout(0);
    setSettings(false);
  };
  const lastWorkspaceFocus = useRef<HTMLElement | null>(null);
  const showingSettings = useRef(false);
  useEffect(() => {
    // 工作台保持挂载；从设置返回不重建会话、阅读器或输入框。
    if (showingSettings.current && !settings && !addingProject)
      lastWorkspaceFocus.current?.focus({ preventScroll: true });
    showingSettings.current = settings;
  }, [settings, addingProject]);
  const handler = useRef<(name: Action) => void>(() => {});
  handler.current = (name) => {
    if (name === 'about') {
      setAbout((n) => n + 1);
      setSettings(true);
    }
    if (name === 'settings') {
      setAbout(0);
      setSettings(true);
    }
    if (name === 'new') {
      setSettings(false);
      setSessionId('');
      setSnapshot(null);
    }
    if (name === 'open') void chooseProject();
  };
  const action = useCallback((name: Action) => handler.current(name), []);
  useEffect(() => {
    if (!desktop || windows) return;
    const registration = listen<Action>('desktop-action', (e) => action(e.payload));
    return () => {
      void registration.then((remove) => remove());
    };
  }, [action]);
  return (
    <>
      {windows && (
        <WindowBar
          action={action}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={toggleSidebar}
          onBack={settings ? closeSettings : undefined}
        />
      )}
      <div
        hidden={settings}
        onFocusCapture={(e) => {
          if (e.target instanceof HTMLElement) lastWorkspaceFocus.current = e.target;
        }}
      >
        <div className="workbench studio-workbench">
          <WorkbenchLayout sidebarOpen={sidebarOpen} onToggleSidebar={toggleSidebar} />
          {!settings && !addingProject && <AlertCards />}
        </div>
      </div>
      {settings && (
        <SettingsPage
          key={about}
          about={about > 0}
          providers={data.providers}
          onClose={closeSettings}
          onSaved={refresh}
        />
      )}
      {addingProject && <ProjectDialog />}
    </>
  );
}
export default function App() {
  return (
    <WorkbenchProvider>
      <Workbench />
    </WorkbenchProvider>
  );
}
