# Phase 4: UI Revamp - Research

**Researched:** 2026-05-20
**Domain:** Frontend design-system migration — Tailwind CSS v4 + shadcn/ui on an existing Vite 6 / React 19 / TS-strict SPA, with live MJPEG + SSE dashboard hero
**Confidence:** HIGH (stack, init steps, theming, stream contracts verified; some integration glue is CITED community pattern)

## Summary

This phase replaces all hand-rolled per-page CSS with a Tailwind v4 + shadcn/ui foundation and rebuilds every page in an Apple Fitness–style dark-first language. The stack is unusually well-specified by the requirements (UI-01..16) and locked by CONTEXT.md, so research focused on the *real* implementation risks: initializing Tailwind v4 + shadcn on an **existing** (not freshly scaffolded) project under React 19 + strict TS, mapping the brand hex palette onto shadcn's OKLCH CSS-variable tokens, FOUC prevention via an inline script, and wiring the unchanged MJPEG `<img>` + EventSource SSE backend contracts into stateful shadcn components.

Two facts materially de-risk this phase versus the brief's assumptions. First, **Phase 1/2 work has already landed**: Auth0 is gone (`main.tsx` is clean), the `RequireAuth` guard exists, the duplicate `/dashboard` route is removed, and the SSE endpoint is already renamed to **`/api/exercise_data_stream`** (the brief still says `/api/pushup_data_stream` — use the renamed path). Second, **Vitest + Testing Library are already installed** (`package.json` devDeps), so the validation architecture only needs a setup file and the `jsdom` environment wired in — not a framework install.

The single highest-risk step is the shadcn init + Tailwind plugin config on this project: React 19 triggers npm `ERESOLVE` peer-dependency errors that require `--legacy-peer-deps`, recharts needs a `react-is` override for React 19, and the `@/` path alias must be added to **both** `tsconfig.json` and `tsconfig.app.json` plus `vite.config.ts` (currently none exist). The FOUC inline script (UI-03) is **not** covered by shadcn's docs and must be authored manually.

**Primary recommendation:** Land Tailwind v4 + `@tailwindcss/vite` + `npx shadcn@latest init` + deletion of all per-page/component CSS + the `@/` alias config + the FOUC inline script as the first wave (single commit per the locked decision), then migrate pages wave-by-wave with the dashboard hero as the centerpiece. Install with `--legacy-peer-deps` and add the recharts `react-is` override.

## User Constraints (from CONTEXT.md)

### Locked Decisions

**Sidebar Navigation (UI-05)**
- D-01: Sidebar nav items are **Dashboard, Workout Logger, Profile**. Home stays the public landing page (logged-out), NOT a sidebar link.
- D-02: Desktop sidebar is a **collapsible icon-rail** (shadcn `Sidebar collapsible="icon"`).
- D-03: Profile + Logout live in a **sidebar footer user menu** (avatar + username → menu). `LogoutButton` logic preserved but restyled as a menu action.
- D-04: Mobile/narrow → **off-canvas drawer** (shadcn Sidebar default — hamburger trigger opens a Sheet); dashboard hero stays full-width.

**Coach Blaze Chatbot**
- D-05: **Floating action button** (bottom-right) opening a **shadcn Sheet** chat panel.
- D-06: **Restyle the chat UI** with shadcn (bubbles, input, scroll area), delete `ChatBot.css`; **keep the Gemini request logic** and `ChatForm`/`ChatMessage` behavior untouched.
- D-07: Reachable on **all authenticated pages** (global FAB in the app shell).

**Legacy Component Disposition**
- D-08: Home: delete `Carousel` + `Carousel.css`; rebuild Home with hero + shadcn feature cards (UI-13).
- D-09: Dashboard: rebuild split-layout hero **from scratch** with shadcn (UI-06..09). Delete `DashBoxes`, `Data`, `Image`; fold MJPEG feed into a new `VideoCard`. Remove their per-component CSS.
- D-10: Shell/auth: delete old `Navbar`, `SideBar`, `AuthForm` (markup + CSS); rebuild as shadcn Sidebar shell + Card-based auth forms (UI-05, UI-11). `LogoutButton` logic kept, restyled per D-03.

**Video Stream & Loading States**
- D-11: Hero `VideoCard` has **full state handling**: skeleton/placeholder before stream loads, explicit **start-camera** affordance, error state with a **Retry** action.
- D-12: MJPEG failure surfaces as **inline error inside the card + Retry button + a Sonner toast** (UI-14).
- D-13: shadcn `Skeleton` states on the **Workout Logger table rows, Profile stats cards, dashboard grade sparkline**.

**Theming**
- D-14: **Dark-only.** `ThemeProvider` still used for tokens, but **no user-facing light/dark toggle**. Clearing `localStorage` must still render dark (UI-03).

### Claude's Discretion
- Exact shadcn component install list and file/folder layout under `frontend/src/components/ui/`.
- Internal structure of new dashboard hero components (beyond the UI-06..09 contract).
- Tailwind v4 token/theme file organization and how violet/teal/red maps onto shadcn CSS variables (UI-04) — as long as the three accent colors stay identifiable.
- Wave/sequencing of page migrations — **subject to the hard constraint that Tailwind init + deletion of all per-page CSS files land in the same commit** (UI-02, Success Criterion 2).

