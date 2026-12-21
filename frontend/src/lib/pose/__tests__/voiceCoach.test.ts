import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_VOICE_COOLDOWN_MS,
  isVoiceCoachSupported,
  resetVoiceCoachState,
  speakCue,
  speakRepMilestone,
  stopSpeaking,
} from "../voiceCoach";
import {
  createCustomWorkoutPlan,
  FREEFORM_PLAN,
  getWorkoutPreset,
  GUIDED_WORKOUT_PRESETS,
  summarizeCompletedBlocks,
} from "../workoutPresets";

interface MockUtterance {
  text: string;
  lang: string;
  rate: number;
  pitch: number;
  volume: number;
}

function installSpeechMock(initialSpeaking = false) {
  const spoken: MockUtterance[] = [];
  const cancel = vi.fn();
  const speak = vi.fn((utterance: MockUtterance) => {
    spoken.push(utterance);
  });

  const synthMock = {
    speaking: initialSpeaking,
    pending: false,
    paused: false,
    speak,
    cancel,
    pause: vi.fn(),
    resume: vi.fn(),
    getVoices: vi.fn(() => []),
  };

  class MockSpeechSynthesisUtterance implements MockUtterance {
    text: string;
    lang = "";
    rate = 1;
    pitch = 1;
    volume = 1;
    constructor(text = "") {
      this.text = text;
    }
  }

  Object.defineProperty(window, "speechSynthesis", {
    configurable: true,
    writable: true,
    value: synthMock,
  });
  Object.defineProperty(window, "SpeechSynthesisUtterance", {
    configurable: true,
    writable: true,
    value: MockSpeechSynthesisUtterance,
  });

  return { synthMock, spoken, speak, cancel };
}

function clearSpeechMock() {
  Reflect.deleteProperty(window, "speechSynthesis");
  Reflect.deleteProperty(window, "SpeechSynthesisUtterance");
}

