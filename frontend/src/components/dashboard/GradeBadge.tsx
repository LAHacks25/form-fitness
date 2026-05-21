import { cn } from "@/lib/utils";

interface GradeBadgeProps {
  grade: string;
}

/**
 * Grade color mapping (binary vocabulary — resolved OQ-1 / A2):
 *   GOOD → green (status signal — independent of brand --primary)
 *   BAD  → red   (status signal — brighter than muted --accent-red for legibility)
 *   else → yellow (defensive fallback; should not occur in normal backend output)
 *
 * Per UI-08 / UI-SPEC Color: grade semantic tokens, NOT the brand --primary violet.
 */
function getGradeColors(grade: string): string {
  if (grade === "GOOD") {
    return "bg-green-700/20 text-green-400 border-green-700/40";
  }
  if (grade === "BAD") {
    return "bg-red-700/20 text-red-400 border-red-700/40";
  }
  // Defensive yellow fallback for any unexpected grade string
  return "bg-yellow-700/20 text-yellow-400 border-yellow-700/40";
}

/**
 * GradeBadge — color-coded badge for exercise form grade.
 * GOOD → green, BAD → red, unexpected → yellow (UI-08).
 */
export function GradeBadge({ grade }: GradeBadgeProps) {
  const colorClasses = getGradeColors(grade);

  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-lg border px-3 py-1 text-sm font-semibold tracking-wide",
        colorClasses
      )}
    >
      {grade || "—"}
    </span>
  );
}