### Deferred Ideas (OUT OF SCOPE)
- None deferred this phase. Light-mode support explicitly declined in favor of dark-only (D-14); revisit only if a future phase requires it.
- Activity rings / streaks / full charts are v2 (STAT-*) — the UI-08 grade **sparkline** is in scope; full rings are not.

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| UI-01 | Tailwind v4 (`tailwindcss`, `@tailwindcss/vite`) + shadcn/ui installed via `npx shadcn@latest init` | Standard Stack + Architecture Pattern 1 (init on existing Vite project) |
| UI-02 | All per-page `.css` deleted in same commit as Tailwind init | Pitfall 1 + CSS inventory (20 files found; deletion list below) |
| UI-03 | Dark default via `ThemeProvider` + FOUC inline `<script>` in `index.html` | Architecture Pattern 3 (FOUC script — must be authored; not in shadcn docs) |
| UI-04 | Brand tokens `primary #6c3bee`, `accent-teal #2d4849`, `accent-red #7D3C3C` as shadcn CSS variables | Architecture Pattern 2 + OKLCH conversion table |
| UI-05 | shadcn `Sidebar` replaces top `Navbar` | Architecture Pattern 4 (Sidebar API) + D-01..D-04 |
| UI-06 | Dashboard hero split layout: video card + rep/grade panel | Architecture Pattern 5 + Code Examples |
| UI-07 | Rep counter `text-7xl font-black tabular-nums` + Framer Motion spring (~150ms, stiffness 400) | Code Examples (spring pulse) |
| UI-08 | Grade as color-coded `Badge` + Recharts axis-free sparkline | Code Examples (Recharts sparkline) |
| UI-09 | Exercise selector = shadcn `Tabs` 3-pill (no `<select>`) | Architecture Pattern 5 + replaces existing `<select>` in dashboard.tsx |
| UI-10 | Workout Logger uses `Table` + `Dialog` (add/edit) + `AlertDialog` (delete) | Standard Stack component list + Pitfall 4 (search filter already fixed in Phase 1) |
| UI-11 | Login/Signup centered `Card` forms with inline validation | Standard Stack + replaces `AuthForm` |
| UI-12 | Profile rebuilt with `Card` layout | Standard Stack |
| UI-13 | Home rebuilt with hero + feature cards | Standard Stack + D-08 |
| UI-14 | `Skeleton` loading states + Sonner toasts | Standard Stack (sonner) + D-12/D-13 |
| UI-15 | Page transitions via `AnimatePresence` 250ms ease-out | Code Examples (AnimatePresence + React Router 7) + Pitfall 3 |
| UI-16 | Glassmorphism only on video overlay badge; cards solid `bg-zinc-800` for WCAG AA | Architecture Pattern 5 + Security/Validation (contrast audit) |

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Live video feed | Backend (MJPEG `<img src="/api/video_feed">`) | Browser (img element + state machine) | Backend renders frames; browser only displays + detects load/error |
| Rep/grade data | Backend (SSE `/api/exercise_data_stream`) | Browser (EventSource + React state) | Backend computes reps/grade from pose; browser subscribes and renders |
| Exercise selection | Browser (shadcn Tabs) → Backend POST `/api/send_string` | — | Selection is client UI state; backend stores active exercise |
| Theme / dark default | Browser (inline script + ThemeProvider) | — | Pure client concern; no SSR in this Vite SPA |
| Auth gating | Browser (`RequireAuth`) + Backend (`@login_required`) | — | Already implemented (Phase 2); UI phase reuses, does not change |
| Workout CRUD | Browser (Table/Dialog) → Backend (`/api/mongowrite`, `/api/mongoget`) | — | UI rebuild only; API contract unchanged |
| Chatbot (Gemini) | Browser (Sheet UI) → Gemini API (`VITE_GEMINI_API_URL`) | — | Restyle shell only; request logic preserved (D-06) |

**Key boundary:** This is a **frontend-only** phase. No tier below the browser changes. Every backend contract is consumed as-is.

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `tailwindcss` | 4.3.0 | Utility CSS engine (v4, CSS-first config) | Required by UI-01; v4 is the current major. [VERIFIED: npm registry] |
| `@tailwindcss/vite` | 4.3.0 | First-party Vite plugin (replaces PostCSS setup) | Required by UI-01; the v4-blessed Vite integration. [VERIFIED: npm registry] |
| `shadcn` (CLI) | 4.7.0 | Component generator/init (`npx shadcn@latest`) | Required by UI-01. Note: the package is `shadcn`, not `shadcn-ui`. [VERIFIED: npm registry] |
| `framer-motion` | 12.39.0 | Spring pulse (UI-07) + AnimatePresence transitions (UI-15) | Required by UI-07/15. Now also published as `motion`; either works, see note. [VERIFIED: npm registry] |
| `recharts` | 3.8.1 | Axis-free grade sparkline (UI-08) | Required by UI-08; shadcn Chart wraps it. **Needs `react-is` override for React 19.** [VERIFIED: npm registry] |
| `sonner` | 2.0.7 | Toast notifications (UI-14, D-12) | Required by UI-14; shadcn's recommended toast (replaced deprecated `toast`). [VERIFIED: npm registry] |

### Supporting (pulled in by `shadcn init` / `add`)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `class-variance-authority` | 0.7.1 | Variant prop API for components | Auto-added by shadcn init. [VERIFIED: npm registry] |
| `clsx` | 2.1.1 | Conditional className join | Part of the `cn()` util. [VERIFIED: npm registry] |
| `tailwind-merge` | 3.6.0 | De-dupe conflicting Tailwind classes | Part of `cn()`. [VERIFIED: npm registry] |
| `lucide-react` | 1.16.0 | Icon set used by shadcn components | Default shadcn icon lib (sidebar, dialog close, etc.). Replaces `react-icons` for shadcn parts. [VERIFIED: npm registry] |
| `tw-animate-css` | 1.4.0 | Tailwind v4 animation utilities | shadcn v4 uses this (replaces the old `tailwindcss-animate` plugin). [VERIFIED: npm registry] |
| `@types/node` | latest | Needed for `path.resolve` in vite.config.ts | Dev dep for the `@` alias. [CITED: ui.shadcn.com/docs/installation/vite] |

