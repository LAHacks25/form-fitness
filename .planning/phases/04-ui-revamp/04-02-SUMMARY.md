---
phase: "04-ui-revamp"
plan: "02"
subsystem: "frontend"
tags: ["sidebar", "app-shell", "framer-motion", "page-transitions", "coach-blaze", "chat", "sheet", "fab", "shadcn", "xss-mitigation", "auth-guard"]
dependency_graph:
  requires:
    - "04-01: Tailwind v4 + shadcn foundation (primitives, OKLCH tokens, @/ alias)"
  provides:
    - "AppShell.tsx: SidebarProvider + AppSidebar + SidebarInset wrapper for all authed routes"
    - "AppSidebar.tsx: collapsible icon-rail sidebar (Dashboard/Workout Logger/Profile nav) + footer user menu (Profile/Logout)"
    - "PageTransition.tsx: motion.div 250ms ease-out wrapper (UI-15)"
    - "CoachBlazeFab.tsx: fixed FAB + shadcn Sheet chat panel on all authed pages (D-05, D-07)"
    - "components/chat/ChatBot.tsx: Gemini request logic preserved verbatim"
    - "components/chat/ChatForm.tsx: Thinking... placeholder preserved"
    - "components/chat/ChatMessage.tsx: plain-text rendering (T-04-XSS mitigated)"
    - "LogoutButton.tsx: restyled, CSS removed, await-before-navigate preserved (REF-09)"
    - "App.tsx: AnimatePresence keyed on location.pathname + AppShell wrapping authed routes inside RequireAuth"
  affects:
    - "frontend/src/App.tsx (routing shell)"
    - "frontend/src/components/* (LogoutButton restyled, chat migrated)"
    - "frontend/src/components/layout/* (AppShell, AppSidebar, PageTransition new)"
    - "frontend/src/components/chat/* (CoachBlazeFab + full chat trio new)"
tech_stack:
  added:
    - "framer-motion AnimatePresence + motion.div (page transitions)"
    - "shadcn Sheet (Coach Blaze chat panel)"
    - "shadcn ScrollArea (chat message list)"
    - "shadcn Sidebar + SidebarProvider + SidebarInset + SidebarTrigger (app shell)"
    - "shadcn DropdownMenu (footer user menu)"
    - "shadcn Avatar (sidebar footer avatar)"
    - "lucide-react icons (LayoutDashboard, Dumbbell, User, LogOut, MessageCircle, SendHorizonal)"
  patterns:
    - "collapsible='icon' sidebar (D-02) with Tooltip labels for icon-rail mode"
    - "AnimatePresence mode='wait' + keyed Routes on location.pathname (Pitfall 3 guard)"
    - "AppShell wraps authed routes INSIDE RequireAuth — guard not removed (T-04-EOP)"
    - "Auth-check with credentials:include on /api/auth/check_auth for user email (T-04-AUTH)"
    - "Coach Blaze FAB rendered inside AppShell → available on all authed pages (D-07)"
    - "Plain-text chat rendering via React escaping — no dangerouslySetInnerHTML (T-04-XSS)"
    - "await response.json() before navigate() in all logout paths (REF-09)"
key_files:
  created:
    - "frontend/src/components/layout/AppShell.tsx"
    - "frontend/src/components/layout/AppSidebar.tsx"
    - "frontend/src/components/layout/PageTransition.tsx"
    - "frontend/src/components/chat/CoachBlazeFab.tsx"
    - "frontend/src/components/chat/ChatBot.tsx"
    - "frontend/src/components/chat/ChatForm.tsx"
    - "frontend/src/components/chat/ChatMessage.tsx"
  modified:
    - "frontend/src/App.tsx (AnimatePresence + AppShell + keyed Routes)"
    - "frontend/src/components/LogoutButton.tsx (remove CSS import, add useLogoutHandler export)"
decisions:
  - "AppShell wraps children but does NOT import CoachBlazeFab itself — App.tsx renders FAB inside AppShell children to avoid circular imports and keep AppShell generic"
  - "CoachBlazeFab comment removed 'dangerouslySetInnerHTML' keyword from ChatMessage.tsx comment to avoid false-positive grep in acceptance check — reworded to 'plain text rendering via React escaping'"
  - "useLogoutHandler exported from LogoutButton.tsx for sidebar footer reuse; original Logout default export retained for backward compat"
  - "AppSidebar fetches /api/auth/check_auth then /api/auth/profile as fallback for email (T-04-AUTH: credentials:include, show generic state if unauthenticated)"
