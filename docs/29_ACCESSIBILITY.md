# 29 — Accessibility Requirements

## Keyboard access
- All navigation, controls, dialogs, menus, list actions, editor tools and forms must be usable without a mouse.
- Visible focus ring must be present in Light and Dark themes.
- Focus order follows visual and logical reading order in LTR and RTL.
- Escape closes dismissible overlays; Enter/Space activate appropriate controls.
- Do not trap focus outside modal dialogs; restore focus to the invoking element on close.
- Quick Paste must support complete keyboard navigation.
- Screenshot editor must provide keyboard shortcuts for tool selection, undo/redo, delete and z-order where practical.

## Screen readers
- Use semantic buttons, headings, lists, tables and form labels.
- Icon-only controls need accessible names and tooltips.
- Status changes use restrained live regions (copy success, upload progress, backup completion, errors).
- Avoid announcing every animation frame or list mutation.
- Category trees use correct tree roles and keyboard semantics.

## Contrast and visual clarity
- Meet WCAG AA contrast targets for text and interactive states.
- Do not rely on color alone to communicate item type, error or success; pair with icon/label.
- Respect Windows text scaling and high contrast where possible.
- Test focus/hover/disabled states, not only default state.

## Motion sensitivity
- Honor reduced-motion OS preference.
- Provide an in-app reduced-motion setting.
- Avoid flashing, rapid repeated motion and continuous decorative loops.
- Use opacity/state changes when spatial transitions are disabled.

## Touch and pointer
- Hit targets should be comfortable for mouse and touch-capable devices.
- Resize handles and screenshot selection controls must be large enough to use.
- Do not require hover to discover essential actions.

## Localization accessibility
- Correct `lang` and `dir` attributes.
- Arabic labels are read in correct order; mixed-script content uses bidi isolation.
- Date/time/number formats are localized.