### shadcn components to add (Claude's discretion on exact list — recommended set)
`button`, `card`, `badge`, `tabs`, `table`, `dialog`, `alert-dialog`, `skeleton`, `sheet`, `sidebar`, `input`, `label`, `form` (optional), `dropdown-menu` (sidebar footer user menu), `avatar` (footer), `scroll-area` (chat), `sonner` (toaster), `tooltip` (sidebar icon labels), `separator`. The `sidebar` add pulls in `button`, `separator`, `sheet`, `tooltip`, `input`, `skeleton` automatically. `chart` is optional — the sparkline can use raw recharts (lighter than the full Chart wrapper for an axis-free sparkline).

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `framer-motion` | `motion` (same code, new package name, same 12.39.0) | Identical; `framer-motion` name is what UI-07/15 reference — use it for clarity. |
| raw `recharts` sparkline | shadcn `chart` component | shadcn Chart adds ChartContainer/legend/tooltip scaffolding; overkill for an axis-free sparkline. Raw `<LineChart>` with hidden axes is leaner. |
| `lucide-react` icons | keep `react-icons` (already installed) | Mixing is fine, but shadcn components expect `lucide-react`; keep both, prefer lucide inside shadcn parts. |

**Installation:**
```bash
# from frontend/
npm install tailwindcss @tailwindcss/vite --legacy-peer-deps
npm install -D @types/node --legacy-peer-deps
npx shadcn@latest init        # answer "use --legacy-peer-deps" at the React 19 prompt
npm install framer-motion recharts sonner --legacy-peer-deps
# add components (example):
npx shadcn@latest add sidebar card badge tabs table dialog alert-dialog skeleton sheet dropdown-menu avatar scroll-area sonner input label
```

**React 19 / recharts override** — add to `frontend/package.json` before installing recharts to avoid `react-is` mismatch:
```json
"overrides": { "react-is": "^19.0.0" }
```
[CITED: ui.shadcn.com/docs/react-19]

**Version verification (run before pinning):**
```bash
npm view tailwindcss version        # 4.3.0 confirmed 2026-05-20
npm view @tailwindcss/vite version  # 4.3.0
npm view shadcn version             # 4.7.0
npm view framer-motion version      # 12.39.0
npm view recharts version           # 3.8.1
npm view sonner version             # 2.0.7
```

## Package Legitimacy Audit

> slopcheck 0.6.1 was available. **Critical note:** slopcheck auto-detected the *wrong* ecosystem (PyPI) on first run and reported a false "8 SLOP" — the npm packages happen to collide with junk PyPI packages of the same names (the documented cross-ecosystem confusion vector). Re-running with `--ecosystem npm` returned all OK. Always force `--ecosystem npm` for this Node project.

| Package | Registry | Age | Source Repo | slopcheck (npm) | Disposition |
|---------|----------|-----|-------------|-----------------|-------------|
| tailwindcss | npm | mature (4.3.0, 2026-05-20) | github.com/tailwindlabs/tailwindcss | [OK] | Approved |
| @tailwindcss/vite | npm | mature (4.3.0) | github.com/tailwindlabs/tailwindcss | [OK] | Approved |
| shadcn | npm | mature (4.7.0) | github.com/shadcn-ui/ui | [OK] | Approved |
| framer-motion | npm | mature (12.39.0) | github.com/motiondivision/motion | [OK] | Approved |
| recharts | npm | mature (3.8.1) | github.com/recharts/recharts | [OK] | Approved |
| sonner | npm | mature (2.0.7) | github.com/emilkowalski/sonner | [OK] | Approved |
| class-variance-authority | npm | mature (0.7.1) | github.com/joe-bell/cva | [OK] | Approved |
| clsx | npm | mature (2.1.1) | github.com/lukeed/clsx | [OK] | Approved |
| tailwind-merge | npm | mature (3.6.0) | github.com/dcastil/tailwind-merge | [OK] | Approved |
| lucide-react | npm | mature (1.16.0) | github.com/lucide-icons/lucide | [OK] | Approved |
| tw-animate-css | npm | mature (1.4.0) | github.com/wombosvideo/tw-animate-css | [OK] | Approved |

**Packages removed due to slopcheck [SLOP] verdict:** none (the PyPI false-positive was a tooling misfire, corrected with `--ecosystem npm`).
**Packages flagged as suspicious [SUS]:** none.

## Architecture Patterns

### System Architecture Diagram

```
                          BROWSER (React 19 SPA)
  ┌──────────────────────────────────────────────────────────────────┐
  │  index.html                                                        │
  │   └─ inline <script> (FOUC): set documentElement.classList.dark    │
  │        BEFORE React mounts  ──────────────► (UI-03)                │
  │                                                                    │
  │  main.tsx → <BrowserRouter> → <ThemeProvider defaultTheme="dark">  │
  │                                  │                                 │
  │            ┌─────────────────────┴───────────────────────┐        │
  │   PUBLIC (no shell)                       AUTHED (Sidebar shell)   │
  │   /  /login  /signup                      <SidebarProvider>        │
  │   (Home hero, Card forms)                  ├ Sidebar (icon-rail)   │
  │                                            │  footer user menu     │
  │                                            │  → Logout action      │
  │                                            └ SidebarInset          │
  │                                               ├ /dashboard (hero)  │
  │                                               ├ /workouttracker    │
  │                                               └ /profile           │
  │                                            + global FAB → Sheet    │
  │                                              (Coach Blaze chat)    │
  │                                                                    │
  │  AnimatePresence (key=location.pathname, 250ms ease-out) wraps     │
  │  the routed content (UI-15)                                        │
  └───────────┬──────────────────────────┬──────────────────┬─────────┘
              │ <img src=                 │ EventSource      │ fetch POST
              │  /api/video_feed>         │ /api/exercise_   │ /api/send_string
              │ (MJPEG, onError only)     │  data_stream     │ /api/stop_camera
              ▼                           ▼ (SSE)            ▼ + workout CRUD
  ┌──────────────────────────────────────────────────────────────────┐
  │  FLASK BACKEND  (unchanged — frontend-only phase)                  │
  │   video_feed (multipart MJPEG) · exercise_data_stream (SSE JSON)   │
  │   {grade, reps, goodReps}  · auth · workout CRUD · Gemini proxy    │
  └──────────────────────────────────────────────────────────────────┘
```

