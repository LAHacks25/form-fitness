---
phase: 5
slug: browser-based-camera-capture
status: approved
reviewed_at: 2026-05-27
shadcn_initialized: true
preset: base-nova / neutral / cssVariables
created: 2026-05-27
---

# Phase 5 — UI Design Contract

> Visual and interaction contract for Phase 5: Browser-based camera capture.
> This is a transport rewrite, not a greenfield design. Every token and component
> convention locks to what Phase 4 already established. The contract focuses on the
> VideoCard state machine extension and the two net-new UI states this phase introduces:
> camera-permission-denied and mid-workout reconnecting.

---

## Design System

| Property | Value | Source |
|----------|-------|--------|
| Tool | shadcn/ui | `components.json` detected |
| Preset | `base-nova` / `neutral` / `cssVariables: true` | `components.json` |
| Component library | Radix UI (via shadcn) | `components.json` |
| Icon library | lucide-react | `components.json` |
| Font | System UI stack (`-apple-system, system-ui, sans-serif`) | `index.css` body inherit |
| CSS variable scope | `:root, .dark` identical (dark-only app, D-14) | `src/index.css` |
| Tailwind version | v4 (`@import "tailwindcss"`) | `src/index.css` |
| `@theme inline` | Mapped — all CSS vars accessible as `bg-background`, etc. | `src/index.css` |

No new shadcn components are introduced in Phase 5. The existing `Button`, `Skeleton`,
`Badge`, and `cn` utility are the only component primitives needed.

Registry: shadcn official only. No third-party registries. Registry vetting gate: not applicable.

---

## Spacing Scale

Locked to Phase 4 conventions. No new spacing tokens introduced.

| Token | Value | Usage in Phase 5 |
|-------|-------|-----------------|
| xs | 4px (`gap-1`) | Icon-to-label gaps, dot indicator margin |
| sm | 8px (`gap-2`, `p-2`) | Inline padding on small badges, indicator gap |
| md | 16px (`gap-4`, `p-4`) | Default element spacing within VideoCard states |
| lg | 24px (`gap-6`, `p-6`) | VideoCard internal padding (matches existing `p-6`) |
| xl | 32px | Not used in VideoCard |
| 2xl | 48px | Not used in VideoCard |

Exceptions:
- Touch targets for the Retry and Stop buttons remain at the shadcn Button default height
  (`h-9` = 36px). No 44px touch target exception needed — these are desktop-primary interactions.
- The connection-status indicator dot is 8px × 8px (`h-2 w-2`) — intentionally sub-grid
  as a status signal, not an interactive target.

---

## Typography

Locked to the Phase 4 type scale. No new sizes introduced.

| Role | Size | Weight | Line Height | Class | Usage in Phase 5 |
|------|------|--------|-------------|-------|-----------------|
| Body | 14px | 400 (normal) | 1.5 | `text-sm` | Permission-denied copy, error copy, status messages |
| Label | 12px | 400 (normal) | 1.5 | `text-xs font-normal` | Connection status label ("Live", "Reconnecting…"), uppercase section labels |
| Heading | 24px | 900 (black) | 1.2 | `text-2xl font-black` | Page heading "Dashboard" (unchanged) |
| Display | 72px | 900 (black) | 1 | `text-7xl font-black tabular-nums` | Rep counter (unchanged, UI-07) |

Permission-denied and reconnecting copy uses `text-sm text-muted-foreground` (body role,
weight 400) — identical to the existing idle and error copy treatment in VideoCard.

---

## Color

All tokens are from `src/index.css`. No new tokens are introduced.

| Role | OKLCH value | Tailwind class | Usage |
|------|-------------|----------------|-------|
| Dominant (60%) | `oklch(0.18 0 0)` | `bg-background` | Page background |
| Secondary (30%) | `oklch(0.21 0 0)` | `bg-zinc-800` / `bg-card` | VideoCard body, right-panel card (unchanged) |
| Video area background | `oklch(~0.09 0 0)` | `bg-zinc-900` | Inner video/canvas area background (unchanged) |
| Accent — violet (10%) | `oklch(0.5279 0.2470 287.06)` | `bg-primary` | "Start Camera" button, "Retry" button, primary CTAs only |
| Destructive | `oklch(0.4402 0.0905 21.43)` | `bg-destructive` | Not used in VideoCard (no destructive action) |
| Muted text | `oklch(0.65 0 0)` | `text-muted-foreground` | All VideoCard state copy, status labels |
| Border | `oklch(1 0 0 / 10%)` | `border-border` | VideoCard container border (if applied) |

