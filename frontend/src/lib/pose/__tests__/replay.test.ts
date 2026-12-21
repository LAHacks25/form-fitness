import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";
import {
  findSampleAtTime,
  revokeReplayUrl,
  summarizeTimeline,
  type FormTimelineSample,
  type RepEvent,
  type ReplaySession,
} from "../replayTypes";
import { analyzeUploadedVideo } from "../videoAnalyzer";
import {
  createWorkoutRecorder,
  isRecordingSupported,
  pickSupportedMimeType,
} from "../workoutRecorder";

function makeSample(
  overrides: Partial<FormTimelineSample> & { timeSec: number }
): FormTimelineSample {
  return {
    reps: 0,
    goodReps: 0,
    grade: "READY",
    feedback: "",
    keypoints: [],
    ...overrides,
  };
}

describe("findSampleAtTime", () => {
  it("returns null for an empty sample list", () => {
    expect(findSampleAtTime([], 0)).toBeNull();
    expect(findSampleAtTime([], 5.2)).toBeNull();
  });

  it("returns the exact matching sample when present", () => {
    const samples = [
      makeSample({ timeSec: 0, feedback: "t0" }),
      makeSample({ timeSec: 0.5, feedback: "t0.5" }),
      makeSample({ timeSec: 1.0, feedback: "t1.0" }),
      makeSample({ timeSec: 2.0, feedback: "t2.0" }),
    ];

    expect(findSampleAtTime(samples, 0)?.feedback).toBe("t0");
    expect(findSampleAtTime(samples, 0.5)?.feedback).toBe("t0.5");
    expect(findSampleAtTime(samples, 1.0)?.feedback).toBe("t1.0");
    expect(findSampleAtTime(samples, 2.0)?.feedback).toBe("t2.0");
  });

  it("returns the nearest sample for intermediate and midpoint timestamps", () => {
    const samples = [
      makeSample({ timeSec: 0, feedback: "t0" }),
      makeSample({ timeSec: 1, feedback: "t1" }),
      makeSample({ timeSec: 3, feedback: "t3" }),
    ];

    // Closer to t0 than t1
    expect(findSampleAtTime(samples, 0.3)?.feedback).toBe("t0");
    // Closer to t1 than t0
    expect(findSampleAtTime(samples, 0.7)?.feedback).toBe("t1");
    // Exact midpoint between t0 and t1 chooses the earlier sample deterministically
    expect(findSampleAtTime(samples, 0.5)?.feedback).toBe("t0");
    // Exact midpoint between t1 and t3 chooses t1
    expect(findSampleAtTime(samples, 2.0)?.feedback).toBe("t1");
    // Slightly past midpoint chooses t3
    expect(findSampleAtTime(samples, 2.01)?.feedback).toBe("t3");
  });

  it("clamps out-of-bounds and non-finite timestamps to boundary samples", () => {
    const samples = [
      makeSample({ timeSec: 0.2, feedback: "first" }),
      makeSample({ timeSec: 1.5, feedback: "middle" }),
      makeSample({ timeSec: 4.8, feedback: "last" }),
    ];

    expect(findSampleAtTime(samples, -5)?.feedback).toBe("first");
    expect(findSampleAtTime(samples, 0)?.feedback).toBe("first");
    expect(findSampleAtTime(samples, Number.NaN)?.feedback).toBe("first");
    expect(findSampleAtTime(samples, 99)?.feedback).toBe("last");
  });
});

