import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ExerciseTabs } from "./ExerciseTabs";

/**
 * ExerciseTabs tests — Phase 5 update (D-02):
 * The /api/send_string POST is REMOVED. ExerciseTabs only calls onExerciseSelect.
 * Exercise name flows into the WS connect message (VideoCard's responsibility).
 */
describe("ExerciseTabs (UI-09)", () => {
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ message: "ok" }),
    });
    global.fetch = mockFetch;
  });

  it("renders all three exercise pills", () => {
    render(<ExerciseTabs onExerciseSelect={() => {}} />);
    expect(screen.getByText(/pushups/i)).toBeTruthy();
    expect(screen.getByText(/leg raises?/i)).toBeTruthy();
    expect(screen.getByText(/shoulder press/i)).toBeTruthy();
  });

  // D-02: ExerciseTabs must NOT POST to /api/send_string
  it("D-02: does NOT POST to /api/send_string when legraise tab selected", async () => {
    render(<ExerciseTabs onExerciseSelect={() => {}} />);
    const legRaiseTab = screen.getByText(/leg raises?/i);
    fireEvent.click(legRaiseTab);

    // Give time for any potential async POST (should NOT happen)
    await new Promise((r) => setTimeout(r, 50));
    expect(mockFetch).not.toHaveBeenCalledWith(
      "/api/send_string",
      expect.anything()
    );
  });

  // D-02: ExerciseTabs must NOT POST to /api/send_string for pushups
  it("D-02: does NOT POST to /api/send_string when pushups tab selected", async () => {
    render(<ExerciseTabs onExerciseSelect={() => {}} />);
    const pushupTab = screen.getByText(/pushups/i);
    fireEvent.click(pushupTab);

    await new Promise((r) => setTimeout(r, 50));
    expect(mockFetch).not.toHaveBeenCalledWith(
      "/api/send_string",
      expect.anything()
    );
  });

  // D-02: ExerciseTabs must NOT POST to /api/send_string for shoulderpress
  it("D-02: does NOT POST to /api/send_string when shoulder press tab selected", async () => {
    render(<ExerciseTabs onExerciseSelect={() => {}} />);
    const shoulderTab = screen.getByText(/shoulder press/i);
    fireEvent.click(shoulderTab);

    await new Promise((r) => setTimeout(r, 50));
    expect(mockFetch).not.toHaveBeenCalledWith(
      "/api/send_string",
      expect.anything()
    );
  });

  it("calls onExerciseSelect callback immediately after tab selection (no POST delay)", async () => {
    const onExerciseSelect = vi.fn();
    render(<ExerciseTabs onExerciseSelect={onExerciseSelect} />);
    const pushupTab = screen.getByText(/pushups/i);
    fireEvent.click(pushupTab);

    await waitFor(() => {
      expect(onExerciseSelect).toHaveBeenCalledWith("pushups");
    });
  });

  it("renders Squats pill and calls onExerciseSelect with 'squats'", async () => {
    const onExerciseSelect = vi.fn();
    render(
      <ExerciseTabs
        selectedExercise="pushups"
        onExerciseSelect={onExerciseSelect}
      />
    );
    const squatsTab = screen.getByText(/squats/i);
    expect(squatsTab).toBeTruthy();
    fireEvent.click(squatsTab);

    await waitFor(() => {
      expect(onExerciseSelect).toHaveBeenCalledWith("squats");
    });
  });
});
