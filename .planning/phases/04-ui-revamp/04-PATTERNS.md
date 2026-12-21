# Phase 4: UI Revamp - Pattern Map

**Mapped:** 2026-05-20
**Files analyzed:** 31 (new components/pages/config to create + existing files to modify/delete)
**Analogs found:** 22 / 24 new files have a usable codebase analog

> Frontend-only migration: React 19 + Vite 6 + TS-strict, per-page CSS → Tailwind v4 + shadcn/ui, Apple-Fitness dark theme. Backend contracts (`/api/video_feed`, `/api/exercise_data_stream`, auth, workout CRUD, Gemini) consumed unchanged. This map tells the planner which existing file each new file copies behavior from, and which files are deleted vs restyled vs kept.

---

## Disposition Summary (per D-08..D-10, Pitfall 1)

| Disposition | Files |
|-------------|-------|
| **DELETE (markup + CSS)** | `components/Navbar.{tsx,css}`, `components/SideBar.{tsx,css}`, `components/AuthForm.{tsx,css}`, `components/Carousel.{tsx,css}`, `components/DashBoxes.{tsx,css}`, `components/Data.{tsx,css}` (logic→hook), `components/Image.{tsx,css}`, `components/VideoFile.{tsx,css}` (folded into VideoCard), `components/ChatBot.css`, `components/LogoutButton.css` |
| **DELETE (CSS only)** | All 6 page CSS: `pages/{dashboard,home,login,signup,profile}.css`, `pages/workoutlogger/workoutlogger.css`; root `App.css`, `globals.css` |
| **REPLACE (entry CSS)** | `src/index.css` → `@import "tailwindcss"` + `@theme inline` token blocks (UI-04 OKLCH) |
| **KEEP LOGIC, RESTYLE** | `components/LogoutButton.tsx` (footer menu action, D-03), `components/ChatBot.tsx` + `ChatForm.tsx` + `ChatMessage.tsx` (Gemini logic intact, shadcn Sheet shell, D-06) |
| **KEEP AS-IS** | `components/RequireAuth.tsx` (auth guard — Pitfall 4: do NOT touch), `components/ChatBotIcon.tsx` (reused inside restyled chat) |
| **REBUILD (same route, new markup)** | All 6 pages: `pages/{home,dashboard,login,signup,profile}.tsx`, `pages/workoutlogger/workoutlogger.tsx` |
| **MODIFY (config)** | `vite.config.ts` (add tailwind plugin + `@` alias), `tsconfig.json` + `tsconfig.app.json` (add `@/*` paths), `index.html` (FOUC script), `package.json` (deps + `react-is` override), `src/main.tsx` (wrap in ThemeProvider), `src/App.tsx` (AppShell + AnimatePresence) |

