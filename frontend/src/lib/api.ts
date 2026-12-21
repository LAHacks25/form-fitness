import { computeWeeklyProgress, getWeeklyGoal } from "./dataPortability";

export type AppMode = "backend" | "local";

export interface UserProfile {
  id: string;
  email: string;
  username?: string | null;
  isGuest?: boolean;
}

export interface AuthCheckResponse {
  authenticated: boolean;
  user?: UserProfile;
}

export interface ExerciseEntry {
  exercise: string;
  sets: number;
  reps: number;
}

export interface Workout {
  id: string;
  title: string;
  date: string;
  exercises: ExerciseEntry[];
}

export type WorkoutCreateInput = {
  id?: string;
  title: string;
  date: string;
  exercises: ExerciseEntry[];
};

export interface ChatMessage {
  role: "user" | "model";
  text: string;
}

export interface ChatContext {
  workouts?: Workout[];
  activeExercise?: string;
  user?: UserProfile | null;
  weeklyGoal?: number;
}

// ---------------------------------------------------------------------------
// Storage keys & safe localStorage helpers
// ---------------------------------------------------------------------------
const STORAGE_KEYS = {
  users: "form_fitness_local_users",
  session: "form_fitness_local_session",
  geminiKey: "form_fitness_gemini_api_key",
  workoutsPrefix: "form_fitness_local_workouts_",
  seededPrefix: "form_fitness_local_seeded_",
} as const;

const GUEST_USER_ID = "guest-athlete";
const GUEST_DEFAULT_PROFILE: UserProfile = {
  id: GUEST_USER_ID,
  email: "guest@formfitness.app",
  username: "Guest Athlete",
  isGuest: true,
};

interface StoredLocalUser extends UserProfile {
  password: string;
}

function safeGetItem(key: string): string | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore quota / privacy mode errors
  }
}

function safeRemoveItem(key: string): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

