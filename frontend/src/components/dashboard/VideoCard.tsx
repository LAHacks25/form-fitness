import { useState, useCallback, useRef, useEffect } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  Crosshair,
  Loader2,
  Server,
  Square,
  VideoOff,
  Volume2,
  VolumeX,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { GradeBadge } from "@/components/dashboard/GradeBadge";
import { playRepCue } from "@/lib/pose/audioCues";
import {
  createExerciseEvaluator,
  type ExerciseEvaluator,
} from "@/lib/pose/evaluators";
import {
  detectVideoFrame,
  initPoseLandmarker,
  isPoseLandmarkerReady,
} from "@/lib/pose/mediapipeEngine";
import { drawPoseOverlay } from "@/lib/pose/skeletonDrawer";
import {
  getExerciseConfig,
  type ExerciseId,
  type FormGrade,
  type PoseEngineMode,
} from "@/lib/pose/types";
import { cn } from "@/lib/utils";

/**
 * VideoCard — Dual-engine live pose coaching monitor.
 *
 * Supports two engines seamlessly:
 *   1. "local" (default): 30–60 FPS on-device MediaPipe PoseLandmarker (WebGL/CPU)
 *      running directly in the browser via requestAnimationFrame. Zero backend required.
 *   2. "server": Backend WebSocket /api/pose binary JPEG framing (8-byte LE frame-id
 *      header, quality 0.6, MAX_IN_FLIGHT=2 backpressure, padding-aware skeleton).
 *
 * UI-16: card surface is solid bg-card (no backdrop-blur on top-level card);
 *        only floating HUD overlays inside the video frame use backdrop-blur.
 * D-07:  camera-denied renders inline state with Retry button — NO toast.
 * T-05-06: no raw backend error messages/stack traces/WS close codes surfaced in UI.
 * T-05-08: WS URL derived from location.protocol / location.host (same-origin).
 */

type VideoState =
  | "idle"
  | "requesting"    // getUserMedia prompt showing
  | "streaming"     // <video> + glowing <canvas> overlay + studio HUD
  | "reconnecting"  // server WS drop, exponential backoff in progress
  | "camera-denied" // NotAllowedError / PermissionDeniedError (D-07)
  | "error";        // camera device error, model load failure, or WS exhausted

type ErrorKind = "camera" | "server" | "model";

export interface VideoMetricsPayload {
  grade: FormGrade | string;
  reps: number;
  goodReps: number;
  keypoints: number[][];
  feedback?: string;
  primaryAngle?: number;
  fps?: number;
  engine?: PoseEngineMode;
}

interface VideoCardProps {
  /** Whether an exercise is selected and camera coaching can be started. */
  active: boolean;
  /** Selected exercise identifier ("pushups" | "legraise" | "shoulderpress" | "squats"). */
  exerciseName?: ExerciseId | string;
  /** Pose inference engine ("local" on-device MediaPipe default, or "server" WS). */
  engineMode?: PoseEngineMode;
  /** Whether audio rep chimes are enabled (controlled when paired with onToggleSound). */
  soundEnabled?: boolean;
  /** Optional handler to toggle audio chimes from the in-video HUD. */
  onToggleSound?: () => void;
  /** Optional handler to switch engines (e.g. fallback to local when server fails). */
  onEngineChange?: (engine: PoseEngineMode) => void;
  /** Optional counter that resets the local pose evaluator & rep counters when incremented. */
  resetSignal?: number;
  /** Called on each evaluated pose frame with live telemetry. */
  onMetrics?: (metrics: VideoMetricsPayload) => void;
  /**
   * Called when the coaching stream starts/connects (true) or stops/drops (false).
   * Feeds useWorkoutSession so cumulative rep accounting tracks boundaries cleanly.
   */
  onConnectionChange?: (connected: boolean) => void;
  /** Optional wrapper class overrides (e.g. flush borderless mount inside studio grid). */
  className?: string;
}

// Server WS capture defaults (D-10)
const WS_OPEN = 1; // RFC 6455 WebSocket.OPEN
const MAX_IN_FLIGHT = 2;
const JPEG_QUALITY = 0.6;
const BACKOFF_MS = [500, 1000, 2000, 4000, 8000];

const PERMISSION_ERRORS = new Set(["NotAllowedError", "PermissionDeniedError"]);
const DEVICE_ERRORS = new Set([
  "NotFoundError",
  "NotReadableError",
  "DevicesNotFoundError",
  "OverconstrainedError",
]);

const VALID_EXERCISES = new Set<ExerciseId>([
  "pushups",
  "legraise",
  "shoulderpress",
  "squats",
]);

