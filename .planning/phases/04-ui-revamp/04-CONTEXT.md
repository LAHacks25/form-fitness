# Phase 4: UI Revamp - Context

**Gathered:** 2026-05-20
**Status:** Ready for planning

<domain>
## Phase Boundary

Migrate the entire frontend to a Tailwind v4 + shadcn/ui foundation with an Apple Fitness–style **dark-first** design language, eliminating all per-page CSS. Rebuild every page (Dashboard hero, Home, Workout Logger, Login, Signup, Profile) and the app shell (sidebar nav) with shadcn components, preserving the thematic violet/teal/red palette as accent tokens. The dashboard hero is the centerpiece: live MJPEG video card + animated rep counter + color-coded grade badge with sparkline + 3-pill exercise selector.

**This phase is frontend-only.** Backend APIs (`/api/video_feed`, `/api/pushup_data_stream`, auth, workout CRUD, Gemini chat) are consumed as-is — no backend changes. The 16 UI requirements (UI-01..UI-16) are prescriptive about WHAT (libraries, components, tokens, animation specs); the decisions below resolve the open HOW questions.

</domain>

<decisions>
## Implementation Decisions

### Sidebar Navigation (UI-05)
- **D-01:** Sidebar nav items are **Dashboard, Workout Logger, Profile**. Home remains the public landing page (reached when logged out), NOT a sidebar link.
- **D-02:** Desktop sidebar is a **collapsible icon-rail** (shadcn `Sidebar collapsible="icon"`) — toggles between full labels and icon-only.
- **D-03:** Profile and Logout live in a **sidebar footer user menu** (avatar + username → menu with Profile + Logout). The existing `LogoutButton` logic is preserved but restyled as a menu action.
- **D-04:** On mobile/narrow screens the sidebar is an **off-canvas drawer** (shadcn Sidebar default — hamburger trigger opens a Sheet), keeping the dashboard hero full-width.

### Coach Blaze Chatbot (not covered by UI-01..16)
- **D-05:** Presented as a **floating action button** (bottom-right) that opens a **shadcn Sheet** chat panel.
- **D-06:** **Restyle the chat UI** with shadcn (message bubbles, input, scroll area) and delete `ChatBot.css`; **keep the Gemini request logic** and `ChatForm`/`ChatMessage` behavior untouched.
- **D-07:** Reachable on **all authenticated pages** (global FAB within the app shell).

### Legacy Component Disposition
- **D-08:** **Home:** delete `Carousel` + `Carousel.css`; rebuild Home with a hero section + shadcn feature cards (UI-13).
- **D-09:** **Dashboard:** rebuild the split-layout hero **from scratch** with shadcn (UI-06..09). Delete `DashBoxes`, `Data`, `Image` and fold the MJPEG feed into a new `VideoCard`. Remove their per-component CSS.
- **D-10:** **Shell/auth:** delete old `Navbar`, `SideBar`, `AuthForm` (markup + CSS); rebuild as the shadcn Sidebar shell and Card-based auth forms (UI-05, UI-11). `LogoutButton` logic kept, restyled per D-03.

### Video Stream & Loading States
- **D-11:** The hero `VideoCard` has **full state handling**: skeleton/placeholder before the stream loads, an explicit **start-camera** affordance, and an error state with a **Retry** action.
- **D-12:** MJPEG feed failure (camera busy, backend down) surfaces as an **inline error state inside the video card with a Retry button, plus a Sonner toast** (UI-14).
- **D-13:** shadcn `Skeleton` loading states render on the **Workout Logger table rows, Profile stats cards, and the dashboard grade sparkline**.

### Theming
- **D-14:** **Dark-only.** `ThemeProvider` is still used for design tokens, but there is **no user-facing light/dark toggle**. Consistent with the success criterion that clearing `localStorage` still renders dark (UI-03).