**Accent reserved for:** Primary CTA buttons (Start Camera, Retry) only. The connection-status
indicator uses semantic colors (green for live, zinc for inactive), not the brand violet.

**Semantic status colors (unchanged from Phase 4):**

| State | Color | Class |
|-------|-------|-------|
| Live / connected | green-500 | `bg-green-500` |
| Reconnecting | amber-500 | `bg-amber-500` |
| Disconnected / inactive | zinc-500 | `bg-zinc-500` |
| GOOD grade | green-700/20 + green-400 text | `bg-green-700/20 text-green-400 border-green-700/40` |
| BAD grade | red-700/20 + red-400 text | `bg-red-700/20 text-red-400 border-red-700/40` |

**Glassmorphism rule (UI-16, unchanged):** `backdrop-blur-md bg-black/40 border border-white/20`
is applied ONLY to the grade overlay badge rendered during the streaming state. The VideoCard
body, the camera-denied state panel, and the reconnecting overlay all use solid `bg-zinc-800`
or `bg-zinc-900`. No new glassmorphic elements are introduced.

**Skeleton overlay colors (D-11, locked by spike):**
- Bone / edge lines: `#22c55e` (Tailwind `green-500`) — matches semantic "live" green; width 3px
- Keypoint dots: `#f59e0b` (Tailwind `amber-500`) — high contrast against both skin tones and dark background
- Confidence threshold: 0.3 — keypoints with `conf < 0.3` are not drawn (spike reference)
- These are canvas `strokeStyle` / `fillStyle` values, not CSS tokens

**Reconnecting overlay treatment:** A semi-transparent scrim (`bg-black/60`) over the
`<canvas>` layer with centered inline copy and a pulsing amber dot indicator. The video
stream continues playing underneath so the user can see the last rendered frame.

---

## VideoCard State Machine

This is the core contract of Phase 5. The state type expands from 4 states to 6.

```
idle
  → requesting   (user clicks "Start Camera"; getUserMedia prompt appears)
      → streaming     (camera granted + WS open + first frame rendered)
          → reconnecting  (mid-workout WS drop; client auto-reconnects with backoff)
              → streaming     (reconnect succeeds)
              → error         (backoff exhausted — max 5 attempts)
      → camera-denied (NotAllowedError / PermissionDeniedError from getUserMedia)
          → idle          (user clicks "Retry" — re-requests camera)
      → error         (device error: NotFoundError, NotReadableError)
  streaming → idle   (user clicks "Stop")
```

**New type:**
```typescript
type VideoState =
  | "idle"
  | "requesting"      // NEW: getUserMedia prompt is showing
  | "streaming"       // CHANGED: now <video> + <canvas> overlay, not <img>
  | "reconnecting"    // NEW: mid-workout WS drop, backoff in progress
  | "camera-denied"   // NEW: permission denied or blocked (D-07)
  | "error";          // KEPT: device error or backoff exhausted
```

### State Visual Contracts

#### State: idle

- **Layout:** centered column within the video area, `flex flex-col items-center gap-4 p-6 text-center`
- **Elements:**
  1. Body copy: `text-sm text-muted-foreground max-w-xs` (see Copywriting section)
  2. "Start Camera" Button: `variant="default"` (violet primary), disabled when `active=false`
- **Video/canvas:** not rendered
- **Grade overlay:** not rendered
- **Connection indicator:** not rendered

#### State: requesting

- **Layout:** centered column, same as idle
- **Elements:**
  1. `Skeleton` fills the video area: `className="absolute inset-0 w-full h-full rounded-none"`
  2. Body copy: `text-sm text-muted-foreground` (see Copywriting section)
  3. No button (native browser prompt is showing; do not render a duplicate affordance)
- **Video/canvas:** not rendered yet
- **Rationale:** The native browser camera prompt is blocking; showing a Skeleton + text prevents a dead blank while the user responds to the prompt.

#### State: streaming

