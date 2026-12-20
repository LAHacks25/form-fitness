import { Activity, AlertTriangle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface GradeBadgeProps {
  grade: string;
  /** Optional visual style; "overlay" adds glassmorphic surface for HUD use on video. */
  variant?: "default" | "overlay";
  className?: string;
}

/**
 * Grade color & icon mapping (WCAG 1.4.1 — never rely on color alone):
 *   GOOD → green + CheckCircle2
 *   BAD  → red + AlertTriangle
 *   else → yellow + Activity (READY / neutral fallback)
 */
function getGradeConfig(grade: string, variant: "default" | "overlay") {
  const normalized = grade.trim().toUpperCase();

  if (normalized === "GOOD") {
    return {
      label: grade,
      Icon: CheckCircle2,
      colors:
        variant === "overlay"
          ? "backdrop-blur-md bg-green-950/75 text-green-300 border-green-400/40 shadow-lg"
          : "bg-green-500/15 text-green-400 border-green-500/30",
    };
  }

  if (normalized === "BAD") {
    return {
      label: grade,
      Icon: AlertTriangle,
      colors:
        variant === "overlay"
          ? "backdrop-blur-md bg-red-950/75 text-red-300 border-red-400/40 shadow-lg"
          : "bg-red-500/15 text-red-400 border-red-500/30",
    };
  }

  return {
    label: grade || "READY",
    Icon: Activity,
    colors:
      variant === "overlay"
        ? "backdrop-blur-md bg-yellow-950/70 text-yellow-300 border-yellow-400/35 shadow-lg"
        : "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  };
}

/**
 * GradeBadge — accessible icon + color-coded badge for exercise form grade.
 * GOOD → green, BAD → red, READY/unexpected → yellow (UI-08, WCAG 1.4.1).
 */
export function GradeBadge({
  grade,
  variant = "default",
  className,
}: GradeBadgeProps) {
  const { label, Icon, colors } = getGradeConfig(grade, variant);

  return (
    <span
      role="status"
      aria-label={`Form grade: ${label}`}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wider",
        colors,
        className
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
