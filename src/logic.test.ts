import { describe, expect, it } from 'vitest';
import {
  completeSet,
  completedSets,
  createInitialState,
  discardSession,
  finishWorkout,
  formatClock,
  hitTopOfRange,
  isSessionDone,
  nextWorkout,
  pauseSession,
  prefill,
  previousSets,
  runningTimer,
  skipExercise,
  startOrResume,
  timerRemainingMs,
  toggleTimer,
  undoSet,
} from './logic';
import { parseState } from './validate';
import type { AppState } from './types';

const T0 = 1_700_000_000_000;

/** Completes every set of the current workout with the given weight and reps. */
function doWholeWorkout(s: AppState, weight: number | null, reps: number | null, now = T0): AppState {
  let st = startOrResume(s, now);
  let t = now;
  while (st.session && !isSessionDone(st.session)) st = completeSet(st, weight, reps, (t += 1000));
  return finishWorkout(st, t + 1000);
}

describe('rotation', () => {
  it('starts with Workout 1 and advances only when a workout is finished', () => {
    let s = createInitialState();
    expect(nextWorkout(s)?.id).toBe('w1');

    s = startOrResume(s, T0);
    s = completeSet(s, 50, 10, T0 + 1);
    expect(nextWorkout(s)?.id).toBe('w1'); // still w1 mid-workout

    s = pauseSession(s);
    s = startOrResume(s, T0 + 86_400_000 * 5); // resume days later
    expect(s.session?.workoutId).toBe('w1');
    expect(completedSets(s.session!)).toBe(1);
  });

  it('cycles 1 → 5 then back to 1, regardless of dates', () => {
    let s = createInitialState();
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      seen.push(nextWorkout(s)!.id);
      s = doWholeWorkout(s, 20, 10, T0 + i * 86_400_000 * 9); // big gaps between workouts
    }
    expect(seen).toEqual(['w1', 'w2', 'w3', 'w4', 'w5', 'w1']);
    expect(s.history).toHaveLength(6);
  });

  it('discarding a workout does not advance the rotation', () => {
    let s = startOrResume(createInitialState(), T0);
    s = completeSet(s, 10, 10, T0 + 1);
    s = discardSession(s);
    expect(s.session).toBeNull();
    expect(nextWorkout(s)?.id).toBe('w1');
    expect(s.history).toHaveLength(0);
  });
});

describe('sets', () => {
  it('completing a set starts the rest timer with the exercise rest', () => {
    let s = startOrResume(createInitialState(), T0);
    s = completeSet(s, 50, 10, T0 + 5000);
    expect(s.timer.startedAt).toBe(T0 + 5000);
    expect(s.timer.durationSec).toBe(180); // lat pulldowns are compound
  });

  it('works without weight or reps', () => {
    let s = startOrResume(createInitialState(), T0);
    s = completeSet(s, null, null, T0 + 1);
    expect(s.session!.logs[0]).toEqual([{ weight: null, reps: null, at: T0 + 1 }]);
  });

  it('advances to the next exercise after the prescribed sets', () => {
    let s = startOrResume(createInitialState(), T0);
    for (let i = 1; i <= 4; i++) s = completeSet(s, 50, 10, T0 + i);
    expect(s.session!.exerciseIndex).toBe(1);
  });

  it('undo removes the last set and returns to its exercise', () => {
    let s = startOrResume(createInitialState(), T0);
    for (let i = 1; i <= 4; i++) s = completeSet(s, 50, 10, T0 + i);
    s = undoSet(s);
    expect(s.session!.exerciseIndex).toBe(0);
    expect(s.session!.logs[0]).toHaveLength(3);
    expect(s.timer.startedAt).toBeNull();
  });

  it('skipping moves on; the final exercise leads to the finish state', () => {
    let s = startOrResume(createInitialState(), T0);
    for (let i = 0; i < 4; i++) s = skipExercise(s);
    expect(isSessionDone(s.session!)).toBe(true);
  });

  it('does not start a rest after the very last set', () => {
    let s = startOrResume(createInitialState(), T0);
    s = skipExercise(skipExercise(skipExercise(s)));
    for (let i = 1; i <= 3; i++) s = completeSet(s, 10, 10, T0 + i);
    expect(isSessionDone(s.session!)).toBe(true);
    expect(s.timer.startedAt).toBeNull();
  });
});

