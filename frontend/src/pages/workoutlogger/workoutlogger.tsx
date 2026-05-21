import { useState, useEffect } from "react";
import { v4 as uuidv4 } from "uuid";
import { toast } from "sonner";
import { Plus, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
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
import { Label } from "@/components/ui/label";

interface ExerciseEntry {
  exercise: string;
  sets: number;
  reps: number;
}

interface Workout {
  id: string;
  title: string;
  exercises: ExerciseEntry[];
  date: string;
}

const EXERCISES = ["Push Up", "Leg Raise", "Shoulder Press"];

const emptyWorkout = (): Workout => ({
  id: uuidv4(),
  title: "New Workout",
  exercises: [],
  date: new Date().toISOString().split("T")[0],
});

export default function WorkoutLogger() {
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [query, setQuery] = useState("");

  // Dialog (add/edit)
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editWorkout, setEditWorkout] = useState<Workout>(emptyWorkout());
  const [exercise, setExercise] = useState(EXERCISES[0]);
  const [sets, setSets] = useState(1);
  const [reps, setReps] = useState(1);

  // AlertDialog (delete)
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  // Load workouts
  useEffect(() => {
    async function load() {
      try {
        setIsLoading(true);
        const res = await fetch("/api/mongoget", {
          credentials: "include",
        });
        if (!res.ok) {
          console.error("Failed to load workouts:", await res.text());
          return;
        }
        const { workouts: data } = await res.json();
        setWorkouts(data);
      } catch (err) {
        console.error("Network error loading workouts:", err);
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, []);

  // REF-11: filter always uses filtered.map, never workouts.map
  const filtered = workouts.filter((w) =>
    w.title.toLowerCase().includes(query.toLowerCase())
  );

  function openAddDialog() {
    setEditWorkout(emptyWorkout());
    setExercise(EXERCISES[0]);
    setSets(1);
    setReps(1);
    setDialogOpen(true);
  }

  function addExerciseToList() {
    setEditWorkout((w) => ({
      ...w,
      exercises: [...w.exercises, { exercise, sets, reps }],
    }));
    setExercise(EXERCISES[0]);
    setSets(1);
    setReps(1);
  }

  async function saveWorkout() {
    const payload = { ...editWorkout };

    try {
      const res = await fetch("/api/mongowrite", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const text = await res.text();
        console.error("Save failed:", res.status, text);
        toast("Couldn't save your workout. Please try again.");
        return;
      }

      const { inserted_id } = await res.json();
      console.log("Workout saved, new _id:", inserted_id);

      setWorkouts((ws) => [...ws, { ...editWorkout, id: inserted_id }]);
      setDialogOpen(false);
    } catch (err) {
      console.error("Network error saving workout:", err);
      toast("Couldn't save your workout. Please try again.");
    }
  }

  function confirmDelete(id: string) {
    setDeleteTarget(id);
  }

  function handleDelete() {
    if (deleteTarget) {
      setWorkouts((ws) => ws.filter((w) => w.id !== deleteTarget));
    }
    setDeleteTarget(null);
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header row */}
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-foreground">
          Workout Logger
        </h1>
        <Button onClick={openAddDialog} className="gap-2">
          <Plus className="size-4" />
          Add Workout
        </Button>
      </div>

      {/* Search bar */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Search workouts..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-border bg-card shadow-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-1/2">Workout</TableHead>
              <TableHead>Exercises</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              // Skeleton rows while loading (D-13)
              Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell>
                    <Skeleton className="h-4 w-40" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-20" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-24" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-16 ml-auto" />
                  </TableCell>
                </TableRow>
              ))
            ) : filtered.length === 0 ? (
              // Empty state
              <TableRow>
                <TableCell colSpan={4} className="py-16 text-center">
                  <p className="text-lg font-semibold text-foreground">
                    No workouts logged yet
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Log your first session to start tracking your progress. Tap
                    Add Workout to begin.
                  </p>
                </TableCell>
              </TableRow>
            ) : (
              // Render rows from filtered (REF-11 — never workouts.map)
              filtered.map((w) => (
                <TableRow key={w.id}>
                  <TableCell className="font-medium text-foreground">
                    {w.title}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {w.exercises.length > 0
                      ? w.exercises
                          .map((ex) => `${ex.exercise} ${ex.sets}×${ex.reps}`)
                          .join(", ")
                      : "—"}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {w.date}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => confirmDelete(w.id)}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Workout</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {/* Title */}
            <div className="space-y-2">
              <Label htmlFor="workout-title">Title</Label>
              <Input
                id="workout-title"
                value={editWorkout.title}
                onChange={(e) =>
                  setEditWorkout((w) => ({ ...w, title: e.target.value }))
                }
              />
            </div>

            {/* Date */}
            <div className="space-y-2">
              <Label htmlFor="workout-date">Date</Label>
              <Input
                id="workout-date"
                type="date"
                value={editWorkout.date}
                onChange={(e) =>
                  setEditWorkout((w) => ({ ...w, date: e.target.value }))
                }
              />
            </div>

            {/* Add exercise row */}
            <div className="rounded-lg border border-border p-4 space-y-3">
              <p className="text-sm font-semibold text-foreground">
                Add Exercise
              </p>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="ex-exercise" className="text-xs">
                    Exercise
                  </Label>
                  <select
                    id="ex-exercise"
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                    value={exercise}
                    onChange={(e) => setExercise(e.target.value)}
                  >
                    {EXERCISES.map((ex) => (
                      <option key={ex} value={ex}>
                        {ex}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ex-sets" className="text-xs">
                    Sets
                  </Label>
                  <Input
                    id="ex-sets"
                    type="number"
                    min={1}
                    value={sets}
                    onChange={(e) => setSets(+e.target.value || 1)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ex-reps" className="text-xs">
                    Reps
                  </Label>
                  <Input
                    id="ex-reps"
                    type="number"
                    min={1}
                    value={reps}
                    onChange={(e) => setReps(+e.target.value || 1)}
                  />
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addExerciseToList}
              >
                + Add Exercise
              </Button>
            </div>

            {/* Exercise list */}
            {editWorkout.exercises.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-border p-3 text-sm text-muted-foreground">
                {editWorkout.exercises.map((ex, i) => (
                  <li key={i}>
                    {ex.exercise}: {ex.sets}×{ex.reps}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveWorkout}>Save Workout</Button>
          </DialogFooter>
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
              This permanently removes the entry from your log. This can't be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
