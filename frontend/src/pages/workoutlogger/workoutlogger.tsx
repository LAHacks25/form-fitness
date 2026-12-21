import { useState, useEffect, useMemo, useRef, type FormEvent } from "react";
import NumberFlow from "@number-flow/react";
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
  Zap,
  RotateCcw,
} from "lucide-react";

import { api, type Workout } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#242428] pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#8A8A93]">
            LEDGER // SESSION ARCHIVE
          </p>
          <h1 className="font-heading text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-[#F4F4F0] mt-1">
            TRAINING LOG
          </h1>
          <p className="font-mono text-xs uppercase tracking-wider text-[#8A8A93] mt-1 tabular-nums">
            {isLoading
              ? "SYNCING TRAINING LEDGER..."
              : `${workouts.length} ${workouts.length === 1 ? "ENTRY" : "ENTRIES"} RECORDED // ${filtered.length} SHOWN`}
          </p>
        </div>
        <Button
          type="button"
          onClick={openAddDialog}
          className="gap-2 self-start sm:self-auto rounded-sm bg-[#D4FF00] text-[#0A0A0B] hover:bg-[#D4FF00]/90 font-mono text-xs font-bold uppercase tracking-wider px-4 h-9 border border-[#D4FF00]"
        >
          <Plus className="size-4 stroke-[2.5]" aria-hidden="true" />
          Add Workout
        </Button>
      </div>

      {/* Flush 4-Column Hairline KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#242428] border border-[#242428] rounded-sm overflow-hidden">
        <div className="bg-[#121214] p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-[#8A8A93]">
              TOTAL SESSIONS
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
            <p className="font-mono text-3xl font-bold tabular-nums text-[#F4F4F0] leading-none">
              <AnimatedCounter value={kpis.totalSessions} />
            </p>
          )}
        </div>

        <div className="bg-[#121214] p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-[#8A8A93]">
              VOLUME REPS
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
            <p className="font-mono text-3xl font-bold tabular-nums text-[#D4FF00] leading-none">
              <AnimatedCounter value={kpis.totalReps} />
            </p>
          )}
        </div>

        <div className="bg-[#121214] p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-[#8A8A93]">
              THIS WEEK
            </span>
            <Calendar
              className="size-3.5 text-[#8A8A93] shrink-0"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <Skeleton
              className="h-9 w-14 rounded-sm bg-[#242428]"
              data-slot="skeleton"
            />
          ) : (
            <p className="font-mono text-3xl font-bold tabular-nums text-[#F4F4F0] leading-none">
              <AnimatedCounter value={kpis.sessionsThisWeek} />
            </p>
          )}
        </div>

        <div className="bg-[#121214] p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-[#8A8A93]">
              TOP MOVEMENT
            </span>
            <Trophy
              className="size-3.5 text-[#D4FF00] shrink-0"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <Skeleton
              className="h-9 w-28 rounded-sm bg-[#242428]"
              data-slot="skeleton"
            />
          ) : (
            <p className="font-heading text-2xl sm:text-[28px] font-extrabold uppercase tracking-tight truncate text-[#F4F4F0] leading-none">
              {kpis.mostTrained}
            </p>
          )}
        </div>
      </div>

      {/* Flush Hairline Filter & Search Toolbar */}
      <div
        role="search"
        aria-label="Filter logged workouts"
        className="border border-[#242428] bg-[#121214] rounded-sm overflow-hidden"
      >
        {/* Top Row: Search Input & Sort Toggle */}
        <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#242428]">
          <div className="relative flex-1 max-w-md">
            <Label htmlFor="workout-search" className="sr-only">
              Search workouts
            </Label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#8A8A93]"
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
              className="h-9 pl-9 pr-8 rounded-sm border-[#242428] bg-[#0A0A0B] font-mono text-xs text-[#F4F4F0] placeholder:text-[#8A8A93] focus-visible:border-[#D4FF00] focus-visible:ring-[#D4FF00]/40"
              placeholder="Search workouts..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-[#8A8A93] hover:text-[#F4F4F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4FF00]"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div
            className="inline-flex items-center rounded-sm border border-[#242428] bg-[#0A0A0B] p-0.5 self-start sm:self-auto"
            role="group"
            aria-label="Sort workouts"
          >
            <span className="px-2 font-mono text-[10px] uppercase tracking-widest text-[#8A8A93] hidden sm:inline-flex items-center gap-1">
              <ArrowUpDown className="size-3" aria-hidden="true" />
              SORT
            </span>
            <button
              type="button"
              aria-pressed={sortBy === "newest"}
              onClick={() => setSortBy("newest")}
              className={cn(
                "rounded-[2px] px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4FF00]",
                sortBy === "newest"
                  ? "bg-[#D4FF00] text-[#0A0A0B]"
                  : "text-[#8A8A93] hover:text-[#F4F4F0]"
              )}
            >
              Newest
            </button>
            <button
              type="button"
              aria-pressed={sortBy === "most_reps"}
              onClick={() => setSortBy("most_reps")}
              className={cn(
                "rounded-[2px] px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4FF00]",
                sortBy === "most_reps"
                  ? "bg-[#D4FF00] text-[#0A0A0B]"
                  : "text-[#8A8A93] hover:text-[#F4F4F0]"
              )}
            >
              Most Reps
            </button>
          </div>
        </div>

        {/* Bottom Row: Segmented Movement Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 bg-[#0A0A0B]">
          <div
            className="flex flex-wrap items-center gap-0"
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
                    "border-b-2 px-3 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4FF00]",
                    active
                      ? "border-[#D4FF00] bg-[#D4FF00]/[0.07] text-[#D4FF00]"
                      : "border-transparent text-[#8A8A93] hover:text-[#F4F4F0]"
                  )}
                >
                  {pill}
                </button>
              );
            })}
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#D4FF00] hover:underline px-2 py-1"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Main Content: Error / Loading / Empty / Flush Responsive Table */}
      {loadError ? (
        <div className="rounded-sm border border-[#FF453A]/40 bg-[#121214] px-6 py-12 text-center flex flex-col items-center gap-3">
          <AlertCircle className="size-8 text-[#FF453A]" />
          <div>
            <p className="font-heading text-xl uppercase tracking-tight font-bold text-[#F4F4F0]">
              {loadError}
            </p>
            <p className="font-mono text-xs text-[#8A8A93] mt-1">
              Check connection and retry ledger sync.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={loadWorkouts}
            className="gap-2 mt-1 rounded-sm border-[#242428] bg-[#0A0A0B] text-[#F4F4F0] hover:bg-[#1E1E24] font-mono text-xs uppercase tracking-wider"
          >
            <RotateCcw className="size-3.5" />
            Retry
          </Button>
        </div>
      ) : isLoading ? (
        <div
          className="rounded-sm border border-[#242428] bg-[#121214] divide-y divide-[#242428]"
          aria-busy="true"
          aria-label="Loading workouts"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-4 px-4 py-3.5"
            >
              <Skeleton
                className="h-4 w-40 rounded-sm bg-[#242428]"
                data-slot="skeleton"
              />
              <Skeleton
                className="h-5 w-44 hidden sm:block rounded-sm bg-[#242428]"
                data-slot="skeleton"
              />
              <Skeleton
                className="h-4 w-16 rounded-sm bg-[#242428]"
                data-slot="skeleton"
              />
              <Skeleton
                className="h-4 w-24 hidden md:block rounded-sm bg-[#242428]"
                data-slot="skeleton"
              />
              <Skeleton
                className="h-8 w-20 rounded-sm bg-[#242428]"
                data-slot="skeleton"
              />
            </div>
          ))}
        </div>
      ) : workouts.length === 0 ? (
        <div className="rounded-sm border border-dashed border-[#242428] bg-[#121214] px-6 py-16 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-sm border border-[#D4FF00]/40 bg-[#D4FF00]/10 text-[#D4FF00]">
            <Dumbbell className="size-5" aria-hidden="true" />
          </div>
          <p className="font-heading text-2xl font-bold uppercase tracking-tight text-[#F4F4F0]">
            No workouts logged yet
          </p>
          <p className="mt-1.5 text-sm text-[#8A8A93] max-w-md mx-auto">
            Log your first session to start tracking volume, personal bests, and
            weekly consistency.
          </p>
          <Button
            type="button"
            onClick={openAddDialog}
            className="mt-5 gap-2 rounded-sm bg-[#D4FF00] text-[#0A0A0B] hover:bg-[#D4FF00]/90 font-mono text-xs font-bold uppercase tracking-wider"
          >
            <Plus className="size-4 stroke-[2.5]" />
            Log Your First Workout
          </Button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-sm border border-[#242428] bg-[#121214] px-6 py-14 text-center">
          <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-sm border border-[#242428] bg-[#0A0A0B] text-[#8A8A93]">
            <Search className="size-4" aria-hidden="true" />
          </div>
          <p className="font-heading text-2xl font-bold uppercase tracking-tight text-[#F4F4F0]">
            No workouts match your search
          </p>
          <p className="mt-1 text-sm text-[#8A8A93]">
            Try a different title, movement filter, or clear active filters.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={clearFilters}
            className="mt-4 gap-2 rounded-sm border-[#242428] bg-[#0A0A0B] text-[#F4F4F0] hover:border-[#D4FF00] hover:text-[#D4FF00] font-mono text-xs uppercase tracking-wider"
          >
            <RotateCcw className="size-3.5" />
            Clear filters
          </Button>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="workout-table-caption"
          className="responsive-table-wrapper rounded-sm border border-[#242428] bg-[#121214]"
        >
          <table className="w-full text-sm">
            <caption id="workout-table-caption" className="sr-only">
              Logged workouts
            </caption>
            <thead className="bg-[#0A0A0B]">
              <tr className="border-b border-[#242428] font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]">
                <th
                  scope="col"
                  className="px-4 py-3 text-left font-semibold bg-[#0A0A0B]"
                >
                  Workout
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-left font-semibold bg-[#0A0A0B]"
                >
                  Exercises
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-left font-semibold bg-[#0A0A0B]"
                >
                  Total Reps
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-left font-semibold bg-[#0A0A0B]"
                >
                  Date
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-right font-semibold bg-[#0A0A0B]"
                >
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
                    className="border-b border-[#242428] last:border-0 transition-colors"
                  >
                    <th
                      scope="row"
                      className="px-4 py-3.5 text-left font-medium text-[#F4F4F0] align-middle"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-[#F4F4F0]">
                          {w.title}
                        </span>
                        {w.source === "live" && (
                          <span className="inline-flex items-center gap-1 rounded-sm border border-[#D4FF00]/40 bg-[#D4FF00]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#D4FF00]">
                            <Zap className="size-2.5" aria-hidden="true" />
                            LIVE AI
                            {typeof w.accuracy === "number"
                              ? ` · ${Math.round(w.accuracy)}%`
                              : ""}
                          </span>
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
                              className="inline-flex items-center gap-1.5 rounded-sm border border-[#242428] bg-[#0A0A0B] px-2 py-0.5 font-mono text-xs text-[#F4F4F0] whitespace-nowrap"
                            >
                              <span
                                className="size-1.5 shrink-0 bg-[#D4FF00]"
                                aria-hidden="true"
                              />
                              <span>{ex.exercise}</span>
                              <span className="text-[#8A8A93]">
                                {ex.sets}×{ex.reps}
                              </span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="font-mono text-[#8A8A93]">—</span>
                      )}
                    </td>

                    <td
                      data-label="Total Reps"
                      className="px-4 py-3.5 align-middle whitespace-nowrap"
                    >
                      <span className="font-mono font-bold tabular-nums text-[#F4F4F0]">
                        {totalReps.toLocaleString()}
                      </span>
                      <span className="ml-1.5 font-mono text-[11px] uppercase text-[#8A8A93]">
                        reps
                      </span>
                    </td>

                    <td
                      data-label="Date"
                      className="px-4 py-3.5 font-mono text-xs text-[#8A8A93] align-middle whitespace-nowrap tabular-nums"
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
                          className="h-8 gap-1.5 px-2.5 rounded-sm border-[#242428] bg-[#0A0A0B] text-[#F4F4F0] hover:border-[#F4F4F0]/40 hover:bg-[#1C1C21] font-mono text-[11px] uppercase tracking-wider"
                        >
                          <Pencil className="size-3" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setDeleteTarget(w)}
                          aria-label={`Delete ${w.title}`}
                          className="h-8 gap-1.5 px-2.5 rounded-sm border-[#FF453A]/40 bg-[#FF453A]/10 text-[#FF453A] hover:bg-[#FF453A] hover:text-[#0A0A0B] font-mono text-[11px] uppercase tracking-wider"
                        >
                          <Trash2 className="size-3" />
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
        <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-sm border-[#242428] bg-[#121214] text-[#F4F4F0]">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl font-extrabold uppercase tracking-tight text-[#F4F4F0]">
              {editingId ? "Edit Workout" : "Add Workout"}
            </DialogTitle>
            <DialogDescription className="font-mono text-xs text-[#8A8A93]">
              {editingId
                ? "Update session title, date, or movement volume below."
                : "Log a training session with sets and reps per movement."}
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
                <Label
                  htmlFor="workout-title"
                  className="font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]"
                >
                  Title <span className="text-[#FF453A]">*</span>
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
                  className="rounded-sm border-[#242428] bg-[#0A0A0B] text-[#F4F4F0] placeholder:text-[#8A8A93] focus-visible:border-[#D4FF00] focus-visible:ring-[#D4FF00]/40"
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
                    className="font-mono text-xs text-[#FF453A]"
                  >
                    {titleError}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="workout-date"
                  className="font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]"
                >
                  Date
                </Label>
                <Input
                  id="workout-date"
                  name="date"
                  type="date"
                  required
                  value={draft.date}
                  className="rounded-sm border-[#242428] bg-[#0A0A0B] font-mono text-xs text-[#F4F4F0] focus-visible:border-[#D4FF00] focus-visible:ring-[#D4FF00]/40"
                  onChange={(e) =>
                    setDraft((w) => ({ ...w, date: e.target.value }))
                  }
                />
              </div>
            </div>

            {/* Add exercise builder */}
            <fieldset className="rounded-sm border border-[#242428] bg-[#0A0A0B] p-4 space-y-3">
              <legend className="px-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#8A8A93]">
                Add Exercise
              </legend>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="space-y-1 sm:col-span-6">
                  <Label
                    htmlFor="ex-exercise"
                    className="font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]"
                  >
                    Exercise
                  </Label>
                  <div className="relative">
                    <select
                      id="ex-exercise"
                      name="exercise"
                      className="w-full h-9 appearance-none rounded-sm border border-[#242428] bg-[#121214] pl-3 pr-8 text-sm text-[#F4F4F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4FF00]"
                      value={exercise}
                      onChange={(e) => setExercise(e.target.value)}
                    >
                      {EXERCISES.map((ex) => (
                        <option
                          key={ex}
                          value={ex}
                          className="bg-[#121214] text-[#F4F4F0]"
                        >
                          {ex}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-[#8A8A93]"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <div className="space-y-1 sm:col-span-3">
                  <Label
                    htmlFor="ex-sets"
                    className="font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]"
                  >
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
                    className="rounded-sm border-[#242428] bg-[#121214] font-mono tabular-nums text-[#F4F4F0]"
                    onChange={(e) => setSets(Math.max(1, +e.target.value || 1))}
                  />
                </div>

                <div className="space-y-1 sm:col-span-3">
                  <Label
                    htmlFor="ex-reps"
                    className="font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]"
                  >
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
                    className="rounded-sm border-[#242428] bg-[#121214] font-mono tabular-nums text-[#F4F4F0]"
                    onChange={(e) => setReps(Math.max(1, +e.target.value || 1))}
                  />
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addExerciseToList}
                className="gap-1.5 rounded-sm border-[#D4FF00]/50 bg-[#D4FF00]/10 text-[#D4FF00] hover:bg-[#D4FF00] hover:text-[#0A0A0B] font-mono text-xs uppercase tracking-wider"
              >
                <Plus className="size-3.5" />
                Add Exercise
              </Button>
            </fieldset>

            {/* Added exercises list */}
            <div className="space-y-2">
              <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]">
                <span>Exercises ({draft.exercises.length})</span>
                {draft.exercises.length > 0 && (
                  <span className="tabular-nums text-[#D4FF00]">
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
                <ul className="divide-y divide-[#242428] rounded-sm border border-[#242428] bg-[#0A0A0B]">
                  {draft.exercises.map((ex, i) => (
                    <li
                      key={`${ex.exercise}-${i}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="inline-flex items-center gap-1.5 rounded-sm border border-[#242428] bg-[#121214] px-2 py-0.5 font-mono text-xs text-[#F4F4F0]">
                          <span
                            className="size-1.5 bg-[#D4FF00] shrink-0"
                            aria-hidden="true"
                          />
                          {ex.exercise}
                        </span>
                        <span className="font-mono text-xs font-semibold text-[#F4F4F0] tabular-nums">
                          {ex.sets} × {ex.reps}
                        </span>
                        <span className="font-mono text-xs text-[#8A8A93] tabular-nums">
                          ({ex.sets * ex.reps} reps)
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => removeExerciseFromList(i)}
                        aria-label={`Remove ${ex.exercise}`}
                        className="size-7 rounded-sm text-[#8A8A93] hover:text-[#FF453A] hover:bg-[#FF453A]/10"
                      >
                        <X className="size-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-sm border border-dashed border-[#242428] bg-[#0A0A0B] px-3 py-4 text-center font-mono text-xs text-[#8A8A93]">
                  No exercises added yet. Select a movement above and click Add
                  Exercise.
                </p>
              )}

              {exercisesError && (
                <p role="alert" className="font-mono text-xs text-[#FF453A]">
                  {exercisesError}
                </p>
              )}
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={isSaving}
                className="rounded-sm border-[#242428] bg-[#0A0A0B] text-[#F4F4F0] hover:bg-[#1E1E24] font-mono text-xs uppercase tracking-wider"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSaving}
                className="gap-2 rounded-sm bg-[#D4FF00] text-[#0A0A0B] hover:bg-[#D4FF00]/90 font-mono text-xs font-bold uppercase tracking-wider"
              >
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
        <AlertDialogContent className="rounded-sm border-[#242428] bg-[#121214] text-[#F4F4F0]">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-heading text-2xl font-extrabold uppercase tracking-tight text-[#F4F4F0]">
              Delete this workout?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-[#8A8A93]">
              {deleteTarget
                ? `This permanently removes "${deleteTarget.title}" from your log. This can't be undone.`
                : "This permanently removes the entry from your log. This can't be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-sm border-[#242428] bg-[#0A0A0B] text-[#F4F4F0] hover:bg-[#1E1E24] font-mono text-xs uppercase tracking-wider">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="rounded-sm bg-[#FF453A] text-[#0A0A0B] hover:bg-[#FF453A]/90 font-mono text-xs font-bold uppercase tracking-wider"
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
