# 46 — Design and Visual QA Matrix

## Required review combinations
Every primary screen, modal and utility window must be reviewed in:
- English/LTR + Light.
- English/LTR + Dark.
- Arabic/RTL + Light.
- Arabic/RTL + Dark.
- System theme where it differs from explicit theme.
- Reduced motion on/off.
- Comfortable and Compact density.
- 100%, 125%, 150%, 175% and 200% Windows scaling where test hardware permits.

## Visual checks
- No clipped text or truncated Arabic glyphs.
- No incorrect physical placement of titlebar controls.
- No LTR-only navigation fragments in Arabic.
- Correct bidi isolation for URL, email, code, path and hotkey strings.
- Consistent card spacing, typography, radii, borders, shadows and icon stroke.
- Every button has hover, focus, pressed, disabled and loading state as relevant.
- No color-only meaning; status icon/label exists.
- No horizontal overflow at minimum window size.
- No tooltip/popover clipped by window bounds.
- No layout shift when loading data or switching theme/language.

## Interaction checks
- Save, delete, copy, move, duplicate, paste, upload and restore have clear animated feedback.
- Animations are short, purposeful and reversible where appropriate.
- Reduced-motion mode disables spatial movement while preserving state feedback.
- Keyboard focus remains predictable after modal close, list mutation and route change.
- Empty, loading, error and success states are designed—not default browser placeholders.

## Visual regression
Capture deterministic screenshots with seeded test data for each major page and theme/locale pair. Keep screenshots free of private content. Review diffs manually; do not accept broad visual changes automatically.

## Evidence reviewed on Windows 11 at 125% DPI

Overview and titlebar screenshots were inspected in English Light, English Dark, Arabic Dark and Arabic Light at 820 × 580 logical pixels. Electron tests checked titlebar placement in both directions and bounded horizontal scroll at the minimum width. The remaining screens, other scaling values, actual Windows high contrast, and assistive technology remain open.

Settings scrolling was reproduced and retested at 820 × 580 logical pixels on the same Windows host. In English Light and Arabic Dark, the mouse wheel reached the last section and dragging the visible scrollbar returned to the top. The scrollbar appeared on the right in English and on the left in Arabic.

The redesigned Settings workspace was reviewed in both directions and both themes. Automated runs visited all nine categories at the supported minimum and wider sizes, and exercised forced Electron scales of 100%, 150%, 175% and 200%. The shortest English category labels stay on one line at the minimum window size. [Settings behavior](21_SETTINGS_DEFAULTS.md)
