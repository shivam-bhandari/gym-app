export type Unit = 'kg' | 'lb';

export interface Exercise {
  /** Stable id. Shared by the same movement in different workouts, so history carries over. */
  id: string;
  name: string;
  sets: number;
  repMin: number;
  repMax: number;
  restSec: number;
}

export interface Workout {
  id: string;
  name: string;
  exercises: Exercise[];
}

export interface SetLog {
  weight: number | null;
  reps: number | null;
  /** Timestamp when the set was completed. */
  at: number;
}

/** The workout in progress. Holds its own copy of the exercises, so editing the routine mid-workout is safe. */
export interface Session {
  workoutId: string;
  workoutName: string;
  exercises: Exercise[];
  /** logs[i] are the completed sets of exercises[i]. */
  logs: SetLog[][];
  exerciseIndex: number;
  startedAt: number;
  paused: boolean;
}

export interface HistoryEntry {
  id: string;
  workoutId: string;
  workoutName: string;
  startedAt: number;
  finishedAt: number;
  exercises: { exerciseId: string; name: string; sets: SetLog[] }[];
}

/** Timestamp-based, so it stays correct while the phone is locked or the app is closed. */
export interface TimerState {
  durationSec: number;
  /** When the timer was last started; null while stopped. */
  startedAt: number | null;
  /** Time accumulated before the last start. */
  elapsedMs: number;
  /** Whether "rest complete" has been signalled for this rest. */
  notified: boolean;
}

export interface AppState {
  version: 1;
  workouts: Workout[];
  nextWorkoutId: string;
  session: Session | null;
  history: HistoryEntry[];
  timer: TimerState;
  unit: Unit;
}
