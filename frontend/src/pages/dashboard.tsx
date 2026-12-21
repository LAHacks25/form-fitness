import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import confetti from "canvas-confetti";
import { toast } from "sonner";
import {
  ArrowUpRight,
  AudioLines,
  Camera,
  CheckCircle2,
  Film,
  Loader2,
  RotateCcw,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ExerciseTabs } from "@/components/dashboard/ExerciseTabs";
import { ExerciseFormGuide } from "@/components/dashboard/ExerciseFormGuide";
import { GuidedSessionBar } from "@/components/dashboard/GuidedSessionBar";
import {
  VideoCard,
  type VideoMetricsPayload,
} from "@/components/dashboard/VideoCard";
import { VideoUploadCard } from "@/components/dashboard/VideoUploadCard";
import { FormReplayPlayer } from "@/components/dashboard/FormReplayPlayer";
import { RepCounter, TelemetryNumber } from "@/components/dashboard/RepCounter";
import { GradeBadge } from "@/components/dashboard/GradeBadge";
import { GradeSparkline } from "@/components/dashboard/GradeSparkline";
import { useWorkoutSession } from "@/hooks/useWorkoutSession";
import { api } from "@/lib/api";
import { playRepCue } from "@/lib/pose/audioCues";
import {
  deleteReplayFromVault,
  loadReplaysFromVault,
  MAX_VAULT_REPLAYS,
  saveReplayToVault,
} from "@/lib/pose/replayStorage";
import {
  revokeReplayUrl,
  type ReplaySession,
} from "@/lib/pose/replayTypes";
import {
  getExerciseConfig,
  type ExerciseId,
  type PoseEngineMode,
} from "@/lib/pose/types";
import { analyzeUploadedVideo } from "@/lib/pose/videoAnalyzer";
import {
  isVoiceCoachSupported,
  resetVoiceCoachState,
  speakCue,
  speakRepMilestone,
  stopSpeaking,
} from "@/lib/pose/voiceCoach";
import {
  FREEFORM_PLAN,
  summarizeCompletedBlocks,
  type CompletedGuidedBlock,
  type GuidedWorkoutPlan,
} from "@/lib/pose/workoutPresets";
import { cn } from "@/lib/utils";

type StudioMode = "live" | "upload" | "replay";

const MAX_REPLAYS = MAX_VAULT_REPLAYS;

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
 * Dashboard — Calm Minimalist Form Coaching Studio.
 *
 * Unified 3-mode studio:
 *   1. Live Camera: dual-engine pose tracking (60 FPS on-device MediaPipe AI by
 *      default, optional backend MoveNet WS), real-time telemetry, and built-in
 *      workout recording.
 *   2. Upload Video: 100% local frame-by-frame pose analysis for MP4/MOV/WebM.
 *   3. Replay: interactive skeleton playback, rep scrubber, cues, and 1-click
 *      Workout Log saving.
 */
