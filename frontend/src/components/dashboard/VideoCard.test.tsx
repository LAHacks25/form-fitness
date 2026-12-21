import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { VideoCard } from "./VideoCard";

// Mock MediaPipe engine so jsdom unit tests never fetch external WASM bundles
vi.mock("@/lib/pose/mediapipeEngine", () => ({
  initPoseLandmarker: vi.fn().mockResolvedValue({}),
  detectVideoFrame: vi.fn().mockReturnValue(null),
  isPoseLandmarkerReady: vi.fn().mockReturnValue(true),
}));

// Mock WebSocket used in VideoCard
const mockWs = {
  OPEN: 1,
  CLOSED: 3,
  readyState: 1,
  send: vi.fn(),
  close: vi.fn(),
  onopen: null as ((ev: Event) => void) | null,
  onclose: null as ((ev: CloseEvent) => void) | null,
  onerror: null as ((ev: Event) => void) | null,
  onmessage: null as ((ev: MessageEvent) => void) | null,
  binaryType: "arraybuffer" as BinaryType,
};
vi.stubGlobal("WebSocket", vi.fn(() => mockWs));

// Mock navigator.mediaDevices.getUserMedia
const mockGetUserMedia = vi.fn().mockResolvedValue({
  getTracks: () => [{ stop: vi.fn() }],
});
Object.defineProperty(navigator, "mediaDevices", {
  value: { getUserMedia: mockGetUserMedia },
  writable: true,
});