describe("summarizeTimeline", () => {
  it("computes rep counts and accuracy from reps and rep events", () => {
    const samples: FormTimelineSample[] = [
      makeSample({
        timeSec: 0.5,
        reps: 1,
        goodReps: 1,
        grade: "GOOD",
        feedback: "Great pushup form!",
      }),
      makeSample({
        timeSec: 1.5,
        reps: 2,
        goodReps: 1,
        grade: "BAD",
        feedback: "Keep hips straight — engage core",
      }),
      makeSample({
        timeSec: 2.5,
        reps: 3,
        goodReps: 2,
        grade: "GOOD",
        feedback: "Great pushup form!",
      }),
    ];

    const repEvents: RepEvent[] = [
      { repNumber: 1, timeSec: 0.5, good: true, feedback: "Great pushup form!" },
      {
        repNumber: 2,
        timeSec: 1.5,
        good: false,
        feedback: "Keep hips straight — engage core",
      },
      { repNumber: 3, timeSec: 2.5, good: true, feedback: "Great pushup form!" },
    ];

    const summary = summarizeTimeline(samples, repEvents);
    expect(summary.totalReps).toBe(3);
    expect(summary.goodReps).toBe(2);
    expect(summary.accuracy).toBe(67);
    expect(summary.topCues[0]).toBe("Keep hips straight — engage core");
    expect(summary.topCues[1]).toBe("Great pushup form!");
  });

  it("falls back to GOOD vs GOOD+BAD sample grades when totalReps is 0", () => {
    const samples: FormTimelineSample[] = [
      makeSample({ timeSec: 0.1, grade: "READY", feedback: "Body not fully visible in frame" }),
      makeSample({ timeSec: 0.2, grade: "GOOD", feedback: "Great depth — press back up!" }),
      makeSample({ timeSec: 0.3, grade: "GOOD", feedback: "Great depth — press back up!" }),
      makeSample({ timeSec: 0.4, grade: "GOOD", feedback: "Great depth — press back up!" }),
      makeSample({ timeSec: 0.5, grade: "BAD", feedback: "Lower chest closer to floor" }),
      makeSample({ timeSec: 0.6, grade: "READY", feedback: "Step back so full body is visible" }),
    ];

    const summary = summarizeTimeline(samples, []);
    expect(summary.totalReps).toBe(0);
    expect(summary.goodReps).toBe(0);
    // 3 GOOD out of 4 graded (GOOD + BAD) => 75%
    expect(summary.accuracy).toBe(75);
    expect(summary.topCues).toEqual([
      "Lower chest closer to floor",
      "Great depth — press back up!",
    ]);
  });

  it("prioritizes corrective BAD cues before positive cues and caps at 3", () => {
    const samples: FormTimelineSample[] = [
      makeSample({ timeSec: 0.1, grade: "GOOD", feedback: "Positive A" }),
      makeSample({ timeSec: 0.2, grade: "GOOD", feedback: "Positive A" }),
      makeSample({ timeSec: 0.3, grade: "GOOD", feedback: "Positive A" }),
      makeSample({ timeSec: 0.4, grade: "GOOD", feedback: "Positive A" }),
      makeSample({ timeSec: 0.5, grade: "GOOD", feedback: "Positive B" }),
      makeSample({ timeSec: 0.6, grade: "BAD", feedback: "Fix hips" }),
      makeSample({ timeSec: 0.7, grade: "BAD", feedback: "Fix depth" }),
      makeSample({ timeSec: 0.8, grade: "BAD", feedback: "Fix depth" }),
    ];

    const summary = summarizeTimeline(samples, []);
    expect(summary.topCues).toEqual(["Fix depth", "Fix hips", "Positive A"]);
  });

  it("returns zeros and empty cues for empty inputs", () => {
    expect(summarizeTimeline([], [])).toEqual({
      totalReps: 0,
      goodReps: 0,
      accuracy: 0,
      topCues: [],
    });
  });
});

describe("revokeReplayUrl", () => {
  it("revokes only blob URLs", () => {
    const originalRevoke = URL.revokeObjectURL;
    const revokeMock = vi.fn();
    Object.defineProperty(URL, "revokeObjectURL", {
      writable: true,
      configurable: true,
      value: revokeMock,
    });

    try {
      const blobSession = {
        videoUrl: "blob:http://localhost/abc-123",
      } as ReplaySession;
      const httpSession = {
        videoUrl: "https://example.com/video.mp4",
      } as ReplaySession;

      revokeReplayUrl(null);
      revokeReplayUrl(undefined);
      revokeReplayUrl(httpSession);
      expect(revokeMock).not.toHaveBeenCalled();

      revokeReplayUrl(blobSession);
      expect(revokeMock).toHaveBeenCalledTimes(1);
      expect(revokeMock).toHaveBeenCalledWith("blob:http://localhost/abc-123");
    } finally {
      Object.defineProperty(URL, "revokeObjectURL", {
        writable: true,
        configurable: true,
        value: originalRevoke,
      });
    }
  });
});