export default function Dashboard() {
  const navigate = useNavigate();

  const [studioMode, setStudioMode] = useState<StudioMode>("live");
  const [selectedExercise, setSelectedExercise] = useState<ExerciseId | null>(null);
  const [engineMode, setEngineMode] = useState<PoseEngineMode>("local");
  const [backendAvailable, setBackendAvailable] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(false);
  const [streamConnected, setStreamConnected] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);

  // Guided multi-set workout session state
  const [activePlan, setActivePlan] = useState<GuidedWorkoutPlan>(FREEFORM_PLAN);
  const [currentBlockIndex, setCurrentBlockIndex] = useState<number>(0);
  const [completedBlocks, setCompletedBlocks] = useState<CompletedGuidedBlock[]>([]);
  const [isResting, setIsResting] = useState<boolean>(false);
  const [restSecondsRemaining, setRestSecondsRemaining] = useState<number>(0);
  const [restTotalSeconds, setRestTotalSeconds] = useState<number>(0);
  const [planCompleted, setPlanCompleted] = useState<boolean>(false);

  // Sparkline history (last 30 GOOD/BAD checks: 1 = GOOD, 0 = BAD)
  const [gradeHistory, setGradeHistory] = useState<{ v: number }[]>([]);
  const lastSparklineTimeRef = useRef<number>(0);
  const lastSparklineRepsRef = useRef<number>(0);

  // Save-to-workout-log state (live session)
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [savedSessionKey, setSavedSessionKey] = useState<string | null>(null);
  const [savedSummaryLabel, setSavedSummaryLabel] = useState<string | null>(null);

  // Stable refs for live audio/voice/guided guards
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  const voiceEnabledRef = useRef<boolean>(voiceEnabled);
  const isRestingRef = useRef<boolean>(false);
  const planCompletedRef = useRef<boolean>(false);
  const awaitingEvaluatorResetRef = useRef<boolean>(false);
  const resetFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completedBlockIndexRef = useRef<number>(-1);
  const prevVoiceRepsRef = useRef<number>(0);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
  }, [voiceEnabled]);

  useEffect(() => {
    isRestingRef.current = isResting;
  }, [isResting]);

  useEffect(() => {
    planCompletedRef.current = planCompleted;
  }, [planCompleted]);

  // Replay sessions (most recent first, persisted in IndexedDB vault)
  const [replays, setReplays] = useState<ReplaySession[]>([]);
  const [activeReplayId, setActiveReplayId] = useState<string | null>(null);
  const [isSavingReplay, setIsSavingReplay] = useState<boolean>(false);
  const [savedReplayIds, setSavedReplayIds] = useState<Set<string>>(
    () => new Set()
  );
  const [vaultSavedIds, setVaultSavedIds] = useState<Set<string>>(
    () => new Set()
  );
  const [isReanalyzing, setIsReanalyzing] = useState<boolean>(false);
  const lastUploadedFileRef = useRef<File | null>(null);
  const uploadedFilesByReplayRef = useRef<Map<string, File>>(new Map());
  const replaysRef = useRef<ReplaySession[]>([]);
  const reanalyzeAbortRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    replaysRef.current = replays;
  }, [replays]);

  // Load persisted replays from the IndexedDB vault on mount
  useEffect(() => {
    isMountedRef.current = true;
    let active = true;
    void loadReplaysFromVault()
      .then((stored) => {
        if (!active || !isMountedRef.current) {
          stored.forEach((item) => revokeReplayUrl(item));
          return;
        }
        if (stored.length === 0) return;

        setVaultSavedIds((prev) => {
          const next = new Set(prev);
          stored.forEach((item) => next.add(item.id));
          return next;
        });

        setReplays((prev) => {
          const existingIds = new Set(prev.map((item) => item.id));
          const merged = [...prev];
          for (const item of stored) {
            if (existingIds.has(item.id)) {
              revokeReplayUrl(item);
            } else {
              merged.push(item);
            }
          }
          if (merged.length > MAX_REPLAYS) {
            const evicted = merged.slice(MAX_REPLAYS);
            evicted.forEach((item) => {
              revokeReplayUrl(item);
              uploadedFilesByReplayRef.current.delete(item.id);
            });
            return merged.slice(0, MAX_REPLAYS);
          }
          return merged;
        });

        setActiveReplayId((prev) => prev ?? stored[0].id);
      })
      .catch((err) => {
        console.error("Dashboard: failed to load saved replays from vault:", err);
      });

    return () => {
      active = false;
    };
  }, []);

  // Cleanly revoke all replay object URLs, stop speech, and abort any in-flight reanalysis on unmount
  useEffect(() => {
    const uploadedFilesMap = uploadedFilesByReplayRef.current;
    return () => {
      isMountedRef.current = false;
      if (resetFallbackTimerRef.current !== null) {
        clearTimeout(resetFallbackTimerRef.current);
        resetFallbackTimerRef.current = null;
      }
      stopSpeaking();
      reanalyzeAbortRef.current?.abort();
      replaysRef.current.forEach((item) => revokeReplayUrl(item));
      uploadedFilesMap.clear();
    };
  }, []);

  // Stop voice speech when leaving Live mode
  useEffect(() => {
    if (studioMode !== "live") {
      stopSpeaking();
    }
  }, [studioMode]);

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
  const resetSessionRef = useRef(session.resetSession);
  useEffect(() => {
    ingestMetricsRef.current = session.ingestMetrics;
  }, [session.ingestMetrics]);

  useEffect(() => {
    resetSessionRef.current = session.resetSession;
  }, [session.resetSession]);

  const triggerCleanSetReset = useCallback(() => {
    awaitingEvaluatorResetRef.current = true;
    if (resetFallbackTimerRef.current !== null) {
      clearTimeout(resetFallbackTimerRef.current);
    }
    resetFallbackTimerRef.current = setTimeout(() => {
      awaitingEvaluatorResetRef.current = false;
      resetFallbackTimerRef.current = null;
    }, 200);
    resetSessionRef.current();
    setResetSignal((n) => n + 1);
    prevVoiceRepsRef.current = 0;
    lastSparklineRepsRef.current = 0;
  }, []);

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
    // Pause rep accumulation while resting between guided sets or after plan completion
    if (isRestingRef.current || planCompletedRef.current) {
      return;
    }
    // Wait for the pose evaluator to emit its reset 0-rep frame after set transition
    if (awaitingEvaluatorResetRef.current) {
      if (metrics.reps > 0) {
        return;
      }
      awaitingEvaluatorResetRef.current = false;
      if (resetFallbackTimerRef.current !== null) {
        clearTimeout(resetFallbackTimerRef.current);
        resetFallbackTimerRef.current = null;
      }
    }
    ingestMetricsRef.current({
      grade: metrics.grade,
      reps: metrics.reps,
      goodReps: metrics.goodReps,
      keypoints: metrics.keypoints,
      feedback: metrics.feedback,
      connected: connectedRef.current,
    });
  }, []);

  const isGuidedPlan = !activePlan.isFreeform && activePlan.blocks.length > 0;
  const currentBlock =
    isGuidedPlan && !planCompleted
      ? (activePlan.blocks[currentBlockIndex] ?? null)
      : null;

  // Record GOOD/BAD form checks into sparkline (on every rep + throttled live checks)
  useEffect(() => {
    if (isResting || planCompleted) return;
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
  }, [session.grade, session.cumulativeReps, isResting, planCompleted]);

  // Guided plan: automatically complete a set when the athlete hits target reps
  useEffect(() => {
    if (
      !isGuidedPlan ||
      planCompleted ||
      isResting ||
      !currentBlock ||
      studioMode !== "live"
    ) {
      return;
    }

    if (
      session.cumulativeReps >= currentBlock.targetReps &&
      completedBlockIndexRef.current !== currentBlockIndex
    ) {
      completedBlockIndexRef.current = currentBlockIndex;
      prevVoiceRepsRef.current = session.cumulativeReps;

      const finishedBlock: CompletedGuidedBlock = {
        blockIndex: currentBlockIndex,
        exercise: currentBlock.exercise,
        reps: session.cumulativeReps,
        goodReps: session.cumulativeGoodReps,
        targetReps: currentBlock.targetReps,
      };
      setCompletedBlocks((prev) => [...prev, finishedBlock]);

      if (soundEnabledRef.current) {
        playRepCue(true);
      }

      const nextIndex = currentBlockIndex + 1;
      const nextBlock = activePlan.blocks[nextIndex] ?? null;

      if (!nextBlock) {
        planCompletedRef.current = true;
        setPlanCompleted(true);
        fireCelebrationConfetti();
        toast.success(
          `${activePlan.name} complete! Save your workout to the log.`
        );
        if (voiceEnabledRef.current) {
          speakCue(
            `Set complete! ${activePlan.name} finished. Great work.`,
            { priority: "high" }
          );
        }
      } else if (currentBlock.restSeconds > 0) {
        isRestingRef.current = true;
        setIsResting(true);
        setRestSecondsRemaining(currentBlock.restSeconds);
        setRestTotalSeconds(currentBlock.restSeconds);
        triggerCleanSetReset();

        const nextExLabel = getExerciseConfig(nextBlock.exercise).label;
        toast.success(
          `Set ${currentBlockIndex + 1} of ${activePlan.blocks.length} complete — Rest ${formatTimer(currentBlock.restSeconds)}`
        );
        if (voiceEnabledRef.current) {
          speakCue(
            `Set ${currentBlockIndex + 1} complete! Rest ${currentBlock.restSeconds} seconds. Next up: ${nextExLabel}.`,
            { priority: "high" }
          );
        }
      } else {
        // Zero-second rest: advance straight into the next set/exercise
        setCurrentBlockIndex(nextIndex);
        setSelectedExercise(nextBlock.exercise);
        triggerCleanSetReset();
        if (voiceEnabledRef.current) {
          speakRepMilestone(finishedBlock.reps, currentBlock.targetReps);
        }
      }
    }
  }, [
    isGuidedPlan,
    planCompleted,
    isResting,
    currentBlock,
    currentBlockIndex,
    activePlan,
    studioMode,
    session.cumulativeReps,
    session.cumulativeGoodReps,
    triggerCleanSetReset,
  ]);

  // Voice Coach: speak rep milestones (5th rep, 2 remaining, target completion)
  useEffect(() => {
    if (studioMode !== "live" || isResting || planCompleted) return;

    if (session.cumulativeReps <= prevVoiceRepsRef.current) {
      if (session.cumulativeReps < prevVoiceRepsRef.current) {
        prevVoiceRepsRef.current = session.cumulativeReps;
      }
      return;
    }

    prevVoiceRepsRef.current = session.cumulativeReps;
    if (!voiceEnabled) return;

    // Final rep of a guided block is announced by the guided completion effect
    if (isGuidedPlan && currentBlock && session.cumulativeReps >= currentBlock.targetReps) {
      return;
    }

    speakRepMilestone(
      session.cumulativeReps,
      isGuidedPlan && currentBlock ? currentBlock.targetReps : undefined
    );
  }, [
    voiceEnabled,
    studioMode,
    isResting,
    planCompleted,
    session.cumulativeReps,
    isGuidedPlan,
    currentBlock,
  ]);

  // Voice Coach: rate-limited live corrective form cues
  useEffect(() => {
    if (
      !voiceEnabled ||
      studioMode !== "live" ||
      isResting ||
      planCompleted ||
      !session.connected
    ) {
      return;
    }
    if (session.grade.trim().toUpperCase() === "BAD" && session.feedback.trim()) {
      speakCue(session.feedback.trim(), { priority: "normal" });
    }
  }, [
    voiceEnabled,
    studioMode,
    isResting,
    planCompleted,
    session.connected,
    session.grade,
    session.feedback,
  ]);

  // Advance to the next guided block once rest completes or is skipped
  const advanceAfterRest = useCallback(
    (skipped: boolean) => {
      const nextIndex = currentBlockIndex + 1;
      const nextBlock = activePlan.blocks[nextIndex];
      isRestingRef.current = false;
      setIsResting(false);
      setRestSecondsRemaining(0);
      setRestTotalSeconds(0);

      if (!nextBlock) {
        planCompletedRef.current = true;
        setPlanCompleted(true);
        return;
      }

      setCurrentBlockIndex(nextIndex);
      setSelectedExercise(nextBlock.exercise);
      triggerCleanSetReset();

      if (soundEnabledRef.current) {
        playRepCue(true);
      }
      if (voiceEnabledRef.current) {
        const nextLabel = getExerciseConfig(nextBlock.exercise).label;
        speakCue(
          skipped
            ? `Starting set ${nextIndex + 1} of ${activePlan.blocks.length}: ${nextLabel}.`
            : `Rest complete. Starting set ${nextIndex + 1} of ${activePlan.blocks.length}: ${nextLabel}.`,
          { priority: "high" }
        );
      }
    },
    [activePlan.blocks, currentBlockIndex, triggerCleanSetReset]
  );

  // Rest countdown ticker (1s step)
  useEffect(() => {
    if (!isResting) return;
    if (restSecondsRemaining <= 0) {
      advanceAfterRest(false);
      return;
    }
    const timer = setTimeout(() => {
      setRestSecondsRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [isResting, restSecondsRemaining, advanceAfterRest]);

  const handleToggleVoice = useCallback(() => {
    if (!voiceEnabledRef.current) {
      if (!isVoiceCoachSupported()) {
        toast("Voice coaching isn't supported in this browser");
        return;
      }
      resetVoiceCoachState();
      setVoiceEnabled(true);
      speakCue("Voice coach enabled", { priority: "high" });
    } else {
      setVoiceEnabled(false);
      stopSpeaking();
    }
  }, []);

  const handleSelectPlan = useCallback(
    (plan: GuidedWorkoutPlan) => {
      isRestingRef.current = false;
      setIsResting(false);
      setRestSecondsRemaining(0);
      setRestTotalSeconds(0);
      planCompletedRef.current = false;
      setPlanCompleted(false);
      completedBlockIndexRef.current = -1;
      setActivePlan(plan);
      setCurrentBlockIndex(0);
      setCompletedBlocks([]);
      setGradeHistory([]);
      setSavedSessionKey(null);
      setSavedSummaryLabel(null);
      lastSparklineTimeRef.current = 0;

      if (!plan.isFreeform && plan.blocks.length > 0) {
        const firstBlock = plan.blocks[0];
        setSelectedExercise(firstBlock.exercise);
        triggerCleanSetReset();
        if (voiceEnabledRef.current) {
          const firstEx = getExerciseConfig(firstBlock.exercise).label;
          speakCue(
            `${plan.name}. Set 1 of ${plan.blocks.length}: ${firstBlock.targetReps} ${firstEx}.`,
            { priority: "high" }
          );
        }
      }
    },
    [triggerCleanSetReset]
  );

  const handleExtendRest = useCallback(
    (extraSeconds: number) => {
      const nextRemaining = restSecondsRemaining + extraSeconds;
      setRestSecondsRemaining(nextRemaining);
      setRestTotalSeconds((prev) => Math.max(prev, nextRemaining));
    },
    [restSecondsRemaining]
  );

  const handleSkipRest = useCallback(() => {
    advanceAfterRest(true);
  }, [advanceAfterRest]);

  const handleRestartPlan = useCallback(() => {
    handleSelectPlan(activePlan);
  }, [activePlan, handleSelectPlan]);

  const addReplay = useCallback((replay: ReplaySession, sourceFile?: File) => {
    if (sourceFile) {
      uploadedFilesByReplayRef.current.set(replay.id, sourceFile);
    }
    setReplays((prev) => {
      const next = [replay, ...prev.filter((item) => item.id !== replay.id)];
      if (next.length > MAX_REPLAYS) {
        const evicted = next.slice(MAX_REPLAYS);
        evicted.forEach((item) => {
          revokeReplayUrl(item);
          uploadedFilesByReplayRef.current.delete(item.id);
        });
        return next.slice(0, MAX_REPLAYS);
      }
      return next;
    });
    setActiveReplayId(replay.id);

    void saveReplayToVault(replay, sourceFile)
      .then(() => {
        if (!isMountedRef.current) return;
        setVaultSavedIds((prev) => {
          const next = new Set(prev);
          next.add(replay.id);
          return next;
        });
      })
      .catch((err) => {
        console.error("Dashboard: failed to persist replay to vault:", err);
      });
  }, []);

  const handleDeleteReplay = useCallback(async (id: string) => {
    try {
      await deleteReplayFromVault(id);
    } catch (err) {
      console.error("Dashboard: failed to delete replay from vault:", err);
      toast.error("Couldn't delete form replay. Please try again.");
      return;
    }

    const removed = replaysRef.current.find((item) => item.id === id);
    revokeReplayUrl(removed);
    uploadedFilesByReplayRef.current.delete(id);

    const remaining = replaysRef.current.filter((item) => item.id !== id);
    replaysRef.current = remaining;
    setReplays(remaining);

    setVaultSavedIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setSavedReplayIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });

    setActiveReplayId((prev) => {
      if (prev !== id) return prev;
      return remaining[0]?.id ?? null;
    });
    if (remaining.length === 0) {
      setStudioMode("live");
    }
    toast.success("Form replay deleted");
  }, []);

  const handleRecordingComplete = useCallback(
    (replay: ReplaySession) => {
      addReplay(replay);
      setStudioMode("replay");
      toast.success("Workout recorded — review your form replay");
    },
    [addReplay]
  );

  const handleUploadComplete = useCallback(
    (replay: ReplaySession, sourceFile: File) => {
      lastUploadedFileRef.current = sourceFile;
      addReplay(replay, sourceFile);
      setStudioMode("replay");
      toast.success(
        `Analysis complete — ${replay.totalReps} reps (${replay.accuracy}% good form)`
      );
    },
    [addReplay]
  );

  const handleExerciseSelect = useCallback(
    (exercise: ExerciseId) => {
      if (
        !activePlan.isFreeform &&
        activePlan.blocks.length > 0 &&
        activePlan.blocks[currentBlockIndex]?.exercise !== exercise
      ) {
        setActivePlan(FREEFORM_PLAN);
        setCurrentBlockIndex(0);
        setCompletedBlocks([]);
        isRestingRef.current = false;
        setIsResting(false);
        setRestSecondsRemaining(0);
        setRestTotalSeconds(0);
        planCompletedRef.current = false;
        setPlanCompleted(false);
        completedBlockIndexRef.current = -1;
      }
      setSelectedExercise(exercise);
      setGradeHistory([]);
      setSavedSessionKey(null);
      setSavedSummaryLabel(null);
      lastSparklineRepsRef.current = 0;
      lastSparklineTimeRef.current = 0;
      prevVoiceRepsRef.current = 0;
    },
    [activePlan, currentBlockIndex]
  );

  const handleResetSession = useCallback(() => {
    stopSpeaking();
    resetVoiceCoachState();
    isRestingRef.current = false;
    setIsResting(false);
    setRestSecondsRemaining(0);
    setRestTotalSeconds(0);
    planCompletedRef.current = false;
    setPlanCompleted(false);
    completedBlockIndexRef.current = -1;
    setCurrentBlockIndex(0);
    setCompletedBlocks([]);
    setGradeHistory([]);
    setSavedSessionKey(null);
    setSavedSummaryLabel(null);
    lastSparklineTimeRef.current = 0;

    if (!activePlan.isFreeform && activePlan.blocks.length > 0) {
      setSelectedExercise(activePlan.blocks[0].exercise);
    }
    triggerCleanSetReset();
  }, [activePlan, triggerCleanSetReset]);

  // Accumulate all completed guided blocks (+ any in-progress reps on the current set)
  const saveableGuidedBlocks = useMemo<CompletedGuidedBlock[]>(() => {
    if (!isGuidedPlan) return [];
    const blocks = [...completedBlocks];
    if (
      !isResting &&
      !planCompleted &&
      currentBlock &&
      session.cumulativeReps > 0
    ) {
      blocks.push({
        blockIndex: currentBlockIndex,
        exercise: currentBlock.exercise,
        reps: session.cumulativeReps,
        goodReps: session.cumulativeGoodReps,
        targetReps: currentBlock.targetReps,
      });
    }
    return blocks;
  }, [
    isGuidedPlan,
    completedBlocks,
    isResting,
    planCompleted,
    currentBlock,
    currentBlockIndex,
    session.cumulativeReps,
    session.cumulativeGoodReps,
  ]);

  const totalGuidedReps = saveableGuidedBlocks.reduce(
    (sum, block) => sum + block.reps,
    0
  );
  const totalGuidedGoodReps = saveableGuidedBlocks.reduce(
    (sum, block) => sum + block.goodReps,
    0
  );
  const totalSaveableReps = isGuidedPlan
    ? totalGuidedReps
    : session.cumulativeReps;
  const currentSaveKey = isGuidedPlan
    ? `guided:${activePlan.id}:${saveableGuidedBlocks.length}:${totalGuidedReps}`
    : `freeform:${selectedExercise ?? ""}:${session.cumulativeReps}`;

  const handleSaveSession = useCallback(async () => {
    if (isSaving) return;

    if (isGuidedPlan) {
      const exercises = summarizeCompletedBlocks(saveableGuidedBlocks);
      if (exercises.length === 0) return;

      const setsCount = saveableGuidedBlocks.length;
      const repsToSave = totalGuidedReps;
      const accuracyToSave =
        repsToSave > 0
          ? Math.min(
              100,
              Math.max(0, Math.round((totalGuidedGoodReps / repsToSave) * 100))
            )
          : 0;

      setIsSaving(true);
      try {
        await api.workouts.create({
          title: activePlan.name,
          date: getTodayIso(),
          exercises,
        });

        setSavedSessionKey(currentSaveKey);
        setSavedSummaryLabel(
          `Logged ${setsCount} ${setsCount === 1 ? "set" : "sets"} · ${repsToSave} reps`
        );
        fireCelebrationConfetti();
        toast.success(
          `Saved ${activePlan.name} (${setsCount} ${setsCount === 1 ? "set" : "sets"}, ${repsToSave} reps, ${accuracyToSave}% good form) to Workout Log!`,
          {
            action: {
              label: "View Log",
              onClick: () => navigate("/workouttracker"),
            },
          }
        );
      } catch (err) {
        console.error("Dashboard: failed to save guided workout:", err);
        toast.error("Couldn't save your workout. Please try again.");
      } finally {
        setIsSaving(false);
      }
      return;
    }

    if (!selectedExercise || session.cumulativeReps <= 0) return;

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

      setSavedSessionKey(currentSaveKey);
      setSavedSummaryLabel(`Logged ${repsToSave} reps`);
      fireCelebrationConfetti();
      toast.success(
        `Saved ${repsToSave} ${config.label} (${accuracyToSave}% good form) to Workout Log!`,
        {
          action: {
            label: "View Log",
            onClick: () => navigate("/workouttracker"),
          },
        }
      );
    } catch (err) {
      console.error("Dashboard: failed to save session:", err);
      toast.error("Couldn't save your session. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }, [
    isSaving,
    isGuidedPlan,
    saveableGuidedBlocks,
    totalGuidedReps,
    totalGuidedGoodReps,
    activePlan.name,
    currentSaveKey,
    selectedExercise,
    session.cumulativeReps,
    session.accuracy,
    navigate,
  ]);

  const handleSaveReplay = useCallback(
    async (replay: ReplaySession) => {
      if (
        replay.totalReps <= 0 ||
        isSavingReplay ||
        savedReplayIds.has(replay.id)
      ) {
        return;
      }

      const config = getExerciseConfig(replay.exercise);
      setIsSavingReplay(true);
      try {
        await api.workouts.create({
          title: `${config.label} ${
            replay.source === "uploaded" ? "Video Analysis" : "Recorded Session"
          }`,
          date: getTodayIso(),
          exercises: [
            {
              exercise: config.workoutLabel,
              sets: 1,
              reps: replay.totalReps,
            },
          ],
        });

        setSavedReplayIds((prev) => {
          const next = new Set(prev);
          next.add(replay.id);
          return next;
        });
        fireCelebrationConfetti();
        toast.success(
          `Saved ${replay.totalReps} ${config.label} (${replay.accuracy}% good form) to Workout Log!`,
          {
            action: {
              label: "View Log",
              onClick: () => navigate("/workouttracker"),
            },
          }
        );
      } catch (err) {
        console.error("Dashboard: failed to save replay session:", err);
        toast.error("Couldn't save your replay session. Please try again.");
      } finally {
        setIsSavingReplay(false);
      }
    },
    [isSavingReplay, savedReplayIds, navigate]
  );

  const handleReanalyzeReplay = useCallback(async () => {
    const targetReplay =
      replaysRef.current.find((r) => r.id === activeReplayId) ??
      replaysRef.current[0] ??
      null;
    const file =
      (targetReplay
        ? uploadedFilesByReplayRef.current.get(targetReplay.id)
        : null) ?? lastUploadedFileRef.current;
    if (!file || !selectedExercise || isReanalyzing) return;

    reanalyzeAbortRef.current?.abort();
    const controller = new AbortController();
    reanalyzeAbortRef.current = controller;

    const config = getExerciseConfig(selectedExercise);
    setIsReanalyzing(true);
    const toastId = toast.loading(`Re-analyzing video as ${config.label}…`);

    try {
      const nextReplay = await analyzeUploadedVideo(file, selectedExercise, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) {
        revokeReplayUrl(nextReplay);
        return;
      }
      addReplay(nextReplay, file);
      setStudioMode("replay");
      toast.success(
        `Re-analyzed as ${config.label} — ${nextReplay.totalReps} reps (${nextReplay.accuracy}% good form)`,
        { id: toastId }
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        toast.dismiss(toastId);
        return;
      }
      console.error("Dashboard: failed to re-analyze video:", err);
      toast.error("Couldn't re-analyze this video. Please try again.", {
        id: toastId,
      });
    } finally {
      if (reanalyzeAbortRef.current === controller) {
        reanalyzeAbortRef.current = null;
      }
      setIsReanalyzing(false);
    }
  }, [activeReplayId, selectedExercise, isReanalyzing, addReplay]);

  const activeConfig = selectedExercise
    ? getExerciseConfig(selectedExercise)
    : null;

  const activeReplay =
    replays.find((r) => r.id === activeReplayId) ?? replays[0] ?? null;

  const isAlreadySaved =
    savedSessionKey !== null && savedSessionKey === currentSaveKey;

  const canReset =
    session.cumulativeReps > 0 ||
    session.elapsedSeconds > 0 ||
    gradeHistory.length > 0 ||
    completedBlocks.length > 0 ||
    isResting ||
    planCompleted;

  const canReanalyze =
    activeReplay?.source === "uploaded" &&
    lastUploadedFileRef.current !== null &&
    selectedExercise !== null &&
    !isReanalyzing;

  const liveFeedbackText =
    session.feedback ||
    activeConfig?.shortCue ||
    "Select an exercise and start the camera for live form cues.";

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 p-4 sm:p-6">
      <h1 className="sr-only">Form Coaching Studio</h1>

      {/* Top Row: ExerciseTabs on left + quiet live controls on right */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ExerciseTabs
          selectedExercise={selectedExercise}
          onExerciseSelect={handleExerciseSelect}
        />

        {studioMode === "live" && (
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
              onClick={handleToggleVoice}
              aria-pressed={voiceEnabled}
              title={
                voiceEnabled
                  ? "Disable hands-free voice coaching"
                  : "Enable hands-free voice coaching"
              }
              className={cn(
                "h-8 gap-1.5 rounded-lg px-2.5 text-xs font-medium",
                voiceEnabled
                  ? "bg-muted/70 text-foreground hover:bg-muted"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              )}
            >
              <AudioLines
                className={cn(
                  "h-3.5 w-3.5",
                  voiceEnabled && "text-[#B8E600]"
                )}
                aria-hidden="true"
              />
              <span>Voice</span>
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
        )}
      </div>

      {/* Studio Mode Switcher right above the monitor */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Coaching studio mode"
          className="inline-flex items-center rounded-lg border border-border bg-muted/60 p-0.5 text-xs"
        >
          <button
            type="button"
            onClick={() => setStudioMode("live")}
            aria-pressed={studioMode === "live"}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors",
              studioMode === "live"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Live Camera</span>
          </button>

          <button
            type="button"
            onClick={() => setStudioMode("upload")}
            aria-pressed={studioMode === "upload"}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors",
              studioMode === "upload"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Upload Video</span>
          </button>

          {replays.length > 0 && (
            <button
              type="button"
              onClick={() => setStudioMode("replay")}
              aria-pressed={studioMode === "replay"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors",
                studioMode === "replay"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Film className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Replay</span>
              <span className="rounded-full bg-muted px-1.5 py-0.2 font-mono text-[10px] tabular-nums text-muted-foreground">
                {replays.length}
              </span>
            </button>
          )}
        </div>

        {isReanalyzing && (
          <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <span>Re-analyzing clip…</span>
          </div>
        )}
      </div>

      {/* Mode 1: Live Camera Coaching */}
      {studioMode === "live" && (
        <div className="space-y-4">
          <GuidedSessionBar
            activePlan={activePlan}
            currentBlockIndex={currentBlockIndex}
            completedBlocks={completedBlocks}
            currentSetReps={session.cumulativeReps}
            isResting={isResting}
            restSecondsRemaining={restSecondsRemaining}
            restTotalSeconds={restTotalSeconds}
            planCompleted={planCompleted}
            defaultExercise={selectedExercise}
            onSelectPlan={handleSelectPlan}
            onSkipRest={handleSkipRest}
            onExtendRest={handleExtendRest}
            onRestartPlan={handleRestartPlan}
          />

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
              onRecordingComplete={handleRecordingComplete}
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

              <div className="flex items-baseline gap-2 py-1">
                <RepCounter reps={session.cumulativeReps} />
                {currentBlock && (
                  <span className="font-mono text-xl font-medium tabular-nums text-muted-foreground">
                    / {currentBlock.targetReps}
                  </span>
                )}
              </div>

              {isGuidedPlan && completedBlocks.length > 0 && (
                <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  {completedBlocks.length} of {activePlan.blocks.length} sets
                  completed · {totalGuidedReps} total reps
                </p>
              )}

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
                  totalSaveableReps <= 0 || isSaving || isAlreadySaved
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
                  <span>{isGuidedPlan ? "Save Workout" : "Save Session"}</span>
                )}
              </Button>

              {isAlreadySaved ? (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{savedSummaryLabel ?? `Logged ${totalSaveableReps} reps`}</span>
                  <button
                    type="button"
                    onClick={() => navigate("/workouttracker")}
                    className="inline-flex items-center gap-0.5 font-medium text-foreground underline-offset-4 hover:underline"
                  >
                    View log
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <p className="text-center text-xs text-muted-foreground">
                  {isGuidedPlan
                    ? saveableGuidedBlocks.length > 0
                      ? `${saveableGuidedBlocks.length} ${saveableGuidedBlocks.length === 1 ? "set" : "sets"} · ${totalGuidedReps} reps ready to save`
                      : "Complete at least 1 rep to save"
                    : session.cumulativeReps > 0
                      ? `${session.cumulativeReps} ${activeConfig?.label.toLowerCase() ?? "reps"} ready to save`
                      : "Complete at least 1 rep to save"}
                </p>
              )}
            </div>
          </aside>
          </div>
        </div>
      )}

      {/* Mode 2: Upload Video for Local Pose Analysis */}
      {studioMode === "upload" && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-8">
            <VideoUploadCard
              active={selectedExercise !== null}
              exerciseName={selectedExercise}
              onAnalysisComplete={handleUploadComplete}
            />

            <ExerciseFormGuide exercise={selectedExercise} />
          </div>

          <aside
            aria-label="Video analysis guide"
            className="space-y-6 rounded-xl border border-border bg-card p-6 lg:col-span-4"
          >
            <div className="space-y-3">
              <h2 className="text-xs font-medium text-muted-foreground">
                How video analysis works
              </h2>

              <ol className="space-y-3 text-xs leading-relaxed text-muted-foreground">
                <li className="flex gap-2.5">
                  <span className="font-mono text-[11px] text-foreground">01</span>
                  <span>
                    Select an exercise above so the pose evaluator checks the right
                    joint angles and rep thresholds.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="font-mono text-[11px] text-foreground">02</span>
                  <span>
                    Drop or choose an MP4, MOV, or WebM clip. Processing runs 100%
                    on-device — your video never leaves your browser.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="font-mono text-[11px] text-foreground">03</span>
                  <span>
                    Review synced skeleton playback, jump straight to each rep, and
                    save your set to your Workout Log.
                  </span>
                </li>
              </ol>
            </div>

            {replays.length > 0 && (
              <div className="space-y-3 border-t border-border pt-6">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    Recent replays
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {replays.length}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {replays.map((item) => {
                    const itemConfig = getExerciseConfig(item.exercise);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveReplayId(item.id);
                          setStudioMode("replay");
                        }}
                        className="flex w-full items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2 text-left text-xs transition-colors hover:border-foreground/20 hover:bg-muted/60"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">
                            {itemConfig.label}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {item.source === "uploaded" ? "Uploaded" : "Recorded"} ·{" "}
                            {formatTimer(item.durationSec)}
                          </p>
                        </div>
                        <div className="shrink-0 text-right font-mono text-[11px] tabular-nums">
                          <p className="text-foreground">{item.totalReps} reps</p>
                          <p className="text-muted-foreground">{item.accuracy}%</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Mode 3: Interactive Form Replay */}
      {studioMode === "replay" && activeReplay && (
        <div className="mx-auto w-full max-w-5xl space-y-4">
          {replays.length > 1 && (
            <div
              role="group"
              aria-label="Recent replay clips"
              className="flex items-center gap-2 overflow-x-auto pb-1"
            >
              {replays.map((item) => {
                const itemConfig = getExerciseConfig(item.exercise);
                const isSelected = item.id === activeReplay.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveReplayId(item.id)}
                    aria-pressed={isSelected}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors",
                      isSelected
                        ? "border-foreground/25 bg-card text-foreground shadow-sm"
                        : "border-border bg-muted/40 text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                    )}
                  >
                    <span className="font-medium">{itemConfig.label}</span>
                    <span className="text-[11px] opacity-60">
                      {item.source === "uploaded" ? "Uploaded" : "Recorded"}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums opacity-80">
                      {item.totalReps}r · {item.accuracy}%
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <FormReplayPlayer
            session={activeReplay}
            onSaveToLog={handleSaveReplay}
            isSaving={isSavingReplay}
            isSaved={savedReplayIds.has(activeReplay.id)}
            onDeleteReplay={(id) => void handleDeleteReplay(id)}
            isSavedInVault={vaultSavedIds.has(activeReplay.id)}
            onBackToLive={() => setStudioMode("live")}
            onUploadAnother={() => setStudioMode("upload")}
            onReanalyze={() => void handleReanalyzeReplay()}
            canReanalyze={canReanalyze}
          />
        </div>
      )}
    </div>
  );
}
