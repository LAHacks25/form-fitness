import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Loader2, Play } from "lucide-react";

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
        rx="6"
        fill="#0A0A0B"
        stroke="#242428"
        strokeWidth="2"
      />
      <rect x="14" y="14" width="10" height="36" fill="#D4FF00" />
      <polygon points="14,14 50,14 45,23 14,23" fill="#D4FF00" />
      <polygon points="14,29 42,29 37,38 14,38" fill="#F4F4F0" />
      <rect x="42" y="42" width="8" height="8" fill="#D4FF00" />
    </svg>
  );
}

const MOVEMENT_MEDIA: Record<
  ExerciseId,
  { index: string; image: string; alt: string; metric: string }
> = {
  pushups: {
    index: "01",
    image: pushupImg,
    alt: "Athlete performing a strict pushup in monochrome lighting",
    metric: "ELBOW + PLANK ANGLE",
  },
  legraise: {
    index: "02",
    image: legraiseImg,
    alt: "Athlete executing controlled hanging and floor leg raises",
    metric: "HIP + KNEE EXTENSION",
  },
  shoulderpress: {
    index: "03",
    image: shoulderpressImg,
    alt: "Athlete locking out an overhead shoulder press",
    metric: "OVERHEAD LOCKOUT",
  },
  squats: {
    index: "04",
    image: squatImg,
    alt: "Athlete performing a deep bodyweight squat in an industrial concrete gym",
    metric: "KNEE DEPTH + TORSO",
  },
};

const PROTOCOL_STEPS = [
  {
    index: "01",
    title: "POSITION",
    summary:
      "Select a movement and frame yourself with any webcam. No wearables, calibration markers, or external sensors.",
  },
  {
    index: "02",
    title: "TRACK",
    summary:
      "On-device WebGL inference extracts 17 body landmarks at 60 FPS and grades joint geometry frame by frame.",
  },
  {
    index: "03",
    title: "LOG",
    summary:
      "Automated rep state machines commit verified sets straight to your training ledger and volume analytics.",
  },
] as const;

