import { useState, useEffect, useMemo, useRef, type FormEvent } from "react";
import NumberFlow from "@number-flow/react";
import { toast } from "sonner";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Dumbbell,
  Flame,
  TrendingUp,
  Zap,
  Trophy,
  Mail,
  Pencil,
  Check,
  X,
  Cloud,
  Laptop,
  Calendar,
  AlertCircle,
  RotateCcw,
  Loader2,
  BarChart3,
  PieChart as PieChartIcon,
} from "lucide-react";

import { api, type Workout } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const CORE_EXERCISES = [
  "Push Up",
  "Leg Raise",
  "Shoulder Press",
  "Squat",
] as const;

const TELEMETRY_PALETTE = ["#D4FF00", "#F4F4F0", "#8A8A93", "#38BDF8"] as const;

const EXERCISE_COLORS: Record<string, string> = {
  "Push Up": TELEMETRY_PALETTE[0],
  "Leg Raise": TELEMETRY_PALETTE[1],
  "Shoulder Press": TELEMETRY_PALETTE[2],
  Squat: TELEMETRY_PALETTE[3],
};

const IS_JSDOM =
  typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent);

function AnimatedCounter({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  if (IS_JSDOM) {
    return <span className={className}>{value.toLocaleString()}</span>;
  }
  return <NumberFlow value={value} className={className} />;
}

function normalizeExerciseName(name: string): string {
  const lower = name.trim().toLowerCase();
  if (lower.includes("push")) return "Push Up";
  if (lower.includes("leg")) return "Leg Raise";
  if (lower.includes("shoulder") || lower.includes("press")) {
    return "Shoulder Press";
  }
  if (lower.includes("squat")) return "Squat";
  return name.trim();
}

function parseLocalDate(dateStr: string): Date | null {
  if (!dateStr) return null;
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return new Date(Number(y), Number(m) - 1, Number(d));
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatShortDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  if (!d) return dateStr || "—";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatFullDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  if (!d) return dateStr || "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getWorkoutTotalReps(w: Workout): number {
  return w.exercises.reduce(
    (sum, ex) => sum + (Number(ex.sets) || 0) * (Number(ex.reps) || 0),
    0
  );
}

function computeStreaks(workouts: Workout[]): {
  activeStreak: number;
  longestStreak: number;
} {
  const daySet = new Set<string>();
  for (const w of workouts) {
    const d = parseLocalDate(w.date);
    if (d) daySet.add(toDayKey(d));
  }

  if (daySet.size === 0) {
    return { activeStreak: 0, longestStreak: 0 };
  }

  // Compute longest streak across all unique active days
  const sortedDays = Array.from(daySet).sort();
  let longest = 1;
  let running = 1;
  for (let i = 1; i < sortedDays.length; i++) {
    const prev = parseLocalDate(sortedDays[i - 1]);
    const curr = parseLocalDate(sortedDays[i]);
    if (prev && curr) {
      const diffDays = Math.round(
        (curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (diffDays === 1) {
        running += 1;
        longest = Math.max(longest, running);
      } else if (diffDays > 1) {
        running = 1;
      }
    }
  }

  // Active streak: counts consecutive days ending today or yesterday
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  let cursor: Date | null = null;
  if (daySet.has(toDayKey(today))) {
    cursor = new Date(today);
  } else if (daySet.has(toDayKey(yesterday))) {
    cursor = new Date(yesterday);
  }

  let active = 0;
  while (cursor && daySet.has(toDayKey(cursor))) {
    active += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return { activeStreak: active, longestStreak: longest };
}

function getInitials(name: string, email: string): string {
  const source = name.trim() || email.trim();
  if (!source) return "FF";
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function Profile() {
  const auth = useAuth();

  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Inline display name edit state
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [isSavingName, setIsSavingName] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const loadData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [profileData, workoutsData] = await Promise.all([
        api.auth.getProfile(),
        api.workouts.list(),
      ]);

      const resolvedEmail = profileData?.email ?? auth?.user?.email ?? "";
      const fallbackName = resolvedEmail
        ? resolvedEmail.split("@")[0]
        : "Athlete";
      const resolvedName =
        profileData?.username?.trim() ||
        auth?.user?.username?.trim() ||
        fallbackName;

      setEmail(resolvedEmail);
      setUsername(resolvedName);
      setWorkouts(Array.isArray(workoutsData) ? workoutsData : []);
    } catch (err) {
      console.error("Error loading profile data:", err);
      setLoadError("We couldn't load your profile and analytics right now.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const analytics = useMemo(() => {
    const totalWorkouts = workouts.length;
    let totalReps = 0;
    const exerciseTotals: Record<string, number> = {};
    const personalBests: Record<string, { reps: number; date: string }> = {};

    for (const w of workouts) {
      const sessionByEx: Record<string, number> = {};
      for (const ex of w.exercises) {
        const vol = (Number(ex.sets) || 0) * (Number(ex.reps) || 0);
        const norm = normalizeExerciseName(ex.exercise);
        totalReps += vol;
        exerciseTotals[norm] = (exerciseTotals[norm] || 0) + vol;
        sessionByEx[norm] = (sessionByEx[norm] || 0) + vol;
      }

      for (const [norm, sessionReps] of Object.entries(sessionByEx)) {
        if (
          !personalBests[norm] ||
          sessionReps > personalBests[norm].reps
        ) {
          personalBests[norm] = { reps: sessionReps, date: w.date };
        }
      }
    }

    const avgRepsPerSession =
      totalWorkouts > 0 ? Math.round(totalReps / totalWorkouts) : 0;

    const { activeStreak, longestStreak } = computeStreaks(workouts);

    // Recent volume (up to 8 most recent sessions, ordered chronologically left->right)
    const sortedAsc = [...workouts].sort((a, b) => {
      const da = parseLocalDate(a.date)?.getTime() ?? 0;
      const db = parseLocalDate(b.date)?.getTime() ?? 0;
      return da - db;
    });

    const recentVolumeData = sortedAsc.slice(-8).map((w) => ({
      name: formatShortDate(w.date),
      fullDate: formatFullDate(w.date),
      title: w.title,
      reps: getWorkoutTotalReps(w),
    }));

    // Exercise breakdown for donut chart
    const breakdownEntries = Object.entries(exerciseTotals)
      .filter(([, reps]) => reps > 0)
      .sort((a, b) => b[1] - a[1]);

    const breakdownTotal = breakdownEntries.reduce(
      (sum, [, reps]) => sum + reps,
      0
    );

    const exerciseBreakdown = breakdownEntries.map(([name, reps], index) => ({
      name,
      reps,
      percentage:
        breakdownTotal > 0 ? Math.round((reps / breakdownTotal) * 100) : 0,
      color:
        EXERCISE_COLORS[name] ??
        TELEMETRY_PALETTE[index % TELEMETRY_PALETTE.length],
    }));

    // Recent 5 sessions (newest first)
    const recentSessions = [...sortedAsc].reverse().slice(0, 5);

    return {
      totalWorkouts,
      totalReps,
      avgRepsPerSession,
      activeStreak,
      longestStreak,
      recentVolumeData,
      exerciseBreakdown,
      personalBests,
      recentSessions,
    };
  }, [workouts]);

  function startEditingName() {
    setNameDraft(username);
    setIsEditingName(true);
    setTimeout(() => nameInputRef.current?.focus(), 0);
  }

  function cancelEditingName() {
    setIsEditingName(false);
    setNameDraft(username);
  }

  async function handleSaveUsername(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      toast.error("Display name cannot be empty.");
      nameInputRef.current?.focus();
      return;
    }

    if (trimmed === username) {
      setIsEditingName(false);
      return;
    }

    setIsSavingName(true);
    try {
      const updated = auth?.updateUsername
        ? await auth.updateUsername(trimmed)
        : await api.auth.updateProfile({ username: trimmed });
      const nextName = updated?.username?.trim() || trimmed;
      setUsername(nextName);
      setIsEditingName(false);
      toast.success("Display name updated");
    } catch (err) {
      console.error("Failed to update display name:", err);
      toast.error("Couldn't update display name. Please try again.");
    } finally {
      setIsSavingName(false);
    }
  }

  const isCloudSynced = auth?.mode === "backend";
  const initials = getInitials(username, email);

  if (loadError) {
    return (
      <div className="p-4 sm:p-6 max-w-6xl mx-auto">
        <div className="rounded-sm border border-[#FF453A]/40 bg-[#121214] px-6 py-14 text-center flex flex-col items-center gap-3">
          <AlertCircle className="size-8 text-[#FF453A]" />
          <div>
            <p className="font-heading text-2xl font-bold uppercase tracking-tight text-[#F4F4F0]">
              {loadError}
            </p>
            <p className="font-mono text-xs text-[#8A8A93] mt-1">
              Retry telemetry fetch to refresh athlete analytics.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={loadData}
            className="mt-2 gap-2 rounded-sm border-[#242428] bg-[#0A0A0B] text-[#F4F4F0] hover:border-[#D4FF00] hover:text-[#D4FF00] font-mono text-xs uppercase tracking-wider"
          >
            <RotateCcw className="size-3.5" />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-6xl mx-auto">
      {/* Page Title */}
      <div className="border-b border-[#242428] pb-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#8A8A93]">
          TELEMETRY // ATHLETE OVERVIEW
        </p>
        <h1 className="font-heading text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-[#F4F4F0] mt-1">
          PERFORMANCE DOSSIER
        </h1>
        <p className="font-mono text-xs uppercase tracking-wider text-[#8A8A93] mt-1">
          VOLUME OUTPUT, MOVEMENT SPLIT &amp; PERSONAL RECORDS
        </p>
      </div>

      {/* Flush Athlete Dossier Header */}
      <section
        aria-label="Athlete profile summary"
        className="relative overflow-hidden border border-[#242428] rounded-sm bg-[#121214] p-6"
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#D4FF00]"
          aria-hidden="true"
        />

        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            {/* Square-bevel Volt monogram */}
            <div
              className="size-16 shrink-0 rounded-sm bg-[#D4FF00] text-[#0A0A0B] font-heading font-extrabold text-3xl tracking-tight flex items-center justify-center select-none"
              aria-hidden="true"
            >
              {isLoading ? "…" : initials}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              {isLoading ? (
                <>
                  <Skeleton
                    className="h-7 w-44 rounded-sm bg-[#242428]"
                    data-slot="skeleton"
                  />
                  <Skeleton
                    className="h-4 w-56 rounded-sm bg-[#242428]"
                    data-slot="skeleton"
                  />
                </>
              ) : (
                <>
                  {isEditingName ? (
                    <form
                      onSubmit={handleSaveUsername}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <Label htmlFor="profile-username" className="sr-only">
                        Display name
                      </Label>
                      <Input
                        ref={nameInputRef}
                        id="profile-username"
                        name="username"
                        value={nameDraft}
                        onChange={(e) => setNameDraft(e.target.value)}
                        enterKeyHint="done"
                        autoComplete="username"
                        autoCorrect="off"
                        spellCheck={false}
                        maxLength={40}
                        disabled={isSavingName}
                        className="h-8 w-48 sm:w-56 rounded-sm border-[#242428] bg-[#0A0A0B] font-mono text-xs text-[#F4F4F0] focus-visible:border-[#D4FF00] focus-visible:ring-[#D4FF00]/40"
                        placeholder="Your display name"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={isSavingName}
                        className="h-8 gap-1 px-2.5 rounded-sm bg-[#D4FF00] text-[#0A0A0B] hover:bg-[#D4FF00]/90 font-mono text-xs font-bold uppercase tracking-wider"
                      >
                        {isSavingName ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Check className="size-3.5" />
                        )}
                        Save
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={cancelEditingName}
                        disabled={isSavingName}
                        aria-label="Cancel editing display name"
                        className="h-8 w-8 rounded-sm text-[#8A8A93] hover:text-[#F4F4F0] hover:bg-[#1E1E24]"
                      >
                        <X className="size-4" />
                      </Button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-2 min-w-0">
                      <h2 className="font-heading text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-[#F4F4F0] truncate">
                        {username}
                      </h2>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={startEditingName}
                        aria-label="Edit display name"
                        title="Edit display name"
                        className="size-7 rounded-sm text-[#8A8A93] hover:text-[#D4FF00] hover:bg-[#0A0A0B] shrink-0"
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 font-mono text-xs text-[#8A8A93]">
                    <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{email || "Guest Athlete"}</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Account Mode & Sharp Streak Tags */}
          {!isLoading && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 h-7 px-2.5 rounded-sm border font-mono text-[11px] font-semibold uppercase tracking-wider",
                  isCloudSynced
                    ? "border-[#D4FF00]/50 bg-[#D4FF00]/10 text-[#D4FF00]"
                    : "border-[#242428] bg-[#0A0A0B] text-[#F4F4F0]"
                )}
              >
                {isCloudSynced ? (
                  <Cloud className="size-3" aria-hidden="true" />
                ) : (
                  <Laptop className="size-3 text-[#8A8A93]" aria-hidden="true" />
                )}
                {isCloudSynced ? "Cloud Sync" : "Local Mode"}
              </span>

              <span
                className={cn(
                  "inline-flex items-center gap-1.5 h-7 px-2.5 rounded-sm border font-mono text-[11px] font-semibold uppercase tracking-wider tabular-nums",
                  analytics.activeStreak > 0
                    ? "border-[#D4FF00]/50 bg-[#D4FF00]/10 text-[#D4FF00]"
                    : "border-[#242428] bg-[#0A0A0B] text-[#8A8A93]"
                )}
              >
                <Flame className="size-3" aria-hidden="true" />
                {`STREAK // ${analytics.activeStreak} ${analytics.activeStreak === 1 ? "DAY" : "DAYS"}`}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Flush 4-Column Metric Ledger */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#242428] border border-[#242428] rounded-sm overflow-hidden">
        <div className="bg-[#121214] p-4 sm:p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-[#8A8A93]">
              Total Workouts
            </span>
            <Dumbbell
              className="size-3.5 text-[#D4FF00] shrink-0"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <Skeleton
              className="h-9 w-16 rounded-sm bg-[#242428]"
              data-slot="skeleton"
            />
          ) : (
            <div>
              <p className="font-mono text-3xl font-bold tabular-nums text-[#F4F4F0] leading-none">
                <AnimatedCounter value={analytics.totalWorkouts} />
              </p>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#8A8A93] mt-2">
                LOGGED SESSIONS
              </p>
            </div>
          )}
        </div>

        <div className="bg-[#121214] p-4 sm:p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-[#8A8A93]">
              Total Reps
            </span>
            <Flame
              className="size-3.5 text-[#D4FF00] shrink-0"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <Skeleton
              className="h-9 w-24 rounded-sm bg-[#242428]"
              data-slot="skeleton"
            />
          ) : (
            <div>
              <p className="font-mono text-3xl font-bold tabular-nums text-[#D4FF00] leading-none">
                <AnimatedCounter value={analytics.totalReps} />
              </p>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#8A8A93] mt-2">
                ALL-TIME VOLUME
              </p>
            </div>
          )}
        </div>

        <div className="bg-[#121214] p-4 sm:p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-[#8A8A93]">
              Active Streak
            </span>
            <Zap
              className="size-3.5 text-[#D4FF00] shrink-0"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <Skeleton
              className="h-9 w-20 rounded-sm bg-[#242428]"
              data-slot="skeleton"
            />
          ) : (
            <div>
              <p className="font-mono text-3xl font-bold tabular-nums text-[#F4F4F0] leading-none">
                <AnimatedCounter value={analytics.activeStreak} />
                <span className="font-mono text-xs font-medium uppercase text-[#8A8A93] ml-1.5">
                  {analytics.activeStreak === 1 ? "day" : "days"}
                </span>
              </p>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#8A8A93] mt-2 tabular-nums">
                BEST // {analytics.longestStreak}{" "}
                {analytics.longestStreak === 1 ? "DAY" : "DAYS"}
              </p>
            </div>
          )}
        </div>

        <div className="bg-[#121214] p-4 sm:p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-[#8A8A93]">
              Avg / Session
            </span>
            <TrendingUp
              className="size-3.5 text-[#8A8A93] shrink-0"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <Skeleton
              className="h-9 w-16 rounded-sm bg-[#242428]"
              data-slot="skeleton"
            />
          ) : (
            <div>
              <p className="font-mono text-3xl font-bold tabular-nums text-[#F4F4F0] leading-none">
                <AnimatedCounter value={analytics.avgRepsPerSession} />
              </p>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#8A8A93] mt-2">
                VOLUME INTENSITY
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Flush 2-Column Recharts Telemetry Grid (7 / 5 split) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-px bg-[#242428] border border-[#242428] rounded-sm overflow-hidden">
        {/* Left 7 Cols — Recent Volume BarChart */}
        <section className="lg:col-span-7 bg-[#121214] p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2 border-b border-[#242428] pb-3">
            <div>
              <h2 className="font-heading text-xl font-bold uppercase tracking-tight text-[#F4F4F0]">
                RECENT VOLUME
              </h2>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]">
                SESSION REP OUTPUT // LATEST 8 ENTRIES
              </p>
            </div>
            <BarChart3
              className="size-4 text-[#D4FF00] shrink-0 mt-0.5"
              aria-hidden="true"
            />
          </div>

          {isLoading ? (
            <Skeleton
              className="h-[250px] w-full rounded-sm bg-[#242428]"
              data-slot="skeleton"
            />
          ) : analytics.recentVolumeData.length === 0 ? (
            <div className="flex h-[250px] flex-col items-center justify-center rounded-sm border border-dashed border-[#242428] bg-[#0A0A0B] text-center px-4">
              <p className="font-heading text-lg font-bold uppercase tracking-tight text-[#F4F4F0]">
                No volume data yet
              </p>
              <p className="font-mono text-xs text-[#8A8A93] mt-1">
                Log workouts to visualize session-by-session output.
              </p>
            </div>
          ) : (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.recentVolumeData}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid stroke="#242428" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{
                      fill: "#8A8A93",
                      fontSize: 11,
                      fontFamily:
                        '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
                    }}
                    axisLine={{ stroke: "#242428" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{
                      fill: "#8A8A93",
                      fontSize: 11,
                      fontFamily:
                        '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
                    }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <RechartsTooltip
                    cursor={{ fill: "rgba(212, 255, 0, 0.06)" }}
                    contentStyle={{
                      backgroundColor: "#0A0A0B",
                      border: "1px solid #242428",
                      borderRadius: "2px",
                      color: "#F4F4F0",
                      fontFamily:
                        '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
                      fontSize: "11px",
                    }}
                    itemStyle={{ color: "#D4FF00" }}
                    labelStyle={{ color: "#8A8A93", marginBottom: "4px" }}
                    labelFormatter={(_label, payload) => {
                      const item = payload?.[0]?.payload as
                        | { title?: string; fullDate?: string }
                        | undefined;
                      return item
                        ? `${item.title} // ${item.fullDate}`
                        : String(_label ?? "");
                    }}
                    formatter={(value) => [`${value} REPS`, "VOLUME"]}
                  />
                  <Bar
                    dataKey="reps"
                    fill="#D4FF00"
                    radius={[2, 2, 0, 0]}
                    maxBarSize={40}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Right 5 Cols — Movement Split Donut */}
        <section className="lg:col-span-5 bg-[#121214] p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2 border-b border-[#242428] pb-3">
            <div>
              <h2 className="font-heading text-xl font-bold uppercase tracking-tight text-[#F4F4F0]">
                MOVEMENT SPLIT
              </h2>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]">
                VOLUME SHARE BY EXERCISE
              </p>
            </div>
            <PieChartIcon
              className="size-4 text-[#8A8A93] shrink-0 mt-0.5"
              aria-hidden="true"
            />
          </div>

          {isLoading ? (
            <Skeleton
              className="h-[250px] w-full rounded-sm bg-[#242428]"
              data-slot="skeleton"
            />
          ) : analytics.exerciseBreakdown.length === 0 ? (
            <div className="flex h-[250px] flex-col items-center justify-center rounded-sm border border-dashed border-[#242428] bg-[#0A0A0B] text-center px-4">
              <p className="font-heading text-lg font-bold uppercase tracking-tight text-[#F4F4F0]">
                No exercises logged yet
              </p>
              <p className="font-mono text-xs text-[#8A8A93] mt-1">
                Complete movements to generate your split telemetry.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-4 min-h-[250px] justify-between">
              <div className="h-[168px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.exerciseBreakdown}
                      dataKey="reps"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={46}
                      outerRadius={72}
                      paddingAngle={2}
                      stroke="#121214"
                      strokeWidth={2}
                    >
                      {analytics.exerciseBreakdown.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: "#0A0A0B",
                        border: "1px solid #242428",
                        borderRadius: "2px",
                        color: "#F4F4F0",
                        fontFamily:
                          '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
                        fontSize: "11px",
                      }}
                      itemStyle={{ color: "#F4F4F0" }}
                      formatter={(value, name) => [
                        `${value} REPS`,
                        String(name).toUpperCase(),
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Crisp Monospace Percentage Legend */}
              <ul className="divide-y divide-[#242428] border border-[#242428] rounded-sm bg-[#0A0A0B]">
                {analytics.exerciseBreakdown.map((entry) => (
                  <li
                    key={entry.name}
                    className="flex items-center justify-between gap-2 px-3 py-2 font-mono text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="size-2 shrink-0"
                        style={{ backgroundColor: entry.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate uppercase text-[#F4F4F0]">
                        {entry.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                      <span className="text-[11px] text-[#8A8A93]">
                        {entry.reps.toLocaleString()}
                      </span>
                      <span className="font-bold text-[#F4F4F0] w-9 text-right">
                        {entry.percentage}%
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* Flush 2-Column Personal Bests & Recent Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-px bg-[#242428] border border-[#242428] rounded-sm overflow-hidden">
        {/* Personal Bests */}
        <section className="bg-[#121214] p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2 border-b border-[#242428] pb-3">
            <div>
              <h2 className="font-heading text-xl font-bold uppercase tracking-tight text-[#F4F4F0]">
                PERSONAL BESTS
              </h2>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]">
                SINGLE-SESSION PEAK VOLUME PER MOVEMENT
              </p>
            </div>
            <Trophy
              className="size-4 text-[#D4FF00] shrink-0 mt-0.5"
              aria-hidden="true"
            />
          </div>

          {isLoading ? (
            <div className="grid grid-cols-2 gap-px bg-[#242428] border border-[#242428] rounded-sm overflow-hidden">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bg-[#0A0A0B] p-4">
                  <Skeleton
                    className="h-16 w-full rounded-sm bg-[#242428]"
                    data-slot="skeleton"
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-px bg-[#242428] border border-[#242428] rounded-sm overflow-hidden">
              {CORE_EXERCISES.map((exName) => {
                const best = analytics.personalBests[exName];
                const accentColor =
                  EXERCISE_COLORS[exName] ?? TELEMETRY_PALETTE[0];
                return (
                  <div
                    key={exName}
                    className="bg-[#0A0A0B] p-4 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="size-2 shrink-0"
                        style={{ backgroundColor: accentColor }}
                        aria-hidden="true"
                      />
                      <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#8A8A93] truncate">
                        {exName}
                      </span>
                    </div>

                    {best ? (
                      <div className="space-y-1.5">
                        <span className="inline-flex items-center rounded-sm border border-[#D4FF00]/40 bg-[#D4FF00]/10 px-2 py-0.5 font-mono text-xs font-bold uppercase tracking-wider text-[#D4FF00] tabular-nums">
                          PB // {best.reps} REPS
                        </span>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#8A8A93] tabular-nums">
                          {formatFullDate(best.date)}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <p className="font-mono text-xl font-bold text-[#8A8A93]">
                          —
                        </p>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#8A8A93]">
                          NO RECORD YET
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent 5 Sessions */}
        <section className="bg-[#121214] p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2 border-b border-[#242428] pb-3">
            <div>
              <h2 className="font-heading text-xl font-bold uppercase tracking-tight text-[#F4F4F0]">
                RECENT SESSIONS
              </h2>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]">
                LATEST 5 ENTRIES // CHRONOLOGICAL
              </p>
            </div>
            <Calendar
              className="size-4 text-[#8A8A93] shrink-0 mt-0.5"
              aria-hidden="true"
            />
          </div>

          {isLoading ? (
            <div className="divide-y divide-[#242428] border border-[#242428] rounded-sm bg-[#0A0A0B]">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="px-4 py-3">
                  <Skeleton
                    className="h-9 w-full rounded-sm bg-[#242428]"
                    data-slot="skeleton"
                  />
                </div>
              ))}
            </div>
          ) : analytics.recentSessions.length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center rounded-sm border border-dashed border-[#242428] bg-[#0A0A0B] text-center px-4">
              <p className="font-heading text-lg font-bold uppercase tracking-tight text-[#F4F4F0]">
                No recent sessions
              </p>
              <p className="font-mono text-xs text-[#8A8A93] mt-1">
                Log a session in Training Log or Live Trainer to populate your
                dossier.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#242428] border border-[#242428] rounded-sm bg-[#0A0A0B]">
              {analytics.recentSessions.map((session) => {
                const reps = getWorkoutTotalReps(session);
                return (
                  <li
                    key={session.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#16161A] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#F4F4F0] truncate">
                        {session.title}
                      </p>
                      <p className="font-mono text-[11px] uppercase tracking-wider text-[#8A8A93] tabular-nums mt-0.5">
                        {formatFullDate(session.date)} //{" "}
                        {session.exercises.length}{" "}
                        {session.exercises.length === 1 ? "EX" : "EX"}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-sm border border-[#242428] bg-[#121214] px-2.5 py-1 font-mono text-xs font-bold uppercase tracking-wider tabular-nums text-[#D4FF00]">
                      {reps.toLocaleString()} REPS
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
