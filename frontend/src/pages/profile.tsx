import { useState, useEffect, useMemo, useRef, type FormEvent } from "react";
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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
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

const EXERCISE_COLORS: Record<string, string> = {
  "Push Up": "#8b5cf6",
  "Leg Raise": "#10b981",
  "Shoulder Press": "#38bdf8",
  Squat: "#f59e0b",
};

const FALLBACK_COLORS = ["#f43f5e", "#a855f7", "#14b8a6", "#eab308"];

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
        FALLBACK_COLORS[index % FALLBACK_COLORS.length],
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
        <Card className="border-destructive/40 bg-card">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center gap-3">
            <AlertCircle className="size-9 text-destructive" />
            <div>
              <p className="text-lg font-semibold text-foreground">
                {loadError}
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                Tap retry to refresh your athlete stats and charts.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={loadData}
              className="mt-2 gap-2"
            >
              <RotateCcw className="size-4" />
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-6xl mx-auto">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          Athlete Profile
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Your training volume, exercise balance, and personal records at a
          glance.
        </p>
      </div>

      {/* Athlete Header Card */}
      <Card className="relative overflow-hidden border-border/80 bg-card">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-violet-400 to-emerald-400"
          aria-hidden="true"
        />
        <CardContent className="pt-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 min-w-0">
              <Avatar className="size-16 sm:size-18 shrink-0 ring-2 ring-primary/30 shadow-lg shadow-primary/20">
                <AvatarFallback className="bg-gradient-to-br from-primary via-violet-500 to-emerald-500 text-white text-xl font-bold">
                  {isLoading ? "…" : initials}
                </AvatarFallback>
              </Avatar>

              <div className="min-w-0 flex-1 space-y-1.5">
                {isLoading ? (
                  <>
                    <Skeleton className="h-6 w-44" data-slot="skeleton" />
                    <Skeleton className="h-4 w-56" data-slot="skeleton" />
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
                          className="h-8 w-48 sm:w-56 text-sm bg-background"
                          placeholder="Your display name"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={isSavingName}
                          className="h-8 gap-1 px-2.5"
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
                          className="h-8 w-8"
                        >
                          <X className="size-4" />
                        </Button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-2 min-w-0">
                        <h2 className="text-xl font-bold text-foreground truncate">
                          {username}
                        </h2>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={startEditingName}
                          aria-label="Edit display name"
                          title="Edit display name"
                          className="size-7 text-muted-foreground hover:text-foreground shrink-0"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{email || "Guest Athlete"}</span>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Account Mode & Active Streak Badges */}
            {!isLoading && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Badge
                  variant="outline"
                  className={cn(
                    "h-7 gap-1.5 px-3 text-xs font-medium",
                    isCloudSynced
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                      : "border-primary/40 bg-primary/15 text-violet-300"
                  )}
                >
                  {isCloudSynced ? (
                    <Cloud className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Laptop className="size-3.5" aria-hidden="true" />
                  )}
                  {isCloudSynced ? "Cloud Synced" : "Local Demo"}
                </Badge>

                <Badge
                  variant="outline"
                  className={cn(
                    "h-7 gap-1.5 px-3 text-xs font-medium",
                    analytics.activeStreak > 0
                      ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                      : "border-border bg-secondary/60 text-muted-foreground"
                  )}
                >
                  <Flame className="size-3.5" aria-hidden="true" />
                  {analytics.activeStreak > 0
                    ? `${analytics.activeStreak}-day streak`
                    : "Start your streak"}
                </Badge>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="border-border/80 bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Workouts
            </CardTitle>
            <Dumbbell className="size-4 text-primary" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-16" data-slot="skeleton" />
            ) : (
              <>
                <p className="text-3xl font-bold tabular-nums text-foreground">
                  {analytics.totalWorkouts}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Logged sessions
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Reps Logged
            </CardTitle>
            <Flame className="size-4 text-emerald-400" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-20" data-slot="skeleton" />
            ) : (
              <>
                <p className="text-3xl font-bold tabular-nums text-foreground">
                  {analytics.totalReps.toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  All-time volume
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Active Streak
            </CardTitle>
            <Zap className="size-4 text-amber-400" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-16" data-slot="skeleton" />
            ) : (
              <>
                <p className="text-3xl font-bold tabular-nums text-foreground">
                  {analytics.activeStreak}
                  <span className="text-base font-medium text-muted-foreground ml-1">
                    {analytics.activeStreak === 1 ? "day" : "days"}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Best: {analytics.longestStreak}{" "}
                  {analytics.longestStreak === 1 ? "day" : "days"}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Avg Reps / Session
            </CardTitle>
            <TrendingUp className="size-4 text-sky-400" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-16" data-slot="skeleton" />
            ) : (
              <>
                <p className="text-3xl font-bold tabular-nums text-foreground">
                  {analytics.avgRepsPerSession.toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Volume intensity
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recharts Analytics Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Recent Volume BarChart */}
        <Card className="border-border/80 bg-card">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold text-foreground">
                  Recent Volume
                </CardTitle>
                <CardDescription>
                  Total reps across your latest workout sessions
                </CardDescription>
              </div>
              <BarChart3
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-[250px] w-full rounded-lg" data-slot="skeleton" />
            ) : analytics.recentVolumeData.length === 0 ? (
              <div className="flex h-[250px] flex-col items-center justify-center rounded-lg border border-dashed border-border text-center px-4">
                <p className="text-sm font-medium text-foreground">
                  No volume data yet
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Log workouts to visualize your session-by-session output.
                </p>
              </div>
            ) : (
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.recentVolumeData}
                    margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="volumeBarGradient"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop offset="0%" stopColor="#8b5cf6" stopOpacity={1} />
                        <stop
                          offset="100%"
                          stopColor="#10b981"
                          stopOpacity={0.85}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(255,255,255,0.08)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "#a1a1aa", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: "#a1a1aa", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <RechartsTooltip
                      cursor={{ fill: "rgba(255,255,255,0.05)" }}
                      contentStyle={{
                        backgroundColor: "#18181f",
                        border: "1px solid rgba(255,255,255,0.12)",
                        borderRadius: "0.75rem",
                        color: "#f4f4f5",
                        fontSize: "0.75rem",
                      }}
                      labelFormatter={(_label, payload) => {
                        const item = payload?.[0]?.payload as
                          | { title?: string; fullDate?: string }
                          | undefined;
                        return item
                          ? `${item.title} (${item.fullDate})`
                          : String(_label ?? "");
                      }}
                      formatter={(value) => [`${value} reps`, "Volume"]}
                    />
                    <Bar
                      dataKey="reps"
                      fill="url(#volumeBarGradient)"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={44}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Exercise Breakdown PieChart */}
        <Card className="border-border/80 bg-card">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold text-foreground">
                  Exercise Breakdown
                </CardTitle>
                <CardDescription>
                  Share of total reps by movement pattern
                </CardDescription>
              </div>
              <PieChartIcon
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-[250px] w-full rounded-lg" data-slot="skeleton" />
            ) : analytics.exerciseBreakdown.length === 0 ? (
              <div className="flex h-[250px] flex-col items-center justify-center rounded-lg border border-dashed border-border text-center px-4">
                <p className="text-sm font-medium text-foreground">
                  No exercises logged yet
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Complete pushups, leg raises, shoulder presses, or squats to
                  see your split.
                </p>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-center gap-4 min-h-[250px]">
                <div className="h-[210px] w-full sm:w-1/2">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analytics.exerciseBreakdown}
                        dataKey="reps"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {analytics.exerciseBreakdown.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        contentStyle={{
                          backgroundColor: "#18181f",
                          border: "1px solid rgba(255,255,255,0.12)",
                          borderRadius: "0.75rem",
                          color: "#f4f4f5",
                          fontSize: "0.75rem",
                        }}
                        formatter={(value, name) => [
                          `${value} reps`,
                          String(name),
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Clean Legend with percentages */}
                <ul className="w-full sm:w-1/2 space-y-2.5 text-sm">
                  {analytics.exerciseBreakdown.map((entry) => (
                    <li
                      key={entry.name}
                      className="flex items-center justify-between gap-2 rounded-lg bg-secondary/40 px-3 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="size-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: entry.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium text-foreground">
                          {entry.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <span className="text-xs text-muted-foreground">
                          {entry.reps.toLocaleString()} reps
                        </span>
                        <Badge
                          variant="secondary"
                          className="text-[11px] px-1.5 h-5"
                        >
                          {entry.percentage}%
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Personal Bests & Recent Sessions */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Personal Bests */}
        <Card className="border-border/80 bg-card">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold text-foreground">
                  Personal Bests
                </CardTitle>
                <CardDescription>
                  Highest single-session rep total per exercise
                </CardDescription>
              </div>
              <Trophy className="size-4 text-amber-400" aria-hidden="true" />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton
                    key={i}
                    className="h-20 w-full rounded-xl"
                    data-slot="skeleton"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {CORE_EXERCISES.map((exName) => {
                  const best = analytics.personalBests[exName];
                  const accentColor = EXERCISE_COLORS[exName] ?? "#8b5cf6";
                  return (
                    <div
                      key={exName}
                      className="rounded-xl border border-border bg-secondary/30 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="size-2 rounded-full shrink-0"
                          style={{ backgroundColor: accentColor }}
                          aria-hidden="true"
                        />
                        <span className="text-xs font-medium text-muted-foreground truncate">
                          {exName}
                        </span>
                      </div>
                      {best ? (
                        <>
                          <p className="text-2xl font-bold tabular-nums text-foreground">
                            {best.reps}
                            <span className="text-xs font-normal text-muted-foreground ml-1">
                              reps
                            </span>
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatFullDate(best.date)}
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-xl font-semibold text-muted-foreground">
                            —
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Not logged yet
                          </p>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent 5 Sessions */}
        <Card className="border-border/80 bg-card">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold text-foreground">
                  Recent Sessions
                </CardTitle>
                <CardDescription>
                  Your latest 5 workouts in chronological order
                </CardDescription>
              </div>
              <Calendar
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton
                    key={i}
                    className="h-12 w-full rounded-lg"
                    data-slot="skeleton"
                  />
                ))}
              </div>
            ) : analytics.recentSessions.length === 0 ? (
              <div className="flex h-44 flex-col items-center justify-center rounded-lg border border-dashed border-border text-center px-4">
                <p className="text-sm font-medium text-foreground">
                  No recent sessions
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Head to Workout Logger or Live Trainer to record your first
                  workout.
                </p>
              </div>
            ) : (
              <ul className="space-y-2">
                {analytics.recentSessions.map((session) => {
                  const reps = getWorkoutTotalReps(session);
                  return (
                    <li
                      key={session.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-secondary/25 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">
                          {session.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatFullDate(session.date)} ·{" "}
                          {session.exercises.length}{" "}
                          {session.exercises.length === 1
                            ? "exercise"
                            : "exercises"}
                        </p>
                      </div>
                      <Badge
                        variant="secondary"
                        className="shrink-0 tabular-nums font-semibold"
                      >
                        {reps.toLocaleString()} reps
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
