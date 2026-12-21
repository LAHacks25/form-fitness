import NumberFlow from "@number-flow/react";
import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * Guard against jsdom (Vitest) where @number-flow/react's Shadow DOM custom
 * element does not expose plain text nodes to Testing Library queries.
 */
function supportsNumberFlow(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof HTMLElement !== "undefined" &&
    typeof navigator !== "undefined" &&
    !navigator.userAgent.toLowerCase().includes("jsdom")
  );
}

interface TelemetryNumberProps {
  value: number;
  suffix?: string;
  className?: string;
}

/**
 * Smooth rolling numeric display powered by @number-flow/react in real
 * browsers, with an instant tabular-nums fallback in jsdom tests.
 */
export function TelemetryNumber({
  value,
  suffix,
  className,
}: TelemetryNumberProps) {
  if (!supportsNumberFlow()) {
    return (
      <span className={cn("font-mono tabular-nums", className)}>
        {value}
        {suffix ?? ""}
      </span>
    );
  }

  return (
    <NumberFlow
      value={value}
      suffix={suffix}
      willChange
      className={cn("font-mono tabular-nums", className)}
    />
  );
}

interface RepCounterProps {
  reps: number;
}

/**
 * RepCounter — calm, high-legibility rep count in JetBrains Mono tabular
 * figures with smooth @number-flow/react transitions (UI-07).
 */
export function RepCounter({ reps }: RepCounterProps) {
  const numberControls = useAnimationControls();
  const prefersReducedMotion = useReducedMotion();
  const prevRepsRef = useRef<number>(reps);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    const prev = prevRepsRef.current;
    prevRepsRef.current = reps;

    // Skip pulse animation on initial mount (especially when starting at 0)
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    if (prefersReducedMotion) return;

    if (reps > prev) {
      void numberControls.start({
        scale: [1, 1.035, 1],
        transition: { type: "spring", stiffness: 420, damping: 28 },
      });
    }
  }, [reps, numberControls, prefersReducedMotion]);

  const useFlow = supportsNumberFlow();

  return (
    <motion.span
      animate={numberControls}
      aria-live="polite"
      aria-atomic="true"
      className="inline-block select-none font-mono text-7xl font-semibold leading-none tracking-tight tabular-nums text-foreground"
    >
      {useFlow ? <NumberFlow value={reps} willChange /> : reps}
    </motion.span>
  );
}
