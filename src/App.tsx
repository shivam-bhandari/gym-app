import { useState } from 'react';
import { Home } from './components/Home';
import { DumbbellIcon, GearIcon } from './components/icons';
import { SessionView } from './components/SessionView';
import { Settings } from './components/Settings';
import { useAppState } from './store';
import { useWakeLock } from './useWakeLock';

type Tab = 'workout' | 'settings';

export function App() {
  const s = useAppState();
  const [tab, setTab] = useState<Tab>('workout');
  const inSession = tab === 'workout' && s.session !== null && !s.session.paused;
  useWakeLock(inSession);

  return (
    <div className="app">
      {tab === 'settings' ? <Settings /> : inSession ? <SessionView /> : <Home />}
      {!inSession && (
        <nav className="tabbar">
          <button className={tab === 'workout' ? 'active' : ''} onClick={() => setTab('workout')}>
            <DumbbellIcon />
            <span>Workout</span>
          </button>
          <button className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}>
            <GearIcon />
            <span>Settings</span>
          </button>
        </nav>
      )}
    </div>
  );
}
