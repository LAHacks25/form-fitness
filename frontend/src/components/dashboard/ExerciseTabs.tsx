import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EXERCISES, type ExerciseId } from "@/lib/pose/types";
import { cn } from "@/lib/utils";

export type ExerciseKey = ExerciseId;

interface ExerciseTabsProps {
  /** Currently selected exercise key (controlled when provided). */
  selectedExercise?: ExerciseId | null;
  /** Called immediately with the selected exercise key. */
  onExerciseSelect: (exercise: ExerciseId) => void;
  className?: string;
}

/**
 * ExerciseTabs — calm horizontal segmented pill selector (UI-09).
 *
 * Phase 5+ contract (D-02): never POSTs to /api/send_string. Calls
 * onExerciseSelect immediately; VideoCard handles switching the on-device
 * evaluator or notifying the backend WebSocket mid-stream.
 */
export function ExerciseTabs({
  selectedExercise,
  onExerciseSelect,
  className,
}: ExerciseTabsProps) {
  const handleValueChange = (value: ExerciseId | string) => {
    if (!value) return;
    onExerciseSelect(value as ExerciseId);
  };

  const controlledProps =
    selectedExercise !== undefined
      ? { value: selectedExercise ?? "" }
      : {};

  return (
    <Tabs
      {...controlledProps}
      onValueChange={handleValueChange}
      className={cn("w-full sm:w-auto", className)}
    >
      <TabsList className="inline-flex !h-auto w-full flex-wrap items-center gap-0.5 rounded-lg border border-border bg-muted/60 p-1 sm:w-auto sm:flex-nowrap">
        {EXERCISES.map((exercise) => (
          <TabsTrigger
            key={exercise.id}
            value={exercise.id}
            title={`${exercise.label} — ${exercise.muscles.join(", ")}`}
            className={cn(
              "h-8 flex-1 rounded-md border border-transparent px-3.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors sm:flex-none",
              "hover:text-foreground",
              "data-active:border-border/60 data-active:bg-card data-active:text-foreground data-active:shadow-sm",
              "dark:data-active:border-border/60 dark:data-active:bg-card dark:data-active:text-foreground",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            )}
          >
            {exercise.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
