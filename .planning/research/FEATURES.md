# Feature Landscape: Form Fitness UI Revamp

**Domain:** Real-time exercise form coaching / fitness web app
**Researched:** 2026-05-19
**Confidence:** HIGH (Apple Fitness, Whoop, Strava, Peloton patterns from training data; shadcn/ui + recharts + framer-motion verified via Context7)

---

## Table Stakes

Features users expect in any 2026 fitness web app UI. Missing = product feels unfinished or dated.

| Feature | Why Expected | Complexity | Component Pattern |
|---------|--------------|------------|-------------------|
| Dark-first color scheme | Gym/workout aesthetic; camera feed reads better on dark | Low | CSS variables via shadcn/ui theme; `dark:` Tailwind variants. Background `oklch(0.09 0 0)` or equivalent zinc-950. |
| Rounded card containers | Apple HIG and every modern fitness app uses `rounded-2xl` or larger | Low | shadcn `Card` with `rounded-2xl` or `rounded-3xl` override; soft inner shadow `shadow-inner` |
| Persistent sidebar navigation | Apple Fitness, Peloton web — icon + label sidebar at `w-16` collapsed, `w-56` expanded | Medium | shadcn `Sidebar` + `SidebarProvider`; icon-only collapse on mobile. Replaces current top Navbar on desktop. |
| Live rep counter — large numeric display | Core product output; users need to read it at a distance (standing at camera) | Low | shadcn `Card` headline with monospace or tabular-nums, `text-7xl font-black`; SSE-driven via existing `Data.tsx` |
| Form grade badge — color-coded | Red/yellow/green band communicates grade instantly without reading | Low | shadcn `Badge` with conditional `bg-green-500 / bg-yellow-500 / bg-red-600`; animated scale pulse on grade change |
| Exercise selector — segmented control style | Modern fitness apps use pill-toggle rather than `<select>` dropdown | Low | shadcn `Tabs` or custom ButtonGroup with `variant="outline"` pills; 3 exercises = 3 pills |
| Video feed with overlay frame | Webcam feed needs a defined boundary — free-floating `<img>` looks unfinished | Low | `rounded-2xl overflow-hidden` wrapper; subtle `ring-1 ring-white/10` inset border |
| Workout log list — clean rows | Standard CRUD table expected for logged sets | Low | shadcn `Table` or stacked `Card` rows with date, exercise, sets/reps, grade badge |
| Search/filter for workout log | Already broken in current app — table stakes for any log UI | Low | shadcn `Input` with search icon left-slot; controlled filter on client side |
| Auth forms — centered card layout | Email/password fields in a centered rounded card with primary CTA button | Low | shadcn `Card` + `Input` + `Button`; full-bleed dark background |
| Loading skeleton states | Prevents layout shift on data fetch; expected in 2026 | Low | shadcn `Skeleton` component; matches shape of the content it replaces |
| Toast notifications | Feedback for save, error, logout — floating message, not blocking modal | Low | shadcn `Sonner` (wraps sonner library); `position: "bottom-right"` |

---

## Differentiators

Features that raise the polish bar. Not universally expected, but visually impactful and achievable within the redesign scope.

