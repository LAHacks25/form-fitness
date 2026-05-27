import { useState, useEffect, useCallback, useRef } from "react";
import { VideoCard } from "@/components/dashboard/VideoCard";
import { RepCounter } from "@/components/dashboard/RepCounter";
import { GradeBadge } from "@/components/dashboard/GradeBadge";
import { GradeSparkline } from "@/components/dashboard/GradeSparkline";
import { ExerciseTabs } from "@/components/dashboard/ExerciseTabs";
import {
  useWorkoutSession,
  type MetricsUpdate,
} from "@/hooks/useWorkoutSession";

type ExerciseKey = "pushups" | "legraise" | "shoulderpress";

/**
 * Dashboard page — hero centerpiece (D-09).
 * Two-column split: VideoCard (left) + rep/grade panel (right).
 *
 * Phase 5 changes:
 *   - useExerciseStream replaced by useWorkoutSession (WS-backed via VideoCard onMetrics)
 *   - VideoCard no longer receives a grade prop — it fires onMetrics callback
 *   - VideoCard receives exerciseName to pass in the WS connect message (D-05)
 *   - ExerciseTabs no longer POSTs to /api/send_string (D-02)
 *   - RepCounter driven from cumulativeReps (D-06: never resets on reconnect)
 *   - Connection indicator: green Live / amber pulse Reconnecting / zinc Disconnected
 *
 * UI-16: content cards are solid bg-zinc-800; ONLY VideoCard overlay badge uses backdrop-blur.
 *
 * VideoCard owns the single WS connection to /api/pose.
 * useWorkoutSession accumulates metrics from VideoCard's onMetrics callback.
 */
export default function Dashboard() {
  const [selectedExercise, setSelectedExercise] = useState<ExerciseKey | null>(null);
  const [streamActive, setStreamActive] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [wsReconnecting, setWsReconnecting] = useState(false);

  // Accumulate grade history for sparkline (1 = GOOD, 0 = BAD)
  const [gradeHistory, setGradeHistory] = useState<{ v: number }[]>([]);

  const session = useWorkoutSession(streamActive, selectedExercise ?? "");

  // CR-02: track real WS connected state via a ref so handleMetrics can read it
  // without creating a stale closure (the ref is always current on every render).
  const wsConnectedRef = useRef(false);

  // CR-02: stable ref to ingestMetrics so callbacks below don't recreate every
  // time the session state object changes identity (ingestMetrics itself is
  // stable — its useCallback dep is [active] inside useWorkoutSession).
  const ingestMetricsRef = useRef(session.ingestMetrics);
  useEffect(() => { ingestMetricsRef.current = session.ingestMetrics; }, [session.ingestMetrics]);

  // Wire VideoCard's onConnectionChange → useWorkoutSession boundary detection.
  // Called by VideoCard on WS open (true) and WS close/drop (false).
  const handleConnectionChange = useCallback(
    (connected: boolean) => {
      wsConnectedRef.current = connected;
      setWsConnected(connected);
      setWsReconnecting(!connected);
      // Signal the connection state change to the hook so it can reset the
      // per-connection baseline on the false → true boundary (D-06 / CR-02).
      ingestMetricsRef.current({
        grade: "",
        reps: 0,
        goodReps: 0,
        keypoints: [],
        connected,
      });
    },
    [] // stable: reads from refs only
  );

  // Wire VideoCard's onMetrics to useWorkoutSession's ingestMetrics.
  // connected is read from the ref so this closure never goes stale.
  const handleMetrics = useCallback(
    (metrics: {
      grade: string;
      reps: number;
      goodReps: number;
      keypoints: number[][];
    }) => {
      const update: MetricsUpdate = {
        ...metrics,
        // CR-02: use the real connected state, not a hardcoded true
        connected: wsConnectedRef.current,
      };
      ingestMetricsRef.current(update);
    },
    [] // stable: reads from refs only
  );

  // Build grade sparkline history when new grade arrives
  useEffect(() => {
    if (!session.grade) return;
    setGradeHistory((prev) => {
      const v = session.grade === "GOOD" ? 1 : 0;
      const newHistory = [...prev, { v }];
      return newHistory.length > 30 ? newHistory.slice(-30) : newHistory;
    });
  }, [session.grade, session.reps]);

  const handleExerciseSelect = (exercise: ExerciseKey) => {
    setSelectedExercise(exercise);
    // Reset grade history when switching exercise
    setGradeHistory([]);
    // Activate the WS session once an exercise is selected
    setStreamActive(true);
    wsConnectedRef.current = false;
    setWsConnected(false);
    setWsReconnecting(false);
  };

  const exerciseLabel =
    selectedExercise === "pushups"
      ? "Pushups"
      : selectedExercise === "legraise"
      ? "Leg Raises"
      : selectedExercise === "shoulderpress"
      ? "Shoulder Press"
      : null;

  // Connection indicator state per UI-SPEC:
  // streaming → green "Live"
  // reconnecting → amber pulse "Reconnecting… (N/5)"
  // disconnected/inactive → zinc "Disconnected" (or not rendered when idle)
  const connectionIndicator = wsReconnecting
    ? { dot: "bg-amber-500 animate-pulse", label: "Reconnecting…" }
    : wsConnected
    ? { dot: "bg-green-500", label: "Live" }
    : streamActive
    ? { dot: "bg-zinc-500 animate-pulse", label: "Connecting…" }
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
        {/* Left: VideoCard — getUserMedia + WS + skeleton overlay (Phase 5) */}
        <div className="min-h-[320px]">
          <VideoCard
            active={selectedExercise !== null}
            exerciseName={selectedExercise ?? ""}
            onMetrics={handleMetrics}
            onConnectionChange={handleConnectionChange}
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

          {/* Rep counter — driven from cumulativeReps (D-06: never resets on reconnect) */}
          <div className="flex flex-col items-center gap-2 flex-1 justify-center py-4">
            <div className="text-sm text-muted-foreground font-medium">Reps</div>
            <RepCounter reps={session.cumulativeReps} />
            <div className="text-sm text-muted-foreground">
              {session.goodReps} good
            </div>
          </div>

          {/* Grade badge — GOOD→green / BAD→red / else→yellow (UI-08) */}
          <div className="flex flex-col items-center gap-2">
            <div className="text-sm text-muted-foreground font-medium">Form Grade</div>
            <GradeBadge grade={session.grade} />
          </div>

          {/* Grade sparkline — axis-free recharts, Skeleton while empty (D-13) */}
          <div>
            <div className="text-xs text-muted-foreground mb-2">Form history</div>
            <GradeSparkline data={gradeHistory} />
          </div>

          {/* Connection status indicator per UI-SPEC */}
          {connectionIndicator && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span
                className={`inline-block h-2 w-2 rounded-full ${connectionIndicator.dot}`}
              />
              {connectionIndicator.label}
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
