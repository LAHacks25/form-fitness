import { Activity, AlertTriangle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface GradeBadgeProps {
  grade: string;
  /** Optional visual style; "overlay" uses a quiet translucent surface over live video. */
  variant?: "default" | "overlay";
  className?: string;
}

/**
 * Grade color & icon mapping (WCAG 1.4.1 — never rely on color alone):
 *   GOOD → Soft emerald/lime + CheckCircle2 (with semantic green class)
 *   BAD  → Soft coral red + AlertTriangle (with semantic red class)
 *   else → Quiet neutral surface + Activity (READY / neutral fallback, semantic yellow class)
 */
function getGradeConfig(grade: string, variant: "default" | "overlay") {
  const normalized = grade.trim().toUpperCase();

  if (normalized === "GOOD") {
    return {
      label: grade,
      sentenceCase: true,
      Icon: CheckCircle2,
      colors:
        variant === "overlay"
          ? "border-green-500/25 bg-[#0B0B0C]/70 text-emerald-400 backdrop-blur-md"
          : "border-green-500/20 bg-green-500/10 text-emerald-400",
    };
  }

  if (normalized === "BAD") {
    return {
      label: "Check Form",
      sentenceCase: false,
      Icon: AlertTriangle,
      colors:
        variant === "overlay"
          ? "border-red-500/25 bg-[#0B0B0C]/70 text-red-400 backdrop-blur-md"
          : "border-red-500/20 bg-red-500/10 text-red-400",
    };
  }

  return {
    label: normalized === "READY" || !grade.trim() ? "Ready" : grade,
    sentenceCase: false,
    Icon: Activity,
    colors:
      variant === "overlay"
        ? "border-white/10 bg-[#0B0B0C]/65 text-foreground/85 backdrop-blur-md accent-yellow-400"
        : "border-border bg-muted/60 text-muted-foreground accent-yellow-400",
  };
}

/**
 * GradeBadge — soft minimal badge with WCAG 1.4.1 status icons (UI-08).
 */
export function GradeBadge({
  grade,
  variant = "default",
  className,
}: GradeBadgeProps) {
  const { label, sentenceCase, Icon, colors } = getGradeConfig(grade, variant);

  return (
    <span
      role="status"
      aria-label={`Form grade: ${label}`}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium",
        colors,
        className
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span
        className={cn(
          sentenceCase && "inline-block lowercase first-letter:uppercase"
        )}
      >
        {label}
      </span>
    </span>
  );
}
