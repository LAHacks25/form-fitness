import { useEffect, useState } from "react";

export interface ExerciseData {
  grade: string;
  reps: number;
  goodReps: number;
}

const DEFAULT_DATA: ExerciseData = { grade: "", reps: 0, goodReps: 0 };

/**
 * useExerciseStream subscribes to /api/exercise_data_stream via EventSource.
 * Only connects when `active` is true; closes the connection on cleanup or
 * when `active` becomes false.
 *
 * @param active - whether to open the EventSource connection
 * @returns { data: ExerciseData, connected: boolean }
 */
export function useExerciseStream(active: boolean) {
  const [data, setData] = useState<ExerciseData>(DEFAULT_DATA);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!active) {
      setConnected(false);
      return;
    }

    const es = new EventSource("/api/exercise_data_stream");

    es.onopen = () => setConnected(true);

    es.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as ExerciseData;
        setData(parsed);
      } catch (err) {
        console.error("Failed to parse SSE data:", err);
      }
    };

    es.onerror = (err) => {
      console.error("SSE connection error:", err);
      setConnected(false);
      // readyState CLOSED (2) means the browser won't reconnect automatically.
      // The user can re-activate (re-select an exercise) to reconnect.
      if (es.readyState === EventSource.CLOSED) {
        es.close();
      }
    };

    return () => {
      es.close();
      setConnected(false);
    };
  }, [active]);

  return { data, connected };
}
