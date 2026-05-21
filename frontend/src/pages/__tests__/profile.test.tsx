/**
 * Profile page — Skeleton-to-Cards loading behavior (UI-12/UI-14, D-13).
 *
 * Asserts that:
 * 1. Skeleton stat cards render while the profile/workouts fetch is pending.
 * 2. After data resolves, stat Cards render with the correct values.
 */
import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Profile from "../profile";

describe("Profile page — Skeleton to Cards loading (D-13, UI-12)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows Skeleton placeholders while fetches are pending", async () => {
    // Never resolves — fetch hangs so isLoading stays true
    global.fetch = vi.fn().mockReturnValue(new Promise(() => {}));

    render(<Profile />);

    // At least one skeleton should render immediately
    const skeletons = document.querySelectorAll("[data-slot='skeleton']");
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("renders stat cards with email and counts after data loads", async () => {
    global.fetch = vi.fn().mockImplementation((url: unknown) => {
      const u = url as string;
      if (u.includes("/api/auth/profile")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ email: "test@example.com" }),
        } as Response);
      }
      if (u.includes("/api/mongoget")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            workouts: [
              {
                id: "1",
                title: "Push Day",
                exercises: [{ exercise: "Push Up", sets: 3, reps: 10 }],
                date: "2026-01-01",
              },
            ],
          }),
        } as Response);
      }
      return Promise.reject(new Error("unexpected fetch: " + u));
    });

    render(<Profile />);

    // Email should appear after profile fetch resolves (appears in avatar header + Account card)
    await waitFor(() => {
      const emailEls = screen.getAllByText("test@example.com");
      expect(emailEls.length).toBeGreaterThan(0);
    });

    // Total workouts count
    expect(screen.getByText("1")).toBeInTheDocument();

    // Total reps: 3 * 10 = 30
    expect(screen.getByText("30")).toBeInTheDocument();
  });
});
