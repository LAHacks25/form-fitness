import { useState, useRef, useCallback, useEffect } from "react";

/**
 * useWorkoutSession — cumulative-rep & good-rep accumulator, form feedback,
 * accuracy calculator, and session timer.
 *
 * LOCKED DIVISION OF RESPONSIBILITY (resolves Open Question 3):
 *   - VideoCard is the SINGLE pose/WebSocket owner. It runs MediaPipe locally or
 *     opens /api/pose and emits per-frame metrics via its onMetrics callback.
 *   - useWorkoutSession is NOT a second WS owner. It does NOT open a WebSocket.
 *     It is the cumulative-rep accumulator fed by VideoCard's onMetrics callback.
 *
 * D-06 cumulative rep delta math:
 *   The server (or local evaluator on restart) resets its rep counter to 0 on each
 *   new connection. The client preserves the running total of both `reps` and
 *   `goodReps` across reconnects:
 *     - cumulativeRepsRef & cumulativeGoodRepsRef track client-owned totals.
 *     - On each ingestMetrics call with connected=true, deltas
 *       `max(0, reps - prevReps)` and `max(0, goodReps - prevGoodReps)` are added.
 *     - prevReps and prevGoodReps reset to 0 when connected transitions false -> true.
 *
 * @param active - whether a session is active (if false, resets to DEFAULT_SESSION)
 * @param exerciseName - active exercise id/name (changing between non-empty exercises resets counters)
 * @param connected - optional external connection state signal
 */

export interface WorkoutSession {
  grade: string;
  reps: number;
  goodReps: number;
  keypoints: number[][];
  connected: boolean;
  cumulativeReps: number;
  cumulativeGoodReps: number;
  accuracy: number;
  feedback: string;
  elapsedSeconds: number;
  /** Call this with each metrics update from VideoCard's onMetrics callback. */
  ingestMetrics: (update: MetricsUpdate) => void;
  /** Manually reset all session counters, feedback, and timer back to zero. */
  resetSession: () => void;
}

export interface MetricsUpdate {
  grade: string;
  reps: number;
  goodReps: number;
  keypoints: number[][];
  connected: boolean;
  feedback?: string;
}

type SessionState = Omit<WorkoutSession, "ingestMetrics" | "resetSession">;

export const DEFAULT_SESSION: SessionState = {
  grade: "",
  reps: 0,
  goodReps: 0,
  keypoints: [],
  connected: false,
  cumulativeReps: 0,
  cumulativeGoodReps: 0,
  accuracy: 0,
  feedback: "",
  elapsedSeconds: 0,
};

export function useWorkoutSession(
  active: boolean,
  exerciseName: string,
  connected?: boolean
): WorkoutSession {
  const [session, setSession] = useState<SessionState>({ ...DEFAULT_SESSION });

  // D-06: refs that persist across renders without triggering re-renders
  const cumulativeRepsRef = useRef(0);
  const cumulativeGoodRepsRef = useRef(0);
  const prevConnectionRepsRef = useRef(0);
  const prevConnectionGoodRepsRef = useRef(0);
  const wasConnectedRef = useRef(false);
  const prevExerciseRef = useRef(exerciseName);

  const resetSession = useCallback(() => {
    cumulativeRepsRef.current = 0;
    cumulativeGoodRepsRef.current = 0;
    prevConnectionRepsRef.current = 0;
    prevConnectionGoodRepsRef.current = 0;
    wasConnectedRef.current = false;
    setSession({ ...DEFAULT_SESSION });
  }, []);

  // Reset to DEFAULT_SESSION when active flips to false
  useEffect(() => {
    if (!active) {
      resetSession();
    }
  }, [active, resetSession]);

  // Reset counters when switching from one non-empty exercise to another
  useEffect(() => {
    const prev = prevExerciseRef.current;
    prevExerciseRef.current = exerciseName;
    if (prev && exerciseName && prev !== exerciseName) {
      resetSession();
    }
  }, [exerciseName, resetSession]);

  // Reflect optional external `connected` prop transitions
  useEffect(() => {
    if (connected === undefined) return;
    if (!connected && wasConnectedRef.current) {
      wasConnectedRef.current = false;
    } else if (connected && !wasConnectedRef.current) {
      prevConnectionRepsRef.current = 0;
      prevConnectionGoodRepsRef.current = 0;
      wasConnectedRef.current = true;
    }
    setSession((prev) =>
      prev.connected === connected ? prev : { ...prev, connected }
    );
  }, [connected]);

  // Session elapsed timer ticking once per second while active
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      setSession((prev) => ({
        ...prev,
        elapsedSeconds: prev.elapsedSeconds + 1,
      }));
    }, 1000);
    return () => clearInterval(timer);
  }, [active]);

  const ingestMetrics = useCallback(
    (update: MetricsUpdate) => {
      if (!active) return;

      // Detect connection boundary: if previously disconnected and now connected,
      // reset the per-connection rep counters (server/engine has reset its count).
      if (!wasConnectedRef.current && update.connected) {
        prevConnectionRepsRef.current = 0;
        prevConnectionGoodRepsRef.current = 0;
      }
      wasConnectedRef.current = update.connected;

      if (update.connected) {
        // D-06: accumulate deltas into client-owned cumulative totals
        const repDelta = Math.max(0, update.reps - prevConnectionRepsRef.current);
        cumulativeRepsRef.current += repDelta;
        prevConnectionRepsRef.current = update.reps;

        const goodDelta = Math.max(
          0,
          update.goodReps - prevConnectionGoodRepsRef.current
        );
        cumulativeGoodRepsRef.current = Math.min(
          cumulativeRepsRef.current,
          cumulativeGoodRepsRef.current + goodDelta
        );
        prevConnectionGoodRepsRef.current = update.goodReps;
      }

      const totalReps = cumulativeRepsRef.current;
      const totalGoodReps = cumulativeGoodRepsRef.current;
      const accuracy =
        totalReps > 0
          ? Math.min(100, Math.max(0, Math.round((totalGoodReps / totalReps) * 100)))
          : 0;

      setSession((prev) => ({
        ...prev,
        grade: update.grade,
        reps: update.reps,
        goodReps: totalGoodReps,
        keypoints: update.keypoints,
        connected: update.connected,
        cumulativeReps: totalReps,
        cumulativeGoodReps: totalGoodReps,
        accuracy,
        feedback: update.feedback ?? prev.feedback,
      }));
    },
    [active]
  );

  return {
    ...session,
    ingestMetrics,
    resetSession,
  };
}