### Recommended Project Structure
```
frontend/src/
├── components/
│   ├── ui/                  # shadcn-generated primitives (button, card, sidebar, ...)
│   ├── layout/
│   │   ├── AppShell.tsx     # SidebarProvider + Sidebar + SidebarInset wrapper for authed routes
│   │   ├── AppSidebar.tsx   # nav items (D-01) + footer user menu (D-03)
│   │   └── PageTransition.tsx  # motion.div wrapper (UI-15)
│   ├── dashboard/
│   │   ├── VideoCard.tsx    # MJPEG <img> + skeleton/start/error/retry state machine (D-11/12)
│   │   ├── RepCounter.tsx   # text-7xl tabular-nums + spring pulse (UI-07)
│   │   ├── GradeBadge.tsx   # color-coded Badge (UI-08)
│   │   ├── GradeSparkline.tsx  # recharts axis-free line (UI-08)
│   │   └── ExerciseTabs.tsx # 3-pill Tabs → POST /api/send_string (UI-09)
│   ├── chat/                # restyled Coach Blaze (FAB + Sheet) — keep ChatForm/ChatMessage logic
│   └── theme-provider.tsx   # dark-only ThemeProvider (D-14)
├── lib/utils.ts             # cn() helper (generated by shadcn init)
├── hooks/
│   └── useExerciseStream.ts # EventSource subscription → {grade, reps, goodReps}
├── pages/                   # rebuilt: home, dashboard, login, signup, profile, workoutlogger
├── index.css                # @import "tailwindcss"; @theme; :root/.dark token blocks
└── main.tsx
```

### Pattern 1: Tailwind v4 + shadcn init on an EXISTING Vite project
**What:** Configure the v4 Vite plugin, the `@` alias in tsconfig + vite, then run shadcn init.
**When to use:** Wave 1, before any page migration.

```typescript
// vite.config.ts  (add tailwindcss() plugin + @ alias; keep existing /api proxy)
import path from "path"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  server: { host: "localhost", port: 5173,
    proxy: { "/api": { target: "http://127.0.0.1:5000", changeOrigin: true, secure: false } } },
})
```
```jsonc
// tsconfig.json  AND  tsconfig.app.json — add to compilerOptions in BOTH:
"baseUrl": ".",
"paths": { "@/*": ["./src/*"] }
```
```css
/* src/index.css — replaces the old reset/globals */
@import "tailwindcss";
```
[CITED: ui.shadcn.com/docs/installation/vite] — the brief's `-t vite` template flag is optional; init auto-detects Vite. `@types/node` is required for `path` in vite.config.ts.

### Pattern 2: Brand palette → shadcn OKLCH CSS variables (UI-04)
**What:** shadcn v4 stores tokens as OKLCH under `:root` and `.dark`, exposed to Tailwind via `@theme inline`.
**When to use:** During init, in `index.css`.

The three brand hex colors converted to OKLCH (CSS Color 4 / sRGB) — **verified by local conversion**:

| Token | Hex | OKLCH |
|-------|-----|-------|
| `--primary` (violet) | `#6c3bee` | `oklch(0.5279 0.2470 287.06)` |
| `--accent-teal` (custom) | `#2d4849` | `oklch(0.3805 0.0328 198.83)` |
| `--accent-red` (custom) | `#7D3C3C` | `oklch(0.4402 0.0905 21.43)` |

```css
/* src/index.css (after @import "tailwindcss";) */
@custom-variant dark (&:is(.dark *));

:root, .dark {            /* dark-only: identical block, no light variant needed (D-14) */
  --background: oklch(0.18 0 0);          /* near-zinc-900 */
  --foreground: oklch(0.985 0 0);
  --card: oklch(0.21 0 0);                /* solid bg-zinc-800 region (UI-16) */
  --card-foreground: oklch(0.985 0 0);
  --primary: oklch(0.5279 0.2470 287.06);          /* #6c3bee violet */
  --primary-foreground: oklch(0.985 0 0);
  --accent-teal: oklch(0.3805 0.0328 198.83);      /* #2d4849 */
  --accent-red: oklch(0.4402 0.0905 21.43);        /* #7D3C3C */
  --ring: oklch(0.5279 0.2470 287.06);
  /* ...remaining shadcn tokens (secondary, muted, border, input, destructive) */
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-accent-teal: var(--accent-teal);   /* → utility: bg-accent-teal, text-accent-teal */
  --color-accent-red: var(--accent-red);
  --color-ring: var(--ring);
}
```
**Guidance from the ecosystem:** map the violet onto shadcn's `--primary` (it drives primary buttons/rings, which fits a brand accent). Keep teal/red as *named custom tokens* (`--accent-teal`, `--accent-red`) rather than overwriting shadcn's generic `--accent` — that keeps all three identifiable per UI-04 and the discretion clause. Every background token needs a matching `-foreground` for contrast. [CITED: ui.shadcn.com/docs/theming], [CITED: ui.shadcn.com/docs/tailwind-v4]

### Pattern 3: FOUC-prevention inline script (UI-03)
**What:** Set the `dark` class on `<html>` synchronously in `<head>` before the React bundle loads.
**When to use:** Wave 1, in `index.html`.

```html
<!-- index.html, in <head>, ABOVE the module script -->
<script>
  // Dark-only (D-14): default dark; localStorage may override but never to a missing/other state.
  (function () {
    try {
      var t = localStorage.getItem("vite-ui-theme") || "dark";
      document.documentElement.classList.toggle("dark", t !== "light");
    } catch (e) { document.documentElement.classList.add("dark"); }
  })();
</script>
```
This is **not** provided by shadcn's docs (their Vite ThemeProvider only sets the class inside React, which flashes). The inline script is the project-mandated addition. The success criterion "clearing localStorage still renders dark" is satisfied because the fallback is `"dark"`. [CITED: tailwindcss.com/docs/dark-mode], [VERIFIED: shadcn dark-mode/vite docs do NOT include FOUC script]

