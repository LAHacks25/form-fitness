import {
  generateReplayId,
  summarizeTimeline,
  type FormTimelineSample,
  type RepEvent,
  type ReplaySession,
} from "./replayTypes";
import type { ExerciseId, FormGrade } from "./types";

const PREFERRED_MIME_TYPES = [
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
  "video/mp4",
] as const;

// ~15 Hz cap (every 66ms) to keep replay timelines compact while staying smooth
const SAMPLE_THROTTLE_MS = 66;
const RECORDER_TIMESLICE_MS = 250;

export interface RecorderSampleInput {
  reps: number;
  goodReps: number;
  grade: FormGrade;
  feedback: string;
  keypoints: number[][];
  primaryAngle?: number;
}

export interface WorkoutRecorderMeta {
  exercise: ExerciseId;
  videoWidth: number;
  videoHeight: number;
  mirrored?: boolean;
}

export interface WorkoutRecorderController {
  start(): void;
  pushSample(sample: RecorderSampleInput): void;
  getElapsedSec(): number;
  isRecording(): boolean;
  stop(): Promise<ReplaySession>;
  cancel(): void;
}

export function isRecordingSupported(): boolean {
  return typeof MediaRecorder !== "undefined";
}

export function pickSupportedMimeType(): string {
  if (!isRecordingSupported()) return "";
  if (typeof MediaRecorder.isTypeSupported !== "function") return "";

  for (const mime of PREFERRED_MIME_TYPES) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "";
}

function buildRecordingFileName(exercise: ExerciseId, mimeType: string): string {
  const ext = mimeType.toLowerCase().includes("mp4") ? "mp4" : "webm";
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  return `form-fitness-${exercise}-${timestamp}.${ext}`;
}

export function createWorkoutRecorder(
  stream: MediaStream,
  meta: WorkoutRecorderMeta
): WorkoutRecorderController {
  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let samples: FormTimelineSample[] = [];
  let repEvents: RepEvent[] = [];

  let recording = false;
  let cancelled = false;
  let startMs = 0;
  let finalElapsedSec = 0;
  let lastStoredMs = -Infinity;
  let lastGrade: FormGrade | null = null;
  let prevReps = 0;
  let prevGoodReps = 0;
  let chosenMimeType = "";
  let stopPromise: Promise<ReplaySession> | null = null;

  const start = (): void => {
    if (!isRecordingSupported()) {
      throw new Error("Workout recording is not supported in this browser.");
    }
    if (recording) return;

    chunks = [];
    samples = [];
    repEvents = [];
    cancelled = false;
    finalElapsedSec = 0;
    lastStoredMs = -Infinity;
    lastGrade = null;
    prevReps = 0;
    prevGoodReps = 0;
    stopPromise = null;

    chosenMimeType = pickSupportedMimeType();
    recorder = chosenMimeType
      ? new MediaRecorder(stream, { mimeType: chosenMimeType })
      : new MediaRecorder(stream);

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    startMs = performance.now();
    recording = true;
    recorder.start(RECORDER_TIMESLICE_MS);
  };

  const pushSample = (sample: RecorderSampleInput): void => {
    if (!recording || cancelled) return;

    const now = performance.now();
    const elapsedMs = Math.max(0, now - startMs);
    const timeSec = Number((elapsedMs / 1000).toFixed(3));

    const repIncremented = sample.reps > prevReps;
    const gradeChanged = lastGrade !== null && sample.grade !== lastGrade;

    if (repIncremented) {
      repEvents.push({
        repNumber: sample.reps,
        timeSec,
        good: sample.goodReps > prevGoodReps,
        feedback: sample.feedback,
        primaryAngle: sample.primaryAngle,
      });
      prevReps = sample.reps;
      prevGoodReps = sample.goodReps;
    }

    const shouldStore =
      samples.length === 0 ||
      repIncremented ||
      gradeChanged ||
      now - lastStoredMs >= SAMPLE_THROTTLE_MS;

    if (shouldStore) {
      samples.push({
        timeSec,
        reps: sample.reps,
        goodReps: sample.goodReps,
        grade: sample.grade,
        feedback: sample.feedback,
        keypoints: sample.keypoints.map((kp) => [...kp]),
        primaryAngle: sample.primaryAngle,
      });
      lastStoredMs = now;
      lastGrade = sample.grade;
    }
  };

  const getElapsedSec = (): number => {
    if (recording) {
      return Math.max(0, (performance.now() - startMs) / 1000);
    }
    return finalElapsedSec;
  };

  const isRecording = (): boolean => recording;

  const stop = (): Promise<ReplaySession> => {
    if (stopPromise) {
      return stopPromise;
    }

    if (!recorder || !recording) {
      return Promise.reject(
        new Error("Cannot stop workout recorder: recording has not started.")
      );
    }

    const activeRecorder = recorder;
    const elapsedSec = Math.max(
      0,
      Number(((performance.now() - startMs) / 1000).toFixed(3))
    );
    finalElapsedSec = elapsedSec;
    recording = false;

    const buildSession = (): ReplaySession => {
      const effectiveMime =
        activeRecorder.mimeType || chosenMimeType || "video/webm";
      const blob = new Blob(chunks, { type: effectiveMime });
      const videoUrl = URL.createObjectURL(blob);
      const summary = summarizeTimeline(samples, repEvents);

      return {
        id: generateReplayId(),
        source: "recorded",
        exercise: meta.exercise,
        videoUrl,
        fileName: buildRecordingFileName(meta.exercise, effectiveMime),
        durationSec: elapsedSec,
        videoWidth: meta.videoWidth,
        videoHeight: meta.videoHeight,
        mirrored: meta.mirrored ?? true,
        createdAt: new Date().toISOString(),
        totalReps: summary.totalReps,
        goodReps: summary.goodReps,
        accuracy: summary.accuracy,
        samples: [...samples],
        repEvents: [...repEvents],
        topCues: summary.topCues,
      };
    };

    stopPromise = new Promise<ReplaySession>((resolve, reject) => {
      activeRecorder.onstop = () => {
        recorder = null;
        if (cancelled) {
          reject(new DOMException("Recording cancelled", "AbortError"));
          return;
        }
        resolve(buildSession());
      };

      activeRecorder.onerror = (event: Event) => {
        recorder = null;
        const err =
          (event as Event & { error?: Error }).error ??
          new Error("MediaRecorder encountered an error while stopping.");
        reject(err);
      };

      if (activeRecorder.state === "inactive") {
        recorder = null;
        resolve(buildSession());
      } else {
        activeRecorder.stop();
      }
    });

    return stopPromise;
  };

  const cancel = (): void => {
    cancelled = true;
    recording = false;
    finalElapsedSec = 0;

    if (recorder) {
      const activeRecorder = recorder;
      recorder = null;
      activeRecorder.ondataavailable = null;
      activeRecorder.onstop = null;
      activeRecorder.onerror = null;
      try {
        if (activeRecorder.state !== "inactive") {
          activeRecorder.stop();
        }
      } catch {
        // Ignore stop errors during cancellation cleanup
      }
    }

    chunks = [];
    samples = [];
    repEvents = [];
    stopPromise = null;
  };

  return {
    start,
    pushSample,
    getElapsedSec,
    isRecording,
    stop,
    cancel,
  };
}
