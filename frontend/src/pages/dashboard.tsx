import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import confetti from "canvas-confetti";
import { toast } from "sonner";
import {
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ExerciseTabs } from "@/components/dashboard/ExerciseTabs";
import { ExerciseFormGuide } from "@/components/dashboard/ExerciseFormGuide";
import {
  VideoCard,
  type VideoMetricsPayload,
} from "@/components/dashboard/VideoCard";
import { RepCounter, TelemetryNumber } from "@/components/dashboard/RepCounter";
import { GradeBadge } from "@/components/dashboard/GradeBadge";
import { GradeSparkline } from "@/components/dashboard/GradeSparkline";
import { useWorkoutSession } from "@/hooks/useWorkoutSession";
import { api } from "@/lib/api";
import {
  getExerciseConfig,
  type ExerciseId,
  type PoseEngineMode,
} from "@/lib/pose/types";
import { cn } from "@/lib/utils";

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function fireCelebrationConfetti(): void {
  try {
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    void confetti({
      particleCount: 70,
      spread: 64,
      origin: { y: 0.72 },
      colors: ["#F4F4F2", "#B8E600", "#A1A1AA"],
    });
  } catch {
    // Confetti is purely celebratory; never interrupt saving.
  }
}

/**
 * Dashboard — Calm Minimalist Live Form Coaching.
 *
 * Dual-engine pose tracking (60 FPS on-device MediaPipe AI by default, optional
 * backend MoveNet WebSocket when backend is available), real-time telemetry,
 * form history sparkline, exercise form guide, and 1-click Workout Log saving.
 */
