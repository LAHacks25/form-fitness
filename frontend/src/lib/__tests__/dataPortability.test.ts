import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Workout } from "../api";
import { generateLocalCoachReply } from "../api";
import {
  DEFAULT_WEEKLY_GOAL,
  WEEKLY_GOAL_STORAGE_KEY,
  WORKOUT_TEMPLATES,
  computeWeeklyProgress,
  downloadTextFile,
  getWeeklyGoal,
  parseJsonBackup,
  setWeeklyGoal,
  workoutsToCsv,
  workoutsToJsonBackup,
} from "../dataPortability";

const SAMPLE_WORKOUTS: Workout[] = [
  {
    id: "w-1",
    title: "Upper Body Push",
    date: "2026-04-10",
    exercises: [
      { exercise: "Push Up", sets: 4, reps: 12 },
      { exercise: "Shoulder Press", sets: 3, reps: 10 },
    ],
  },
  {
    id: "w-2",
    title: "Lower Body Strength",
    date: "2026-04-12",
    exercises: [{ exercise: "Squat", sets: 4, reps: 15 }],
  },
];

describe("dataPortability", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("workoutsToCsv", () => {
    it("emits only the RFC 4180 header row when given no workouts", () => {
      expect(workoutsToCsv([])).toBe(
        "Date,Title,Exercise,Sets,Reps,Total Volume"
      );
    });

    it("serializes each exercise row with computed total volume", () => {
      const csv = workoutsToCsv(SAMPLE_WORKOUTS);
      const lines = csv.split("\r\n");

      expect(lines).toEqual([
        "Date,Title,Exercise,Sets,Reps,Total Volume",
        "2026-04-10,Upper Body Push,Push Up,4,12,48",
        "2026-04-10,Upper Body Push,Shoulder Press,3,10,30",
        "2026-04-12,Lower Body Strength,Squat,4,15,60",
      ]);
    });

    it("properly escapes commas, double quotes, and newlines per RFC 4180", () => {
      const tricky: Workout[] = [
        {
          id: "w-tricky",
          title: 'Push, Pull & "Core"\nSession',
          date: "2026-04-14",
          exercises: [{ exercise: 'Push "Strict", Up', sets: 3, reps: 10 }],
        },
      ];

      const csv = workoutsToCsv(tricky);
      expect(csv).toBe(
        [
          "Date,Title,Exercise,Sets,Reps,Total Volume",
          '2026-04-14,"Push, Pull & ""Core""\nSession","Push ""Strict"", Up",3,10,30',
        ].join("\r\n")
      );
    });

    it("preserves workouts that have no exercises with zeroed volume", () => {
      const csv = workoutsToCsv([
        { id: "w-empty", title: "Mobility Day", date: "2026-04-15", exercises: [] },
      ]);
      expect(csv).toBe(
        "Date,Title,Exercise,Sets,Reps,Total Volume\r\n2026-04-15,Mobility Day,,0,0,0"
      );
    });
  });

  describe("workoutsToJsonBackup & parseJsonBackup", () => {
    it("creates a versioned JSON backup and round-trips cleanly without IDs", () => {
      const raw = workoutsToJsonBackup(SAMPLE_WORKOUTS, 5);
      const decoded = JSON.parse(raw) as {
        version: number;
        exportedAt: string;
        weeklyGoal: number;
        workouts: Workout[];
      };

      expect(decoded.version).toBe(1);
      expect(Number.isNaN(Date.parse(decoded.exportedAt))).toBe(false);
      expect(decoded.weeklyGoal).toBe(5);
      expect(decoded.workouts).toHaveLength(2);

      const parsed = parseJsonBackup(raw);
      expect(parsed.weeklyGoal).toBe(5);
      expect(parsed.workouts).toEqual([
        {
          title: "Upper Body Push",
          date: "2026-04-10",
          exercises: [
            { exercise: "Push Up", sets: 4, reps: 12 },
            { exercise: "Shoulder Press", sets: 3, reps: 10 },
          ],
        },
        {
          title: "Lower Body Strength",
          date: "2026-04-12",
          exercises: [{ exercise: "Squat", sets: 4, reps: 15 }],
        },
      ]);
      expect("id" in parsed.workouts[0]).toBe(false);
    });

    it("clamps weeklyGoal when exporting out-of-range values", () => {
      const low = JSON.parse(workoutsToJsonBackup([], 0)) as {
        weeklyGoal: number;
      };
      const high = JSON.parse(workoutsToJsonBackup([], 12)) as {
        weeklyGoal: number;
      };
      expect(low.weeklyGoal).toBe(1);
      expect(high.weeklyGoal).toBe(7);
    });

    it("accepts backups without weeklyGoal specified", () => {
      const raw = JSON.stringify({
        version: 1,
        exportedAt: "2026-04-15T12:00:00.000Z",
        workouts: [
          {
            title: "Quick Core",
            date: "2026-04-15",
            exercises: [{ exercise: "Leg Raise", sets: 3, reps: 12 }],
          },
        ],
      });

      const parsed = parseJsonBackup(raw);
      expect(parsed.weeklyGoal).toBeUndefined();
      expect(parsed.workouts).toHaveLength(1);
    });

    it("throws clean error messages on malformed backups", () => {
      expect(() => parseJsonBackup("")).toThrow(/empty/i);
      expect(() => parseJsonBackup("{not-json")).toThrow(/invalid json/i);
      expect(() => parseJsonBackup("[]")).toThrow(/json object/i);
      expect(() =>
        parseJsonBackup(JSON.stringify({ version: 2, workouts: [] }))
      ).toThrow(/unsupported backup version/i);
      expect(() =>
        parseJsonBackup(
          JSON.stringify({ version: 1, weeklyGoal: 9, workouts: [] })
        )
      ).toThrow(/between 1 and 7/i);
      expect(() =>
        parseJsonBackup(JSON.stringify({ version: 1, workouts: "nope" }))
      ).toThrow(/missing workouts list/i);
      expect(() =>
        parseJsonBackup(
          JSON.stringify({
            version: 1,
            workouts: [{ title: "", date: "2026-04-15", exercises: [] }],
          })
        )
      ).toThrow(/workout #1.*title/i);
      expect(() =>
        parseJsonBackup(
          JSON.stringify({
            version: 1,
            workouts: [
              { title: "Bad Date", date: "not-a-date", exercises: [] },
            ],
          })
        )
      ).toThrow(/workout #1.*invalid date/i);
      expect(() =>
        parseJsonBackup(
          JSON.stringify({
            version: 1,
            workouts: [
              {
                title: "Bad Exercise",
                date: "2026-04-15",
                exercises: [{ exercise: "Squat", sets: 0, reps: 12 }],
              },
            ],
          })
        )
      ).toThrow(/sets greater than 0/i);
      expect(() =>
        parseJsonBackup(
          JSON.stringify({
            version: 1,
            workouts: [
              {
                title: "Bad Reps",
                date: "2026-04-15",
                exercises: [{ exercise: "Squat", sets: 3, reps: -5 }],
              },
            ],
          })
        )
      ).toThrow(/reps greater than 0/i);
    });
  });

  describe("downloadTextFile", () => {
    it("creates a Blob object URL, triggers download click, and revokes the URL", () => {
      const createObjectURL = vi.fn().mockReturnValue("blob:mock-url");
      const revokeObjectURL = vi.fn();
      vi.stubGlobal("URL", {
        ...URL,
        createObjectURL,
        revokeObjectURL,
      });

      const clickSpy = vi
        .spyOn(HTMLAnchorElement.prototype, "click")
        .mockImplementation(() => {});

      downloadTextFile("backup.json", '{"version":1}', "application/json");

      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-url");

      vi.unstubAllGlobals();
    });
  });

  describe("weekly goal persistence", () => {
    it("returns default goal (4) when unset or corrupted", () => {
      expect(getWeeklyGoal()).toBe(DEFAULT_WEEKLY_GOAL);

      window.localStorage.setItem(WEEKLY_GOAL_STORAGE_KEY, "invalid");
      expect(getWeeklyGoal()).toBe(DEFAULT_WEEKLY_GOAL);
    });

    it("persists and clamps values to 1..7", () => {
      expect(setWeeklyGoal(5)).toBe(5);
      expect(getWeeklyGoal()).toBe(5);

      expect(setWeeklyGoal(0)).toBe(1);
      expect(getWeeklyGoal()).toBe(1);

      expect(setWeeklyGoal(15)).toBe(7);
      expect(getWeeklyGoal()).toBe(7);

      expect(setWeeklyGoal(3.6)).toBe(4);
      expect(getWeeklyGoal()).toBe(4);
    });
  });

  describe("computeWeeklyProgress", () => {
    it("counts workouts in the rolling 7-day window and caps percent at 100", () => {
      const refDate = new Date(2026, 3, 15, 12, 0, 0); // Apr 15, 2026
      const workouts: Workout[] = [
        { id: "1", title: "Today", date: "2026-04-15", exercises: [] },
        { id: "2", title: "2 days ago", date: "2026-04-13", exercises: [] },
        { id: "3", title: "6 days ago (edge)", date: "2026-04-09", exercises: [] },
        { id: "4", title: "7 days ago (excluded)", date: "2026-04-08", exercises: [] },
        { id: "5", title: "Future (excluded)", date: "2026-04-16", exercises: [] },
      ];

      expect(computeWeeklyProgress(workouts, 4, refDate)).toEqual({
        completedThisWeek: 3,
        goal: 4,
        percent: 75,
      });

      expect(computeWeeklyProgress(workouts, 2, refDate)).toEqual({
        completedThisWeek: 3,
        goal: 2,
        percent: 100,
      });
    });

    it("returns 0 progress when workout list is empty", () => {
      expect(computeWeeklyProgress([], 4)).toEqual({
        completedThisWeek: 0,
        goal: 4,
        percent: 0,
      });
    });
  });

  describe("WORKOUT_TEMPLATES", () => {
    it("provides 4 starter templates with valid exercises", () => {
      expect(WORKOUT_TEMPLATES).toHaveLength(4);
      expect(WORKOUT_TEMPLATES.map((t) => t.title)).toEqual([
        "Upper Body Push",
        "Lower Body Strength",
        "Core & Stability",
        "Full-Body Express",
      ]);
      for (const template of WORKOUT_TEMPLATES) {
        expect(template.exercises.length).toBeGreaterThan(0);
        for (const ex of template.exercises) {
          expect(ex.sets).toBeGreaterThan(0);
          expect(ex.reps).toBeGreaterThan(0);
        }
      }
    });
  });

  describe("Coach Blaze on-device progression & weekly goal context", () => {
    it("incorporates weekly goal progress and progressive overload targets into stats replies", () => {
      const todayIso = new Date().toISOString().split("T")[0];
      const reply = generateLocalCoachReply("How am I doing on my weekly goal?", {
        weeklyGoal: 4,
        workouts: [
          {
            id: "recent-1",
            title: "Upper Push",
            date: todayIso,
            exercises: [{ exercise: "Push Up", sets: 3, reps: 12 }],
          },
        ],
      });

      expect(reply).toContain("1 of 4 sessions this week");
      expect(reply).toContain("Push Up");
      expect(reply).toContain("3×14");
    });

    it("provides personalized next-session overload targets and recovery advice", () => {
      const todayIso = new Date().toISOString().split("T")[0];
      const workouts: Workout[] = [
        {
          id: "recent-1",
          title: "Lower Strength",
          date: todayIso,
          exercises: [{ exercise: "Squat", sets: 4, reps: 15 }],
        },
        {
          id: "recent-2",
          title: "Push",
          date: todayIso,
          exercises: [{ exercise: "Push Up", sets: 3, reps: 10 }],
        },
      ];

      const overloadReply = generateLocalCoachReply(
        "Give me progressive overload targets for my next session",
        { workouts, weeklyGoal: 2 }
      );
      expect(overloadReply).toContain("2 of 2 sessions this week");
      expect(overloadReply).toContain("Squat");
      expect(overloadReply).toContain("5×15");
      expect(overloadReply).toContain("Push Up");
      expect(overloadReply).toContain("3×12");

      const recoveryReply = generateLocalCoachReply(
        "Should I take a recovery day?",
        { workouts, weeklyGoal: 2 }
      );
      expect(recoveryReply).toContain("2 of 2 sessions this week");
      expect(recoveryReply).toMatch(/active recovery/i);
    });
  });
});
