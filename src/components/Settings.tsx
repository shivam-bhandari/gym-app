import { useEffect, useRef, useState } from 'react';
import { defaultWorkouts } from '../defaults';
import { discardSession, formatRange, uid } from '../logic';
import { getState, update, useAppState } from '../store';
import { parseState } from '../validate';
import type { Exercise, Workout } from '../types';
import { ChevronIcon } from './icons';

function move<T>(list: T[], index: number, delta: number): T[] {
  const to = index + delta;
  if (to < 0 || to >= list.length) return list;
  const copy = [...list];
  [copy[index], copy[to]] = [copy[to], copy[index]];
  return copy;
}

const setWorkouts = (change: (ws: Workout[]) => Workout[]) => update((s) => ({ ...s, workouts: change(s.workouts) }));

const editWorkout = (id: string, change: (w: Workout) => Workout) =>
  setWorkouts((ws) => ws.map((w) => (w.id === id ? change(w) : w)));

const editExercise = (workoutId: string, index: number, patch: Partial<Exercise>) =>
  editWorkout(workoutId, (w) => ({
    ...w,
    exercises: w.exercises.map((e, i) => (i === index ? { ...e, ...patch } : e)),
  }));

export function Settings() {
  const s = useAppState();
  const [open, setOpen] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const deleteWorkout = (w: Workout, index: number) => {
    if (!confirm(`Delete Workout ${index + 1} (${w.name})? Your logged history is kept.`)) return;
    update((st) => {
      const workouts = st.workouts.filter((x) => x.id !== w.id);
      const nextWorkoutId =
        st.nextWorkoutId === w.id ? (workouts[index % Math.max(workouts.length, 1)]?.id ?? '') : st.nextWorkoutId;
      return { ...st, workouts, nextWorkoutId };
    });
  };

  const addWorkout = () => {
    const w: Workout = { id: uid(), name: 'New workout', exercises: [] };
    update((st) => ({ ...st, workouts: [...st.workouts, w], nextWorkoutId: st.nextWorkoutId || w.id }));
    setOpen(w.id);
  };

  const restoreDefaults = () => {
    if (!confirm('Replace your routine with the default five workouts? Your logged history is kept.')) return;
    update((st) => {
      const workouts = defaultWorkouts();
      const keep = workouts.some((w) => w.id === st.nextWorkoutId);
      return { ...st, workouts, nextWorkoutId: keep ? st.nextWorkoutId : workouts[0].id };
    });
  };

  const importFile = async (file: File) => {
    let data;
    try {
      data = parseState(JSON.parse(await file.text()));
    } catch (err) {
      alert(`Could not import this file. ${err instanceof Error ? err.message : ''}`);
      return;
    }
    const msg = `Import ${data.workouts.length} workouts and ${data.history.length} logged workouts? This replaces all data on this device.`;
    if (confirm(msg)) update(() => data);
  };

  return (
    <div className="screen">
      <div className="scroll settings">
        <h1 className="large-title">Settings</h1>

        <h2 className="section-title">Next workout</h2>
        {s.session ? (
          <div className="group">
            <div className="row">
              <div className="row-main">
                <div className="row-title">{s.session.workoutName} is in progress</div>
                <div className="row-sub">Finish or discard it to change the next workout.</div>
              </div>
            </div>
            <button
              className="row row-button danger"
              onClick={() => {
                if (confirm('Discard the workout in progress? Its logged sets are deleted.')) update(discardSession);
              }}
            >
              Discard workout in progress
            </button>
          </div>
        ) : (
          <div className="group">
            {s.workouts.map((w, i) => (
              <button key={w.id} className="row row-button" onClick={() => update((st) => ({ ...st, nextWorkoutId: w.id }))}>
                <div className="row-main">
                  <div className="row-title">Workout {i + 1}</div>
                  <div className="row-sub">{w.name}</div>
                </div>
                {w.id === s.nextWorkoutId && <span className="check">✓</span>}
              </button>
            ))}
          </div>
        )}

        <h2 className="section-title">Routine</h2>
        <p className="section-note">Rest in seconds. Default: 180 for compound lifts, 90 for isolation.</p>
        {s.workouts.map((w, i) => (
          <div key={w.id} className="group">
            <button className="row row-button" onClick={() => setOpen(open === w.id ? null : w.id)}>
              <div className="row-main">
                <div className="row-title">Workout {i + 1}</div>
                <div className="row-sub">
                  {w.name} · {w.exercises.length} exercises
                </div>
              </div>
              <ChevronIcon open={open === w.id} />
            </button>
            {open === w.id && <WorkoutEditor workout={w} index={i} count={s.workouts.length} onDelete={() => deleteWorkout(w, i)} />}
          </div>
        ))}
        <div className="group">
          <button className="row row-button accent" onClick={addWorkout}>
            Add workout
          </button>
        </div>

        <h2 className="section-title">Units</h2>
        <div className="segmented">
          {(['kg', 'lb'] as const).map((u) => (
            <button key={u} className={s.unit === u ? 'on' : ''} onClick={() => update((st) => ({ ...st, unit: u }))}>
              {u}
            </button>
          ))}
        </div>

        <h2 className="section-title">Data</h2>
        <div className="group">
          <button className="row row-button accent" onClick={() => void exportData()}>
            Export data (JSON)
          </button>
          <button className="row row-button accent" onClick={() => fileInput.current?.click()}>
            Import data (JSON)
          </button>
          <button className="row row-button danger" onClick={restoreDefaults}>
            Restore default routine
          </button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void importFile(file);
          }}
        />
        <p className="footnote">
          {s.history.length} workouts logged. Data is stored only on this device; export a backup now and then.
        </p>
      </div>
    </div>
  );
}