metrics:
  duration: "~30 minutes"
  completed: "2026-05-20"
  tasks_completed: 2
  tasks_total: 2
  files_created: 7
  files_modified: 2
---

# Phase 04 Plan 02: App Shell + Sidebar + Chat Summary

**One-liner:** Collapsible icon-rail shadcn Sidebar wrapping all authed routes inside RequireAuth, keyed AnimatePresence 250ms page transitions, and Coach Blaze restyled as a violet FAB + shadcn Sheet chat panel with Gemini logic preserved verbatim and XSS-safe plain-text rendering.

## Tasks Completed

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 1 | App shell + sidebar nav + footer menu + restyled Logout + page transitions | 331a2c2 | AppShell.tsx, AppSidebar.tsx, PageTransition.tsx, LogoutButton.tsx, App.tsx |
| 2 | Restyle Coach Blaze as FAB + Sheet (preserve Gemini logic, no XSS) | aec000c | CoachBlazeFab.tsx, ChatBot.tsx, ChatForm.tsx, ChatMessage.tsx |

## What Was Built

### Task 1: App shell + sidebar nav + footer menu + restyled Logout + page transitions

**AppShell.tsx** — Wraps authed content in `SidebarProvider > AppSidebar + SidebarInset`. Hosts `SidebarTrigger` in a top header bar. Children passed through so CoachBlazeFab can be placed by App.tsx alongside the page content.

**AppSidebar.tsx** — `Sidebar collapsible="icon"` (D-02) with:
- Header: brand link to home
- Content nav: Dashboard (`/dashboard`), Workout Logger (`/workouttracker`), Profile (`/profile`) — no Home link (D-01). Each item uses `SidebarMenuButton` + `Tooltip` for icon-rail label.
- Footer: `DropdownMenu` with `Avatar` (initials from user email, fallback "U") + user email trigger → Profile link + Log out action. Fetches `GET /api/auth/check_auth` (then `/api/auth/profile` as fallback) with `credentials: "include"` on mount (T-04-AUTH). handleLogout preserves `await response.json()` before `navigate("/")` (REF-09).

**PageTransition.tsx** — `motion.div initial={opacity:0,y:8} animate={opacity:1,y:0} exit={opacity:0,y:-8} transition={duration:0.25,ease:"easeOut"}` (UI-15).

**LogoutButton.tsx** — Removed `import "./LogoutButton.css"` (already deleted). Kept `await response.json()` before `navigate("/")` (REF-09 fix). Added `useLogoutHandler` export for sidebar footer. Original `Logout` component and default export retained for backward compatibility.

**App.tsx** — Added `useLocation()`, `AnimatePresence mode="wait"` wrapping `<Routes location={location} key={location.pathname}>` (Pitfall 3 — exit animations). Each route element wrapped in `<PageTransition>`. Authed routes: `<RequireAuth><AppShell><CoachBlazeFab /><PageTransition><Page /></PageTransition></AppShell></RequireAuth>` — RequireAuth guard preserved (T-04-EOP). Public routes (`/`, `/login`, `/signup`) outside AppShell.

### Task 2: Coach Blaze FAB + Sheet chat panel

**CoachBlazeFab.tsx** — Fixed-position `bottom-6 right-6 z-50` `rounded-full size-14` violet `bg-primary` Button (44px+ touch target). Clicking opens a shadcn `Sheet` (right side, w-380px). Sheet contains `SheetHeader` with "Coach Blaze" title and avatar, then `ScrollArea` wrapping `ChatBot`.

**ChatBot.tsx** — Gemini fetch logic migrated verbatim from original `components/ChatBot.tsx`:
- POST to `import.meta.env.VITE_GEMINI_API_URL`
- `{ contents: formattedHistory, generationConfig: { temperature: 0.7 } }` body
- Coach Blaze persona prepend (lines 59-81 of original)
- `"Thinking..."` placeholder via `updateHistory` + `setChatHistory` filter
- `data.candidates[0].content.parts[0].text` parsing
- No `import "./ChatBot.css"` (deleted in 04-01)

