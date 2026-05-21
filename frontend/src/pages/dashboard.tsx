import { useState, useEffect } from "react";
import { VideoCard } from "@/components/dashboard/VideoCard";
import { RepCounter } from "@/components/dashboard/RepCounter";
import { GradeBadge } from "@/components/dashboard/GradeBadge";
import { GradeSparkline } from "@/components/dashboard/GradeSparkline";
import { ExerciseTabs } from "@/components/dashboard/ExerciseTabs";
import { useExerciseStream } from "@/hooks/useExerciseStream";

type ExerciseKey = "pushups" | "legraise" | "shoulderpress";

/**
 * Dashboard page — hero centerpiece (D-09).
 * Two-column split: VideoCard (left) + rep/grade panel (right).
 * Stacks vertically on mobile (grid-cols-1), side-by-side on sm+ (sm:grid-cols-2).
 *
 * Layout contract (UI-06):
 *   - Left: VideoCard (MJPEG feed, state machine, glassmorphism ONLY on overlay badge)
 *   - Right: rep counter (text-7xl, spring pulse) + grade badge + sparkline
 *   - ExerciseTabs above the split (3-pill selector → POST /api/send_string)
 *
 * UI-16: content cards are solid bg-zinc-800; ONLY the VideoCard overlay badge uses
 * backdrop-blur (handled inside VideoCard.tsx).
 */
export default function Dashboard() {
  const [selectedExercise, setSelectedExercise] = useState<ExerciseKey | null>(null);
  const [streamActive, setStreamActive] = useState(false);

  // Accumulate grade history for sparkline (1 = GOOD, 0 = BAD)
  const [gradeHistory, setGradeHistory] = useState<{ v: number }[]>([]);

  const { data, connected } = useExerciseStream(streamActive);

  // Build grade sparkline history when new grade arrives from SSE
  useEffect(() => {
    if (!data.grade) return;
    setGradeHistory((prev) => {
      const v = data.grade === "GOOD" ? 1 : 0;
      const newHistory = [...prev, { v }];
      // Keep last 30 entries for the sparkline
      return newHistory.length > 30 ? newHistory.slice(-30) : newHistory;
    });
  }, [data.grade, data.reps]); // Update on each new rep (reps change on grade events)

  const handleExerciseSelect = (exercise: ExerciseKey) => {
    setSelectedExercise(exercise);
    // Reset grade history when switching exercise
    setGradeHistory([]);
    // Activate the stream once an exercise is selected
    setStreamActive(true);
  };

  const exerciseLabel =
    selectedExercise === "pushups"
      ? "Pushups"
      : selectedExercise === "legraise"
      ? "Leg Raises"
      : selectedExercise === "shoulderpress"
      ? "Shoulder Press"
      : null;

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Page heading */}
      <div>
        <h1 className="text-2xl font-semibold text-foreground">Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Select an exercise and start your form coaching session.
        </p>
      </div>

      {/* Exercise selector — 3-pill Tabs (UI-09) */}
      <ExerciseTabs onExerciseSelect={handleExerciseSelect} />

      {/* Hero split layout — VideoCard (left) + rep/grade panel (right) (UI-06) */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {/* Left: VideoCard with MJPEG feed state machine */}
        <div className="min-h-[320px]">
          <VideoCard
            active={selectedExercise !== null}
            grade={data.grade}
          />
        </div>

        {/* Right: rep counter + grade badge + sparkline — solid bg-zinc-800 (UI-16) */}
        <div className="flex flex-col gap-4 bg-zinc-800 rounded-2xl shadow-lg p-6">
          {/* Exercise label */}
          {exerciseLabel && (
            <div className="text-sm text-muted-foreground font-medium uppercase tracking-wider">
              {exerciseLabel}
            </div>
          )}

          {/* Rep counter — text-7xl font-black tabular-nums + spring pulse (UI-07) */}
          <div className="flex flex-col items-center gap-2 flex-1 justify-center py-4">
            <div className="text-sm text-muted-foreground font-medium">Reps</div>
            <RepCounter reps={data.reps} />
            <div className="text-sm text-muted-foreground">
              {data.goodReps} good
            </div>
          </div>

          {/* Grade badge — GOOD→green / BAD→red / else→yellow (UI-08) */}
          <div className="flex flex-col items-center gap-2">
            <div className="text-sm text-muted-foreground font-medium">Form Grade</div>
            <GradeBadge grade={data.grade} />
          </div>

          {/* Grade sparkline — axis-free recharts, Skeleton while empty (D-13) */}
          <div>
            <div className="text-xs text-muted-foreground mb-2">Form history</div>
            <GradeSparkline data={gradeHistory} />
          </div>

          {/* Stream connection indicator */}
          {streamActive && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  connected ? "bg-green-500" : "bg-zinc-500"
                }`}
              />
              {connected ? "Live" : "Connecting…"}
            </div>
          )}

          {/* Idle state copy when no exercise selected */}
          {!selectedExercise && (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-sm text-muted-foreground text-center max-w-xs">
                Pick an exercise above to start tracking your reps and form grade.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
