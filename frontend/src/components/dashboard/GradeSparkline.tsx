import { useId } from "react";
import { AreaChart, Area, ResponsiveContainer, YAxis } from "recharts";
import { Activity } from "lucide-react";

interface GradeSparklineProps {
  /** Array of grade numeric values for the sparkline. 1 = GOOD, 0 = BAD. */
  data: { v: number }[];
}

/**
 * GradeSparkline — smooth Recharts AreaChart of the last 30 form checks.
 * Shows an informative empty state until reps/form checks arrive instead of a
 * permanently pulsing skeleton.
 */
export function GradeSparkline({ data }: GradeSparklineProps) {
  const rawId = useId();
  const gradientId = `grade-sparkline-${rawId.replace(/:/g, "")}`;

  if (data.length === 0) {
    return (
      <div
        role="img"
        aria-label="Form trend chart: no reps recorded yet"
        className="flex h-16 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 px-3 text-xs text-muted-foreground"
      >
        <Activity className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
        <span>Complete reps to see form trend</span>
      </div>
    );
  }

  const recent = data.slice(-30);
  const goodCount = recent.filter((d) => d.v >= 0.5).length;
  const pct = Math.round((goodCount / recent.length) * 100);

  return (
    <div
      role="img"
      aria-label={`Form history sparkline: ${goodCount} of ${recent.length} recent form checks good (${pct}%)`}
      className="h-16 w-full rounded-xl bg-muted/20 px-1 pt-1"
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={recent} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity={0.55} />
              <stop offset="55%" stopColor="var(--primary)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <YAxis domain={[0, 1]} hide />
          <Area
            type="monotone"
            dataKey="v"
            stroke="#10b981"
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
