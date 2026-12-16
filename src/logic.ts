import { defaultWorkouts } from './defaults';
import type { AppState, Exercise, HistoryEntry, Session, SetLog, TimerState, Workout } from './types';

export const uid = (): string =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function createInitialState(): AppState {
  const workouts = defaultWorkouts();
  return {
    version: 1,
    workouts,
    nextWorkoutId: workouts[0].id,
    session: null,
    history: [],
    timer: stoppedTimer(90),
    unit: 'kg',
  };
}

// ---------- Rotation ----------

export function nextWorkout(s: AppState): Workout | undefined {
  return s.workouts.find((w) => w.id === s.nextWorkoutId) ?? s.workouts[0];
}

/** 1-based position of a workout in the rotation, or null if it no longer exists. */
export function workoutNumber(s: AppState, workoutId: string): number | null {
  const i = s.workouts.findIndex((w) => w.id === workoutId);
  return i < 0 ? null : i + 1;
}

// ---------- Timer ----------

export function stoppedTimer(durationSec: number): TimerState {
  return { durationSec, startedAt: null, elapsedMs: 0, notified: false };
}

export function runningTimer(durationSec: number, now: number): TimerState {
  return { durationSec, startedAt: now, elapsedMs: 0, notified: false };
}

export function timerElapsedMs(t: TimerState, now: number): number {
  return t.elapsedMs + (t.startedAt === null ? 0 : Math.max(0, now - t.startedAt));
}

/** Negative once the rest is over (overtime). */
export function timerRemainingMs(t: TimerState, now: number): number {
  return t.durationSec * 1000 - timerElapsedMs(t, now);
}

export function toggleTimer(t: TimerState, now: number): TimerState {
  return t.startedAt === null
    ? { ...t, startedAt: now }
    : { ...t, startedAt: null, elapsedMs: timerElapsedMs(t, now) };
}

// ---------- Session ----------

export const isSessionDone = (ss: Session): boolean => ss.exerciseIndex >= ss.exercises.length;

export const totalSets = (ss: Session): number => ss.exercises.reduce((n, e) => n + e.sets, 0);

export const completedSets = (ss: Session): number =>
  ss.logs.reduce((n, l, i) => n + Math.min(l.length, ss.exercises[i].sets), 0);

/** Starts the next workout in the rotation, or resumes the one in progress. */
export function startOrResume(s: AppState, now: number): AppState {
  if (s.session) return { ...s, session: { ...s.session, paused: false } };
  const w = nextWorkout(s);
  if (!w || w.exercises.length === 0) return s;
  const exercises = w.exercises.map((e) => ({ ...e }));
  return {
    ...s,
    nextWorkoutId: w.id,
    session: {
      workoutId: w.id,
      workoutName: w.name,
      exercises,
      logs: exercises.map(() => []),
      exerciseIndex: 0,
      startedAt: now,
      paused: false,
    },
    timer: stoppedTimer(exercises[0].restSec),
  };
}

export function pauseSession(s: AppState): AppState {
  return s.session ? { ...s, session: { ...s.session, paused: true } } : s;
}

/** Records a set, starts the rest timer and moves on once the exercise's sets are done. */
export function completeSet(s: AppState, weight: number | null, reps: number | null, now: number): AppState {
  const ss = s.session;
  if (!ss || isSessionDone(ss)) return s;
  const i = ss.exerciseIndex;
  const exercise = ss.exercises[i];
  const logs = ss.logs.map((l, j) => (j === i ? [...l, { weight, reps, at: now }] : l));
  const exerciseIndex = logs[i].length >= exercise.sets ? i + 1 : i;
  const workoutDone = exerciseIndex >= ss.exercises.length;
  return {
    ...s,
    session: { ...ss, logs, exerciseIndex },
    // No rest needed after the final set of the workout.
    timer: workoutDone ? stoppedTimer(exercise.restSec) : runningTimer(exercise.restSec, now),
  };
}

/** The most recently completed set in the session, with where it sits. */
export function lastCompletedSet(ss: Session): { exerciseIndex: number; log: SetLog } | null {
  let found: { exerciseIndex: number; log: SetLog } | null = null;
  ss.logs.forEach((l, i) => {
    const log = l[l.length - 1];
    if (log && (!found || log.at >= found.log.at)) found = { exerciseIndex: i, log };
  });
  return found;
}

