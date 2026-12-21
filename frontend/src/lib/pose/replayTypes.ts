import type { ExerciseId, FormGrade } from "./types";

export interface FormTimelineSample {
  timeSec: number;
  reps: number;
  goodReps: number;
  grade: FormGrade;
  feedback: string;
  keypoints: number[][];
  primaryAngle?: number;
}

export interface RepEvent {
  repNumber: number;
  timeSec: number;
  good: boolean;
  feedback: string;
  primaryAngle?: number;
}

export interface ReplaySession {
  id: string;
  source: "recorded" | "uploaded";
  exercise: ExerciseId;
  videoUrl: string;
  fileName: string;
  durationSec: number;
  videoWidth: number;
  videoHeight: number;
  mirrored: boolean;
  createdAt: string;
  totalReps: number;
  goodReps: number;
  accuracy: number;
  samples: FormTimelineSample[];
  repEvents: RepEvent[];
  topCues: string[];
}

export interface TimelineSummary {
  totalReps: number;
  goodReps: number;
  accuracy: number;
  topCues: string[];
}

const NON_COACHING_CUE_PATTERNS: readonly RegExp[] = [
  /body not fully visible/i,
  /step back so full body is visible/i,
  /face the camera with both arms visible/i,
  /position yourself/i,
  /^ready\.?$/i,
];

function isMeaningfulCue(feedback: string): boolean {
  const trimmed = feedback.trim();
  if (trimmed.length === 0) return false;
  return !NON_COACHING_CUE_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Generates a unique replay session identifier.
 */
export function generateReplayId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `replay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * O(log n) binary search returning the sample nearest to `timeSec`,
 * or `null` if `samples` is empty. Assumes `samples` is sorted ascending by `timeSec`.
 */
export function findSampleAtTime(
  samples: readonly FormTimelineSample[],
  timeSec: number
): FormTimelineSample | null {
  const len = samples.length;
  if (len === 0) return null;

  if (!Number.isFinite(timeSec) || timeSec <= samples[0].timeSec) {
    return samples[0];
  }
  if (timeSec >= samples[len - 1].timeSec) {
    return samples[len - 1];
  }

  let lo = 0;
  let hi = len - 1;

  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const midTime = samples[mid].timeSec;
    if (midTime === timeSec) {
      return samples[mid];
    }
    if (midTime < timeSec) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  // After termination, `hi` is the largest index with timeSec < target
  // and `lo` is the smallest index with timeSec > target.
  const prevSample = samples[hi];
  const nextSample = samples[lo];
  const distPrev = Math.abs(timeSec - prevSample.timeSec);
  const distNext = Math.abs(nextSample.timeSec - timeSec);

  return distPrev <= distNext ? prevSample : nextSample;
}

/**
 * Summarizes a replay timeline into rep totals, accuracy percentage (0..100),
 * and up to 3 top coaching cues prioritizing corrective (`BAD`) feedback first.
 */
export function summarizeTimeline(
  samples: readonly FormTimelineSample[],
  repEvents: readonly RepEvent[]
): TimelineSummary {
  const lastSample = samples.length > 0 ? samples[samples.length - 1] : null;
  const sampleTotalReps = lastSample ? Math.max(0, lastSample.reps) : 0;
  const sampleGoodReps = lastSample ? Math.max(0, lastSample.goodReps) : 0;

  const eventTotalReps = repEvents.length;
  let eventGoodReps = 0;
  for (const ev of repEvents) {
    if (ev.good) eventGoodReps += 1;
  }

  const totalReps = Math.max(sampleTotalReps, eventTotalReps);
  const goodReps = Math.min(
    totalReps,
    Math.max(sampleGoodReps, eventGoodReps)
  );

  let goodSamples = 0;
  let badSamples = 0;
  const badCueCounts = new Map<string, number>();
  const goodCueCounts = new Map<string, number>();

  for (const sample of samples) {
    if (sample.grade === "GOOD") {
      goodSamples += 1;
      const cue = sample.feedback.trim();
      if (isMeaningfulCue(cue)) {
        goodCueCounts.set(cue, (goodCueCounts.get(cue) ?? 0) + 1);
      }
    } else if (sample.grade === "BAD") {
      badSamples += 1;
      const cue = sample.feedback.trim();
      if (isMeaningfulCue(cue)) {
        badCueCounts.set(cue, (badCueCounts.get(cue) ?? 0) + 1);
      }
    }
  }

  for (const ev of repEvents) {
    const cue = ev.feedback.trim();
    if (!isMeaningfulCue(cue)) continue;
    if (ev.good) {
      goodCueCounts.set(cue, (goodCueCounts.get(cue) ?? 0) + 1);
    } else {
      badCueCounts.set(cue, (badCueCounts.get(cue) ?? 0) + 1);
    }
  }

  let accuracy = 0;
  if (totalReps > 0) {
    accuracy = clampPercent((goodReps / totalReps) * 100);
  } else if (goodSamples + badSamples > 0) {
    accuracy = clampPercent((goodSamples / (goodSamples + badSamples)) * 100);
  }

  const sortByCountDesc = (entries: Iterable<[string, number]>): string[] =>
    Array.from(entries)
      .sort((a, b) => b[1] - a[1])
      .map(([cue]) => cue);

  const topCues: string[] = [];
  const seen = new Set<string>();

  for (const cue of sortByCountDesc(badCueCounts.entries())) {
    if (topCues.length >= 3) break;
    if (!seen.has(cue)) {
      seen.add(cue);
      topCues.push(cue);
    }
  }

  for (const cue of sortByCountDesc(goodCueCounts.entries())) {
    if (topCues.length >= 3) break;
    if (!seen.has(cue)) {
      seen.add(cue);
      topCues.push(cue);
    }
  }

  return {
    totalReps,
    goodReps,
    accuracy,
    topCues,
  };
}

/**
 * Safely revokes a ReplaySession's blob Object URL when no longer needed.
 */
export function revokeReplayUrl(
  session: ReplaySession | null | undefined
): void {
  if (!session?.videoUrl) return;
  if (!session.videoUrl.startsWith("blob:")) return;
  if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
    URL.revokeObjectURL(session.videoUrl);
  }
}
