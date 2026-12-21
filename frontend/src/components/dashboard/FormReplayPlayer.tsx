import {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
  type ChangeEvent,
  type CSSProperties,
} from "react";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  HardDrive,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { GradeBadge } from "@/components/dashboard/GradeBadge";
import { TelemetryNumber } from "@/components/dashboard/RepCounter";
import { drawPoseOverlay } from "@/lib/pose/skeletonDrawer";
import {
  findSampleAtTime,
  type FormTimelineSample,
  type RepEvent,
  type ReplaySession,
} from "@/lib/pose/replayTypes";
import { getExerciseConfig, type FormGrade } from "@/lib/pose/types";
import { cn } from "@/lib/utils";

export interface FormReplayPlayerProps {
  session: ReplaySession;
  onSaveToLog?: (session: ReplaySession) => Promise<void> | void;
  isSaving?: boolean;
  isSaved?: boolean;
  onBackToLive?: () => void;
  onUploadAnother?: () => void;
  onReanalyze?: () => void;
  canReanalyze?: boolean;
  onDeleteReplay?: (id: string) => void;
  isSavedInVault?: boolean;
  className?: string;
}

const PLAYBACK_SPEEDS = [0.25, 0.5, 1, 1.5] as const;
const MAX_STRIP_SEGMENTS = 80;

function formatTime(sec: number): string {
  const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
  const totalSeconds = Math.floor(safe);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function safePlayVideo(video: HTMLVideoElement): void {
  try {
    const result = video.play?.();
    if (result && typeof result.catch === "function") {
      void result.catch(() => {});
    }
  } catch {
    // Ignore autoplay / jsdom NotImplemented errors
  }
}

function safePauseVideo(video: HTMLVideoElement): void {
  if (video.paused) return;
  try {
    video.pause?.();
  } catch {
    // Ignore jsdom NotImplemented errors
  }
}

function syncOverlayCanvasSize(
  overlay: HTMLCanvasElement,
  fallbackW: number,
  fallbackH: number
): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = overlay.getBoundingClientRect();
  const targetW = rect.width > 0 ? Math.round(rect.width * dpr) : fallbackW;
  const targetH = rect.height > 0 ? Math.round(rect.height * dpr) : fallbackH;

  if (targetW > 0 && targetH > 0) {
    if (overlay.width !== targetW || overlay.height !== targetH) {
      overlay.width = targetW;
      overlay.height = targetH;
    }
  }
}

function buildQualityStripSegments(samples: FormTimelineSample[]): FormGrade[] {
  if (samples.length === 0) return [];
  if (samples.length <= MAX_STRIP_SEGMENTS) {
    return samples.map((sample) => sample.grade);
  }

  const segments: FormGrade[] = [];
  const bucketSize = samples.length / MAX_STRIP_SEGMENTS;
  for (let i = 0; i < MAX_STRIP_SEGMENTS; i++) {
    const start = Math.floor(i * bucketSize);
    const end = Math.max(start + 1, Math.floor((i + 1) * bucketSize));
    const count = end - start;
    let badCount = 0;
    let goodCount = 0;

    for (let j = start; j < end; j++) {
      const grade = samples[j]?.grade;
      if (grade === "BAD") badCount++;
      else if (grade === "GOOD") goodCount++;
    }

    if (badCount > 0 && badCount / count >= 0.3) {
      segments.push("BAD");
    } else if (goodCount > 0) {
      segments.push("GOOD");
    } else {
      segments.push("READY");
    }
  }
  return segments;
}

function getSegmentColorClass(grade: FormGrade): string {
  if (grade === "GOOD") return "bg-[#B8E600]";
  if (grade === "BAD") return "bg-[#F87171]";
  return "bg-[#3F3F46]";
}

function buildFormReportText(
  session: ReplaySession,
  exerciseLabel: string
): string {
  const roundedAccuracy = Math.max(
    0,
    Math.min(100, Math.round(session.accuracy))
  );
  const lines: string[] = [
    `Form Fitness Report — ${exerciseLabel}`,
    `Reps: ${session.totalReps} | Good reps: ${session.goodReps} | Form score: ${roundedAccuracy}%`,
  ];

  if (session.repEvents.length > 0) {
    lines.push("");
    lines.push("Rep breakdown:");
    for (const rep of session.repEvents) {
      const status = rep.good ? "Good" : "Needs work";
      const cueSuffix = rep.feedback ? ` — ${rep.feedback}` : "";
      lines.push(
        `- Rep ${rep.repNumber} (${formatTime(rep.timeSec)}): ${status}${cueSuffix}`
      );
    }
  }

  if (session.topCues.length > 0) {
    lines.push("");
    lines.push("Top coaching cues:");
    for (const cue of session.topCues) {
      lines.push(`- ${cue}`);
    }
  }

  return lines.join("\n");
}

