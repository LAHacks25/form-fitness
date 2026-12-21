import { useId } from "react";
import {
  AreaChart,
  Area,
  ReferenceLine,
  ResponsiveContainer,
  YAxis,
} from "recharts";
import { Activity } from "lucide-react";

interface GradeSparklineProps {
  /** Array of grade numeric values for the sparkline. 1 = GOOD, 0 = BAD. */
  data: { v: number }[];
}

/**
 * GradeSparkline — precision Recharts AreaChart of the last 30 form checks
 * rendered in Volt Acid Lime (#D4FF00) on matte carbon (#0A0A0B).
 */
export function GradeSparkline({ data }: GradeSparklineProps) {
  const rawId = useId();
  const gradientId = `grade-sparkline-${rawId.replace(/:/g, "")}`;

  if (data.length === 0) {
    return (
      <div
        role="img"
        aria-label="Form trend chart: no reps recorded yet"
        className="flex h-16 w-full items-center justify-center gap-2 rounded-sm border border-dashed border-[#242428] bg-[#0A0A0B] px-3 font-mono text-[10px] uppercase tracking-wider text-[#8A8A93]"
      >
        <Activity className="h-3.5 w-3.5 shrink-0 text-[#8A8A93]" aria-hidden="true" />
        <span>COMPLETE REPS FOR FORM TELEMETRY</span>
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
      className="h-16 w-full rounded-sm border border-[#242428] bg-[#0A0A0B] px-1.5 py-1"
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={recent} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D4FF00" stopOpacity={0.38} />
              <stop offset="100%" stopColor="#D4FF00" stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis domain={[0, 1]} hide />
          <ReferenceLine
            y={0.5}
            stroke="#242428"
            strokeDasharray="2 3"
            strokeWidth={1}
          />
          <ReferenceLine y={0} stroke="#242428" strokeWidth={1} />
          <Area
            type="monotone"
            dataKey="v"
            stroke="#D4FF00"
            strokeWidth={1.75}
            fill={`url(#${gradientId})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