> Note `pages/video/video.tsx` exists but is unreferenced by `App.tsx` routes — confirm with planner whether it is dead code; not in scope unless wired in.

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `vite.config.ts` (modify) | config | — | current `vite.config.ts` (keep `/api` proxy) | exact |
| `tsconfig.json` / `tsconfig.app.json` (modify) | config | — | current `tsconfig.app.json` | exact |
| `index.html` (modify) | config | — | current `index.html` | exact |
| `src/index.css` (replace) | config | — | current `src/index.css` / `globals.css` | role-match |
| `src/main.tsx` (modify) | provider mount | — | current `main.tsx` | exact |
| `src/App.tsx` (modify) | route | request-response | current `App.tsx` (RequireAuth wrapping) | exact |
| `components/theme-provider.tsx` (new) | provider | — | none (FOUC script in `index.html` is the real mechanism) | no-analog |
| `components/layout/AppShell.tsx` (new) | layout | — | `App.tsx` route grouping + page `<div>` wrappers | role-match |
| `components/layout/AppSidebar.tsx` (new) | component | request-response | `components/Navbar.tsx` (auth-check + nav links) | role-match |
| `components/layout/PageTransition.tsx` (new) | component | — | none | no-analog |
| `components/dashboard/VideoCard.tsx` (new) | component | streaming (MJPEG) | `components/VideoFile.tsx` + `DashBoxes.tsx` (start/stop) | role+flow |
| `hooks/useExerciseStream.ts` (new) | hook | streaming (SSE) | `components/Data.tsx` (EventSource lifecycle) | exact |
| `components/dashboard/RepCounter.tsx` (new) | component | event-driven | `components/Data.tsx` (reps render) | partial |
| `components/dashboard/GradeBadge.tsx` (new) | component | transform | `components/Data.tsx` (grade string render) | partial |
| `components/dashboard/GradeSparkline.tsx` (new) | component | transform | none (no charting in repo) | no-analog |
| `components/dashboard/ExerciseTabs.tsx` (new) | component | request-response | `pages/dashboard.tsx` (`<select>` → POST `/api/send_string`) | role+flow |
| `components/chat/*` (restyle) | component | request-response | `components/ChatBot.tsx` (Gemini fetch — KEEP) | exact |
| `pages/dashboard.tsx` (rebuild) | page | streaming | current `dashboard.tsx` | exact |
| `pages/workoutlogger/workoutlogger.tsx` (rebuild) | page | CRUD | current `workoutlogger.tsx` | exact |
| `pages/profile.tsx` (rebuild) | page | request-response | current `profile.tsx` | exact |
| `pages/login.tsx` + `pages/signup.tsx` (rebuild) | page | request-response | current `login.tsx`/`signup.tsx` + `AuthForm.tsx` | exact |
| `pages/home.tsx` (rebuild) | page | request-response | current `home.tsx` | exact |
| Test files (`*.test.tsx`) (new) | test | — | `workoutlogger.test.tsx`, `LogoutButton.test.tsx` | exact |

---

## Pattern Assignments

### `src/App.tsx` (route, request-response) — MODIFY

**Analog:** current `src/App.tsx` — keep its `RequireAuth` wrapping exactly (Pitfall 4 / V4 access control: never drop the guard). Add the Sidebar shell around authed routes and `AnimatePresence` keyed on location.

**Current route + guard pattern** (lines 12-25):
```tsx
function App() {
  return (
    <div className="App">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
        <Route path="/login" element={<Login />} />
        <Route path="/workouttracker" element={<RequireAuth><WorkoutLogger /></RequireAuth>} />
        <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
        <Route path="/signup" element={<Signup />} />
      </Routes>
    </div>
  );
}
```

**Target shape (RESEARCH Code Examples + Pattern 4):** wrap `/dashboard`, `/workouttracker`, `/profile` in the `AppShell` (Sidebar) AND keep `<RequireAuth>`; `/`, `/login`, `/signup` stay outside the shell. Keep the route paths identical (`/workouttracker`, not `/workout-tracker`). Add `const location = useLocation()` and `<AnimatePresence mode="wait"><Routes location={location} key={location.pathname}>` (Pitfall 3 — without the key, exit animations never fire). Delete the `import "./App.css"` / `"./globals.css"` lines (UI-02).

---

### `src/main.tsx` (provider mount) — MODIFY

**Analog:** current `main.tsx` — keep `createRoot` + `<BrowserRouter>`. Add `<ThemeProvider defaultTheme="dark">` between BrowserRouter and App, and mount `<Toaster />` (sonner) once at the root for UI-14 toasts.

**Current** (lines 7-11):
```tsx
createRoot(document.getElementById("root") as HTMLElement).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>
);
```

Keep `import "./index.css"` (it becomes the Tailwind entry). The `as HTMLElement` cast is the project's strict-TS convention — preserve it.

---

### `hooks/useExerciseStream.ts` (hook, streaming SSE) — NEW

**Analog:** `src/components/Data.tsx` — this is the exact, verified SSE contract. Extract its `EventSource` lifecycle into a reusable hook; the new RepCounter/GradeBadge consume the hook's return.

