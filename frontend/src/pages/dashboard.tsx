import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import confetti from "canvas-confetti";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Cpu,
  Crosshair,
  Loader2,
  RotateCcw,
  Save,
  Server,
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
      colors: ["#D4FF00", "#F4F4F0", "#8A8A93", "#242428"],
    });
  } catch {
    // Confetti is purely celebratory; never interrupt saving.
  }
}

/**
 * Dashboard — Industrial Athletic Telemetry Studio.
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
        dot: "bg-[#D4FF00] animate-pulse",
        label: engineMode === "local" ? "LIVE // ON-DEVICE" : "LIVE // SERVER",
      }
    : hasStartedStream && selectedExercise
      ? { dot: "bg-[#8A8A93]", label: "PAUSED" }
      : selectedExercise
        ? { dot: "bg-[#D4FF00]", label: "ARMED" }
        : { dot: "bg-[#242428]", label: "STANDBY" };

  const liveFeedbackText =
    session.feedback ||
    activeConfig?.shortCue ||
    "Select a movement above and launch camera for real-time biomechanical coaching.";

  const feedbackSurfaceClass =
    session.grade === "GOOD"
      ? "border-[#D4FF00]/45 bg-[#D4FF00]/8 text-[#F4F4F0]"
      : session.grade === "BAD"
        ? "border-[#FF453A]/55 bg-[#FF453A]/10 text-[#F4F4F0]"
        : "border-[#242428] bg-[#0A0A0B] text-[#F4F4F0]/90";

  const accuracyBarColor =
    session.accuracy >= 80
      ? "bg-[#D4FF00]"
      : session.accuracy >= 50
        ? "bg-[#F4F4F0]"
        : session.cumulativeReps > 0
          ? "bg-[#FF453A]"
          : "bg-[#242428]";

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 sm:p-6">
      {/* Top Flush Command Bar */}
      <header className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#8A8A93]">
              <span
                className={cn("inline-block h-1.5 w-1.5", connectionStatus.dot)}
              />
              <span>TELEMETRY STUDIO // {connectionStatus.label}</span>
            </div>
            <h1 className="mt-1 font-heading text-3xl font-bold uppercase leading-none tracking-wide text-[#F4F4F0] sm:text-4xl">
              Live Form Coaching Studio
            </h1>
          </div>

          {/* Compact Hardware Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            {backendAvailable ? (
              <div
                role="group"
                aria-label="Pose inference engine"
                className="inline-flex items-center overflow-hidden rounded-sm border border-[#242428] bg-[#121214]"
              >
                <span className="border-r border-[#242428] px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#8A8A93]">
                  ENGINE
                </span>
                <button
                  type="button"
                  onClick={() => setEngineMode("local")}
                  aria-pressed={engineMode === "local"}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors",
                    engineMode === "local"
                      ? "bg-[#D4FF00] text-[#0A0A0B]"
                      : "text-[#8A8A93] hover:bg-[#18181B] hover:text-[#F4F4F0]"
                  )}
                >
                  <Cpu className="h-3 w-3" aria-hidden="true" />
                  <span>ON-DEVICE</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEngineMode("server")}
                  aria-pressed={engineMode === "server"}
                  className={cn(
                    "inline-flex items-center gap-1.5 border-l border-[#242428] px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors",
                    engineMode === "server"
                      ? "bg-[#D4FF00] text-[#0A0A0B]"
                      : "text-[#8A8A93] hover:bg-[#18181B] hover:text-[#F4F4F0]"
                  )}
                >
                  <Server className="h-3 w-3" aria-hidden="true" />
                  <span>SERVER</span>
                </button>
              </div>
            ) : (
              <span className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-[#242428] bg-[#121214] px-2.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#F4F4F0]">
                <Cpu className="h-3 w-3 text-[#D4FF00]" aria-hidden="true" />
                <span>ENGINE: ON-DEVICE</span>
              </span>
            )}

            {/* Audio hardware toggle */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSoundEnabled((prev) => !prev)}
              aria-pressed={soundEnabled}
              className={cn(
                "h-8 gap-1.5 rounded-sm border-[#242428] bg-[#121214] px-2.5 font-mono text-[10px] font-semibold uppercase tracking-widest hover:bg-[#18181B]",
                soundEnabled
                  ? "text-[#F4F4F0] hover:border-[#D4FF00]/60 hover:text-[#D4FF00]"
                  : "text-[#8A8A93] hover:text-[#F4F4F0]"
              )}
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-[#D4FF00]" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[#8A8A93]" aria-hidden="true" />
              )}
              <span>AUDIO: {soundEnabled ? "ON" : "OFF"}</span>
            </Button>

            {/* Reset hardware button */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetSession}
              disabled={!canReset}
              className="h-8 gap-1.5 rounded-sm border-[#242428] bg-[#121214] px-2.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#F4F4F0] hover:border-[#FF453A]/60 hover:bg-[#18181B] hover:text-[#FF453A] disabled:opacity-40"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>RESET</span>
            </Button>
          </div>
        </div>

        {/* Flush 4-Column Hardware Exercise Selector */}
        <ExerciseTabs
          selectedExercise={selectedExercise}
          onExerciseSelect={handleExerciseSelect}
        />
      </header>

      {/* Main Flush Hairline Console */}
      <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-sm border border-border bg-card lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Left 8 cols: Hardware Video Monitor + Flush Form Guide */}
        <div className="flex flex-col bg-[#0A0A0B] lg:col-span-8">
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
            className="rounded-none border-0"
          />

          <ExerciseFormGuide
            exercise={selectedExercise}
            className="border-t border-border"
          />
        </div>

        {/* Right 4 cols: Flush Stacked Telemetry Modules */}
        <aside
          aria-label="Live workout telemetry"
          className="flex flex-col justify-between divide-y divide-border bg-[#121214] lg:col-span-4"
        >
          {/* Module 1: REPS + STOPWATCH + ACCURACY */}
          <div className="flex flex-col gap-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#8A8A93]">
                  REPS
                </span>
                <p className="mt-0.5 truncate font-heading text-base font-bold uppercase tracking-wide text-[#F4F4F0]">
                  {activeConfig ? activeConfig.label : "NO MOVEMENT ARMED"}
                </p>
              </div>

              <div
                aria-label={`Session duration ${formatTimer(session.elapsedSeconds)}`}
                className="inline-flex items-center gap-1.5 rounded-sm border border-[#242428] bg-[#0A0A0B] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-[#F4F4F0]"
              >
                <Clock className="h-3.5 w-3.5 text-[#D4FF00]" aria-hidden="true" />
                <span>{formatTimer(session.elapsedSeconds)}</span>
              </div>
            </div>

            {/* Giant Mechanical RepCounter */}
            <div className="flex justify-center rounded-sm border border-[#242428] bg-[#0A0A0B] py-4">
              <RepCounter reps={session.cumulativeReps} />
            </div>

            {/* Good Reps & Form Accuracy % + 3px Horizontal Volt Bar */}
            <div className="space-y-2">
              <div className="flex items-baseline justify-between font-mono text-[11px] uppercase tracking-wider">
                <span className="text-[#8A8A93]">
                  GOOD REPS{" "}
                  <strong className="font-bold tabular-nums text-[#F4F4F0]">
                    {session.cumulativeGoodReps}
                  </strong>
                </span>
                <span className="text-[#8A8A93]">
                  ACCURACY{" "}
                  <TelemetryNumber
                    value={session.accuracy}
                    suffix="%"
                    className={cn(
                      "font-bold",
                      session.accuracy >= 80
                        ? "text-[#D4FF00]"
                        : session.cumulativeReps > 0 && session.accuracy < 50
                          ? "text-[#FF453A]"
                          : "text-[#F4F4F0]"
                    )}
                  />
                </span>
              </div>

              <div
                role="progressbar"
                aria-label="Form accuracy percentage"
                aria-valuenow={session.accuracy}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-[3px] w-full overflow-hidden bg-[#242428]"
              >
                <div
                  className={cn(
                    "h-full transition-all duration-300",
                    accuracyBarColor
                  )}
                  style={{ width: `${session.accuracy}%` }}
                />
              </div>
            </div>
          </div>

          {/* Module 2: FORM GRADE & LIVE COACHING CUE */}
          <div className="flex flex-col gap-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#8A8A93]">
                FORM GRADE
              </span>
              <GradeBadge grade={session.grade} />
            </div>

            <div
              role="status"
              aria-live="polite"
              className={cn(
                "flex items-start gap-2.5 rounded-sm border p-3 transition-colors",
                feedbackSurfaceClass
              )}
            >
              {session.grade === "GOOD" ? (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#D4FF00]"
                  aria-hidden="true"
                />
              ) : session.grade === "BAD" ? (
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#FF453A]"
                  aria-hidden="true"
                />
              ) : (
                <Crosshair
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#8A8A93]"
                  aria-hidden="true"
                />
              )}
              <p className="font-sans text-xs leading-relaxed">
                {liveFeedbackText}
              </p>
            </div>
          </div>

          {/* Module 3: FORM TREND SPARKLINE */}
          <div className="flex flex-col gap-2.5 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#8A8A93]">
                FORM TREND
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider tabular-nums text-[#8A8A93]">
                {gradeHistory.length > 0
                  ? `LAST ${gradeHistory.length} CHECKS`
                  : "30-CHECK WINDOW"}
              </span>
            </div>
            <GradeSparkline data={gradeHistory} />
          </div>

          {/* Module 4: SAVE ACTION */}
          <div className="flex flex-col gap-2.5 p-5">
            <Button
              type="button"
              size="lg"
              disabled={
                session.cumulativeReps <= 0 || isSaving || isAlreadySaved
              }
              onClick={() => void handleSaveSession()}
              className="h-11 w-full gap-2 rounded-sm bg-[#D4FF00] font-mono text-xs font-bold uppercase tracking-widest text-[#0A0A0B] hover:bg-[#D4FF00]/90 disabled:bg-[#18181B] disabled:text-[#8A8A93] disabled:opacity-100"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>SAVING SESSION…</span>
                </>
              ) : isAlreadySaved ? (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>SAVED TO LOG</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>SAVE SESSION TO LOG</span>
                </>
              )}
            </Button>

            {isAlreadySaved ? (
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider">
                <span className="inline-flex items-center gap-1 text-[#D4FF00]">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  LOGGED {savedRepCount} REPS
                </span>
                <button
                  type="button"
                  onClick={() => navigate("/workoutlogger")}
                  className="inline-flex items-center gap-0.5 font-bold text-[#F4F4F0] underline-offset-4 hover:text-[#D4FF00] hover:underline"
                >
                  OPEN WORKOUT LOG
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <p className="text-center font-mono text-[10px] uppercase tracking-wider text-[#8A8A93]">
                {session.cumulativeReps > 0
                  ? `ARMED // 1 SET × ${session.cumulativeReps} ${activeConfig?.label ?? "REPS"}`
                  : "COMPLETE AT LEAST 1 REP TO LOG SESSION"}
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
