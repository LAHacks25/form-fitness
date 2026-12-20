import { useState, useEffect, useMemo, useRef, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Dumbbell,
  Flame,
  Calendar,
  Trophy,
  ArrowUpDown,
  Loader2,
  ChevronDown,
  AlertCircle,
  Sparkles,
  RotateCcw,
} from "lucide-react";

import { api, type Workout } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type ExerciseEntry = Workout["exercises"][number];

type WorkoutItem = Workout & {
  source?: "live" | "manual";
  accuracy?: number;
};

const EXERCISES = [
  "Push Up",
  "Leg Raise",
  "Shoulder Press",
  "Squat",
] as const;

const FILTER_PILLS = ["All", ...EXERCISES] as const;
type ExerciseFilter = (typeof FILTER_PILLS)[number];
type SortBy = "newest" | "most_reps";

interface WorkoutDraft {
  title: string;
  exercises: ExerciseEntry[];
  date: string;
}

function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function createEmptyDraft(): WorkoutDraft {
  return {
    title: "",
    exercises: [],
    date: getTodayIso(),
  };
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

function getExerciseBadgeClasses(name: string): string {
  const normalized = normalizeExerciseName(name);
  switch (normalized) {
    case "Push Up":
      return "bg-violet-500/15 text-violet-300 border-violet-500/30";
    case "Leg Raise":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    case "Shoulder Press":
      return "bg-sky-500/15 text-sky-300 border-sky-500/30";
    case "Squat":
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    default:
      return "bg-secondary text-secondary-foreground border-border";
  }
}

function getWorkoutTotalReps(workout: Workout): number {
  return workout.exercises.reduce(
    (sum, ex) => sum + (Number(ex.sets) || 0) * (Number(ex.reps) || 0),
    0
  );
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

function formatReadableDate(dateStr: string): string {
  const date = parseLocalDate(dateStr);
  if (!date) return dateStr || "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function WorkoutLogger() {
  const [workouts, setWorkouts] = useState<WorkoutItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters & sorting
  const [query, setQuery] = useState("");
  const [exerciseFilter, setExerciseFilter] = useState<ExerciseFilter>("All");
  const [sortBy, setSortBy] = useState<SortBy>("newest");

  // Add / Edit Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<WorkoutDraft>(createEmptyDraft());
  const [exercise, setExercise] = useState<string>(EXERCISES[0]);
  const [sets, setSets] = useState<number>(3);
  const [reps, setReps] = useState<number>(12);
  const [isSaving, setIsSaving] = useState(false);

  // Validation errors (validate on submit, clear on input)
  const [titleError, setTitleError] = useState<string | null>(null);
  const [exercisesError, setExercisesError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  // AlertDialog (delete)
  const [deleteTarget, setDeleteTarget] = useState<WorkoutItem | null>(null);

  const loadWorkouts = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await api.workouts.list();
      setWorkouts(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to load workouts:", err);
      setLoadError("We couldn't load your workouts right now.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadWorkouts();
  }, []);

  // Summary KPIs
  const kpis = useMemo(() => {
    const totalSessions = workouts.length;
    let totalReps = 0;
    let sessionsThisWeek = 0;
    const exerciseRepTotals: Record<string, number> = {};

    const today = new Date();
    today.setHours(23, 59, 59, 999);
    const weekAgo = new Date(today);
    weekAgo.setDate(today.getDate() - 6);
    weekAgo.setHours(0, 0, 0, 0);

    for (const w of workouts) {
      const wDate = parseLocalDate(w.date);
      if (wDate && wDate >= weekAgo && wDate <= today) {
        sessionsThisWeek += 1;
      }
      for (const ex of w.exercises) {
        const vol = (Number(ex.sets) || 0) * (Number(ex.reps) || 0);
        totalReps += vol;
        const normalized = normalizeExerciseName(ex.exercise);
        exerciseRepTotals[normalized] =
          (exerciseRepTotals[normalized] || 0) + vol;
      }
    }

    let mostTrained = "—";
    let topVolume = 0;
    for (const [name, vol] of Object.entries(exerciseRepTotals)) {
      if (vol > topVolume) {
        topVolume = vol;
        mostTrained = name;
      }
    }

    return { totalSessions, totalReps, sessionsThisWeek, mostTrained };
  }, [workouts]);

  // REF-11: filter + sort always feeds filtered.map, never workouts.map
  const filtered = useMemo(() => {
    const trimmedQuery = query.trim().toLowerCase();

    const matches = workouts.filter((w) => {
      const matchesQuery =
        !trimmedQuery ||
        w.title.toLowerCase().includes(trimmedQuery) ||
        w.exercises.some((ex) =>
          ex.exercise.toLowerCase().includes(trimmedQuery)
        );

      const matchesExercise =
        exerciseFilter === "All" ||
        w.exercises.some(
          (ex) => normalizeExerciseName(ex.exercise) === exerciseFilter
        );

      return matchesQuery && matchesExercise;
    });

    return [...matches].sort((a, b) => {
      if (sortBy === "most_reps") {
        const diff = getWorkoutTotalReps(b) - getWorkoutTotalReps(a);
        if (diff !== 0) return diff;
      }
      const dateA = parseLocalDate(a.date)?.getTime() ?? 0;
      const dateB = parseLocalDate(b.date)?.getTime() ?? 0;
      return dateB - dateA;
    });
  }, [workouts, query, exerciseFilter, sortBy]);

  function openAddDialog() {
    setEditingId(null);
    setDraft(createEmptyDraft());
    setExercise(EXERCISES[0]);
    setSets(3);
    setReps(12);
    setTitleError(null);
    setExercisesError(null);
    setDialogOpen(true);
  }

  function openEditDialog(workout: Workout) {
    setEditingId(workout.id);
    setDraft({
      title: workout.title,
      exercises: workout.exercises.map((ex) => ({ ...ex })),
      date: workout.date || getTodayIso(),
    });
    setExercise(EXERCISES[0]);
    setSets(3);
    setReps(12);
    setTitleError(null);
    setExercisesError(null);
    setDialogOpen(true);
  }

  function addExerciseToList() {
    const safeSets = Math.max(1, Math.min(50, Math.round(sets) || 1));
    const safeReps = Math.max(1, Math.min(500, Math.round(reps) || 1));

    setDraft((prev) => ({
      ...prev,
      exercises: [
        ...prev.exercises,
        { exercise, sets: safeSets, reps: safeReps },
      ],
    }));
    setExercisesError(null);
  }

  function removeExerciseFromList(indexToRemove: number) {
    setDraft((prev) => ({
      ...prev,
      exercises: prev.exercises.filter((_, idx) => idx !== indexToRemove),
    }));
  }

  async function handleSaveWorkout(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isSaving) return;

    const trimmedTitle = draft.title.trim();
    let hasError = false;

    if (!trimmedTitle) {
      setTitleError("Please enter a workout title.");
      hasError = true;
    } else {
      setTitleError(null);
    }

    if (draft.exercises.length === 0) {
      setExercisesError("Add at least one exercise before saving.");
      hasError = true;
    } else {
      setExercisesError(null);
    }

    if (hasError) {
      if (!trimmedTitle) {
        titleInputRef.current?.focus();
      }
      return;
    }

    const payload = {
      title: trimmedTitle,
      exercises: draft.exercises,
      date: draft.date || getTodayIso(),
    };

    setIsSaving(true);
    try {
      if (editingId) {
        const updated = await api.workouts.update(editingId, payload);
        setWorkouts((prev) =>
          prev.map((w) => (w.id === editingId ? updated : w))
        );
        toast.success("Workout updated");
      } else {
        const created = await api.workouts.create(payload);
        setWorkouts((prev) => [created, ...prev]);
        toast.success("Workout logged!");
      }
      setDialogOpen(false);
    } catch (err) {
      console.error("Failed to save workout:", err);
      toast.error("Couldn't save your workout. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteConfirmed() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const previous = workouts;

    setDeleteTarget(null);
    setWorkouts((ws) => ws.filter((w) => w.id !== target.id));

    try {
      await api.workouts.delete(target.id);
      toast.success(`Deleted "${target.title}"`);
    } catch (err) {
      console.error("Failed to delete workout:", err);
      setWorkouts(previous);
      toast.error("Couldn't delete workout. Please try again.");
    }
  }

  function clearFilters() {
    setQuery("");
    setExerciseFilter("All");
  }

  const hasActiveFilters = query.trim().length > 0 || exerciseFilter !== "All";

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-6xl mx-auto">
      {/* Header row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Workout Logger
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Track sets, reps, and live AI sessions in one searchable log.
          </p>
        </div>
        <Button
          type="button"
          onClick={openAddDialog}
          className="gap-2 self-start sm:self-auto shadow-md shadow-primary/20"
        >
          <Plus className="size-4" />
          Add Workout
        </Button>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="border-border/80 bg-card/90">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Sessions
            </CardTitle>
            <Dumbbell className="size-4 text-primary" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-7 w-14" data-slot="skeleton" />
            ) : (
              <p className="text-2xl font-bold tabular-nums text-foreground">
                {kpis.totalSessions}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card/90">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Reps Volume
            </CardTitle>
            <Flame className="size-4 text-emerald-400" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-7 w-20" data-slot="skeleton" />
            ) : (
              <p className="text-2xl font-bold tabular-nums text-foreground">
                {kpis.totalReps.toLocaleString()}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card/90">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Sessions This Week
            </CardTitle>
            <Calendar className="size-4 text-sky-400" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-7 w-12" data-slot="skeleton" />
            ) : (
              <p className="text-2xl font-bold tabular-nums text-foreground">
                {kpis.sessionsThisWeek}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card/90">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Most Trained
            </CardTitle>
            <Trophy className="size-4 text-amber-400" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-7 w-28" data-slot="skeleton" />
            ) : (
              <p className="text-xl font-bold truncate text-foreground">
                {kpis.mostTrained}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Search, Filter Pills & Sort Toolbar */}
      <div
        role="search"
        aria-label="Filter logged workouts"
        className="space-y-3"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Accessible search input */}
          <div className="relative flex-1 max-w-md">
            <Label htmlFor="workout-search" className="sr-only">
              Search workouts
            </Label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="workout-search"
              name="q"
              type="search"
              enterKeyHint="search"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className="pl-9 pr-8 bg-card"
              placeholder="Search workouts..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Sort toggle */}
          <div
            className="inline-flex items-center rounded-lg border border-border bg-card p-1 self-start sm:self-auto"
            role="group"
            aria-label="Sort workouts"
          >
            <span className="px-2 text-xs text-muted-foreground hidden sm:inline-flex items-center gap-1">
              <ArrowUpDown className="size-3.5" aria-hidden="true" />
              Sort:
            </span>
            <button
              type="button"
              aria-pressed={sortBy === "newest"}
              onClick={() => setSortBy("newest")}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                sortBy === "newest"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Newest
            </button>
            <button
              type="button"
              aria-pressed={sortBy === "most_reps"}
              onClick={() => setSortBy("most_reps")}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                sortBy === "most_reps"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Most Reps
            </button>
          </div>
        </div>

        {/* Exercise filter pills */}
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filter by exercise"
        >
          {FILTER_PILLS.map((pill) => {
            const active = exerciseFilter === pill;
            return (
              <button
                key={pill}
                type="button"
                aria-pressed={active}
                onClick={() => setExerciseFilter(pill)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-primary bg-primary/20 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-border/80 hover:text-foreground"
                )}
              >
                {pill}
              </button>
            );
          })}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-primary hover:underline ml-1"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Main content: Loading / Error / Empty / Responsive Table */}
      {loadError ? (
        <Card className="border-destructive/40 bg-card">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center gap-3">
            <AlertCircle className="size-8 text-destructive" />
            <div>
              <p className="font-semibold text-foreground">{loadError}</p>
              <p className="text-sm text-muted-foreground mt-1">
                Please check your connection and try again.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={loadWorkouts}
              className="gap-2 mt-1"
            >
              <RotateCcw className="size-4" />
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : isLoading ? (
        <div
          className="rounded-xl border border-border bg-card p-4 space-y-3"
          aria-busy="true"
          aria-label="Loading workouts"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-4 py-2 border-b border-border/60 last:border-0"
            >
              <Skeleton className="h-4 w-40" data-slot="skeleton" />
              <Skeleton className="h-5 w-44 hidden sm:block" data-slot="skeleton" />
              <Skeleton className="h-4 w-16" data-slot="skeleton" />
              <Skeleton className="h-4 w-24 hidden md:block" data-slot="skeleton" />
              <Skeleton className="h-8 w-20" data-slot="skeleton" />
            </div>
          ))}
        </div>
      ) : workouts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/60 px-6 py-16 text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-primary/15 text-primary">
            <Dumbbell className="size-6" aria-hidden="true" />
          </div>
          <p className="text-lg font-semibold text-foreground">
            No workouts logged yet
          </p>
          <p className="mt-1 text-sm text-muted-foreground max-w-md mx-auto">
            Log your first session to start tracking your volume, personal
            bests, and weekly consistency.
          </p>
          <Button
            type="button"
            onClick={openAddDialog}
            className="mt-5 gap-2"
          >
            <Plus className="size-4" />
            Log Your First Workout
          </Button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card px-6 py-14 text-center">
          <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <Search className="size-5" aria-hidden="true" />
          </div>
          <p className="text-lg font-semibold text-foreground">
            No workouts match your search
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Try a different title, exercise filter, or clear your active
            filters.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={clearFilters}
            className="mt-4 gap-2"
          >
            <RotateCcw className="size-4" />
            Clear filters
          </Button>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="workout-table-caption"
          className="responsive-table-wrapper rounded-xl border border-border bg-card"
        >
          <table className="w-full text-sm">
            <caption id="workout-table-caption" className="sr-only">
              Logged workouts
            </caption>
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  Workout
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  Exercises
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  Total Reps
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  Date
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {/* Render rows from filtered (REF-11 — never workouts.map) */}
              {filtered.map((w) => {
                const totalReps = getWorkoutTotalReps(w);
                return (
                  <tr
                    key={w.id}
                    className="border-b border-border/60 last:border-0 hover:bg-muted/30 transition-colors"
                  >
                    <th
                      scope="row"
                      className="px-4 py-3.5 text-left font-medium text-foreground align-middle"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{w.title}</span>
                        {w.source === "live" && (
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 h-4 border-emerald-500/40 bg-emerald-500/10 text-emerald-300 gap-1"
                          >
                            <Sparkles className="size-2.5" />
                            Live AI
                            {typeof w.accuracy === "number"
                              ? ` · ${Math.round(w.accuracy)}%`
                              : ""}
                          </Badge>
                        )}
                      </div>
                    </th>

                    <td
                      data-label="Exercises"
                      className="px-4 py-3.5 align-middle"
                    >
                      {w.exercises.length > 0 ? (
                        <div className="flex flex-wrap justify-end sm:justify-start gap-1.5">
                          {w.exercises.map((ex, idx) => (
                            <span
                              key={`${w.id}-ex-${idx}`}
                              className={cn(
                                "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
                                getExerciseBadgeClasses(ex.exercise)
                              )}
                            >
                              {ex.exercise} · {ex.sets}×{ex.reps}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>

                    <td
                      data-label="Total Reps"
                      className="px-4 py-3.5 align-middle whitespace-nowrap"
                    >
                      <span className="font-semibold tabular-nums text-foreground">
                        {totalReps.toLocaleString()}
                      </span>
                      <span className="ml-1 text-xs text-muted-foreground">
                        reps
                      </span>
                    </td>

                    <td
                      data-label="Date"
                      className="px-4 py-3.5 text-muted-foreground align-middle whitespace-nowrap"
                    >
                      {formatReadableDate(w.date)}
                    </td>

                    <td
                      data-label="Actions"
                      className="px-4 py-3.5 text-right align-middle whitespace-nowrap"
                    >
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEditDialog(w)}
                          aria-label={`Edit ${w.title}`}
                          className="h-8 gap-1.5 px-2.5"
                        >
                          <Pencil className="size-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => setDeleteTarget(w)}
                          aria-label={`Delete ${w.title}`}
                          className="h-8 gap-1.5 px-2.5"
                        >
                          <Trash2 className="size-3.5" />
                          <span>Delete</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Workout Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Edit Workout" : "Add Workout"}
            </DialogTitle>
            <DialogDescription>
              {editingId
                ? "Update the workout title, date, or exercises below."
                : "Log a training session with sets and reps for each exercise."}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSaveWorkout}
            noValidate
            className="space-y-4"
            aria-label={editingId ? "Edit workout form" : "Add workout form"}
          >
            {/* Title & Date */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="workout-title">
                  Title <span className="text-destructive">*</span>
                </Label>
                <Input
                  ref={titleInputRef}
                  id="workout-title"
                  name="title"
                  required
                  placeholder="e.g., Upper Body Strength"
                  value={draft.title}
                  aria-invalid={titleError ? "true" : undefined}
                  aria-describedby={
                    titleError ? "workout-title-error" : undefined
                  }
                  onChange={(e) => {
                    setDraft((w) => ({ ...w, title: e.target.value }));
                    if (titleError && e.target.value.trim()) {
                      setTitleError(null);
                    }
                  }}
                />
                {titleError && (
                  <p
                    id="workout-title-error"
                    role="alert"
                    className="text-xs text-destructive"
                  >
                    {titleError}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="workout-date">Date</Label>
                <Input
                  id="workout-date"
                  name="date"
                  type="date"
                  required
                  value={draft.date}
                  onChange={(e) =>
                    setDraft((w) => ({ ...w, date: e.target.value }))
                  }
                />
              </div>
            </div>

            {/* Add exercise builder */}
            <fieldset className="rounded-xl border border-border bg-secondary/25 p-4 space-y-3">
              <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Add Exercise
              </legend>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="space-y-1 sm:col-span-6">
                  <Label htmlFor="ex-exercise" className="text-xs">
                    Exercise
                  </Label>
                  <div className="relative">
                    <select
                      id="ex-exercise"
                      name="exercise"
                      className="w-full h-9 appearance-none rounded-lg border border-input bg-card pl-3 pr-8 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      value={exercise}
                      onChange={(e) => setExercise(e.target.value)}
                    >
                      {EXERCISES.map((ex) => (
                        <option
                          key={ex}
                          value={ex}
                          className="bg-popover text-popover-foreground"
                        >
                          {ex}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <div className="space-y-1 sm:col-span-3">
                  <Label htmlFor="ex-sets" className="text-xs">
                    Sets
                  </Label>
                  <Input
                    id="ex-sets"
                    name="sets"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={50}
                    value={sets}
                    onChange={(e) => setSets(Math.max(1, +e.target.value || 1))}
                  />
                </div>

                <div className="space-y-1 sm:col-span-3">
                  <Label htmlFor="ex-reps" className="text-xs">
                    Reps
                  </Label>
                  <Input
                    id="ex-reps"
                    name="reps"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={500}
                    value={reps}
                    onChange={(e) => setReps(Math.max(1, +e.target.value || 1))}
                  />
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addExerciseToList}
                className="gap-1.5"
              >
                <Plus className="size-3.5" />
                Add Exercise
              </Button>
            </fieldset>

            {/* Added exercises list */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-medium">
                  Exercises ({draft.exercises.length})
                </span>
                {draft.exercises.length > 0 && (
                  <span className="tabular-nums">
                    Total:{" "}
                    {draft.exercises.reduce(
                      (sum, ex) => sum + ex.sets * ex.reps,
                      0
                    )}{" "}
                    reps
                  </span>
                )}
              </div>

              {draft.exercises.length > 0 ? (
                <ul className="space-y-1.5 rounded-xl border border-border bg-card/70 p-2.5">
                  {draft.exercises.map((ex, i) => (
                    <li
                      key={`${ex.exercise}-${i}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-secondary/40 px-3 py-2 text-sm"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
                            getExerciseBadgeClasses(ex.exercise)
                          )}
                        >
                          {ex.exercise}
                        </span>
                        <span className="text-foreground font-medium tabular-nums">
                          {ex.sets} × {ex.reps}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          ({ex.sets * ex.reps} reps)
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => removeExerciseFromList(i)}
                        aria-label={`Remove ${ex.exercise}`}
                        className="size-7 text-muted-foreground hover:text-destructive"
                      >
                        <X className="size-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                  No exercises added yet. Select an exercise above and click Add
                  Exercise.
                </p>
              )}

              {exercisesError && (
                <p role="alert" className="text-xs text-destructive">
                  {exercisesError}
                </p>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving} className="gap-2">
                {isSaving && <Loader2 className="size-4 animate-spin" />}
                {isSaving
                  ? "Saving..."
                  : editingId
                    ? "Save Changes"
                    : "Save Workout"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation AlertDialog */}
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this workout?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `This permanently removes "${deleteTarget.title}" from your log. This can't be undone.`
                : "This permanently removes the entry from your log. This can't be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDeleteConfirmed}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