**EventSource lifecycle** (`Data.tsx` lines 4-47) — copy the type and endpoint verbatim:
```tsx
interface PushupData { grade: string; reps: number; goodReps: number; }

useEffect(() => {
  const eventSource = new EventSource("/api/exercise_data_stream");
  eventSource.onmessage = (event) => {
    try {
      const parsedData: PushupData = JSON.parse(event.data);
      setData(parsedData);
    } catch (err) { console.error("Failed to parse SSE data:", err); }
  };
  eventSource.onerror = (err) => { console.error("SSE connection error:", err); eventSource.close(); };
  return () => { eventSource.close(); };
}, []);
```

Endpoint is `/api/exercise_data_stream` (NOT `pushup_data_stream` — already renamed in Phase 1/2). Shape `{ grade: string; reps: number; goodReps: number }` is confirmed. The hook should gate subscription on an `active` flag (only connect after Start Camera). Rename the type to `ExerciseData` to match new naming, but keep the field names — backend emits exactly these.

---

### `components/dashboard/VideoCard.tsx` (component, streaming MJPEG) — NEW

**Analog:** `src/components/VideoFile.tsx` (the `<img>`) + `src/components/DashBoxes.tsx` (start/stop logic). Fold both into one stateful card (D-09).

**MJPEG img** (`VideoFile.tsx` lines 8-17):
```tsx
const VideoFeed: React.FC<VideoFeedProps> = ({ hidden }) => (
  <div className="container">
    <img src={"/api/video_feed"} alt="Live camera feed" className={`camera ${hidden ? "hidden" : ""}`} />
    <div className="mimic" />
  </div>
);
```

**Start/stop pattern** (`DashBoxes.tsx` lines 25-34):
```tsx
const startRecording = () => { setIsRecording(true); };
const stopRecording = () => {
  fetch("/api/stop_camera", { method: "GET" })
    .then((response) => response.json())
    .then((data) => console.log(data.message));
  setIsRecording(false);
};
```

**Build-out (D-11/D-12, Pitfall 5):** state machine `idle → connecting (Skeleton) → streaming → error`. Drive `error` off `img.onError` ONLY — a healthy multipart MJPEG never fires a terminal `onLoad` (anti-pattern in RESEARCH). Retry resets `src` with a cache-busting query param. Error state shows inline copy ("Camera unavailable...") + Retry button + `toast()` (sonner). Endpoints unchanged: `/api/video_feed` (stream), `/api/stop_camera` (GET stop). The overlay grade badge is the ONLY glassmorphic element (UI-16).

---

### `components/dashboard/ExerciseTabs.tsx` (component, request-response) — NEW

**Analog:** `pages/dashboard.tsx` lines 15-41 — the existing `<select>` + POST. UI-09 forbids `<select>`; replace with shadcn `Tabs` 3-pill but keep the exact POST contract.

**POST contract to preserve** (`dashboard.tsx` lines 20-39):
```tsx
fetch("/api/send_string", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ message: selectedExercise }),
})
  .then((response) => { if (!response.ok) throw new Error("Network response was not ok"); return response.json(); })
  .then((data) => { setExerciseSelected(true); })
  .catch((error) => { console.error("Error:", error); });
```

Exercise values are the literal strings `"pushups"`, `"legraise"`, `"shoulderpress"` (lines 64-66) — the backend keys on these; do not change them. Tab change fires the POST with `{ message: <value> }`, then mounts the VideoCard stream.

---

### `components/dashboard/RepCounter.tsx` + `GradeBadge.tsx` + `GradeSparkline.tsx` (NEW)

**Analog (data source):** `Data.tsx` lines 51-55 renders `reps`, `goodReps`, `grade`. New components consume `useExerciseStream` instead.
- **RepCounter:** `text-7xl font-black tabular-nums` + Framer Motion spring (stiffness 400, damping ~18) on rep increase — RESEARCH Code Examples.
- **GradeBadge:** color map until backend vocabulary confirmed: contains "GOOD"→green, "BAD"→red, else→yellow (UI-SPEC Color table; Open Question A2 — planner must add a task to read `pushups.py`/`legraise.py`/`shoulderpress.py` `process()`/`grade()` to enumerate the full grade set before fixing thresholds; `pushups.py` is known to return `'BAD'`).
- **GradeSparkline:** no analog — raw recharts `<LineChart>` with hidden axes, `stroke="var(--primary)"`, `isAnimationActive={false}` (RESEARCH Code Examples). Skeleton while no data (D-13).