/** Removes the most recently completed set and returns to its exercise. */
export function undoSet(s: AppState): AppState {
  const ss = s.session;
  if (!ss) return s;
  const last = lastCompletedSet(ss);
  if (!last) return s;
  const i = last.exerciseIndex;
  return {
    ...s,
    session: { ...ss, logs: ss.logs.map((l, j) => (j === i ? l.slice(0, -1) : l)), exerciseIndex: i },
    timer: stoppedTimer(ss.exercises[i].restSec),
  };
}

export function skipExercise(s: AppState): AppState {
  const ss = s.session;
  if (!ss || isSessionDone(ss)) return s;
  return { ...s, session: { ...ss, exerciseIndex: ss.exerciseIndex + 1 } };
}

/** Saves the workout to history and advances the rotation. The only action that advances it. */
export function finishWorkout(s: AppState, now: number): AppState {
  const ss = s.session;
  if (!ss) return s;
  const entry: HistoryEntry = {
    id: uid(),
    workoutId: ss.workoutId,
    workoutName: ss.workoutName,
    startedAt: ss.startedAt,
    finishedAt: now,
    exercises: ss.exercises
      .map((e, i) => ({ exerciseId: e.id, name: e.name, sets: ss.logs[i] }))
      .filter((e) => e.sets.length > 0),
  };
  const idx = s.workouts.findIndex((w) => w.id === ss.workoutId);
  const next = idx >= 0 ? s.workouts[(idx + 1) % s.workouts.length] : nextWorkout(s);
  return {
    ...s,
    session: null,
    history: [...s.history, entry],
    nextWorkoutId: next?.id ?? '',
    timer: stoppedTimer(s.timer.durationSec),
  };
}

export function discardSession(s: AppState): AppState {
  return { ...s, session: null, timer: stoppedTimer(s.timer.durationSec) };
}

// ---------- Progressive overload ----------

/** The sets logged for an exercise in the most recent finished workout that included it. */
export function previousSets(history: HistoryEntry[], exerciseId: string): SetLog[] | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const found = history[i].exercises.find((e) => e.exerciseId === exerciseId && e.sets.length > 0);
    if (found) return found.sets;
  }
  return null;
}

/** True when every prescribed set reached the top of the rep range: time to add weight. */
export function hitTopOfRange(sets: SetLog[] | null, exercise: Exercise): boolean {
  if (!sets || sets.length < exercise.sets) return false;
  return sets.slice(0, exercise.sets).every((x) => x.reps !== null && x.reps >= exercise.repMax);
}

/** Starting values for the weight and reps inputs of the current set. */
export function prefill(ss: Session, history: HistoryEntry[]): { weight: number | null; reps: number | null } {
  const exercise = ss.exercises[ss.exerciseIndex];
  if (!exercise) return { weight: null, reps: null };
  const done = ss.logs[ss.exerciseIndex];
  const setIndex = done.length;
  const prev = previousSets(history, exercise.id);
  const prevSet = prev ? (prev[setIndex] ?? prev[prev.length - 1]) : undefined;
  const recent = [...done].reverse();
  return {
    // The weight just used this session is the best guess; reps follow last session's same set.
    weight: recent.find((x) => x.weight !== null)?.weight ?? prevSet?.weight ?? null,
    reps: prevSet?.reps ?? recent.find((x) => x.reps !== null)?.reps ?? null,
  };
}

// ---------- Formatting ----------

export const formatRange = (e: Pick<Exercise, 'repMin' | 'repMax'>): string =>
  e.repMin === e.repMax ? `${e.repMin}` : `${e.repMin}–${e.repMax}`;

export const formatNumber = (n: number): string => `${Math.round(n * 100) / 100}`;

export function formatSet(log: SetLog | undefined, unit: string): string {
  if (!log || (log.weight === null && log.reps === null)) return '—';
  const w = log.weight === null ? '' : `${formatNumber(log.weight)} ${unit}`;
  const r = log.reps === null ? '' : `${log.reps} reps`;
  return w && r ? `${w} × ${log.reps}` : w || r;
}

export function formatClock(ms: number): string {
  const over = ms < 0;
  const totalSec = over ? Math.floor(-ms / 1000) : Math.ceil(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${over ? '+' : ''}${m}:${sec.toString().padStart(2, '0')}`;
}

export function daysAgo(ts: number, now: number): string {
  const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const days = Math.round((startOfDay(now) - startOfDay(ts)) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
}

/** Parses a typed number, accepting a comma as the decimal separator. */
export function parseNumber(text: string): number | null {
  const n = parseFloat(text.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}