describe("VideoCard (Phase 5: getUserMedia + WS)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWs.send = vi.fn();
    mockWs.close = vi.fn();
    mockWs.onopen = null;
    mockWs.onclose = null;
    mockWs.onerror = null;
    mockWs.onmessage = null;
    mockWs.readyState = 1;
    mockGetUserMedia.mockResolvedValue({
      getTracks: () => [{ stop: vi.fn() }],
    });
  });

  // P5-CAM-01: clicking Start invokes getUserMedia and renders NO <img> with /api/video_feed
  it("P5-CAM-01: clicking Start Camera invokes getUserMedia and does NOT render MJPEG img", async () => {
    const { container } = render(<VideoCard active={true} />);
    const startButton = screen.getByRole("button", { name: /start camera/i });
    fireEvent.click(startButton);

    await waitFor(() => {
      expect(mockGetUserMedia).toHaveBeenCalled();
    });

    // No MJPEG img
    const img = container.querySelector("img");
    expect(img).toBeNull();
  });

  // P5-CLIENT-01: idle state shows "Pick an exercise" copy
  it("P5-CLIENT-01: idle state shows pick-an-exercise copy", () => {
    render(<VideoCard active={false} />);
    expect(screen.getByText(/pick an exercise/i)).toBeTruthy();
  });

  // P5-CLIENT-01: Start Camera button is disabled when active=false
  it("P5-CLIENT-01: Start Camera button is disabled when active=false", () => {
    render(<VideoCard active={false} />);
    const btn = screen.getByRole("button", { name: /start camera/i });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
  });

  // P5-CLIENT-01: requesting state shows skeleton + "Waiting for camera access" copy
  it("P5-CLIENT-01: requesting state shows waiting-for-camera copy while getUserMedia is pending", async () => {
    // getUserMedia never resolves in this test
    mockGetUserMedia.mockReturnValue(new Promise(() => {}));

    render(<VideoCard active={true} />);
    fireEvent.click(screen.getByRole("button", { name: /start camera/i }));

    await waitFor(() => {
      expect(screen.getByText(/waiting for camera access/i)).toBeTruthy();
    });
  });

  // P5-PERMISSION-01 / D-07: NotAllowedError → camera-denied inline state with Retry button; NO toast
  it("P5-PERMISSION-01 / D-07: NotAllowedError shows camera-denied inline state with Retry; no toast", async () => {
    mockGetUserMedia.mockRejectedValue({ name: "NotAllowedError" });

    render(<VideoCard active={true} />);
    fireEvent.click(screen.getByRole("button", { name: /start camera/i }));

    await waitFor(() => {
      expect(screen.getByText(/camera access needed/i)).toBeTruthy();
    });

    // Retry button must be present
    expect(screen.getByRole("button", { name: /retry/i })).toBeTruthy();

    // No toast should have been called — D-07 forbids transient toast on permission denial
    // (sonner is not imported; if it were, we'd assert toast.error was not called)
    // Assert no toast module is involved by checking the DOM only shows inline state
    expect(screen.queryByText(/could not start/i)).toBeNull();
  });

  // D-07: PermissionDeniedError also shows camera-denied state
  it("D-07: PermissionDeniedError also shows camera-denied state with Retry", async () => {
    mockGetUserMedia.mockRejectedValue({ name: "PermissionDeniedError" });

    render(<VideoCard active={true} />);
    fireEvent.click(screen.getByRole("button", { name: /start camera/i }));

    await waitFor(() => {
      expect(screen.getByText(/camera access needed/i)).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: /retry/i })).toBeTruthy();
  });

  // UI-16 guard: top-level card has no backdrop-blur
  it("UI-16: card body does NOT have backdrop-blur (only the overlay badge does)", () => {
    const { container } = render(<VideoCard active={false} />);
    const card = container.firstElementChild as HTMLElement;
    expect(card.className).not.toMatch(/backdrop-blur/);
  });

  it("local mode streams with ON-DEVICE AI HUD and emits onConnectionChange(false) on Stop", async () => {
    const onConnectionChange = vi.fn();
    render(
      <VideoCard
        active={true}
        exerciseName="pushups"
        engineMode="local"
        onConnectionChange={onConnectionChange}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /start camera/i }));

    await waitFor(() => {
      expect(screen.getByText(/on-device ai/i)).toBeTruthy();
      expect(onConnectionChange).toHaveBeenCalledWith(true);
    });

    fireEvent.click(screen.getByRole("button", { name: /stop camera/i }));

    await waitFor(() => {
      expect(onConnectionChange).toHaveBeenCalledWith(false);
    });
  });

  it("server mode sends updated exercise mid-stream over open WebSocket without dropping", async () => {
    const onConnectionChange = vi.fn();
    const { rerender } = render(
      <VideoCard
        active={true}
        exerciseName="pushups"
        engineMode="server"
        onConnectionChange={onConnectionChange}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /start camera/i }));

    await waitFor(() => {
      expect(mockGetUserMedia).toHaveBeenCalled();
      expect(mockWs.onopen).not.toBeNull();
    });

    mockWs.onopen?.(new Event("open"));
    await waitFor(() => {
      expect(screen.getByText(/server movenet/i)).toBeTruthy();
      expect(mockWs.send).toHaveBeenCalledWith(
        JSON.stringify({ exercise: "pushups" })
      );
    });

    // Switch exercise mid-stream
    rerender(
      <VideoCard
        active={true}
        exerciseName="squats"
        engineMode="server"
        onConnectionChange={onConnectionChange}
      />
    );

    await waitFor(() => {
      expect(mockWs.send).toHaveBeenCalledWith(
        JSON.stringify({ exercise: "squats" })
      );
    });
  });

  it("renders Record button during streaming when MediaRecorder is supported and finalizes recording on Stop Rec", async () => {
    const originalMediaRecorder = globalThis.MediaRecorder;
    const originalCreateObjectURL = URL.createObjectURL;

    class MockMediaRecorder {
      static isTypeSupported = vi.fn().mockReturnValue(true);
      state: RecordingState = "inactive";
      mimeType = "video/webm";
      ondataavailable: ((ev: BlobEvent) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: ((ev: Event) => void) | null = null;

      start() {
        this.state = "recording";
      }

      stop() {
        this.state = "inactive";
        this.ondataavailable?.({
          data: new Blob(["mock-video"], { type: "video/webm" }),
        } as BlobEvent);
        this.onstop?.();
      }
    }

    vi.stubGlobal("MediaRecorder", MockMediaRecorder);
    URL.createObjectURL = vi.fn().mockReturnValue("blob:mock-replay-url");

    try {
      const onRecordingComplete = vi.fn();
      const onRecordingStateChange = vi.fn();

      render(
        <VideoCard
          active={true}
          exerciseName="squats"
          engineMode="local"
          onRecordingComplete={onRecordingComplete}
          onRecordingStateChange={onRecordingStateChange}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: /start camera/i }));

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /record workout/i })).toBeTruthy();
      });

      fireEvent.click(screen.getByRole("button", { name: /record workout/i }));

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /stop recording/i })).toBeTruthy();
        expect(onRecordingStateChange).toHaveBeenCalledWith(true);
      });

      fireEvent.click(screen.getByRole("button", { name: /stop recording/i }));

      await waitFor(() => {
        expect(onRecordingStateChange).toHaveBeenCalledWith(false);
        expect(onRecordingComplete).toHaveBeenCalledWith(
          expect.objectContaining({
            source: "recorded",
            exercise: "squats",
            videoUrl: "blob:mock-replay-url",
          })
        );
      });
    } finally {
      if (originalMediaRecorder === undefined) {
        delete (globalThis as Record<string, unknown>).MediaRecorder;
      } else {
        vi.stubGlobal("MediaRecorder", originalMediaRecorder);
      }
      URL.createObjectURL = originalCreateObjectURL;
    }
  });
});
