/**
 * Profile page — Skeleton-to-Cards loading, analytics, inline display name edit & retry tests.
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Profile from "../profile";

const mockGetProfile = vi.fn();
const mockUpdateProfile = vi.fn();
const mockWorkoutsList = vi.fn();
const mockLoadReplaysFromVault = vi.fn();
const mockDeleteReplayFromVault = vi.fn();

vi.mock("@/lib/api", () => ({
  api: {
    auth: {
      getProfile: (...args: unknown[]) => mockGetProfile(...args),
      updateProfile: (...args: unknown[]) => mockUpdateProfile(...args),
    },
    workouts: {
      list: (...args: unknown[]) => mockWorkoutsList(...args),
    },
  },
}));

vi.mock("@/lib/pose/replayStorage", () => ({
  loadReplaysFromVault: (...args: unknown[]) =>
    mockLoadReplaysFromVault(...args),
  deleteReplayFromVault: (...args: unknown[]) =>
    mockDeleteReplayFromVault(...args),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "u1", email: "test@example.com", username: "Alex" },
    authenticated: true,
    loading: false,
    mode: "local",
    updateUsername: (username: string) => mockUpdateProfile({ username }),
  }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
  }),
}));

// Polyfill ResizeObserver for Recharts ResponsiveContainer in jsdom
class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  globalThis.ResizeObserver =
    MockResizeObserver as unknown as typeof ResizeObserver;
  mockGetProfile.mockReset();
  mockUpdateProfile.mockReset();
  mockWorkoutsList.mockReset();
  mockLoadReplaysFromVault.mockReset();
  mockDeleteReplayFromVault.mockReset();
  mockLoadReplaysFromVault.mockResolvedValue([]);
  mockDeleteReplayFromVault.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("Profile page — Skeleton to Analytics loading (D-13, UI-12)", () => {
  it("shows Skeleton placeholders while profile and workouts are pending", () => {
    mockGetProfile.mockReturnValue(new Promise(() => {}));
    mockWorkoutsList.mockReturnValue(new Promise(() => {}));

    render(<Profile />);

    const skeletons = document.querySelectorAll("[data-slot='skeleton']");
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("renders athlete header, stat cards, and personal bests after data loads", async () => {
    mockGetProfile.mockResolvedValue({
      email: "test@example.com",
      username: "Alex Athlete",
    });
    mockWorkoutsList.mockResolvedValue([
      {
        id: "1",
        title: "Push Day",
        exercises: [{ exercise: "Push Up", sets: 3, reps: 10 }],
        date: "2026-01-01",
      },
    ]);

    render(<Profile />);

    await waitFor(() => {
      expect(screen.getByText("test@example.com")).toBeInTheDocument();
      expect(screen.getByText("Alex Athlete")).toBeInTheDocument();
    });

    // Total workouts = 1
    expect(screen.getByText("Total Workouts")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();

    // Total reps: 3 * 10 = 30 (appears in stat card & avg reps card)
    expect(screen.getByText("Total Reps")).toBeInTheDocument();
    expect(screen.getAllByText("30").length).toBeGreaterThan(0);

    // Account mode badge
    expect(screen.getByText("Local Mode")).toBeInTheDocument();

    // Recent session rendered
    expect(screen.getByText("Push Day")).toBeInTheDocument();
  });

  it("allows inline editing of display name via api.auth.updateProfile", async () => {
    const user = userEvent.setup();
    mockGetProfile.mockResolvedValue({
      email: "test@example.com",
      username: "Alex",
    });
    mockWorkoutsList.mockResolvedValue([]);
    mockUpdateProfile.mockResolvedValue({
      email: "test@example.com",
      username: "Blaze Runner",
    });

    render(<Profile />);

    await waitFor(() => {
      expect(screen.getByText("Alex")).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", { name: /edit display name/i })
    );

    const input = screen.getByLabelText("Display name");
    await user.clear(input);
    await user.type(input, "Blaze Runner");
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(mockUpdateProfile).toHaveBeenCalledWith({
        username: "Blaze Runner",
      });
      expect(screen.getByText("Blaze Runner")).toBeInTheDocument();
    });
  });

  it("renders error state with Retry button when loading fails", async () => {
    const user = userEvent.setup();
    mockGetProfile.mockRejectedValueOnce(new Error("Network error"));
    mockWorkoutsList.mockRejectedValueOnce(new Error("Network error"));

    render(<Profile />);

    await waitFor(() => {
      expect(
        screen.getByText(/couldn't load your profile/i)
      ).toBeInTheDocument();
    });

    mockGetProfile.mockResolvedValueOnce({
      email: "recovered@example.com",
      username: "Recovered User",
    });
    mockWorkoutsList.mockResolvedValueOnce([]);

    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText("Recovered User")).toBeInTheDocument();
    });
  });

  it("renders empty states for Form Quality Trend and Saved Form Replays with Dashboard link", async () => {
    mockGetProfile.mockResolvedValue({
      email: "test@example.com",
      username: "Alex",
    });
    mockWorkoutsList.mockResolvedValue([]);
    mockLoadReplaysFromVault.mockResolvedValue([]);

    render(<Profile />);

    await waitFor(() => {
      expect(screen.getByText("Form Quality Trend")).toBeInTheDocument();
      expect(screen.getByText("Saved Form Replays")).toBeInTheDocument();
    });

    expect(screen.getByText("No form sessions saved yet")).toBeInTheDocument();
    expect(screen.getByText("No saved replays")).toBeInTheDocument();

    const dashboardLinks = screen.getAllByRole("link", {
      name: /dashboard|open coaching studio/i,
    });
    expect(dashboardLinks.length).toBeGreaterThanOrEqual(2);
    expect(dashboardLinks[0].getAttribute("href")).toBe("/dashboard");
  });

  it("loads saved form replays, displays average form score, and deletes a replay cleanly", async () => {
    const user = userEvent.setup();
    mockGetProfile.mockResolvedValue({
      email: "test@example.com",
      username: "Alex",
    });
    mockWorkoutsList.mockResolvedValue([]);
    mockLoadReplaysFromVault.mockResolvedValue([
      {
        id: "vault-2",
        source: "recorded",
        exercise: "squats",
        videoUrl: "blob:https://formfitness.local/vault-2",
        fileName: "squats.webm",
        durationSec: 15,
        videoWidth: 1280,
        videoHeight: 720,
        mirrored: true,
        createdAt: "2026-12-21T14:00:00.000Z",
        totalReps: 8,
        goodReps: 7,
        accuracy: 88,
        samples: [],
        repEvents: [],
        topCues: [],
      },
      {
        id: "vault-1",
        source: "uploaded",
        exercise: "pushups",
        videoUrl: "blob:https://formfitness.local/vault-1",
        fileName: "pushups.mp4",
        durationSec: 12,
        videoWidth: 1280,
        videoHeight: 720,
        mirrored: false,
        createdAt: "2026-12-19T09:00:00.000Z",
        totalReps: 10,
        goodReps: 7,
        accuracy: 72,
        samples: [],
        repEvents: [],
        topCues: [],
      },
    ]);

    render(<Profile />);

    await waitFor(() => {
      expect(screen.getByText("Squats")).toBeInTheDocument();
      expect(screen.getByText("Pushups")).toBeInTheDocument();
    });

    // Average of 88% and 72% = 80%
    expect(screen.getByText("80%")).toBeInTheDocument();
    expect(screen.getByText("88%")).toBeInTheDocument();
    expect(screen.getByText("72%")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /delete squats replay/i })
    );

    await waitFor(() => {
      expect(mockDeleteReplayFromVault).toHaveBeenCalledWith("vault-2");
      expect(screen.queryByText("Squats")).not.toBeInTheDocument();
    });

    // Remaining replay (Pushups, 72%) updates average form score to 72%
    expect(screen.getAllByText("72%").length).toBeGreaterThanOrEqual(2);
  });
});
