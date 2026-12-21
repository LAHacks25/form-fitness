import type { ExerciseEntry, Workout } from "./api";

export interface WorkoutTemplate {
  id: string;
  title: string;
  exercises: ExerciseEntry[];
}

export interface WeeklyProgress {
  completedThisWeek: number;
  goal: number;
  percent: number;
}

export interface WorkoutJsonBackup {
  version: 1;
  exportedAt: string;
  weeklyGoal: number;
  workouts: Workout[];
}

export interface ParsedJsonBackup {
  workouts: Omit<Workout, "id">[];
  weeklyGoal?: number;
}

export const WEEKLY_GOAL_STORAGE_KEY = "form_fitness_weekly_goal";
export const DEFAULT_WEEKLY_GOAL = 4;
export const MIN_WEEKLY_GOAL = 1;
export const MAX_WEEKLY_GOAL = 7;

export const WORKOUT_TEMPLATES: readonly WorkoutTemplate[] = [
  {
    id: "upper-body-push",
    title: "Upper Body Push",
    exercises: [
      { exercise: "Push Up", sets: 4, reps: 12 },
      { exercise: "Shoulder Press", sets: 3, reps: 10 },
    ],
  },
  {
    id: "lower-body-strength",
    title: "Lower Body Strength",
    exercises: [
      { exercise: "Squat", sets: 4, reps: 15 },
      { exercise: "Leg Raise", sets: 3, reps: 12 },
    ],
  },
  {
    id: "core-stability",
    title: "Core & Stability",
    exercises: [
      { exercise: "Leg Raise", sets: 4, reps: 12 },
      { exercise: "Push Up", sets: 3, reps: 10 },
    ],
  },
  {
    id: "full-body-express",
    title: "Full-Body Express",
    exercises: [
      { exercise: "Squat", sets: 3, reps: 12 },
      { exercise: "Push Up", sets: 3, reps: 12 },
      { exercise: "Shoulder Press", sets: 3, reps: 10 },
      { exercise: "Leg Raise", sets: 3, reps: 12 },
    ],
  },
] as const;

function clampWeeklyGoal(daysPerWeek: number): number {
  if (!Number.isFinite(daysPerWeek)) {
    return DEFAULT_WEEKLY_GOAL;
  }
  return Math.min(
    MAX_WEEKLY_GOAL,
    Math.max(MIN_WEEKLY_GOAL, Math.round(daysPerWeek))
  );
}