describe("voiceCoach", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
    resetVoiceCoachState();
    clearSpeechMock();
  });

  afterEach(() => {
    clearSpeechMock();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("gracefully reports unsupported and no-ops when speechSynthesis is unavailable", () => {
    expect(isVoiceCoachSupported()).toBe(false);
    expect(() => speakCue("Keep your core tight")).not.toThrow();
    expect(() => speakRepMilestone(5, 10)).not.toThrow();
    expect(() => stopSpeaking()).not.toThrow();
  });

  it("reports supported when Web Speech API is available", () => {
    installSpeechMock();
    expect(isVoiceCoachSupported()).toBe(true);
  });

  it("rate-limits normal cues using the 4000ms default cooldown", () => {
    const { speak, cancel, spoken } = installSpeechMock();

    speakCue("Keep your back flat");
    expect(speak).toHaveBeenCalledTimes(1);
    expect(cancel).not.toHaveBeenCalled();
    expect(spoken[0].text).toBe("Keep your back flat");

    // Within 4000ms cooldown — suppressed
    vi.advanceTimersByTime(1500);
    speakCue("Lower chest closer to floor");
    expect(speak).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(DEFAULT_VOICE_COOLDOWN_MS - 1501);
    speakCue("Still inside cooldown");
    expect(speak).toHaveBeenCalledTimes(1);

    // At 4000ms elapsed — speaks again
    vi.advanceTimersByTime(1);
    speakCue("Drive through mid-foot");
    expect(speak).toHaveBeenCalledTimes(2);
    expect(spoken[1].text).toBe("Drive through mid-foot");
  });

  it("supports custom minIntervalMs and ignores blank text or overlapping speech", () => {
    const { synthMock, speak } = installSpeechMock();

    speakCue("   ");
    expect(speak).not.toHaveBeenCalled();

    speakCue("First cue", { minIntervalMs: 1000 });
    expect(speak).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1000);
    synthMock.speaking = true;
    speakCue("Skipped while speaking", { minIntervalMs: 1000 });
    expect(speak).toHaveBeenCalledTimes(1);

    synthMock.speaking = false;
    speakCue("Spoken after finish", { minIntervalMs: 1000 });
    expect(speak).toHaveBeenCalledTimes(2);
  });

  it("cancels active speech immediately for high-priority cues even during cooldown", () => {
    const { speak, cancel, spoken } = installSpeechMock();

    speakCue("Brace your core");
    expect(speak).toHaveBeenCalledTimes(1);
    expect(cancel).not.toHaveBeenCalled();

    vi.advanceTimersByTime(500);
    speakCue("Set complete!", { priority: "high" });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledTimes(2);
    expect(spoken[1].text).toBe("Set complete!");

    // Normal cue immediately after high-priority cue respects cooldown
    vi.advanceTimersByTime(1000);
    speakCue("Minor cue right after milestone");
    expect(speak).toHaveBeenCalledTimes(2);
  });

  it("stops active speech via stopSpeaking()", () => {
    const { cancel } = installSpeechMock();
    stopSpeaking();
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("announces freeform rep milestones on every 5th rep", () => {
    const { speak, cancel, spoken } = installSpeechMock();

    for (const rep of [0, 1, 2, 3, 4, 6, 7, 8, 9]) {
      speakRepMilestone(rep);
    }
    expect(speak).not.toHaveBeenCalled();

    speakRepMilestone(5);
    speakRepMilestone(10);
    speakRepMilestone(15);

    expect(speak).toHaveBeenCalledTimes(3);
    expect(cancel).toHaveBeenCalledTimes(3);
    expect(spoken.map((u) => u.text)).toEqual(["5 reps", "10 reps", "15 reps"]);
  });

  it("announces 5th rep, 2 reps remaining, and target completion for guided sets", () => {
    const { spoken } = installSpeechMock();

    for (let rep = 1; rep <= 10; rep += 1) {
      speakRepMilestone(rep, 10);
    }

    expect(spoken.map((u) => u.text)).toEqual([
      "5 reps",
      "2 reps to go!",
      "Set complete! 10 reps.",
    ]);
  });

  it("prioritizes 2-remaining and target completion cleanly on 12-rep targets", () => {
    const { spoken } = installSpeechMock();

    for (let rep = 1; rep <= 12; rep += 1) {
      speakRepMilestone(rep, 12);
    }

    expect(spoken.map((u) => u.text)).toEqual([
      "5 reps",
      "2 reps to go!",
      "Set complete! 12 reps.",
    ]);
  });
});

describe("workoutPresets", () => {
  it("includes Freeform and all 4 built-in guided presets with exact structure", () => {
    expect(GUIDED_WORKOUT_PRESETS.map((p) => p.name)).toEqual([
      "Freeform",
      "Pushup Builder",
      "Lower Body Strength",
      "Core Burner",
      "Full-Body Circuit",
    ]);

    expect(FREEFORM_PLAN.isFreeform).toBe(true);
    expect(FREEFORM_PLAN.blocks).toHaveLength(0);

    const pushup = getWorkoutPreset("pushup-builder");
    expect(pushup.blocks).toHaveLength(3);
    expect(
      pushup.blocks.every(
        (b) => b.exercise === "pushups" && b.targetReps === 10 && b.restSeconds === 45
      )
    ).toBe(true);

    const lower = getWorkoutPreset("lower-body-strength");
    expect(lower.blocks).toHaveLength(3);
    expect(
      lower.blocks.every(
        (b) => b.exercise === "squats" && b.targetReps === 12 && b.restSeconds === 60
      )
    ).toBe(true);

    const core = getWorkoutPreset("core-burner");
    expect(core.blocks).toHaveLength(3);
    expect(
      core.blocks.every(
        (b) => b.exercise === "legraise" && b.targetReps === 12 && b.restSeconds === 45
      )
    ).toBe(true);

    const circuit = getWorkoutPreset("full-body-circuit");
    expect(circuit.blocks).toEqual([
      { exercise: "pushups", targetReps: 10, restSeconds: 45 },
      { exercise: "squats", targetReps: 12, restSeconds: 45 },
      { exercise: "legraise", targetReps: 10, restSeconds: 45 },
      { exercise: "shoulderpress", targetReps: 10, restSeconds: 45 },
    ]);
  });

  it("falls back to Freeform for unknown preset ids", () => {
    expect(getWorkoutPreset("does-not-exist")).toBe(FREEFORM_PLAN);
  });

  it("builds sanitized custom guided workout plans", () => {
    const custom = createCustomWorkoutPlan({
      exercise: "shoulderpress",
      sets: 4,
      targetReps: 8,
      restSeconds: 30,
    });

    expect(custom.isFreeform).toBe(false);
    expect(custom.name).toBe("Custom Shoulder Press");
    expect(custom.blocks).toHaveLength(4);
    expect(
      custom.blocks.every(
        (b) =>
          b.exercise === "shoulderpress" &&
          b.targetReps === 8 &&
          b.restSeconds === 30
      )
    ).toBe(true);

    // Clamps out-of-range inputs cleanly
    const clamped = createCustomWorkoutPlan({
      exercise: "pushups",
      sets: 0,
      targetReps: 250,
      restSeconds: -10,
    });
    expect(clamped.blocks).toHaveLength(1);
    expect(clamped.blocks[0]).toEqual({
      exercise: "pushups",
      targetReps: 100,
      restSeconds: 0,
    });
  });

  it("summarizes completed multi-set and circuit blocks with exact rep totals", () => {
    const pushupEntries = summarizeCompletedBlocks([
      { blockIndex: 0, exercise: "pushups", reps: 10, goodReps: 9, targetReps: 10 },
      { blockIndex: 1, exercise: "pushups", reps: 10, goodReps: 8, targetReps: 10 },
      { blockIndex: 2, exercise: "pushups", reps: 10, goodReps: 10, targetReps: 10 },
    ]);
    expect(pushupEntries).toEqual([{ exercise: "Push Up", sets: 3, reps: 10 }]);

    const circuitEntries = summarizeCompletedBlocks([
      { blockIndex: 0, exercise: "pushups", reps: 10, goodReps: 10, targetReps: 10 },
      { blockIndex: 1, exercise: "squats", reps: 12, goodReps: 11, targetReps: 12 },
      { blockIndex: 2, exercise: "legraise", reps: 10, goodReps: 9, targetReps: 10 },
      { blockIndex: 3, exercise: "shoulderpress", reps: 10, goodReps: 10, targetReps: 10 },
    ]);
    expect(circuitEntries).toEqual([
      { exercise: "Push Up", sets: 1, reps: 10 },
      { exercise: "Squat", sets: 1, reps: 12 },
      { exercise: "Leg Raise", sets: 1, reps: 10 },
      { exercise: "Shoulder Press", sets: 1, reps: 10 },
    ]);
  });
});