| Feature | Value Proposition | Complexity | Component Pattern | Dependency |
|---------|-------------------|------------|-------------------|------------|
| Activity rings (Apple Watch-style) | Instantly recognizable fitness motif; communicates weekly/daily progress at a glance | Medium | Recharts `RadialBarChart` with `innerRadius`/`outerRadius` rings, stacked; violet ring for reps, teal for workouts, red for form score. 2–3 rings max. | Requires persisted workout history in MongoDB (already exists via `/api/mongoget`) |
| Rep counter pulse animation | Each counted rep flashes/scales the number — visceral feedback loop | Low | Framer Motion `motion.span` with `whileTap`-style trigger on SSE message; spring transition `{ type: "spring", stiffness: 400, damping: 15 }` |  SSE stream already in place |
| Grade history sparkline on dashboard | Tiny inline line chart showing grade trend over last 10 reps | Medium | Recharts `LineChart` without axes (sparkline mode: remove `XAxis`, `YAxis`, `CartesianGrid`); 60px tall; colored line matches grade color | Requires accumulating per-rep grade history in component state (no backend change needed) |
| Workout streak counter + calendar heatmap | Strava/GitHub-style contribution heatmap for workout days | High | Custom SVG grid or `react-calendar-heatmap` library; 7-col week grid, colored cells by intensity. Streak number displayed prominently above. | Requires date-indexed workout history; MongoDB data already has timestamps |
| Stat cards with trend arrow | "Total reps this week: 142 (+23%)" with up/down arrow badge — Whoop-style KPI cards | Low–Medium | shadcn `Card` with stat number + shadcn `Badge` variant for trend direction; green arrow-up / red arrow-down | Requires aggregating workout history (new query on existing MongoDB data) |
| Animated number counting | Rep count or weekly total numbers count up from 0 on page enter | Low | Framer Motion + `useMotionValue` + `useTransform`, or lightweight custom `useCountUp` hook; 600ms ease-out | None |
| Profile avatar initials ring | User avatar placeholder with gradient border ring (Apple Fitness profile style) | Low | CSS conic-gradient ring around `w-16 h-16` avatar div; initials derived from username | None |
| Live session status indicator | Pulsing green dot next to "Live" text while camera is active — Twitch-style | Low | CSS `animate-pulse` on a `w-2 h-2 rounded-full bg-green-500`; show/hide based on camera state | None |
| Page transition animations | Route-to-route slide or fade — makes the app feel native, not page-refreshy | Low | Framer Motion `AnimatePresence` + `motion.div` wrapping React Router outlet; `initial={{ opacity: 0, y: 12 }}` `animate={{ opacity: 1, y: 0 }}` | None |
| Glassmorphism chatbot panel | Coach Blaze chat panel with `backdrop-blur` frosted glass effect — visually separates from main content | Low | `bg-white/5 backdrop-blur-lg border border-white/10 rounded-2xl`; Tailwind only, no extra libs | Dark background must be in place first |

---

## Anti-Features

Patterns to deliberately avoid. These are either dated, harmful to usability, or actively detract from the Apple Fitness aesthetic.

| Anti-Feature | Why Avoid | What to Do Instead |
|--------------|-----------|-------------------|
| Neumorphism (extruded plastic look) | Peaked 2020; low-contrast by definition; fails WCAG AA; now reads as an amateur tutorial project | Flat dark cards with `shadow-lg` drop shadow and subtle `border border-white/8` ring |
| Low-contrast glassmorphism text | `text-white/50` on `bg-white/10` = unreadable. Common mistake when pairing frosted glass backgrounds with light text | Use glassmorphism only for panel backgrounds; keep text `text-white` or `text-zinc-100` always |
| Rainbow gradient everything | Overused in 2021–2023 SaaS/fitness apps; looks cheap now | Reserve gradient to ONE element — e.g., the activity rings or a single hero accent. Typography and cards stay flat. |
| Full-bleed video page (old "video" route) | `/video` standalone page is a vestigial route from the hackathon; no navigation context | Inline video in dashboard; retire the `/video` route |
| Horizontal scrolling stat cards on mobile | Horizontal overflow carousels for stats (Carousel.tsx currently) are hard to discover | Vertical stacked cards on mobile; horizontal row only on wide desktop |
| Top-bar-only navigation | Current Navbar is top-only; on desktop fitness dashboards, sidebar nav is standard | Sidebar on desktop (`>= lg`), bottom tab bar on mobile (`< lg`) |
| `<select>` dropdown for exercise selection | Browser-native select looks out of place in a polished dark UI | Segmented pill toggle (shadcn `Tabs` with `grid-cols-3`) |
| Per-page CSS files (per-component `.css` sprawl) | Current codebase has `DashBoxes.css`, `Data.css`, `Navbar.css`, etc. — makes theming fragmented | All styling through Tailwind utility classes + shadcn/ui CSS variables; delete per-component CSS files as pages are rebuilt |
| Gratuitous loading spinners | Spinner on top of empty space with no shape hints feels broken | shadcn `Skeleton` component — matches the layout shape of the content loading |
| Alert dialogs for non-destructive feedback | `window.alert()` or modal dialogs for "Workout saved!" — disruptive, dated | shadcn Sonner toasts (non-blocking, auto-dismiss) |
| Forced light mode or no theme at all | Current app has no theme system — CSS bleed from multiple files | Dark-primary with CSS variable theming; explicitly do NOT add a light mode toggle (out of scope, adds complexity, breaks the dark aesthetic) |

---

## Feature Dependencies

