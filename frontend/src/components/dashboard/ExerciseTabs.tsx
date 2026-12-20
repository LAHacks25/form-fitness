import { Activity, ArrowUpDown, Dumbbell, Flame, type LucideIcon } from "lucide-react";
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

const ICON_BY_EXERCISE: Record<ExerciseId, LucideIcon> = {
  pushups: Flame,
  legraise: ArrowUpDown,
  shoulderpress: Dumbbell,
  squats: Activity,
};

/**
 * ExerciseTabs — 4-exercise controlled shadcn Tabs selector (UI-09).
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
      className={cn("w-full", className)}
    >
      <TabsList className="grid h-auto w-full grid-cols-2 gap-1.5 rounded-xl border border-border bg-card p-1.5 sm:grid-cols-4">
        {EXERCISES.map((exercise) => {
          const Icon = ICON_BY_EXERCISE[exercise.id];
          const subtitle = exercise.muscles.slice(0, 3).join(" · ");
          return (
            <TabsTrigger
              key={exercise.id}
              value={exercise.id}
              title={`${exercise.label} — ${exercise.muscles.join(", ")}`}
              className={cn(
                "group flex h-auto flex-col items-start justify-center gap-0.5 rounded-lg border border-transparent px-3 py-2.5 text-left transition-all",
                "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                "data-active:border-primary/60 data-active:bg-primary data-active:text-primary-foreground data-active:shadow-md",
                "dark:data-active:border-primary/60 dark:data-active:bg-primary dark:data-active:text-primary-foreground"
              )}
            >
              <span className="flex items-center gap-2 text-sm font-semibold leading-tight">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{exercise.label}</span>
              </span>
              <span className="pl-6 text-[11px] font-normal leading-tight text-muted-foreground group-data-active:text-primary-foreground/80">
                {subtitle}
              </span>
            </TabsTrigger>
          );
        })}
      </TabsList>
    </Tabs>
  );
}
