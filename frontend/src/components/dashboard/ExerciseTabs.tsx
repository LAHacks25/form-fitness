import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

type ExerciseKey = "pushups" | "legraise" | "shoulderpress";

interface ExerciseTabsProps {
  /** Called with the selected exercise key after successful POST. */
  onExerciseSelect: (exercise: ExerciseKey) => void;
}

const EXERCISES: { value: ExerciseKey; label: string }[] = [
  { value: "pushups", label: "Pushups" },
  { value: "legraise", label: "Leg Raises" },
  { value: "shoulderpress", label: "Shoulder Press" },
];

/**
 * ExerciseTabs — 3-pill shadcn Tabs exercise selector (UI-09).
 * Replaces the <select> from the old dashboard.tsx.
 * On tab change: POSTs the literal exercise key to /api/send_string,
 * then calls onExerciseSelect with the key.
 *
 * Literal POST values: "pushups" | "legraise" | "shoulderpress"
 * (backend keys on these exact strings — do NOT change them).
 */
export function ExerciseTabs({ onExerciseSelect }: ExerciseTabsProps) {
  const handleValueChange = (value: ExerciseKey | string) => {
    if (!value) return;

    const exerciseKey = value as ExerciseKey;

    // POST the literal exercise key to /api/send_string (preserving existing contract)
    fetch("/api/send_string", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: exerciseKey }),
    })
      .then((response) => {
        if (!response.ok) throw new Error("Network response was not ok");
        return response.json();
      })
      .then(() => {
        onExerciseSelect(exerciseKey);
      })
      .catch((error) => {
        console.error("Error posting exercise selection:", error);
        // Still notify parent so the UI can respond even if POST fails
        onExerciseSelect(exerciseKey);
      });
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
