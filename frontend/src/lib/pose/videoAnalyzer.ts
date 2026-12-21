import { createExerciseEvaluator } from "./evaluators";
import { detectVideoFrame, initPoseLandmarker } from "./mediapipeEngine";
import {
  generateReplayId,
  summarizeTimeline,
  type FormTimelineSample,
  type RepEvent,
  type ReplaySession,
} from "./replayTypes";
import type { ExerciseId, FormGrade } from "./types";

export interface VideoAnalysisProgress {
  percent: number;
  currentTime: number;
  duration: number;
  reps: number;
  goodReps: number;
  grade: FormGrade;
}

export interface AnalyzeVideoOptions {
  sampleFps?: number;
  signal?: AbortSignal;
  onProgress?: (progress: VideoAnalysisProgress) => void;
  onFramePreview?: (video: HTMLVideoElement, sample: FormTimelineSample) => void;
}

const VALID_VIDEO_EXTENSIONS = /\.(mp4|mov|webm|m4v|ogg)$/i;
const METADATA_TIMEOUT_MS = 15_000;
const SEEK_TIMEOUT_MS = 10_000;
const DEFAULT_SAMPLE_FPS = 10;
const MAX_ANALYSIS_FRAMES = 450;
const YIELD_FRAME_INTERVAL = 6;

function createAbortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw createAbortError();
  }
}

function isSupportedVideoFile(file: File): boolean {
  if (file.type && file.type.toLowerCase().startsWith("video/")) {
    return true;
  }
  return VALID_VIDEO_EXTENSIONS.test(file.name);
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function waitForMetadata(
  video: HTMLVideoElement,
  signal?: AbortSignal
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    if (video.readyState >= 1 && Number.isFinite(video.duration)) {
      resolve();
      return;
    }

    let settled = false;

    const cleanup = () => {
      video.removeEventListener("loadedmetadata", onLoadedMetadata);
      video.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
      clearTimeout(timeoutId);
    };

    const finish = (err?: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    };

    const onLoadedMetadata = () => finish();
    const onError = () =>
      finish(
        new Error(
          "Could not decode this video file. Please try an MP4, MOV, or WebM video."
        )
      );
    const onAbort = () => finish(createAbortError());

    const timeoutId = setTimeout(() => {
      finish(
        new Error(
          "Timed out while loading video metadata. The file may be corrupted or unsupported."
        )
      );
    }, METADATA_TIMEOUT_MS);

    video.addEventListener("loadedmetadata", onLoadedMetadata);
    video.addEventListener("error", onError);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function waitForFrameReady(
  video: HTMLVideoElement,
  signal?: AbortSignal
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    if (video.readyState >= 2) {
      resolve();
      return;
    }

    let settled = false;

    const cleanup = () => {
      video.removeEventListener("loadeddata", onReady);
      video.removeEventListener("canplay", onReady);
      video.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
      clearTimeout(timeoutId);
    };

    const finish = (err?: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    };

    const onReady = () => finish();
    const onError = () =>
      finish(new Error("Failed to decode video frame during analysis."));
    const onAbort = () => finish(createAbortError());

    const timeoutId = setTimeout(() => {
      // Allow continuation even if browser never re-emits loadeddata
      finish();
    }, SEEK_TIMEOUT_MS);

    video.addEventListener("loadeddata", onReady);
    video.addEventListener("canplay", onReady);
    video.addEventListener("error", onError);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function seekVideoTo(
  video: HTMLVideoElement,
  targetTime: number,
  signal?: AbortSignal
): Promise<void> {
  throwIfAborted(signal);

  const clampedTarget = Math.max(0, targetTime);

  // Avoid deadlocking when already at t=0 (or the exact target timestamp).
  if (Math.abs(video.currentTime - clampedTarget) < 0.001) {
    if (video.readyState < 2) {
      await waitForFrameReady(video, signal);
    }
    return;
  }

  await new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    let settled = false;

    const cleanup = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
      clearTimeout(timeoutId);
    };

    const finish = (err?: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    };

    const onSeeked = () => finish();
    const onError = () =>
      finish(new Error("Failed while seeking through the video."));
    const onAbort = () => finish(createAbortError());

    const timeoutId = setTimeout(() => {
      finish(new Error("Timed out while seeking video frame."));
    }, SEEK_TIMEOUT_MS);

    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);
    signal?.addEventListener("abort", onAbort, { once: true });

    video.currentTime = clampedTarget;
  });

  if (video.readyState < 2) {
    await waitForFrameReady(video, signal);
  }
}

/**
 * Resolves the real duration for WebM videos whose metadata initially reports `Infinity`.
 */
