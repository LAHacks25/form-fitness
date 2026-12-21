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

function summarizeUserWorkouts(workouts: Workout[]): {
  count: number;
  totalSets: number;
  totalReps: number;
  latest?: Workout;
  byExercise: Record<string, number>;
  leastTrained?: string;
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

  return {
    count: workouts.length,
    totalSets,
    totalReps,
    latest: sorted[0],
    byExercise,
    leastTrained: trackedEntries[0]?.[0],
  };
}

function generateOnDeviceCoachReply(
  userMessage: string,
  context?: ChatContext
): string {
  const msg = userMessage.trim().toLowerCase();
  const workouts = context?.workouts ?? [];
  const stats = summarizeUserWorkouts(workouts);
  const name =
    context?.user?.username?.trim() ||
    context?.user?.email?.split("@")[0] ||
    "Champ";

  // 1. Personal stats / progress / logged workouts
  if (
    /\b(progress|stats|history|logged|my workouts|how am i doing|summary|volume|recent)\b/.test(
      msg
    )
  ) {
    if (stats.count === 0) {
      return `Let's GO, ${name}! 🔥 You haven't logged any workouts yet — today is Day 1! Start with a quick 10-minute session in the Live Form Coach (try 3×10 Pushups + 3×12 Squats) and hit **Save to Log**. Once you log sessions, I'll track your volume and build tailored targets! 💪`;
    }

    const latestText = stats.latest
      ? `Your latest session was **${stats.latest.title}** on **${stats.latest.date}**`
      : "You've been putting in work";
    const balanceTip = stats.leastTrained
      ? `\n• **Next focus:** Your lowest-volume move right now is **${stats.leastTrained}** — hit 3 clean sets next session to stay balanced!`
      : "";

    return `Look at that consistency, ${name}! 🔥 Here's your Form Fitness snapshot:\n• **Total Sessions:** ${stats.count}\n• **Total Volume:** ${stats.totalReps.toLocaleString()} reps across ${stats.totalSets} sets\n• **Latest Workout:** ${latestText}${balanceTip}\nKeep stacking clean reps — quality form builds real strength! 💪`;
  }

  // 2. Pushups form & coaching
  if (/\b(push\s?-?ups?|chest|plank)\b/.test(msg)) {
    const pushupReps = stats.byExercise["Push Up"] ?? 0;
    const historyNote =
      pushupReps > 0
        ? `\n\nYou've already logged **${pushupReps} pushup reps** — let's make the next set your cleanest yet! 🔥`
        : "";
    return `Let's dial in your **Pushups**! 💪\n• **Body line:** Squeeze glutes & brace your abs so shoulder–hip–ankle stays straight (≥150° — no hip sag!).\n• **Elbows & depth:** Tuck elbows ~45° from your torso and lower until elbow angle hits ≤100° (chest close to floor).\n• **Drive:** Exhale as you press cleanly to full lockout (≥145°).\n• **Camera tip:** Set your camera sideways at floor height so the AI sees your full plank alignment.${historyNote}`;
  }

  // 3. Leg Raises form & coaching
  if (/\b(leg\s?-?raises?|lower abs|abs|core)\b/.test(msg)) {
    const legRaiseReps = stats.byExercise["Leg Raise"] ?? 0;
    const historyNote =
      legRaiseReps > 0
        ? `\n\nYou've already banked **${legRaiseReps} leg raise reps** — keep that core burning! 🔥`
        : "";
    return `Time to torch that core with **Leg Raises**! 🔥\n• **Lock the knees:** Keep knees straight (≥145°) from start to finish — bending knees takes tension off the lower abs.\n• **Back flat:** Press your lower back firmly into the floor (posterior pelvic tilt) before lifting.\n• **Control the eccentric:** Lift smoothly past 115° hip angle, then lower over a slow 3-second count without slamming your heels.${historyNote}`;
  }

  // 4. Shoulder Press form & coaching
  if (/\b(shoulder\s?-?press|overhead|ohp|delts|shoulders)\b/.test(msg)) {
    const pressReps = stats.byExercise["Shoulder Press"] ?? 0;
    const historyNote =
      pressReps > 0
        ? `\n\nYou've logged **${pressReps} shoulder press reps** so far — strong overhead work! 💪`
        : "";
    return `Let's build boulder shoulders with the **Shoulder Press**! 🏋️\n• **Rack position:** Start with wrists stacked right above elbows at shoulder height and elbows bent to ≤95°.\n• **Press path:** Brace ribs down (don't hyperextend your lower back) and drive both arms evenly straight overhead to full lockout (≥152°).\n• **Camera tip:** Face the camera straight-on with overhead space so both arms stay in frame.${historyNote}`;
  }

  // 5. Squats form & coaching
  if (/\b(squats?|legs|quads|glutes|depth|parallel)\b/.test(msg)) {
    const squatReps = stats.byExercise["Squat"] ?? 0;
    const historyNote =
      squatReps > 0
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
      ? `Based on your log, I'm giving extra attention to **${stats.leastTrained}** today!`
      : "Here's a balanced full-body Form Fitness session you can coach live right now:";
    return `Let's GO, ${name}! ${focusNote} 🔥\n\n**Form Fitness Power Circuit (3–4 Rounds, 60s rest):**\n1. **Squats** — 12–15 reps (hit parallel every rep)\n2. **Pushups** — 10–15 reps (strict plank line)\n3. **Shoulder Press** — 10–12 reps (full overhead lockout)\n4. **Leg Raises** — 12–14 reps (straight knees, 3s lower)\n\nAim for **85%+ Good Form Accuracy** in the Live AI Coach, then save it straight to your Workout Log! 💪`;
  }

  // 7. Progressive overload / getting stronger / building muscle
  if (
    /\b(overload|stronger|strength|hypertrophy|muscle|plateau|improve|level up)\b/.test(
      msg
    )
  ) {
    return `Want to LEVEL UP? Master **Progressive Overload** without sacrificing form! 💥\n• **1. Form Accuracy First:** Hit ≥90% GOOD reps on your current rep target before progressing.\n• **2. Add Reps (Double Progression):** Work a range like 3×10 → 3×15; once you hit 15 clean reps, increase load or difficulty.\n• **3. Slow the Tempo:** Try a 3-second lowering phase + 1-second pause at the bottom of Pushups or Squats.\n• **4. Track Everything:** Log every session so you beat last week's total clean volume by 5–10%! 🔥`;
  }

  // 8. Warmup / mobility / cooldown / soreness / recovery
  if (
    /\b(warm\s?-?up|stretch|mobility|cool\s?-?down|sore|doms|recovery|rest|pain|injury)\b/.test(
      msg
    )
  ) {
    return `Smart athletes respect prep and recovery! ⚡\n\n**5-Minute Dynamic Warm-Up:**\n• 30s arm circles + band pull-aparts (primes shoulders for Pushups & Press)\n• 10 cat-cows + 10 world's greatest stretches\n• 15 slow bodyweight squats + 20s hollow hold\n\n**Recovery Pillars:** 7–9 hours sleep, 2–3L water, light walking on sore days, and stop immediately if you feel sharp joint pain (muscle burn is great; joint pain is a signal to adjust). 💪`;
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
    return `Tired? That's just your body asking for a WAKE-UP CALL! ⚡🔥 Don't commit to a huge hour-long grind — commit to **just 5 minutes and 1 set** of 10 clean reps in the Live Form Coach. Action creates motivation, not the other way around. Let's GO, ${name} — you've got this! 💪`;
  }

  if (/\b(hi|hey|hello|sup|yo|what's up|who are you|help)\b/.test(msg)) {
    const workoutGreeting =
      stats.count > 0
        ? ` You've already logged **${stats.count} workouts (${stats.totalReps.toLocaleString()} reps)** — let's keep that streak rolling!`
        : "";
    return `HEY ${name}! Let's GO! 💪🔥 I'm **Coach Blaze**, your Form Fitness AI coach.${workoutGreeting}\n\nAsk me anything about:\n• **Form fixes** for Pushups, Squats, Shoulder Press, or Leg Raises\n• **Your workout stats** & what to train next\n• **Custom routines**, progressive overload, warm-ups, or recovery!`;
  }

  // 11. Contextual fallback
  const activeHint = context?.activeExercise
    ? ` right now while working on **${context.activeExercise}**`
    : "";
  const statsHint =
    stats.count > 0
      ? ` With **${stats.count} sessions** and **${stats.totalReps.toLocaleString()} reps** in your log, you've already built momentum!`
      : "";

  return `I love the drive, ${name}! 🔥${statsHint} Here's how to maximize your training${activeHint}:\n• Focus on controlled tempo (2–3s down, explosive press/drive up) and aim for **≥85% GOOD form** on the AI tracker.\n• Ask me for **"my workout stats"**, a **"full-body workout plan"**, **"warmup routine"**, or form cues for **Pushups, Squats, Shoulder Press, or Leg Raises**! 💪`;
}

async function callGeminiDirect(
  endpointUrl: string,
  history: ChatMessage[],
  userMessage: string,
  context?: ChatContext
): Promise<string | null> {
  const workouts = context?.workouts ?? [];
  const stats = summarizeUserWorkouts(workouts);
  const contextBlock =
    stats.count > 0
      ? `\n\n[Athlete Context: ${stats.count} logged workouts, ${stats.totalReps} total reps, latest workout: "${stats.latest?.title ?? ""}" on ${stats.latest?.date ?? "N/A"}${context?.activeExercise ? `, currently practicing ${context.activeExercise}` : ""}.]`
      : context?.activeExercise
        ? `\n\n[Athlete Context: Currently practicing ${context.activeExercise}.]`
        : "";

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
      return generateOnDeviceCoachReply(userMessage, context);
    },
  },
};