---

### `components/layout/AppSidebar.tsx` (component, request-response) — NEW

**Analog:** `src/components/Navbar.tsx` — same auth-check-then-render-nav behavior; rebuild as shadcn `Sidebar collapsible="icon"` (D-02).

**Auth-check pattern to reuse** (`Navbar.tsx` lines 10-29) — also identical in `home.tsx` lines 13-32 and `profile.tsx` lines 14-28:
```tsx
const response = await fetch("/api/auth/check_auth", { credentials: "include" });
const data = await response.json();
setIsLoggedIn(data.authenticated);
```

**Nav items (D-01):** Dashboard (`/dashboard`), Workout Logger (`/workouttracker`), Profile (`/profile`). Home is NOT a sidebar link. Footer user menu (D-03): `SidebarFooter > DropdownMenu` (Avatar + email → Profile link + Logout action). The Logout action wires to `LogoutButton`'s handler (below). `useEffect` dependency arrays in these analogs are `[]` — keep that; no router-dependent fetch loops.

---

### `components/LogoutButton.tsx` (KEEP LOGIC, RESTYLE — D-03)

**Analog:** itself. Keep the handler exactly (the `await response.json()` ordering is the REF-09 fix — Pitfall 4). Delete `import "./LogoutButton.css"`. Re-expose as a menu action (not a standalone button) inside the sidebar footer.

**Handler to preserve** (lines 7-18):
```tsx
const handleClick = async () => {
  try {
    const response = await fetch("/api/auth/logout", { credentials: "include" });
    const data = await response.json();   // MUST await before navigate (REF-09)
    navigate("/");
  } catch (error) { console.error(error); }
};
```

---

### `pages/workoutlogger/workoutlogger.tsx` (page, CRUD) — REBUILD

**Analog:** itself — preserve ALL fetch logic and the `filtered.map` rendering (Pitfall 4 / REF-11: do NOT revert to `workouts.map`). Replace the hand-rolled list/modal markup with shadcn `Table` + `Dialog` (add/edit) + `AlertDialog` (delete) + `Input` (search) + `Skeleton` (loading rows, D-13).

**Load contract** (lines 41-49): `GET /api/mongoget` with `credentials: "include"`, response `{ workouts: [...] }`.
**Save contract** (lines 85-104): `POST /api/mongowrite`, `credentials: "include"`, body is the `Workout` payload, response `{ inserted_id }`; on success append `{ ...newWorkout, id: inserted_id }`.
**Filter (KEEP — REF-11)** (lines 112-114):
```tsx
const filtered = workouts.filter((w) => w.title.toLowerCase().includes(query.toLowerCase()));
```
Render rows from `filtered`, never `workouts`. Add a `toast()` on save failure (UI-SPEC copy: "Couldn't save your workout. Please try again."). Add AlertDialog delete confirm (UI-SPEC copy). Empty state copy: "No workouts logged yet" / "Log your first session...".

---

### `pages/login.tsx` + `pages/signup.tsx` + auth form (page, request-response) — REBUILD

**Analog:** `pages/login.tsx`/`signup.tsx` (layout) + `components/AuthForm.tsx` (the fetch logic). `AuthForm.tsx` is deleted (D-10); inline its logic into a shadcn `Card` form (UI-11) or a shared form component.

