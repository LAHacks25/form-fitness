import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useWorkoutSession, DEFAULT_SESSION } from "./useWorkoutSession";

/**
 * useWorkoutSession tests (P5-RECONNECT-01, D-06)
 *
 * useWorkoutSession is a cumulative-rep & good-rep accumulator + connection-state holder.
 * It does NOT own a WebSocket — VideoCard owns pose capture / WS.
 * It is fed metrics via the onMetrics callback that VideoCard calls.
 */
describe("useWorkoutSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns DEFAULT_SESSION on initial render", () => {
    const { result } = renderHook(() => useWorkoutSession(false, ""));
    expect(result.current.grade).toBe(DEFAULT_SESSION.grade);
    expect(result.current.reps).toBe(DEFAULT_SESSION.reps);
    expect(result.current.goodReps).toBe(DEFAULT_SESSION.goodReps);
    expect(result.current.cumulativeReps).toBe(0);
    expect(result.current.cumulativeGoodReps).toBe(0);
    expect(result.current.accuracy).toBe(0);
    expect(result.current.feedback).toBe("");
    expect(result.current.elapsedSeconds).toBe(0);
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
        feedback: "Great pushup form!",
      });
    });

    expect(result.current.cumulativeReps).toBe(5);
    expect(result.current.cumulativeGoodReps).toBe(4);
    expect(result.current.accuracy).toBe(80);
    expect(result.current.feedback).toBe("Great pushup form!");

    // Now flip active to false
    rerender({ active: false, exerciseName: "pushups" });

    expect(result.current.grade).toBe(DEFAULT_SESSION.grade);
    expect(result.current.reps).toBe(DEFAULT_SESSION.reps);
    expect(result.current.cumulativeReps).toBe(0);
    expect(result.current.cumulativeGoodReps).toBe(0);
    expect(result.current.accuracy).toBe(0);
    expect(result.current.feedback).toBe("");
    expect(result.current.connected).toBe(false);
  });

  // P5-RECONNECT-01 / D-06: cumulative rep & goodRep totals are non-decreasing across reconnects
  it("P5-RECONNECT-01 / D-06: cumulativeReps and cumulativeGoodReps do NOT decrease on WS reconnect", () => {
    const { result } = renderHook(() => useWorkoutSession(true, "pushups"));

    // First connection: server reports 3 reps (2 good)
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
    expect(result.current.cumulativeGoodReps).toBe(2);
    expect(result.current.goodReps).toBe(2);

    // Server reports 5 reps (3 good)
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
    expect(result.current.cumulativeGoodReps).toBe(3);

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
    expect(result.current.cumulativeGoodReps).toBe(3);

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
    // Totals should still be 5 and 3 (not reset to 0)
    expect(result.current.cumulativeReps).toBe(5);
    expect(result.current.cumulativeGoodReps).toBe(3);
    expect(result.current.goodReps).toBe(3);

    // New connection reports 2 more reps (both good)
    act(() => {
      result.current.ingestMetrics({
        grade: "GOOD",
        reps: 2,
        goodReps: 2,
        keypoints: [],
        connected: true,
      });
    });
    // Should be 5 + 2 = 7 reps, 3 + 2 = 5 goodReps, accuracy = round(5/7 * 100) = 71
    expect(result.current.cumulativeReps).toBe(7);
    expect(result.current.cumulativeGoodReps).toBe(5);
    expect(result.current.goodReps).toBe(5);
    expect(result.current.accuracy).toBe(71);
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
    expect(result.current.accuracy).toBe(75);
  });

  it("ticks elapsedSeconds while active and resets via resetSession", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useWorkoutSession(true, "squats"));

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(result.current.elapsedSeconds).toBe(3);

    act(() => {
      result.current.ingestMetrics({
        grade: "GOOD",
        reps: 2,
        goodReps: 2,
        keypoints: [],
        connected: true,
        feedback: "Great squat form!",
      });
    });
    // Ingesting metrics should not wipe elapsedSeconds
    expect(result.current.elapsedSeconds).toBe(3);

    act(() => {
      result.current.resetSession();
    });
    expect(result.current.elapsedSeconds).toBe(0);
    expect(result.current.cumulativeReps).toBe(0);
    expect(result.current.cumulativeGoodReps).toBe(0);
    expect(result.current.feedback).toBe("");
  });

  it("resets session counters when exerciseName switches to a different exercise", () => {
    const { result, rerender } = renderHook(
      ({ active, exerciseName }) => useWorkoutSession(active, exerciseName),
      { initialProps: { active: true, exerciseName: "pushups" } }
    );

    act(() => {
      result.current.ingestMetrics({
        grade: "GOOD",
        reps: 6,
        goodReps: 5,
        keypoints: [],
        connected: true,
        feedback: "Great pushup form!",
      });
    });
    expect(result.current.cumulativeReps).toBe(6);

    // Switch exercise from pushups -> squats
    rerender({ active: true, exerciseName: "squats" });

    expect(result.current.cumulativeReps).toBe(0);
    expect(result.current.cumulativeGoodReps).toBe(0);
    expect(result.current.accuracy).toBe(0);
    expect(result.current.feedback).toBe("");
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
