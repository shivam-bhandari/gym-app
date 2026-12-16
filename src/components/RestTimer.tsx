import { useEffect, useState } from 'react';
import { formatClock, stoppedTimer, timerElapsedMs, timerRemainingMs, toggleTimer } from '../logic';
import { playChime, unlockAudio } from '../sound';
import { update, useAppState } from '../store';

/** Rest timer. Computed from stored timestamps, so it survives locking, app switching and reloads. */
export function RestTimer({ resetSec }: { resetSec: number }) {
  const t = useAppState().timer;
  const running = t.startedAt !== null;
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    document.addEventListener('visibilitychange', tick);
    const id = running ? window.setInterval(tick, 250) : undefined;
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [running, t.startedAt]);

  const remaining = timerRemainingMs(t, now);
  const elapsed = timerElapsedMs(t, now);
  const done = elapsed > 0 && remaining <= 0;

  useEffect(() => {
    if (!running || !done || t.notified) return;
    update((s) => ({ ...s, timer: { ...s.timer, notified: true } }));
    // Only chime when the moment is fresh, not when reopening the app long after.
    if (remaining > -3000) playChime();
  }, [running, done, t.notified, remaining]);

  const label = done ? 'Rest complete' : running ? 'Resting' : elapsed > 0 ? 'Paused' : 'Rest';

  return (
    <section className={`timer${done ? ' timer-done' : ''}${running ? ' timer-running' : ''}`}>
      <div className="timer-label">{label}</div>
      <div className="timer-clock">{formatClock(remaining)}</div>
      <div className="timer-buttons">
        <button
          className="btn btn-secondary"
          onClick={() => {
            unlockAudio();
            update((s) => ({ ...s, timer: toggleTimer(s.timer, Date.now()) }));
          }}
        >
          {running ? 'Pause' : elapsed > 0 ? 'Resume' : 'Start'}
        </button>
        <button className="btn btn-secondary" onClick={() => update((s) => ({ ...s, timer: stoppedTimer(resetSec) }))}>
          Reset
        </button>
      </div>
    </section>
  );
}
