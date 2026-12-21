import { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ListChecks,
  Plus,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EXERCISES, getExerciseConfig, type ExerciseId } from "@/lib/pose/types";
import {
  createCustomWorkoutPlan,
  GUIDED_WORKOUT_PRESETS,
  type CompletedGuidedBlock,
  type GuidedWorkoutPlan,
} from "@/lib/pose/workoutPresets";
import { cn } from "@/lib/utils";

export interface GuidedSessionBarProps {
  activePlan: GuidedWorkoutPlan;
  currentBlockIndex: number;
  completedBlocks: readonly CompletedGuidedBlock[];
  currentSetReps: number;
  isResting: boolean;
  restSecondsRemaining: number;
  restTotalSeconds: number;
  planCompleted: boolean;
  defaultExercise: ExerciseId | null;
  onSelectPlan: (plan: GuidedWorkoutPlan) => void;
  onSkipRest: () => void;
  onExtendRest: (extraSeconds: number) => void;
  onRestartPlan: () => void;
  className?: string;
}

function formatRestClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/**
 * GuidedSessionBar — calm, minimalist collapsible bar for selecting Freeform
 * or a Guided multi-set plan (including custom sets × reps + rest timer),
 * tracking current set progress, and showing the between-set Rest Countdown.
 */
export function GuidedSessionBar({
  activePlan,
  currentBlockIndex,
  completedBlocks,
  currentSetReps,
  isResting,
  restSecondsRemaining,
  restTotalSeconds,
  planCompleted,
  defaultExercise,
  onSelectPlan,
  onSkipRest,
  onExtendRest,
  onRestartPlan,
  className,
}: GuidedSessionBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [showCustomBuilder, setShowCustomBuilder] = useState(false);

  // Custom plan builder fields
  const [customExercise, setCustomExercise] = useState<ExerciseId>(
    defaultExercise ?? "pushups"
  );
  const [customSets, setCustomSets] = useState<number>(3);
  const [customReps, setCustomReps] = useState<number>(10);
  const [customRest, setCustomRest] = useState<number>(45);

  const isGuided = !activePlan.isFreeform && activePlan.blocks.length > 0;
  const totalSets = activePlan.blocks.length;
  const activeBlock =
    isGuided && !planCompleted
      ? (activePlan.blocks[currentBlockIndex] ?? null)
      : null;
  const nextBlock =
    isGuided && currentBlockIndex + 1 < totalSets
      ? activePlan.blocks[currentBlockIndex + 1]
      : null;

  const activeExerciseLabel = activeBlock
    ? getExerciseConfig(activeBlock.exercise).label
    : null;
  const nextExerciseLabel = nextBlock
    ? getExerciseConfig(nextBlock.exercise).label
    : null;

  const restProgressPct =
    restTotalSeconds > 0
      ? Math.min(100, Math.max(0, (restSecondsRemaining / restTotalSeconds) * 100))
      : 0;

  const handleChoosePreset = (preset: GuidedWorkoutPlan) => {
    onSelectPlan(preset);
    setShowCustomBuilder(false);
    setExpanded(false);
  };

  const handleOpenCustomBuilder = () => {
    if (!showCustomBuilder && defaultExercise) {
      setCustomExercise(defaultExercise);
    }
    setShowCustomBuilder((prev) => !prev);
  };

  const handleStartCustomPlan = () => {
    const plan = createCustomWorkoutPlan({
      exercise: customExercise,
      sets: customSets,
      targetReps: customReps,
      restSeconds: customRest,
    });
    onSelectPlan(plan);
    setShowCustomBuilder(false);
    setExpanded(false);
  };

  const isCustomActive = activePlan.id.startsWith("custom-");

  return (
    <section
      aria-label="Guided workout session"
      className={cn("space-y-2.5", className)}
    >
      {/* Compact bar + collapsible plan selector */}
      <div className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          {/* Left status summary */}
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            {planCompleted && isGuided ? (
              <>
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-[#B8E600]"
                  aria-hidden="true"
                />
                <span className="font-medium text-foreground">
                  {activePlan.name} complete
                </span>
                <span className="opacity-40" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums text-muted-foreground">
                  {completedBlocks.length} of {totalSets} sets done
                </span>
              </>
            ) : isGuided && activeBlock ? (
              <>
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full bg-[#B8E600]"
                />
                <span className="font-medium text-foreground">
                  {activePlan.name}
                </span>
                <span className="opacity-40" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums text-foreground/90">
                  Set {currentBlockIndex + 1} of {totalSets}
                </span>
                <span className="opacity-40" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums text-muted-foreground">
                  Target {activeBlock.targetReps} reps
                </span>
                {activeExerciseLabel && (
                  <>
                    <span className="hidden opacity-40 sm:inline" aria-hidden="true">
                      ·
                    </span>
                    <span className="hidden text-muted-foreground sm:inline">
                      {activeExerciseLabel}
                    </span>
                  </>
                )}
              </>
            ) : (
              <>
                <ListChecks
                  className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="font-medium text-foreground">Freeform</span>
                <span className="opacity-40" aria-hidden="true">
                  ·
                </span>
                <span className="text-muted-foreground">
                  Open session or pick a guided multi-set plan
                </span>
              </>
            )}
          </div>

          {/* Right compact controls + progress ticks */}
          <div className="flex shrink-0 items-center gap-3">
            {isGuided && (
              <div
                aria-label={`Set progress: ${completedBlocks.length} of ${totalSets} completed`}
                className="hidden items-center gap-1 sm:flex"
              >
                {activePlan.blocks.map((block, idx) => {
                  const isDone = idx < completedBlocks.length || planCompleted;
                  const isCurrent =
                    !planCompleted && !isResting && idx === currentBlockIndex;
                  const pct = isCurrent
                    ? Math.min(
                        100,
                        Math.round((currentSetReps / Math.max(1, block.targetReps)) * 100)
                      )
                    : 0;
                  return (
                    <span
                      key={`${activePlan.id}-step-${idx}`}
                      className="relative h-1.5 w-6 overflow-hidden rounded-full bg-muted"
                    >
                      {isDone ? (
                        <span className="block h-full w-full bg-[#B8E600]" />
                      ) : isCurrent ? (
                        <span
                          className="block h-full bg-foreground/75 transition-all duration-200"
                          style={{ width: `${Math.max(12, pct)}%` }}
                        />
                      ) : null}
                    </span>
                  );
                })}
              </div>
            )}

            {planCompleted && isGuided && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onRestartPlan}
                className="h-7 gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Restart</span>
              </Button>
            )}

            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <span>{expanded ? "Hide plans" : isGuided ? "Change plan" : "Guided plans"}</span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 transition-transform duration-200",
                  expanded && "rotate-180"
                )}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {/* Collapsible plan selector drawer */}
        {expanded && (
          <div className="space-y-3 border-t border-border px-4 py-3.5">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {GUIDED_WORKOUT_PRESETS.map((preset) => {
                const selected = preset.id === activePlan.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleChoosePreset(preset)}
                    aria-pressed={selected}
                    className={cn(
                      "flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                      selected
                        ? "border-foreground/30 bg-muted/70 text-foreground"
                        : "border-border bg-muted/20 text-foreground/85 hover:border-foreground/20 hover:bg-muted/50"
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-xs font-medium text-foreground">
                        {preset.name}
                      </span>
                      {selected && (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 rounded-full bg-[#B8E600]"
                        />
                      )}
                    </div>
                    <span className="text-[11px] leading-snug text-muted-foreground">
                      {preset.description}
                    </span>
                  </button>
                );
              })}

              {/* Custom target builder toggle card */}
              <button
                type="button"
                onClick={handleOpenCustomBuilder}
                aria-expanded={showCustomBuilder}
                className={cn(
                  "flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                  showCustomBuilder || isCustomActive
                    ? "border-foreground/30 bg-muted/70 text-foreground"
                    : "border-border bg-muted/20 text-foreground/85 hover:border-foreground/20 hover:bg-muted/50"
                )}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <SlidersHorizontal className="h-3 w-3 opacity-75" aria-hidden="true" />
                    <span>Custom target</span>
                  </span>
                  {isCustomActive && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-[#B8E600]"
                    />
                  )}
                </div>
                <span className="text-[11px] leading-snug text-muted-foreground">
                  Choose exercise, sets × reps, and rest duration
                </span>
              </button>
            </div>

            {/* Inline custom plan builder */}
            {showCustomBuilder && (
              <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-3.5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Exercise
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {EXERCISES.map((ex) => (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => setCustomExercise(ex.id)}
                        aria-pressed={customExercise === ex.id}
                        className={cn(
                          "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                          customExercise === ex.id
                            ? "border-foreground/30 bg-card text-foreground"
                            : "border-border bg-transparent text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {ex.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-end gap-3">
                  <label className="space-y-1 text-[11px] font-medium text-muted-foreground">
                    <span className="block">Sets</span>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={customSets}
                      onChange={(e) =>
                        setCustomSets(
                          Math.min(10, Math.max(1, Number(e.target.value) || 1))
                        )
                      }
                      className="h-8 w-16 rounded-md border border-border bg-card px-2 font-mono text-xs tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    />
                  </label>

                  <label className="space-y-1 text-[11px] font-medium text-muted-foreground">
                    <span className="block">Target reps</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={customReps}
                      onChange={(e) =>
                        setCustomReps(
                          Math.min(100, Math.max(1, Number(e.target.value) || 1))
                        )
                      }
                      className="h-8 w-20 rounded-md border border-border bg-card px-2 font-mono text-xs tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    />
                  </label>

                  <label className="space-y-1 text-[11px] font-medium text-muted-foreground">
                    <span className="block">Rest (sec)</span>
                    <input
                      type="number"
                      min={0}
                      max={300}
                      step={5}
                      value={customRest}
                      onChange={(e) =>
                        setCustomRest(
                          Math.min(300, Math.max(0, Number(e.target.value) || 0))
                        )
                      }
                      className="h-8 w-20 rounded-md border border-border bg-card px-2 font-mono text-xs tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    />
                  </label>

                  <Button
                    type="button"
                    size="sm"
                    onClick={handleStartCustomPlan}
                    className="h-8 rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                  >
                    Start custom plan
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Clean Rest Countdown banner shown between target sets */}
      {isResting && nextBlock && (
        <div
          role="status"
          aria-live="polite"
          className="relative overflow-hidden rounded-xl border border-border bg-card px-4 py-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5 text-sm">
              <Timer
                className="h-4 w-4 shrink-0 text-[#B8E600]"
                aria-hidden="true"
              />
              <p className="truncate text-foreground">
                <span className="font-medium">Rest </span>
                <span className="font-mono font-semibold tabular-nums text-[#B8E600]">
                  {formatRestClock(restSecondsRemaining)}
                </span>
                <span className="mx-2 text-muted-foreground" aria-hidden="true">
                  —
                </span>
                <span className="text-muted-foreground">
                  Next: Set{" "}
                  <span className="font-mono tabular-nums text-foreground">
                    {currentBlockIndex + 2}
                  </span>{" "}
                  of{" "}
                  <span className="font-mono tabular-nums text-foreground">
                    {totalSets}
                  </span>
                  {nextExerciseLabel ? ` · ${nextExerciseLabel}` : ""}
                </span>
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onExtendRest(15)}
                className="h-8 gap-1 rounded-lg border border-border px-2.5 font-mono text-xs tabular-nums text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>15s</span>
              </Button>

              <Button
                type="button"
                size="sm"
                onClick={onSkipRest}
                className="h-8 gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Skip Rest</span>
              </Button>
            </div>
          </div>

          {/* Subtle bottom rest progress bar */}
          <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-[#B8E600] transition-all duration-500"
              style={{ width: `${restProgressPct}%` }}
            />
          </div>
        </div>
      )}
    </section>
  );
}