describe('progressive overload', () => {
  it('remembers previous sets per exercise, shared across workouts', () => {
    let s = createInitialState();
    s = doWholeWorkout(s, 50, 12); // w1 includes lat pulldowns
    expect(previousSets(s.history, 'lat-pulldown')).toHaveLength(4);

    s = { ...s, nextWorkoutId: 'w4' }; // w4 also has lat pulldowns
    s = startOrResume(s, T0);
    expect(prefill(s.session!, s.history)).toEqual({ weight: 50, reps: 12 });
  });

  it('prefills weight from the set just done in this session', () => {
    let s = startOrResume(createInitialState(), T0);
    s = completeSet(s, 42.5, 9, T0 + 1);
    expect(prefill(s.session!, s.history).weight).toBe(42.5);
  });

  it('flags when every set reached the top of the rep range', () => {
    const e = { id: 'x', name: 'x', sets: 3, repMin: 8, repMax: 12, restSec: 90 };
    const sets = (reps: number[]) => reps.map((r) => ({ weight: 20, reps: r, at: 0 }));
    expect(hitTopOfRange(sets([12, 12, 12]), e)).toBe(true);
    expect(hitTopOfRange(sets([12, 12, 11]), e)).toBe(false);
    expect(hitTopOfRange(sets([12, 12]), e)).toBe(false);
  });
});

describe('timer', () => {
  it('uses timestamps, pauses, and runs into overtime', () => {
    let t = runningTimer(90, T0);
    expect(timerRemainingMs(t, T0 + 30_000)).toBe(60_000);
    t = toggleTimer(t, T0 + 30_000); // pause
    expect(timerRemainingMs(t, T0 + 999_000)).toBe(60_000);
    t = toggleTimer(t, T0 + 100_000); // resume
    expect(timerRemainingMs(t, T0 + 170_000)).toBe(-10_000);
    expect(formatClock(-10_000)).toBe('+0:10');
    expect(formatClock(90_000)).toBe('1:30');
    expect(formatClock(89_001)).toBe('1:30');
  });
});

describe('routine changes and data', () => {
  it('editing the routine mid-workout does not change the running session', () => {
    let s = startOrResume(createInitialState(), T0);
    s = { ...s, workouts: s.workouts.map((w) => (w.id === 'w1' ? { ...w, exercises: [] } : w)) };
    expect(s.session!.exercises).toHaveLength(4);
    s = doWholeWorkout(s, 10, 10);
    expect(s.history[0].exercises).toHaveLength(4);
  });

  it('finishing a deleted workout still advances safely', () => {
    let s = startOrResume(createInitialState(), T0);
    s = { ...s, workouts: s.workouts.filter((w) => w.id !== 'w1'), nextWorkoutId: 'w2' };
    s = finishWorkout(s, T0 + 1);
    expect(nextWorkout(s)?.id).toBe('w2');
  });

  it('round-trips through JSON export/import', () => {
    let s = doWholeWorkout(createInitialState(), 30, 10);
    s = startOrResume(s, T0);
    s = completeSet(s, 30, 10, T0 + 1);
    expect(parseState(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it('rejects files that are not backups and repairs bad values', () => {
    expect(() => parseState({ hello: 1 })).toThrow();
    const fixed = parseState({ workouts: [{ name: 'A', exercises: [{ name: 'B', sets: -3, repMin: 12, repMax: 5 }] }] });
    expect(fixed.workouts[0].exercises[0]).toMatchObject({ sets: 1, repMin: 12, repMax: 12 });
    expect(fixed.nextWorkoutId).toBe(fixed.workouts[0].id);
  });
});
