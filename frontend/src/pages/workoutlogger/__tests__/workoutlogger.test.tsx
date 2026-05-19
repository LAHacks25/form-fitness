/**
 * REF-11 regression test.
 *
 * Asserts that typing in the WorkoutLogger search box filters the rendered
 * list — i.e., the component renders from `filtered`, not `workouts`.
 *
 * This test will FAIL if line 166 reverts to workouts.map.
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import WorkoutLogger from "../workoutlogger";

// Mock react-icons used in the component
vi.mock("react-icons/fi", () => ({
  FiPlus: () => <span>+</span>,
  FiSearch: () => <span>search</span>,
  FiChevronDown: () => <span>v</span>,
}));

// Mock NavBar to avoid router dependency
vi.mock("../../../components/Navbar", () => ({
  NavBar: () => <nav data-testid="navbar" />,
}));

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

    // Type "leg" in the search input (placeholder is "Search")
    const searchInput = screen.getByPlaceholderText("Search");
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

    const searchInput = screen.getByPlaceholderText("Search");
    await user.type(searchInput, "leg");

    expect(screen.queryByText("Push Day")).not.toBeInTheDocument();

    await user.clear(searchInput);

    expect(screen.getByText("Push Day")).toBeInTheDocument();
    expect(screen.getByText("Leg Day")).toBeInTheDocument();
  });
});
