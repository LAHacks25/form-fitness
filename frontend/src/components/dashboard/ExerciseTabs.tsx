import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

type ExerciseKey = "pushups" | "legraise" | "shoulderpress";

interface ExerciseTabsProps {
  /** Called with the selected exercise key. */
  onExerciseSelect: (exercise: ExerciseKey) => void;
}

const EXERCISES: { value: ExerciseKey; label: string }[] = [
  { value: "pushups", label: "Pushups" },
  { value: "legraise", label: "Leg Raises" },
  { value: "shoulderpress", label: "Shoulder Press" },
];

/**
 * ExerciseTabs — 3-pill shadcn Tabs exercise selector (UI-09).
 *
 * Phase 5 change (D-02): the /api/send_string POST is REMOVED.
 * Exercise selection is now delivered to the backend via the WS connect message
 * (VideoCard sends {"exercise": "pushups"} on WS open). This component only calls
 * onExerciseSelect; VideoCard owns the WS connect lifecycle.
 *
 * Literal keys: "pushups" | "legraise" | "shoulderpress" (backend keys on these exact strings).
 */
export function ExerciseTabs({ onExerciseSelect }: ExerciseTabsProps) {
  const handleValueChange = (value: ExerciseKey | string) => {
    if (!value) return;
    // D-02: no POST to /api/send_string — exercise name flows into WS connect message
    onExerciseSelect(value as ExerciseKey);
  };

  return (
    <Tabs onValueChange={handleValueChange}>
      <TabsList>
        {EXERCISES.map(({ value, label }) => (
          <TabsTrigger key={value} value={value}>
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
