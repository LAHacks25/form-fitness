# Phase 4: UI Revamp - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-20
**Phase:** 4-ui-revamp
**Areas discussed:** Sidebar nav design, Coach Blaze chatbot, Legacy components fate, Video stream & states, Theming

---

## Sidebar Navigation (UI-05)

| Option | Description | Selected |
|--------|-------------|----------|
| Dashboard, Logger, Profile | App-only nav; Home stays the public landing page | ✓ |
| Dashboard, Home, Logger, Profile | Include a Home link in the sidebar | |

| Option | Description | Selected |
|--------|-------------|----------|
| Collapsible icon-rail | shadcn `collapsible="icon"` toggle between labels and icon rail | ✓ |
| Fixed expanded | Always full-width with labels | |

| Option | Description | Selected |
|--------|-------------|----------|
| Footer user menu | Avatar + username footer → Profile + Logout menu | ✓ |
| Inline nav items | Profile as nav item; Logout button at bottom | |

| Option | Description | Selected |
|--------|-------------|----------|
| Off-canvas drawer | Hamburger-triggered Sheet on mobile | ✓ |
| Desktop-focused | Minimal mobile handling | |

**User's choice:** App-only nav (Dashboard/Logger/Profile), collapsible icon-rail, footer user menu, off-canvas drawer on mobile.
**Notes:** Home is the logged-out landing page, not part of the authed app shell.

---

## Coach Blaze Chatbot

| Option | Description | Selected |
|--------|-------------|----------|
| Floating button + Sheet | Bottom-right FAB opens a shadcn Sheet chat panel | ✓ |
| Sidebar item + page | 'Coach' nav entry → dedicated panel/page | |
| Keep current placement | Restyle visuals only, leave mounting as-is | |

| Option | Description | Selected |
|--------|-------------|----------|
| Restyle, keep logic | Rebuild chat UI with shadcn, delete ChatBot.css, keep Gemini logic | ✓ |
| Minimal touch | Keep ChatBot.css, only adjust colors | |

| Option | Description | Selected |
|--------|-------------|----------|
| All authed pages | Global floating access across the app shell | ✓ |
| Dashboard only | Only on the workout dashboard | |

**User's choice:** Floating button + Sheet, restyled with shadcn (logic preserved), available on all authenticated pages.
**Notes:** —

---

## Legacy Components Fate

| Option | Description | Selected |
|--------|-------------|----------|
| Replace with hero + cards | Delete Carousel; rebuild Home with hero + shadcn feature cards | ✓ |
| Keep, restyle Carousel | Preserve and restyle the Carousel | |

| Option | Description | Selected |
|--------|-------------|----------|
| Rebuild from scratch | New shadcn split-layout hero; delete DashBoxes/Data/Image, new VideoCard | ✓ |
| Refactor in place | Keep component boundaries, restyle with Tailwind | |

| Option | Description | Selected |
|--------|-------------|----------|
| Replace with shadcn | Delete old Navbar/SideBar/AuthForm; rebuild as shadcn shell + Card auth | ✓ |
| Keep and restyle | Preserve components, swap styling only | |

**User's choice:** Full rebuild — replace Carousel with hero+cards, rebuild dashboard hero from scratch, replace old shell/auth components with shadcn.
**Notes:** LogoutButton logic preserved and restyled into the sidebar footer menu.

---

## Video Stream & States

| Option | Description | Selected |
|--------|-------------|----------|
| Full states | Skeleton + start-camera affordance + error/retry | ✓ |
| Loading + error only | Skeleton + error, stream auto-starts | |
| Minimal | Just render the MJPEG `<img>` | |

| Option | Description | Selected |
|--------|-------------|----------|
| Inline card + toast | Error state in card with Retry + Sonner toast | ✓ |
| Inline card only | Error state with Retry, no toast | |

| Option | Description | Selected |
|--------|-------------|----------|
| Logger + Profile + grade | Skeletons on Logger table, Profile stats, grade sparkline | ✓ |
| Logger table only | Skeletons only on the Workout Logger table | |

**User's choice:** Full video state handling, inline error card + Sonner toast, skeletons across Logger/Profile/grade.
**Notes:** —

---

## Theming

| Option | Description | Selected |
|--------|-------------|----------|
| Dark-only | ThemeProvider for tokens, no user-facing toggle | ✓ |
| Dark default + toggle | Default dark with a light/dark toggle | |

**User's choice:** Dark-only — no light-mode toggle.
**Notes:** Matches the success criterion that clearing localStorage still renders dark.

---

## Claude's Discretion

- shadcn component install list and `frontend/src/components/ui/` layout.
- Internal structure of the new dashboard hero components beyond the UI-06..09 contract.
- Tailwind v4 token/theme file organization and palette→CSS-variable mapping (UI-04).
- Wave/sequencing of page migrations, subject to the same-commit constraint for Tailwind init + per-page CSS deletion (UI-02).

## Deferred Ideas

- Light-mode support — explicitly declined (dark-only). Revisit only if a future phase requires it.