### Pattern 4: shadcn Sidebar app shell (UI-05, D-01..D-04)
**What:** `SidebarProvider` → `Sidebar collapsible="icon"` → `SidebarInset` for content. Mobile auto-renders as an off-canvas Sheet — no extra config.
**When to use:** Wrap only the authed routes (`/dashboard`, `/workouttracker`, `/profile`); Home/Login/Signup render outside the shell.

- Structure: `SidebarProvider > Sidebar(collapsible="icon") > [SidebarHeader, SidebarContent(SidebarMenu > SidebarMenuItem > SidebarMenuButton), SidebarFooter] + SidebarInset`.
- `SidebarTrigger` is the hamburger/toggle (cmd/ctrl+B shortcut built in).
- `useSidebar()` exposes `state`, `isMobile`, `toggleSidebar()` — use `isMobile` if any custom mobile behavior is needed (default off-canvas Sheet is automatic).
- Footer user menu (D-03): `SidebarFooter > SidebarMenu > DropdownMenu` (avatar + username trigger → Profile link + Logout action).
- `npx shadcn add sidebar` auto-pulls `button`, `separator`, `sheet`, `tooltip`, `input`, `skeleton`.
[CITED: ui.shadcn.com/docs/components/sidebar]

### Pattern 5: Dashboard hero (UI-06..09, UI-16)
**What:** Two-column split — `VideoCard` (left) + rep/grade panel (right). Tabs above or in the panel select the exercise.
- Card uses solid `bg-zinc-800` (UI-16); the **only** glassmorphic element is the overlay badge on top of the live video (`backdrop-blur` + semi-transparent bg).
- Exercise selection: `Tabs` 3-pill (`pushups` / `legraise` / `shoulderpress`) → on change, POST `/api/send_string` with `{message: value}` (existing contract from `dashboard.tsx`), then mount the VideoCard stream.
- Rep counter: `text-7xl font-black tabular-nums`; spring-pulse on each rep increase (Pattern in Code Examples).
- Grade: `Badge` colored by grade value (`GOOD`→green, mid→yellow, `BAD`→red) + recharts sparkline of recent grades beneath.

### Anti-Patterns to Avoid
- **Incremental CSS deletion.** Deleting per-page CSS file-by-file across commits causes specificity wars between Tailwind preflight and leftover global CSS. Delete all in the init commit (locked decision + STATE.md).
- **Overwriting shadcn `--accent` with teal.** That hides the third brand color behind a generic role and breaks hover-state semantics. Use named `--accent-teal`/`--accent-red` tokens.
- **Relying on `<img>` `onLoad` to detect a healthy MJPEG stream.** A multipart MJPEG stream keeps the connection open and never fires a terminal `load` — only `onError` is reliable for failure. Drive the state machine off `onError` + an explicit start action, not `onLoad`.
- **Wrapping `<Routes>` in AnimatePresence without a keyed `location`.** Without `key={location.pathname}` exit animations never fire (see Pitfall 3).
- **Using glassmorphism on content cards.** Violates UI-16 / WCAG AA; only the video overlay badge may be glassmorphic.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Toast/notification system | Custom toast portal + timers | `sonner` (`<Toaster />` + `toast()`) | UI-14 mandates Sonner; handles stacking, a11y, dismissal. |
| Accessible dialog/modal | Custom modal with focus trap | shadcn `Dialog` / `AlertDialog` (Radix) | Focus trap, ESC, scroll lock, ARIA done right. |
| Collapsible responsive sidebar | Custom drawer + media queries | shadcn `Sidebar` | Mobile Sheet, icon-rail, keyboard shortcut, cookie persistence built in. |
| Segmented control | Styled radio group | shadcn `Tabs` | UI-09 mandates Tabs; keyboard + ARIA tablist semantics. |
| className merging | String concatenation | `cn()` (clsx + tailwind-merge) | De-dupes conflicting Tailwind classes; generated by init. |
| Spring physics for rep pulse | CSS keyframes guesswork | Framer Motion `type: "spring"` | UI-07 specifies stiffness 400; spring config is exact + interruptible. |
| Sparkline | SVG path math | recharts `<LineChart>` axes hidden | UI-08 mandates Recharts; responsive + data-driven. |
| Theme flash prevention | React-only class toggle | Inline `<head>` script | React runs after paint → flash. Inline script runs before paint. |

**Key insight:** Almost every UI primitive in this phase is dictated by the requirements to a specific library. The hand-rolling risk is *not* picking libraries — it's re-implementing behavior the chosen libraries already provide (especially the MJPEG state machine and theme-flash prevention).

## Common Pitfalls

### Pitfall 1: CSS-deletion count mismatch (UI-02)
**What goes wrong:** UI-02 says "all 7 per-page `.css` files" but there are **20** `.css` files in `src/`. Deleting only the 6 page files leaves component CSS importing into deleted/rebuilt components and causes build errors or stale styles.
**Why it happens:** The requirement's "7" counts page-level CSS; the literal repo has page CSS + component CSS + 3 root files.
**How to avoid:** Delete the full set in the init commit. Inventory (verified by `find`):
- Page CSS (6): `pages/dashboard.css`, `pages/home.css`, `pages/login.css`, `pages/signup.css`, `pages/profile.css`, `pages/workoutlogger/workoutlogger.css`
- Component CSS (10): `AuthForm.css`, `Carousel.css`, `ChatBot.css`, `DashBoxes.css`, `Data.css`, `Image.css`, `LogoutButton.css`, `Navbar.css`, `SideBar.css`, `VideoFile.css`
- Root CSS (3): `App.css`, `globals.css`, `index.css` (replace `index.css` with `@import "tailwindcss"` + tokens; delete `App.css`/`globals.css`)
Remove every `import "./*.css"` statement too, or the build breaks.
**Warning signs:** Vite "Failed to resolve import './X.css'" errors.

