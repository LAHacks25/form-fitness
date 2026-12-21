import {
  useState,
  useRef,
  useCallback,
  useEffect,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { AlertTriangle, Film, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GradeBadge } from "@/components/dashboard/GradeBadge";
import { analyzeUploadedVideo } from "@/lib/pose/videoAnalyzer";
import { drawPoseOverlay } from "@/lib/pose/skeletonDrawer";
import type { FormTimelineSample, ReplaySession } from "@/lib/pose/replayTypes";
import {
  getExerciseConfig,
  type ExerciseId,
  type FormGrade,
} from "@/lib/pose/types";
import { cn } from "@/lib/utils";

export interface VideoUploadCardProps {
  active: boolean;
  exerciseName: ExerciseId | null;
  onAnalysisComplete: (session: ReplaySession, sourceFile: File) => void;
  className?: string;
}

type UploadState = "idle" | "analyzing" | "error";

interface AnalysisProgress {
  percent: number;
  currentTime: number;
  duration: number;
  reps: number;
  goodReps: number;
  grade: FormGrade;
}

const INITIAL_PROGRESS: AnalysisProgress = {
  percent: 0,
  currentTime: 0,
  duration: 0,
  reps: 0,
  goodReps: 0,
  grade: "READY",
};

const VIDEO_EXTENSION_RE = /\.(mp4|mov|webm|m4v|mkv|avi|ogv)$/i;

function isSupportedVideoFile(file: File): boolean {
  if (file.type && file.type.startsWith("video/")) {
    return true;
  }
  return VIDEO_EXTENSION_RE.test(file.name);
}

function syncCanvasDimensions(
  canvas: HTMLCanvasElement,
  videoWidth: number,
  videoHeight: number
): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const targetW =
    rect.width > 0 ? Math.round(rect.width * dpr) : videoWidth || 640;
  const targetH =
    rect.height > 0 ? Math.round(rect.height * dpr) : videoHeight || 360;

  if (targetW > 0 && targetH > 0) {
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }
}

function drawCoverVideoFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  canvasWidth: number,
  canvasHeight: number
): void {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (vw <= 0 || vh <= 0 || canvasWidth <= 0 || canvasHeight <= 0) return;

  const scale = Math.max(canvasWidth / vw, canvasHeight / vh);
  const renderedWidth = vw * scale;
  const renderedHeight = vh * scale;
  const offsetX = (canvasWidth - renderedWidth) / 2;
  const offsetY = (canvasHeight - renderedHeight) / 2;

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.drawImage(video, offsetX, offsetY, renderedWidth, renderedHeight);
}

function getFriendlyErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message.trim();
    if (
      msg.length > 0 &&
      msg.length <= 160 &&
      !msg.includes("\n") &&
      !/stack|TypeError|ReferenceError/i.test(msg)
    ) {
      return msg;
    }
  }
  return "We could not analyze this video. Try a standard MP4, MOV, or WebM clip.";
}

/**
 * VideoUploadCard — Calm minimalist local video uploader & real-time pose
 * analyzer card matching the 16:9 footprint of VideoCard.
 */
