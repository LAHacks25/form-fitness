import { useState, useRef, useCallback, useEffect } from "react";

/**
 * useWorkoutSession — cumulative-rep accumulator + connection-state holder.
 *
 * LOCKED DIVISION OF RESPONSIBILITY (resolves Open Question 3):
 *   - VideoCard is the SINGLE WebSocket owner. It opens /api/pose and drives the
 *     camera capture loop. It emits per-frame metrics via its onMetrics callback.
 *   - useWorkoutSession is NOT a second WS owner. It does NOT open a WebSocket.
 *     It is the cumulative-rep accumulator fed by VideoCard's onMetrics callback.
 *
 * D-06 cumulative rep delta math:
 *   The server resets its rep counter to 0 on each new WS connection. The client
 *   must preserve the running total across reconnects. Strategy:
 *     - cumulativeRepsRef tracks the client-owned total (never resets while active).
 *     - On each ingestMetrics call with connected=true, the hook uses the incoming
 *       reps value as the current-connection count. The delta = max(0, reps - prevReps)
 *       is added to cumulativeReps. prevReps resets to 0 when connected transitions
 *       from false to true (new connection boundary).
 *
 * @param active - whether a session is active (if false, resets to DEFAULT_SESSION)
 * @param _exerciseName - exercise name (informational; WS connect is owned by VideoCard)
 */

export interface WorkoutSession {
  grade: string;
  reps: number;
  goodReps: number;
  keypoints: number[][];
  connected: boolean;
  cumulativeReps: number;
  /** Call this with each metrics update from VideoCard's onMetrics callback. */
  ingestMetrics: (update: MetricsUpdate) => void;
}

export interface MetricsUpdate {
  grade: string;
  reps: number;
  goodReps: number;
  keypoints: number[][];
  connected: boolean;
}

export const DEFAULT_SESSION: Omit<WorkoutSession, "ingestMetrics"> = {
  grade: "",
  reps: 0,
  goodReps: 0,
  keypoints: [],
  connected: false,
  cumulativeReps: 0,
};

type SessionState = Omit<WorkoutSession, "ingestMetrics">;

export function useWorkoutSession(
  active: boolean,
  _exerciseName: string
): WorkoutSession {
  const [session, setSession] = useState<SessionState>({ ...DEFAULT_SESSION });

  // D-06: refs that persist across renders without triggering re-renders
  const cumulativeRepsRef = useRef(0);
  const prevConnectionRepsRef = useRef(0); // server reps at last update (for delta calc)
  const wasConnectedRef = useRef(false);

  // Reset to DEFAULT_SESSION when active flips to false
  useEffect(() => {
    if (!active) {
      cumulativeRepsRef.current = 0;
      prevConnectionRepsRef.current = 0;
      wasConnectedRef.current = false;
      setSession({ ...DEFAULT_SESSION });
    }
  }, [active]);

  const ingestMetrics = useCallback(
    (update: MetricsUpdate) => {
      if (!active) return;

      // Detect connection boundary: if previously disconnected and now connected,
      // reset the per-connection rep counter (server has reset its count).
      if (!wasConnectedRef.current && update.connected) {
        prevConnectionRepsRef.current = 0;
      }
      wasConnectedRef.current = update.connected;

      if (update.connected) {
        // D-06: accumulate server deltas into client-owned cumulative total
        const delta = Math.max(0, update.reps - prevConnectionRepsRef.current);
        cumulativeRepsRef.current += delta;
        prevConnectionRepsRef.current = update.reps;
      }

      setSession({
        grade: update.grade,
        reps: update.reps,
        goodReps: update.goodReps,
        keypoints: update.keypoints,
        connected: update.connected,
        cumulativeReps: cumulativeRepsRef.current,
      });
    },
    [active]
  );

  return {
    ...session,
    ingestMetrics,
  };
}