/**
 * FormReplayPlayer — Interactive workout video replay player with synchronized
 * pose skeleton overlay, color-coded form quality timeline, clickable rep
 * breakdown chips, and calm minimalist form assessment summary.
 */
export function FormReplayPlayer({
  session,
  onSaveToLog,
  isSaving = false,
  isSaved = false,
  onBackToLive,
  onUploadAnother,
  onReanalyze,
  canReanalyze = false,
  onDeleteReplay,
  isSavedInVault = false,
  className,
}: FormReplayPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState<number>(session.durationSec);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [showOverlay, setShowOverlay] = useState(true);
  const [copiedReport, setCopiedReport] = useState(false);
  const [activeSample, setActiveSample] = useState<FormTimelineSample | null>(
    () => findSampleAtTime(session.samples, 0)
  );

  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const rafIdRef = useRef<number | null>(null);
  const copiedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeSampleRef = useRef<FormTimelineSample | null>(activeSample);
  const showOverlayRef = useRef<boolean>(showOverlay);

  useEffect(() => {
    showOverlayRef.current = showOverlay;
  }, [showOverlay]);

  const exerciseConfig = useMemo(
    () => getExerciseConfig(session.exercise),
    [session.exercise]
  );

  const stripSegments = useMemo(
    () => buildQualityStripSegments(session.samples),
    [session.samples]
  );

  const effectiveDuration =
    Number.isFinite(videoDuration) && videoDuration > 0
      ? videoDuration
      : Math.max(session.durationSec, 0.1);

  const clampedTime = Math.min(Math.max(currentTime, 0), effectiveDuration);
  const progressPercent =
    effectiveDuration > 0 ? (clampedTime / effectiveDuration) * 100 : 0;

  const renderAtTime = useCallback(
    (timeSec: number) => {
      const sample = findSampleAtTime(session.samples, timeSec);
      if (sample !== activeSampleRef.current) {
        activeSampleRef.current = sample;
        setActiveSample(sample);
      }

      const overlay = overlayRef.current;
      if (!overlay) return;

      const video = videoRef.current;
      const vw = video?.videoWidth || session.videoWidth || 640;
      const vh = video?.videoHeight || session.videoHeight || 360;
      syncOverlayCanvasSize(overlay, vw, vh);

      const ctx = overlay.getContext("2d");
      if (!ctx) return;

      if (!showOverlayRef.current || !sample || sample.keypoints.length === 0) {
        ctx.clearRect(0, 0, overlay.width, overlay.height);
        return;
      }

      drawPoseOverlay(ctx, sample.keypoints, {
        videoWidth: vw,
        videoHeight: vh,
        canvasWidth: overlay.width,
        canvasHeight: overlay.height,
        grade: sample.grade,
        isPaddedSquare: false,
        mirrored: session.mirrored,
        primaryAngle: sample.primaryAngle,
      });
    },
    [session.samples, session.videoWidth, session.videoHeight, session.mirrored]
  );

  // Reset playback state cleanly when switching to a different replay session
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setVideoDuration(session.durationSec);
    setPlaybackRate(1);
    setCopiedReport(false);
    if (copiedTimeoutRef.current !== null) {
      clearTimeout(copiedTimeoutRef.current);
      copiedTimeoutRef.current = null;
    }
    const initial = findSampleAtTime(session.samples, 0);
    activeSampleRef.current = initial;
    setActiveSample(initial);

    const video = videoRef.current;
    if (video) {
      safePauseVideo(video);
      video.playbackRate = 1;
      try {
        video.currentTime = 0;
      } catch {
        // Ignore jsdom seek errors
      }
    }
    renderAtTime(0);
  }, [session.id, session.durationSec, session.samples, renderAtTime]);

  // Redraw overlay immediately when toggled on/off while paused or playing
  useEffect(() => {
    const time = videoRef.current?.currentTime ?? currentTime;
    renderAtTime(time);
  }, [showOverlay, renderAtTime, currentTime]);

  // Keep canvas aligned if viewport resizes
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      const time = videoRef.current?.currentTime ?? 0;
      renderAtTime(time);
    });
    observer.observe(overlay);
    return () => observer.disconnect();
  }, [renderAtTime]);

  // 60fps overlay synchronization loop while video is playing
  useEffect(() => {
    if (!isPlaying) {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      return;
    }

    const tick = () => {
      const video = videoRef.current;
      if (video) {
        const t = video.currentTime;
        setCurrentTime(t);
        renderAtTime(t);
      }
      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [isPlaying, renderAtTime]);

  const handleTogglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || !isPlaying) {
      if (
        Number.isFinite(effectiveDuration) &&
        video.currentTime >= effectiveDuration - 0.05
      ) {
        video.currentTime = 0;
        setCurrentTime(0);
        renderAtTime(0);
      }
      video.playbackRate = playbackRate;
      safePlayVideo(video);
      setIsPlaying(true);
    } else {
      safePauseVideo(video);
      setIsPlaying(false);
    }
  }, [isPlaying, effectiveDuration, playbackRate, renderAtTime]);

  const handleSeek = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const nextTime = Number(event.target.value);
      if (!Number.isFinite(nextTime)) return;
      const clamped = Math.max(0, Math.min(effectiveDuration, nextTime));
      if (videoRef.current) {
        videoRef.current.currentTime = clamped;
      }
      setCurrentTime(clamped);
      renderAtTime(clamped);
    },
    [effectiveDuration, renderAtTime]
  );

  const handleStepBack = useCallback(() => {
    const baseTime = videoRef.current?.currentTime ?? currentTime;
    const target = Math.max(0, baseTime - 2);
    if (videoRef.current) {
      videoRef.current.currentTime = target;
    }
    setCurrentTime(target);
    renderAtTime(target);
  }, [currentTime, renderAtTime]);

  const handleSpeedChange = useCallback((speed: number) => {
    setPlaybackRate(speed);
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, []);

  const handleJumpToRep = useCallback(
    (rep: RepEvent) => {
      const target = Math.max(0, rep.timeSec - 0.8);
      const video = videoRef.current;
      if (video) {
        video.currentTime = target;
        video.playbackRate = playbackRate;
        safePlayVideo(video);
      }
      setCurrentTime(target);
      renderAtTime(target);
      setIsPlaying(true);
    },
    [playbackRate, renderAtTime]
  );

  const handleVideoSyncEvent = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (Number.isFinite(video.duration) && video.duration > 0) {
      setVideoDuration(video.duration);
    }
    setCurrentTime(video.currentTime);
    renderAtTime(video.currentTime);
  }, [renderAtTime]);

  useEffect(() => {
    return () => {
      if (copiedTimeoutRef.current !== null) {
        clearTimeout(copiedTimeoutRef.current);
      }
    };
  }, []);

  const handleCopyReport = useCallback(async () => {
    const reportText = buildFormReportText(session, exerciseConfig.label);
    let copied = false;

    try {
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === "function"
      ) {
        await navigator.clipboard.writeText(reportText);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== "undefined") {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = reportText;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand("copy");
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedReport(true);
      if (copiedTimeoutRef.current !== null) {
        clearTimeout(copiedTimeoutRef.current);
      }
      copiedTimeoutRef.current = setTimeout(() => {
        setCopiedReport(false);
        copiedTimeoutRef.current = null;
      }, 2000);
    }
  }, [session, exerciseConfig.label]);

  const roundedAccuracy = Math.max(
    0,
    Math.min(100, Math.round(session.accuracy))
  );
  const accuracyFillColor = roundedAccuracy >= 60 ? "#B8E600" : "#F87171";
  const currentGrade: FormGrade = activeSample?.grade || "READY";
  const currentFeedback = activeSample?.feedback ?? "";

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {/* 1. Video + Synced Skeleton Viewport */}
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-[#0B0B0C]">
        <video
          ref={videoRef}
          src={session.videoUrl}
          playsInline
          muted
          preload="metadata"
          onClick={handleTogglePlay}
          onLoadedMetadata={handleVideoSyncEvent}
          onDurationChange={handleVideoSyncEvent}
          onLoadedData={handleVideoSyncEvent}
          onTimeUpdate={handleVideoSyncEvent}
          onSeeked={handleVideoSyncEvent}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            handleVideoSyncEvent();
          }}
          className={cn(
            "h-full w-full cursor-pointer object-cover",
            session.mirrored && "-scale-x-100"
          )}
        />

        <canvas
          ref={overlayRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        />

        {/* Quiet top-left HUD pill */}
        <div className="absolute top-3 left-3 z-20">
          <div className="inline-flex h-7 items-center gap-2 rounded-full border border-white/10 bg-[#0B0B0C]/65 px-3 text-xs font-medium text-foreground backdrop-blur-md">
            <span>
              {session.source === "recorded" ? "Recorded" : "Uploaded"}
            </span>
            <span className="text-muted-foreground" aria-hidden="true">
              ·
            </span>
            <span className="text-foreground/90">{exerciseConfig.label}</span>
          </div>
        </div>

        {/* Quiet top-right HUD: synced GradeBadge + Overlay toggle */}
        <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
          <GradeBadge
            grade={currentGrade}
            variant="overlay"
            className="h-7 rounded-full px-2.5 text-[11px]"
          />

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowOverlay((prev) => !prev)}
            aria-pressed={showOverlay}
            aria-label={
              showOverlay ? "Hide pose overlay" : "Show pose overlay"
            }
            className="h-7 gap-1.5 rounded-full border border-white/10 bg-[#0B0B0C]/65 px-2.5 text-xs font-medium text-foreground/85 backdrop-blur-md hover:bg-[#0B0B0C]/85 hover:text-foreground"
          >
            {showOverlay ? (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <EyeOff
                className="h-3.5 w-3.5 text-muted-foreground"
                aria-hidden="true"
              />
            )}
            <span>Overlay</span>
          </Button>
        </div>

        {/* Quiet bottom coaching cue pill */}
        {currentFeedback && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex justify-center"
          >
            <div
              className={cn(
                "inline-flex max-w-full items-center gap-2 rounded-full border bg-[#0B0B0C]/70 px-3.5 py-1.5 text-xs backdrop-blur-md",
                currentGrade === "GOOD"
                  ? "border-emerald-500/25 text-foreground"
                  : currentGrade === "BAD"
                    ? "border-red-500/30 text-red-200"
                    : "border-white/10 text-foreground/90"
              )}
            >
              {currentGrade === "GOOD" ? (
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-[#B8E600]"
                  aria-hidden="true"
                />
              ) : currentGrade === "BAD" ? (
                <AlertTriangle
                  className="h-3.5 w-3.5 shrink-0 text-[#F87171]"
                  aria-hidden="true"
                />
              ) : null}
              <span className="truncate">{currentFeedback}</span>
            </div>
          </div>
        )}
      </div>

      {/* 2. Playback Controls & Color-Coded Form Timeline */}
      <div className="space-y-3 rounded-xl border border-border bg-card p-4">
        {/* Form Quality Strip */}
        <div className="space-y-1.5">
          <div
            role="img"
            aria-label="Form quality timeline across replay"
            className="flex h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            {stripSegments.length > 0 ? (
              stripSegments.map((grade, idx) => (
                <span
                  key={idx}
                  className={cn("h-full flex-1", getSegmentColorClass(grade))}
                />
              ))
            ) : (
              <span className="h-full w-full bg-[#3F3F46]" />
            )}
          </div>

          <input
            type="range"
            className="replay-scrubber w-full"
            min={0}
            max={effectiveDuration}
            step={0.05}
            value={clampedTime}
            onChange={handleSeek}
            aria-label="Seek workout replay"
            style={
              {
                "--replay-progress": `${progressPercent}%`,
              } as CSSProperties
            }
          />
        </div>

        {/* Transport bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? "Pause replay" : "Play replay"}
              className="h-8 gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              {isPlaying ? (
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isPlaying ? "Pause" : "Play"}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleStepBack}
              aria-label="Step back 2 seconds"
              className="h-8 gap-1 rounded-lg border-border px-2.5 font-mono text-xs tabular-nums"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>-2s</span>
            </Button>

            <div
              role="group"
              aria-label="Playback speed"
              className="inline-flex items-center rounded-lg border border-border bg-secondary/60 p-0.5"
            >
              {PLAYBACK_SPEEDS.map((speed) => {
                const selected = playbackRate === speed;
                return (
                  <button
                    key={speed}
                    type="button"
                    onClick={() => handleSpeedChange(speed)}
                    aria-pressed={selected}
                    aria-label={`Playback speed ${speed}x`}
                    className={cn(
                      "rounded-md px-2 py-1 font-mono text-[11px] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                      selected
                        ? "bg-foreground/12 font-medium text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {speed}×
                  </button>
                );
              })}
            </div>

            <span className="ml-1 font-mono text-xs tabular-nums text-muted-foreground">
              {formatTime(clampedTime)} / {formatTime(effectiveDuration)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <a
              href={session.videoUrl}
              download={session.fileName}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium text-foreground transition-colors hover:border-white/15 hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download</span>
            </a>

            {onReanalyze && canReanalyze && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onReanalyze}
                className="h-8 gap-1.5 rounded-lg border-border px-2.5 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Re-analyze</span>
              </Button>
            )}

            {onUploadAnother && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onUploadAnother}
                className="h-8 gap-1.5 rounded-lg border-border px-2.5 text-xs"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New</span>
              </Button>
            )}

            {onBackToLive && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onBackToLive}
                className="h-8 gap-1.5 rounded-lg px-2.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Live Camera</span>
              </Button>
            )}

            {onDeleteReplay && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onDeleteReplay(session.id)}
                className="h-8 gap-1.5 rounded-lg px-2.5 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* 3. Clickable Rep Breakdown Bar */}
      {session.repEvents.length > 0 && (
        <div className="space-y-2.5 rounded-xl border border-border bg-card px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">
              Jump to rep
            </p>
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              {session.goodReps}/{session.totalReps} good
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {session.repEvents.map((rep) => {
              const isNearCurrent =
                clampedTime >= Math.max(0, rep.timeSec - 1.0) &&
                clampedTime <= rep.timeSec + 0.6;
              return (
                <button
                  key={`${rep.repNumber}-${rep.timeSec}`}
                  type="button"
                  onClick={() => handleJumpToRep(rep)}
                  title={rep.feedback || undefined}
                  aria-label={`Jump to Rep ${rep.repNumber}, ${
                    rep.good ? "good form" : "form needs work"
                  }, at ${formatTime(rep.timeSec)}`}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                    rep.good
                      ? "border-[#B8E600]/20 bg-[#B8E600]/[0.06] text-foreground hover:border-[#B8E600]/40 hover:bg-[#B8E600]/[0.12]"
                      : "border-[#F87171]/25 bg-[#F87171]/[0.07] text-foreground hover:border-[#F87171]/45 hover:bg-[#F87171]/[0.14]",
                    isNearCurrent && "ring-1 ring-foreground/30"
                  )}
                >
                  {rep.good ? (
                    <CheckCircle2
                      className="h-3.5 w-3.5 shrink-0 text-[#B8E600]"
                      aria-hidden="true"
                    />
                  ) : (
                    <AlertTriangle
                      className="h-3.5 w-3.5 shrink-0 text-[#F87171]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-mono tabular-nums">
                    Rep {rep.repNumber}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Form Assessment Summary Card */}
      <section
        aria-label="Form assessment summary"
        className="space-y-5 rounded-xl border border-border bg-card p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-medium text-foreground">
                Form assessment
              </h3>
              {isSavedInVault && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/70 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  <HardDrive
                    className="h-3 w-3 text-[#B8E600]"
                    aria-hidden="true"
                  />
                  <span>Saved locally</span>
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {exerciseConfig.label} · {formatTime(effectiveDuration)} clip
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopyReport()}
              className="h-9 gap-1.5 rounded-lg border-border px-3 text-xs font-medium text-foreground hover:border-white/15 hover:bg-white/[0.04]"
            >
              {copiedReport ? (
                <Check
                  className="h-3.5 w-3.5 text-[#B8E600]"
                  aria-hidden="true"
                />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedReport ? "Copied" : "Copy Report"}</span>
            </Button>

            {onSaveToLog && (
              <Button
                type="button"
                variant="default"
                size="default"
                disabled={isSaving || isSaved}
                onClick={() => void onSaveToLog(session)}
                className="h-9 gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
              >
                {isSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : isSaved ? (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {isSaved
                    ? "Saved to Workout Log"
                    : isSaving
                      ? "Saving…"
                      : "Save to Workout Log"}
                </span>
              </Button>
            )}
          </div>
        </div>

        {/* 3 Clean Summary Stats */}
        <div className="grid grid-cols-1 gap-4 border-y border-border py-4 sm:grid-cols-3">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Reps</p>
            <TelemetryNumber
              value={session.totalReps}
              className="text-2xl font-semibold text-foreground"
            />
          </div>

          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Good reps</p>
            <TelemetryNumber
              value={session.goodReps}
              className="text-2xl font-semibold text-[#B8E600]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-xs text-muted-foreground">Form score</p>
              <TelemetryNumber
                value={roundedAccuracy}
                suffix="%"
                className="text-2xl font-semibold text-foreground"
              />
            </div>
            <progress
              className="form-progress"
              max={100}
              value={roundedAccuracy}
              aria-label="Form score percentage"
              style={
                {
                  "--progress-bar-fill": accuracyFillColor,
                } as CSSProperties
              }
            />
          </div>
        </div>

        {/* Key Feedback Bullet List */}
        {session.topCues.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-medium text-muted-foreground">
              Key feedback
            </h4>
            <ul className="space-y-1.5">
              {session.topCues.map((cue, index) => (
                <li
                  key={`${index}-${cue}`}
                  className="flex items-start gap-2 text-sm leading-relaxed text-foreground/90"
                >
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted-foreground/70"
                  />
                  <span>{cue}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
