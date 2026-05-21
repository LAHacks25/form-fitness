import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { VideoCard } from "./VideoCard";

// Mock sonner toast
vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
  },
  Toaster: () => null,
}));

describe("VideoCard (D-11/D-12, UI-14)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ message: "ok" }),
    });
  });

  it("renders idle state with 'Start Camera' button initially (D-11)", () => {
    render(<VideoCard active={false} grade="" />);
    expect(screen.getByRole("button", { name: /start camera/i })).toBeTruthy();
  });

  it("renders empty-state copy when idle", () => {
    render(<VideoCard active={false} grade="" />);
    expect(screen.getByText(/pick an exercise/i)).toBeTruthy();
  });

  it("shows the MJPEG img when active=true and user clicks Start Camera", () => {
    const { container } = render(<VideoCard active={true} grade="" />);
    const startButton = screen.getByRole("button", { name: /start camera/i });
    fireEvent.click(startButton);
    // After clicking start, an img should appear
    const img = container.querySelector("img");
    expect(img).not.toBeNull();
    expect(img!.src).toContain("/api/video_feed");
  });

  it("transitions to error state on img onError event (Pitfall 5)", async () => {
    const { container } = render(<VideoCard active={true} grade="" />);
    const startButton = screen.getByRole("button", { name: /start camera/i });
    fireEvent.click(startButton);

    const img = container.querySelector("img");
    expect(img).not.toBeNull();

    // Fire the error event on the img element
    fireEvent.error(img!);

    await waitFor(() => {
      expect(screen.getByText(/retry/i)).toBeTruthy();
    });
  });

  it("shows error copy in error state (D-12)", async () => {
    const { container } = render(<VideoCard active={true} grade="" />);
    fireEvent.click(screen.getByRole("button", { name: /start camera/i }));
    const img = container.querySelector("img");
    fireEvent.error(img!);

    await waitFor(() => {
      expect(screen.getByText(/camera unavailable/i)).toBeTruthy();
    });
  });

  it("fires sonner toast.error on img onError event (D-12)", async () => {
    const { toast } = await import("sonner");
    const { container } = render(<VideoCard active={true} grade="" />);
    fireEvent.click(screen.getByRole("button", { name: /start camera/i }));
    const img = container.querySelector("img");
    fireEvent.error(img!);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringMatching(/camera feed/i)
      );
    });
  });

  it("Retry button resets the video src with a cache-busting param", async () => {
    const { container } = render(<VideoCard active={true} grade="" />);
    fireEvent.click(screen.getByRole("button", { name: /start camera/i }));
    const img = container.querySelector("img") as HTMLImageElement;
    const originalSrc = img.src;

    // Trigger error
    fireEvent.error(img);

    await waitFor(() => {
      expect(screen.getByText(/retry/i)).toBeTruthy();
    });

    // Click Retry
    fireEvent.click(screen.getByText(/retry/i));

    // After retry, img src should be different (cache-busting)
    await waitFor(() => {
      const newImg = container.querySelector("img") as HTMLImageElement;
      if (newImg) {
        expect(newImg.src).not.toBe(originalSrc);
      }
    });
  });

  it("card body does NOT have backdrop-blur (only the overlay badge does, UI-16)", () => {
    const { container } = render(<VideoCard active={false} grade="" />);
    const card = container.firstElementChild as HTMLElement;
    // The top-level card should NOT have backdrop-blur
    expect(card.className).not.toMatch(/backdrop-blur/);
  });
});
