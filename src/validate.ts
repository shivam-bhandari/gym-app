import { stoppedTimer, uid } from './logic';
import type { AppState, Exercise, HistoryEntry, Session, SetLog, TimerState, Workout } from './types';

// ---------- Validation: used when loading saved data and importing a backup ----------

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, fallback: string): string => (typeof v === 'string' ? v : fallback);
function int(v: unknown, fallback: number, min: number, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;
}
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function toExercise(v: unknown): Exercise | null {
  if (!isObj(v)) return null;
  const repMin = int(v.repMin, 8, 1, 100);
  return {
    id: str(v.id, uid()),
    name: str(v.name, 'Exercise'),
    sets: int(v.sets, 3, 1, 20),
    repMin,
    repMax: Math.max(repMin, int(v.repMax, 12, 1, 100)),
    restSec: int(v.restSec, 90, 0, 1800),
  };
}

function toWorkout(v: unknown): Workout | null {
  if (!isObj(v)) return null;
  return {
    id: str(v.id, uid()),
    name: str(v.name, 'Workout'),
    exercises: arr(v.exercises).map(toExercise).filter((e): e is Exercise => e !== null),
  };
}

function toSetLog(v: unknown): SetLog | null {
  if (!isObj(v)) return null;
  return { weight: numOrNull(v.weight), reps: numOrNull(v.reps), at: numOrNull(v.at) ?? 0 };
}
const toSetLogs = (v: unknown): SetLog[] => arr(v).map(toSetLog).filter((x): x is SetLog => x !== null);

function toSession(v: unknown): Session | null {
  if (!isObj(v)) return null;
  const exercises = arr(v.exercises).map(toExercise).filter((e): e is Exercise => e !== null);
  if (exercises.length === 0) return null;
  const logs = arr(v.logs);
  return {
    workoutId: str(v.workoutId, ''),
    workoutName: str(v.workoutName, 'Workout'),
    exercises,
    logs: exercises.map((_, i) => toSetLogs(logs[i])),
    exerciseIndex: int(v.exerciseIndex, 0, 0, exercises.length),
    startedAt: numOrNull(v.startedAt) ?? Date.now(),
    paused: v.paused === true,
  };
}

function toHistoryEntry(v: unknown): HistoryEntry | null {
  if (!isObj(v)) return null;
  return {
    id: str(v.id, uid()),
    workoutId: str(v.workoutId, ''),
    workoutName: str(v.workoutName, 'Workout'),
    startedAt: numOrNull(v.startedAt) ?? 0,
    finishedAt: numOrNull(v.finishedAt) ?? 0,
    exercises: arr(v.exercises)
      .filter(isObj)
      .map((e) => ({ exerciseId: str(e.exerciseId, ''), name: str(e.name, ''), sets: toSetLogs(e.sets) })),
  };
}

function toTimer(v: unknown): TimerState {
  if (!isObj(v)) return stoppedTimer(90);
  return {
    durationSec: int(v.durationSec, 90, 0, 1800),
    startedAt: numOrNull(v.startedAt),
    elapsedMs: Math.max(0, numOrNull(v.elapsedMs) ?? 0),
    notified: v.notified === true,
  };
}

/** Turns untrusted JSON into a valid state. Throws if it is not app data at all. */
export function parseState(raw: unknown): AppState {
  if (!isObj(raw) || !Array.isArray(raw.workouts)) throw new Error('This file is not a Gym backup.');
  const workouts = raw.workouts.map(toWorkout).filter((w): w is Workout => w !== null);
  const nextId = str(raw.nextWorkoutId, '');
  return {
    version: 1,
    workouts,
    nextWorkoutId: workouts.some((w) => w.id === nextId) ? nextId : (workouts[0]?.id ?? ''),
    session: toSession(raw.session),
    history: arr(raw.history).map(toHistoryEntry).filter((h): h is HistoryEntry => h !== null),
    timer: toTimer(raw.timer),
    unit: raw.unit === 'lb' ? 'lb' : 'kg',
  };
}
