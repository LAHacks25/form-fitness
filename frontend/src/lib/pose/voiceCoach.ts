/**
 * voiceCoach — Hands-free Web Speech API coaching cues for live workouts.
 *
 * Designed for calm, non-intrusive coaching:
 *  - Normal corrective form cues are rate-limited (default 4000ms cooldown)
 *    so the coach never spams mid-rep.
 *  - High-priority announcements (rep milestones, set completion, rest finish)
 *    bypass the normal cooldown and cancel any stale in-flight utterance.
 *  - Gracefully no-ops in jsdom, SSR, or browsers without SpeechSynthesis.
 */

export const DEFAULT_VOICE_COOLDOWN_MS = 4000;

export interface SpeakCueOptions {
  /**
   * "high" cancels any active utterance and speaks immediately (used for rep
   * milestones, set completions, and rest finishes).
   * "normal" respects the cooldown window and skips if speech is already active.
   */
  priority?: "high" | "normal";
  /** Minimum milliseconds between normal cues (default: 4000ms). */
  minIntervalMs?: number;
}

let lastSpokenAt = -Infinity;

function getSpeechSynthesis(): SpeechSynthesis | null {
  if (typeof window === "undefined") return null;
  const synth = window.speechSynthesis;
  if (!synth || typeof synth.speak !== "function") return null;
  return synth;
}

function getUtteranceConstructor(): typeof SpeechSynthesisUtterance | null {
  if (typeof window !== "undefined") {
    const winCtor = (
      window as unknown as {
        SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance;
      }
    ).SpeechSynthesisUtterance;
    if (typeof winCtor === "function") return winCtor;
  }
  if (typeof SpeechSynthesisUtterance === "function") {
    return SpeechSynthesisUtterance;
  }
  return null;
}

/**
 * Returns true if the current browser supports Web Speech synthesis.
 * Safely returns false in SSR, jsdom, or restricted environments.
 */
export function isVoiceCoachSupported(): boolean {
  try {
    return getSpeechSynthesis() !== null && getUtteranceConstructor() !== null;
  } catch {
    return false;
  }
}

/**
 * Speak a coaching cue via Web Speech API with automatic rate limiting.
 */
export function speakCue(text: string, options: SpeakCueOptions = {}): void {
  const cleaned = text.trim();
  if (!cleaned) return;

  try {
    const synth = getSpeechSynthesis();
    const UtteranceCtor = getUtteranceConstructor();
    if (!synth || !UtteranceCtor) return;

    const priority = options.priority ?? "normal";
    const minIntervalMs = options.minIntervalMs ?? DEFAULT_VOICE_COOLDOWN_MS;
    const now = Date.now();

    if (priority === "normal") {
      if (now - lastSpokenAt < minIntervalMs) {
        return;
      }
      if (synth.speaking) {
        return;
      }
    } else if (typeof synth.cancel === "function") {
      synth.cancel();
    }

    const utterance = new UtteranceCtor(cleaned);
    utterance.lang = "en-US";
    utterance.rate = 1.05;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    lastSpokenAt = now;
    synth.speak(utterance);
  } catch {
    // Voice synthesis is best-effort; never interrupt workout tracking.
  }
}

/**
 * Announce key rep milestones with high priority:
 *  - Target completion when `reps === targetReps`
 *  - 2 reps remaining when `targetReps - reps === 2`
 *  - Every 5th rep (`reps % 5 === 0`)
 */
export function speakRepMilestone(reps: number, targetReps?: number): void {
  if (!Number.isFinite(reps) || reps <= 0) return;

  const hasTarget =
    typeof targetReps === "number" &&
    Number.isFinite(targetReps) &&
    targetReps > 0;

  if (hasTarget) {
    if (reps === targetReps) {
      speakCue(`Set complete! ${reps} reps.`, { priority: "high" });
      return;
    }
    if (targetReps - reps === 2) {
      speakCue("2 reps to go!", { priority: "high" });
      return;
    }
    if (reps < targetReps && reps % 5 === 0) {
      speakCue(`${reps} reps`, { priority: "high" });
    }
    return;
  }

  if (reps % 5 === 0) {
    speakCue(`${reps} reps`, { priority: "high" });
  }
}

/**
 * Immediately stop any active or queued voice coaching utterances.
 */
export function stopSpeaking(): void {
  try {
    const synth = getSpeechSynthesis();
    if (synth && typeof synth.cancel === "function") {
      synth.cancel();
    }
  } catch {
    // Ignore cancellation errors on unsupported browsers.
  }
}

/**
 * Reset internal rate-limiting state (useful on session reset and in tests).
 */
export function resetVoiceCoachState(): void {
  lastSpokenAt = -Infinity;
}
