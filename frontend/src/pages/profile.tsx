import {
  useState,
  useEffect,
  useMemo,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, useInRouterContext } from "react-router-dom";
import NumberFlow from "@number-flow/react";
import { toast } from "sonner";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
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
  Activity,
  ArrowUpRight,
  Dumbbell,
  Film,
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
  Trash2,
} from "lucide-react";

import { api, type Workout } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import {
  loadReplaysFromVault,
  deleteReplayFromVault,
} from "@/lib/pose/replayStorage";
import {
  revokeReplayUrl,
  type ReplaySession,
} from "@/lib/pose/replayTypes";
import { getExerciseConfig } from "@/lib/pose/types";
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

const DONUT_PALETTE = ["#F4F4F2", "#B8E600", "#71717A", "#3F3F46"] as const;

const EXERCISE_COLORS: Record<string, string> = {
  "Push Up": DONUT_PALETTE[0],
  "Leg Raise": DONUT_PALETTE[1],
  "Shoulder Press": DONUT_PALETTE[2],
  Squat: DONUT_PALETTE[3],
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

function DashboardLink({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return (
      <Link to="/dashboard" className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href="/dashboard" className={className}>
      {children}
    </a>
  );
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
  const [savedReplays, setSavedReplays] = useState<ReplaySession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const savedReplaysRef = useRef<ReplaySession[]>([]);

  // Inline display name edit state
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [isSavingName, setIsSavingName] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const loadData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [profileData, workoutsData, vaultReplays] = await Promise.all([
        api.auth.getProfile(),
        api.workouts.list(),
        loadReplaysFromVault().catch((err) => {
          console.error("Error loading saved form replays:", err);
          return [] as ReplaySession[];
        }),
      ]);

      const resolvedEmail = profileData?.email ?? auth?.user?.email ?? "";
      const fallbackName = resolvedEmail
        ? resolvedEmail.split("@")[0]
        : "Athlete";
      const resolvedName =
        profileData?.username?.trim() ||
        auth?.user?.username?.trim() ||
        fallbackName;

      for (const prev of savedReplaysRef.current) {
        revokeReplayUrl(prev);
      }
      const nextReplays = Array.isArray(vaultReplays) ? vaultReplays : [];
      savedReplaysRef.current = nextReplays;

      setEmail(resolvedEmail);
      setUsername(resolvedName);
      setWorkouts(Array.isArray(workoutsData) ? workoutsData : []);
      setSavedReplays(nextReplays);
    } catch (err) {
      console.error("Error loading profile data:", err);
      setLoadError("We couldn't load your profile and analytics right now.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    return () => {
      for (const replay of savedReplaysRef.current) {
        revokeReplayUrl(replay);
      }
      savedReplaysRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleDeleteSavedReplay(id: string) {
    try {
      await deleteReplayFromVault(id);
      const removed = savedReplaysRef.current.find((r) => r.id === id);
      revokeReplayUrl(removed);
      const remaining = savedReplaysRef.current.filter((r) => r.id !== id);
      savedReplaysRef.current = remaining;
      setSavedReplays(remaining);
      toast.success("Form replay deleted");
    } catch (err) {
      console.error("Failed to delete replay:", err);
      toast.error("Couldn't delete form replay. Please try again.");
    }
  }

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
        EXERCISE_COLORS[name] ?? DONUT_PALETTE[index % DONUT_PALETTE.length],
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

  const formAnalytics = useMemo(() => {
    if (savedReplays.length === 0) {
      return {
        averageAccuracy: null as number | null,
        trendData: [] as {
          id: string;
          name: string;
          fullDate: string;
          exercise: string;
          accuracy: number;
          reps: number;
          goodReps: number;
        }[],
        recentReplays: [] as ReplaySession[],
      };
    }

    const chronological = [...savedReplays].sort((a, b) => {
      const ta = Date.parse(a.createdAt);
      const tb = Date.parse(b.createdAt);
      return (Number.isFinite(ta) ? ta : 0) - (Number.isFinite(tb) ? tb : 0);
    });

    const trendData = chronological.slice(-10).map((replay) => ({
      id: replay.id,
      name: formatShortDate(replay.createdAt),
      fullDate: formatFullDate(replay.createdAt),
      exercise: getExerciseConfig(replay.exercise).label,
      accuracy: Math.max(0, Math.min(100, Math.round(replay.accuracy))),
      reps: replay.totalReps,
      goodReps: replay.goodReps,
    }));

    const accuracySum = trendData.reduce((sum, item) => sum + item.accuracy, 0);
    const averageAccuracy = Math.round(accuracySum / trendData.length);

    return {
      averageAccuracy,
      trendData,
      recentReplays: savedReplays.slice(0, 5),
    };
  }, [savedReplays]);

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
      <div className="p-6 sm:p-8 max-w-6xl mx-auto">
        <div className="rounded-xl border border-border bg-card px-6 py-14 text-center flex flex-col items-center gap-3">
          <AlertCircle className="size-8 text-destructive" />
          <div>
            <p className="text-lg font-semibold text-foreground">{loadError}</p>
            <p className="text-sm text-muted-foreground mt-1">
              Retry loading to refresh your profile and workout analytics.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={loadData}
            className="mt-2 gap-2 rounded-lg border-border bg-secondary text-foreground hover:bg-accent"
          >
            <RotateCcw className="size-3.5" />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 p-6 sm:p-8 max-w-6xl mx-auto">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
          Profile
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Training volume, movement balance, and personal records
        </p>
      </div>

      {/* Quiet Athlete Header */}
      <section
        aria-label="Athlete profile summary"
        className="rounded-xl border border-border bg-card p-6"
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <div
              className="size-14 shrink-0 rounded-full border border-border bg-secondary text-foreground font-semibold text-lg tracking-tight flex items-center justify-center select-none"
              aria-hidden="true"
            >
              {isLoading ? "…" : initials}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              {isLoading ? (
                <>
                  <Skeleton
                    className="h-6 w-40 rounded-md bg-secondary"
                    data-slot="skeleton"
                  />
                  <Skeleton
                    className="h-4 w-52 rounded-md bg-secondary"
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
                        className="h-8 w-48 sm:w-56 rounded-lg border-input bg-background text-sm text-foreground focus-visible:ring-1 focus-visible:ring-ring"
                        placeholder="Your display name"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={isSavingName}
                        className="h-8 gap-1.5 px-3 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-medium"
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
                        className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary"
                      >
                        <X className="size-4" />
                      </Button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h2 className="text-xl font-semibold tracking-tight text-foreground truncate">
                        {username}
                      </h2>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={startEditingName}
                        aria-label="Edit display name"
                        title="Edit display name"
                        className="size-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary shrink-0"
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{email || "Guest athlete"}</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Subtle Account Mode & Streak Pills */}
          {!isLoading && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full border border-border bg-secondary text-xs font-medium text-foreground">
                {isCloudSynced ? (
                  <>
                    <span
                      className="size-1.5 rounded-full bg-[#B8E600]"
                      aria-hidden="true"
                    />
                    <Cloud
                      className="size-3.5 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </>
                ) : (
                  <Laptop
                    className="size-3.5 text-muted-foreground"
                    aria-hidden="true"
                  />
                )}
                {isCloudSynced ? "Cloud Sync" : "Local Mode"}
              </span>

              <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full border border-border bg-secondary text-xs font-medium tabular-nums text-muted-foreground">
                <Flame
                  className={cn(
                    "size-3.5",
                    analytics.activeStreak > 0
                      ? "text-[#B8E600]"
                      : "text-muted-foreground"
                  )}
                  aria-hidden="true"
                />
                <span
                  className={cn(
                    analytics.activeStreak > 0 && "text-foreground"
                  )}
                >
                  {analytics.activeStreak} day streak
                </span>
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Airy 4-Column Stat Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Total Workouts
            </span>
            <Dumbbell
              className="size-4 text-muted-foreground/70 shrink-0"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <Skeleton
              className="h-8 w-16 rounded-md bg-secondary"
              data-slot="skeleton"
            />
          ) : (
            <div>
              <p className="text-2xl font-mono font-semibold tabular-nums text-foreground leading-none">
                <AnimatedCounter value={analytics.totalWorkouts} />
              </p>
              <p className="text-xs text-muted-foreground mt-2">
                Logged sessions
              </p>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Total Reps
            </span>
            <Flame
              className="size-4 text-muted-foreground/70 shrink-0"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <Skeleton
              className="h-8 w-24 rounded-md bg-secondary"
              data-slot="skeleton"
            />
          ) : (
            <div>
              <p className="text-2xl font-mono font-semibold tabular-nums text-foreground leading-none">
                <AnimatedCounter value={analytics.totalReps} />
              </p>
              <p className="text-xs text-muted-foreground mt-2">
                All-time volume
              </p>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Active Streak
            </span>
            <Zap
              className="size-4 text-muted-foreground/70 shrink-0"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <Skeleton
              className="h-8 w-20 rounded-md bg-secondary"
              data-slot="skeleton"
            />
          ) : (
            <div>
              <p className="text-2xl font-mono font-semibold tabular-nums text-foreground leading-none">
                <AnimatedCounter value={analytics.activeStreak} />
                <span className="text-xs font-sans font-normal text-muted-foreground ml-1.5">
                  {analytics.activeStreak === 1 ? "day" : "days"}
                </span>
              </p>
              <p className="text-xs text-muted-foreground mt-2 tabular-nums">
                Best: {analytics.longestStreak}{" "}
                {analytics.longestStreak === 1 ? "day" : "days"}
              </p>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Avg / Session
            </span>
            <TrendingUp
              className="size-4 text-muted-foreground/70 shrink-0"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <Skeleton
              className="h-8 w-16 rounded-md bg-secondary"
              data-slot="skeleton"
            />
          ) : (
            <div>
              <p className="text-2xl font-mono font-semibold tabular-nums text-foreground leading-none">
                <AnimatedCounter value={analytics.avgRepsPerSession} />
              </p>
              <p className="text-xs text-muted-foreground mt-2">
                Reps per workout
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Clean 2-Column Recharts Analytics Row (7 / 5 split) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Cols — Recent Volume BarChart */}
        <section className="lg:col-span-7 rounded-xl border border-border bg-card p-6 flex flex-col gap-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Recent Volume
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Rep output across your latest 8 sessions
              </p>
            </div>
            <BarChart3
              className="size-4 text-muted-foreground/70 shrink-0 mt-0.5"
              aria-hidden="true"
            />
          </div>

          {isLoading ? (
            <Skeleton
              className="h-[250px] w-full rounded-lg bg-secondary"
              data-slot="skeleton"
            />
          ) : analytics.recentVolumeData.length === 0 ? (
            <div className="flex h-[250px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-secondary/40 text-center px-4">
              <p className="text-sm font-medium text-foreground">
                No volume data yet
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Log workouts to visualize session-by-session rep volume.
              </p>
            </div>
          ) : (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.recentVolumeData}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke="rgba(255,255,255,0.06)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{
                      fill: "#92929C",
                      fontSize: 11,
                      fontFamily:
                        '"Inter", ui-sans-serif, system-ui, sans-serif',
                    }}
                    axisLine={{ stroke: "rgba(255,255,255,0.06)" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{
                      fill: "#92929C",
                      fontSize: 11,
                      fontFamily:
                        '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
                    }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <RechartsTooltip
                    cursor={{ fill: "rgba(255, 255, 255, 0.04)" }}
                    contentStyle={{
                      backgroundColor: "#161619",
                      border: "1px solid rgba(255, 255, 255, 0.08)",
                      borderRadius: "8px",
                      color: "#F4F4F2",
                      fontSize: "12px",
                    }}
                    itemStyle={{ color: "#F4F4F2" }}
                    labelStyle={{ color: "#92929C", marginBottom: "4px" }}
                    labelFormatter={(_label, payload) => {
                      const item = payload?.[0]?.payload as
                        | { title?: string; fullDate?: string }
                        | undefined;
                      return item
                        ? `${item.title} · ${item.fullDate}`
                        : String(_label ?? "");
                    }}
                    formatter={(value) => [`${value} reps`, "Volume"]}
                  />
                  <Bar
                    dataKey="reps"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  >
                    {analytics.recentVolumeData.map((entry, idx) => (
                      <Cell
                        key={`${entry.name}-${idx}`}
                        fill={
                          idx === analytics.recentVolumeData.length - 1
                            ? "#B8E600"
                            : "#E4E4E7"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Right 5 Cols — Exercise Breakdown Donut */}
        <section className="lg:col-span-5 rounded-xl border border-border bg-card p-6 flex flex-col gap-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Exercise Breakdown
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Volume share by movement
              </p>
            </div>
            <PieChartIcon
              className="size-4 text-muted-foreground/70 shrink-0 mt-0.5"
              aria-hidden="true"
            />
          </div>

          {isLoading ? (
            <Skeleton
              className="h-[250px] w-full rounded-lg bg-secondary"
              data-slot="skeleton"
            />
          ) : analytics.exerciseBreakdown.length === 0 ? (
            <div className="flex h-[250px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-secondary/40 text-center px-4">
              <p className="text-sm font-medium text-foreground">
                No exercises logged yet
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Complete movements to view your exercise split.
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
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={2}
                      stroke="#131315"
                      strokeWidth={2}
                    >
                      {analytics.exerciseBreakdown.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: "#161619",
                        border: "1px solid rgba(255, 255, 255, 0.08)",
                        borderRadius: "8px",
                        color: "#F4F4F2",
                        fontSize: "12px",
                      }}
                      itemStyle={{ color: "#F4F4F2" }}
                      formatter={(value, name) => [
                        `${value} reps`,
                        String(name),
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Clean Legend */}
              <ul className="divide-y divide-border">
                {analytics.exerciseBreakdown.map((entry) => (
                  <li
                    key={entry.name}
                    className="flex items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="size-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: entry.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium text-foreground">
                        {entry.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                      <span className="text-muted-foreground">
                        {entry.reps.toLocaleString()}
                      </span>
                      <span className="font-medium text-foreground w-9 text-right">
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

      {/* Form Quality Trend & Saved Form Replays (7 / 5 split) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Cols — Form Quality Trend AreaChart */}
        <section
          aria-label="Form Quality Trend"
          className="lg:col-span-7 rounded-xl border border-border bg-card p-6 flex flex-col gap-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Form Quality Trend
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Form accuracy across saved replay sessions
              </p>
            </div>

            {!isLoading && formAnalytics.averageAccuracy !== null ? (
              <div className="flex items-center gap-2 shrink-0">
                <div className="text-right">
                  <p className="text-[11px] text-muted-foreground">Avg score</p>
                  <p
                    className={cn(
                      "font-mono text-lg font-semibold tabular-nums leading-tight",
                      formAnalytics.averageAccuracy >= 60
                        ? "text-[#B8E600]"
                        : "text-foreground"
                    )}
                  >
                    {formAnalytics.averageAccuracy}%
                  </p>
                </div>
                <Activity
                  className="size-4 text-muted-foreground/70 shrink-0"
                  aria-hidden="true"
                />
              </div>
            ) : (
              <Activity
                className="size-4 text-muted-foreground/70 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            )}
          </div>

          {isLoading ? (
            <Skeleton
              className="h-[250px] w-full rounded-lg bg-secondary"
              data-slot="skeleton"
            />
          ) : formAnalytics.trendData.length === 0 ? (
            <div className="flex h-[250px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-secondary/40 text-center px-5">
              <p className="text-sm font-medium text-foreground">
                No form sessions saved yet
              </p>
              <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                Record a quick live set or upload a workout video to track your
                form accuracy over time.
              </p>
              <DashboardLink className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90">
                <span>Open Coaching Studio</span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </DashboardLink>
            </div>
          ) : (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={formAnalytics.trendData}
                  margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="formQualityFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#B8E600"
                        stopOpacity={0.28}
                      />
                      <stop
                        offset="95%"
                        stopColor="#B8E600"
                        stopOpacity={0.0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="rgba(255,255,255,0.06)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{
                      fill: "#92929C",
                      fontSize: 11,
                      fontFamily:
                        '"Inter", ui-sans-serif, system-ui, sans-serif',
                    }}
                    axisLine={{ stroke: "rgba(255,255,255,0.06)" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tickFormatter={(val) => `${val}%`}
                    tick={{
                      fill: "#92929C",
                      fontSize: 11,
                      fontFamily:
                        '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: "#161619",
                      border: "1px solid rgba(255, 255, 255, 0.08)",
                      borderRadius: "8px",
                      color: "#F4F4F2",
                      fontSize: "12px",
                    }}
                    itemStyle={{ color: "#F4F4F2" }}
                    labelStyle={{ color: "#92929C", marginBottom: "4px" }}
                    labelFormatter={(_label, payload) => {
                      const item = payload?.[0]?.payload as
                        | { exercise?: string; fullDate?: string }
                        | undefined;
                      return item
                        ? `${item.exercise} · ${item.fullDate}`
                        : String(_label ?? "");
                    }}
                    formatter={(value) => [`${value}%`, "Form accuracy"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="accuracy"
                    stroke="#B8E600"
                    strokeWidth={2}
                    fill="url(#formQualityFill)"
                    dot={{
                      r: 3,
                      fill: "#B8E600",
                      stroke: "#131315",
                      strokeWidth: 1.5,
                    }}
                    activeDot={{
                      r: 5,
                      fill: "#B8E600",
                      stroke: "#0B0B0C",
                      strokeWidth: 2,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Right 5 Cols — Saved Form Replays */}
        <section
          aria-label="Saved Form Replays"
          className="lg:col-span-5 rounded-xl border border-border bg-card p-6 flex flex-col gap-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Saved Form Replays
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {savedReplays.length > 0
                  ? `${savedReplays.length} stored locally on this device`
                  : "Recent clips stored locally"}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <DashboardLink className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary/60 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-white/15 hover:bg-secondary">
                <span>Dashboard</span>
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </DashboardLink>
              <Film
                className="size-4 text-muted-foreground/70 shrink-0"
                aria-hidden="true"
              />
            </div>
          </div>

          {isLoading ? (
            <div className="divide-y divide-border">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="py-3">
                  <Skeleton
                    className="h-10 w-full rounded-md bg-secondary"
                    data-slot="skeleton"
                  />
                </div>
              ))}
            </div>
          ) : formAnalytics.recentReplays.length === 0 ? (
            <div className="flex h-[250px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-secondary/40 text-center px-4">
              <p className="text-sm font-medium text-foreground">
                No saved replays
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Recorded and uploaded form analyses appear here automatically.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {formAnalytics.recentReplays.map((replay) => {
                const exerciseLabel = getExerciseConfig(replay.exercise).label;
                const accuracy = Math.max(
                  0,
                  Math.min(100, Math.round(replay.accuracy))
                );
                return (
                  <li
                    key={replay.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">
                          {exerciseLabel}
                        </p>
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          ·{" "}
                          {replay.source === "recorded"
                            ? "Recorded"
                            : "Uploaded"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground tabular-nums mt-0.5">
                        {formatFullDate(replay.createdAt)} · {replay.totalReps}{" "}
                        {replay.totalReps === 1 ? "rep" : "reps"}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={cn(
                          "rounded-full border border-border bg-secondary px-2.5 py-0.5 font-mono text-xs font-medium tabular-nums",
                          accuracy >= 60 ? "text-[#B8E600]" : "text-[#F87171]"
                        )}
                      >
                        {accuracy}%
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => void handleDeleteSavedReplay(replay.id)}
                        aria-label={`Delete ${exerciseLabel} replay`}
                        className="size-7 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Clean 2-Column Bottom Cards: Personal Bests & Recent Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Personal Bests */}
        <section className="rounded-xl border border-border bg-card p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Personal Bests
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Single-session peak reps per exercise
              </p>
            </div>
            <Trophy
              className="size-4 text-muted-foreground/70 shrink-0 mt-0.5"
              aria-hidden="true"
            />
          </div>

          {isLoading ? (
            <div className="divide-y divide-border">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="py-3">
                  <Skeleton
                    className="h-9 w-full rounded-md bg-secondary"
                    data-slot="skeleton"
                  />
                </div>
              ))}
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {CORE_EXERCISES.map((exName) => {
                const best = analytics.personalBests[exName];
                const accentColor =
                  EXERCISE_COLORS[exName] ?? DONUT_PALETTE[0];
                return (
                  <li
                    key={exName}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="size-2 rounded-full shrink-0"
                        style={{ backgroundColor: accentColor }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">
                          {exName}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {best ? formatFullDate(best.date) : "No record yet"}
                        </p>
                      </div>
                    </div>

                    {best ? (
                      <span className="shrink-0 rounded-full border border-border bg-secondary px-3 py-1 font-mono text-xs font-medium tabular-nums text-foreground">
                        {best.reps.toLocaleString()} reps
                      </span>
                    ) : (
                      <span className="shrink-0 font-mono text-sm text-muted-foreground">
                        —
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Recent Sessions */}
        <section className="rounded-xl border border-border bg-card p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Recent Sessions
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Latest 5 logged workouts
              </p>
            </div>
            <Calendar
              className="size-4 text-muted-foreground/70 shrink-0 mt-0.5"
              aria-hidden="true"
            />
          </div>

          {isLoading ? (
            <div className="divide-y divide-border">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="py-3">
                  <Skeleton
                    className="h-9 w-full rounded-md bg-secondary"
                    data-slot="skeleton"
                  />
                </div>
              ))}
            </div>
          ) : analytics.recentSessions.length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center rounded-lg border border-dashed border-border bg-secondary/40 text-center px-4">
              <p className="text-sm font-medium text-foreground">
                No recent sessions
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Log a workout or finish a live session to see it here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {analytics.recentSessions.map((session) => {
                const reps = getWorkoutTotalReps(session);
                return (
                  <li
                    key={session.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {session.title}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums mt-0.5">
                        {formatFullDate(session.date)} ·{" "}
                        {session.exercises.length}{" "}
                        {session.exercises.length === 1
                          ? "exercise"
                          : "exercises"}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-border bg-secondary px-3 py-1 font-mono text-xs font-medium tabular-nums text-foreground">
                      {reps.toLocaleString()} reps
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
