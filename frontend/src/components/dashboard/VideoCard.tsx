import { useState, useCallback, useRef, useEffect } from "react";
import { VideoOff, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * VideoCard — Phase 5 rewrite: browser getUserMedia + canvas encode + WS + padding-aware skeleton overlay.
 *
 * State machine (6 states):
 *   idle        → requesting  (user clicks "Start Camera"; getUserMedia prompt appears)
 *   requesting  → streaming   (camera granted + WS open + first frame rendered)
 *   requesting  → camera-denied (NotAllowedError / PermissionDeniedError)
 *   requesting  → error       (NotFoundError / NotReadableError / device error)
 *   streaming   → idle        (user clicks "Stop")
 *   streaming   → reconnecting (mid-workout WS drop; auto-reconnect with backoff)
 *   reconnecting → streaming  (reconnect succeeds)
 *   reconnecting → error      (backoff exhausted — 5 attempts)
 *   camera-denied → requesting (user clicks "Retry")
 *   error       → requesting  (user clicks "Retry")
 *
 * UI-16: card body is solid bg-zinc-800; ONLY the overlay grade badge uses backdrop-blur (glassmorphism).
 * D-07: camera-denied shows inline state — NO toast.
 * D-10: 384px ideal width, JPEG quality 0.6, 8-byte LE frame-id header, MAX_IN_FLIGHT=2 drop-oldest.
 * D-11: skeleton overlay undoes MoveNet 192-square padding (padX/padY correction).
 * T-05-06: no backend error messages/stack traces/WS close codes surfaced in UI.
 * T-05-07: MAX_IN_FLIGHT=2 backpressure — client never floods the WS buffer.
 * T-05-08: WS URL derived from location.protocol/location.host (same-origin).
 */

type VideoState =
  | "idle"
  | "requesting"     // getUserMedia prompt is showing
  | "streaming"      // <video> + <canvas> overlay
  | "reconnecting"   // mid-workout WS drop, backoff in progress
  | "camera-denied"  // NotAllowedError / PermissionDeniedError (D-07)
  | "error";         // device error or backoff exhausted

interface VideoCardProps {
  /** Whether an exercise is selected and streaming should be available. */
  active: boolean;
  /** The selected exercise name to send in WS connect message. */
  exerciseName?: string;
  /** Called each time the server returns a metrics frame during streaming. */
  onMetrics?: (metrics: {
    grade: string;
    reps: number;
    goodReps: number;
    keypoints: number[][];
  }) => void;
  /**
   * Called when the WS connection opens (true) or closes/drops (false).
   * Used by dashboard to feed the correct `connected` flag into
   * useWorkoutSession so D-06 cumulative rep accounting fires correctly.
   */
  onConnectionChange?: (connected: boolean) => void;
}

// D-10: capture defaults
const MAX_IN_FLIGHT = 2;
const JPEG_QUALITY = 0.6;

// D-06: backoff sequence — 5 attempts
const BACKOFF_MS = [500, 1000, 2000, 4000, 8000];

// Camera permission error sets
const PERMISSION_ERRORS = new Set(["NotAllowedError", "PermissionDeniedError"]);
const DEVICE_ERRORS = new Set([
  "NotFoundError",
  "NotReadableError",
  "DevicesNotFoundError",
]);

// COCO-17 skeleton edges (MoveNet keypoint order)
const EDGES = [
  [0, 1], [0, 2], [1, 3], [2, 4], [0, 5], [0, 6],
  [5, 7], [7, 9], [6, 8], [8, 10], [5, 6], [5, 11],
  [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
];

/**
 * drawSkeleton — padding-aware skeleton overlay (D-11).
 * MoveNet uses resize_with_pad to 192×192. Keypoints are normalized to the padded square.
 * This function undoes the padding to land back in capture-pixel space.
 *
 * Source: spike 001 index.html drawSkeleton() — exact implementation.
 */
function drawSkeleton(kp: number[][], canvas: HTMLCanvasElement): void {
  const W = canvas.width;
  const H = canvas.height;
  const side = Math.max(W, H);
  const padX = (side - W) / 2;
  const padY = (side - H) / 2;
  const px = (i: number) => kp[i][1] * side - padX;
  const py = (i: number) => kp[i][0] * side - padY;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, W, H);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#22c55e"; // green-500
  ctx.fillStyle = "#f59e0b";   // amber-500

  for (const [a, b] of EDGES) {
    if (kp[a][2] < 0.3 || kp[b][2] < 0.3) continue;
    ctx.beginPath();
    ctx.moveTo(px(a), py(a));
    ctx.lineTo(px(b), py(b));
    ctx.stroke();
  }

  for (let i = 0; i < 17; i++) {
    if (kp[i][2] < 0.3) continue;
    ctx.beginPath();
    ctx.arc(px(i), py(i), 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function VideoCard({
  active,
  exerciseName = "",
  onMetrics,
  onConnectionChange,
}: VideoCardProps) {
  const [videoState, setVideoState] = useState<VideoState>("idle");
  const [currentGrade, setCurrentGrade] = useState<string>("");

  // Refs for imperative WS/DOM/backpressure state
  const videoRef = useRef<HTMLVideoElement>(null);
  const capCanvasRef = useRef<HTMLCanvasElement>(null);   // off-screen capture canvas
  const overlayRef = useRef<HTMLCanvasElement>(null);     // visible skeleton canvas
  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inFlightRef = useRef(0);
  const nextFrameIdRef = useRef(1);
  const reconnectAttemptRef = useRef(0);
  const captureTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // WR-03: keep a ref to the current exercise name so reconnect closures always
  // use the latest value without re-creating connectWS on every prop change.
  const exerciseRef = useRef(exerciseName);
  useEffect(() => { exerciseRef.current = exerciseName; }, [exerciseName]);

  const stopStream = useCallback(() => {
    if (captureTimerRef.current) {
      clearInterval(captureTimerRef.current);
      captureTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.onclose = null; // prevent reconnect on intentional close
      wsRef.current.close();
      wsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const captureAndSend = useCallback(
    (ws: WebSocket, video: HTMLVideoElement, cap: HTMLCanvasElement) => {
      if (ws.readyState !== WebSocket.OPEN || inFlightRef.current >= MAX_IN_FLIGHT) {
        return;
      }
      const ctx = cap.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, cap.width, cap.height);
      cap.toBlob(
        (blob) => {
          if (!blob || ws.readyState !== WebSocket.OPEN) return;
          blob.arrayBuffer().then((buf) => {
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
        JPEG_QUALITY // D-10: quality 0.6
      );
    },
    []
  );

  const connectWS = useCallback(
    () => {
      const attempt = reconnectAttemptRef.current;
      if (attempt >= BACKOFF_MS.length) {
        setVideoState("error");
        return;
      }

      // WR-03: read exercise name from ref so reconnect closures always see the
      // current exercise even if the prop changed while a reconnect was pending.
      const exName = exerciseRef.current;

      // T-05-08: derive WS URL from location (same-origin)
      const wsUrl = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/pose`;
      const ws = new WebSocket(wsUrl);
      ws.binaryType = "arraybuffer";
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ exercise: exName }));
        reconnectAttemptRef.current = 0;
        // CR-03: reset backpressure counter at connection start so stranded
        // in-flight counts from a prior dropped connection don't stall this one.
        inFlightRef.current = 0;
        // CR-02: signal new connection boundary to dashboard → useWorkoutSession
        onConnectionChange?.(true);
        setVideoState("streaming");
      };

      ws.onmessage = (ev) => {
        try {
          const d = JSON.parse(ev.data as string) as {
            frame_id?: number;
            error?: string;
            grade?: string;
            reps?: number;
            good_reps?: number;
            keypoints?: number[][];
          };
          inFlightRef.current = Math.max(0, inFlightRef.current - 1);
          if (d.error) return;

          // WR-01: cumulative rep accumulation is the hook's responsibility.
          // VideoCard forwards raw serverReps; useWorkoutSession owns the total.
          const serverReps = d.reps ?? 0;
          const grade = d.grade ?? "";
          const goodReps = d.good_reps ?? 0;
          const keypoints = d.keypoints ?? [];

          setCurrentGrade(grade);

          if (overlayRef.current && keypoints.length > 0) {
            drawSkeleton(keypoints, overlayRef.current);
          }

          onMetrics?.({
            grade,
            reps: serverReps,
            goodReps,
            keypoints,
          });
        } catch (err) {
          console.error("VideoCard: WS message parse error:", err);
        }
      };

      ws.onclose = () => {
        // stopStream sets ws.onclose = null before closing; if this fires with
        // wsRef still pointing at this ws instance it's an unintentional drop.
        if (wsRef.current !== ws) return;
        // CR-02: signal disconnect BEFORE scheduling reconnect so the hook can
        // observe the connection-false → connection-true boundary on reconnect.
        onConnectionChange?.(false);
        const nextAttempt = reconnectAttemptRef.current + 1;
        reconnectAttemptRef.current = nextAttempt;
        if (nextAttempt <= BACKOFF_MS.length) {
          setVideoState("reconnecting");
          const delay = BACKOFF_MS[nextAttempt - 1] ?? 8000;
          // WR-03: connectWS reads exerciseRef.current at call time — no stale
          // closure on the exercise name across reconnects.
          setTimeout(() => connectWS(), delay);
        } else {
          setVideoState("error");
        }
      };

      ws.onerror = () => {
        // T-05-06: no error details surfaced in UI; console.error is OK
        console.error("VideoCard: WebSocket error");
      };
    },
    // WR-04: exerciseName is now read via exerciseRef (not captured in closure),
    // so it is NOT a dep here. onConnectionChange and onMetrics are stable
    // callbacks from dashboard (useCallback). captureAndSend is not called here.
    [onConnectionChange, onMetrics]
  );

  const handleStart = useCallback(async () => {
    setVideoState("requesting");
    inFlightRef.current = 0;
    nextFrameIdRef.current = 1;
    reconnectAttemptRef.current = 0;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 384 } }, // D-10: 384px ideal width
        audio: false,
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
        // Size the capture canvas to match actual video dimensions
        const cap = capCanvasRef.current;
        if (cap && videoRef.current.videoWidth) {
          cap.width = videoRef.current.videoWidth;
          cap.height = videoRef.current.videoHeight;
          if (overlayRef.current) {
            overlayRef.current.width = cap.width;
            overlayRef.current.height = cap.height;
          }
        }
      }

      // Open WS connection — sends exercise name on open (read via exerciseRef)
      connectWS();

      // Start capture loop at ~24fps
      captureTimerRef.current = setInterval(() => {
        if (wsRef.current && videoRef.current && capCanvasRef.current) {
          // Keep the capture canvas matched to the REAL video dimensions.
          // A <canvas> defaults to 300x150 (never 0), so the old
          // `cap.width === 0` guard never fired — frames were captured
          // squished to 300x150, distorting aspect ratio enough that MoveNet
          // confidence collapsed below 0.3 (no skeleton, no reps). Resize
          // whenever the canvas does not match the current video dimensions.
          const cap = capCanvasRef.current;
          const vw = videoRef.current.videoWidth;
          const vh = videoRef.current.videoHeight;
          if (vw && vh && (cap.width !== vw || cap.height !== vh)) {
            cap.width = vw;
            cap.height = vh;
            if (overlayRef.current) {
              overlayRef.current.width = vw;
              overlayRef.current.height = vh;
            }
          }
          captureAndSend(wsRef.current, videoRef.current, cap);
        }
      }, 1000 / 24);
    } catch (err) {
      const errorName = (err as { name?: string }).name ?? "";
      console.error("VideoCard: getUserMedia error:", err);
      if (PERMISSION_ERRORS.has(errorName)) {
        setVideoState("camera-denied");
      } else if (DEVICE_ERRORS.has(errorName)) {
        setVideoState("error");
      } else {
        setVideoState("error");
      }
    }
  // WR-03: exerciseName removed from deps — accessed via exerciseRef inside connectWS
  }, [connectWS, captureAndSend]);

  const handleStop = useCallback(() => {
    stopStream();
    setVideoState("idle");
    setCurrentGrade("");
  }, [stopStream]);

  const handleRetry = useCallback(() => {
    stopStream();
    handleStart();
  }, [stopStream, handleStart]);

  // Attach the captured stream to the <video> element once it is mounted.
  // handleStart acquires the stream while videoState is still "requesting"
  // (the <video> only renders in streaming/reconnecting, so videoRef is null
  // at that point). The transition to "streaming" mounts the element here, so
  // (re)attach the stream and start playback once the element exists — without
  // this the feed renders black and the capture loop ships empty frames.
  useEffect(() => {
    if (videoState !== "streaming" && videoState !== "reconnecting") return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    void video.play().catch(() => {});
    // Size the capture/overlay canvases once the real video dimensions exist.
    const cap = capCanvasRef.current;
    if (cap && video.videoWidth) {
      cap.width = video.videoWidth;
      cap.height = video.videoHeight;
      if (overlayRef.current) {
        overlayRef.current.width = cap.width;
        overlayRef.current.height = cap.height;
      }
    }
  }, [videoState]);

  // Stop everything on unmount or when active becomes false
  useEffect(() => {
    if (!active) {
      stopStream();
      setVideoState("idle");
      setCurrentGrade("");
    }
    return () => {
      stopStream();
    };
  }, [active, stopStream]);

  return (
    <div className="relative flex flex-col bg-zinc-800 rounded-2xl shadow-lg overflow-hidden">
      {/* Video area */}
      <div className="relative aspect-video w-full bg-zinc-900 flex items-center justify-center">

        {/* idle state */}
        {videoState === "idle" && (
          <div className="flex flex-col items-center gap-4 p-6 text-center">
            <p className="text-sm text-muted-foreground max-w-xs">
              Pick an exercise and press Start Camera to begin form coaching.
            </p>
            <Button
              variant="default"
              onClick={handleStart}
              disabled={!active}
            >
              Start Camera
            </Button>
          </div>
        )}

        {/* requesting state — getUserMedia prompt showing */}
        {videoState === "requesting" && (
          <>
            <Skeleton className="absolute inset-0 w-full h-full rounded-none" />
            <p className="relative z-10 text-sm text-muted-foreground">
              Waiting for camera access…
            </p>
          </>
        )}

        {/* streaming / reconnecting states — video + canvas overlay */}
        {(videoState === "streaming" || videoState === "reconnecting") && (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover"
              style={{ transform: "scaleX(-1)" }}
            />
            {/* Visible skeleton overlay canvas */}
            <canvas
              ref={overlayRef}
              className="absolute inset-0 w-full h-full pointer-events-none"
              style={{ transform: "scaleX(-1)" }}
            />

            {/* Grade overlay badge — ONLY glassmorphic element (UI-16) */}
            {currentGrade && (
              <div className="absolute top-3 left-3">
                <span
                  className={cn(
                    "inline-flex items-center rounded-lg px-3 py-1 text-sm font-semibold",
                    "backdrop-blur-md bg-black/40 border border-white/20 text-white"
                  )}
                >
                  {currentGrade}
                </span>
              </div>
            )}

            {/* Stop button */}
            <div className="absolute bottom-3 right-3">
              <Button
                variant="outline"
                size="sm"
                onClick={handleStop}
                className="bg-black/50 border-white/20 text-white hover:bg-black/70"
              >
                Stop
              </Button>
            </div>

            {/* Reconnecting scrim — solid bg (no backdrop-blur, UI-16) */}
            {videoState === "reconnecting" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 gap-3">
                <span className="animate-pulse inline-block h-3 w-3 rounded-full bg-amber-500" />
                <p className="text-sm font-normal text-white">Connection lost</p>
                <p className="text-xs text-zinc-300">
                  Attempt {reconnectAttemptRef.current} of {BACKOFF_MS.length} — reconnecting…
                </p>
              </div>
            )}
          </>
        )}

        {/* camera-denied state (D-07) — inline, no toast */}
        {videoState === "camera-denied" && (
          <div className="flex flex-col items-center gap-4 p-6 text-center">
            <VideoOff className="h-8 w-8 text-muted-foreground mb-1" />
            <p className="text-sm font-normal text-foreground">Camera access needed</p>
            <p className="text-sm text-muted-foreground max-w-xs">
              Allow camera access in your browser to start a workout. Click Retry after granting permission.
            </p>
            <Button variant="default" onClick={handleRetry}>
              Retry
            </Button>
          </div>
        )}

        {/* error state — device error or backoff exhausted */}
        {videoState === "error" && (
          <div className="flex flex-col items-center gap-4 p-6 text-center">
            <WifiOff className="h-8 w-8 text-muted-foreground mb-1" />
            <p className="text-sm text-muted-foreground max-w-xs">
              Camera unavailable. It may be in use by another app. Try again.
            </p>
            <Button variant="default" onClick={handleRetry}>
              Retry
            </Button>
          </div>
        )}
      </div>

      {/* Off-screen capture canvas (not rendered in the DOM visual tree) */}
      <canvas ref={capCanvasRef} className="hidden" />
    </div>
  );
}
