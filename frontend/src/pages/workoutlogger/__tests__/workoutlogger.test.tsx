/**
 * WorkoutLogger tests:
 * - Loading skeletons
 * - REF-11 search filter & exercise filter pills + clear filters
 * - Distinct empty states (empty log vs no search matches)
 * - Full CRUD: create (with validation + exercise add/remove), edit, and persistent delete
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import WorkoutLogger from "../workoutlogger";

const mockList = vi.fn();
const mockCreate = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();

vi.mock("@/lib/api", () => ({
  api: {
    workouts: {
      list: (...args: unknown[]) => mockList(...args),
      create: (...args: unknown[]) => mockCreate(...args),
      update: (...args: unknown[]) => mockUpdate(...args),
      delete: (...args: unknown[]) => mockDelete(...args),
    },
  },
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
  }),
}));

const MOCK_WORKOUTS = [
  {
    id: "1",
    title: "Push Day",
    exercises: [{ exercise: "Push Up", sets: 3, reps: 15 }],
    date: "2026-01-01",
  },
  {
    id: "2",
    title: "Leg Day",
    exercises: [{ exercise: "Squat", sets: 4, reps: 12 }],
    date: "2026-01-02",
  },
];

describe("WorkoutLogger", () => {
  beforeEach(() => {
    mockList.mockReset();
    mockCreate.mockReset();
    mockUpdate.mockReset();
    mockDelete.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("shows Skeleton placeholders while workouts are loading", () => {
    mockList.mockReturnValue(new Promise(() => {}));

    render(<WorkoutLogger />);

    const skeletons = document.querySelectorAll("[data-slot='skeleton']");
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("shows both workouts initially after loading", async () => {
    mockList.mockResolvedValue(MOCK_WORKOUTS);

    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(screen.getByText("Push Day")).toBeInTheDocument();
      expect(screen.getByText("Leg Day")).toBeInTheDocument();
    });

    // Responsive semantic table caption & region
    const region = screen.getByRole("region", { name: "Logged workouts" });
    expect(region).toBeInTheDocument();
  });

  it("filters list when user types in the search box (REF-11)", async () => {
    const user = userEvent.setup();
    mockList.mockResolvedValue(MOCK_WORKOUTS);

    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(screen.getByText("Push Day")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText("Search workouts...");
    await user.type(searchInput, "leg");

    expect(screen.getByText("Leg Day")).toBeInTheDocument();
    expect(screen.queryByText("Push Day")).not.toBeInTheDocument();
  });

  it("shows all workouts when search is cleared", async () => {
    const user = userEvent.setup();
    mockList.mockResolvedValue(MOCK_WORKOUTS);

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

  it("shows search-empty state with Clear filters when query matches nothing", async () => {
    const user = userEvent.setup();
    mockList.mockResolvedValue(MOCK_WORKOUTS);

    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(screen.getByText("Push Day")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText("Search workouts...");
    await user.type(searchInput, "zzzzz");

    expect(
      screen.getByText("No workouts match your search")
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /clear filters/i }));

    expect(screen.getByText("Push Day")).toBeInTheDocument();
    expect(screen.getByText("Leg Day")).toBeInTheDocument();
  });

  it("shows empty state copy when no workouts exist", async () => {
    mockList.mockResolvedValue([]);

    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(screen.getByText("No workouts logged yet")).toBeInTheDocument();
    });
  });

  it("does not show empty state when workouts exist", async () => {
    mockList.mockResolvedValue(MOCK_WORKOUTS);

    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(screen.getByText("Push Day")).toBeInTheDocument();
    });

    expect(
      screen.queryByText("No workouts logged yet")
    ).not.toBeInTheDocument();
  });

  it("validates and creates a new workout with exercises via api.workouts.create", async () => {
    const user = userEvent.setup();
    mockList.mockResolvedValue([]);
    mockCreate.mockImplementation(async (payload) => ({
      id: "new-123",
      ...payload,
    }));

    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(screen.getByText("No workouts logged yet")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^add workout$/i }));

    // Submitting empty form triggers inline validation
    await user.click(screen.getByRole("button", { name: /save workout/i }));
    expect(
      screen.getByText("Please enter a workout title.")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Add at least one exercise before saving.")
    ).toBeInTheDocument();
    expect(mockCreate).not.toHaveBeenCalled();

    // Fill title and add an exercise
    await user.type(screen.getByLabelText(/title/i), "Morning Blast");
    await user.click(screen.getByRole("button", { name: /add exercise/i }));

    expect(screen.getByText(/push up/i, { selector: "span" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /save workout/i }));

    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Morning Blast")).toBeInTheDocument();
    });
  });

  it("edits an existing workout via api.workouts.update", async () => {
    const user = userEvent.setup();
    mockList.mockResolvedValue(MOCK_WORKOUTS);
    mockUpdate.mockImplementation(async (id, payload) => ({
      id,
      ...payload,
    }));

    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(screen.getByText("Push Day")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Edit Push Day" }));

    const titleInput = screen.getByLabelText(/title/i);
    await user.clear(titleInput);
    await user.type(titleInput, "Upper Power");

    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledWith(
        "1",
        expect.objectContaining({ title: "Upper Power" })
      );
      expect(screen.getByText("Upper Power")).toBeInTheDocument();
    });
  });

  it("deletes a workout via AlertDialog and calls api.workouts.delete", async () => {
    const user = userEvent.setup();
    mockList.mockResolvedValue(MOCK_WORKOUTS);
    mockDelete.mockResolvedValue(undefined);

    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(screen.getByText("Push Day")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Delete Push Day" }));

    const alertDialog = screen.getByRole("alertdialog");
    await user.click(within(alertDialog).getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(mockDelete).toHaveBeenCalledWith("1");
      expect(screen.queryByText("Push Day")).not.toBeInTheDocument();
    });
  });
});
