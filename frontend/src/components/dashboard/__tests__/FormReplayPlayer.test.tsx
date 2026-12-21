import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { FormReplayPlayer } from "../FormReplayPlayer";
import type { ReplaySession } from "@/lib/pose/replayTypes";

vi.mock("@/lib/pose/skeletonDrawer", () => ({
  drawPoseOverlay: vi.fn(),
}));

const MOCK_KEYPOINTS: number[][] = Array.from({ length: 17 }, (_, i) => [
  0.2 + i * 0.03,
  0.3 + i * 0.02,
  0.95,
]);

function createMockSession(
  overrides: Partial<ReplaySession> = {}
): ReplaySession {
  return {
    id: "replay-session-1",
    source: "uploaded",
    exercise: "squats",
    videoUrl: "blob:https://formfitness.local/mock-squats-video",
    fileName: "squats-session-01.mp4",
    durationSec: 18.5,
    videoWidth: 1280,
    videoHeight: 720,
    mirrored: false,
    createdAt: "2026-12-21T20:00:00.000Z",
    totalReps: 3,
    goodReps: 2,
    accuracy: 67,
    samples: [
      {
        timeSec: 0,
        reps: 0,
        goodReps: 0,
        grade: "READY",
        feedback: "Drop hips to parallel with chest proud.",
        keypoints: MOCK_KEYPOINTS,
        primaryAngle: 170,
      },
      {
        timeSec: 4.2,
        reps: 1,
        goodReps: 1,
        grade: "GOOD",
        feedback: "Solid depth and upright torso.",
        keypoints: MOCK_KEYPOINTS,
        primaryAngle: 92,
      },
      {
        timeSec: 9.8,
        reps: 2,
        goodReps: 1,
        grade: "BAD",
        feedback: "Keep chest upright — avoid leaning forward.",
        keypoints: MOCK_KEYPOINTS,
        primaryAngle: 112,
      },
      {
        timeSec: 15.0,
        reps: 3,
        goodReps: 2,
        grade: "GOOD",
        feedback: "Strong lockout through mid-foot.",
        keypoints: MOCK_KEYPOINTS,
        primaryAngle: 90,
      },
    ],
    repEvents: [
      {
        repNumber: 1,
        timeSec: 4.2,
        good: true,
        feedback: "Solid depth and upright torso.",
        primaryAngle: 92,
      },
      {
        repNumber: 2,
        timeSec: 9.8,
        good: false,
        feedback: "Keep chest upright — avoid leaning forward.",
        primaryAngle: 112,
      },
      {
        repNumber: 3,
        timeSec: 15.0,
        good: true,
        feedback: "Strong lockout through mid-foot.",
        primaryAngle: 90,
      },
    ],
    topCues: [
      "Keep chest upright — avoid leaning forward.",
      "Descend until knees hit parallel (≤100°).",
    ],
    ...overrides,
  };
}

