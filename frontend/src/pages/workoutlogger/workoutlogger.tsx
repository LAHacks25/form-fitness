import {
  useState,
  useEffect,
  useMemo,
  useRef,
  type FormEvent,
  type ChangeEvent,
} from "react";
import NumberFlow from "@number-flow/react";
import { toast } from "sonner";
import {
  Plus,
  Minus,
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
  RotateCcw,
  Download,
  Upload,
  FileSpreadsheet,
  FileJson,
  Target,
} from "lucide-react";

import { api, type Workout } from "@/lib/api";
import {
  WORKOUT_TEMPLATES,
  MIN_WEEKLY_GOAL,
  MAX_WEEKLY_GOAL,
  computeWeeklyProgress,
  downloadTextFile,
  getWeeklyGoal,
  parseJsonBackup,
  setWeeklyGoal,
  workoutsToCsv,
  workoutsToJsonBackup,
  type WorkoutTemplate,
} from "@/lib/dataPortability";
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

async function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === "function") {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read selected file."));
    reader.readAsText(file);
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

  // Weekly goal & data portability state
  const [weeklyGoal, setWeeklyGoalState] = useState<number>(() =>
    getWeeklyGoal()
  );
  const [dataMenuOpen, setDataMenuOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dataMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dataMenuOpen) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        dataMenuRef.current &&
        !dataMenuRef.current.contains(event.target as Node)
      ) {
        setDataMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDataMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [dataMenuOpen]);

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

  const weeklyProgress = useMemo(
    () => computeWeeklyProgress(workouts, weeklyGoal),
    [workouts, weeklyGoal]
  );

  // Summary KPIs
  const kpis = useMemo(() => {
    const totalSessions = workouts.length;
    let totalReps = 0;
    const exerciseRepTotals: Record<string, number> = {};

    for (const w of workouts) {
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

    return {
      totalSessions,
      totalReps,
      sessionsThisWeek: weeklyProgress.completedThisWeek,
      mostTrained,
    };
  }, [workouts, weeklyProgress.completedThisWeek]);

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

  function applyWorkoutTemplate(template: WorkoutTemplate) {
    setDraft((prev) => ({
      ...prev,
      title: template.title,
      exercises: template.exercises.map((ex) => ({ ...ex })),
    }));
    setTitleError(null);
    setExercisesError(null);
  }

  function adjustWeeklyGoal(delta: number) {
    const saved = setWeeklyGoal(weeklyGoal + delta);
    setWeeklyGoalState(saved);
  }

  function handleExportCsv() {
    setDataMenuOpen(false);
    const csv = workoutsToCsv(workouts);
    downloadTextFile(
      `form-fitness-workouts-${getTodayIso()}.csv`,
      csv,
      "text/csv;charset=utf-8;"
    );
    toast.success(
      workouts.length === 1
        ? "Exported 1 workout to CSV"
        : `Exported ${workouts.length} workouts to CSV`
    );
  }

  function handleExportJson() {
    setDataMenuOpen(false);
    const json = workoutsToJsonBackup(workouts, weeklyGoal);
    downloadTextFile(
      `form-fitness-backup-${getTodayIso()}.json`,
      json,
      "application/json;charset=utf-8;"
    );
    toast.success("Backup JSON downloaded");
  }

  function handleTriggerImport() {
    setDataMenuOpen(false);
    fileInputRef.current?.click();
  }

  async function handleImportFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    try {
      const raw = await readFileAsText(file);
      const parsed = parseJsonBackup(raw);

      if (parsed.weeklyGoal !== undefined) {
        const savedGoal = setWeeklyGoal(parsed.weeklyGoal);
        setWeeklyGoalState(savedGoal);
      }

      const imported: WorkoutItem[] = [];
      for (const item of parsed.workouts) {
        const created = await api.workouts.create(item);
        imported.push(created);
      }

      if (imported.length > 0) {
        setWorkouts((prev) => [...imported, ...prev]);
      }

      toast.success(
        imported.length === 1
          ? "Imported 1 workout from backup"
          : `Imported ${imported.length} workouts from backup`
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Couldn't import that backup file.";
      toast.error(message);
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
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
    <div className="space-y-8 p-6 sm:p-8 max-w-6xl mx-auto">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
            Workout Log
          </h1>
          <p className="text-sm text-muted-foreground mt-1 tabular-nums">
            {isLoading
              ? "Loading your sessions..."
              : `${workouts.length} ${workouts.length === 1 ? "session" : "sessions"} logged${hasActiveFilters ? ` · ${filtered.length} shown` : ""}`}
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFileChange}
            className="sr-only"
            aria-label="Import workouts JSON file"
          />

          <div ref={dataMenuRef} className="relative">
            <Button
              type="button"
              variant="outline"
              disabled={isImporting}
              aria-haspopup="menu"
              aria-expanded={dataMenuOpen}
              onClick={() => setDataMenuOpen((open) => !open)}
              className="gap-1.5 rounded-lg border-border bg-card text-foreground hover:bg-secondary h-9 px-3 text-sm font-medium"
            >
              {isImporting ? (
                <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
              ) : (
                <Download
                  className="size-3.5 text-muted-foreground"
                  aria-hidden="true"
                />
              )}
              <span>Data</span>
              <ChevronDown
                className="size-3.5 text-muted-foreground"
                aria-hidden="true"
              />
            </Button>

            {dataMenuOpen && (
              <div
                role="menu"
                aria-label="Workout data actions"
                className="absolute right-0 z-50 mt-1.5 w-44 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleExportCsv}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                >
                  <FileSpreadsheet
                    className="size-3.5 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleExportJson}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                >
                  <FileJson
                    className="size-3.5 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span>Backup JSON</span>
                </button>
                <div className="-mx-1 my-1 h-px bg-border" role="separator" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleTriggerImport}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                >
                  <Upload
                    className="size-3.5 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span>Import JSON</span>
                </button>
              </div>
            )}
          </div>

          <Button
            type="button"
            onClick={openAddDialog}
            className="gap-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 font-medium px-4 h-9"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add Workout
          </Button>
        </div>
      </div>

      {/* Airy 4-Column Summary Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-border bg-card p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Total sessions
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
            <p className="text-2xl font-mono font-semibold tabular-nums text-foreground leading-none">
              <AnimatedCounter value={kpis.totalSessions} />
            </p>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Total reps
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
            <p className="text-2xl font-mono font-semibold tabular-nums text-foreground leading-none">
              <AnimatedCounter value={kpis.totalReps} />
            </p>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              This week
            </span>
            <Calendar
              className="size-4 text-muted-foreground/70 shrink-0"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <Skeleton
              className="h-8 w-14 rounded-md bg-secondary"
              data-slot="skeleton"
            />
          ) : (
            <p className="text-2xl font-mono font-semibold tabular-nums text-foreground leading-none">
              <AnimatedCounter value={kpis.sessionsThisWeek} />
            </p>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Top exercise
            </span>
            <Trophy
              className="size-4 text-muted-foreground/70 shrink-0"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <Skeleton
              className="h-8 w-28 rounded-md bg-secondary"
              data-slot="skeleton"
            />
          ) : (
            <p className="text-xl sm:text-2xl font-semibold tracking-tight truncate text-foreground leading-none">
              {kpis.mostTrained}
            </p>
          )}
        </div>
      </div>

      {/* Subtle Inline Weekly Goal Progress Bar */}
      <div
        aria-label="Weekly training goal"
        className="rounded-xl border border-border bg-card px-4 py-3.5 sm:px-5 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Target
              className="size-3.5 text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <span className="font-medium text-foreground">Weekly goal</span>
            <span className="text-muted-foreground">·</span>
            <span className="font-mono tabular-nums text-muted-foreground">
              {weeklyProgress.completedThisWeek} of {weeklyProgress.goal}{" "}
              sessions this week
            </span>
            {weeklyProgress.completedThisWeek >= weeklyProgress.goal && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/70 px-2 py-0.5 text-[11px] font-medium text-foreground">
                <span
                  className="size-1.5 rounded-full bg-[#B8E600]"
                  aria-hidden="true"
                />
                Goal met
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground hidden sm:inline">
              Target
            </span>
            <div
              role="group"
              aria-label="Adjust weekly goal"
              className="inline-flex items-center rounded-lg border border-border bg-background p-0.5"
            >
              <button
                type="button"
                onClick={() => adjustWeeklyGoal(-1)}
                disabled={weeklyGoal <= MIN_WEEKLY_GOAL}
                aria-label="Decrease weekly goal"
                className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Minus className="size-3" aria-hidden="true" />
              </button>
              <span className="px-2 font-mono text-xs font-medium tabular-nums text-foreground">
                {weeklyGoal}
                <span className="text-muted-foreground font-sans font-normal">
                  {" "}
                  days
                </span>
              </span>
              <button
                type="button"
                onClick={() => adjustWeeklyGoal(1)}
                disabled={weeklyGoal >= MAX_WEEKLY_GOAL}
                aria-label="Increase weekly goal"
                className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Plus className="size-3" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div
          role="progressbar"
          aria-label="Weekly goal progress"
          aria-valuenow={weeklyProgress.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 w-full overflow-hidden rounded-full bg-secondary"
        >
          <div
            className="h-full rounded-full bg-[#B8E600] transition-all duration-300"
            style={{ width: `${weeklyProgress.percent}%` }}
          />
        </div>
      </div>

      {/* Clean Search, Filter & Sort Toolbar */}
      <div
        role="search"
        aria-label="Filter logged workouts"
        className="space-y-3"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-sm">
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
              className="h-9 pl-9 pr-8 rounded-lg border-border bg-card text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
              placeholder="Search workouts..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div
            className="inline-flex items-center rounded-lg border border-border bg-card p-0.5 self-start sm:self-auto"
            role="group"
            aria-label="Sort workouts"
          >
            <ArrowUpDown
              className="size-3.5 text-muted-foreground ml-2 mr-1.5 hidden sm:block"
              aria-hidden="true"
            />
            <button
              type="button"
              aria-pressed={sortBy === "newest"}
              onClick={() => setSortBy("newest")}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                sortBy === "newest"
                  ? "bg-secondary text-foreground"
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
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                sortBy === "most_reps"
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Most Reps
            </button>
          </div>
        </div>

        {/* Subtle Pill Filter Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex flex-wrap items-center gap-1.5"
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
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground hover:bg-secondary/60"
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
              className="text-xs font-medium text-muted-foreground hover:text-foreground px-2 py-1 transition-colors"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Main Content: Error / Loading / Empty / Clean Responsive Table */}
      {loadError ? (
        <div className="rounded-xl border border-destructive/30 bg-card px-6 py-12 text-center flex flex-col items-center gap-3">
          <AlertCircle className="size-8 text-destructive" />
          <div>
            <p className="text-base font-semibold text-foreground">
              {loadError}
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              Check your connection and try loading your workouts again.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={loadWorkouts}
            className="gap-2 mt-1 rounded-lg border-border bg-background text-foreground hover:bg-secondary"
          >
            <RotateCcw className="size-3.5" />
            Retry
          </Button>
        </div>
      ) : isLoading ? (
        <div
          className="rounded-xl border border-border bg-card divide-y divide-border"
          aria-busy="true"
          aria-label="Loading workouts"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-4 px-5 py-4"
            >
              <Skeleton
                className="h-4 w-40 rounded-md bg-secondary"
                data-slot="skeleton"
              />
              <Skeleton
                className="h-5 w-44 hidden sm:block rounded-md bg-secondary"
                data-slot="skeleton"
              />
              <Skeleton
                className="h-4 w-16 rounded-md bg-secondary"
                data-slot="skeleton"
              />
              <Skeleton
                className="h-4 w-24 hidden md:block rounded-md bg-secondary"
                data-slot="skeleton"
              />
              <Skeleton
                className="h-8 w-20 rounded-md bg-secondary"
                data-slot="skeleton"
              />
            </div>
          ))}
        </div>
      ) : workouts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full border border-border bg-secondary text-muted-foreground">
            <Dumbbell className="size-5" aria-hidden="true" />
          </div>
          <p className="text-lg font-semibold text-foreground">
            No workouts logged yet
          </p>
          <p className="mt-1.5 text-sm text-muted-foreground max-w-md mx-auto">
            Log your first session to start tracking volume, personal bests, and
            weekly consistency.
          </p>
          <Button
            type="button"
            onClick={openAddDialog}
            className="mt-5 gap-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 font-medium"
          >
            <Plus className="size-4" />
            Log Your First Workout
          </Button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card px-6 py-14 text-center">
          <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-full border border-border bg-secondary text-muted-foreground">
            <Search className="size-4" aria-hidden="true" />
          </div>
          <p className="text-base font-semibold text-foreground">
            No workouts match your search
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Try a different title, exercise filter, or clear active filters.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={clearFilters}
            className="mt-4 gap-2 rounded-lg border-border bg-background text-foreground hover:bg-secondary"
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
          className="responsive-table-wrapper rounded-xl! border border-border bg-card"
        >
          <table className="w-full text-sm">
            <caption id="workout-table-caption" className="sr-only">
              Logged workouts
            </caption>
            <thead className="bg-card">
              <tr className="border-b border-border">
                <th
                  scope="col"
                  className="px-5 py-3.5 text-left font-sans! text-xs! font-medium! normal-case! tracking-normal! text-muted-foreground bg-card"
                >
                  Workout
                </th>
                <th
                  scope="col"
                  className="px-5 py-3.5 text-left font-sans! text-xs! font-medium! normal-case! tracking-normal! text-muted-foreground bg-card"
                >
                  Exercises
                </th>
                <th
                  scope="col"
                  className="px-5 py-3.5 text-left font-sans! text-xs! font-medium! normal-case! tracking-normal! text-muted-foreground bg-card"
                >
                  Total reps
                </th>
                <th
                  scope="col"
                  className="px-5 py-3.5 text-left font-sans! text-xs! font-medium! normal-case! tracking-normal! text-muted-foreground bg-card"
                >
                  Date
                </th>
                <th
                  scope="col"
                  className="px-5 py-3.5 text-right font-sans! text-xs! font-medium! normal-case! tracking-normal! text-muted-foreground bg-card"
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
                    className="border-b border-border last:border-0 transition-colors"
                  >
                    <th
                      scope="row"
                      className="px-5 py-4 text-left font-medium text-foreground align-middle"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-foreground">
                          {w.title}
                        </span>
                        {w.source === "live" && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/70 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                            <span
                              className="size-1.5 rounded-full bg-[#B8E600]"
                              aria-hidden="true"
                            />
                            Live AI
                            {typeof w.accuracy === "number"
                              ? ` · ${Math.round(w.accuracy)}%`
                              : ""}
                          </span>
                        )}
                      </div>
                    </th>

                    <td
                      data-label="Exercises"
                      className="px-5 py-4 align-middle"
                    >
                      {w.exercises.length > 0 ? (
                        <div className="flex flex-wrap justify-end sm:justify-start gap-1.5">
                          {w.exercises.map((ex, idx) => (
                            <span
                              key={`${w.id}-ex-${idx}`}
                              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary/50 px-2.5 py-1 text-xs text-foreground whitespace-nowrap"
                            >
                              <span>{ex.exercise}</span>
                              <span className="font-mono text-muted-foreground">
                                {ex.sets}×{ex.reps}
                              </span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>

                    <td
                      data-label="Total reps"
                      className="px-5 py-4 align-middle whitespace-nowrap"
                    >
                      <span className="font-mono text-sm font-medium tabular-nums text-foreground">
                        {totalReps.toLocaleString()}
                      </span>
                      <span className="ml-1 text-xs text-muted-foreground">
                        reps
                      </span>
                    </td>

                    <td
                      data-label="Date"
                      className="px-5 py-4 text-xs text-muted-foreground align-middle whitespace-nowrap tabular-nums"
                    >
                      {formatReadableDate(w.date)}
                    </td>

                    <td
                      data-label="Actions"
                      className="px-5 py-4 text-right align-middle whitespace-nowrap"
                    >
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditDialog(w)}
                          aria-label={`Edit ${w.title}`}
                          className="h-8 gap-1.5 px-2.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary text-xs font-medium"
                        >
                          <Pencil className="size-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteTarget(w)}
                          aria-label={`Delete ${w.title}`}
                          className="h-8 gap-1.5 px-2.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 text-xs font-medium"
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
        <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-xl border-border bg-card text-foreground">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold tracking-tight text-foreground">
              {editingId ? "Edit Workout" : "Add Workout"}
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {editingId
                ? "Update the title, date, or exercises for this session."
                : "Log a workout with sets and reps for each exercise."}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSaveWorkout}
            noValidate
            className="space-y-5"
            aria-label={editingId ? "Edit workout form" : "Add workout form"}
          >
            {/* Quick Templates (Add mode only) */}
            {!editingId && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Quick templates
                </p>
                <div
                  role="group"
                  aria-label="Quick workout templates"
                  className="flex flex-wrap gap-1.5"
                >
                  {WORKOUT_TEMPLATES.map((template) => {
                    const isSelected = draft.title === template.title;
                    return (
                      <button
                        key={template.id}
                        type="button"
                        onClick={() => applyWorkoutTemplate(template)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          isSelected
                            ? "border-[#B8E600]/60 bg-secondary text-foreground"
                            : "border-border bg-background/60 text-muted-foreground hover:text-foreground hover:bg-secondary/60"
                        )}
                      >
                        {template.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Title & Date */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label
                  htmlFor="workout-title"
                  className="text-xs font-medium text-muted-foreground"
                >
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
                  className="rounded-lg border-border bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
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
                <Label
                  htmlFor="workout-date"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Date
                </Label>
                <Input
                  id="workout-date"
                  name="date"
                  type="date"
                  required
                  value={draft.date}
                  className="rounded-lg border-border bg-background font-mono text-xs text-foreground focus-visible:ring-1 focus-visible:ring-ring"
                  onChange={(e) =>
                    setDraft((w) => ({ ...w, date: e.target.value }))
                  }
                />
              </div>
            </div>

            {/* Add exercise builder */}
            <fieldset className="rounded-xl border border-border bg-background/60 p-4 space-y-3">
              <legend className="px-1.5 text-xs font-medium text-muted-foreground">
                Add Exercise
              </legend>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="space-y-1 sm:col-span-6">
                  <Label
                    htmlFor="ex-exercise"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Exercise
                  </Label>
                  <div className="relative">
                    <select
                      id="ex-exercise"
                      name="exercise"
                      className="w-full h-9 appearance-none rounded-lg border border-border bg-card pl-3 pr-8 text-sm text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      value={exercise}
                      onChange={(e) => setExercise(e.target.value)}
                    >
                      {EXERCISES.map((ex) => (
                        <option
                          key={ex}
                          value={ex}
                          className="bg-card text-foreground"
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
                  <Label
                    htmlFor="ex-sets"
                    className="text-xs font-medium text-muted-foreground"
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
                    className="rounded-lg border-border bg-card font-mono tabular-nums text-foreground"
                    onChange={(e) => setSets(Math.max(1, +e.target.value || 1))}
                  />
                </div>

                <div className="space-y-1 sm:col-span-3">
                  <Label
                    htmlFor="ex-reps"
                    className="text-xs font-medium text-muted-foreground"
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
                    className="rounded-lg border-border bg-card font-mono tabular-nums text-foreground"
                    onChange={(e) => setReps(Math.max(1, +e.target.value || 1))}
                  />
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addExerciseToList}
                className="gap-1.5 rounded-lg border-border bg-card text-foreground hover:bg-secondary text-xs font-medium"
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
                  <span className="font-mono tabular-nums text-foreground">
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
                <ul className="divide-y divide-border rounded-xl border border-border bg-background/60">
                  {draft.exercises.map((ex, i) => (
                    <li
                      key={`${ex.exercise}-${i}`}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="inline-flex items-center rounded-md border border-border bg-secondary/60 px-2 py-0.5 text-xs font-medium text-foreground">
                          {ex.exercise}
                        </span>
                        <span className="font-mono text-xs font-medium text-foreground tabular-nums">
                          {ex.sets} × {ex.reps}
                        </span>
                        <span className="font-mono text-xs text-muted-foreground tabular-nums">
                          ({ex.sets * ex.reps} reps)
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => removeExerciseFromList(i)}
                        aria-label={`Remove ${ex.exercise}`}
                        className="size-7 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      >
                        <X className="size-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed border-border bg-background/40 px-3 py-4 text-center text-xs text-muted-foreground">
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

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={isSaving}
                className="rounded-lg border-border bg-background text-foreground hover:bg-secondary"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSaving}
                className="gap-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 font-medium"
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
        <AlertDialogContent className="rounded-xl border-border bg-card text-foreground">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-semibold tracking-tight text-foreground">
              Delete this workout?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-muted-foreground">
              {deleteTarget
                ? `This permanently removes "${deleteTarget.title}" from your log. This can't be undone.`
                : "This permanently removes the entry from your log. This can't be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-lg border-border bg-background text-foreground hover:bg-secondary">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="rounded-lg bg-destructive text-destructive-foreground hover:bg-destructive/90 font-medium"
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
