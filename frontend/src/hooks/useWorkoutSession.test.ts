import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { useWorkoutSession, DEFAULT_SESSION } from "./useWorkoutSession";

/**
 * useWorkoutSession tests (P5-RECONNECT-01, D-06)
 *
 * useWorkoutSession is a cumulative-rep accumulator + connection-state holder.
 * It does NOT own a WebSocket — VideoCard owns the WS.
 * It is fed metrics via the onMetrics callback that VideoCard calls.
 *
 * The hook exposes: { grade, reps, goodReps, keypoints, connected, cumulativeReps }
 * and an ingestMetrics function that VideoCard's onMetrics wires to.
 */
describe("useWorkoutSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns DEFAULT_SESSION on initial render", () => {
    const { result } = renderHook(() => useWorkoutSession(false, ""));
    expect(result.current.grade).toBe(DEFAULT_SESSION.grade);
    expect(result.current.reps).toBe(DEFAULT_SESSION.reps);
    expect(result.current.goodReps).toBe(DEFAULT_SESSION.goodReps);
    expect(result.current.cumulativeReps).toBe(0);
    expect(result.current.connected).toBe(false);
  });

  it("resets to DEFAULT_SESSION when active flips to false", () => {
    const { result, rerender } = renderHook(
      ({ active, exerciseName }) => useWorkoutSession(active, exerciseName),
      { initialProps: { active: true, exerciseName: "pushups" } }
    );

    // Ingest some metrics
    act(() => {
      result.current.ingestMetrics({
        grade: "GOOD",
        reps: 5,
        goodReps: 4,
        keypoints: [],
        connected: true,
      });
    });

    expect(result.current.cumulativeReps).toBe(5);

    // Now flip active to false
    rerender({ active: false, exerciseName: "pushups" });

    expect(result.current.grade).toBe(DEFAULT_SESSION.grade);
    expect(result.current.reps).toBe(DEFAULT_SESSION.reps);
    expect(result.current.cumulativeReps).toBe(0);
    expect(result.current.connected).toBe(false);
  });

  // P5-RECONNECT-01 / D-06: cumulative rep total is non-decreasing across reconnects
  it("P5-RECONNECT-01 / D-06: cumulativeReps does NOT decrease on WS reconnect (server reps reset to 0)", () => {
    const { result } = renderHook(() => useWorkoutSession(true, "pushups"));

    // First connection: server reports 3 reps
    act(() => {
      result.current.ingestMetrics({
        grade: "GOOD",
        reps: 3,
        goodReps: 2,
        keypoints: [],
        connected: true,
      });
    });
    expect(result.current.cumulativeReps).toBe(3);

    // Server reports 5 reps (2 more)
    act(() => {
      result.current.ingestMetrics({
        grade: "BAD",
        reps: 5,
        goodReps: 3,
        keypoints: [],
        connected: true,
      });
    });
    expect(result.current.cumulativeReps).toBe(5);

    // Connection drops
    act(() => {
      result.current.ingestMetrics({
        grade: "BAD",
        reps: 5,
        goodReps: 3,
        keypoints: [],
        connected: false,
      });
    });
    expect(result.current.cumulativeReps).toBe(5); // should NOT reset

    // New connection: server starts from 0 again
    act(() => {
      result.current.ingestMetrics({
        grade: "GOOD",
        reps: 0,
        goodReps: 0,
        keypoints: [],
        connected: true,
      });
    });
    // cumulativeReps should still be 5 (not reset to 0)
    expect(result.current.cumulativeReps).toBe(5);

    // New connection reports 2 more reps
    act(() => {
      result.current.ingestMetrics({
        grade: "GOOD",
        reps: 2,
        goodReps: 2,
        keypoints: [],
        connected: true,
      });
    });
    // Should be 5 + 2 = 7
    expect(result.current.cumulativeReps).toBe(7);
  });

  it("tracks latest grade and reps from most recent metrics update", () => {
    const { result } = renderHook(() => useWorkoutSession(true, "pushups"));

    act(() => {
      result.current.ingestMetrics({
        grade: "GOOD",
        reps: 4,
        goodReps: 3,
        keypoints: [[0, 0, 0.9]],
        connected: true,
      });
    });

    expect(result.current.grade).toBe("GOOD");
    expect(result.current.reps).toBe(4);
    expect(result.current.goodReps).toBe(3);
    expect(result.current.connected).toBe(true);
    expect(result.current.keypoints).toEqual([[0, 0, 0.9]]);
  });

  it("does NOT construct a WebSocket internally — hook only ingests metrics", () => {
    const wsSpy = vi.fn();
    vi.stubGlobal("WebSocket", wsSpy);

    renderHook(() => useWorkoutSession(true, "pushups"));

    // The hook should NOT have created a WebSocket
    expect(wsSpy).not.toHaveBeenCalled();

    vi.unstubAllGlobals();
  });
});