describe("FormReplayPlayer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Provide lightweight 2D context stub in jsdom
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      clearRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
  });

  it("renders summary stats, semantic form score progress bar, and key feedback cues", () => {
    const session = createMockSession();
    render(<FormReplayPlayer session={session} />);

    expect(screen.getByText("Uploaded")).toBeTruthy();
    expect(screen.getByText("Squats")).toBeTruthy();
    expect(screen.getByText("Form assessment")).toBeTruthy();

    // 3 summary stats: 3 reps, 2 good reps, 67% form score
    expect(screen.getByText("Reps")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText("Good reps")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByText("Form score")).toBeTruthy();
    expect(screen.getByText("67%")).toBeTruthy();

    const progress = screen.getByRole("progressbar", {
      name: /form score percentage/i,
    }) as HTMLProgressElement;
    expect(progress.value).toBe(67);
    expect(progress.max).toBe(100);

    // Key feedback cues
    expect(screen.getByText("Key feedback")).toBeTruthy();
    expect(
      screen.getByText("Keep chest upright — avoid leaning forward.")
    ).toBeTruthy();
    expect(
      screen.getByText("Descend until knees hit parallel (≤100°).")
    ).toBeTruthy();
  });

  it("renders clickable rep jump chips with accessible labels and seeks video to rep.timeSec - 0.8", () => {
    const session = createMockSession();
    const { container } = render(<FormReplayPlayer session={session} />);

    const video = container.querySelector("video") as HTMLVideoElement;
    const playSpy = vi
      .spyOn(video, "play")
      .mockImplementation(() => Promise.resolve());

    const rep1 = screen.getByRole("button", {
      name: /jump to rep 1, good form/i,
    });
    const rep2 = screen.getByRole("button", {
      name: /jump to rep 2, form needs work/i,
    });
    const rep3 = screen.getByRole("button", {
      name: /jump to rep 3, good form/i,
    });

    expect(rep1).toBeTruthy();
    expect(rep2).toBeTruthy();
    expect(rep3).toBeTruthy();

    fireEvent.click(rep2);

    expect(video.currentTime).toBeCloseTo(9.0, 2);
    expect(playSpy).toHaveBeenCalledTimes(1);
  });

  it("toggles pose skeleton overlay visibility via accessible Overlay button", () => {
    const session = createMockSession();
    render(<FormReplayPlayer session={session} />);

    const overlayToggle = screen.getByRole("button", {
      name: /hide pose overlay/i,
    });
    expect(overlayToggle.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(overlayToggle);

    const showToggle = screen.getByRole("button", {
      name: /show pose overlay/i,
    });
    expect(showToggle.getAttribute("aria-pressed")).toBe("false");
  });

  it("updates playback speed via 0.25x, 0.5x, 1x, and 1.5x speed buttons", () => {
    const session = createMockSession();
    const { container } = render(<FormReplayPlayer session={session} />);
    const video = container.querySelector("video") as HTMLVideoElement;

    const speed1x = screen.getByRole("button", { name: /playback speed 1x/i });
    const speedHalf = screen.getByRole("button", {
      name: /playback speed 0\.5x/i,
    });
    const speedQuarter = screen.getByRole("button", {
      name: /playback speed 0\.25x/i,
    });
    const speedFast = screen.getByRole("button", {
      name: /playback speed 1\.5x/i,
    });

    expect(speed1x.getAttribute("aria-pressed")).toBe("true");
    expect(speedHalf.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(speedHalf);
    expect(speedHalf.getAttribute("aria-pressed")).toBe("true");
    expect(speed1x.getAttribute("aria-pressed")).toBe("false");
    expect(video.playbackRate).toBe(0.5);

    fireEvent.click(speedQuarter);
    expect(video.playbackRate).toBe(0.25);

    fireEvent.click(speedFast);
    expect(video.playbackRate).toBe(1.5);
  });

  it("invokes onSaveToLog callback and reflects saved/saving states", () => {
    const session = createMockSession();
    const onSaveToLog = vi.fn();

    const { rerender } = render(
      <FormReplayPlayer session={session} onSaveToLog={onSaveToLog} />
    );

    const saveBtn = screen.getByRole("button", {
      name: /save to workout log/i,
    });
    fireEvent.click(saveBtn);
    expect(onSaveToLog).toHaveBeenCalledTimes(1);
    expect(onSaveToLog).toHaveBeenCalledWith(session);

    rerender(
      <FormReplayPlayer
        session={session}
        onSaveToLog={onSaveToLog}
        isSaved={true}
      />
    );
    const savedBtn = screen.getByRole("button", {
      name: /saved to workout log/i,
    }) as HTMLButtonElement;
    expect(savedBtn.disabled).toBe(true);
  });

  it("renders Download link with session videoUrl and fileName", () => {
    const session = createMockSession();
    render(<FormReplayPlayer session={session} />);

    const downloadLink = screen.getByRole("link", {
      name: /download/i,
    }) as HTMLAnchorElement;
    expect(downloadLink.getAttribute("href")).toBe(session.videoUrl);
    expect(downloadLink.getAttribute("download")).toBe(session.fileName);
  });

  it("handles Infinity WebM video duration gracefully and updates video time on scrubber change", () => {
    const session = createMockSession({ durationSec: 22 });
    const { container } = render(<FormReplayPlayer session={session} />);
    const video = container.querySelector("video") as HTMLVideoElement;

    Object.defineProperty(video, "duration", {
      configurable: true,
      value: Number.POSITIVE_INFINITY,
    });
    fireEvent.loadedMetadata(video);

    const scrubber = screen.getByRole("slider", {
      name: /seek workout replay/i,
    }) as HTMLInputElement;
    expect(Number(scrubber.max)).toBe(22);

    fireEvent.change(scrubber, { target: { value: "10.5" } });
    expect(video.currentTime).toBeCloseTo(10.5, 2);
  });

  it("copies a formatted plain-text Form Report to clipboard and shows Copied feedback", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const session = createMockSession();
    render(<FormReplayPlayer session={session} />);

    const copyBtn = screen.getByRole("button", { name: /copy report/i });
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });

    const copiedText = writeText.mock.calls[0][0] as string;
    expect(copiedText).toContain("Squats");
    expect(copiedText).toContain("Reps: 3");
    expect(copiedText).toContain("Good reps: 2");
    expect(copiedText).toContain("Form score: 67%");
    expect(copiedText).toContain("Rep 1");
    expect(copiedText).toContain("Rep 2");
    expect(copiedText).toContain("Keep chest upright — avoid leaning forward.");

    await waitFor(() => {
      expect(screen.getByText("Copied")).toBeTruthy();
    });
  });

  it("renders Saved locally badge when isSavedInVault is true and invokes onDeleteReplay", () => {
    const session = createMockSession();
    const onDeleteReplay = vi.fn();

    const { rerender } = render(<FormReplayPlayer session={session} />);
    expect(screen.queryByText("Saved locally")).toBeNull();
    expect(screen.queryByRole("button", { name: /delete/i })).toBeNull();

    rerender(
      <FormReplayPlayer
        session={session}
        isSavedInVault={true}
        onDeleteReplay={onDeleteReplay}
      />
    );

    expect(screen.getByText("Saved locally")).toBeTruthy();
    const deleteBtn = screen.getByRole("button", { name: /delete/i });
    fireEvent.click(deleteBtn);
    expect(onDeleteReplay).toHaveBeenCalledTimes(1);
    expect(onDeleteReplay).toHaveBeenCalledWith(session.id);
  });
});
