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
import { toast } from "sonner";
import * as dataPortability from "@/lib/dataPortability";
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
    window.localStorage.clear();
    mockList.mockReset();
    mockCreate.mockReset();
    mockUpdate.mockReset();
    mockDelete.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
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

  it("displays and adjusts the inline weekly training goal", async () => {
    const user = userEvent.setup();
    const todayIso = new Date().toISOString().split("T")[0];
    mockList.mockResolvedValue([
      {
        id: "today-1",
        title: "Today Session",
        exercises: [{ exercise: "Push Up", sets: 3, reps: 12 }],
        date: todayIso,
      },
    ]);

    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(screen.getByText("1 of 4 sessions this week")).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", { name: "Increase weekly goal" })
    );
    expect(screen.getByText("1 of 5 sessions this week")).toBeInTheDocument();
    expect(dataPortability.getWeeklyGoal()).toBe(5);

    await user.click(
      screen.getByRole("button", { name: "Decrease weekly goal" })
    );
    expect(screen.getByText("1 of 4 sessions this week")).toBeInTheDocument();
  });

  it("pre-fills title and exercises from Quick Templates and allows editing before saving", async () => {
    const user = userEvent.setup();
    mockList.mockResolvedValue([]);
    mockCreate.mockImplementation(async (payload) => ({
      id: "tpl-1",
      ...payload,
    }));

    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(screen.getByText("No workouts logged yet")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^add workout$/i }));

    await user.click(
      screen.getByRole("button", { name: "Upper Body Push" })
    );

    const titleInput = screen.getByLabelText(/title/i) as HTMLInputElement;
    expect(titleInput.value).toBe("Upper Body Push");
    expect(screen.getByText("Exercises (2)")).toBeInTheDocument();

    // Verify user can edit the pre-filled title before saving
    await user.clear(titleInput);
    await user.type(titleInput, "Upper Body Push Custom");

    await user.click(screen.getByRole("button", { name: /save workout/i }));

    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Upper Body Push Custom",
          exercises: [
            { exercise: "Push Up", sets: 4, reps: 12 },
            { exercise: "Shoulder Press", sets: 3, reps: 10 },
          ],
        })
      );
      expect(screen.getByText("Upper Body Push Custom")).toBeInTheDocument();
    });
  });

  it("exports CSV and JSON backups from the Data dropdown", async () => {
    const user = userEvent.setup();
    const downloadSpy = vi
      .spyOn(dataPortability, "downloadTextFile")
      .mockImplementation(() => {});
    mockList.mockResolvedValue(MOCK_WORKOUTS);

    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(screen.getByText("Push Day")).toBeInTheDocument();
    });

    // Export CSV
    await user.click(screen.getByRole("button", { name: /data/i }));
    await user.click(screen.getByRole("menuitem", { name: /export csv/i }));

    expect(downloadSpy).toHaveBeenCalledWith(
      expect.stringMatching(/^form-fitness-workouts-\d{4}-\d{2}-\d{2}\.csv$/),
      expect.stringContaining("Date,Title,Exercise,Sets,Reps,Total Volume"),
      "text/csv;charset=utf-8;"
    );

    // Backup JSON
    await user.click(screen.getByRole("button", { name: /data/i }));
    await user.click(screen.getByRole("menuitem", { name: /backup json/i }));

    expect(downloadSpy).toHaveBeenCalledWith(
      expect.stringMatching(/^form-fitness-backup-\d{4}-\d{2}-\d{2}\.json$/),
      expect.stringContaining('"version": 1'),
      "application/json;charset=utf-8;"
    );
  });

  it("imports valid JSON backups and rejects malformed files cleanly", async () => {
    const user = userEvent.setup();
    mockList.mockResolvedValue([]);
    mockCreate.mockImplementation(async (payload) => ({
      id: `imported-${payload.title}`,
      ...payload,
    }));

    render(<WorkoutLogger />);

    await waitFor(() => {
      expect(screen.getByText("No workouts logged yet")).toBeInTheDocument();
    });

    const fileInput = screen.getByLabelText(
      "Import workouts JSON file"
    ) as HTMLInputElement;

    const validBackup = dataPortability.workoutsToJsonBackup(
      [
        {
          id: "orig-1",
          title: "Restored Core Session",
          date: "2026-04-12",
          exercises: [{ exercise: "Leg Raise", sets: 4, reps: 12 }],
        },
      ],
      6
    );
    const validFile = new File([validBackup], "backup.json", {
      type: "application/json",
    });

    await user.upload(fileInput, validFile);

    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledWith({
        title: "Restored Core Session",
        date: "2026-04-12",
        exercises: [{ exercise: "Leg Raise", sets: 4, reps: 12 }],
      });
      expect(screen.getByText("Restored Core Session")).toBeInTheDocument();
      expect(dataPortability.getWeeklyGoal()).toBe(6);
    });

    // Malformed JSON shows clean error toast
    const badFile = new File(["{bad json"], "broken.json", {
      type: "application/json",
    });
    await user.upload(fileInput, badFile);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringMatching(/invalid json/i)
      );
    });
  });
});
