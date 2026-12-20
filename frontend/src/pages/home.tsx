import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  Camera,
  CheckCircle2,
  Cpu,
  Dumbbell,
  Flame,
  Loader2,
  Play,
  Radio,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
      <defs>
        <linearGradient
          id="ff-home-bg"
          x1="8"
          y1="6"
          x2="56"
          y2="58"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1b182c" />
          <stop offset="100%" stopColor="#0f0e1a" />
        </linearGradient>
        <linearGradient
          id="ff-home-bolt"
          x1="16"
          y1="12"
          x2="48"
          y2="52"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#a78bfa" />
          <stop offset="50%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#34d399" />
        </linearGradient>
      </defs>
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="16"
        fill="url(#ff-home-bg)"
        stroke="#8b5cf6"
        strokeOpacity="0.45"
        strokeWidth="2.5"
      />
      <rect x="11" y="23" width="5" height="18" rx="2.5" fill="#8b5cf6" />
      <rect x="48" y="23" width="5" height="18" rx="2.5" fill="#34d399" />
      <path
        d="M35.5 13L20.5 34.5H31L27.5 51L43.5 29.5H33L35.5 13Z"
        fill="url(#ff-home-bolt)"
        stroke="#ffffff"
        strokeOpacity="0.22"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const EXERCISE_CATEGORY: Record<ExerciseId, string> = {
  pushups: "Upper Body",
  legraise: "Core Control",
  shoulderpress: "Overhead Power",
  squats: "Lower Body",
};

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Select Exercise & Position Camera",
    description:
      "Choose Pushups, Leg Raises, Shoulder Press, or Squats and frame yourself with any webcam — no sensors or wearables required.",
    icon: Camera,
  },
  {
    step: "02",
    title: "On-Device AI Tracks 17+ Joints at 60 FPS",
    description:
      "MediaPipe pose estimation computes real-time joint angles directly inside your browser for instant feedback and complete privacy.",
    icon: ScanLine,
  },
  {
    step: "03",
    title: "Count Reps, Fix Form & Log Progress",
    description:
      "Get automated rep counts, live posture cues, and save completed sets straight into your Workout Logger to chart strength gains.",
    icon: TrendingUp,
  },
];

