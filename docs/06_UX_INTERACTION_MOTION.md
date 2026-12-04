# 06 — Interaction and Motion System

## Design goal
Every meaningful interaction should feel responsive and intentional. Animation is part of feedback, not decoration. The UI should be rich without delaying work or consuming excessive CPU/GPU.

## Motion tokens
| Token | Duration | Use |
|---|---:|---|
| `instant` | 80 ms | pressed feedback, tiny icon state |
| `micro` | 120 ms | hover, focus, toggle |
| `fast` | 160 ms | menu and tooltip transitions |
| `standard` | 200 ms | cards, panels and small dialogs |
| `emphasis` | 260 ms | page transitions, success morph |
| `large` | 320 ms | onboarding and major workspace transitions |

Use spring easing for tactile controls, cubic-bezier easing for layout transitions and opacity-only for reduced motion. Avoid spring overshoot on destructive or security-critical controls.

## Interaction state contract
Every interactive component defines: idle, hover, focus-visible, pressed, selected, disabled, loading, success, warning and error as applicable. Focus must remain visible in both themes. Hover must not be the only way to reveal an action.

## Action-specific behavior
- **Copy:** copy icon compresses slightly, transitions to checkmark, then returns; toast confirms the action. Do not animate copied content itself.
- **Save:** button enters progress state, then a checkmark draws in; success message offers Open Folder when relevant.
- **Delete:** destructive icon receives clear warning color; on confirm the row collapses/fades in the logical direction and an Undo toast appears while recoverable. Permanent delete has no undo.
- **Move:** row animates from source list to destination list; destination highlights briefly.
- **Duplicate:** a subtle clone/stack animation indicates a new independent record.
- **Favorite:** star fills with a short scale/rotation response; avoid long loops.
- **PIN unlock:** keypad buttons have tactile press feedback; success uses a restrained shield/check transition; errors shake the input group once, never repeatedly.
- **Upload:** progress bar reflects actual bytes sent; do not invent percentages if content length is unknown. Success animates link icon and exposes copy action.
- **Backup:** progress stages show Snapshot → Encrypt → Verify → Complete. Stage labels reflect real work.
- **Capture overlay:** selection rectangle tracks pointer with crisp geometry; dimensions update without layout jitter.
- **Screenshot tools:** selected tool icon and cursor state are visibly distinct; object handles appear on selection.

## Page and panel transitions
- Route changes: short fade + 6–10 px logical-direction shift.
- RTL reverses directional travel. Non-directional modals use scale/fade and do not mirror.
- Sidebar collapse/expand uses width interpolation and label fade, with reduced-motion fallback.
- Category tree expand/collapse uses height animation only for small lists; use layout-safe virtualization for large trees.
- Context menus and popovers use origin-aware scale/fade.
- Quick Paste popup enters with a short fade/scale from its anchor; it must become interactive immediately and must not block paste latency.

## Icon system
Use `lucide-react` as the base outline icon family with consistent stroke width and optical size. Use custom Motion wrappers or SVG path animations for action feedback. Lottie/dotLottie may be used sparingly for onboarding or empty-state illustrations only when the asset is local, licensed and lightweight. Do not mix multiple unrelated icon packs. Do not use animated icons that loop continuously without a functional reason.

## Reduced motion
Honor Windows/browser reduced-motion preference and provide an in-app motion setting. In reduced mode, replace spatial movement and scaling with quick opacity/state changes. Do not remove state feedback entirely.

## Performance safeguards
- Animate transforms and opacity where possible.
- Avoid animating layout dimensions across large lists.
- Use virtualization for long history/library lists.
- Pause offscreen animations.
- Do not animate every item in a large list simultaneously.
- No infinite shimmer except brief skeleton loading; no perpetual background glow.