**Login fetch** (`AuthForm.tsx` lines 45-69) and **register fetch** (lines 21-43) — same shape:
```tsx
const response = await fetch(`/api/auth/login`, {       // or /api/auth/register
  method: "POST",
  headers: { "Content-Type": "application/json" },
  credentials: "include",
  body: JSON.stringify({ email, password }),
});
const data = await response.json();
if (!response.ok) throw new Error(data.error || "Login Failed");
```
On success: `navigate("/")` (line 80). Keep `signingUp` boolean branching. Add shadcn `Input`/`Label` + inline validation (UI-11): "Enter a valid email." / "Password must be at least 8 characters." Generic submit-failure message only (V7 — never surface the raw `data.error` backend trace; the current code logs it but the UI must show "Incorrect email or password.").

---

### `pages/profile.tsx` (page, request-response) — REBUILD

**Analog:** itself. Keep both fetches; render in shadcn `Card` grid + `Skeleton` while `isLoading` (D-13, UI-12). Includes the restyled Logout (now via sidebar footer, so the page itself may drop the inline `<Logout />`).

**Contracts** (lines 18-21, 34-37): `GET /api/auth/profile` → `{ email }`; `GET /api/mongoget` → `{ workouts }` (sums `sets * reps` for total reps, lines 42-48). Note line 34 uses a relative `"api/mongoget"` (no leading slash) — normalize to `/api/mongoget`.

---

### `pages/home.tsx` (page, request-response) — REBUILD; delete `Carousel` (D-08)

**Analog:** itself. Keep the `check_auth` gate that decides the "Get Started" target (`/dashboard` if logged in else `/login`, line 47). Rebuild as hero + shadcn feature `Card`s (UI-13). Delete `Carousel.tsx`/`.css`. Home renders OUTSIDE the sidebar shell.

---

### `components/chat/*` (RESTYLE — D-05/D-06/D-07)

**Analog:** `ChatBot.tsx` + `ChatForm.tsx` + `ChatMessage.tsx` — keep ALL Gemini request logic untouched; reskin only.

**Gemini fetch to preserve** (`ChatBot.tsx` lines 83-117): POST to `import.meta.env.VITE_GEMINI_API_URL` with `{ contents: formattedHistory, generationConfig: { temperature: 0.7 } }`; the Coach Blaze persona prepend (lines 59-81), the `"Thinking..."` placeholder pattern (`ChatForm.tsx` lines 41-51), and `data.candidates[0].content.parts[0].text` parsing all stay. Replace the `.container/.chatbot-popup/.chat-*` CSS markup with FAB + shadcn `Sheet` + `ScrollArea` + `Input` message bubbles. Keep `ChatMessage.tsx` rendering plain `{chat.text}` (NO `dangerouslySetInnerHTML` — XSS / Tampering mitigation). Delete `ChatBot.css`. FAB lives in the AppShell so chat is on all authed pages (D-07).

---

### Config files — MODIFY

- **`vite.config.ts`:** add `tailwindcss()` to `plugins` and `resolve.alias { "@": path.resolve(__dirname, "./src") }`. KEEP the existing `/api` proxy block (lines 10-17) verbatim — it is the dev bridge to Flask.
- **`tsconfig.json` + `tsconfig.app.json`:** add `"baseUrl": "."` + `"paths": { "@/*": ["./src/*"] }` to BOTH (RESEARCH Pattern 1). `tsconfig.app.json` already has `"strict": true` + `noUnusedLocals`/`noUnusedParameters` (lines 19-23) — new shadcn components must satisfy these.
- **`index.html`:** add the FOUC inline `<script>` in `<head>` ABOVE the module script (RESEARCH Pattern 3), reading `localStorage["vite-ui-theme"]` with `"dark"` fallback. The current `<head>` has Google Font `<link>`s (lines 6-20) — system-font stack is the new default (UI-SPEC), so those can be removed.
- **`package.json`:** add deps + `"overrides": { "react-is": "^19.0.0" }`; install with `--legacy-peer-deps` (Pitfall 2). Commit regenerated lockfile (note: `backend/package-lock.json` is an unrelated untracked file in git status — ignore it).

---

## Shared Patterns

