import { useEffect, useRef, useState } from 'react';
import {
  completeSet,
  completedSets,
  discardSession,
  finishWorkout,
  formatNumber,
  formatRange,
  formatSet,
  hitTopOfRange,
  isSessionDone,
  lastCompletedSet,
  parseNumber,
  pauseSession,
  prefill,
  previousSets,
  skipExercise,
  totalSets,
  undoSet,
  workoutNumber,
} from '../logic';
import { unlockAudio } from '../sound';
import { getState, update, useAppState } from '../store';
import type { Session } from '../types';
import { UndoIcon } from './icons';
import { RestTimer } from './RestTimer';

export function SessionView() {
  const s = useAppState();
  const ss = s.session as Session;
  const done = isSessionDone(ss);
  const exercise = ss.exercises[ss.exerciseIndex];
  const setsDone = done ? 0 : ss.logs[ss.exerciseIndex].length;
  const prev = exercise ? previousSets(s.history, exercise.id) : null;
  const total = totalSets(ss);
  const completed = completedSets(ss);
  const num = workoutNumber(s, ss.workoutId);
  const canUndo = lastCompletedSet(ss) !== null;

  // Weight/reps inputs, refilled for every new set from this session or the previous one.
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const restoreAfterUndo = useRef<{ weight: number | null; reps: number | null } | null>(null);
  useEffect(() => {
    const st = getState();
    const values = restoreAfterUndo.current ?? (st.session ? prefill(st.session, st.history) : null);
    restoreAfterUndo.current = null;
    setWeight(values?.weight == null ? '' : formatNumber(values.weight));
    setReps(values?.reps == null ? '' : String(values.reps));
  }, [ss.exerciseIndex, setsDone]);

  const onComplete = () => {
    unlockAudio();
    const r = parseNumber(reps);
    update((st) => completeSet(st, parseNumber(weight), r === null ? null : Math.round(r), Date.now()));
  };

  const onUndo = () => {
    const last = lastCompletedSet(ss);
    if (!last) return;
    restoreAfterUndo.current = { weight: last.log.weight, reps: last.log.reps };
    update(undoSet);
  };

  const onDiscard = () => {
    if (confirm('Discard this workout? Its logged sets are deleted and the rotation does not advance.')) {
      update(discardSession);
    }
  };

  const onSkip = () => {
    if (confirm(`Skip ${exercise.name}?`)) update(skipExercise);
  };

  return (
    <div className="screen session">
      <header className="session-header">
        <button className="text-btn" onClick={() => update(pauseSession)}>
          Pause
        </button>
        <div className="session-title">
          <div className="eyebrow">{num ? `Workout ${num}` : 'Workout'}</div>
          <div className="session-name">{ss.workoutName}</div>
        </div>
        <div className="session-count">
          {completed}/{total}
        </div>
      </header>
      <div className="progress" role="progressbar" aria-valuenow={completed} aria-valuemax={total}>
        <div style={{ width: `${total ? (completed / total) * 100 : 0}%` }} />
      </div>

      {done ? (
        <div className="scroll">
          <h1 className="large-title">Workout complete</h1>
          <p className="subtitle">
            {completed} of {total} sets done
          </p>
          <ul className="group">
            {ss.exercises.map((e, i) => (
              <li key={`${e.id}-${i}`} className="row">
                <div className="row-main">
                  <div className="row-title">{e.name}</div>
                  <div className="row-sub">
                    {ss.logs[i].map((l) => formatSet(l, s.unit)).join(', ') || 'Skipped'}
                  </div>
                  {hitTopOfRange(ss.logs[i], e) && <div className="badge">Top of range — add weight next time</div>}
                </div>
                <div className={ss.logs[i].length >= e.sets ? 'row-value done' : 'row-value'}>
                  {ss.logs[i].length}/{e.sets}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="scroll session-body">
          <section className="exercise">
            <div className="eyebrow">
              Exercise {ss.exerciseIndex + 1} of {ss.exercises.length}
            </div>
            <h1 className="exercise-name">{exercise.name}</h1>
            <div className="prescription">
              {exercise.sets} × {formatRange(exercise)}
              <span className="set-number">
                Set {setsDone + 1} of {exercise.sets}
              </span>
            </div>
            <div className="set-dots">
              {Array.from({ length: exercise.sets }, (_, i) => (
                <span key={i} className={i < setsDone ? 'done' : i === setsDone ? 'current' : ''} />
              ))}
            </div>
            <div className="previous">
              Last time: {prev ? formatSet(prev[setsDone] ?? prev[prev.length - 1], s.unit) : 'no record yet'}
            </div>
            {hitTopOfRange(prev, exercise) && <div className="badge">Hit {exercise.repMax} reps on every set last time — add weight</div>}
          </section>

          <div className="inputs">
            <Stepper label={s.unit} value={weight} onChange={setWeight} step={s.unit === 'kg' ? 2.5 : 5} />
            <Stepper label="reps" value={reps} onChange={setReps} step={1} />
          </div>

          <RestTimer resetSec={exercise.restSec} />

          <div className="up-next">
            Up next: <strong>{ss.exercises[ss.exerciseIndex + 1]?.name ?? 'Finish workout'}</strong>
          </div>
        </div>
      )}

      <div className="dock">
        <div className="actions">
          <button className="btn btn-icon" disabled={!canUndo} onClick={onUndo} aria-label="Undo last set">
            <UndoIcon />
          </button>
          {done ? (
            <button className="btn btn-primary" onClick={() => update((st) => finishWorkout(st, Date.now()))}>
              Finish Workout
            </button>
          ) : (
            <button className="btn btn-primary" onClick={onComplete}>
              Complete Set
            </button>
          )}
        </div>
        <div className="minor-actions">
          {!done && <button onClick={onSkip}>Skip exercise</button>}
          <button onClick={onDiscard}>Discard workout</button>
        </div>
      </div>
    </div>
  );
}

function Stepper(props: { label: string; value: string; step: number; onChange: (v: string) => void }) {
  const { label, value, step, onChange } = props;
  const bump = (dir: 1 | -1) => {
    const n = Math.max(0, (parseNumber(value) ?? 0) + dir * step);
    onChange(formatNumber(n));
  };
  return (
    <div className="stepper">
      <button className="step-btn" onClick={() => bump(-1)} aria-label={`Less ${label}`}>
        −
      </button>
      <label className="step-field">
        <input
          type="text"
          inputMode="decimal"
          value={value}
          placeholder="–"
          onChange={(e) => onChange(e.target.value.replace(/[^0-9.,]/g, ''))}
          onFocus={(e) => e.target.select()}
        />
        <span>{label}</span>
      </label>
      <button className="step-btn" onClick={() => bump(1)} aria-label={`More ${label}`}>
        +
      </button>
    </div>
  );
}
