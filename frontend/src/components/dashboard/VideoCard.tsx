import { useState, useCallback } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type VideoState = "idle" | "connecting" | "streaming" | "error";

interface VideoCardProps {
  /** Whether an exercise is selected and streaming should be available. */
  active: boolean;
  /** Current grade string from the SSE stream — shown as overlay badge. */
  grade: string;
}

/**
 * VideoCard — MJPEG video feed with idle/connecting/streaming/error state machine.
 *
 * State transitions (Pitfall 5 — MJPEG state machine):
 *   idle      → connecting (user clicks "Start Camera")
 *   connecting→ streaming  (img src is set; MJPEG never fires terminal onLoad)
 *   streaming → error      (img onError — camera unavailable, backend down, 401)
 *   error     → connecting (user clicks "Retry" — new cache-busting src param)
 *
 * Per UI-16: card body is solid bg-zinc-800; ONLY the overlay grade badge uses
 * backdrop-blur (glassmorphism).
 *
 * T-04-ERR: error messages are generic — no backend stack traces in the UI.
 */
export function VideoCard({ active, grade }: VideoCardProps) {
  const [videoState, setVideoState] = useState<VideoState>("idle");
  const [cacheKey, setCacheKey] = useState<number>(Date.now());

  const handleStart = useCallback(() => {
    setCacheKey(Date.now());
    setVideoState("connecting");
  }, []);

  const handleStop = useCallback(() => {
    fetch("/api/stop_camera", { method: "GET" })
      .then((r) => r.json())
      .then((d) => console.log(d.message))
      .catch((e) => console.error("Stop camera error:", e));
    setVideoState("idle");
  }, []);

  const handleError = useCallback(() => {
    // T-04-ERR: surface generic copy only; console.error is OK but not the UI
    console.error("VideoCard: MJPEG feed error — camera unavailable or backend offline");
    setVideoState("error");
    toast.error("Could not start the camera feed.");
  }, []);

  const handleRetry = useCallback(() => {
    setCacheKey(Date.now());
    setVideoState("connecting");
  }, []);

  const videoSrc = `/api/video_feed?t=${cacheKey}`;

  return (
    <div className="relative flex flex-col bg-zinc-800 rounded-2xl shadow-lg overflow-hidden">
      {/* Video area */}
      <div className="relative aspect-video w-full bg-zinc-900 flex items-center justify-center">
        {/* Idle state */}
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

        {/* Connecting / Streaming states: show the MJPEG img */}
        {(videoState === "connecting" || videoState === "streaming") && (
          <>
            {/* Skeleton shown while connecting (before first frame arrives) */}
            {videoState === "connecting" && (
              <Skeleton className="absolute inset-0 w-full h-full rounded-none" />
            )}
            <img
              key={cacheKey}
              src={videoSrc}
              alt="Live camera feed"
              className={cn(
                "w-full h-full object-cover",
                videoState === "connecting" ? "opacity-0" : "opacity-100"
              )}
              onLoad={() => {
                // MJPEG (multipart/x-mixed-replace) fires `load` on the first
                // decoded frame. Use it to reveal the feed (connecting → streaming).
                // It may fire again per frame; the functional guard keeps it idempotent.
                setVideoState((s) => (s === "connecting" ? "streaming" : s));
              }}
              onError={handleError}
            />
            {/* Stop button overlay */}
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
            {/* Grade overlay badge — ONLY glassmorphic element (UI-16) */}
            {grade && (
              <div className="absolute top-3 left-3">
                <span
                  className={cn(
                    "inline-flex items-center rounded-lg px-3 py-1 text-sm font-semibold",
                    "backdrop-blur-md bg-black/40 border border-white/20 text-white"
                  )}
                >
                  {grade}
                </span>
              </div>
            )}
          </>
        )}

        {/* Error state */}
        {videoState === "error" && (
          <div className="flex flex-col items-center gap-4 p-6 text-center">
            <p className="text-sm text-muted-foreground max-w-xs">
              Camera unavailable. It may be in use by another app or the backend is offline. Try again.
            </p>
            <Button variant="default" onClick={handleRetry}>
              Retry
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