function WorkoutEditor(props: { workout: Workout; index: number; count: number; onDelete: () => void }) {
  const { workout: w, index, count, onDelete } = props;

  const addExercise = () =>
    editWorkout(w.id, (x) => ({
      ...x,
      exercises: [...x.exercises, { id: uid(), name: 'New exercise', sets: 3, repMin: 8, repMax: 12, restSec: 90 }],
    }));

  const removeExercise = (e: Exercise, i: number) => {
    if (confirm(`Remove ${e.name} from this workout? Its logged history is kept.`)) {
      editWorkout(w.id, (x) => ({ ...x, exercises: x.exercises.filter((_, j) => j !== i) }));
    }
  };

  return (
    <div className="editor">
      <label className="field field-wide">
        <span>Workout name</span>
        <input value={w.name} onChange={(e) => editWorkout(w.id, (x) => ({ ...x, name: e.target.value }))} />
      </label>

      {w.exercises.map((e, i) => (
        <div key={`${e.id}-${i}`} className="exercise-editor">
          <label className="field field-wide">
            <span>
              Exercise {i + 1} · {e.sets} × {formatRange(e)}
            </span>
            <input value={e.name} onChange={(ev) => editExercise(w.id, i, { name: ev.target.value })} />
          </label>
          <div className="field-grid">
            <NumberField label="Sets" value={e.sets} min={1} max={20} onCommit={(n) => editExercise(w.id, i, { sets: n })} />
            <NumberField
              label="Min reps"
              value={e.repMin}
              min={1}
              max={100}
              onCommit={(n) => editExercise(w.id, i, { repMin: n, repMax: Math.max(n, e.repMax) })}
            />
            <NumberField
              label="Max reps"
              value={e.repMax}
              min={1}
              max={100}
              onCommit={(n) => editExercise(w.id, i, { repMax: n, repMin: Math.min(n, e.repMin) })}
            />
            <NumberField label="Rest (s)" value={e.restSec} min={0} max={1800} onCommit={(n) => editExercise(w.id, i, { restSec: n })} />
          </div>
          <div className="mini-actions">
            <button disabled={i === 0} onClick={() => editWorkout(w.id, (x) => ({ ...x, exercises: move(x.exercises, i, -1) }))}>
              Move up
            </button>
            <button
              disabled={i === w.exercises.length - 1}
              onClick={() => editWorkout(w.id, (x) => ({ ...x, exercises: move(x.exercises, i, 1) }))}
            >
              Move down
            </button>
            <button className="danger" onClick={() => removeExercise(e, i)}>
              Remove
            </button>
          </div>
        </div>
      ))}

      <button className="btn btn-secondary btn-block" onClick={addExercise}>
        Add exercise
      </button>

      <div className="mini-actions workout-actions">
        <button disabled={index === 0} onClick={() => setWorkouts((ws) => move(ws, index, -1))}>
          Move workout up
        </button>
        <button disabled={index === count - 1} onClick={() => setWorkouts((ws) => move(ws, index, 1))}>
          Move workout down
        </button>
        <button className="danger" onClick={onDelete}>
          Delete workout
        </button>
      </div>
    </div>
  );
}

function NumberField(props: { label: string; value: number; min: number; max: number; onCommit: (n: number) => void }) {
  const { label, value, min, max, onCommit } = props;
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  const commit = () => {
    const n = parseInt(text, 10);
    if (!Number.isFinite(n)) return setText(String(value));
    const clamped = Math.min(max, Math.max(min, n));
    setText(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };

  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={text}
        onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </label>
  );
}

async function exportData(): Promise<void> {
  const name = `gym-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([JSON.stringify(getState(), null, 2)], name, { type: 'application/json' });
  // On iPhone the share sheet is the reliable way to save a file ("Save to Files").
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
