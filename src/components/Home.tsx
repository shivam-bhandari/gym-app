import {
  completedSets,
  daysAgo,
  formatRange,
  formatSet,
  nextWorkout,
  previousSets,
  startOrResume,
  totalSets,
  workoutNumber,
} from '../logic';
import { update, useAppState } from '../store';

export function Home() {
  const s = useAppState();
  const ss = s.session;
  const next = nextWorkout(s);
  const workoutId = ss?.workoutId ?? next?.id ?? '';
  const name = ss?.workoutName ?? next?.name ?? '';
  const exercises = ss?.exercises ?? next?.exercises ?? [];
  const num = workoutNumber(s, workoutId);
  const last = s.history[s.history.length - 1];
  const canStart = exercises.length > 0;

  return (
    <div className="screen">
      <div className="scroll">
        <div className="eyebrow">{ss ? 'Paused workout' : 'Next workout'}</div>
        <h1 className="large-title">{num ? `Workout ${num}` : 'Workout'}</h1>
        <p className="subtitle">{name || 'No workouts yet. Add one in Settings.'}</p>

        {s.workouts.length > 1 && (
          <div className="rotation" aria-label="Position in rotation">
            {s.workouts.map((w) => (
              <span key={w.id} className={w.id === workoutId ? 'on' : ''} />
            ))}
          </div>
        )}

        {exercises.length > 0 && (
          <ul className="group">
            {exercises.map((e, i) => {
              const prev = previousSets(s.history, e.id);
              const logged = ss?.logs[i].length ?? 0;
              return (
                <li key={`${e.id}-${i}`} className="row">
                  <div className="row-main">
                    <div className="row-title">{e.name}</div>
                    <div className="row-sub">
                      {e.sets} × {formatRange(e)}
                      {prev && ` · Last ${formatSet(prev[0], s.unit)}`}
                    </div>
                  </div>
                  {ss && (
                    <div className={logged >= e.sets ? 'row-value done' : 'row-value'}>
                      {logged}/{e.sets}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {last && (
          <p className="footnote">
            Last workout: {last.workoutName}, {daysAgo(last.finishedAt, Date.now())}
          </p>
        )}
      </div>

      <div className="dock">
        <button className="btn btn-primary" disabled={!canStart} onClick={() => update((st) => startOrResume(st, Date.now()))}>
          {ss ? `Resume · ${completedSets(ss)}/${totalSets(ss)} sets` : 'Start Workout'}
        </button>
      </div>
    </div>
  );
}