export function VideoUploadCard({
  active,
  exerciseName,
  onAnalysisComplete,
  className,
}: VideoUploadCardProps) {
  const [uploadState, setUploadState] = useState<UploadState>("idle");
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const [progress, setProgress] = useState<AnalysisProgress>(INITIAL_PROGRESS);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusAnnouncement, setStatusAnnouncement] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const frameCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const onAnalysisCompleteRef = useRef(onAnalysisComplete);

  useEffect(() => {
    onAnalysisCompleteRef.current = onAnalysisComplete;
  }, [onAnalysisComplete]);

  // Abort any in-flight video analysis when unmounting
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const canUpload = active && exerciseName !== null;
  const exerciseConfig = exerciseName ? getExerciseConfig(exerciseName) : null;

  const renderPreviewFrame = useCallback(
    (video: HTMLVideoElement, sample: FormTimelineSample) => {
      const vw = video.videoWidth || 640;
      const vh = video.videoHeight || 360;

      const frameCanvas = frameCanvasRef.current;
      if (frameCanvas) {
        syncCanvasDimensions(frameCanvas, vw, vh);
        const frameCtx = frameCanvas.getContext("2d");
        if (frameCtx) {
          drawCoverVideoFrame(
            frameCtx,
            video,
            frameCanvas.width,
            frameCanvas.height
          );
        }
      }

      const overlayCanvas = overlayCanvasRef.current;
      if (overlayCanvas) {
        syncCanvasDimensions(overlayCanvas, vw, vh);
        const overlayCtx = overlayCanvas.getContext("2d");
        if (overlayCtx) {
          drawPoseOverlay(overlayCtx, sample.keypoints, {
            videoWidth: vw,
            videoHeight: vh,
            canvasWidth: overlayCanvas.width,
            canvasHeight: overlayCanvas.height,
            grade: sample.grade,
            isPaddedSquare: false,
            mirrored: false,
            primaryAngle: sample.primaryAngle,
          });
        }
      }
    },
    []
  );

  const startAnalysis = useCallback(
    async (file: File) => {
      if (!active || !exerciseName) return;

      if (!isSupportedVideoFile(file)) {
        setErrorMessage(
          "Unsupported file format. Please choose an MP4, MOV, or WebM video."
        );
        setUploadState("error");
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setFileName(file.name);
      setErrorMessage("");
      setProgress(INITIAL_PROGRESS);
      setStatusAnnouncement("Starting local video analysis");
      setUploadState("analyzing");

      try {
        const session = await analyzeUploadedVideo(file, exerciseName, {
          signal: controller.signal,
          onProgress: (next) => {
            if (controller.signal.aborted) return;
            setProgress(next);
          },
          onFramePreview: (video, sample) => {
            if (controller.signal.aborted) return;
            renderPreviewFrame(video, sample);
          },
        });

        if (controller.signal.aborted) return;

        abortControllerRef.current = null;
        setStatusAnnouncement(
          `Analysis complete. ${session.totalReps} ${
            session.totalReps === 1 ? "rep" : "reps"
          } detected.`
        );
        setUploadState("idle");
        onAnalysisCompleteRef.current(session, file);
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError") ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          if (abortControllerRef.current === controller) {
            abortControllerRef.current = null;
          }
          setStatusAnnouncement("Video analysis canceled");
          setUploadState("idle");
          return;
        }

        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setErrorMessage(getFriendlyErrorMessage(err));
        setUploadState("error");
      }
    },
    [active, exerciseName, renderPreviewFrame]
  );

  const handleChooseClick = useCallback(() => {
    if (!canUpload) return;
    fileInputRef.current?.click();
  }, [canUpload]);

  const handleFileChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file) {
        void startAnalysis(file);
      }
    },
    [startAnalysis]
  );

  const handleDragOver = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      if (!canUpload || uploadState === "analyzing") return;
      event.dataTransfer.dropEffect = "copy";
      if (!isDragging) {
        setIsDragging(true);
      }
    },
    [canUpload, uploadState, isDragging]
  );

  const handleDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setIsDragging(false);
      if (!canUpload || uploadState === "analyzing") return;
      const file = event.dataTransfer.files?.[0];
      if (file) {
        void startAnalysis(file);
      }
    },
    [canUpload, uploadState, startAnalysis]
  );

  const handleCancel = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setUploadState("idle");
    setProgress(INITIAL_PROGRESS);
    setStatusAnnouncement("Video analysis canceled");
  }, []);

  const handleTryAnother = useCallback(() => {
    setErrorMessage("");
    setUploadState("idle");
    if (canUpload) {
      fileInputRef.current?.click();
    }
  }, [canUpload]);

  const clampedPercent = Math.max(
    0,
    Math.min(100, Math.round(progress.percent))
  );

  return (
    <div
      className={cn(
        "relative flex flex-col overflow-hidden rounded-xl border border-border bg-card",
        className
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Upload workout video file"
        tabIndex={-1}
      />

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "relative flex aspect-video w-full items-center justify-center overflow-hidden bg-card transition-colors",
          isDragging && canUpload && uploadState === "idle" && "bg-white/[0.03]"
        )}
      >
        {/* Idle state: drag-and-drop zone + Bone White CTA */}
        {uploadState === "idle" && (
          <div
            className={cn(
              "flex h-full w-full flex-col items-center justify-center gap-4 p-6 text-center transition-colors",
              isDragging &&
                canUpload &&
                "ring-1 ring-inset ring-foreground/25"
            )}
          >
            <div
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-full border border-border bg-muted/60 text-muted-foreground transition-colors",
                isDragging &&
                  canUpload &&
                  "border-foreground/30 text-foreground"
              )}
            >
              <Upload className="h-5 w-5" aria-hidden="true" />
            </div>

            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                {!canUpload
                  ? "Select an exercise above, then upload a video"
                  : isDragging
                    ? "Drop video to analyze"
                    : exerciseConfig
                      ? `Upload a ${exerciseConfig.label} clip`
                      : "Drop a workout video here"}
              </p>
              <p className="text-xs text-muted-foreground">
                MP4, MOV, or WebM · Analyzed locally in your browser
              </p>
            </div>

            <Button
              type="button"
              variant="default"
              size="default"
              onClick={handleChooseClick}
              disabled={!canUpload}
              className="h-9 gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-40"
            >
              <Film className="h-4 w-4" aria-hidden="true" />
              Choose Video
            </Button>
          </div>
        )}

        {/* Analyzing state: live preview frame + pose skeleton + semantic progress */}
        {uploadState === "analyzing" && (
          <>
            <canvas
              ref={frameCanvasRef}
              className="absolute inset-0 h-full w-full bg-[#0B0B0C]"
              aria-hidden="true"
            />
            <canvas
              ref={overlayCanvasRef}
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            />

            {/* Top-left HUD */}
            <div className="absolute top-3 left-3 z-20">
              <div className="inline-flex h-7 items-center gap-2 rounded-full border border-white/10 bg-[#0B0B0C]/65 px-3 text-xs font-medium text-foreground backdrop-blur-md">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#B8E600]"
                />
                <span>
                  Analyzing
                  {exerciseConfig ? ` · ${exerciseConfig.label}` : ""}
                </span>
              </div>
            </div>

            {/* Top-right GradeBadge */}
            <div className="absolute top-3 right-3 z-20">
              <GradeBadge
                grade={progress.grade || "READY"}
                variant="overlay"
                className="h-7 rounded-full px-2.5 text-[11px]"
              />
            </div>

            {/* Bottom progress HUD */}
            <div className="absolute inset-x-0 bottom-0 z-20 border-t border-white/10 bg-[#0B0B0C]/80 px-4 py-3 backdrop-blur-md">
              <div className="mb-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-foreground">
                    {fileName}
                  </p>
                  <p
                    role="status"
                    aria-live="polite"
                    className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground"
                  >
                    Analyzing · {clampedPercent}% · {progress.reps}{" "}
                    {progress.reps === 1 ? "rep" : "reps"} detected
                  </p>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCancel}
                  className="h-7 shrink-0 gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 text-xs text-foreground/85 hover:bg-white/[0.08] hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancel
                </Button>
              </div>

              <progress
                className="form-progress"
                max={100}
                value={clampedPercent}
                aria-label="Analyzing workout video"
              />
            </div>
          </>
        )}

        {/* Error state */}
        {uploadState === "error" && (
          <div className="flex flex-col items-center gap-4 p-6 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-red-500/25 bg-red-500/10 text-red-400">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                Unable to analyze video
              </p>
              <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                {errorMessage}
              </p>
            </div>
            <Button
              type="button"
              variant="default"
              size="default"
              onClick={handleTryAnother}
              className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Try another video
            </Button>
          </div>
        )}
      </div>

      {/* Screen-reader status region for completion/cancellation announcements */}
      {uploadState !== "analyzing" && statusAnnouncement && (
        <p role="status" aria-live="polite" className="visually-hidden">
          {statusAnnouncement}
        </p>
      )}
    </div>
  );
}