function StudioPreviewCard() {
  return (
    <div className="relative mx-auto w-full max-w-lg">
      {/* Soft ambient aura behind studio preview */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-tr from-primary/25 via-transparent to-accent-emerald/20 blur-2xl"
      />

      <div className="glass-surface relative overflow-hidden rounded-2xl p-4 shadow-2xl ring-1 ring-white/12">
        {/* Top studio status bar */}
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className="h-6 gap-1.5 border-primary/40 bg-primary/15 px-2.5 text-[11px] font-semibold text-foreground"
            >
              <Radio
                className="size-3 animate-pulse text-primary"
                aria-hidden="true"
              />
              AI TRACKING · 60 FPS
            </Badge>
            <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
              Squats
            </span>
          </div>

          <Badge
            variant="outline"
            className="h-6 gap-1 border-accent-emerald/40 bg-accent-emerald/15 px-2.5 text-[11px] font-semibold text-accent-emerald"
          >
            <CheckCircle2 className="size-3" aria-hidden="true" />
            GOOD FORM · 96%
          </Badge>
        </div>

        {/* Stylized Pose Viewport */}
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-white/10 bg-[#0c0c14]">
          {/* Subtle calibration grid */}
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)",
              backgroundSize: "28px 28px",
            }}
          />

          {/* Center spotlight */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(124,58,237,0.22),transparent_65%)]"
          />

          {/* Camera framing brackets */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-3 left-3 size-5 rounded-tl-md border-t-2 border-l-2 border-primary/60"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-3 right-3 size-5 rounded-tr-md border-t-2 border-r-2 border-accent-emerald/60"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 left-3 size-5 rounded-bl-md border-b-2 border-l-2 border-accent-emerald/60"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-3 bottom-3 size-5 rounded-br-md border-r-2 border-b-2 border-primary/60"
          />

          {/* Athletic Skeleton Pose Frame SVG (Side-profile deep squat with angle arc) */}
          <svg
            viewBox="0 0 360 270"
            className="relative z-10 h-full w-full"
            role="img"
            aria-label="Live AI pose tracking preview showing 17-joint athletic squat skeleton with 92-degree knee angle"
          >
            <defs>
              <linearGradient
                id="bone-grad"
                x1="120"
                y1="45"
                x2="230"
                y2="235"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#a78bfa" />
                <stop offset="100%" stopColor="#34d399" />
              </linearGradient>
              <filter id="node-glow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Floor baseline */}
            <line
              x1="56"
              y1="234"
              x2="304"
              y2="234"
              stroke="rgba(255,255,255,0.12)"
              strokeDasharray="4 4"
              strokeWidth="1.5"
            />

            {/* Knee angle arc (92 deg) */}
            <path
              d="M 207 156 A 28 28 0 0 0 198 193"
              fill="none"
              stroke="#34d399"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <rect
              x="224"
              y="161"
              width="42"
              height="20"
              rx="6"
              fill="rgba(16,185,129,0.18)"
              stroke="rgba(52,211,153,0.5)"
            />
            <text
              x="245"
              y="175"
              textAnchor="middle"
              fill="#6ee7b7"
              fontSize="11"
              fontWeight="700"
              fontFamily="ui-monospace, monospace"
            >
              92°
            </text>

            {/* Hip alignment guide line */}
            <line
              x1="138"
              y1="158"
              x2="218"
              y2="158"
              stroke="#34d399"
              strokeOpacity="0.4"
              strokeDasharray="3 3"
              strokeWidth="1.5"
            />

            {/* Skeleton bones */}
            <g
              stroke="url(#bone-grad)"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {/* Torso: Shoulder (186, 86) -> Hip (144, 158) */}
              <line x1="186" y1="86" x2="144" y2="158" />
              {/* Neck -> Head */}
              <line x1="186" y1="86" x2="202" y2="58" />
              {/* Extended arm forward for squat balance */}
              <line x1="186" y1="86" x2="228" y2="104" />
              <line x1="228" y1="104" x2="262" y2="96" />
              {/* Upper leg: Hip (144, 158) -> Knee (212, 168) */}
              <line x1="144" y1="158" x2="212" y2="168" />
              {/* Lower leg: Knee (212, 168) -> Ankle (188, 228) */}
              <line x1="212" y1="168" x2="188" y2="228" />
              {/* Foot */}
              <line x1="188" y1="228" x2="216" y2="232" />
            </g>

            {/* Back limb subtle depth cues */}
            <g
              stroke="rgba(167,139,250,0.45)"
              strokeWidth="3"
              strokeLinecap="round"
            >
              <line x1="178" y1="90" x2="218" y2="110" />
              <line x1="140" y1="162" x2="196" y2="174" />
              <line x1="196" y1="174" x2="174" y2="228" />
            </g>

            {/* Head node */}
            <circle
              cx="206"
              cy="48"
              r="11"
              fill="rgba(124,58,237,0.22)"
              stroke="#a78bfa"
              strokeWidth="2.5"
            />

            {/* Key tracked joints */}
            <g filter="url(#node-glow)">
              <circle cx="186" cy="86" r="5.5" fill="#a78bfa" stroke="#ffffff" strokeWidth="1.5" />
              <circle cx="228" cy="104" r="4.5" fill="#a78bfa" stroke="#ffffff" strokeWidth="1.2" />
              <circle cx="262" cy="96" r="4.5" fill="#34d399" stroke="#ffffff" strokeWidth="1.2" />
              <circle cx="144" cy="158" r="6" fill="#34d399" stroke="#ffffff" strokeWidth="1.6" />
              <circle cx="212" cy="168" r="6" fill="#34d399" stroke="#ffffff" strokeWidth="1.6" />
              <circle cx="188" cy="228" r="5" fill="#a78bfa" stroke="#ffffff" strokeWidth="1.5" />
            </g>
          </svg>

          {/* Top-left floating telemetry readout */}
          <div className="absolute top-3 left-3 z-20 rounded-xl border border-white/10 bg-background/85 px-3 py-2 backdrop-blur-md">
            <div className="flex items-baseline gap-1.5">
              <span className="font-heading text-2xl font-black tracking-tight tabular-nums text-foreground">
                14
              </span>
              <span className="text-[10px] font-bold tracking-wider uppercase text-primary">
                REPS
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-accent-emerald">
              <Flame className="size-3" aria-hidden="true" />
              <span>Depth locked</span>
            </div>
          </div>

          {/* Floating live coaching cue pill */}
          <div className="absolute inset-x-3 bottom-3 z-20 flex items-center justify-between gap-2 rounded-xl border border-accent-emerald/35 bg-background/90 px-3.5 py-2.5 backdrop-blur-md">
            <div className="flex items-center gap-2 text-xs font-medium text-foreground">
              <Sparkles
                className="size-4 shrink-0 text-accent-emerald"
                aria-hidden="true"
              />
              <span>Great depth — keep core braced</span>
            </div>
            <span className="hidden shrink-0 font-mono text-[11px] font-semibold text-accent-emerald sm:inline">
              96%
            </span>
          </div>
        </div>

        {/* Bottom mini metrics strip */}
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg border border-border/70 bg-background/60 px-2 py-1.5">
            <div className="text-xs font-bold tabular-nums text-foreground">
              17+ Joints
            </div>
            <div className="text-[10px] text-muted-foreground">Live Mesh</div>
          </div>
          <div className="rounded-lg border border-border/70 bg-background/60 px-2 py-1.5">
            <div className="text-xs font-bold tabular-nums text-accent-emerald">
              &lt;16 ms
            </div>
            <div className="text-[10px] text-muted-foreground">On-Device</div>
          </div>
          <div className="rounded-lg border border-border/70 bg-background/60 px-2 py-1.5">
            <div className="text-xs font-bold tabular-nums text-primary">
              100% Local
            </div>
            <div className="text-[10px] text-muted-foreground">Zero Upload</div>
          </div>
        </div>
      </div>
    </div>
  );
}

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
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Sticky glassmorphic top navbar */}
      <header className="glass-nav sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <NavLink
            to="/"
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandMark className="size-8 shrink-0" />
            <span className="font-heading text-base font-bold tracking-tight text-foreground">
              Form Fitness
            </span>
          </NavLink>

          <nav
            aria-label="Landing page sections"
            className="hidden items-center gap-1 md:flex"
          >
            <button
              type="button"
              onClick={() => scrollToSection("features")}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("exercises")}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              Exercises
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("how-it-works")}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              How It Works
            </button>
          </nav>

          <div className="flex items-center gap-2">
            {authenticated ? (
              <Button
                render={<NavLink to="/dashboard" />}
                size="sm"
                className="h-9 gap-1.5 rounded-lg px-4 font-semibold"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            ) : (
              <>
                <Button
                  render={<NavLink to="/login" />}
                  variant="ghost"
                  size="sm"
                  className="h-9 px-3 text-sm font-medium text-muted-foreground hover:text-foreground"
                >
                  Sign In
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleTryDemo()}
                  disabled={startingDemo || loading}
                  className="h-9 gap-1.5 rounded-lg px-3.5 font-semibold"
                >
                  {startingDemo ? (
                    <Loader2
                      className="size-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Play className="size-3.5" aria-hidden="true" />
                  )}
                  <span>Try Live Demo</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero section */}
        <section className="bg-ambient-mesh relative overflow-hidden border-b border-border/60">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-12 lg:gap-10">
            <div className="space-y-6 lg:col-span-6">
              <Badge
                variant="outline"
                className="h-7 gap-1.5 border-primary/35 bg-primary/10 px-3 text-xs font-medium text-foreground"
              >
                <Cpu className="size-3.5 text-primary" aria-hidden="true" />
                <span>On-Device AI Pose Tracking · No Hardware Required</span>
              </Badge>

              <h1 className="font-heading text-4xl leading-[1.06] font-black tracking-tight text-foreground sm:text-5xl lg:text-6xl">
                Perfect Every Rep{" "}
                <span className="text-gradient-brand">in Real Time.</span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                Turn any webcam into an intelligent biomechanical coach. Form
                Fitness tracks 17+ joints directly in your browser at 60 FPS,
                counts every rep automatically, corrects posture live, and logs
                every workout.
              </p>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
                {authenticated ? (
                  <Button
                    render={<NavLink to="/dashboard" />}
                    size="lg"
                    className="h-11 gap-2 rounded-xl px-6 text-sm font-semibold shadow-lg shadow-primary/25"
                  >
                    <span>Open Live Studio</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Button>
                ) : (
                  <>
                    <Button
                      render={<NavLink to="/signup" />}
                      size="lg"
                      className="h-11 gap-2 rounded-xl px-6 text-sm font-semibold shadow-lg shadow-primary/25"
                    >
                      <span>Start Training Free</span>
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={() => void handleTryDemo()}
                      disabled={startingDemo || loading}
                      className="h-11 gap-2 rounded-xl border-border/90 bg-card/60 px-5 text-sm font-semibold hover:border-accent-emerald/50 hover:bg-card"
                    >
                      {startingDemo ? (
                        <Loader2
                          className="size-4 animate-spin text-accent-emerald"
                          aria-hidden="true"
                        />
                      ) : (
                        <Sparkles
                          className="size-4 text-accent-emerald"
                          aria-hidden="true"
                        />
                      )}
                      <span>Try Instant Guest Demo</span>
                    </Button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck
                    className="size-3.5 text-accent-emerald"
                    aria-hidden="true"
                  />
                  Video never leaves your device
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Zap className="size-3.5 text-primary" aria-hidden="true" />
                  Zero setup or wearables
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2
                    className="size-3.5 text-accent-emerald"
                    aria-hidden="true"
                  />
                  Instant guest access
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <StudioPreviewCard />
            </div>
          </div>
        </section>

        {/* 4 Supported Exercises Showcase */}
        <section id="exercises" className="scroll-mt-20 px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-6xl">
            <div className="mb-10 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-accent-emerald">
                  <Target className="size-3.5" aria-hidden="true" />
                  Supported Movements
                </span>
                <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  4 Foundational Exercises, Graded Frame by Frame
                </h2>
              </div>
              <p className="max-w-md text-sm text-muted-foreground">
                Purpose-built joint angle models detect rep phases, depth, and
                posture alignment in real time.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {EXERCISES.map((exercise) => (
                <Card
                  key={exercise.id}
                  className="group relative border border-border/80 bg-card/90 py-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-[0_0_32px_-12px_rgba(124,58,237,0.45)]"
                >
                  <CardHeader className="space-y-3 pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex size-10 items-center justify-center rounded-xl border border-primary/30 bg-primary/15 text-primary transition-colors group-hover:bg-primary/25">
                        <Activity className="size-5" aria-hidden="true" />
                      </div>
                      <Badge
                        variant="outline"
                        className="border-border/80 bg-background/60 text-[11px] font-medium text-muted-foreground"
                      >
                        {EXERCISE_CATEGORY[exercise.id]}
                      </Badge>
                    </div>
                    <CardTitle className="text-lg font-bold tracking-tight">
                      {exercise.label}
                    </CardTitle>
                    <div className="flex flex-wrap gap-1.5">
                      {exercise.muscles.slice(0, 3).map((muscle) => (
                        <Badge
                          key={muscle}
                          variant="secondary"
                          className="h-5 rounded-md bg-secondary/90 px-2 text-[11px] font-medium text-foreground/90"
                        >
                          {muscle}
                        </Badge>
                      ))}
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {exercise.formChecklist[0]}
                    </p>
                    <div className="flex items-center gap-1.5 rounded-lg border border-accent-emerald/25 bg-accent-emerald/10 px-2.5 py-1.5 text-[11px] font-medium text-accent-emerald">
                      <CheckCircle2
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{exercise.shortCue}</span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works — 3-step visual flow */}
        <section
          id="how-it-works"
          className="scroll-mt-20 border-y border-border/60 bg-card/30 px-4 py-20 sm:px-6"
        >
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-primary">
                <Zap className="size-3.5" aria-hidden="true" />
                How It Works
              </span>
              <h2 className="mt-2 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                From Webcam to Precision Coaching in Seconds
              </h2>
            </div>

            <div className="relative grid grid-cols-1 gap-6 md:grid-cols-3">
              {HOW_IT_WORKS_STEPS.map(({ step, title, description, icon: Icon }) => (
                <div
                  key={step}
                  className="relative flex flex-col gap-4 rounded-2xl border border-border/80 bg-card/80 p-6"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex size-11 items-center justify-center rounded-xl border border-primary/35 bg-primary/15 text-primary">
                      <Icon className="size-5" aria-hidden="true" />
                    </div>
                    <span className="font-mono text-xs font-bold tracking-widest text-muted-foreground">
                      STEP {step}
                    </span>
                  </div>
                  <h3 className="font-heading text-lg font-bold tracking-tight text-foreground">
                    {title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Feature Bento Grid */}
        <section id="features" className="scroll-mt-20 px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-6xl">
            <div className="mb-10 max-w-2xl space-y-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-accent-emerald">
                <Sparkles className="size-3.5" aria-hidden="true" />
                Platform Capabilities
              </span>
              <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Everything You Need to Train Smarter
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-6">
              {/* Bento 1: On-Device Pose AI (4 cols) */}
              <Card className="border border-border/80 bg-gradient-to-br from-card via-card to-primary/10 py-6 md:col-span-4">
                <CardHeader className="space-y-2">
                  <div className="flex size-11 items-center justify-center rounded-xl border border-primary/35 bg-primary/15 text-primary">
                    <Cpu className="size-5" aria-hidden="true" />
                  </div>
                  <CardTitle className="text-xl font-bold">
                    On-Device Zero-Latency Pose AI
                  </CardTitle>
                  <CardDescription className="max-w-lg text-sm leading-relaxed">
                    Runs MediaPipe computer vision directly in your browser tab.
                    Instant skeleton overlays, real-time angle calculations, and
                    voice/visual cues without sending camera frames to any
                    server.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2 pt-2">
                    <Badge
                      variant="outline"
                      className="h-7 gap-1.5 border-accent-emerald/35 bg-accent-emerald/10 px-2.5 text-xs text-accent-emerald"
                    >
                      <CheckCircle2 className="size-3.5" aria-hidden="true" />
                      60 FPS Tracking
                    </Badge>
                    <Badge
                      variant="outline"
                      className="h-7 gap-1.5 border-primary/35 bg-primary/10 px-2.5 text-xs text-foreground"
                    >
                      <ShieldCheck className="size-3.5 text-primary" aria-hidden="true" />
                      100% Browser-Local Privacy
                    </Badge>
                    <Badge
                      variant="outline"
                      className="h-7 gap-1.5 border-border bg-background/60 px-2.5 text-xs text-muted-foreground"
                    >
                      <Activity className="size-3.5" aria-hidden="true" />
                      Auto Rep State Machine
                    </Badge>
                  </div>
                </CardContent>
              </Card>

              {/* Bento 2: Coach Blaze AI (2 cols) */}
              <Card className="border border-border/80 bg-card/90 py-6 md:col-span-2">
                <CardHeader className="space-y-2">
                  <div className="flex size-11 items-center justify-center rounded-xl border border-accent-emerald/35 bg-accent-emerald/15 text-accent-emerald">
                    <Bot className="size-5" aria-hidden="true" />
                  </div>
                  <CardTitle className="text-xl font-bold">
                    Coach Blaze AI
                  </CardTitle>
                  <CardDescription className="text-sm leading-relaxed">
                    Your always-on AI trainer inside the persistent workspace.
                    Ask for warm-ups, mobility fixes, rep schemes, or recovery
                    guidance mid-session.
                  </CardDescription>
                </CardHeader>
              </Card>

              {/* Bento 3: Smart Workout Logger (2 cols) */}
              <Card className="border border-border/80 bg-card/90 py-6 md:col-span-2">
                <CardHeader className="space-y-2">
                  <div className="flex size-11 items-center justify-center rounded-xl border border-primary/35 bg-primary/15 text-primary">
                    <Dumbbell className="size-5" aria-hidden="true" />
                  </div>
                  <CardTitle className="text-xl font-bold">
                    Smart Workout Logger
                  </CardTitle>
                  <CardDescription className="text-sm leading-relaxed">
                    Record sets, reps, and weights in seconds. Filter past
                    sessions cleanly across desktop tables and mobile cards.
                  </CardDescription>
                </CardHeader>
              </Card>

              {/* Bento 4: Visual Progress Analytics (4 cols) */}
              <Card className="border border-border/80 bg-gradient-to-br from-card via-card to-accent-emerald/10 py-6 md:col-span-4">
                <CardHeader className="space-y-2">
                  <div className="flex size-11 items-center justify-center rounded-xl border border-accent-emerald/35 bg-accent-emerald/15 text-accent-emerald">
                    <BarChart3 className="size-5" aria-hidden="true" />
                  </div>
                  <CardTitle className="text-xl font-bold">
                    Visual Progress Analytics
                  </CardTitle>
                  <CardDescription className="max-w-lg text-sm leading-relaxed">
                    Watch your weekly training volume, rep totals, and form
                    consistency climb. Turn every camera-tracked set into
                    actionable momentum you can see.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-3 gap-3 pt-2">
                    <div className="rounded-xl border border-border/70 bg-background/60 p-3">
                      <div className="text-lg font-bold tabular-nums text-foreground">
                        4x
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Weekly Streak
                      </div>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-background/60 p-3">
                      <div className="text-lg font-bold tabular-nums text-accent-emerald">
                        94%
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Avg Form Score
                      </div>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-background/60 p-3">
                      <div className="text-lg font-bold tabular-nums text-primary">
                        +18%
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Volume Trend
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Bottom Conversion CTA */}
        <section className="px-4 pb-20 sm:px-6">
          <div className="mx-auto max-w-6xl overflow-hidden rounded-3xl border border-primary/30 bg-gradient-to-r from-primary/20 via-card to-accent-emerald/15 p-8 text-center sm:p-12">
            <h2 className="font-heading text-2xl font-black tracking-tight text-foreground sm:text-4xl">
              Ready to Make Every Rep Count?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground sm:text-base">
              Launch the live pose studio right now in guest mode or create a
              free account to track every session.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              {authenticated ? (
                <Button
                  render={<NavLink to="/dashboard" />}
                  size="lg"
                  className="h-11 gap-2 rounded-xl px-6 font-semibold"
                >
                  <span>Return to Dashboard</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              ) : (
                <>
                  <Button
                    render={<NavLink to="/signup" />}
                    size="lg"
                    className="h-11 gap-2 rounded-xl px-6 font-semibold"
                  >
                    <span>Start Training Free</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={() => void handleTryDemo()}
                    disabled={startingDemo || loading}
                    className="h-11 gap-2 rounded-xl border border-border px-6 font-semibold"
                  >
                    {startingDemo ? (
                      <Loader2
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Sparkles
                        className="size-4 text-accent-emerald"
                        aria-hidden="true"
                      />
                    )}
                    <span>Try Instant Guest Demo</span>
                  </Button>
                </>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Minimal sleek footer */}
      <footer className="border-t border-border/70 bg-card/30 px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-2.5">
            <BrandMark className="size-6" />
            <span className="font-heading text-sm font-semibold text-foreground">
              Form Fitness
            </span>
            <span className="text-xs text-muted-foreground">
              · Real-Time AI Form Coach
            </span>
          </div>

          <div className="flex items-center gap-5 text-xs text-muted-foreground">
            <NavLink
              to="/login"
              className="transition-colors hover:text-foreground"
            >
              Sign In
            </NavLink>
            <NavLink
              to="/signup"
              className="transition-colors hover:text-foreground"
            >
              Create Account
            </NavLink>
            <NavLink
              to="/dashboard"
              className="transition-colors hover:text-foreground"
            >
              Live Studio
            </NavLink>
          </div>
        </div>
      </footer>
    </div>
  );
}
