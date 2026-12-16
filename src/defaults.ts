import type { Exercise, Workout } from './types';

const COMPOUND = 180;
const ISOLATION = 90;

const ex = (id: string, name: string, sets: number, repMin: number, repMax: number, restSec: number): Exercise => ({
  id,
  name,
  sets,
  repMin,
  repMax,
  restSec,
});

export function defaultWorkouts(): Workout[] {
  return [
    {
      id: 'w1',
      name: 'Back + Side Delts + Biceps',
      exercises: [
        ex('lat-pulldown', 'Lat pulldowns', 4, 8, 12, COMPOUND),
        ex('cs-db-row', 'Chest-supported dumbbell rows', 4, 8, 12, COMPOUND),
        ex('db-lateral-raise', 'Dumbbell lateral raises', 3, 12, 20, ISOLATION),
        ex('incline-db-curl', 'Incline dumbbell curls', 3, 8, 12, ISOLATION),
      ],
    },
    {
      id: 'w2',
      name: 'Shoulders + Chest + Triceps',
      exercises: [
        ex('db-shoulder-press', 'Dumbbell shoulder press', 3, 6, 10, COMPOUND),
        ex('db-lateral-raise', 'Dumbbell lateral raises', 3, 12, 20, ISOLATION),
        ex('incline-smith-press', 'Incline Smith machine press', 3, 8, 12, COMPOUND),
        ex('oh-db-triceps-ext', 'Overhead dumbbell triceps extensions', 3, 10, 15, ISOLATION),
      ],
    },
    {
      id: 'w3',
      name: 'Legs + Abs',
      exercises: [
        ex('smith-squat', 'Smith machine squats', 3, 8, 12, COMPOUND),
        ex('db-rdl', 'Dumbbell Romanian deadlifts', 3, 8, 12, COMPOUND),
        ex('standing-calf-raise', 'Standing calf raises', 3, 12, 20, ISOLATION),
        ex('weighted-crunch', 'Weighted crunches', 3, 12, 20, ISOLATION),
      ],
    },
    {
      id: 'w4',
      name: 'Back + Rear Delts + Traps + Biceps',
      exercises: [
        ex('lat-pulldown', 'Lat pulldowns', 4, 8, 12, COMPOUND),
        ex('cs-db-row', 'Chest-supported dumbbell rows', 4, 8, 12, COMPOUND),
        ex('db-reverse-fly', 'Dumbbell reverse flyes', 3, 12, 20, ISOLATION),
        ex('db-shrug', 'Dumbbell shrugs', 3, 10, 15, ISOLATION),
        ex('hammer-curl', 'Hammer curls', 3, 10, 15, ISOLATION),
      ],
    },
    {
      id: 'w5',
      name: 'Shoulders + Chest + Triceps',
      exercises: [
        ex('db-lateral-raise', 'Dumbbell lateral raises', 4, 12, 20, ISOLATION),
        ex('db-reverse-fly', 'Dumbbell reverse flyes', 3, 12, 20, ISOLATION),
        ex('incline-smith-press', 'Incline Smith machine press', 3, 8, 12, COMPOUND),
        ex('lying-db-triceps-ext', 'Lying dumbbell triceps extensions', 3, 10, 15, ISOLATION),
      ],
    },
  ];
}
