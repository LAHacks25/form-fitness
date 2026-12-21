import { useId } from "react";
import {
  AreaChart,
  Area,
  ReferenceLine,
  ResponsiveContainer,
  YAxis,
} from "recharts";

interface GradeSparklineProps {
  /** Array of grade numeric values for the sparkline. 1 = GOOD, 0 = BAD. */
  data: { v: number }[];
}

/**
 * GradeSparkline — minimal borderless Recharts AreaChart of the last 30 form
 * checks with a thin subtle lime stroke.
 */
export function GradeSparkline({ data }: GradeSparklineProps) {
  const rawId = useId();
  const gradientId = `grade-sparkline-${rawId.replace(/:/g, "")}`;

  if (data.length === 0) {
    return (
      <div
        role="img"
        aria-label="Form trend chart: no reps recorded yet"
        className="flex h-16 w-full items-center justify-center rounded-lg bg-muted/40 px-3 text-xs text-muted-foreground"
      >
        Form trend will appear here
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
      className="h-16 w-full"
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={recent}
          margin={{ top: 6, right: 2, left: 2, bottom: 2 }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#B8E600" stopOpacity={0.22} />
              <stop offset="100%" stopColor="#B8E600" stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis domain={[0, 1]} hide />
          <ReferenceLine
            y={0.5}
            stroke="rgba(255, 255, 255, 0.06)"
            strokeDasharray="3 3"
            strokeWidth={1}
          />
          <Area
            type="monotone"
            dataKey="v"
            stroke="#B8E600"
            strokeWidth={1.5}
            fill={`url(#${gradientId})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