```
Activity rings ──────────────────────────→ Persisted workout history (MongoDB ✓ exists)
Workout streak / heatmap ─────────────────→ Date-indexed workout records (MongoDB ✓ exists, needs aggregation query)
Stat cards with trend arrows ─────────────→ Historical workout data (MongoDB ✓ exists, needs weekly aggregation)
Grade sparkline ──────────────────────────→ Per-rep grade accumulation in component state (no backend change)
Rep pulse animation ──────────────────────→ SSE stream (✓ exists via /api/pushup_data_stream)
Page transitions (AnimatePresence) ───────→ React Router outlet structure (✓ exists, minor wrapping needed)
Glassmorphism chatbot panel ──────────────→ Dark background behind panel (table stakes dark theme)
Sidebar navigation ───────────────────────→ Remove current Navbar; replaces SideBar.tsx (currently unused in routing ✓)
Search/filter fix ────────────────────────→ Controlled React state on existing workoutlogger.tsx
Toast system ─────────────────────────────→ Sonner installed; Toaster placed in App.tsx root
```

---

## Page-by-Page Breakdown

### Dashboard (`/dashboard`) — Live Workout Page

**Table stakes (must build):**
- Split layout: video feed left (60% width on `lg`), live data right (40%)
- Large rep counter: `text-7xl tabular-nums font-black text-white`
- Color-coded form grade badge (shadcn Badge, conditional color)
- Exercise selector as 3-pill toggle above video (shadcn Tabs)
- Start/Stop camera button — prominent, `bg-violet-600 hover:bg-violet-500`, width full on panel
- Live status dot (`animate-pulse bg-green-400`) while camera active
- Skeleton placeholder matching video/data layout while camera initializes

**Differentiators (raise polish):**
- Rep pulse animation on each SSE rep event (Framer Motion spring)
- Grade history sparkline (last 10 reps, Recharts LineChart no-axes mode) beneath grade badge
- Session summary card: total reps, avg grade, duration — appears when camera stopped

---

### Workout Logger (`/workouttracker`) — History + CRUD

**Table stakes (must build):**
- shadcn Table or Card list with columns: Date, Exercise, Sets, Reps, Grade
- Fix broken search/filter — controlled `useState` filter on exercise name
- Add/edit entry via shadcn Dialog (modal form, not inline)
- Delete confirmation via shadcn AlertDialog
- Grade badge per entry (consistent with dashboard)
- Empty state illustration when no workouts logged

**Differentiators (raise polish):**
- Weekly volume area chart (Recharts AreaChart, 8-week window, violet fill `#6c3bee` at 20% opacity)
- Workout streak number + "days in a row" label in a stat card at top of page
- Sortable columns (by date, by exercise, by grade)
- GitHub-style calendar heatmap (7-col grid, cells colored by workout count) — HIGH complexity; mark as optional / phase 2

---

### Profile (`/profile`) — Stats + Settings

**Table stakes (must build):**
- Fix `username AttributeError` bug (per CONCERNS.md) — profile page currently crashes
- Display: username, email, member since date
- Total workouts, total reps, best form grade — three stat cards side by side
- Logout button — styled as `variant="destructive"` outline, not prominent

**Differentiators (raise polish):**
- Activity rings: 3 rings — weekly reps (violet), workout days (teal), avg form score (red)
- Per-exercise breakdown: pushups / leg raises / shoulder press each with their own mini stat (bar chart or single progress bar)
- Avatar with gradient ring border using project accent colors

---

### Home (`/`) — Landing Page

**Table stakes (must build):**
- Hero section: headline + subtitle + CTA to `/dashboard` or `/signup`
- Remove or replace Carousel.tsx (currently uses it) — static hero or simple fade works better
- Feature highlights: 3 cards (Pose Detection, Rep Counter, Form Grading)
- Dark background with the existing violet/teal/red accent palette

**Differentiators (raise polish):**
- Animated hero number: "X reps analyzed" as a count-up on scroll enter
- Subtle background texture: very low-opacity geometric lines or radial gradient behind hero text

---

### Auth (`/login`, `/signup`)

**Table stakes (must build):**
- Centered card layout: `max-w-sm mx-auto` Card on dark full-bleed background
- shadcn Input fields with label above (not floating labels — too low-contrast on dark)
- Primary CTA button: `bg-violet-600`
- Link between login and signup pages
- Error states: inline `text-red-400` below the field, not alert dialogs