function resolveExerciseId(name: string): ExerciseId {
  if (VALID_EXERCISES.has(name as ExerciseId)) {
    return name as ExerciseId;
  }
  return "pushups";
}

function normalizeGrade(raw: string | undefined): FormGrade {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "GOOD" || upper === "BAD" || upper === "READY") {
    return upper;
  }
  return "";
}

function safePlayVideo(video: HTMLVideoElement): void {
  try {
    const playPromise = video.play?.();
    if (playPromise && typeof playPromise.catch === "function") {
      void playPromise.catch(() => {});
    }
  } catch {
    // Ignore autoplay / jsdom NotImplemented errors
  }
}

function syncOverlayCanvasSize(
  overlay: HTMLCanvasElement,
  video: HTMLVideoElement
): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = overlay.getBoundingClientRect();
  const targetW =
    rect.width > 0 ? Math.round(rect.width * dpr) : video.videoWidth || 640;
  const targetH =
    rect.height > 0 ? Math.round(rect.height * dpr) : video.videoHeight || 480;

  if (targetW > 0 && targetH > 0) {
    if (overlay.width !== targetW || overlay.height !== targetH) {
      overlay.width = targetW;
      overlay.height = targetH;
    }
  }
}

export function VideoCard({
  active,
  exerciseName = "",
  engineMode = "local",
  soundEnabled,
  onToggleSound,
  onEngineChange,
  resetSignal = 0,
  onMetrics,
  onConnectionChange,
  className,
}: VideoCardProps) {
  const [videoState, setVideoState] = useState<VideoState>("idle");
  const [errorKind, setErrorKind] = useState<ErrorKind>("camera");
  const [currentGrade, setCurrentGrade] = useState<FormGrade>("");
  const [liveFeedback, setLiveFeedback] = useState<string>("");
  const [liveFps, setLiveFps] = useState<number>(0);
  const [modelLoading, setModelLoading] = useState<boolean>(false);
  const [reconnectAttempt, setReconnectAttempt] = useState<number>(0);
  const [internalSoundEnabled, setInternalSoundEnabled] = useState<boolean>(true);

  const isSoundOn = soundEnabled ?? internalSoundEnabled;
  const handleSoundToggle = useCallback(() => {
    if (onToggleSound) {
      onToggleSound();
    } else {
      setInternalSoundEnabled((prev) => !prev);
    }
  }, [onToggleSound]);

  // DOM & stream refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const capCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Server WS refs
  const wsRef = useRef<WebSocket | null>(null);
  const inFlightRef = useRef(0);
  const nextFrameIdRef = useRef(1);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const captureTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Local MediaPipe RAF refs
  const rafIdRef = useRef<number | null>(null);
  const evaluatorRef = useRef<ExerciseEvaluator | null>(null);
  const sessionTokenRef = useRef(0);
  const isConnectedRef = useRef(false);

  // Rep audio cue + HUD throttling refs
  const prevRepsRef = useRef(0);
  const prevGoodRepsRef = useRef(0);
  const lastGradeRef = useRef<FormGrade>("");
  const lastFeedbackRef = useRef<string>("");
  const fpsWindowStartRef = useRef<number>(0);
  const fpsFrameCountRef = useRef<number>(0);
  const currentFpsRef = useRef<number>(0);

  // Latest prop refs (prevents stale closures in RAF & WS callbacks)
  const exerciseRef = useRef(exerciseName);
  const engineRef = useRef<PoseEngineMode>(engineMode);
  const soundEnabledRef = useRef(isSoundOn);
  const onMetricsRef = useRef(onMetrics);
  const onConnectionChangeRef = useRef(onConnectionChange);
  const videoStateRef = useRef<VideoState>(videoState);

  useEffect(() => {
    soundEnabledRef.current = isSoundOn;
  }, [isSoundOn]);

  useEffect(() => {
    onMetricsRef.current = onMetrics;
  }, [onMetrics]);

  useEffect(() => {
    onConnectionChangeRef.current = onConnectionChange;
  }, [onConnectionChange]);

  useEffect(() => {
    videoStateRef.current = videoState;
  }, [videoState]);

  const emitConnectionChange = useCallback((connected: boolean) => {
    if (isConnectedRef.current === connected) return;
    isConnectedRef.current = connected;
    onConnectionChangeRef.current?.(connected);
  }, []);

  const triggerRepAudioIfIncremented = useCallback(
    (reps: number, goodReps: number) => {
      if (reps > prevRepsRef.current) {
        const isGood = goodReps > prevGoodRepsRef.current;
        if (soundEnabledRef.current) {
          playRepCue(isGood);
        }
      }
      prevRepsRef.current = reps;
      prevGoodRepsRef.current = goodReps;
    },
    []
  );

  const recordFrameForFps = useCallback((now: number) => {
    if (fpsWindowStartRef.current === 0) {
      fpsWindowStartRef.current = now;
      fpsFrameCountRef.current = 0;
    }
    fpsFrameCountRef.current += 1;
    const elapsed = now - fpsWindowStartRef.current;
    if (elapsed >= 500) {
      const fps = Math.round((fpsFrameCountRef.current * 1000) / elapsed);
      currentFpsRef.current = fps;
      setLiveFps(fps);
      fpsWindowStartRef.current = now;
      fpsFrameCountRef.current = 0;
    }
  }, []);

  const clearOverlay = useCallback(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, overlay.width, overlay.height);
    }
  }, []);

  const stopEngineOnly = useCallback(() => {
    sessionTokenRef.current += 1;

    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (captureTimerRef.current !== null) {
      clearInterval(captureTimerRef.current);
      captureTimerRef.current = null;
    }
    if (reconnectTimerRef.current !== null) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.onerror = null;
      wsRef.current.onmessage = null;
      wsRef.current.onopen = null;
      wsRef.current.close();
      wsRef.current = null;
    }

    evaluatorRef.current = null;
    inFlightRef.current = 0;
    reconnectAttemptRef.current = 0;
    setReconnectAttempt(0);
    setModelLoading(false);
    setLiveFps(0);
    currentFpsRef.current = 0;
    fpsWindowStartRef.current = 0;
    fpsFrameCountRef.current = 0;
    prevRepsRef.current = 0;
    prevGoodRepsRef.current = 0;
    clearOverlay();
  }, [clearOverlay]);

  const stopStream = useCallback(
    (notifyDisconnect = false) => {
      stopEngineOnly();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      if (notifyDisconnect) {
        emitConnectionChange(false);
      }
    },
    [stopEngineOnly, emitConnectionChange]
  );

  // ---------------------------------------------------------------------------
  // Server Mode: binary JPEG encode + WebSocket /api/pose
  // ---------------------------------------------------------------------------
  const captureAndSend = useCallback(
    (ws: WebSocket, video: HTMLVideoElement, cap: HTMLCanvasElement) => {
      if (
        ws.readyState !== WS_OPEN ||
        inFlightRef.current >= MAX_IN_FLIGHT
      ) {
        return;
      }
      const ctx = cap.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, cap.width, cap.height);
      cap.toBlob(
        (blob) => {
          if (!blob || ws.readyState !== WS_OPEN) return;
          void blob.arrayBuffer().then((buf) => {
            if (ws.readyState !== WS_OPEN) return;
            const out = new Uint8Array(8 + buf.byteLength);
            new DataView(out.buffer).setBigUint64(
              0,
              BigInt(nextFrameIdRef.current++),
              true // little-endian (D-09)
            );
            out.set(new Uint8Array(buf), 8);
            inFlightRef.current++;
            ws.send(out);
          });
        },
        "image/jpeg",
        JPEG_QUALITY
      );
    },
    []
  );

  const connectWS = useCallback(
    (token: number) => {
      if (sessionTokenRef.current !== token) return;

      const attempt = reconnectAttemptRef.current;
      if (attempt >= BACKOFF_MS.length) {
        setErrorKind("server");
        setVideoState("error");
        emitConnectionChange(false);
        return;
      }

      const exName = resolveExerciseId(exerciseRef.current);
      // T-05-08: derive WS URL from location (same-origin)
      const wsUrl = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/pose`;
      const ws = new WebSocket(wsUrl);
      ws.binaryType = "arraybuffer";
      wsRef.current = ws;

      ws.onopen = () => {
        if (sessionTokenRef.current !== token || wsRef.current !== ws) {
          ws.close();
          return;
        }
        ws.send(JSON.stringify({ exercise: exName }));
        reconnectAttemptRef.current = 0;
        setReconnectAttempt(0);
        inFlightRef.current = 0;
        prevRepsRef.current = 0;
        prevGoodRepsRef.current = 0;
        emitConnectionChange(true);
        setVideoState("streaming");
      };

      ws.onmessage = (ev) => {
        if (sessionTokenRef.current !== token || wsRef.current !== ws) return;
        try {
          const d = JSON.parse(ev.data as string) as {
            frame_id?: number;
            error?: string;
            grade?: string;
            reps?: number;
            good_reps?: number;
            feedback?: string;
            keypoints?: number[][];
          };
          inFlightRef.current = Math.max(0, inFlightRef.current - 1);
          if (d.error) return;

          recordFrameForFps(performance.now());

          const serverReps = d.reps ?? 0;
          const goodReps = d.good_reps ?? 0;
          const grade = normalizeGrade(d.grade);
          const keypoints = d.keypoints ?? [];
          const feedback =
            d.feedback ||
            (grade === "GOOD"
              ? "Solid form — keep the rhythm steady!"
              : grade === "BAD"
                ? "Adjust alignment — check the form checklist below"
                : getExerciseConfig(resolveExerciseId(exerciseRef.current))
                    .shortCue);

          triggerRepAudioIfIncremented(serverReps, goodReps);

          if (grade !== lastGradeRef.current) {
            lastGradeRef.current = grade;
            setCurrentGrade(grade);
          }
          if (feedback !== lastFeedbackRef.current) {
            lastFeedbackRef.current = feedback;
            setLiveFeedback(feedback);
          }

          const overlay = overlayRef.current;
          const video = videoRef.current;
          if (overlay && video) {
            syncOverlayCanvasSize(overlay, video);
            const ctx = overlay.getContext("2d");
            if (ctx) {
              drawPoseOverlay(ctx, keypoints, {
                videoWidth: video.videoWidth || capCanvasRef.current?.width || 384,
                videoHeight:
                  video.videoHeight || capCanvasRef.current?.height || 288,
                canvasWidth: overlay.width,
                canvasHeight: overlay.height,
                grade,
                isPaddedSquare: true,
                mirrored: true,
              });
            }
          }

          onMetricsRef.current?.({
            grade,
            reps: serverReps,
            goodReps,
            keypoints,
            feedback,
            fps: currentFpsRef.current,
            engine: "server",
          });
        } catch (err) {
          console.error("VideoCard: WS message parse error:", err);
        }
      };

      ws.onclose = () => {
        if (sessionTokenRef.current !== token || wsRef.current !== ws) return;
        emitConnectionChange(false);

        const nextAttempt = reconnectAttemptRef.current + 1;
        reconnectAttemptRef.current = nextAttempt;
        setReconnectAttempt(nextAttempt);

        if (nextAttempt <= BACKOFF_MS.length) {
          setVideoState("reconnecting");
          const delay = BACKOFF_MS[nextAttempt - 1] ?? 8000;
          if (reconnectTimerRef.current !== null) {
            clearTimeout(reconnectTimerRef.current);
          }
          reconnectTimerRef.current = setTimeout(() => {
            reconnectTimerRef.current = null;
            connectWS(token);
          }, delay);
        } else {
          setErrorKind("server");
          setVideoState("error");
        }
      };

      ws.onerror = () => {
        // T-05-06: keep technical details out of UI
        console.error("VideoCard: WebSocket error");
      };
    },
    [emitConnectionChange, recordFrameForFps, triggerRepAudioIfIncremented]
  );

  const startServerEngine = useCallback(
    (token: number) => {
      nextFrameIdRef.current = 1;
      inFlightRef.current = 0;
      reconnectAttemptRef.current = 0;
      setReconnectAttempt(0);
      connectWS(token);

      captureTimerRef.current = setInterval(() => {
        if (sessionTokenRef.current !== token) return;
        const ws = wsRef.current;
        const video = videoRef.current;
        const cap = capCanvasRef.current;
        if (!ws || !video || !cap) return;

        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (vw && vh && (cap.width !== vw || cap.height !== vh)) {
          cap.width = vw;
          cap.height = vh;
        }
        captureAndSend(ws, video, cap);
      }, 1000 / 24);
    },
    [connectWS, captureAndSend]
  );

  // ---------------------------------------------------------------------------
  // Local Mode: 30–60 FPS on-device MediaPipe PoseLandmarker RAF loop
  // ---------------------------------------------------------------------------
  const startLocalEngine = useCallback(
    async (token: number) => {
      const exId = resolveExerciseId(exerciseRef.current);
      evaluatorRef.current = createExerciseEvaluator(exId);
      prevRepsRef.current = 0;
      prevGoodRepsRef.current = 0;
      lastGradeRef.current = "READY";
      const initialCue = getExerciseConfig(exId).shortCue;
      lastFeedbackRef.current = initialCue;
      setCurrentGrade("READY");
      setLiveFeedback(initialCue);

      // Show live camera feed immediately while model warms up
      setVideoState("streaming");
      emitConnectionChange(true);

      if (!isPoseLandmarkerReady()) {
        setModelLoading(true);
        try {
          await initPoseLandmarker();
        } catch (err) {
          console.error("VideoCard: failed to load on-device AI model:", err);
          if (sessionTokenRef.current !== token) return;
          setModelLoading(false);
          setErrorKind("model");
          setVideoState("error");
          emitConnectionChange(false);
          return;
        }
        if (sessionTokenRef.current !== token) return;
        setModelLoading(false);
      }

      const loop = () => {
        if (sessionTokenRef.current !== token) return;
        rafIdRef.current = requestAnimationFrame(loop);

        const video = videoRef.current;
        const overlay = overlayRef.current;
        if (!video || !overlay || video.readyState < 2) return;

        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) return;

        syncOverlayCanvasSize(overlay, video);
        const ctx = overlay.getContext("2d");
        if (!ctx) return;

        const now = performance.now();
        const keypoints = detectVideoFrame(video, now);
        recordFrameForFps(now);

        if (!keypoints) {
          ctx.clearRect(0, 0, overlay.width, overlay.height);
          const cue = "Step into frame so your full body is visible";
          if (lastFeedbackRef.current !== cue) {
            lastFeedbackRef.current = cue;
            setLiveFeedback(cue);
          }
          return;
        }

        if (!evaluatorRef.current) {
          evaluatorRef.current = createExerciseEvaluator(
            resolveExerciseId(exerciseRef.current)
          );
        }

        const evalResult = evaluatorRef.current.process(keypoints, vw, vh);
        drawPoseOverlay(ctx, evalResult.keypoints, {
          videoWidth: vw,
          videoHeight: vh,
          canvasWidth: overlay.width,
          canvasHeight: overlay.height,
          grade: evalResult.grade,
          isPaddedSquare: false,
          mirrored: true,
          primaryAngle: evalResult.primaryAngle,
        });

        triggerRepAudioIfIncremented(evalResult.reps, evalResult.goodReps);

        if (evalResult.grade !== lastGradeRef.current) {
          lastGradeRef.current = evalResult.grade;
          setCurrentGrade(evalResult.grade);
        }
        if (evalResult.feedback && evalResult.feedback !== lastFeedbackRef.current) {
          lastFeedbackRef.current = evalResult.feedback;
          setLiveFeedback(evalResult.feedback);
        }

        onMetricsRef.current?.({
          grade: evalResult.grade,
          reps: evalResult.reps,
          goodReps: evalResult.goodReps,
          keypoints: evalResult.keypoints,
          feedback: evalResult.feedback,
          primaryAngle: evalResult.primaryAngle,
          fps: currentFpsRef.current,
          engine: "local",
        });
      };

      rafIdRef.current = requestAnimationFrame(loop);
    },
    [emitConnectionChange, recordFrameForFps, triggerRepAudioIfIncremented]
  );

  // ---------------------------------------------------------------------------
  // Lifecycle handlers (Start / Stop / Retry)
  // ---------------------------------------------------------------------------
  const handleStart = useCallback(async () => {
    stopStream(false);
    const token = sessionTokenRef.current;
    setVideoState("requesting");
    setCurrentGrade("");
    setLiveFeedback("");

    const mode = engineRef.current;
    const videoConstraints: MediaTrackConstraints =
      mode === "local"
        ? { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" }
        : { width: { ideal: 384 }, facingMode: "user" };

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: false,
      });

      // Guard against unmount or stop while getUserMedia prompt was open
      if (sessionTokenRef.current !== token) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        safePlayVideo(videoRef.current);
      }

      if (mode === "local") {
        void startLocalEngine(token);
      } else {
        startServerEngine(token);
      }
    } catch (err) {
      if (sessionTokenRef.current !== token) return;
      const errorName = (err as { name?: string })?.name ?? "";
      console.error("VideoCard: getUserMedia error:", err);
      if (PERMISSION_ERRORS.has(errorName)) {
        setVideoState("camera-denied");
      } else if (DEVICE_ERRORS.has(errorName)) {
        setErrorKind("camera");
        setVideoState("error");
      } else {
        setErrorKind("camera");
        setVideoState("error");
      }
    }
  }, [stopStream, startLocalEngine, startServerEngine]);

  const handleStop = useCallback(() => {
    stopStream(true);
    setVideoState("idle");
    setCurrentGrade("");
    setLiveFeedback("");
    lastGradeRef.current = "";
    lastFeedbackRef.current = "";
  }, [stopStream]);

  const handleRetry = useCallback(() => {
    stopStream(false);
    void handleStart();
  }, [stopStream, handleStart]);

  // Attach MediaStream to <video> whenever streaming/reconnecting mounts the element
  useEffect(() => {
    if (videoState !== "streaming" && videoState !== "reconnecting") return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    safePlayVideo(video);
  }, [videoState]);

  // Mid-stream exercise switch: seamlessly reset local evaluator or inform server WS
  useEffect(() => {
    const prev = exerciseRef.current;
    exerciseRef.current = exerciseName;
    if (!exerciseName || prev === exerciseName) return;

    const exId = resolveExerciseId(exerciseName);
    const cue = getExerciseConfig(exId).shortCue;

    if (
      videoStateRef.current === "streaming" ||
      videoStateRef.current === "reconnecting"
    ) {
      prevRepsRef.current = 0;
      prevGoodRepsRef.current = 0;
      lastGradeRef.current = "READY";
      lastFeedbackRef.current = cue;
      setCurrentGrade("READY");
      setLiveFeedback(cue);
      clearOverlay();

      if (engineRef.current === "local") {
        evaluatorRef.current = createExerciseEvaluator(exId);
      } else if (wsRef.current?.readyState === WS_OPEN) {
        wsRef.current.send(JSON.stringify({ exercise: exId }));
      }
    }
  }, [exerciseName, clearOverlay]);

  // Mid-stream engine switch: swap processing loop without dropping the webcam stream
  useEffect(() => {
    const prevEngine = engineRef.current;
    engineRef.current = engineMode;
    if (prevEngine === engineMode) return;

    if (
      (videoStateRef.current === "streaming" ||
        videoStateRef.current === "reconnecting") &&
      streamRef.current
    ) {
      stopEngineOnly();
      emitConnectionChange(false);
      const token = sessionTokenRef.current;
      if (engineMode === "local") {
        void startLocalEngine(token);
      } else {
        startServerEngine(token);
      }
    }
  }, [
    engineMode,
    stopEngineOnly,
    emitConnectionChange,
    startLocalEngine,
    startServerEngine,
  ]);

  // External reset signal (e.g. Reset Session button in dashboard)
  const prevResetSignalRef = useRef(resetSignal);
  useEffect(() => {
    if (resetSignal === prevResetSignalRef.current) return;
    prevResetSignalRef.current = resetSignal;
    evaluatorRef.current?.reset();
    prevRepsRef.current = 0;
    prevGoodRepsRef.current = 0;
    if (
      videoStateRef.current === "streaming" &&
      engineRef.current === "server" &&
      wsRef.current?.readyState === WS_OPEN &&
      exerciseRef.current
    ) {
      // Re-send exercise selection so backend resets its rep counter too
      wsRef.current.send(
        JSON.stringify({ exercise: resolveExerciseId(exerciseRef.current) })
      );
    }
  }, [resetSignal]);

  // Stop everything on unmount or when active becomes false
  useEffect(() => {
    if (!active) {
      stopStream(true);
      setVideoState("idle");
      setCurrentGrade("");
      setLiveFeedback("");
      lastGradeRef.current = "";
      lastFeedbackRef.current = "";
    }
    return () => {
      stopStream(true);
    };
  }, [active, stopStream]);

  const activeExerciseConfig = exerciseName
    ? getExerciseConfig(resolveExerciseId(exerciseName))
    : null;

  return (
    <div
      className={cn(
        "relative flex flex-col overflow-hidden rounded-sm border border-border bg-[#0A0A0B]",
        className
      )}
    >
      {/* Hardware Studio Monitor */}
      <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden bg-[#0A0A0B]">
        {/* Subtle viewfinder corner brackets (+ ticks) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 z-10"
        >
          {/* Top-left bracket */}
          <span className="absolute top-0 left-0 h-4 w-4 border-t border-l border-white/25" />
          {/* Top-right bracket */}
          <span className="absolute top-0 right-0 h-4 w-4 border-t border-r border-white/25" />
          {/* Bottom-left bracket */}
          <span className="absolute bottom-0 left-0 h-4 w-4 border-b border-l border-white/25" />
          {/* Bottom-right bracket */}
          <span className="absolute right-0 bottom-0 h-4 w-4 border-r border-b border-white/25" />
        </div>

        {/* Idle state: architectural viewfinder grid */}
        {videoState === "idle" && (
          <div
            className="relative flex h-full w-full flex-col items-center justify-center gap-5 p-6 text-center"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)",
              backgroundSize: "36px 36px",
            }}
          >
            {/* Center optical reticle mark */}
            <div
              className={cn(
                "flex h-12 w-12 items-center justify-center rounded-sm border bg-[#121214]",
                active
                  ? "border-[#D4FF00]/60 text-[#D4FF00]"
                  : "border-[#242428] text-[#8A8A93]"
              )}
            >
              <Crosshair className="h-5 w-5" aria-hidden="true" />
            </div>

            <div className="space-y-1.5">
              <p className="font-heading text-xl font-bold uppercase tracking-wider text-[#F4F4F0] sm:text-2xl">
                {active && activeExerciseConfig
                  ? `CAMERA READY // ${activeExerciseConfig.label}`
                  : active
                    ? "CAMERA READY"
                    : "SELECT A MOVEMENT TO ARM CAMERA"}
              </p>
              <p className="max-w-md font-sans text-xs text-[#8A8A93]">
                {active
                  ? "Position yourself in frame and press Start Camera for real-time biomechanical tracking."
                  : "Pick an exercise above to arm the camera and launch live pose coaching."}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-sm border border-[#242428] bg-[#121214] px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-[#8A8A93]">
                {engineMode === "local" ? (
                  <>
                    <Cpu className="h-3 w-3 text-[#D4FF00]" aria-hidden="true" />
                    <span>ON-DEVICE MEDIAPIPE AI // PRIVATE &amp; LOCAL</span>
                  </>
                ) : (
                  <>
                    <Server className="h-3 w-3 text-[#D4FF00]" aria-hidden="true" />
                    <span>SERVER MOVENET // WEBSOCKET</span>
                  </>
                )}
              </span>
            </div>

            <Button
              variant="default"
              size="lg"
              onClick={() => void handleStart()}
              disabled={!active}
              className="h-10 gap-2 rounded-sm bg-[#D4FF00] px-6 font-mono text-xs font-bold uppercase tracking-widest text-[#0A0A0B] hover:bg-[#D4FF00]/90 disabled:bg-[#18181B] disabled:text-[#8A8A93] disabled:opacity-100"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              Start Camera
            </Button>
          </div>
        )}

        {/* Requesting state — getUserMedia prompt showing */}
        {videoState === "requesting" && (
          <>
            <Skeleton className="absolute inset-0 h-full w-full rounded-none bg-[#121214]" />
            <div className="relative z-10 flex flex-col items-center gap-3 rounded-sm border border-[#242428] bg-[#0A0A0B]/95 px-6 py-5">
              <Loader2
                className="h-5 w-5 animate-spin text-[#D4FF00]"
                aria-hidden="true"
              />
              <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#F4F4F0]">
                Waiting for camera access…
              </p>
            </div>
          </>
        )}

        {/* Streaming / Reconnecting states */}
        {(videoState === "streaming" || videoState === "reconnecting") && (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 h-full w-full object-cover"
              style={{ transform: "scaleX(-1)" }}
            />
            {/* Machined biomechanical telemetry canvas (mirrored in drawPoseOverlay so angle tags stay readable) */}
            <canvas
              ref={overlayRef}
              className="pointer-events-none absolute inset-0 h-full w-full"
            />

            {/* Top-left HUD: Crisp opaque carbon telemetry bar + mute + STOP */}
            <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5">
              <div className="inline-flex h-7 items-center gap-2 rounded-sm border border-[#242428] bg-[#0A0A0B]/90 px-2.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#F4F4F0]">
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    videoState === "reconnecting"
                      ? "animate-pulse bg-[#FF453A]"
                      : "animate-pulse bg-[#D4FF00]"
                  )}
                />
                <span className="tabular-nums">
                  {videoState === "reconnecting"
                    ? "RECONNECTING"
                    : `LIVE${liveFps > 0 ? ` // ${liveFps} FPS` : ""} // ${
                        engineMode === "local" ? "ON-DEVICE AI" : "SERVER MOVENET"
                      }`}
                </span>
              </div>

              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={handleSoundToggle}
                aria-label={isSoundOn ? "Mute audio cues" : "Enable audio cues"}
                aria-pressed={isSoundOn}
                className="h-7 w-7 rounded-sm border-[#242428] bg-[#0A0A0B]/90 text-[#F4F4F0] hover:border-[#D4FF00]/70 hover:bg-[#18181B] hover:text-[#D4FF00]"
              >
                {isSoundOn ? (
                  <Volume2 className="h-3.5 w-3.5 text-[#D4FF00]" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 text-[#8A8A93]" aria-hidden="true" />
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleStop}
                aria-label="Stop camera"
                className="h-7 gap-1.5 rounded-sm border-[#242428] bg-[#0A0A0B]/90 px-2.5 font-mono text-[10px] font-bold uppercase tracking-widest text-[#F4F4F0] hover:border-[#FF453A]/80 hover:bg-[#FF453A]/15 hover:text-[#FF453A]"
              >
                <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                STOP
              </Button>
            </div>

            {/* Top-right HUD: Sharp GradeBadge */}
            <div className="absolute top-3 right-3 z-20">
              <GradeBadge
                grade={currentGrade || "READY"}
                variant="overlay"
              />
            </div>

            {/* Model warm-up banner (shown while camera preview is already live) */}
            {modelLoading && (
              <div className="absolute top-12 left-1/2 z-20 -translate-x-1/2">
                <div className="inline-flex items-center gap-2 rounded-sm border border-[#D4FF00]/50 bg-[#0A0A0B]/92 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#D4FF00]">
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-[#D4FF00]"
                    aria-hidden="true"
                  />
                  <span>INITIALIZING ON-DEVICE AI MODEL…</span>
                </div>
              </div>
            )}

            {/* Bottom edge HUD: Full-width hardware coaching cue strip */}
            {liveFeedback && videoState === "streaming" && (
              <div
                role="status"
                aria-live="polite"
                className={cn(
                  "pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-center justify-center gap-2.5 border-t bg-[#0A0A0B]/90 px-4 py-2.5",
                  currentGrade === "GOOD"
                    ? "border-[#D4FF00]/45 text-[#D4FF00]"
                    : currentGrade === "BAD"
                      ? "border-[#FF453A]/60 text-[#FF453A]"
                      : "border-border text-[#F4F4F0]"
                )}
              >
                {currentGrade === "GOOD" ? (
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-[#D4FF00]"
                    aria-hidden="true"
                  />
                ) : currentGrade === "BAD" ? (
                  <AlertTriangle
                    className="h-4 w-4 shrink-0 text-[#FF453A]"
                    aria-hidden="true"
                  />
                ) : (
                  <Crosshair
                    className="h-4 w-4 shrink-0 text-[#8A8A93]"
                    aria-hidden="true"
                  />
                )}
                <span className="truncate font-mono text-xs font-medium tracking-wide">
                  {liveFeedback}
                </span>
              </div>
            )}

            {/* Reconnecting scrim (server WS mode) */}
            {videoState === "reconnecting" && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-[#0A0A0B]/80 p-6 text-center">
                <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-[#FF453A]" />
                <p className="font-heading text-lg font-bold uppercase tracking-wider text-[#F4F4F0]">
                  CONNECTION LOST
                </p>
                <p className="font-mono text-xs text-[#8A8A93]">
                  ATTEMPT {reconnectAttempt} / {BACKOFF_MS.length} — RECONNECTING…
                </p>
              </div>
            )}
          </>
        )}

        {/* Camera-denied state (D-07) — inline, NO toast */}
        {videoState === "camera-denied" && (
          <div className="flex flex-col items-center gap-4 p-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-sm border border-[#FF453A]/40 bg-[#121214]">
              <VideoOff className="h-5 w-5 text-[#FF453A]" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="font-heading text-lg font-bold uppercase tracking-wider text-[#F4F4F0]">
                Camera access needed
              </p>
              <p className="max-w-xs font-sans text-xs text-[#8A8A93]">
                Allow camera access in your browser to start live form coaching.
                Click Retry after granting permission.
              </p>
            </div>
            <Button
              variant="default"
              onClick={handleRetry}
              className="rounded-sm bg-[#D4FF00] px-5 font-mono text-xs font-bold uppercase tracking-widest text-[#0A0A0B] hover:bg-[#D4FF00]/90"
            >
              Retry
            </Button>
          </div>
        )}

        {/* Error state — accurately distinguishes camera vs server vs model error */}
        {videoState === "error" && (
          <div className="flex flex-col items-center gap-4 p-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-sm border border-[#FF453A]/40 bg-[#121214]">
              {errorKind === "camera" ? (
                <VideoOff className="h-5 w-5 text-[#FF453A]" aria-hidden="true" />
              ) : (
                <WifiOff className="h-5 w-5 text-[#FF453A]" aria-hidden="true" />
              )}
            </div>
            <p className="max-w-sm font-sans text-xs leading-relaxed text-[#8A8A93]">
              {errorKind === "camera"
                ? "Camera unavailable. It may be in use by another app or disconnected. Try again."
                : errorKind === "model"
                  ? "On-device AI model failed to initialize. Check your connection and retry."
                  : "Pose server unreachable. Switch to On-Device AI for instant local coaching, or retry."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="default"
                onClick={handleRetry}
                className="rounded-sm bg-[#D4FF00] px-5 font-mono text-xs font-bold uppercase tracking-widest text-[#0A0A0B] hover:bg-[#D4FF00]/90"
              >
                Retry
              </Button>
              {errorKind === "server" && onEngineChange && (
                <Button
                  variant="outline"
                  onClick={() => {
                    onEngineChange("local");
                    stopStream(false);
                    engineRef.current = "local";
                    void handleStart();
                  }}
                  className="rounded-sm border-[#242428] bg-[#121214] font-mono text-xs uppercase tracking-wider text-[#F4F4F0] hover:border-[#D4FF00]/60 hover:text-[#D4FF00]"
                >
                  Switch to On-Device AI
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Off-screen JPEG capture canvas used only in server WS mode */}
      <canvas ref={capCanvasRef} className="hidden" />
    </div>
  );
}
