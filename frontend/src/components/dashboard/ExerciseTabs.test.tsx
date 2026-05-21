import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ExerciseTabs } from "./ExerciseTabs";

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

  it("fires POST /api/send_string with message 'legraise' when legraise tab selected", async () => {
    render(<ExerciseTabs onExerciseSelect={() => {}} />);
    const legRaiseTab = screen.getByText(/leg raises?/i);
    fireEvent.click(legRaiseTab);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/send_string",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ message: "legraise" }),
        })
      );
    });
  });

  it("fires POST /api/send_string with message 'pushups' when pushups tab selected", async () => {
    render(<ExerciseTabs onExerciseSelect={() => {}} />);
    const pushupTab = screen.getByText(/pushups/i);
    fireEvent.click(pushupTab);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/send_string",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ message: "pushups" }),
        })
      );
    });
  });

  it("fires POST /api/send_string with message 'shoulderpress' when shoulder press tab selected", async () => {
    render(<ExerciseTabs onExerciseSelect={() => {}} />);
    const shoulderTab = screen.getByText(/shoulder press/i);
    fireEvent.click(shoulderTab);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/send_string",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ message: "shoulderpress" }),
        })
      );
    });
  });

  it("calls onExerciseSelect callback after tab selection", async () => {
    const onExerciseSelect = vi.fn();
    render(<ExerciseTabs onExerciseSelect={onExerciseSelect} />);
    const pushupTab = screen.getByText(/pushups/i);
    fireEvent.click(pushupTab);

    await waitFor(() => {
      expect(onExerciseSelect).toHaveBeenCalledWith("pushups");
    });
  });
});