**Differentiators (raise polish):**
- Framer Motion fade-in on card mount (`initial={{ opacity: 0, y: 16 }}`)
- Logo / brand mark above form (already have `logo.svg`)

**Anti-patterns to avoid on auth:**
- Floating label animations (low contrast, not worth the complexity)
- Third-party SSO buttons (Auth0 being removed; no OAuth providers in scope)
- Password strength meter (out of scope for this revamp)

---

## Dark-Mode Color Treatment

Based on project's existing palette + Apple Fitness aesthetic:

| Token | Value | Use |
|-------|-------|-----|
| `--background` | `oklch(0.09 0 0)` (zinc-950 equivalent) | Page background |
| `--card` | `oklch(0.13 0 0)` (zinc-900 equivalent) | Card surfaces |
| `--card-border` | `rgba(255,255,255,0.08)` | Card 1px ring |
| `--primary` | `#6c3bee` (violet) | CTAs, ring 1, active nav |
| `--accent-teal` | `#2d4849` | Secondary ring, teal highlights |
| `--accent-red` | `#7D3C3C` | Form grade fail, ring 3, destructive actions |
| `--foreground` | `oklch(0.97 0 0)` | Primary text |
| `--muted-foreground` | `oklch(0.6 0 0)` | Secondary / label text |
| `--grade-good` | `#22c55e` (green-500) | Grade badge: good form |
| `--grade-warn` | `#eab308` (yellow-500) | Grade badge: marginal form |
| `--grade-fail` | `#ef4444` (red-500) | Grade badge: poor form |

**Shadow treatment:** `shadow-lg` with `shadow-black/40` — heavier shadow than default is needed on dark surfaces for depth. Avoid colored shadows (gimmicky on dark BG).

---

## Motion / Animation Budget

Keep animations purposeful and fast. Fitness apps are high-information density — don't let transitions slow the user down.

| Animation | Duration | Easing | Trigger |
|-----------|----------|--------|---------|
| Page enter | 250ms | `ease-out` | Route change |
| Card mount | 200ms | `ease-out` | Component mount |
| Rep pulse | 150ms spring | `stiffness: 400, damping: 15` | SSE rep event |
| Badge grade change | 200ms | `ease-in-out` | Grade value change |
| Activity ring fill | 1000ms | `ease-out` | Page load (ring draws from 0) |
| Sidebar collapse | 200ms | `ease-in-out` | Toggle click |
| Toast appear | 150ms | `ease-out` | Action complete |
| Number count-up | 600ms | `ease-out` | Page enter (profile stats) |

**Budget rule:** No animation exceeds 400ms except the activity ring draw (1s, intentional and impactful). Zero looping animations except the live-session pulse dot.

---

## MVP Recommendation

For the UI revamp milestone, prioritize in this order:

1. **Dark theme foundation** — shadcn/ui installed, CSS variables set, Tailwind dark mode configured. Everything else depends on this.
2. **Dashboard redesign** — the core product loop. Video + rep counter + grade badge + exercise selector. This is the hero page.
3. **Auth pages redesign** — login/signup/profile bugs fixed (username AttributeError). Users hit these on every session.
4. **Workout logger redesign** — fix search bug; clean table/card layout; add/delete via Dialog/AlertDialog.
5. **Home landing page** — last priority; users bypass it after onboarding.

**Defer to a follow-on phase:**
- Activity rings — requires aggregation query on MongoDB history
- Calendar heatmap — high complexity relative to impact
- Animated count-up on profile stats — nice-to-have, low user value
- Session summary card — valuable but not MVP; can ship after core dashboard works

---

## Sources

- shadcn/ui component docs (Context7 `/llmstxt/ui_shadcn_llms_txt`) — HIGH confidence
- Recharts RadialBarChart + LineChart docs (Context7 `/recharts/recharts`) — HIGH confidence
- Framer Motion AnimatePresence + spring transitions (Context7 `/grx7/framer-motion`) — HIGH confidence
- Apple Fitness+ UI patterns (training data, Apple HIG) — HIGH confidence (stable, well-documented)
- Whoop dashboard patterns (training data) — MEDIUM confidence (training cutoff Aug 2025)
- Strava web patterns (training data) — MEDIUM confidence
- Peloton web app patterns (training data) — MEDIUM confidence
- Project codebase map (`.planning/codebase/STRUCTURE.md`) — HIGH confidence (ground truth)
- Project requirements (`.planning/PROJECT.md`) — HIGH confidence (ground truth)