### Claude's Discretion
- Exact shadcn component install list and file/folder layout under `frontend/src/components/ui/`.
- Internal structure of the new dashboard hero components (beyond the UI-06..09 contract).
- Tailwind v4 token/theme file organization and how the violet/teal/red palette maps onto shadcn CSS variables (UI-04) — as long as the three accent colors stay identifiable.
- Wave/sequencing of page migrations (planner decides), subject to the hard constraint that Tailwind init + deletion of all 7 per-page CSS files land in the same commit (UI-02, Success Criterion 2).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope & requirements
- `.planning/REQUIREMENTS.md` §UI-01..UI-16 — the prescriptive UI requirements (libraries, components, tokens, animation specs, glassmorphism/contrast rules).
- `.planning/ROADMAP.md` → "Phase 4: UI Revamp" — goal + 5 success criteria (no-FOUC dark, zero per-page CSS, dashboard hero spec, shadcn Tabs/Table/Dialog/AlertDialog, accessibility audit).
- `.planning/PROJECT.md` — Active "UI Revamp" requirements, color palette constraint (violet `#6c3bee`, teal `#2d4849`, red `#7D3C3C`), and Out-of-Scope boundaries (web-only Apple aesthetic, not iOS app).

### Codebase maps
- `.planning/codebase/STRUCTURE.md` — current frontend file layout (pages + components to be rebuilt/deleted).
- `.planning/codebase/CONVENTIONS.md` — existing frontend conventions to respect or supersede.
- `.planning/codebase/CONCERNS.md` — historical bug catalog. **NOTE (per 04-RESEARCH.md): the search-filter, `LogoutButton await`, and duplicate `/dashboard` route bugs were ALREADY fixed in Phase 1/2. Do not re-fix them.** The SSE endpoint is now `/api/exercise_data_stream` (not `pushup_data_stream`).
- `.planning/codebase/STACK.md` — React 19 / TS 5.7 / Vite 6 / React Router 7 baseline.

### Current frontend (to migrate/delete)
- `frontend/src/pages/{dashboard,home,login,signup,profile}.{tsx,css}`, `frontend/src/pages/workoutlogger/workoutlogger.{tsx,css}` — the 7 per-page CSS files targeted for deletion (UI-02).
- `frontend/src/components/{Navbar,SideBar,AuthForm,Carousel,DashBoxes,Data,Image,VideoFile,LogoutButton,ChatBot,ChatForm,ChatMessage}.{tsx,css}` — disposition per D-05..D-10.
- `frontend/src/{App,index,globals}.css` and `frontend/package.json` — Tailwind v4 + shadcn init target (UI-01).

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `LogoutButton` logic — kept and restyled into the sidebar footer menu (D-03). (The `await` bug was already fixed in Phase 1/2 — restyle only.)
- `ChatBot` / `ChatForm` / `ChatMessage` Gemini request logic — preserved behind a restyled shadcn Sheet (D-05, D-06).
- Backend stream contracts — `/api/video_feed` (MJPEG `<img>`) and `/api/exercise_data_stream` (SSE rep/grade — renamed from `pushup_data_stream` in Phase 1/2) are consumed unchanged by the new `VideoCard` and rep/grade panel.

### Established Patterns
- React Router 7 SPA with per-page components under `frontend/src/pages/` — the new sidebar shell wraps the authed routes; Home/Login/Signup stay outside the shell.
- Strict TypeScript baseline (React 19 / TS 5.7 / Vite 6) — new shadcn components must type-check under `"strict": true`.

### Integration Points
- New app-shell layout (shadcn Sidebar) wraps Dashboard/Logger/Profile; auth pages and Home render outside the shell.
- FOUC-prevention inline `<script>` in `index.html` sets the `dark` class before React mounts (UI-03) — pairs with the dark-only decision (D-14).
- Workout Logger rebuild moves to shadcn `Table` + `Dialog` + `AlertDialog` (UI-10). (The search filter was already fixed in Phase 1/2 — preserve working behavior, restyle only.)

</code_context>

<specifics>
## Specific Ideas

- Apple Fitness aesthetic: rounded cards, soft shadows, ring/progress visuals, dark background, large bold numerics for the rep counter (`text-7xl font-black tabular-nums`, UI-07).
- Glassmorphism is **only** allowed on the live-video overlay badge; content cards stay solid `bg-zinc-800` for WCAG AA contrast (UI-16).
- Rep counter spring-pulses (~150 ms, stiffness 400) on each new rep via Framer Motion (UI-07); grade sparkline via Recharts (UI-08); page transitions via `AnimatePresence` 250 ms ease-out (UI-15).

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope. (Light-mode support was explicitly declined in favor of dark-only, D-14; revisit only if a future phase requires it.)

</deferred>

---

*Phase: 4-ui-revamp*
*Context gathered: 2026-05-20*