const SYSTEM_SPECS = [
  {
    tag: "INFERENCE",
    value: "LOCAL WEBGL",
    detail: "Camera frames stay in browser memory. Zero video ever uploaded.",
  },
  {
    tag: "COACHING",
    value: "COACH BLAZE",
    detail: "Persistent AI trainer for warm-ups, mobility fixes, and recovery.",
  },
  {
    tag: "LOGGING",
    value: "VOLUME LEDGER",
    detail: "Record sets, reps, load, and weekly form-score progression.",
  },
  {
    tag: "ACCESS",
    value: "ZERO FRICTION",
    detail: "Launch immediately in guest mode or sync to an athlete account.",
  },
] as const;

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

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {/* Flush Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-8">
          <NavLink
            to="/"
            className="flex items-center gap-2.5 rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandMark className="size-7 shrink-0" />
            <span className="font-heading text-lg font-extrabold tracking-wider uppercase text-foreground">
              FORM <span className="text-primary">//</span> FITNESS
            </span>
          </NavLink>

          <nav
            aria-label="Primary landing sections"
            className="hidden items-center gap-6 md:flex"
          >
            <button
              type="button"
              onClick={() => scrollToSection("movements")}
              className="cursor-pointer font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-muted-foreground transition-colors hover:text-foreground"
            >
              MOVEMENTS
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("protocol")}
              className="cursor-pointer font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-muted-foreground transition-colors hover:text-foreground"
            >
              PROTOCOL
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("system")}
              className="cursor-pointer font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-muted-foreground transition-colors hover:text-foreground"
            >
              SYSTEM
            </button>
          </nav>

          <div className="flex items-center gap-3">
            {authenticated ? (
              <Button
                render={<NavLink to="/dashboard" />}
                size="sm"
                className="h-9 gap-1.5 px-4 font-mono text-[11px] font-bold tracking-[0.14em] uppercase"
              >
                <span>LAUNCH STUDIO</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Button>
            ) : (
              <>
                <NavLink
                  to="/login"
                  className="px-2 py-1.5 font-mono text-[11px] font-medium tracking-[0.14em] uppercase text-muted-foreground transition-colors hover:text-foreground"
                >
                  SIGN IN
                </NavLink>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleTryDemo()}
                  disabled={startingDemo || loading}
                  className="h-9 gap-1.5 px-4 font-mono text-[11px] font-bold tracking-[0.14em] uppercase"
                >
                  {startingDemo ? (
                    <Loader2
                      className="size-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Play className="size-3 fill-current" aria-hidden="true" />
                  )}
                  <span>LAUNCH STUDIO</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Asymmetric Full-Width Editorial Hero */}
        <section className="border-b border-border">
          <div className="mx-auto grid max-w-[1440px] grid-cols-1 border-x border-border lg:grid-cols-12 lg:divide-x lg:divide-border">
            {/* Left 7 cols — Editorial Command Column */}
            <div className="flex flex-col justify-between lg:col-span-7">
              <div className="hairline-grid flex flex-1 flex-col justify-center gap-7 px-5 py-12 sm:px-10 sm:py-16 lg:px-14 lg:py-20">
                <div className="inline-flex w-fit items-center gap-2.5 border border-border bg-muted px-3 py-1.5 font-mono text-[11px] font-medium tracking-[0.14em] uppercase text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 bg-primary"
                  />
                  <span>
                    BIOMECHANICS ENGINE // v2.0 — 60 FPS ON-DEVICE
                  </span>
                </div>

                <h1 className="font-display text-6xl leading-[0.9] font-extrabold tracking-[-0.02em] uppercase text-foreground sm:text-7xl xl:text-[5.5rem]">
                  EVERY REP{" "}
                  <span className="text-primary">MEASURED.</span>
                  <br />
                  ZERO GUESSWORK.
                </h1>

                <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                  On-device MediaPipe pose telemetry converts any webcam into a
                  60 FPS biomechanical instrument. Live joint angles, automated
                  rep verification, and structured session logging with zero
                  cloud video upload.
                </p>

                <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
                  {authenticated ? (
                    <>
                      <Button
                        render={<NavLink to="/dashboard" />}
                        size="lg"
                        className="h-12 gap-2 px-7 font-mono text-xs font-bold tracking-[0.14em] uppercase"
                      >
                        <span>OPEN LIVE STUDIO</span>
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        render={<NavLink to="/workouttracker" />}
                        variant="outline"
                        size="lg"
                        className="h-12 gap-2 border-border px-6 font-mono text-xs font-medium tracking-[0.14em] uppercase"
                      >
                        <span>TRAINING LOG</span>
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        type="button"
                        size="lg"
                        onClick={() => void handleTryDemo()}
                        disabled={startingDemo || loading}
                        className="h-12 gap-2 px-7 font-mono text-xs font-bold tracking-[0.14em] uppercase"
                      >
                        {startingDemo ? (
                          <Loader2
                            className="size-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Play
                            className="size-3.5 fill-current"
                            aria-hidden="true"
                          />
                        )}
                        <span>TRY INSTANT DEMO</span>
                      </Button>

                      <Button
                        render={<NavLink to="/signup" />}
                        variant="outline"
                        size="lg"
                        className="h-12 gap-2 border-border bg-background px-6 font-mono text-xs font-medium tracking-[0.14em] uppercase"
                      >
                        <span>CREATE ACCOUNT</span>
                        <ArrowUpRight className="size-4" aria-hidden="true" />
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* Bottom 3-Column Flush Hairline Spec Strip */}
              <div className="grid grid-cols-3 divide-x divide-border border-t border-border bg-muted">
                <div className="px-4 py-4 sm:px-6 sm:py-5">
                  <div className="font-mono text-xs font-bold tracking-[0.1em] uppercase tabular-nums text-foreground sm:text-sm">
                    17 JOINTS
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] tracking-[0.12em] uppercase text-muted-foreground">
                    LIVE SKELETON
                  </div>
                </div>
                <div className="px-4 py-4 sm:px-6 sm:py-5">
                  <div className="font-mono text-xs font-bold tracking-[0.1em] uppercase tabular-nums text-primary sm:text-sm">
                    60 FPS WEBGL
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] tracking-[0.12em] uppercase text-muted-foreground">
                    LOCAL ENGINE
                  </div>
                </div>
                <div className="px-4 py-4 sm:px-6 sm:py-5">
                  <div className="font-mono text-xs font-bold tracking-[0.1em] uppercase tabular-nums text-foreground sm:text-sm">
                    100% PRIVATE
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] tracking-[0.12em] uppercase text-muted-foreground">
                    ZERO UPLOAD
                  </div>
                </div>
              </div>
            </div>

            {/* Right 5 cols — Live Athletic Editorial Frame */}
            <div className="relative flex min-h-[440px] flex-col justify-between overflow-hidden border-t border-border bg-[#0A0A0B] lg:col-span-5 lg:min-h-[600px] lg:border-t-0">
              {/* Full-bleed monochrome-graded photography */}
              <img
                src={pushupImg}
                alt="Monochrome athletic pushup form capture with live joint telemetry overlay"
                className="absolute inset-0 h-full w-full object-cover object-center grayscale contrast-125 brightness-75"
              />

              {/* Crisp matte carbon contrast scrims */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0A0A0B]/75 via-transparent to-[#0A0A0B]/95"
              />

              {/* Corner viewfinder brackets + registration marks */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-4 left-4 size-5 border-t-2 border-l-2 border-primary"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-4 right-4 size-5 border-t-2 border-r-2 border-foreground/50"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-24 left-4 size-5 border-b-2 border-l-2 border-foreground/50"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-4 bottom-24 size-5 border-r-2 border-b-2 border-primary"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 font-mono text-xs text-primary/80"
              >
                +
              </span>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 font-mono text-xs text-primary/80"
              >
                +
              </span>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-10 top-1/2 border-t border-dashed border-primary/35"
              />

              {/* Top Hardware HUD Annotations */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 p-6">
                <div className="inline-flex items-center gap-2 border border-border bg-[#0A0A0B]/90 px-2.5 py-1 font-mono text-[11px] font-bold tracking-[0.14em] uppercase text-foreground">
                  <span>REC</span>
                  <span
                    aria-hidden="true"
                    className="size-2 rounded-full bg-destructive"
                  />
                  <span className="tabular-nums text-primary">58 FPS</span>
                </div>

                <div className="border border-border bg-[#0A0A0B]/90 px-2.5 py-1 font-mono text-[11px] font-medium tracking-[0.1em] uppercase tabular-nums text-foreground">
                  ELBOW <span className="text-primary">89°</span> // ALIGN 174°
                </div>
              </div>

              {/* Bottom Flush Dark Telemetry Instrument Bar */}
              <div className="relative z-10 border-t border-border bg-[#0A0A0B]/95 px-6 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-[11px] font-medium tracking-[0.14em] uppercase text-muted-foreground">
                      PUSHUPS
                    </span>
                    <span className="font-mono text-xs text-border">—</span>
                    <span className="font-display text-2xl font-extrabold tracking-wide uppercase tabular-nums text-foreground">
                      14 REPS
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 font-mono text-xs font-bold tracking-[0.12em] uppercase">
                    <span className="text-foreground">GOOD FORM</span>
                    <span className="tabular-nums text-primary">[96%]</span>
                  </div>
                </div>

                <div className="mt-3 h-1 w-full bg-border">
                  <div className="h-full w-[96%] bg-primary" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Flush 4-Column Movement Index */}
        <section id="movements" className="scroll-mt-14 border-b border-border">
          <div className="mx-auto max-w-[1440px] border-x border-border">
            <div className="flex flex-col items-start justify-between gap-4 border-b border-border px-5 py-8 sm:flex-row sm:items-end sm:px-10">
              <div className="space-y-1.5">
                <div className="font-mono text-[11px] font-bold tracking-[0.16em] uppercase text-primary">
                  MOVEMENTS // 04
                </div>
                <h2 className="font-display text-3xl font-extrabold tracking-tight uppercase text-foreground sm:text-5xl">
                  CALIBRATED MOVEMENT MODELS
                </h2>
              </div>
              <p className="max-w-sm font-mono text-[11px] leading-relaxed tracking-[0.08em] uppercase text-muted-foreground">
                REAL-TIME JOINT GEOMETRY &amp; REP PHASE DETECTION ACROSS FOUR
                FOUNDATIONAL PATTERNS.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-px bg-border sm:grid-cols-2 lg:grid-cols-4">
              {EXERCISES.map((exercise) => {
                const media = MOVEMENT_MEDIA[exercise.id];
                return (
                  <article
                    key={exercise.id}
                    className="group flex flex-col bg-card transition-colors hover:bg-[#161619]"
                  >
                    <div className="relative aspect-[4/3] overflow-hidden border-b border-border bg-background">
                      <img
                        src={media.image}
                        alt={media.alt}
                        loading="lazy"
                        className="h-full w-full object-cover object-center grayscale contrast-115 brightness-75 transition-all duration-300 group-hover:scale-[1.03] group-hover:contrast-125 group-hover:brightness-90"
                      />
                      <span className="absolute top-0 left-0 border-r border-b border-border bg-[#0A0A0B]/95 px-2.5 py-1 font-mono text-xs font-bold tracking-[0.14em] text-muted-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                        {media.index}
                      </span>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-2.5 right-2.5 size-3 border-t-2 border-r-2 border-transparent transition-colors group-hover:border-primary"
                      />
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-5 p-5">
                      <div className="space-y-2">
                        <div className="font-mono text-[10px] font-bold tracking-[0.14em] uppercase text-primary">
                          {media.metric}
                        </div>
                        <h3 className="font-display text-2xl font-extrabold tracking-wide uppercase text-foreground">
                          {exercise.label}
                        </h3>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {exercise.formChecklist[0]}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-border pt-3 font-mono text-[10px] tracking-[0.12em] uppercase text-muted-foreground">
                        {exercise.muscles.slice(0, 3).map((muscle) => (
                          <span key={muscle}>{muscle}</span>
                        ))}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Flush Horizontal Protocol Strip */}
        <section id="protocol" className="scroll-mt-14 border-b border-border">
          <div className="mx-auto max-w-[1440px] border-x border-border">
            <div className="flex flex-col items-start justify-between gap-4 border-b border-border px-5 py-8 sm:flex-row sm:items-end sm:px-10">
              <div className="space-y-1.5">
                <div className="font-mono text-[11px] font-bold tracking-[0.16em] uppercase text-primary">
                  PROTOCOL // 03
                </div>
                <h2 className="font-display text-3xl font-extrabold tracking-tight uppercase text-foreground sm:text-5xl">
                  POSITION. TRACK. LOG.
                </h2>
              </div>
              <span className="font-mono text-[11px] tracking-[0.14em] uppercase text-muted-foreground">
                01 POSITION → 02 TRACK → 03 LOG
              </span>
            </div>

            <div className="grid grid-cols-1 divide-y divide-border bg-background md:grid-cols-3 md:divide-x md:divide-y-0">
              {PROTOCOL_STEPS.map((step, idx) => (
                <div
                  key={step.index}
                  className="flex flex-col justify-between gap-6 px-5 py-9 sm:px-10 sm:py-12"
                >
                  <div className="flex items-baseline justify-between">
                    <span
                      className={
                        idx === 0
                          ? "font-display text-6xl leading-none font-extrabold tracking-tight text-primary sm:text-7xl"
                          : "font-display text-6xl leading-none font-extrabold tracking-tight text-foreground/25 sm:text-7xl"
                      }
                    >
                      {step.index}
                    </span>
                    <span className="font-mono text-[10px] tracking-[0.16em] uppercase text-muted-foreground">
                      STEP {step.index}/03
                    </span>
                  </div>

                  <div className="space-y-2">
                    <h3 className="font-display text-2xl font-extrabold tracking-wider uppercase text-foreground">
                      {step.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {step.summary}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* System Architecture Strip */}
        <section id="system" className="scroll-mt-14 border-b border-border">
          <div className="mx-auto grid max-w-[1440px] grid-cols-1 border-x border-border bg-card lg:grid-cols-12 lg:divide-x lg:divide-border">
            <div className="flex flex-col justify-between gap-6 px-5 py-10 sm:px-10 lg:col-span-5 lg:py-12">
              <div className="space-y-3">
                <div className="font-mono text-[11px] font-bold tracking-[0.16em] uppercase text-primary">
                  SYSTEM // ARCHITECTURE
                </div>
                <h2 className="font-display text-3xl leading-[0.96] font-extrabold tracking-tight uppercase text-foreground sm:text-5xl">
                  BUILT FOR PRECISION. ENGINEERED FOR PRIVACY.
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Every landmark calculation executes directly on your GPU via
                MediaPipe WebGL. Pair real-time form scoring with Coach Blaze
                guidance and a fast session ledger without surrendering camera
                feeds to remote servers.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-px border-t border-border bg-border sm:grid-cols-2 lg:col-span-7 lg:border-t-0">
              {SYSTEM_SPECS.map((spec) => (
                <div
                  key={spec.tag}
                  className="flex flex-col justify-between gap-4 bg-background p-6 sm:p-8"
                >
                  <div className="space-y-1">
                    <div className="font-mono text-[10px] tracking-[0.16em] uppercase text-muted-foreground">
                      {spec.tag}
                    </div>
                    <div className="font-display text-2xl font-extrabold tracking-wide uppercase text-foreground">
                      {spec.value}
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {spec.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Stark Final CTA Strip */}
        <section className="border-b border-border">
          <div className="hairline-grid mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-8 border-x border-border px-5 py-14 sm:px-10 sm:py-20 lg:flex-row lg:items-end">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 font-mono text-[11px] font-bold tracking-[0.16em] uppercase text-primary">
                <span aria-hidden="true" className="size-1.5 bg-primary" />
                <span>STUDIO ONLINE // READY</span>
              </div>
              <h2 className="font-display text-4xl leading-[0.94] font-extrabold tracking-tight uppercase text-foreground sm:text-6xl">
                STOP COUNTING IN YOUR HEAD.
              </h2>
            </div>

            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              {authenticated ? (
                <Button
                  render={<NavLink to="/dashboard" />}
                  size="lg"
                  className="h-12 gap-2 px-7 font-mono text-xs font-bold tracking-[0.14em] uppercase"
                >
                  <span>RETURN TO STUDIO</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    size="lg"
                    onClick={() => void handleTryDemo()}
                    disabled={startingDemo || loading}
                    className="h-12 gap-2 px-7 font-mono text-xs font-bold tracking-[0.14em] uppercase"
                  >
                    {startingDemo ? (
                      <Loader2
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Play
                        className="size-3.5 fill-current"
                        aria-hidden="true"
                      />
                    )}
                    <span>TRY INSTANT DEMO</span>
                  </Button>
                  <Button
                    render={<NavLink to="/signup" />}
                    variant="outline"
                    size="lg"
                    className="h-12 gap-2 border-border bg-background px-6 font-mono text-xs font-medium tracking-[0.14em] uppercase"
                  >
                    <span>CREATE ACCOUNT</span>
                  </Button>
                </>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Hairline Footer */}
      <footer className="bg-muted">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-4 border-x border-border px-5 py-6 font-mono text-[11px] tracking-[0.12em] uppercase text-muted-foreground sm:flex-row sm:px-10">
          <div className="flex items-center gap-2.5">
            <BrandMark className="size-5 shrink-0" />
            <span className="font-bold text-foreground">
              FORM <span className="text-primary">//</span> FITNESS
            </span>
            <span className="hidden text-border sm:inline">|</span>
            <span className="hidden sm:inline">BIOMECHANICS ENGINE</span>
          </div>

          <div className="flex items-center gap-6">
            <NavLink
              to="/login"
              className="transition-colors hover:text-foreground"
            >
              SIGN IN
            </NavLink>
            <NavLink
              to="/signup"
              className="transition-colors hover:text-foreground"
            >
              CREATE ACCOUNT
            </NavLink>
            <NavLink
              to="/dashboard"
              className="transition-colors hover:text-primary"
            >
              LIVE STUDIO
            </NavLink>
          </div>
        </div>
      </footer>
    </div>
  );
}