### Pitfall 2: React 19 peer-dependency install failures
**What goes wrong:** `npm install` of shadcn deps throws `ERESOLVE unable to resolve dependency tree`; recharts renders blank or throws on `react-is`.
**Why it happens:** Some Radix/recharts deps haven't declared React 19 peers; recharts pins an older `react-is`.
**How to avoid:** Use `--legacy-peer-deps` for all installs (shadcn CLI prompts for this on React 19), and add `"overrides": { "react-is": "^19.0.0" }` to package.json.
**Warning signs:** ERESOLVE errors; recharts charts not rendering.
[CITED: ui.shadcn.com/docs/react-19]

### Pitfall 3: AnimatePresence exit animations never fire (UI-15)
**What goes wrong:** Page transitions only animate *in*, never *out*, or routes flash without animating.
**Why it happens:** `<Routes>` must receive an explicit `location` and the wrapper must be `key`ed by `location.pathname`; `AnimatePresence mode="wait"` is needed so the exiting page finishes before the next mounts.
**How to avoid:** See Code Examples. In React Router 7 this pattern still requires `useLocation()` + keyed Routes (no `<Outlet>` in this app's App.tsx — the same approach works on `<Routes>` directly).
**Warning signs:** No exit animation; both pages briefly visible.
[CITED: blog.sethcorker.com/page-transitions-in-react-router-with-framer-motion]

### Pitfall 4: Re-implementing already-fixed bugs
**What goes wrong:** Re-fixing the Workout Logger search filter, duplicate `/dashboard` route, or `LogoutButton` await — these were Phase 1 (REF-09/10/11) fixes that **already landed**.
**Why it happens:** The brief and CONCERNS.md describe them as in-scope, but the current code shows `RequireAuth` present, single `/dashboard` route, and SSE renamed.
**How to avoid:** When rebuilding `workoutlogger.tsx`, preserve the working `filtered.map` behavior (don't reintroduce `workouts.map`). When restyling `LogoutButton` into the footer menu (D-03), keep the `await response.json()` fix. Verify against current source, not CONCERNS.md.
**Warning signs:** Search box not filtering after rebuild; logout navigating before completion.

### Pitfall 5: MJPEG stream state machine driven by wrong events
**What goes wrong:** VideoCard skeleton never clears, or "loaded" state is reported when the stream is actually dead.
**Why it happens:** A successful multipart MJPEG `<img>` does not fire a clean terminal `onLoad`; `onError` fires on failure (camera busy, backend down, 401).
**How to avoid:** State machine: `idle → (user clicks Start) → connecting (skeleton) → streaming` ; transition to `error` only on `img.onError`; Retry resets `src` (append a cache-busting query param to force re-request). Surface error inline + Sonner toast (D-12).
**Warning signs:** Spinner forever, or "live" UI over a frozen frame.
[CITED: dev.to/anoopmundathan/how-to-retry-image-in-react-36nh]

## Code Examples

### Rep counter spring pulse (UI-07)
```tsx
// RepCounter.tsx — spring pulse on each rep increase
// Source pattern: framer-motion useAnimationControls + spring (stiffness 400 ≈ ~150ms settle)
import { motion, useAnimationControls } from "framer-motion";
import { useEffect } from "react";

export function RepCounter({ reps }: { reps: number }) {
  const controls = useAnimationControls();
  useEffect(() => {
    controls.start({ scale: [1, 1.18, 1], transition: { type: "spring", stiffness: 400, damping: 18 } });
  }, [reps, controls]);
  return (
    <motion.span animate={controls} className="text-7xl font-black tabular-nums text-foreground">
      {reps}
    </motion.span>
  );
}
```
[CITED: framer-motion docs — spring transition with stiffness]

### Page transitions (UI-15)
```tsx
// App.tsx — keyed Routes inside AnimatePresence (React Router 7)
import { Routes, Route, useLocation } from "react-router-dom";
import { AnimatePresence } from "framer-motion";

function App() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        {/* each page wrapped in <PageTransition> (motion.div, 250ms ease-out) */}
      </Routes>
    </AnimatePresence>
  );
}
```
```tsx
// PageTransition.tsx
import { motion } from "framer-motion";
export const PageTransition = ({ children }: { children: React.ReactNode }) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
    transition={{ duration: 0.25, ease: "easeOut" }}>
    {children}
  </motion.div>
);
```
[CITED: blog.sethcorker.com/page-transitions-in-react-router-with-framer-motion]

### Recharts axis-free sparkline (UI-08)
```tsx
// GradeSparkline.tsx — no axes, no grid, no tooltip
import { LineChart, Line, ResponsiveContainer } from "recharts";

export function GradeSparkline({ data }: { data: { v: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={48}>
      <LineChart data={data}>
        <Line type="monotone" dataKey="v" stroke="var(--primary)" strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
```
Omit `<XAxis>`, `<YAxis>`, `<CartesianGrid>`, `<Tooltip>` entirely (or set `hide`/`content={false}`). [CITED: github.com/recharts/recharts]

### Exercise stream hook (consumes existing SSE contract)
```tsx
// useExerciseStream.ts — backend emits {grade, reps, goodReps} on /api/exercise_data_stream
import { useEffect, useState } from "react";

type ExerciseData = { grade: string; reps: number; goodReps: number };

export function useExerciseStream(active: boolean) {
  const [data, setData] = useState<ExerciseData>({ grade: "", reps: 0, goodReps: 0 });
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!active) return;
    const es = new EventSource("/api/exercise_data_stream");
    es.onopen = () => setConnected(true);
    es.onmessage = (e) => { try { setData(JSON.parse(e.data)); } catch {} };
    es.onerror = () => { setConnected(false); /* readyState===2 → closed; recreate if desired */ };
    return () => es.close();
  }, [active]);
  return { data, connected };
}
```
[VERIFIED: src/components/Data.tsx — current endpoint is `/api/exercise_data_stream`, shape `{grade, reps, goodReps}`], [CITED: developer.mozilla.org EventSource error_event]

## Runtime State Inventory

> This is a frontend-only UI rebuild (no rename of stored keys, no service config). Brief inventory for completeness:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | localStorage key `vite-ui-theme` (new, written by ThemeProvider) | None — new key; FOUC script reads it with a dark fallback |
| Live service config | None — no external service config changes | None |
| OS-registered state | None | None |
| Secrets/env vars | `VITE_GEMINI_API_URL` (consumed unchanged by restyled chat) | None — chat request logic preserved (D-06) |
| Build artifacts | `frontend/node_modules` grows (new deps); `package-lock.json` regenerated | Run `npm install`; commit updated lockfile |

**Nothing found that requires data migration.** The only persisted client state is the new theme key, which is defensively defaulted.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `tailwind.config.js` + PostCSS | CSS-first `@theme` + `@tailwindcss/vite` plugin | Tailwind v4 | No JS config file; tokens live in CSS. |
| HSL shadcn tokens | OKLCH tokens | shadcn v4 | Brand colors must be OKLCH (conversion table provided). |
| `tailwindcss-animate` plugin | `tw-animate-css` | shadcn v4 | Different package; init handles it. |
| shadcn `toast` component | `sonner` | 2024+ | UI-14 already specifies Sonner. |
| `shadcn-ui` CLI package | `shadcn` CLI package | 2024 | Use `npx shadcn@latest`, not `shadcn-ui`. |
| `<select>` exercise picker (current dashboard.tsx) | shadcn `Tabs` 3-pill | this phase | UI-09 forbids dropdown. |

**Deprecated/outdated:**
- `tailwind.config.js` is not needed for v4 (CSS-first). shadcn may still emit a minimal one — fine to keep empty, but tokens go in CSS.
- `react-icons` (installed) — keep for non-shadcn icons, but shadcn primitives use `lucide-react`.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `--primary` should hold the violet brand color (vs adding a separate `--brand`) | Pattern 2 | Low — discretion area; if hover semantics conflict, switch violet to `--brand` and keep shadcn default `--primary`. |
| A2 | Grade values from SSE are categorical strings like `GOOD`/`BAD` for Badge color mapping | Pattern 5 | Medium — `Data.tsx` shows `grade: string` and backend returns `'BAD'`; verify the full grade vocabulary (GOOD/OK/BAD?) against pushups/legraise/shoulderpress `process()` before fixing badge thresholds. |
| A3 | Damping ~18 produces a ~150ms settle at stiffness 400 | Code Examples (RepCounter) | Low — tune damping during implementation; UI-07 fixes stiffness 400, not damping. |
| A4 | `npx shadcn@latest init` auto-detects Vite (the `-t vite` flag is optional) | Pattern 1 | Low — if init complains, pass the template flag as the brief specifies. |

## Open Questions

1. **Exact grade vocabulary for the color-coded Badge (UI-08).**
   - What we know: SSE field is `grade: string`; pushups returns `'BAD'` and a numeric-derived `formGrade`.
   - What's unclear: the full set of possible grade strings and where green/yellow/red thresholds fall.
   - Recommendation: Planner adds a task to read `pushups.py`/`legraise.py`/`shoulderpress.py` `grade()`/`process()` to enumerate grade values before wiring Badge colors. Default mapping: contains "GOOD"→green, "BAD"→red, else→yellow.

2. **Does shadcn init overwrite `index.css` (which Phase 1 may have left as a base reset)?**
   - What we know: shadcn init replaces the entry CSS with its token block.
   - Recommendation: Back up any intentional global rules before init; this phase deletes globals anyway (Pitfall 1).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node/npm | All frontend tooling | ✓ (assumed — Vite project builds) | — | — |
| Network (npm registry) | Installing new deps | ✓ (verified via npm view) | — | — |
| Vitest + Testing Library | Validation (UI tests) | ✓ already in devDeps | vitest 2.1.9, RTL 16.3.0, jsdom 25 | — |
| Flask backend (live) | Smoke-testing MJPEG/SSE | runtime-only | — | Unit tests mock EventSource/fetch; live smoke needs backend on host (macOS camera limitation per DOCK-08) |

**Missing dependencies with no fallback:** None — all required UI libraries verified on npm; test framework already present.
**Missing dependencies with fallback:** Live camera/SSE smoke testing requires the backend running on host (not Docker on macOS). UI logic is unit-testable with mocked streams.

## Validation Architecture

> `nyquist_validation: true` in config — section included.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 2.1.9 + @testing-library/react 16.3.0 + jsdom 25 (already installed) |
| Config file | none yet — add `test` block to `vite.config.ts` (or `vitest.config.ts`) + `src/setupTests.ts` — **Wave 0** |
| Quick run command | `npm test -- <file>` (vitest run, single file) |
| Full suite command | `npm test` (`vitest run`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| UI-03 | Clearing localStorage still renders `dark` class | unit | `npm test -- src/theme-provider.test.tsx` | ❌ Wave 0 |
| UI-07 | Rep counter has `tabular-nums` + animates on rep change | unit | `npm test -- src/components/dashboard/RepCounter.test.tsx` | ❌ Wave 0 |
| UI-08 | Badge color maps grade (GOOD→green/BAD→red); sparkline renders for N points | unit | `npm test -- src/components/dashboard/GradeBadge.test.tsx` | ❌ Wave 0 |
| UI-09 | Tabs change posts correct exercise to `/api/send_string` | unit (mock fetch) | `npm test -- src/components/dashboard/ExerciseTabs.test.tsx` | ❌ Wave 0 |
| UI-10 | Workout Logger search filter actually filters rendered rows (regression guard) | unit | `npm test -- src/pages/workoutlogger/workoutlogger.test.tsx` | ❌ Wave 0 |
| UI-12 / UI-14 | Profile renders Skeleton while loading, Cards after | unit | `npm test -- src/pages/profile.test.tsx` | ❌ Wave 0 |
| D-11/D-12 (UI-14) | VideoCard goes idle→error on img onError, shows Retry + fires toast | unit (mock img/EventSource) | `npm test -- src/components/dashboard/VideoCard.test.tsx` | ❌ Wave 0 |
| UI-16 | Content cards use solid bg (not transparent); no FOUC light flash | manual + a11y | contrast audit (axe/manual); no automated visual gate | ⚠ manual |

### Sampling Rate
- **Per task commit:** `npm test -- <changed file>` + `npm run lint` + `npm run build` (tsc -b catches strict-TS regressions).
- **Per wave merge:** `npm test` (full vitest run) + `npm run build`.
- **Phase gate:** full suite green + manual visual/a11y pass (no-FOUC dark render, WCAG AA contrast on solid cards, working search filter, rep-pulse animation) before `/gsd:verify-work`.

### Wave 0 Gaps
- [ ] `vite.config.ts` (or `vitest.config.ts`) — add `test: { environment: "jsdom", setupFiles: "./src/setupTests.ts", globals: true }`
- [ ] `src/setupTests.ts` — `import "@testing-library/jest-dom"`; polyfill/mocks for `EventSource`, `matchMedia`, `ResizeObserver` (recharts needs ResizeObserver in jsdom)
- [ ] Test files listed above (per requirement)
- [ ] No framework install needed — Vitest/RTL/jsdom already in devDeps.

*Visual/aesthetic acceptance (Apple Fitness look, glassmorphism placement) is inherently manual; automate the behavioral/contract pieces (theme class, filter logic, fetch payloads, state transitions) and gate the rest on human review per `ui_safety_gate: true`.*

## Security Domain

> `security_enforcement` not set in config → treat as enabled. This is a frontend-only styling phase — minimal attack surface, but two items apply.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (unchanged) | `RequireAuth` guard already exists (Phase 2); UI reuses it. |
| V3 Session Management | no (unchanged) | Flask session cookies (Phase 2). |
| V4 Access Control | indirect | Sidebar shell wraps only authed routes; `RequireAuth` still enforces redirect — do not remove it during rebuild. |
| V5 Input Validation | yes (light) | Login/Signup inline validation (UI-11) is UX only; backend pydantic validation (SEC-05) is the security boundary — do not rely on client validation for security. |
| V6 Cryptography | no | No crypto in this phase. |
| V7 Error Handling | yes | Error states (VideoCard, toasts) must not leak backend stack traces; show generic messages. |

### Known Threat Patterns for React 19 SPA + shadcn

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| XSS via chat message rendering | Tampering | React escapes by default; never use `dangerouslySetInnerHTML` on Gemini/chat output (preserve current safe rendering). |
| Auth bypass by rebuilding routes without guard | Elevation of Privilege | Keep `RequireAuth` wrapping `/dashboard`, `/workouttracker`, `/profile` when moving them into the Sidebar shell. |
| Sensitive data in client validation only | Tampering | Treat UI-11 inline validation as UX; backend (SEC-05) remains the enforcement point. |
| Dependency supply-chain (new packages) | Tampering | All 11 packages slopcheck-clean on npm; pin versions in lockfile. |

## Sources

### Primary (HIGH confidence)
- Local repo inspection — `src/components/Data.tsx` (SSE endpoint `/api/exercise_data_stream`, shape `{grade,reps,goodReps}`), `src/components/VideoFile.tsx` (`/api/video_feed`), `src/App.tsx` (RequireAuth, single /dashboard route), `src/main.tsx` (Auth0 removed), `package.json` (Vitest/RTL present), tsconfig.app.json (strict TS), `find src -name "*.css"` (20 files)
- npm registry (`npm view`) — version verification for all 11 packages (2026-05-20)
- slopcheck 0.6.1 `--ecosystem npm` — all 11 packages [OK]
- Local OKLCH conversion (CSS Color 4 sRGB→OKLCH) for the three brand hex values
- [CITED: ui.shadcn.com/docs/installation/vite] — init steps, alias config, vite plugin
- [CITED: ui.shadcn.com/docs/react-19] — peer deps, `--legacy-peer-deps`, recharts `react-is` override
- [CITED: ui.shadcn.com/docs/components/sidebar] — Sidebar API
- [CITED: ui.shadcn.com/docs/theming] + [CITED: ui.shadcn.com/docs/tailwind-v4] — OKLCH tokens, `@theme inline`

### Secondary (MEDIUM confidence)
- [CITED: tailwindcss.com/docs/dark-mode] — `@custom-variant dark`, classList toggle, FOUC head-script guidance
- [CITED: blog.sethcorker.com/page-transitions-in-react-router-with-framer-motion] — AnimatePresence keyed Routes
- [CITED: github.com/recharts/recharts] — minimal sparkline (hide axes/grid/tooltip)
- [CITED: developer.mozilla.org EventSource error_event] — readyState/reconnect semantics

### Tertiary (LOW confidence)
- [CITED: dev.to/anoopmundathan/how-to-retry-image-in-react-36nh] — img retry pattern (community; cross-checked against MJPEG behavior reasoning)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all versions verified on npm registry + slopcheck-clean (npm ecosystem).
- Architecture / init steps: HIGH — official shadcn Vite + React 19 docs; alias/plugin config confirmed against current repo state.
- Theming (OKLCH): HIGH — locally computed conversions; mapping strategy CITED from shadcn theming docs.
- Stream integration: HIGH — endpoints + data shape read directly from current source.
- FOUC script: MEDIUM — pattern is standard but project-authored (not in shadcn docs).
- Page-transition / sparkline glue: MEDIUM — community patterns, framework-version-stable.
- Grade vocabulary for Badge thresholds: LOW — flagged in Open Questions (read backend exercise files during planning).

**Research date:** 2026-05-20
**Valid until:** 2026-06-20 (Tailwind v4 / shadcn move moderately fast; re-verify versions if planning slips past ~30 days)
