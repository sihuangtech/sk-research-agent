import { useCallback, useEffect, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { WindowBar, type Action } from './desktop/WindowBar';
import { desktop, windows } from './desktop/platform';
import WorkbenchLayout from './components/workspace/WorkbenchLayout';
import AlertCards from './components/agent/AlertCards';
import ProjectDialog from './components/workspace/ProjectDialog';
import SettingsDialog from './components/settings/SettingsDialog';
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
      {windows && <WindowBar action={action} />}
      <div className="workbench studio-workbench">
        <WorkbenchLayout />
        {!settings && !addingProject && <AlertCards />}
        {settings && (
          <SettingsDialog
            key={about}
            about={about > 0}
            providers={data.providers}
            onClose={() => {
              setAbout(0);
              setSettings(false);
            }}
            onSaved={refresh}
          />
        )}
        {addingProject && <ProjectDialog />}
      </div>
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