async function resolveVideoDuration(
  video: HTMLVideoElement,
  signal?: AbortSignal
): Promise<number> {
  if (Number.isFinite(video.duration) && video.duration > 0) {
    return video.duration;
  }

  if (video.duration === Infinity) {
    try {
      await seekVideoTo(video, 1e7, signal);
      const probed =
        Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : video.currentTime;
      await seekVideoTo(video, 0, signal);
      if (Number.isFinite(probed) && probed > 0) {
        return probed;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw err;
      }
    }
  }

  throw new Error(
    "Unable to determine video duration. Please try a standard MP4, MOV, or WebM video."
  );
}

/**
 * Analyzes an uploaded workout video file frame-by-frame using the local
 * MediaPipe pose landmarker and exercise form evaluator, producing a `ReplaySession`.
 */
export async function analyzeUploadedVideo(
  file: File,
  exercise: ExerciseId,
  options?: AnalyzeVideoOptions
): Promise<ReplaySession> {
  const signal = options?.signal;
  throwIfAborted(signal);

  if (!isSupportedVideoFile(file)) {
    throw new Error("Please select a valid video file (MP4, MOV, or WebM).");
  }

  const videoUrl = URL.createObjectURL(file);
  let keepUrl = false;

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = videoUrl;

  try {
    await waitForMetadata(video, signal);
    const duration = await resolveVideoDuration(video, signal);

    await initPoseLandmarker();
    throwIfAborted(signal);

    // Ensure at least the first frame is decoded so dimensions are populated.
    if (video.readyState < 2) {
      await waitForFrameReady(video, signal);
    }
    throwIfAborted(signal);

    const videoWidth = video.videoWidth || 640;
    const videoHeight = video.videoHeight || 360;

    const requestedFps = Math.max(1, options?.sampleFps ?? DEFAULT_SAMPLE_FPS);
    let dt = 1 / requestedFps;
    if (duration / dt > MAX_ANALYSIS_FRAMES) {
      dt = duration / MAX_ANALYSIS_FRAMES;
    }

    const timestamps: number[] = [];
    for (let i = 0; i < MAX_ANALYSIS_FRAMES; i += 1) {
      const t = i * dt;
      if (t > duration) break;
      timestamps.push(t);
    }
    if (timestamps.length === 0) {
      timestamps.push(0);
    }

    const evaluator = createExerciseEvaluator(exercise);
    const samples: FormTimelineSample[] = [];
    const repEvents: RepEvent[] = [];

    let prevReps = 0;
    let prevGoodReps = 0;

    const maxSeekTime = Math.max(0, duration - 0.01);

    for (let i = 0; i < timestamps.length; i += 1) {
      throwIfAborted(signal);

      const t = timestamps[i];
      const seekTarget = Math.min(t, maxSeekTime);
      await seekVideoTo(video, seekTarget, signal);
      throwIfAborted(signal);

      const kps = detectVideoFrame(video, performance.now());
      const timeSec = Number(t.toFixed(3));
      let sample: FormTimelineSample;

      if (kps) {
        const result = evaluator.process(kps, videoWidth, videoHeight);
        sample = {
          timeSec,
          reps: result.reps,
          goodReps: result.goodReps,
          grade: result.grade,
          feedback: result.feedback,
          keypoints: result.keypoints,
          primaryAngle: result.primaryAngle,
        };

        if (result.reps > prevReps) {
          repEvents.push({
            repNumber: result.reps,
            timeSec,
            good: result.goodReps > prevGoodReps,
            feedback: result.feedback,
            primaryAngle: result.primaryAngle,
          });
          prevReps = result.reps;
          prevGoodReps = result.goodReps;
        }
      } else {
        sample = {
          timeSec,
          reps: prevReps,
          goodReps: prevGoodReps,
          grade: "READY",
          feedback: "Body not fully visible in frame",
          keypoints: [],
        };
      }

      samples.push(sample);

      options?.onFramePreview?.(video, sample);
      options?.onProgress?.({
        percent: Math.min(
          100,
          Math.round(((i + 1) / timestamps.length) * 100)
        ),
        currentTime: timeSec,
        duration,
        reps: sample.reps,
        goodReps: sample.goodReps,
        grade: sample.grade,
      });

      if ((i + 1) % YIELD_FRAME_INTERVAL === 0) {
        await yieldToMainThread();
      }
    }

    throwIfAborted(signal);

    const summary = summarizeTimeline(samples, repEvents);
    keepUrl = true;

    return {
      id: generateReplayId(),
      source: "uploaded",
      exercise,
      videoUrl,
      fileName: file.name,
      durationSec: Number(duration.toFixed(3)),
      videoWidth,
      videoHeight,
      mirrored: false,
      createdAt: new Date().toISOString(),
      totalReps: summary.totalReps,
      goodReps: summary.goodReps,
      accuracy: summary.accuracy,
      samples,
      repEvents,
      topCues: summary.topCues,
    };
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (!keepUrl) {
      URL.revokeObjectURL(videoUrl);
    }
  }
}
