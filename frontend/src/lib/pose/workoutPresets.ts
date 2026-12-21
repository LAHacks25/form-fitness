import type { ExerciseEntry } from "@/lib/api";
import { getExerciseConfig, type ExerciseId } from "./types";

export interface GuidedBlock {
  /** Exercise to perform during this set/block */
  exercise: ExerciseId;
  /** Target number of reps to complete this set */
  targetReps: number;
  /** Rest period in seconds after completing this set */
  restSeconds: number;
}

export interface GuidedWorkoutPlan {
  id: string;
  name: string;
  description: string;
  /** True for open/freeform mode without fixed set targets */
  isFreeform?: boolean;
  /** Ordered sequence of sets/blocks in the plan */
  blocks: GuidedBlock[];
}

export interface CompletedGuidedBlock {
  blockIndex: number;
  exercise: ExerciseId;
  reps: number;
  goodReps: number;
  targetReps: number;
}

export interface CustomPlanOptions {
  exercise: ExerciseId;
  sets: number;
  targetReps: number;
  restSeconds: number;
  name?: string;
}

function repeatBlock(
  exercise: ExerciseId,
  sets: number,
  targetReps: number,
  restSeconds: number
): GuidedBlock[] {
  return Array.from({ length: sets }, () => ({
    exercise,
    targetReps,
    restSeconds,
  }));
}

export const FREEFORM_PLAN: GuidedWorkoutPlan = {
  id: "freeform",
  name: "Freeform",
  description: "Open session — train at your own pace with no fixed set targets.",
  isFreeform: true,
  blocks: [],
};

export const FREEFORM = FREEFORM_PLAN;

export const GUIDED_WORKOUT_PRESETS: readonly GuidedWorkoutPlan[] = [
  FREEFORM_PLAN,
  {
    id: "pushup-builder",
    name: "Pushup Builder",
    description: "3 sets × 10 Pushups · 45s rest",
    blocks: repeatBlock("pushups", 3, 10, 45),
  },
  {
    id: "lower-body-strength",
    name: "Lower Body Strength",
    description: "3 sets × 12 Squats · 60s rest",
    blocks: repeatBlock("squats", 3, 12, 60),
  },
  {
    id: "core-burner",
    name: "Core Burner",
    description: "3 sets × 12 Leg Raises · 45s rest",
    blocks: repeatBlock("legraise", 3, 12, 45),
  },
  {
    id: "full-body-circuit",
    name: "Full-Body Circuit",
    description: "Pushups → Squats → Leg Raises → Shoulder Press · 45s rest",
    blocks: [
      { exercise: "pushups", targetReps: 10, restSeconds: 45 },
      { exercise: "squats", targetReps: 12, restSeconds: 45 },
      { exercise: "legraise", targetReps: 10, restSeconds: 45 },
      { exercise: "shoulderpress", targetReps: 10, restSeconds: 45 },
    ],
  },
] as const;

export function getWorkoutPreset(id: string): GuidedWorkoutPlan {
  return (
    GUIDED_WORKOUT_PRESETS.find((preset) => preset.id === id) ?? FREEFORM_PLAN
  );
}

/**
 * Build a custom guided multi-set plan with sanitized bounds.
 */
export function createCustomWorkoutPlan(
  options: CustomPlanOptions
): GuidedWorkoutPlan {
  const safeSets = Math.min(10, Math.max(1, Math.round(options.sets)));
  const safeReps = Math.min(100, Math.max(1, Math.round(options.targetReps)));
  const safeRest = Math.min(300, Math.max(0, Math.round(options.restSeconds)));
  const config = getExerciseConfig(options.exercise);
  const name = options.name?.trim() || `Custom ${config.label}`;

  return {
    id: `custom-${options.exercise}-${safeSets}x${safeReps}-${safeRest}`,
    name,
    description: `${safeSets} ${safeSets === 1 ? "set" : "sets"} × ${safeReps} ${config.label}${safeRest > 0 ? ` · ${safeRest}s rest` : " · no rest"}`,
    isFreeform: false,
    blocks: repeatBlock(options.exercise, safeSets, safeReps, safeRest),
  };
}

/**
 * Aggregate completed guided blocks into Workout Log exercise entries while
 * preserving exact total reps (sets × reps matches completed reps).
 */
export function summarizeCompletedBlocks(
  blocks: readonly CompletedGuidedBlock[]
): ExerciseEntry[] {
  const grouped = new Map<string, ExerciseEntry>();

  for (const block of blocks) {
    if (block.reps <= 0) continue;
    const key = `${block.exercise}:${block.reps}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.sets += 1;
    } else {
      const config = getExerciseConfig(block.exercise);
      grouped.set(key, {
        exercise: config.workoutLabel,
        sets: 1,
        reps: block.reps,
      });
    }
  }

  return Array.from(grouped.values());
}
