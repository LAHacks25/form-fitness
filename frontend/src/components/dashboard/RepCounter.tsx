import { motion, useAnimationControls } from "framer-motion";
import { useEffect } from "react";

interface RepCounterProps {
  reps: number;
}

/**
 * RepCounter — displays the current rep count in a large display type.
 * Spring-pulses on each new rep via framer-motion (stiffness 400, UI-07).
 */
export function RepCounter({ reps }: RepCounterProps) {
  const controls = useAnimationControls();

  useEffect(() => {
    controls.start({
      scale: [1, 1.18, 1],
      transition: { type: "spring", stiffness: 400, damping: 18 },
    });
  }, [reps, controls]);

  return (
    <motion.span
      animate={controls}
      className="text-7xl font-black tabular-nums text-foreground inline-block"
    >
      {reps}
    </motion.span>
  );
}