- **Layout:** three layers stacked with `position: absolute inset-0`:
  1. `<video>` element: `autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover"` with `transform: scaleX(-1)` for selfie mirror
  2. `<canvas>` overlay: `absolute inset-0 w-full h-full pointer-events-none` with `transform: scaleX(-1)` (matches video mirror — both flipped so skeleton aligns)
  3. UI overlays (absolutely positioned within the video area):
     - Grade badge: `absolute top-3 left-3` — glassmorphic (`backdrop-blur-md bg-black/40 border border-white/20 text-white text-sm font-black rounded-lg px-3 py-1`)
     - Stop button: `absolute bottom-3 right-3` — `variant="outline" size="sm" className="bg-black/50 border-white/20 text-white hover:bg-black/70"`
- **Canvas sizing:** `cap.width = 384`, height computed from video aspect ratio. The canvas is sized to match capture dimensions (not display dimensions); CSS `width: 100%; height: 100%` stretches it to fit the container.
- **Skeleton overlay drawing (D-11):** See Skeleton Overlay section below.
- **Connection indicator:** `bg-green-500` dot + "Live" label (bottom of right panel)

#### State: reconnecting

- **Layout:** scrim overlaid on the streaming layers; video continues playing
- **Scrim:** `absolute inset-0 flex flex-col items-center justify-center bg-black/60 gap-3`
- **Elements:**
  1. Pulsing amber dot: `animate-pulse inline-block h-3 w-3 rounded-full bg-amber-500`
  2. Heading copy: `text-sm font-normal text-white` (see Copywriting)
  3. Body copy: `text-xs text-zinc-300` — attempt counter: "Attempt N of 5"
  4. Rep counter in the right panel: continues showing the **client's cumulative total** — the number does NOT reset. The rep panel card shows the total with no visual change.
- **Connection indicator:** `bg-amber-500` dot + "Reconnecting…" label (bottom of right panel)
- **No Retry button:** reconnect is automatic; the user does not need to act. The scrim is informational only.
- **Backoff sequence:** 500 ms, 1 s, 2 s, 4 s, 8 s (5 attempts). After the 5th failure → transitions to `error`.

#### State: camera-denied (D-07)

This is the locked decision from D-07. NOT a toast. NOT a dead screen.

- **Layout:** centered column within the video area — same footprint as idle
- **Elements:**
  1. Icon: `lucide-react` `VideoOff` icon, `className="h-8 w-8 text-muted-foreground mb-1"`
  2. Heading copy: `text-sm font-normal text-foreground` (see Copywriting)
  3. Body copy: `text-sm text-muted-foreground max-w-xs` — retry guidance (see Copywriting)
  4. "Retry" Button: `variant="default"` (violet primary) — re-invokes `getUserMedia`
- **No toast:** D-07 explicitly requires inline state, not transient toast. The Sonner `toast.error` from the MJPEG era is removed.
- **Right panel behavior:** Rep counter shows `0`, grade badge shows `—`, sparkline shows Skeleton. The right panel is not affected.
- **Connection indicator:** not rendered (WS was never opened)

#### State: error (device error or backoff exhausted)

- **Layout:** centered column, same as idle and camera-denied
- **Elements:**
  1. Icon: `lucide-react` `WifiOff` icon for WS backoff exhaustion, `VideoOff` for device errors — `className="h-8 w-8 text-muted-foreground mb-1"`
  2. Body copy: `text-sm text-muted-foreground max-w-xs` (see Copywriting)
  3. "Retry" Button: `variant="default"` — retries from `idle` (re-requests camera + new WS connection)
- **No toast on error transition from reconnecting.** The inline state is sufficient. A toast would be redundant with the inline error copy.
- **Connection indicator:** `bg-zinc-500` dot + "Disconnected" (or not rendered)

---

## Skeleton Overlay Visual Contract (D-11)

The skeleton is drawn on the `<canvas>` element overlaid on the `<video>` element. Both elements are CSS-mirrored with `transform: scaleX(-1)` for selfie orientation; the canvas mirroring ensures keypoints track body position correctly.

| Property | Value | Source |
|----------|-------|--------|
| Edge line color | `#22c55e` (green-500) | Spike 001 index.html `strokeStyle` |
| Edge line width | `3px` | Spike 001 index.html `lineWidth` |
| Keypoint dot color | `#f59e0b` (amber-500) | Spike 001 index.html `fillStyle` |
| Keypoint dot radius | `4px` | Spike 001 index.html `arc(..., 4, ...)` |
| Confidence threshold | `0.3` | Spike 001 index.html — keypoints below this are skipped |
| Padding correction | Required | MoveNet `resize_with_pad` to 192×192; keypoints normalized to padded square. Overlay must compute `side = max(capWidth, capHeight)`, `padX = (side - capWidth) / 2`, `padY = (side - capHeight) / 2`, then `px = kp[i][1] * side - padX`, `py = kp[i][0] * side - padY` |
| Skeleton definition | COCO-17 edges | 18 edges: `[[0,1],[0,2],[1,3],[2,4],[0,5],[0,6],[5,7],[7,9],[6,8],[8,10],[5,6],[5,11],[6,12],[11,12],[11,13],[13,15],[12,14],[14,16]]` |