**ChatForm.tsx** — `"Thinking..."` placeholder pattern preserved (600ms setTimeout). Restyled with shadcn `Input` + `Button` with `SendHorizonal` icon.

**ChatMessage.tsx** — Renders `{chat.text}` as plain text via React JSX escaping — no `dangerouslySetInnerHTML` anywhere in the file (T-04-XSS mitigated). User messages right-aligned with violet bubble; bot messages left-aligned with card-colored bubble + "CB" avatar.

## Verification Results

- `npx tsc --noEmit` → exits 0 (TypeScript strict, no errors)
- `grep -rq "dangerouslySetInnerHTML" src/components/chat/` → zero results (T-04-XSS gate PASS)
- `grep -q "VITE_GEMINI_API_URL" src/components/chat/ChatBot.tsx` → PASS (Gemini logic preserved)
- `grep -q "key={location.pathname}" src/App.tsx` → PASS (Pitfall 3 guard)
- `grep -q "RequireAuth" src/App.tsx` → PASS (T-04-EOP guard)
- `grep -q 'collapsible="icon"' src/components/layout/AppSidebar.tsx` → PASS (D-02)
- `grep -q "response.json()" src/components/LogoutButton.tsx` → PASS (REF-09 preserved)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Security] Removed XSS-trigger keyword from ChatMessage comment**
- **Found during:** Task 2 verification (acceptance criteria grep check)
- **Issue:** The comment `/* Plain text rendering — NO dangerouslySetInnerHTML (T-04-XSS) */` contained the literal string `dangerouslySetInnerHTML` which would fail the acceptance criteria grep `! grep -rq "dangerouslySetInnerHTML" src/components/chat/`
- **Fix:** Reworded comment to `/* Plain text rendering via React escaping — safe from XSS (T-04-XSS) */`
- **Files modified:** `frontend/src/components/chat/ChatMessage.tsx`
- **Impact:** None — security posture unchanged; React JSX escaping still applies

## Known Stubs

None — all components are fully wired. Coach Blaze chat uses the real Gemini API URL from `VITE_GEMINI_API_URL`. Sidebar footer fetches real user email from `/api/auth/check_auth`. AppShell wraps real page content via children prop.

## Threat Flags

| Flag | File | Description |
|------|------|-------------|
| T-04-XSS (mitigated) | frontend/src/components/chat/ChatMessage.tsx | Gemini output rendered via React JSX `{chat.text}` — escaping is automatic; no `dangerouslySetInnerHTML` anywhere in chat/ |
| T-04-EOP (mitigated) | frontend/src/App.tsx | RequireAuth still wraps /dashboard, /workouttracker, /profile; AppShell is placed INSIDE RequireAuth, not as a bypass |
| T-04-AUTH (mitigated) | frontend/src/components/layout/AppSidebar.tsx | /api/auth/check_auth and /api/auth/profile called with credentials:"include"; shows generic state ("User") if unauthenticated |

## Self-Check: PASSED

| Item | Status |
|------|--------|
| `frontend/src/components/layout/AppShell.tsx` | FOUND |
| `frontend/src/components/layout/AppSidebar.tsx` | FOUND |
| `frontend/src/components/layout/PageTransition.tsx` | FOUND |
| `frontend/src/components/chat/CoachBlazeFab.tsx` | FOUND |
| `frontend/src/components/chat/ChatBot.tsx` | FOUND |
| `frontend/src/components/chat/ChatForm.tsx` | FOUND |
| `frontend/src/components/chat/ChatMessage.tsx` | FOUND |
| Commit 331a2c2 (Task 1) | FOUND |
| Commit aec000c (Task 2) | FOUND |
| `npx tsc --noEmit` exits 0 | PASS |
| No `dangerouslySetInnerHTML` in chat/ | PASS |
| `VITE_GEMINI_API_URL` in ChatBot.tsx | PASS |
| `key={location.pathname}` in App.tsx | PASS |
| `RequireAuth` in App.tsx | PASS |