function readJson<T>(key: string, fallback: T): T {
  const raw = safeGetItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `wk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function daysAgoIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().split("T")[0];
}

function createGuestStarterWorkouts(): Workout[] {
  return [
    {
      id: "starter-1",
      title: "Upper Body Push & Core",
      date: daysAgoIso(1),
      exercises: [
        { exercise: "Push Up", sets: 4, reps: 15 },
        { exercise: "Shoulder Press", sets: 3, reps: 12 },
        { exercise: "Leg Raise", sets: 3, reps: 14 },
      ],
    },
    {
      id: "starter-2",
      title: "Lower Body Strength",
      date: daysAgoIso(3),
      exercises: [
        { exercise: "Squat", sets: 4, reps: 15 },
        { exercise: "Leg Raise", sets: 3, reps: 12 },
      ],
    },
    {
      id: "starter-3",
      title: "Full Body Athletic Circuit",
      date: daysAgoIso(5),
      exercises: [
        { exercise: "Push Up", sets: 3, reps: 12 },
        { exercise: "Squat", sets: 3, reps: 15 },
        { exercise: "Shoulder Press", sets: 3, reps: 10 },
      ],
    },
    {
      id: "starter-4",
      title: "Core & Shoulder Finisher",
      date: daysAgoIso(8),
      exercises: [
        { exercise: "Shoulder Press", sets: 4, reps: 10 },
        { exercise: "Leg Raise", sets: 4, reps: 12 },
        { exercise: "Push Up", sets: 2, reps: 15 },
      ],
    },
  ];
}

function getLocalSession(): UserProfile | null {
  return readJson<UserProfile | null>(STORAGE_KEYS.session, null);
}

function setLocalSession(user: UserProfile | null): void {
  if (!user) {
    safeRemoveItem(STORAGE_KEYS.session);
  } else {
    safeSetItem(STORAGE_KEYS.session, JSON.stringify(user));
  }
}

function isLocalGuestActive(): boolean {
  const session = getLocalSession();
  return Boolean(session?.isGuest);
}

function getLocalWorkoutsKey(userId: string): string {
  return `${STORAGE_KEYS.workoutsPrefix}${userId}`;
}

function ensureGuestSeeded(userId: string): void {
  if (userId !== GUEST_USER_ID) return;
  const seedKey = `${STORAGE_KEYS.seededPrefix}${userId}`;
  if (safeGetItem(seedKey) === "true") return;

  const existing = readJson<Workout[] | null>(getLocalWorkoutsKey(userId), null);
  if (!existing || existing.length === 0) {
    safeSetItem(
      getLocalWorkoutsKey(userId),
      JSON.stringify(createGuestStarterWorkouts())
    );
  }
  safeSetItem(seedKey, "true");
}

function getActiveLocalUserId(): string {
  return getLocalSession()?.id ?? GUEST_USER_ID;
}

// ---------------------------------------------------------------------------
// Automatic dual-mode detection
// ---------------------------------------------------------------------------
let cachedMode: AppMode | null = null;
let modeProbePromise: Promise<AppMode> | null = null;

export function getCachedMode(): AppMode | null {
  return cachedMode;
}

export function resetModeCache(): void {
  cachedMode = null;
  modeProbePromise = null;
}

export async function getMode(): Promise<AppMode> {
  if (cachedMode !== null) {
    return cachedMode;
  }

  if (import.meta.env?.VITE_STANDALONE_MODE === "true") {
    cachedMode = "local";
    return cachedMode;
  }

  if (modeProbePromise) {
    return modeProbePromise;
  }

  modeProbePromise = (async (): Promise<AppMode> => {
    if (typeof fetch === "undefined") {
      cachedMode = "local";
      return cachedMode;
    }

    const controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller
      ? setTimeout(() => controller.abort(), 1500)
      : null;

    try {
      const res = await fetch("/api/ping", {
        method: "GET",
        credentials: "include",
        headers: { Accept: "application/json" },
        signal: controller?.signal,
      });

      if (!res.ok) {
        cachedMode = "local";
        return cachedMode;
      }

      const data = await res.json();
      cachedMode = data && typeof data === "object" ? "backend" : "local";
      return cachedMode;
    } catch {
      cachedMode = "local";
      return cachedMode;
    } finally {
      if (timeoutId !== null) clearTimeout(timeoutId);
      modeProbePromise = null;
    }
  })();

  return modeProbePromise;
}

async function shouldUseLocalStorage(): Promise<boolean> {
  if (isLocalGuestActive()) return true;
  const mode = await getMode();
  return mode === "local";
}

// ---------------------------------------------------------------------------
// Built-in On-Device Coach Blaze Coaching Engine
// ---------------------------------------------------------------------------
const COACH_BLAZE_SYSTEM_PROMPT = `You are Coach Blaze, a high-energy, biomechanics-savvy fitness coach for Form Fitness. You give concise, actionable coaching on Pushups, Leg Raises, Shoulder Press, and Squats, as well as programming, progressive overload, warmups, recovery, and nutrition. Keep replies punchy, encouraging, and structured with clear bullet points when helpful.`;

interface ExerciseProgressionTarget {
  exercise: string;
  lastSets: number;
  lastReps: number;
  targetSets: number;
  targetReps: number;
  recommendation: string;
  formCue: string;
}

const EXERCISE_FORM_CUES: Record<string, string> = {
  "Push Up":
    "keep a straight shoulder-hip-ankle line (≥150°), elbows ~45°, lower to ≤100° elbow bend",
  "Leg Raise":
    "keep knees locked (≥145°), press lower back flat to the floor, 3s controlled lower",
  "Shoulder Press":
    "stack wrists over elbows at ≤95°, brace ribs down, press evenly to ≥152° lockout",
  Squat:
    "sit back to parallel (≤100° knee bend), keep chest proud (≥65° torso), drive through mid-foot",
};

function summarizeUserWorkouts(workouts: Workout[]): {
  count: number;
  totalSets: number;
  totalReps: number;
  latest?: Workout;
  byExercise: Record<string, number>;
  leastTrained?: string;
  progressionTargets: Record<string, ExerciseProgressionTarget>;
  daysSinceLastWorkout?: number;
} {
  const byExercise: Record<string, number> = {
    "Push Up": 0,
    "Leg Raise": 0,
    "Shoulder Press": 0,
    Squat: 0,
  };

  let totalSets = 0;
  let totalReps = 0;

  for (const w of workouts) {
    for (const ex of w.exercises ?? []) {
      const sets = Number(ex.sets) || 0;
      const reps = Number(ex.reps) || 0;
      totalSets += sets;
      totalReps += sets * reps;
      const key = ex.exercise;
      byExercise[key] = (byExercise[key] ?? 0) + sets * reps;
    }
  }

  const sorted = [...workouts].sort((a, b) => b.date.localeCompare(a.date));
  const trackedEntries = Object.entries(byExercise);
  trackedEntries.sort((a, b) => a[1] - b[1]);

  // Build progressive overload next-session targets from the most recent logged entry per exercise
  const progressionTargets: Record<string, ExerciseProgressionTarget> = {};
  for (const w of sorted) {
    for (const ex of w.exercises ?? []) {
      const key = ex.exercise;
      if (progressionTargets[key]) continue;
      const lastSets = Math.max(1, Number(ex.sets) || 1);
      const lastReps = Math.max(1, Number(ex.reps) || 1);
      const bumpReps = lastReps < 15;
      const targetSets = bumpReps ? lastSets : Math.min(6, lastSets + 1);
      const targetReps = bumpReps ? Math.min(15, lastReps + 2) : lastReps;
      const recommendation = bumpReps
        ? `${lastSets}×${lastReps} → aim for ${targetSets}×${targetReps} (+${targetReps - lastReps} reps/set)`
        : `${lastSets}×${lastReps} → aim for ${targetSets}×${targetReps} (or add a 3s slow eccentric)`;

      progressionTargets[key] = {
        exercise: key,
        lastSets,
        lastReps,
        targetSets,
        targetReps,
        recommendation,
        formCue:
          EXERCISE_FORM_CUES[key] ??
          "control the 2–3s eccentric and hit full range of motion",
      };
    }
  }

  let daysSinceLastWorkout: number | undefined;
  if (sorted[0]?.date) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(sorted[0].date);
    const latestDate = match
      ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
      : new Date(sorted[0].date);
    if (!Number.isNaN(latestDate.getTime())) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      latestDate.setHours(0, 0, 0, 0);
      daysSinceLastWorkout = Math.max(
        0,
        Math.round((today.getTime() - latestDate.getTime()) / 86_400_000)
      );
    }
  }

  return {
    count: workouts.length,
    totalSets,
    totalReps,
    latest: sorted[0],
    byExercise,
    leastTrained: trackedEntries[0]?.[0],
    progressionTargets,
    daysSinceLastWorkout,
  };
}

function formatWeeklyGoalSummary(
  completedThisWeek: number,
  goal: number,
  percent: number
): string {
  const remaining = Math.max(0, goal - completedThisWeek);
  if (remaining === 0) {
    return `${completedThisWeek} of ${goal} sessions this week (${percent}% — weekly goal hit!)`;
  }
  return `${completedThisWeek} of ${goal} sessions this week (${percent}% — ${remaining} ${remaining === 1 ? "session" : "sessions"} to hit your goal)`;
}

export function generateLocalCoachReply(
  userMessage: string,
  context?: ChatContext
): string {
  const msg = userMessage.trim().toLowerCase();
  const workouts = context?.workouts ?? [];
  const stats = summarizeUserWorkouts(workouts);
  const weeklyGoal = context?.weeklyGoal ?? getWeeklyGoal();
  const weekly = computeWeeklyProgress(workouts, weeklyGoal);
  const weeklySummary = formatWeeklyGoalSummary(
    weekly.completedThisWeek,
    weekly.goal,
    weekly.percent
  );
  const name =
    context?.user?.username?.trim() ||
    context?.user?.email?.split("@")[0] ||
    "Champ";

  const targetList = Object.values(stats.progressionTargets);

  // 1. Personal stats / progress / weekly goal / logged workouts
  if (
    /\b(progress|stats|history|logged|my workouts|how am i doing|summary|volume|recent|goal|weekly|week|streak)\b/.test(
      msg
    )
  ) {
    if (stats.count === 0) {
      return `Let's GO, ${name}! 🔥 You're at **${weeklySummary}** with no sessions logged yet — today is Day 1! Start with a quick 10-minute session in the Live Form Coach (try 3×10 Pushups + 3×12 Squats) and hit **Save to Log**. Once you log sessions, I'll track your weekly goal and build tailored progression targets! 💪`;
    }

    const latestText = stats.latest
      ? `**${stats.latest.title}** on **${stats.latest.date}**`
      : "recent work logged";
    const balanceTip = stats.leastTrained
      ? `\n• **Next focus:** Your lowest-volume move is **${stats.leastTrained}** — hit 3 clean sets next session (${EXERCISE_FORM_CUES[stats.leastTrained] ?? "strict control"}).`
      : "";
    const topTarget = targetList[0];
    const progressionTip = topTarget
      ? `\n• **Progressive overload target:** **${topTarget.exercise}** (${topTarget.recommendation}).`
      : "";
    const recoveryTip =
      weekly.completedThisWeek >= weekly.goal
        ? `\n• **Recovery note:** You already hit your weekly target — take an active recovery/mobility day if joints feel fatigued.`
        : "";

    return `Look at that consistency, ${name}! 🔥 Here's your Form Fitness snapshot:\n• **Weekly Goal:** ${weeklySummary}\n• **Total Sessions:** ${stats.count} (${stats.totalReps.toLocaleString()} reps across ${stats.totalSets} sets)\n• **Latest Workout:** ${latestText}${progressionTip}${balanceTip}${recoveryTip}\nKeep stacking clean reps — quality form builds real strength! 💪`;
  }

  // 2. Pushups form & coaching
  if (/\b(push\s?-?ups?|chest|plank)\b/.test(msg)) {
    const pushupReps = stats.byExercise["Push Up"] ?? 0;
    const pushupTarget = stats.progressionTargets["Push Up"];
    const historyNote =
      pushupTarget
        ? `\n\n**Your next Push Up target:** ${pushupTarget.recommendation} (${pushupReps} total reps logged so far). Hit ≥90% good form before advancing! 🔥`
        : pushupReps > 0
          ? `\n\nYou've already logged **${pushupReps} pushup reps** — let's make the next set your cleanest yet! 🔥`
          : "";
    return `Let's dial in your **Pushups**! 💪\n• **Body line:** Squeeze glutes & brace your abs so shoulder–hip–ankle stays straight (≥150° — no hip sag!).\n• **Elbows & depth:** Tuck elbows ~45° from your torso and lower until elbow angle hits ≤100° (chest close to floor).\n• **Drive:** Exhale as you press cleanly to full lockout (≥145°).\n• **Camera tip:** Set your camera sideways at floor height so the AI sees your full plank alignment.${historyNote}`;
  }

  // 3. Leg Raises form & coaching
  if (/\b(leg\s?-?raises?|lower abs|abs|core)\b/.test(msg)) {
    const legRaiseReps = stats.byExercise["Leg Raise"] ?? 0;
    const legTarget = stats.progressionTargets["Leg Raise"];
    const historyNote =
      legTarget
        ? `\n\n**Your next Leg Raise target:** ${legTarget.recommendation} (${legRaiseReps} total reps logged). Keep the eccentric slow and controlled! 🔥`
        : legRaiseReps > 0
          ? `\n\nYou've already banked **${legRaiseReps} leg raise reps** — keep that core burning! 🔥`
          : "";
    return `Time to torch that core with **Leg Raises**! 🔥\n• **Lock the knees:** Keep knees straight (≥145°) from start to finish — bending knees takes tension off the lower abs.\n• **Back flat:** Press your lower back firmly into the floor (posterior pelvic tilt) before lifting.\n• **Control the eccentric:** Lift smoothly past 115° hip angle, then lower over a slow 3-second count without slamming your heels.${historyNote}`;
  }

  // 4. Shoulder Press form & coaching
  if (/\b(shoulder\s?-?press|overhead|ohp|delts|shoulders)\b/.test(msg)) {
    const pressReps = stats.byExercise["Shoulder Press"] ?? 0;
    const pressTarget = stats.progressionTargets["Shoulder Press"];
    const historyNote =
      pressTarget
        ? `\n\n**Your next Shoulder Press target:** ${pressTarget.recommendation} (${pressReps} total reps logged). Lock out overhead without arching your back! 💪`
        : pressReps > 0
          ? `\n\nYou've logged **${pressReps} shoulder press reps** so far — strong overhead work! 💪`
          : "";
    return `Let's build boulder shoulders with the **Shoulder Press**! 🏋️\n• **Rack position:** Start with wrists stacked right above elbows at shoulder height and elbows bent to ≤95°.\n• **Press path:** Brace ribs down (don't hyperextend your lower back) and drive both arms evenly straight overhead to full lockout (≥152°).\n• **Camera tip:** Face the camera straight-on with overhead space so both arms stay in frame.${historyNote}`;
  }

  // 5. Squats form & coaching
  if (/\b(squats?|legs|quads|glutes|depth|parallel)\b/.test(msg)) {
    const squatReps = stats.byExercise["Squat"] ?? 0;
    const squatTarget = stats.progressionTargets["Squat"];
    const historyNote =
      squatTarget
        ? `\n\n**Your next Squat target:** ${squatTarget.recommendation} (${squatReps} total reps logged). Own parallel depth on every single rep! 🔥`
        : squatReps > 0
          ? `\n\nYou've crushed **${squatReps} squat reps** in your log — let's push for crisp parallel depth! 🔥`
          : "";
    return `Let's lock in bulletproof **Squats**! 🦵🔥\n• **Stance & bracing:** Feet shoulder-width, toes turned slightly out, big breath into your belly.\n• **Hit parallel:** Sit hips back and down until knee angle hits ≤100° with knees tracking over toes.\n• **Chest proud:** Keep your torso upright (≥65° hip-torso angle) — don't collapse forward at the bottom.\n• **Drive up:** Push evenly through mid-foot and heels to full standing lockout (≥155°).${historyNote}`;
  }

  // 6. Workout plan / routine / program
  if (
    /\b(plan|routine|program|workout|schedule|split|circuit|what should i do|suggest)\b/.test(
      msg
    )
  ) {
    const focusNote = stats.leastTrained
      ? `Based on your log (${weeklySummary}), I'm giving extra attention to **${stats.leastTrained}** today!`
      : `You're at **${weeklySummary}** — here's a balanced full-body Form Fitness session you can coach live right now:`;

    const squatLine = stats.progressionTargets["Squat"]
      ? `**Squats** — ${stats.progressionTargets["Squat"].targetSets}×${stats.progressionTargets["Squat"].targetReps} (${stats.progressionTargets["Squat"].formCue})`
      : "**Squats** — 3×12–15 reps (hit parallel every rep)";
    const pushupLine = stats.progressionTargets["Push Up"]
      ? `**Pushups** — ${stats.progressionTargets["Push Up"].targetSets}×${stats.progressionTargets["Push Up"].targetReps} (${stats.progressionTargets["Push Up"].formCue})`
      : "**Pushups** — 3×10–15 reps (strict plank line)";
    const pressLine = stats.progressionTargets["Shoulder Press"]
      ? `**Shoulder Press** — ${stats.progressionTargets["Shoulder Press"].targetSets}×${stats.progressionTargets["Shoulder Press"].targetReps} (${stats.progressionTargets["Shoulder Press"].formCue})`
      : "**Shoulder Press** — 3×10–12 reps (full overhead lockout)";
    const legRaiseLine = stats.progressionTargets["Leg Raise"]
      ? `**Leg Raises** — ${stats.progressionTargets["Leg Raise"].targetSets}×${stats.progressionTargets["Leg Raise"].targetReps} (${stats.progressionTargets["Leg Raise"].formCue})`
      : "**Leg Raises** — 3×12–14 reps (straight knees, 3s lower)";

    return `Let's GO, ${name}! ${focusNote} 🔥\n\n**Form Fitness Power Circuit (60s rest between sets):**\n1. ${squatLine}\n2. ${pushupLine}\n3. ${pressLine}\n4. ${legRaiseLine}\n\nAim for **85%+ Good Form Accuracy** in the Live AI Coach, then save it straight to your Workout Log! 💪`;
  }

  // 7. Progressive overload / getting stronger / building muscle
  if (
    /\b(overload|stronger|strength|hypertrophy|muscle|plateau|improve|level up|next session|target)\b/.test(
      msg
    )
  ) {
    const personalizedTargets =
      targetList.length > 0
        ? `\n\n**Your Next-Session Progression Targets (${weeklySummary}):**\n` +
          targetList
            .slice(0, 4)
            .map(
              (t) =>
                `• **${t.exercise}:** ${t.recommendation} — *Form cue:* ${t.formCue}.`
            )
            .join("\n")
        : `\n\nYou're at **${weeklySummary}** — log a baseline session first and I'll calculate exact next-session set/rep targets for every move.`;

    return `Want to LEVEL UP? Master **Progressive Overload** without sacrificing form! 💥\n• **1. Form Accuracy First:** Hit ≥90% GOOD reps on your current rep target before progressing.\n• **2. Add Reps (Double Progression):** Work a range like 3×10 → 3×15; once you hit 15 clean reps, add a set or increase load/difficulty.\n• **3. Slow the Tempo:** Try a 3-second lowering phase + 1-second pause at the bottom of Pushups or Squats.${personalizedTargets}\n• **Recovery check:** Pair hard overload sessions with 7–9h sleep and 48h between heavy same-muscle days. 🔥`;
  }

  // 8. Warmup / mobility / cooldown / soreness / recovery
  if (
    /\b(warm\s?-?up|stretch|mobility|cool\s?-?down|sore|doms|recovery|rest|pain|injury)\b/.test(
      msg
    )
  ) {
    const loadAdvice =
      weekly.completedThisWeek >= weekly.goal
        ? `You've already hit **${weeklySummary}** — great time to schedule an active recovery day (walking + mobility) so your joints and nervous system bounce back stronger.`
        : stats.daysSinceLastWorkout === 0
          ? `You're at **${weeklySummary}** and already trained today — prioritize hydration, protein, and 10 minutes of gentle stretching tonight.`
          : `You're at **${weeklySummary}** — prime your joints with this dynamic warm-up before your next session.`;

    return `Smart athletes respect prep and recovery! ⚡ ${loadAdvice}\n\n**5-Minute Dynamic Warm-Up:**\n• 30s arm circles + band pull-aparts (primes shoulders for Pushups & Press)\n• 10 cat-cows + 10 world's greatest stretches\n• 15 slow bodyweight squats + 20s hollow hold\n\n**Recovery Pillars:** 7–9 hours sleep, 2–3L water, light walking on sore days, and stop immediately if you feel sharp joint pain (muscle burn is great; joint pain is a signal to adjust). 💪`;
  }

  // 9. Nutrition / protein / diet / fat loss
  if (
    /\b(diet|nutrition|protein|calories|eat|food|cut|bulk|fat loss|weight)\b/.test(
      msg
    )
  ) {
    return `Fuel the machine, ${name}! 🔥\n• **Protein target:** Aim for **1.6–2.2g per kg of bodyweight** daily to repair and build lean muscle.\n• **Pre-workout (45–90m before):** Easy carbs + light protein (e.g., banana + Greek yogurt or oats).\n• **Hydration:** Start every session hydrated with electrolytes.\n• **Consistency beats perfection:** Nail 80% whole foods, stay in a modest deficit for fat loss or small surplus for muscle gain, and train hard! 💪`;
  }

  // 10. Motivation / tired / greeting
  if (/\b(tired|lazy|unmotivated|hard|can't|skip|sore)\b/.test(msg)) {
    return `Tired? That's just your body asking for a WAKE-UP CALL! ⚡🔥 You're at **${weeklySummary}** — don't commit to a huge hour-long grind, commit to **just 5 minutes and 1 set** of 10 clean reps in the Live Form Coach. Action creates motivation, not the other way around. Let's GO, ${name} — you've got this! 💪`;
  }

  if (/\b(hi|hey|hello|sup|yo|what's up|who are you|help)\b/.test(msg)) {
    const workoutGreeting =
      stats.count > 0
        ? ` You're at **${weeklySummary}** with **${stats.count} total sessions (${stats.totalReps.toLocaleString()} reps)** — let's keep that momentum rolling!`
        : ` Your weekly goal is set to **${weekly.goal} sessions/week** — ready to log your first session?`;
    return `HEY ${name}! Let's GO! 💪🔥 I'm **Coach Blaze**, your Form Fitness AI coach.${workoutGreeting}\n\nAsk me anything about:\n• **Form fixes** for Pushups, Squats, Shoulder Press, or Leg Raises\n• **Your weekly goal & progression targets** based on your logged sets\n• **Custom routines**, progressive overload, warm-ups, or recovery!`;
  }

  // 11. Contextual fallback
  const activeHint = context?.activeExercise
    ? ` right now while working on **${context.activeExercise}**`
    : "";
  const statsHint =
    stats.count > 0
      ? ` You're at **${weeklySummary}** (${stats.totalReps.toLocaleString()} total reps logged).`
      : ` Your weekly target is **${weekly.goal} sessions/week**.`;
  const nextCue =
    context?.activeExercise && EXERCISE_FORM_CUES[context.activeExercise]
      ? `\n• **Form cue (${context.activeExercise}):** ${EXERCISE_FORM_CUES[context.activeExercise]}.`
      : "";

  return `I love the drive, ${name}! 🔥${statsHint} Here's how to maximize your training${activeHint}:${nextCue}\n• Focus on controlled tempo (2–3s down, explosive press/drive up) and aim for **≥85% GOOD form** on the AI tracker.\n• Ask me for **"my workout stats"**, **"progressive overload targets"**, a **"full-body workout plan"**, **"recovery advice"**, or form cues for **Pushups, Squats, Shoulder Press, or Leg Raises**! 💪`;
}

async function callGeminiDirect(
  endpointUrl: string,
  history: ChatMessage[],
  userMessage: string,
  context?: ChatContext
): Promise<string | null> {
  const workouts = context?.workouts ?? [];
  const stats = summarizeUserWorkouts(workouts);
  const weekly = computeWeeklyProgress(
    workouts,
    context?.weeklyGoal ?? getWeeklyGoal()
  );
  const contextBlock =
    stats.count > 0
      ? `\n\n[Athlete Context: ${stats.count} logged workouts, ${stats.totalReps} total reps, weekly goal progress: ${weekly.completedThisWeek}/${weekly.goal} sessions (${weekly.percent}%), latest workout: "${stats.latest?.title ?? ""}" on ${stats.latest?.date ?? "N/A"}${context?.activeExercise ? `, currently practicing ${context.activeExercise}` : ""}.]`
      : context?.activeExercise
        ? `\n\n[Athlete Context: Weekly goal ${weekly.goal} sessions/week, currently practicing ${context.activeExercise}.]`
        : `\n\n[Athlete Context: Weekly goal ${weekly.goal} sessions/week.]`;

  const contents = [
    ...history.slice(-8).map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    })),
    {
      role: "user",
      parts: [{ text: userMessage }],
    },
  ];

  // Prepend system persona & context to the first user message
  if (contents.length > 0 && contents[0].role === "user") {
    contents[0].parts[0].text = `${COACH_BLAZE_SYSTEM_PROMPT}${contextBlock}\n\n${contents[0].parts[0].text}`;
  } else {
    contents.unshift({
      role: "user",
      parts: [{ text: `${COACH_BLAZE_SYSTEM_PROMPT}${contextBlock}` }],
    });
  }

  const res = await fetch(endpointUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents,
      generationConfig: { temperature: 0.7 },
    }),
  });

  if (!res.ok) return null;
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  return reply || null;
}

