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
 * Mechanical stopwatch-style rolling numeric display powered by @number-flow/react
 * in real browsers, with an instant tabular-nums fallback in jsdom tests.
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
 * RepCounter — displays the current rep count in oversized JetBrains Mono
 * tabular telemetry typography with @number-flow/react mechanical digit rolling
 * and a crisp Volt border flash on rep increment (UI-07).
 */
export function RepCounter({ reps }: RepCounterProps) {
  const numberControls = useAnimationControls();
  const flashControls = useAnimationControls();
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
        scale: [1, 1.06, 1],
        transition: { type: "spring", stiffness: 520, damping: 26 },
      });
      void flashControls.start({
        opacity: [0.9, 0],
        transition: { duration: 0.35, ease: "easeOut" },
      });
    }
  }, [reps, numberControls, flashControls, prefersReducedMotion]);

  const useFlow = supportsNumberFlow();

  return (
    <div className="relative inline-flex items-center justify-center px-5 py-2">
      {/* Crisp mechanical Volt border pulse flash on rep increment */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={flashControls}
        className="pointer-events-none absolute inset-0 rounded-sm border border-[#D4FF00] bg-[#D4FF00]/6"
      />

      <motion.span
        animate={numberControls}
        aria-live="polite"
        aria-atomic="true"
        className="relative inline-block select-none font-mono text-7xl font-bold leading-none tracking-tight tabular-nums text-[#F4F4F0]"
      >
        {useFlow ? <NumberFlow value={reps} willChange /> : reps}
      </motion.span>
    </div>
  );
}
