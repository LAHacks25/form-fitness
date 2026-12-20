import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import confetti from "canvas-confetti";
import { toast } from "sonner";
import {
  CheckCircle2,
  Clock,
  Cpu,
  Loader2,
  MessageSquareText,
  RotateCcw,
  Save,
  Server,
  Sparkles,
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
import { RepCounter } from "@/components/dashboard/RepCounter";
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
      particleCount: 75,
      spread: 68,
      origin: { y: 0.72 },
      colors: ["#8b5cf6", "#34d399", "#38bdf8", "#facc15"],
    });
  } catch {
    // Confetti is purely celebratory; never interrupt saving.
  }
}

/**
 * Dashboard — Live Form Coaching Studio.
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
  const [hasStartedStream, setHasStartedStream] = useState<boolean>(false);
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
    if (connected) {
      setHasStartedStream(true);
    }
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

  const connectionStatus = streamConnected
    ? {
        dot: "bg-emerald-400 animate-pulse",
        label: engineMode === "local" ? "Live · On-Device AI" : "Live · Server WS",
      }
    : hasStartedStream && selectedExercise
      ? { dot: "bg-zinc-500", label: "Camera Paused" }
      : selectedExercise
        ? { dot: "bg-primary", label: "Ready" }
        : { dot: "bg-zinc-600", label: "Idle" };

  const liveFeedbackText =
    session.feedback ||
    activeConfig?.shortCue ||
    "Select an exercise above and start your camera for real-time biomechanical cues.";

  const feedbackBorderClass =
    session.grade === "GOOD"
      ? "border-emerald-500/35 bg-emerald-500/10"
      : session.grade === "BAD"
        ? "border-rose-500/40 bg-rose-500/10"
        : "border-border bg-muted/35";

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 sm:p-6">
      {/* Top Bar: Studio title + compact controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Live Form Coaching Studio
            </h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Pick an exercise, launch your camera, and get real-time skeleton
            tracking, rep counting, and posture cues.
          </p>
        </div>

        {/* Compact studio controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Engine switcher (shown when Flask backend is reachable) or local AI badge */}
          {backendAvailable ? (
            <div
              role="group"
              aria-label="Pose inference engine"
              className="inline-flex items-center rounded-xl border border-border bg-card p-1"
            >
              <button
                type="button"
                onClick={() => setEngineMode("local")}
                aria-pressed={engineMode === "local"}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                  engineMode === "local"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                <span>On-Device AI</span>
              </button>
              <button
                type="button"
                onClick={() => setEngineMode("server")}
                aria-pressed={engineMode === "server"}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                  engineMode === "server"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Server className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Server WS</span>
              </button>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300">
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              <span>On-Device AI</span>
            </span>
          )}

          {/* Audio cues toggle */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSoundEnabled((prev) => !prev)}
            aria-pressed={soundEnabled}
            className="gap-1.5 rounded-xl"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            )}
            <span>{soundEnabled ? "Audio On" : "Audio Off"}</span>
          </Button>

          {/* Reset session */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResetSession}
            disabled={!canReset}
            className="gap-1.5 rounded-xl"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </Button>
        </div>
      </div>

      {/* 4-Exercise Selector */}
      <ExerciseTabs
        selectedExercise={selectedExercise}
        onExerciseSelect={handleExerciseSelect}
      />

      {/* Main 12-column Studio Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left (8 cols): Studio Video Monitor + Exercise Form Guide */}
        <div className="flex flex-col gap-5 lg:col-span-8">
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

        {/* Right (4 cols): Live Telemetry Panel */}
        <aside
          aria-label="Live workout telemetry"
          className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-card p-6 shadow-lg lg:col-span-4"
        >
          <div className="flex flex-col gap-5">
            {/* Telemetry Header: Active Exercise + Status + Session Timer */}
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {activeConfig ? activeConfig.label : "No Exercise Selected"}
                </p>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span
                    className={cn(
                      "inline-block h-2 w-2 rounded-full",
                      connectionStatus.dot
                    )}
                  />
                  <span>{connectionStatus.label}</span>
                </div>
              </div>

              <div
                aria-label={`Session duration ${formatTimer(session.elapsedSeconds)}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-foreground"
              >
                <Clock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>{formatTimer(session.elapsedSeconds)}</span>
              </div>
            </div>

            {/* Hero Rep Counter + Accuracy Progress Bar */}
            <div className="flex flex-col items-center rounded-xl border border-border bg-muted/20 px-4 py-5">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Total Reps
              </span>
              <div className="my-2">
                <RepCounter reps={session.cumulativeReps} />
              </div>

              {/* Good Reps & Form Accuracy % */}
              <div className="mt-2 w-full space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    <span className="font-semibold tabular-nums text-foreground">
                      {session.cumulativeGoodReps}
                    </span>{" "}
                    good reps
                  </span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {session.accuracy}% accuracy
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Form accuracy percentage"
                  aria-valuenow={session.accuracy}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2 w-full overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-300",
                      session.accuracy >= 80
                        ? "bg-emerald-400"
                        : session.accuracy >= 50
                          ? "bg-primary"
                          : session.cumulativeReps > 0
                            ? "bg-rose-400"
                            : "bg-primary/40"
                    )}
                    style={{ width: `${session.accuracy}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Live Form Grade + Coaching Feedback Callout */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Form Grade
                </span>
                <GradeBadge grade={session.grade} />
              </div>

              <div
                role="status"
                aria-live="polite"
                className={cn(
                  "flex items-start gap-2.5 rounded-xl border p-3.5 transition-colors",
                  feedbackBorderClass
                )}
              >
                <MessageSquareText
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <p className="text-xs leading-relaxed text-foreground/95">
                  {liveFeedbackText}
                </p>
              </div>
            </div>

            {/* Form History Sparkline */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Form History
                </span>
                {gradeHistory.length > 0 && (
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    Last {gradeHistory.length} checks
                  </span>
                )}
              </div>
              <GradeSparkline data={gradeHistory} />
            </div>
          </div>

          {/* Primary Save Action */}
          <div className="space-y-2 border-t border-border pt-4">
            <Button
              type="button"
              size="lg"
              disabled={
                session.cumulativeReps <= 0 || isSaving || isAlreadySaved
              }
              onClick={() => void handleSaveSession()}
              className="w-full gap-2 font-semibold"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Saving Session…</span>
                </>
              ) : isAlreadySaved ? (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Saved to Workout Log</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>Save Session to Workout Log</span>
                </>
              )}
            </Button>

            {isAlreadySaved ? (
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Logged {savedRepCount} reps
                </span>
                <button
                  type="button"
                  onClick={() => navigate("/workoutlogger")}
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  Open Workout Log →
                </button>
              </div>
            ) : (
              <p className="text-center text-[11px] text-muted-foreground">
                {session.cumulativeReps > 0
                  ? `Ready to log 1 set × ${session.cumulativeReps} ${activeConfig?.label ?? "reps"}`
                  : "Complete at least 1 rep to log this session."}
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
