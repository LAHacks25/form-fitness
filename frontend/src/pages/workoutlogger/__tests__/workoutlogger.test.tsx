/**
 * REF-11 regression test + empty-state + delete guards.
 *
 * Asserts that typing in the WorkoutLogger search box filters the rendered
 * list — i.e., the component renders from `filtered`, not `workouts`.
 *
 * This test will FAIL if the render reverts to workouts.map.
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import WorkoutLogger from "../workoutlogger";

// Mock uuid
vi.mock("uuid", () => ({
  v4: () => "test-uuid",
}));

const MOCK_WORKOUTS = [
  {
    id: "1",
    title: "Push Day",
    exercises: [],
    date: "2026-01-01",
  },
  {
    id: "2",
    title: "Leg Day",
    exercises: [],
    date: "2026-01-02",
  },
];

describe("WorkoutLogger search filter (REF-11)", () => {
  beforeEach(() => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ workouts: MOCK_WORKOUTS }),
      text: async () => "",
    } as unknown as Response);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows both workouts initially after loading", async () => {
    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(screen.getByText("Push Day")).toBeInTheDocument();
      expect(screen.getByText("Leg Day")).toBeInTheDocument();
    });
  });

  it("filters list when user types in the search box", async () => {
    const user = userEvent.setup();
    render(<WorkoutLogger />);

    // Wait for workouts to load
    await waitFor(() => {
      expect(screen.getByText("Push Day")).toBeInTheDocument();
    });

    // Type "leg" in the search input (placeholder is "Search workouts...")
    const searchInput = screen.getByPlaceholderText("Search workouts...");
    await user.type(searchInput, "leg");

    // Only "Leg Day" should be visible
    expect(screen.getByText("Leg Day")).toBeInTheDocument();
    expect(screen.queryByText("Push Day")).not.toBeInTheDocument();
  });

  it("shows all workouts when search is cleared", async () => {
    const user = userEvent.setup();
    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(screen.getByText("Push Day")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText("Search workouts...");
    await user.type(searchInput, "leg");

    expect(screen.queryByText("Push Day")).not.toBeInTheDocument();

    await user.clear(searchInput);

    expect(screen.getByText("Push Day")).toBeInTheDocument();
    expect(screen.getByText("Leg Day")).toBeInTheDocument();
  });
});

describe("WorkoutLogger empty state", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows empty state copy when no workouts exist", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ workouts: [] }),
      text: async () => "",
    } as unknown as Response);

    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(
        screen.getByText("No workouts logged yet")
      ).toBeInTheDocument();
    });
  });

  it("does not show empty state when workouts exist", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ workouts: MOCK_WORKOUTS }),
      text: async () => "",
    } as unknown as Response);

    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(screen.getByText("Push Day")).toBeInTheDocument();
    });

    expect(
      screen.queryByText("No workouts logged yet")
    ).not.toBeInTheDocument();
  });
});
