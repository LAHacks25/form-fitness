export type ExerciseId = "pushups" | "legraise" | "shoulderpress" | "squats";

export type PoseEngineMode = "local" | "server";

export type FormGrade = "GOOD" | "BAD" | "READY" | "";

export interface ExerciseConfig {
  id: ExerciseId;
  label: string;
  workoutLabel: string;
  muscles: string[];
  shortCue: string;
  formChecklist: string[];
  cameraAngleTip: string;
}

export const EXERCISES: readonly ExerciseConfig[] = [
  {
    id: "pushups",
    label: "Pushups",
    workoutLabel: "Push Up",
    muscles: ["Chest", "Triceps", "Front Delts", "Core"],
    shortCue: "Brace core in a straight line and lower chest near the floor.",
    formChecklist: [
      "Keep shoulders, hips, and ankles aligned in a rigid plank",
      "Lower until elbows reach 90°–100° with elbows tucked ~45°",
      "Press smoothly to full arm extension without letting hips sag",
    ],
    cameraAngleTip: "Place camera to your side at floor level so your full body is visible.",
  },
  {
    id: "legraise",
    label: "Leg Raises",
    workoutLabel: "Leg Raise",
    muscles: ["Lower Abs", "Hip Flexors", "Core"],
    shortCue: "Press lower back flat, keep legs straight, and lift with control.",
    formChecklist: [
      "Keep knees straight throughout both the lift and the lowering phase",
      "Raise legs smoothly until hips flex past ~115°",
      "Lower slowly with core engaged without arching your lower back",
    ],
    cameraAngleTip: "Position camera to your side on the floor capturing shoulders to ankles.",
  },
  {
    id: "shoulderpress",
    label: "Shoulder Press",
    workoutLabel: "Shoulder Press",
    muscles: ["Deltoids", "Triceps", "Upper Chest", "Core"],
    shortCue: "Start at shoulder rack (~90° elbows) and press straight overhead.",
    formChecklist: [
      "Keep wrists stacked near or above shoulders at the bottom rack",
      "Lower elbows to ≤95° before driving overhead",
      "Lock out evenly above your shoulders while keeping ribs braced",
    ],
    cameraAngleTip: "Face the camera straight-on with enough room above your head for full lockout.",
  },
  {
    id: "squats",
    label: "Squats",
    workoutLabel: "Squat",
    muscles: ["Quads", "Glutes", "Hamstrings", "Core"],
    shortCue: "Drop hips to parallel with chest proud and drive through mid-foot.",
    formChecklist: [
      "Keep chest upright and avoid excessive forward torso lean",
      "Descend until knees hit parallel (≤100°)",
      "Stand tall to full hip and knee extension at the top of each rep",
    ],
    cameraAngleTip: "Angle camera 45°–90° to your side so head, hips, knees, and ankles stay in frame.",
  },
] as const;

export function getExerciseConfig(id: ExerciseId): ExerciseConfig {
  const found = EXERCISES.find((exercise) => exercise.id === id);
  return found ?? EXERCISES[0];
}

export interface PoseFrameResult {
  reps: number;
  goodReps: number;
  grade: FormGrade;
  feedback: string;
  keypoints: number[][];
  primaryAngle?: number;
  fps?: number;
  engine: PoseEngineMode;
  isPaddedSquare?: boolean;
}
