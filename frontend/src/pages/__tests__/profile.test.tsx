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
    expect(screen.getByText("Total Reps Logged")).toBeInTheDocument();
    expect(screen.getAllByText("30").length).toBeGreaterThan(0);

    // Account mode badge
    expect(screen.getByText("Local Demo")).toBeInTheDocument();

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
});
