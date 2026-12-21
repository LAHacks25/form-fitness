import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowRight, Loader2 } from "lucide-react";

import pushupImg from "@/assets/pushup.webp";
import legraiseImg from "@/assets/legraise.webp";
import shoulderpressImg from "@/assets/shoulderpress.webp";
import squatImg from "@/assets/squat.jpg";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { EXERCISES, type ExerciseId } from "@/lib/pose/types";

function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="14"
        fill="#0B0B0C"
        stroke="#242428"
        strokeWidth="2"
      />
      <rect x="18" y="16" width="7" height="32" rx="1.5" fill="#F4F4F2" />
      <rect x="18" y="16" width="28" height="7" rx="1.5" fill="#F4F4F2" />
      <rect x="18" y="29" width="21" height="7" rx="1.5" fill="#F4F4F2" />
      <circle cx="44" cy="44" r="4" fill="#B8E600" />
    </svg>
  );
}

const MOVEMENT_MEDIA: Record<ExerciseId, { image: string; alt: string }> = {
  pushups: {
    image: pushupImg,
    alt: "Athlete performing a controlled pushup",
  },
  legraise: {
    image: legraiseImg,
    alt: "Athlete performing a straight-leg raise",
  },
  shoulderpress: {
    image: shoulderpressImg,
    alt: "Athlete pressing overhead in a shoulder press",
  },
  squats: {
    image: squatImg,
    alt: "Athlete performing a deep squat",
  },
};

export default function Home() {
  const { authenticated, loading, loginAsGuest } = useAuth();
  const navigate = useNavigate();
  const [startingDemo, setStartingDemo] = useState(false);

  const handleTryDemo = async () => {
    if (authenticated) {
      navigate("/dashboard");
      return;
    }
    setStartingDemo(true);
    try {
      await loginAsGuest();
      navigate("/dashboard");
    } catch (error) {
      console.error("Failed to start guest demo:", error);
    } finally {
      setStartingDemo(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <NavLink
            to="/"
            className="inline-flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandMark className="size-6 shrink-0" />
            <span className="text-sm font-semibold tracking-tight text-foreground">
              Form Fitness
            </span>
          </NavLink>

          <div className="flex items-center gap-4">
            {authenticated ? (
              <Button render={<NavLink to="/dashboard" />} size="sm">
                <span>Open Dashboard</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Button>
            ) : (
              <>
                <NavLink
                  to="/login"
                  className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  Sign in
                </NavLink>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleTryDemo()}
                  disabled={startingDemo || loading}
                >
                  {startingDemo && (
                    <Loader2
                      className="size-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  )}
                  <span>Try Demo</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-6 py-20 lg:py-28">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-6">
              <h1 className="text-4xl leading-[1.1] font-semibold tracking-tight text-foreground sm:text-5xl">
                Real-time form coaching, right in your browser.
              </h1>

              <p className="max-w-lg text-base leading-relaxed text-muted-foreground sm:text-lg">
                Track joint angles, verify every rep, and log your training
                privately on-device using any webcam.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {authenticated ? (
                  <>
                    <Button render={<NavLink to="/dashboard" />} size="lg">
                      <span>Open Dashboard</span>
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      render={<NavLink to="/workouttracker" />}
                      variant="outline"
                      size="lg"
                    >
                      Workout Logger
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      size="lg"
                      onClick={() => void handleTryDemo()}
                      disabled={startingDemo || loading}
                    >
                      {startingDemo && (
                        <Loader2
                          className="size-4 animate-spin"
                          aria-hidden="true"
                        />
                      )}
                      <span>Try Instant Demo</span>
                    </Button>
                    <Button
                      render={<NavLink to="/signup" />}
                      variant="outline"
                      size="lg"
                    >
                      Create account
                    </Button>
                  </>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-xl border border-border bg-card">
                <img
                  src={pushupImg}
                  alt="Athlete performing a pushup with controlled form"
                  className="aspect-[4/3] w-full object-cover object-center grayscale contrast-110 brightness-90"
                />
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-24">
          <h2 className="mb-6 text-sm font-medium text-muted-foreground">
            Four tracked movements
          </h2>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {EXERCISES.map((exercise) => {
              const media = MOVEMENT_MEDIA[exercise.id];
              return (
                <article key={exercise.id} className="group">
                  <div className="overflow-hidden rounded-lg border border-border bg-card">
                    <img
                      src={media.image}
                      alt={media.alt}
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover object-center grayscale contrast-110 brightness-90 transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </div>
                  <h3 className="mt-3 text-sm font-medium text-foreground">
                    {exercise.label}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {exercise.muscles.slice(0, 3).join(", ")}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto max-w-6xl px-6 py-6">
          <p className="text-xs text-muted-foreground">
            Form Fitness · On-device pose tracking
          </p>
        </div>
      </footer>
    </div>
  );
}