// ---------------------------------------------------------------------------
// Unified API Object
// ---------------------------------------------------------------------------
export const api = {
  getMode,
  getCachedMode,
  resetModeCache,

  auth: {
    async checkAuth(): Promise<AuthCheckResponse> {
      const localSession = getLocalSession();

      // If user explicitly chose Guest mode, honor it seamlessly
      if (localSession?.isGuest) {
        ensureGuestSeeded(localSession.id);
        return { authenticated: true, user: localSession };
      }

      const mode = await getMode();
      if (mode === "backend") {
        try {
          const res = await fetch("/api/auth/check_auth", {
            credentials: "include",
          });
          if (res.ok) {
            const data = (await res.json()) as AuthCheckResponse;
            if (data.authenticated && data.user) {
              return { authenticated: true, user: data.user };
            }
            return { authenticated: false };
          }
        } catch {
          // Fall through to local check
        }
      }

      if (localSession) {
        return { authenticated: true, user: localSession };
      }
      return { authenticated: false };
    },

    async login(email: string, password: string): Promise<UserProfile> {
      const normalizedEmail = email.trim().toLowerCase();
      const mode = await getMode();

      if (mode === "backend") {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ email: normalizedEmail, password }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          user_id?: string;
          email?: string;
          username?: string | null;
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || "Invalid email or password");
        }

        // Clear any leftover local guest session when signing into backend
        setLocalSession(null);

        // Try enriching with username from profile endpoint
        try {
          const profileRes = await fetch("/api/auth/profile", {
            credentials: "include",
          });
          if (profileRes.ok) {
            const profile = (await profileRes.json()) as UserProfile;
            return {
              id: profile.id || data.user_id || normalizedEmail,
              email: profile.email || data.email || normalizedEmail,
              username: profile.username ?? null,
            };
          }
        } catch {
          // Fallback to login response payload
        }

        return {
          id: data.user_id || normalizedEmail,
          email: data.email || normalizedEmail,
          username: data.username ?? null,
        };
      }

      // Local standalone mode
      const users = readJson<StoredLocalUser[]>(STORAGE_KEYS.users, []);
      const match = users.find(
        (u) => u.email.toLowerCase() === normalizedEmail && u.password === password
      );
      if (!match) {
        throw new Error("Invalid email or password");
      }

      const profile: UserProfile = {
        id: match.id,
        email: match.email,
        username: match.username ?? match.email.split("@")[0],
      };
      setLocalSession(profile);
      return profile;
    },

    async register(email: string, password: string): Promise<UserProfile> {
      const normalizedEmail = email.trim().toLowerCase();
      const mode = await getMode();

      if (mode === "backend") {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ email: normalizedEmail, password }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          user_id?: string;
          email?: string;
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || "Registration failed");
        }

        setLocalSession(null);
        return {
          id: data.user_id || normalizedEmail,
          email: data.email || normalizedEmail,
          username: normalizedEmail.split("@")[0],
        };
      }

      // Local standalone mode
      const users = readJson<StoredLocalUser[]>(STORAGE_KEYS.users, []);
      if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        throw new Error("An account with this email already exists");
      }

      const newUser: StoredLocalUser = {
        id: generateId(),
        email: normalizedEmail,
        username: normalizedEmail.split("@")[0],
        password,
      };
      users.push(newUser);
      safeSetItem(STORAGE_KEYS.users, JSON.stringify(users));

      const profile: UserProfile = {
        id: newUser.id,
        email: newUser.email,
        username: newUser.username,
      };
      setLocalSession(profile);
      return profile;
    },

    async loginAsGuest(): Promise<UserProfile> {
      // Preserve existing guest username if customized
      const existing = getLocalSession();
      const guest: UserProfile =
        existing?.isGuest
          ? existing
          : { ...GUEST_DEFAULT_PROFILE };

      ensureGuestSeeded(guest.id);
      setLocalSession(guest);
      return guest;
    },

    async logout(): Promise<void> {
      const wasGuest = isLocalGuestActive();
      setLocalSession(null);

      if (!wasGuest) {
        const mode = await getMode();
        if (mode === "backend") {
          try {
            await fetch("/api/auth/logout", { credentials: "include" });
          } catch {
            // Best-effort backend logout
          }
        }
      }
    },

    async getProfile(): Promise<UserProfile> {
      if (await shouldUseLocalStorage()) {
        const session = getLocalSession();
        if (!session) {
          throw new Error("Not authenticated");
        }
        return session;
      }

      const res = await fetch("/api/auth/profile", {
        credentials: "include",
      });
      if (!res.ok) {
        throw new Error("Failed to load profile");
      }
      return (await res.json()) as UserProfile;
    },

    async updateProfile({ username }: { username: string }): Promise<UserProfile> {
      const trimmed = username.trim();

      if (await shouldUseLocalStorage()) {
        const session = getLocalSession();
        if (!session) {
          throw new Error("Not authenticated");
        }
        const updated: UserProfile = { ...session, username: trimmed };
        setLocalSession(updated);

        if (!session.isGuest) {
          const users = readJson<StoredLocalUser[]>(STORAGE_KEYS.users, []);
          const nextUsers = users.map((u) =>
            u.id === session.id ? { ...u, username: trimmed } : u
          );
          safeSetItem(STORAGE_KEYS.users, JSON.stringify(nextUsers));
        }

        return updated;
      }

      const res = await fetch("/api/auth/update_profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ username: trimmed }),
      });

      if (!res.ok) {
        throw new Error("Failed to update profile");
      }

      const current = await api.auth.getProfile().catch(() => null);
      if (current) {
        return { ...current, username: trimmed };
      }
      return { id: "", email: "", username: trimmed };
    },
  },

  workouts: {
    async list(): Promise<Workout[]> {
      if (await shouldUseLocalStorage()) {
        const userId = getActiveLocalUserId();
        ensureGuestSeeded(userId);
        return readJson<Workout[]>(getLocalWorkoutsKey(userId), []);
      }

      const res = await fetch("/api/mongoget", {
        credentials: "include",
      });
      if (!res.ok) {
        throw new Error("Failed to load workouts");
      }
      const data = (await res.json()) as { workouts?: Workout[] };
      return data.workouts ?? [];
    },

    async create(workout: WorkoutCreateInput): Promise<Workout> {
      if (await shouldUseLocalStorage()) {
        const userId = getActiveLocalUserId();
        ensureGuestSeeded(userId);
        const existing = readJson<Workout[]>(getLocalWorkoutsKey(userId), []);
        const created: Workout = {
          id: workout.id || generateId(),
          title: workout.title,
          date: workout.date,
          exercises: workout.exercises ?? [],
        };
        const next = [created, ...existing];
        safeSetItem(getLocalWorkoutsKey(userId), JSON.stringify(next));
        return created;
      }

      const res = await fetch("/api/mongowrite", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          title: workout.title,
          date: workout.date,
          exercises: workout.exercises ?? [],
        }),
      });

      if (!res.ok) {
        throw new Error("Failed to save workout");
      }

      const data = (await res.json()) as { inserted_id?: string };
      return {
        id: data.inserted_id || workout.id || generateId(),
        title: workout.title,
        date: workout.date,
        exercises: workout.exercises ?? [],
      };
    },

    async update(
      id: string,
      workout: Partial<WorkoutCreateInput>
    ): Promise<Workout> {
      if (await shouldUseLocalStorage()) {
        const userId = getActiveLocalUserId();
        const existing = readJson<Workout[]>(getLocalWorkoutsKey(userId), []);
        let updatedItem: Workout | null = null;
        const next = existing.map((item) => {
          if (item.id !== id) return item;
          updatedItem = {
            ...item,
            ...workout,
            id,
            exercises: workout.exercises ?? item.exercises,
          };
          return updatedItem;
        });
        safeSetItem(getLocalWorkoutsKey(userId), JSON.stringify(next));
        if (!updatedItem) {
          throw new Error("Workout not found");
        }
        return updatedItem;
      }

      const res = await fetch(`/api/workouts/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        credentials: "include",
        body: JSON.stringify(workout),
      });

      if (res.ok) {
        const data = (await res.json().catch(() => null)) as
          | { workout?: Workout }
          | Workout
          | null;
        if (data && "workout" in data && data.workout) {
          return data.workout;
        }
        if (data && "id" in data) {
          return data as Workout;
        }
      }

      return {
        id,
        title: workout.title ?? "Workout",
        date: workout.date ?? new Date().toISOString().split("T")[0],
        exercises: workout.exercises ?? [],
      };
    },

    async delete(id: string): Promise<void> {
      if (await shouldUseLocalStorage()) {
        const userId = getActiveLocalUserId();
        const existing = readJson<Workout[]>(getLocalWorkoutsKey(userId), []);
        const next = existing.filter((w) => w.id !== id);
        safeSetItem(getLocalWorkoutsKey(userId), JSON.stringify(next));
        return;
      }

      try {
        await fetch(`/api/workouts/${encodeURIComponent(id)}`, {
          method: "DELETE",
          credentials: "include",
        });
      } catch {
        // Gracefully tolerate backends without DELETE route
      }
    },
  },

  chat: {
    getGeminiKey(): string {
      return safeGetItem(STORAGE_KEYS.geminiKey) ?? "";
    },

    setGeminiKey(key: string): void {
      const trimmed = key.trim();
      if (!trimmed) {
        safeRemoveItem(STORAGE_KEYS.geminiKey);
      } else {
        safeSetItem(STORAGE_KEYS.geminiKey, trimmed);
      }
    },

    async sendMessage(
      history: ChatMessage[],
      userMessage: string,
      context?: ChatContext
    ): Promise<string> {
      // Priority 1: User-saved Gemini API key or VITE_GEMINI_API_URL
      const savedKey = api.chat.getGeminiKey();
      const envGeminiUrl = import.meta.env?.VITE_GEMINI_API_URL as
        | string
        | undefined;

      const geminiEndpoint = savedKey
        ? `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(savedKey)}`
        : envGeminiUrl?.trim() || "";

      if (geminiEndpoint) {
        try {
          const reply = await callGeminiDirect(
            geminiEndpoint,
            history,
            userMessage,
            context
          );
          if (reply) return reply;
        } catch {
          // Gracefully fall through to backend / on-device coach
        }
      }

      // Priority 2: Backend /api/chat when backend mode is active
      const mode = await getMode();
      if (mode === "backend") {
        try {
          const res = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              history,
              message: userMessage,
              context,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              reply?: string;
              text?: string;
            };
            const text = (data.reply ?? data.text ?? "").trim();
            if (text) return text;
          }
        } catch {
          // Gracefully fall through to on-device coach
        }
      }

      // Priority 3: Built-in On-Device Coach Blaze coaching engine
      return generateLocalCoachReply(userMessage, context);
    },
  },
};