function escapeCsvField(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function parseLocalDate(dateStr: string): Date | null {
  if (!dateStr) return null;
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const candidate = new Date(year, month - 1, day);
    if (
      candidate.getFullYear() === year &&
      candidate.getMonth() === month - 1 &&
      candidate.getDate() === day
    ) {
      return candidate;
    }
    return null;
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Serializes workouts to RFC 4180 escaped CSV.
 * Columns: Date, Title, Exercise, Sets, Reps, Total Volume
 */
export function workoutsToCsv(workouts: Workout[]): string {
  const headers = ["Date", "Title", "Exercise", "Sets", "Reps", "Total Volume"];
  const rows: string[] = [headers.join(",")];

  for (const workout of workouts) {
    const exercises = workout.exercises ?? [];
    if (exercises.length === 0) {
      rows.push(
        [workout.date, workout.title, "", 0, 0, 0]
          .map(escapeCsvField)
          .join(",")
      );
      continue;
    }

    for (const ex of exercises) {
      const sets = Number(ex.sets) || 0;
      const reps = Number(ex.reps) || 0;
      const totalVolume = sets * reps;
      rows.push(
        [workout.date, workout.title, ex.exercise, sets, reps, totalVolume]
          .map(escapeCsvField)
          .join(",")
      );
    }
  }

  return rows.join("\r\n");
}

/**
 * Serializes workouts and weekly goal into a versioned JSON backup string.
 */
export function workoutsToJsonBackup(
  workouts: Workout[],
  weeklyGoal: number
): string {
  const payload: WorkoutJsonBackup = {
    version: 1,
    exportedAt: new Date().toISOString(),
    weeklyGoal: clampWeeklyGoal(weeklyGoal),
    workouts,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Strictly validates and parses a Form Fitness JSON backup file.
 * Throws an Error with a clean, user-friendly message on malformed input.
 */
export function parseJsonBackup(raw: string): ParsedJsonBackup {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new Error("Backup file is empty.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(
      "Invalid JSON file. Please select a valid Form Fitness backup."
    );
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Invalid backup format: expected a JSON object.");
  }

  const record = parsed as Record<string, unknown>;

  if (record.version !== 1) {
    throw new Error("Unsupported backup version. Expected version 1.");
  }

  let weeklyGoal: number | undefined;
  if (record.weeklyGoal !== undefined) {
    if (
      typeof record.weeklyGoal !== "number" ||
      !Number.isFinite(record.weeklyGoal) ||
      record.weeklyGoal < MIN_WEEKLY_GOAL ||
      record.weeklyGoal > MAX_WEEKLY_GOAL
    ) {
      throw new Error(
        "Invalid weekly goal in backup file. Expected a number between 1 and 7."
      );
    }
    weeklyGoal = Math.round(record.weeklyGoal);
  }

  if (!Array.isArray(record.workouts)) {
    throw new Error("Invalid backup file: missing workouts list.");
  }

  const workouts: Omit<Workout, "id">[] = record.workouts.map((item, idx) => {
    const label = `Workout #${idx + 1}`;
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(`${label} is malformed.`);
    }

    const w = item as Record<string, unknown>;
    if (typeof w.title !== "string" || w.title.trim().length === 0) {
      throw new Error(`${label} is missing a valid title.`);
    }

    if (
      typeof w.date !== "string" ||
      w.date.trim().length === 0 ||
      parseLocalDate(w.date) === null
    ) {
      throw new Error(`${label} has an invalid date.`);
    }

    if (!Array.isArray(w.exercises)) {
      throw new Error(`${label} is missing an exercises list.`);
    }

    const exercises: ExerciseEntry[] = w.exercises.map((exItem, exIdx) => {
      if (!exItem || typeof exItem !== "object" || Array.isArray(exItem)) {
        throw new Error(`${label}, exercise #${exIdx + 1} is malformed.`);
      }

      const ex = exItem as Record<string, unknown>;
      if (typeof ex.exercise !== "string" || ex.exercise.trim().length === 0) {
        throw new Error(
          `${label}, exercise #${exIdx + 1} is missing an exercise name.`
        );
      }

      if (
        typeof ex.sets !== "number" ||
        !Number.isFinite(ex.sets) ||
        ex.sets < 1
      ) {
        throw new Error(
          `${label}, exercise #${exIdx + 1} must have sets greater than 0.`
        );
      }

      if (
        typeof ex.reps !== "number" ||
        !Number.isFinite(ex.reps) ||
        ex.reps < 1
      ) {
        throw new Error(
          `${label}, exercise #${exIdx + 1} must have reps greater than 0.`
        );
      }

      return {
        exercise: ex.exercise.trim(),
        sets: Math.round(ex.sets),
        reps: Math.round(ex.reps),
      };
    });

    return {
      title: w.title.trim(),
      date: w.date.trim(),
      exercises,
    };
  });

  return weeklyGoal !== undefined ? { workouts, weeklyGoal } : { workouts };
}

/**
 * Triggers a client-side file download for text content (CSV, JSON, etc.).
 */
export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string
): void {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}

/**
 * Reads the persisted weekly training goal (1..7 days/week, default 4).
 */
export function getWeeklyGoal(): number {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return DEFAULT_WEEKLY_GOAL;
    }
    const raw = window.localStorage.getItem(WEEKLY_GOAL_STORAGE_KEY);
    if (raw === null || raw.trim() === "") {
      return DEFAULT_WEEKLY_GOAL;
    }
    return clampWeeklyGoal(Number(raw));
  } catch {
    return DEFAULT_WEEKLY_GOAL;
  }
}

/**
 * Persists a clamped weekly training goal (1..7 days/week) and returns the stored value.
 */
export function setWeeklyGoal(daysPerWeek: number): number {
  const clamped = clampWeeklyGoal(daysPerWeek);
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(WEEKLY_GOAL_STORAGE_KEY, String(clamped));
    }
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
  return clamped;
}

/**
 * Computes workout sessions completed in the rolling 7-day window (today and prior 6 days)
 * against the user's weekly goal.
 */
export function computeWeeklyProgress(
  workouts: Workout[],
  goal: number,
  referenceDate: Date = new Date()
): WeeklyProgress {
  const safeGoal = clampWeeklyGoal(goal);
  const endOfToday = new Date(referenceDate);
  endOfToday.setHours(23, 59, 59, 999);

  const startOfWindow = new Date(endOfToday);
  startOfWindow.setDate(endOfToday.getDate() - 6);
  startOfWindow.setHours(0, 0, 0, 0);

  let completedThisWeek = 0;
  for (const workout of workouts) {
    const workoutDate = parseLocalDate(workout.date);
    if (workoutDate && workoutDate >= startOfWindow && workoutDate <= endOfToday) {
      completedThisWeek += 1;
    }
  }

  const percent = Math.min(
    100,
    Math.round((completedThisWeek / safeGoal) * 100)
  );

  return {
    completedThisWeek,
    goal: safeGoal,
    percent,
  };
}
