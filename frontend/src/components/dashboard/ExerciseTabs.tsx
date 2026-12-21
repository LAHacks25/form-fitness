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
 * ExerciseTabs — 4-movement flush hardware segmented selector (UI-09).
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
      <TabsList className="grid !h-auto w-full grid-cols-2 gap-px overflow-hidden rounded-sm border border-border bg-border p-0 lg:grid-cols-4">
        {EXERCISES.map((exercise, idx) => {
          const indexTag = String(idx + 1).padStart(2, "0");
          const subtitle = exercise.muscles.slice(0, 3).join(" / ");
          return (
            <TabsTrigger
              key={exercise.id}
              value={exercise.id}
              title={`${exercise.label} — ${exercise.muscles.join(", ")}`}
              className={cn(
                "group/tab relative flex !h-auto w-full flex-col items-start justify-between gap-1 rounded-none border-0 bg-[#121214] px-4 py-3 text-left transition-colors",
                "text-[#8A8A93] hover:bg-[#161619] hover:text-[#F4F4F0]",
                "data-active:bg-[#18181B] data-active:text-[#F4F4F0] data-active:shadow-none",
                "dark:data-active:border-transparent dark:data-active:bg-[#18181B] dark:data-active:text-[#F4F4F0]",
                "focus-visible:z-10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4FF00]"
              )}
            >
              {/* Razor-sharp 2px top Volt active indicator bar */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#D4FF00] opacity-0 transition-opacity group-data-active/tab:opacity-100"
              />

              <div className="flex w-full items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold tracking-widest text-[#8A8A93] transition-colors group-data-active/tab:text-[#D4FF00]">
                  {indexTag}
                </span>
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-none bg-[#242428] transition-colors group-data-active/tab:bg-[#D4FF00]"
                />
              </div>

              <span className="font-heading text-lg font-bold uppercase leading-none tracking-wide text-[#F4F4F0]">
                {exercise.label}
              </span>

              <span className="w-full truncate font-mono text-[10px] uppercase tracking-wider text-[#8A8A93] group-data-active/tab:text-[#F4F4F0]/75">
                {subtitle}
              </span>
            </TabsTrigger>
          );
        })}
      </TabsList>
    </Tabs>
  );
}