export default function Dashboard() {
  const navigate = useNavigate();

  const [selectedExercise, setSelectedExercise] = useState<ExerciseId | null>(null);
  const [engineMode, setEngineMode] = useState<PoseEngineMode>("local");
  const [backendAvailable, setBackendAvailable] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [streamConnected, setStreamConnected] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);

  // Sparkline history (last 30 GOOD/BAD checks: 1 = GOOD, 0 = BAD)
  const [gradeHistory, setGradeHistory] = useState<{ v: number }[]>([]);
  const lastSparklineTimeRef = useRef<number>(0);
  const lastSparklineRepsRef = useRef<number>(0);

  // Save-to-workout-log state
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [savedRepCount, setSavedRepCount] = useState<number | null>(null);

  // Probe whether the Flask backend is reachable (enables optional Server WS toggle)
  useEffect(() => {
    let mounted = true;
    api
      .getMode()
      .then((mode) => {
        if (mounted) {
          setBackendAvailable(mode === "backend");
        }
      })
      .catch(() => {
        if (mounted) {
          setBackendAvailable(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const sessionActive = selectedExercise !== null;
  const session = useWorkoutSession(
    sessionActive,
    selectedExercise ?? "",
    streamConnected
  );

  // Stable refs so VideoCard callbacks never churn on per-frame state updates
  const connectedRef = useRef(false);
  const ingestMetricsRef = useRef(session.ingestMetrics);
  useEffect(() => {
    ingestMetricsRef.current = session.ingestMetrics;
  }, [session.ingestMetrics]);

  const handleConnectionChange = useCallback((connected: boolean) => {
    connectedRef.current = connected;
    setStreamConnected(connected);
    ingestMetricsRef.current({
      grade: "",
      reps: 0,
      goodReps: 0,
      keypoints: [],
      connected,
    });
  }, []);

  const handleMetrics = useCallback((metrics: VideoMetricsPayload) => {
    ingestMetricsRef.current({
      grade: metrics.grade,
      reps: metrics.reps,
      goodReps: metrics.goodReps,
      keypoints: metrics.keypoints,
      feedback: metrics.feedback,
      connected: connectedRef.current,
    });
  }, []);

  // Record GOOD/BAD form checks into sparkline (on every rep + throttled live checks)
  useEffect(() => {
    const normalized = session.grade.trim().toUpperCase();
    if (normalized !== "GOOD" && normalized !== "BAD") return;

    const now = Date.now();
    const repAdvanced = session.cumulativeReps > lastSparklineRepsRef.current;
    const throttleElapsed = now - lastSparklineTimeRef.current >= 1200;

    if (!repAdvanced && !throttleElapsed) return;

    lastSparklineRepsRef.current = session.cumulativeReps;
    lastSparklineTimeRef.current = now;

    const value = normalized === "GOOD" ? 1 : 0;
    setGradeHistory((prev) => {
      const next = [...prev, { v: value }];
      return next.length > 30 ? next.slice(-30) : next;
    });
  }, [session.grade, session.cumulativeReps]);

  // Re-enable Save button if athlete completes more reps after a previous save
  useEffect(() => {
    if (savedRepCount !== null && session.cumulativeReps > savedRepCount) {
      setSavedRepCount(null);
    }
  }, [session.cumulativeReps, savedRepCount]);

  const handleExerciseSelect = useCallback((exercise: ExerciseId) => {
    setSelectedExercise(exercise);
    setGradeHistory([]);
    setSavedRepCount(null);
    lastSparklineRepsRef.current = 0;
    lastSparklineTimeRef.current = 0;
  }, []);

  const handleResetSession = useCallback(() => {
    session.resetSession();
    setGradeHistory([]);
    setSavedRepCount(null);
    lastSparklineRepsRef.current = 0;
    lastSparklineTimeRef.current = 0;
    setResetSignal((n) => n + 1);
  }, [session]);

  const handleSaveSession = useCallback(async () => {
    if (!selectedExercise || session.cumulativeReps <= 0 || isSaving) return;

    const config = getExerciseConfig(selectedExercise);
    const repsToSave = session.cumulativeReps;
    const accuracyToSave = session.accuracy;

    setIsSaving(true);
    try {
      await api.workouts.create({
        title: `${config.label} Live Session`,
        date: getTodayIso(),
        exercises: [
          {
            exercise: config.workoutLabel,
            sets: 1,
            reps: repsToSave,
          },
        ],
      });

      setSavedRepCount(repsToSave);
      fireCelebrationConfetti();
      toast.success(
        `Saved ${repsToSave} ${config.label} (${accuracyToSave}% good form) to Workout Log!`,
        {
          action: {
            label: "View Log",
            onClick: () => navigate("/workoutlogger"),
          },
        }
      );
    } catch (err) {
      console.error("Dashboard: failed to save session:", err);
      toast.error("Couldn't save your session. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }, [selectedExercise, session.cumulativeReps, session.accuracy, isSaving, navigate]);

  const activeConfig = selectedExercise
    ? getExerciseConfig(selectedExercise)
    : null;

  const isAlreadySaved =
    savedRepCount !== null && savedRepCount === session.cumulativeReps;

  const canReset =
    session.cumulativeReps > 0 ||
    session.elapsedSeconds > 0 ||
    gradeHistory.length > 0;

  const liveFeedbackText =
    session.feedback ||
    activeConfig?.shortCue ||
    "Select an exercise and start the camera for live form cues.";

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
      <h1 className="sr-only">Live Form Coaching</h1>

      {/* Top Row: ExerciseTabs on left + quiet controls on right */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ExerciseTabs
          selectedExercise={selectedExercise}
          onExerciseSelect={handleExerciseSelect}
        />

        <div className="flex flex-wrap items-center gap-1.5">
          {backendAvailable && (
            <div
              role="group"
              aria-label="Pose inference engine"
              className="inline-flex items-center rounded-lg border border-border bg-muted/60 p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => setEngineMode("local")}
                aria-pressed={engineMode === "local"}
                className={cn(
                  "rounded-md px-2.5 py-1 font-medium transition-colors",
                  engineMode === "local"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                On-device
              </button>
              <button
                type="button"
                onClick={() => setEngineMode("server")}
                aria-pressed={engineMode === "server"}
                className={cn(
                  "rounded-md px-2.5 py-1 font-medium transition-colors",
                  engineMode === "server"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Server
              </button>
            </div>
          )}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setSoundEnabled((prev) => !prev)}
            aria-pressed={soundEnabled}
            className={cn(
              "h-8 gap-1.5 rounded-lg px-2.5 text-xs font-medium",
              soundEnabled
                ? "text-foreground hover:bg-muted/60"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Audio</span>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResetSession}
            disabled={!canReset}
            className="h-8 gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </Button>
        </div>
      </div>

      {/* Main 2-Column Grid */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left 8 cols: VideoCard + quiet ExerciseFormGuide */}
        <div className="space-y-3 lg:col-span-8">
          <VideoCard
            active={selectedExercise !== null}
            exerciseName={selectedExercise ?? ""}
            engineMode={engineMode}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled((prev) => !prev)}
            onEngineChange={setEngineMode}
            resetSignal={resetSignal}
            onMetrics={handleMetrics}
            onConnectionChange={handleConnectionChange}
          />

          <ExerciseFormGuide exercise={selectedExercise} />
        </div>

        {/* Right 4 cols: Single clean telemetry panel */}
        <aside
          aria-label="Live workout telemetry"
          className="space-y-6 rounded-xl border border-border bg-card p-6 lg:col-span-4"
        >
          {/* Reps & Timer */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Reps
              </span>
              <span
                aria-label={`Session duration ${formatTimer(session.elapsedSeconds)}`}
                className="font-mono text-xs tabular-nums text-muted-foreground"
              >
                {formatTimer(session.elapsedSeconds)}
              </span>
            </div>

            <div className="py-1">
              <RepCounter reps={session.cumulativeReps} />
            </div>

            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                <TelemetryNumber
                  value={session.cumulativeGoodReps}
                  className="text-foreground"
                />{" "}
                good
                <span className="mx-1.5 opacity-50" aria-hidden="true">
                  ·
                </span>
                <TelemetryNumber
                  value={session.accuracy}
                  suffix="%"
                  className="text-foreground"
                />{" "}
                accuracy
              </p>

              <div
                role="progressbar"
                aria-label="Form accuracy percentage"
                aria-valuenow={session.accuracy}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-1 w-full overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-full rounded-full bg-[#B8E600] transition-all duration-300"
                  style={{ width: `${session.accuracy}%` }}
                />
              </div>
            </div>
          </div>

          {/* Form Section */}
          <div className="space-y-2.5 border-t border-border pt-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Form
              </span>
              <GradeBadge grade={session.grade} />
            </div>

            <p
              role="status"
              aria-live="polite"
              className="truncate text-sm text-muted-foreground"
              title={liveFeedbackText}
            >
              {liveFeedbackText}
            </p>
          </div>

          {/* Form Trend Sparkline */}
          <div className="space-y-2.5 border-t border-border pt-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Trend
              </span>
              {gradeHistory.length > 0 && (
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  Last {gradeHistory.length}
                </span>
              )}
            </div>
            <GradeSparkline data={gradeHistory} />
          </div>

          {/* Save Action */}
          <div className="space-y-2.5 border-t border-border pt-6">
            <Button
              type="button"
              size="default"
              disabled={
                session.cumulativeReps <= 0 || isSaving || isAlreadySaved
              }
              onClick={() => void handleSaveSession()}
              className="h-10 w-full gap-2 rounded-lg bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-40"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Saving…</span>
                </>
              ) : isAlreadySaved ? (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Saved</span>
                </>
              ) : (
                <span>Save Session</span>
              )}
            </Button>

            {isAlreadySaved ? (
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Logged {savedRepCount} reps</span>
                <button
                  type="button"
                  onClick={() => navigate("/workoutlogger")}
                  className="inline-flex items-center gap-0.5 font-medium text-foreground underline-offset-4 hover:underline"
                >
                  View log
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <p className="text-center text-xs text-muted-foreground">
                {session.cumulativeReps > 0
                  ? `${session.cumulativeReps} ${activeConfig?.label.toLowerCase() ?? "reps"} ready to save`
                  : "Complete at least 1 rep to save"}
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