### Auth-guarded route (KEEP — do not modify)
**Source:** `components/RequireAuth.tsx` (whole file)
**Apply to:** unchanged — wraps `/dashboard`, `/workouttracker`, `/profile` in `App.tsx`. Returns `null` while probing (no flash), `<Navigate to="/login" replace>` on unauth. Pitfall 4 + V4: never remove this guard when moving routes into the Sidebar shell.

### Session-cookie fetch
**Source:** every backend call uses `credentials: "include"` (`RequireAuth.tsx` L11, `AuthForm.tsx` L28/L51, `workoutlogger.tsx` L42/L91, `profile.tsx` L18, `Navbar.tsx` L16, `home.tsx` L18, `LogoutButton.tsx` L9)
**Apply to:** ALL new fetches to `/api/*` (auth, CRUD, profile). Flask session cookie is the auth boundary (V3). Note: `/api/send_string`, `/api/stop_camera`, and the Gemini call do NOT use it in current code — match existing per-endpoint behavior.

### Auth-status check
**Source:** `Navbar.tsx` lines 12-26 (also `home.tsx`, `profile.tsx`) — `GET /api/auth/check_auth` → `{ authenticated }`
**Apply to:** `AppSidebar.tsx` footer (show user email/avatar) and Home "Get Started" target.

### Error handling / no-trace-leak
**Source:** `AuthForm.tsx` lines 34-42 (`if (!response.ok) throw new Error(data.error || "...")`)
**Apply to:** all form/CRUD components — but per V7, surface a GENERIC user message in the UI (UI-SPEC copy), only `console.error` the detail. VideoCard/save errors also fire a sonner `toast()` (UI-14).

### Test structure (Vitest + RTL — already wired)
**Source:** `workoutlogger.test.tsx` (mock `global.fetch`, `vi.mock` for icons/NavBar/uuid, `render`+`waitFor`+`userEvent`) and `LogoutButton.test.tsx` (deferred-promise ordering proof, mock `useNavigate`)
**Apply to:** all new `*.test.tsx`. Framework is ALREADY installed and configured — `vitest.config.ts` sets `environment: "jsdom"`, `setupFiles: "./src/test/setup.ts"`, `globals: true`; `src/test/setup.ts` imports `@testing-library/jest-dom`. **Correction to RESEARCH "Wave 0":** no config/setup file needs creating — only ADD to `src/test/setup.ts` the `EventSource` / `matchMedia` / `ResizeObserver` polyfills (recharts needs `ResizeObserver` in jsdom). Mock `EventSource` for VideoCard/stream tests; mock `fetch` for ExerciseTabs POST assertions.

---

## No Analog Found

| File | Role | Data Flow | Reason / Source to use instead |
|------|------|-----------|-------------------------------|
| `components/theme-provider.tsx` | provider | — | No theming exists. Use shadcn ThemeProvider + RESEARCH Pattern 3 FOUC script. Dark-only (D-14). |
| `components/layout/PageTransition.tsx` | component | — | No animation in repo. Use RESEARCH Code Examples (Framer Motion motion.div, 250ms ease-out, UI-15). |
| `components/dashboard/GradeSparkline.tsx` | component | transform | No charting library used anywhere. Use RESEARCH Code Examples (raw recharts `<LineChart>`, axes hidden). |
| `components/ui/*` (shadcn primitives) | component | — | Generated by `npx shadcn@latest add`. Not hand-written. |

---

## Metadata

**Analog search scope:** `frontend/src/{pages,components,hooks}`, `frontend/src/{App,main}.tsx`, `frontend/{index.html,vite.config.ts,vitest.config.ts,tsconfig*.json}`
**Files scanned:** 24 source/config files read in full
**Key correction surfaced for planner:** Vitest is configured in `vitest.config.ts` (separate file) with `src/test/setup.ts` already present — RESEARCH/UI-SPEC assumed config lives in `vite.config.ts` and a setup file must be created. Only the polyfill additions to the existing setup file remain.
**Pattern extraction date:** 2026-05-20
