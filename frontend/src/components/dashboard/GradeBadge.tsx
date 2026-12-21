import { Activity, AlertTriangle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface GradeBadgeProps {
  grade: string;
  /** Optional visual style; "overlay" uses high-contrast matte carbon surface for video HUD use. */
  variant?: "default" | "overlay";
  className?: string;
}

/**
 * Grade color & icon mapping (WCAG 1.4.1 — never rely on color alone):
 *   GOOD → Volt Acid Lime (#D4FF00) + CheckCircle2 (with semantic green token)
 *   BAD  → Signal Vermilion (#FF453A) + AlertTriangle (with semantic red token)
 *   else → Neutral Carbon/Steel + Activity (READY / neutral fallback, semantic yellow token)
 */
function getGradeConfig(grade: string, variant: "default" | "overlay") {
  const normalized = grade.trim().toUpperCase();

  if (normalized === "GOOD") {
    return {
      label: grade,
      Icon: CheckCircle2,
      colors:
        variant === "overlay"
          ? "border-[#D4FF00]/75 bg-[#0A0A0B]/92 text-[#D4FF00] accent-green-400"
          : "border-[#D4FF00]/55 bg-[#D4FF00]/12 text-[#D4FF00] accent-green-400",
    };
  }

  if (normalized === "BAD") {
    return {
      label: grade,
      Icon: AlertTriangle,
      colors:
        variant === "overlay"
          ? "border-[#FF453A]/80 bg-[#0A0A0B]/92 text-[#FF453A] accent-red-400"
          : "border-[#FF453A]/55 bg-[#FF453A]/12 text-[#FF453A] accent-red-400",
    };
  }

  return {
    label: grade || "READY",
    Icon: Activity,
    colors:
      variant === "overlay"
        ? "border-[#242428] bg-[#0A0A0B]/92 text-[#F4F4F0]/80 accent-yellow-400"
        : "border-[#242428] bg-[#18181B] text-[#8A8A93] accent-yellow-400",
  };
}

/**
 * GradeBadge — crisp square-bevel monospace telemetry badge with WCAG 1.4.1 icons (UI-08).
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
        "inline-flex items-center justify-center gap-1.5 rounded-sm border px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-widest",
        colors,
        className
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