describe("workoutRecorder", () => {
  class MockMediaRecorder {
    static supportedTypes = new Set<string>(["video/webm;codecs=vp8", "video/webm"]);
    static isTypeSupported(mime: string): boolean {
      return MockMediaRecorder.supportedTypes.has(mime);
    }

    state: "inactive" | "recording" | "paused" = "inactive";
    mimeType: string;
    ondataavailable: ((event: BlobEvent) => void) | null = null;
    onstop: (() => void) | null = null;
    onerror: ((event: Event) => void) | null = null;

    constructor(_stream: MediaStream, options?: MediaRecorderOptions) {
      this.mimeType = options?.mimeType ?? "video/webm";
    }

    start(): void {
      this.state = "recording";
    }

    stop(): void {
      if (this.state === "inactive") return;
      this.state = "inactive";
      if (this.ondataavailable) {
        const chunk = new Blob(["mock-video-bytes"], { type: this.mimeType });
        this.ondataavailable({ data: chunk } as BlobEvent);
      }
      if (this.onstop) {
        this.onstop();
      }
    }
  }

  const originalMediaRecorder = globalThis.MediaRecorder;
  const originalCreateObjectURL = URL.createObjectURL;
  let createObjectUrlMock: ReturnType<typeof vi.fn>;
  let nowMs = 1000;
  let perfNowSpy: MockInstance<() => number>;

  beforeEach(() => {
    nowMs = 1000;
    MockMediaRecorder.supportedTypes = new Set([
      "video/webm;codecs=vp8",
      "video/webm",
    ]);
    (globalThis as unknown as Record<string, unknown>).MediaRecorder =
      MockMediaRecorder;

    createObjectUrlMock = vi
      .fn()
      .mockReturnValue("blob:http://localhost/recorded-session");
    Object.defineProperty(URL, "createObjectURL", {
      writable: true,
      configurable: true,
      value: createObjectUrlMock,
    });

    perfNowSpy = vi.spyOn(performance, "now").mockImplementation(() => nowMs);
  });

  afterEach(() => {
    if (originalMediaRecorder === undefined) {
      delete (globalThis as unknown as Record<string, unknown>).MediaRecorder;
    } else {
      globalThis.MediaRecorder = originalMediaRecorder;
    }
    Object.defineProperty(URL, "createObjectURL", {
      writable: true,
      configurable: true,
      value: originalCreateObjectURL,
    });
    perfNowSpy.mockRestore();
  });

  it("detects recording support and picks the preferred MIME type", () => {
    expect(isRecordingSupported()).toBe(true);
    expect(pickSupportedMimeType()).toBe("video/webm;codecs=vp8");

    MockMediaRecorder.supportedTypes = new Set([
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
    ]);
    expect(pickSupportedMimeType()).toBe("video/webm;codecs=vp9");

    MockMediaRecorder.supportedTypes = new Set(["video/mp4"]);
    expect(pickSupportedMimeType()).toBe("video/mp4");

    MockMediaRecorder.supportedTypes = new Set();
    expect(pickSupportedMimeType()).toBe("");
  });

  it("records samples with throttling, captures rep events and grade changes, and stops into a complete ReplaySession", async () => {
    const mockStream = {} as MediaStream;
    const controller = createWorkoutRecorder(mockStream, {
      exercise: "squats",
      videoWidth: 1280,
      videoHeight: 720,
    });

    expect(controller.isRecording()).toBe(false);
    expect(controller.getElapsedSec()).toBe(0);

    controller.start();
    expect(controller.isRecording()).toBe(true);

    const sampleKeypoints = [[0.2, 0.5, 0.95]];

    // First sample at t=0.000s (stored)
    controller.pushSample({
      reps: 0,
      goodReps: 0,
      grade: "READY",
      feedback: "Drop hips to parallel",
      keypoints: sampleKeypoints,
      primaryAngle: 170,
    });

    // 20ms later, same grade, no rep increment -> throttled (skipped)
    nowMs += 20;
    controller.pushSample({
      reps: 0,
      goodReps: 0,
      grade: "READY",
      feedback: "Drop hips to parallel",
      keypoints: sampleKeypoints,
      primaryAngle: 165,
    });

    // 10ms later (30ms total, < 66ms), grade changes to GOOD -> MUST be stored
    nowMs += 10;
    controller.pushSample({
      reps: 0,
      goodReps: 0,
      grade: "GOOD",
      feedback: "Great parallel depth — drive up!",
      keypoints: sampleKeypoints,
      primaryAngle: 95,
    });

    // 15ms later (< 66ms), rep 1 completes (good rep) -> MUST be stored + RepEvent
    nowMs += 15;
    controller.pushSample({
      reps: 1,
      goodReps: 1,
      grade: "GOOD",
      feedback: "Great squat form!",
      keypoints: sampleKeypoints,
      primaryAngle: 168,
    });

    // 100ms later (>= 66ms), normal throttled sample -> stored
    nowMs += 100;
    controller.pushSample({
      reps: 1,
      goodReps: 1,
      grade: "GOOD",
      feedback: "Great squat form!",
      keypoints: sampleKeypoints,
      primaryAngle: 160,
    });

    // 20ms later (< 66ms), rep 2 completes (bad rep) -> MUST be stored + RepEvent
    nowMs += 20;
    controller.pushSample({
      reps: 2,
      goodReps: 1,
      grade: "BAD",
      feedback: "Squat deeper — hit parallel",
      keypoints: sampleKeypoints,
      primaryAngle: 118,
    });

    // Advance to 3.500s total duration
    nowMs = 4500;
    expect(controller.getElapsedSec()).toBeCloseTo(3.5, 3);

    const session = await controller.stop();

    expect(controller.isRecording()).toBe(false);
    expect(session.source).toBe("recorded");
    expect(session.exercise).toBe("squats");
    expect(session.mirrored).toBe(true);
    expect(session.videoWidth).toBe(1280);
    expect(session.videoHeight).toBe(720);
    expect(session.durationSec).toBe(3.5);
    expect(session.videoUrl).toBe("blob:http://localhost/recorded-session");
    expect(session.fileName).toMatch(/^form-fitness-squats-.+\.webm$/);

    // 5 stored samples (the 20ms duplicate READY frame was throttled)
    expect(session.samples).toHaveLength(5);

    // Both rep events captured with accurate good/bad flags
    expect(session.repEvents).toHaveLength(2);
    expect(session.repEvents[0]).toMatchObject({
      repNumber: 1,
      good: true,
      feedback: "Great squat form!",
      primaryAngle: 168,
    });
    expect(session.repEvents[1]).toMatchObject({
      repNumber: 2,
      good: false,
      feedback: "Squat deeper — hit parallel",
      primaryAngle: 118,
    });

    expect(session.totalReps).toBe(2);
    expect(session.goodReps).toBe(1);
    expect(session.accuracy).toBe(50);
    expect(session.topCues[0]).toBe("Squat deeper — hit parallel");
    expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
  });

  it("supports cancelling an active recording cleanly", () => {
    const controller = createWorkoutRecorder({} as MediaStream, {
      exercise: "pushups",
      videoWidth: 640,
      videoHeight: 480,
      mirrored: false,
    });

    controller.start();
    expect(controller.isRecording()).toBe(true);

    controller.cancel();
    expect(controller.isRecording()).toBe(false);
    expect(controller.getElapsedSec()).toBe(0);
  });
});

describe("analyzeUploadedVideo validation", () => {
  it("rejects non-video files with a user-friendly error message", async () => {
    const textFile = new File(["hello"], "notes.txt", { type: "text/plain" });
    await expect(analyzeUploadedVideo(textFile, "pushups")).rejects.toThrow(
      "Please select a valid video file (MP4, MOV, or WebM)."
    );
  });

  it("rejects immediately with AbortError when signal is already aborted", async () => {
    const videoFile = new File(["data"], "workout.mp4", { type: "video/mp4" });
    const abortController = new AbortController();
    abortController.abort();

    await expect(
      analyzeUploadedVideo(videoFile, "squats", {
        signal: abortController.signal,
      })
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});