**Canvas context operations:**
```
ctx.clearRect(0, 0, W, H)         // clear each frame before drawing
ctx.lineWidth = 3
ctx.strokeStyle = '#22c55e'
ctx.fillStyle = '#f59e0b'
```

The canvas is transparent everywhere except drawn edges/dots, so the live `<video>` shows through.

---

## Rep Counter + Connection Status Contract

These elements live in the right panel card (solid `bg-zinc-800 rounded-2xl shadow-lg p-6`), unchanged from Phase 4, with one behavioral addition.

### Rep Counter (UI-07, unchanged)

- Displays the **client's cumulative rep total** — persisted across reconnects (D-06)
- `text-7xl font-black tabular-nums text-foreground`
- Framer Motion spring pulse on each new rep: `scale [1, 1.18, 1]`, `stiffness 400, damping 18`
- Rep count does NOT reset on WS drop. The client owns the cumulative total; server resets per-connection but client adds server deltas to its local total.

### Connection Status Indicator

Rendered as a row at the bottom of the right panel: `flex items-center gap-2 text-xs text-muted-foreground`

| WS State | Dot color | Label text |
|----------|-----------|------------|
| Streaming (live) | `bg-green-500` | "Live" |
| Requesting / connecting | `bg-zinc-500 animate-pulse` | "Connecting…" |
| Reconnecting (backoff) | `bg-amber-500 animate-pulse` | "Reconnecting… (N/5)" |
| Disconnected / error | `bg-zinc-500` | "Disconnected" |
| Idle (not started) | not rendered | — |

Dot size: `inline-block h-2 w-2 rounded-full` (8px × 8px, unchanged from existing dashboard.tsx pattern).

---

## Copywriting Contract

### VideoCard States

| State | Heading | Body copy | Button label |
|-------|---------|-----------|--------------|
| **idle** | _(none)_ | "Pick an exercise and press Start Camera to begin form coaching." | Start Camera |
| **requesting** | _(none)_ | "Waiting for camera access…" | _(none — native prompt is showing)_ |
| **streaming** | _(none)_ | _(no copy — live feed fills the area)_ | Stop |
| **reconnecting** | "Connection lost" | "Attempt N of 5 — reconnecting…" | _(none — automatic)_ |
| **camera-denied** | "Camera access needed" | "Allow camera access in your browser to start a workout. Click Retry after granting permission." | Retry |
| **error** (device) | _(none)_ | "Camera unavailable. It may be in use by another app. Try again." | Retry |
| **error** (backoff exhausted) | _(none)_ | "Could not reconnect. Check your connection and try again." | Retry |

### Right Panel States

| State | Rep counter label | Grade label |
|-------|------------------|-------------|
| No exercise selected | "Pick an exercise above to start tracking your reps and form grade." (centered, `text-sm text-muted-foreground`) | _(not shown)_ |
| Active, no reps yet | `0` (display size) | `—` (GradeBadge fallback) |
| Active, streaming | Cumulative rep count | GOOD / BAD / defensive fallback |
| Reconnecting | Cumulative rep count (frozen, not reset) | Last known grade (frozen) |

### Error Handling

- No backend error messages, stack traces, or HTTP status codes are shown in the UI (T-04-ERR pattern, unchanged).
- WS close codes are not surfaced in copy. All WS error states resolve to one of the two error copy strings above.
- `console.error` is acceptable for WS/camera errors; the UI shows only generic copy.

### Destructive Actions

No destructive actions in this phase. The "Stop" button stops the camera session but is not destructive (no data is deleted). It uses `variant="outline"` with no confirmation dialog.

---

## Component Inventory

No new shadcn components are introduced. Components used in Phase 5 VideoCard:

| Component | Source | Usage |
|-----------|--------|-------|
| `Button` | `@/components/ui/button` | Start Camera, Stop, Retry |
| `Skeleton` | `@/components/ui/skeleton` | Loading state during `requesting` |
| `cn` | `@/lib/utils` | Conditional class merging |
| `lucide-react` `VideoOff` | lucide-react | camera-denied state icon |
| `lucide-react` `WifiOff` | lucide-react | WS backoff exhausted icon |
| `motion` from `framer-motion` | framer-motion | Rep counter spring pulse (unchanged) |

Native browser APIs used (no npm packages):
- `navigator.mediaDevices.getUserMedia` — camera capture
- `HTMLVideoElement` — live video display
- `HTMLCanvasElement` + `CanvasRenderingContext2D` — capture + skeleton overlay
- `WebSocket` — WS connection (replaces `EventSource`)

---

## Layout Contract

### VideoCard Container (unchanged from Phase 4)

```
<div className="relative flex flex-col bg-zinc-800 rounded-2xl shadow-lg overflow-hidden">
  <div className="relative aspect-video w-full bg-zinc-900 flex items-center justify-center">
    {/* state content rendered here */}
  </div>
</div>
```

`aspect-video` (16:9) maintains the card dimensions across all states. The camera capture
uses a `video: { width: { ideal: 384 } }` constraint (D-10), but the `<video>` element
is sized via `w-full h-full object-cover` — the 16:9 card crops the capture if needed.

### Canvas Layer Sizing

The off-screen capture canvas (`cap`) is sized to match actual camera output:
`cap.width = video.videoWidth` (≤384 as negotiated), `cap.height = video.videoHeight`.

The visible overlay canvas (`overlay`) is given `className="absolute inset-0 w-full h-full pointer-events-none"` so CSS scales it to fill the VideoCard regardless of capture resolution. Both video and overlay canvas carry `style={{ transform: 'scaleX(-1)' }}` for selfie mirroring.

### Dashboard Layout (unchanged)

The two-column split from Phase 4 is preserved:
`grid grid-cols-1 gap-6 sm:grid-cols-2` with VideoCard on the left and the rep/grade panel on the right.

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | Button, Skeleton, Badge (existing) | Not required |
| Third-party | None | Not applicable |

No third-party registries. No new shadcn blocks added in this phase.

---

## Pre-Population Sources

| Decision | Source | Value locked |
|----------|--------|-------------|
| Color tokens | `src/index.css` Phase 4 | All OKLCH values; no new tokens |
| Typography scale | `dashboard.tsx`, `RepCounter.tsx`, `VideoCard.tsx` Phase 4 | text-sm / text-xs / text-2xl / text-7xl |
| Spacing (p-6, gap-4, gap-6) | `VideoCard.tsx`, `dashboard.tsx` Phase 4 | Unchanged |
| Card container classes | `VideoCard.tsx` Phase 4 | `bg-zinc-800 rounded-2xl shadow-lg overflow-hidden` |
| Video area classes | `VideoCard.tsx` Phase 4 | `aspect-video w-full bg-zinc-900` |
| Glassmorphism scope | UI-16 + STATE.md | ONLY the overlay grade badge — no new glassmorphic elements |
| Grade badge colors | `GradeBadge.tsx` Phase 4 | GOOD green-700/20, BAD red-700/20, fallback yellow-700/20 |
| Connection dot treatment | `dashboard.tsx` Phase 4 | `h-2 w-2 rounded-full` + semantic color |
| Skeleton overlay colors | Spike 001 index.html | green-500 edges, amber-500 dots, 3px width, 4px radius |
| VideoCard states | D-06, D-07, D-11 CONTEXT.md | camera-denied, reconnecting (2 new states locked) |
| Reconnecting copy | D-06 CONTEXT.md | Client owns cumulative rep total; server resets per-connection |
| Permission-denied UI | D-07 CONTEXT.md | Inline inline state, Retry button, no toast |
| Capture mirror | Spike 001 index.html | `transform: scaleX(-1)` on both video and overlay canvas |

---

## Checker Sign-Off

- [ ] Dimension 1 Copywriting: PASS
- [ ] Dimension 2 Visuals: PASS
- [ ] Dimension 3 Color: PASS
- [ ] Dimension 4 Typography: PASS
- [ ] Dimension 5 Spacing: PASS
- [ ] Dimension 6 Registry Safety: PASS

**Approval:** pending

---

*Phase: 05-browser-based-camera-capture*
*UI-SPEC created: 2026-05-27*
*Design system: shadcn/ui base-nova, Tailwind v4, dark-only (D-14)*
