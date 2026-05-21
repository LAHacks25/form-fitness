import { useState, useEffect } from "react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

interface WorkoutEntry {
  id: string;
  title: string;
  exercises: { exercise: string; sets: number; reps: number }[];
  date: string;
}

export default function Profile() {
  const [email, setEmail] = useState("");
  const [totalWorkouts, setTotalWorkouts] = useState(0);
  const [totalReps, setTotalReps] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function loadAll() {
      setIsLoading(true);
      try {
        // GET /api/auth/profile → { email }
        const profileRes = await fetch("/api/auth/profile", {
          credentials: "include",
        });
        if (profileRes.ok && mounted) {
          const profileData = await profileRes.json();
          setEmail(profileData.email ?? "");
        }

        // GET /api/mongoget → { workouts } (normalized path — REF profile.tsx had "api/mongoget")
        const workoutsRes = await fetch("/api/mongoget", {
          credentials: "include",
        });
        if (workoutsRes.ok && mounted) {
          const workoutsData = await workoutsRes.json();
          const workouts: WorkoutEntry[] = workoutsData.workouts ?? [];
          setTotalWorkouts(workouts.length);

          // Total reps = sum of sets * reps across all exercises
          let repCount = 0;
          workouts.forEach((workout) => {
            workout.exercises.forEach((exercise) => {
              repCount += exercise.sets * exercise.reps;
            });
          });
          setTotalReps(repCount);
        }
      } catch (err) {
        console.error("Error loading profile data:", err);
      } finally {
        if (mounted) setIsLoading(false);
      }
    }

    loadAll();
    return () => {
      mounted = false;
    };
  }, []);

  const initials = email ? email[0].toUpperCase() : "U";

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-2xl font-semibold text-foreground">Profile</h1>

      {/* Avatar + email */}
      <div className="flex items-center gap-4">
        <Avatar className="size-16">
          <AvatarFallback className="text-xl">{initials}</AvatarFallback>
        </Avatar>
        <div>
          {isLoading ? (
            <Skeleton className="h-5 w-48" data-slot="skeleton" />
          ) : (
            <p className="text-lg font-semibold text-foreground">{email}</p>
          )}
          <p className="text-sm text-muted-foreground">Member</p>
        </div>
      </div>

      {/* Stat card grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* Total Workouts */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Workouts
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-16" data-slot="skeleton" />
            ) : (
              <p className="text-3xl font-bold text-foreground">
                {totalWorkouts}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Total Reps */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Reps
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-16" data-slot="skeleton" />
            ) : (
              <p className="text-3xl font-bold text-foreground">{totalReps}</p>
            )}
          </CardContent>
        </Card>

        {/* Account email card */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Account
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-5 w-40" data-slot="skeleton" />
            ) : (
              <p className="text-sm text-foreground break-all">{email}</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
