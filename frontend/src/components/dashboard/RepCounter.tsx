import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";

interface RepCounterProps {
  reps: number;
}

/**
 * RepCounter — displays the current rep count in large tabular display typography.
 * Spring-pulses with an ambient violet glow ring on rep increments (skipping
 * initial mount when count starts at 0).
 */
export function RepCounter({ reps }: RepCounterProps) {
  const numberControls = useAnimationControls();
  const ringControls = useAnimationControls();
  const prefersReducedMotion = useReducedMotion();
  const prevRepsRef = useRef<number>(reps);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    const prev = prevRepsRef.current;
    prevRepsRef.current = reps;

    // Skip bounce animation on initial mount (especially when starting at 0)
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    if (prefersReducedMotion) return;

    if (reps > prev) {
      void numberControls.start({
        scale: [1, 1.18, 1],
        transition: { type: "spring", stiffness: 420, damping: 18 },
      });
      void ringControls.start({
        scale: [0.85, 1.35],
        opacity: [0.55, 0],
        transition: { duration: 0.45, ease: "easeOut" },
      });
    }
  }, [reps, numberControls, ringControls, prefersReducedMotion]);

  return (
    <div className="relative inline-flex items-center justify-center">
      {/* Subtle ambient glow ring on rep increment */}
      <motion.div
        aria-hidden="true"
        initial={{ scale: 0.85, opacity: 0 }}
        animate={ringControls}
        className="pointer-events-none absolute inset-0 -m-3 rounded-full border-2 border-primary/60 bg-primary/10"
      />
      <motion.span
        animate={numberControls}
        aria-live="polite"
        aria-atomic="true"
        className="relative text-7xl font-bold tracking-tight tabular-nums text-foreground inline-block select-none"
      >
        {reps}
      </motion.span>
    </div>
  );
}
