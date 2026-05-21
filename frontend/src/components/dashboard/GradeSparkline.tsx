import { LineChart, Line, ResponsiveContainer } from "recharts";
import { Skeleton } from "@/components/ui/skeleton";

interface GradeSparklineProps {
  /** Array of grade numeric values for the sparkline. 1 = GOOD, 0 = BAD. */
  data: { v: number }[];
}

/**
 * GradeSparkline — axis-free recharts sparkline of recent grade values.
 * Renders a shadcn Skeleton while no data is available (D-13).
 *
 * Uses raw recharts LineChart with hidden axes/grid/tooltip (UI-08).
 * stroke="var(--primary)" (violet brand accent).
 */
export function GradeSparkline({ data }: GradeSparklineProps) {
  if (data.length === 0) {
    return <Skeleton className="h-12 w-full rounded-md" />;
  }

  return (
    <ResponsiveContainer width="100%" height={48}>
      <LineChart data={data}>
        <Line
          type="monotone"
          dataKey="v"
          stroke="var(--primary)"
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
