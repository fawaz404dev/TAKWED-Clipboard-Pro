# 17 — Screen Capture and Annotation Editor

## Scope
A built-in screenshot tool for selecting any connected display or dragging a region within or across displays, followed by annotation and export.

## Capture behavior
- Hotkey is user-configurable; default `Ctrl+Shift+Alt+S`.
- Enable Print Screen replacement under Settings → Global shortcuts → Windows integration to route the unmodified key to TAKWED while it runs.
- Snapshot connected displays, then show each frame with dimming and a crosshair.
- Drag beyond the configured movement threshold to select a region. Display tiles are joined at their physical desktop positions and gaps between displays are transparent in PNG.
- A click captures the clicked display at its native resolution.
- Escape closes all overlays. Enter confirms the active region or captures the focused display.
- Show width × height while selecting.
- Handle high-DPI coordinate conversion correctly.
- A display connection, disconnection, rotation or scaling change cancels selection. A display copy failure leaves other displays selectable and shows a localized error on the unavailable screen.
- The editor accepts an output up to 48 megapixels and 16,384 pixels on either edge. A larger selection shows an error and can be redrawn.

## Editor workspace
### Top action bar
Copy | Save As | Print | Upload. Actions must remain visible and accessible in both LTR and RTL. In a compact window, collapse secondary labels but preserve accessible names.

### Tool rail
Select/Move, Pen, Arrow, Line, Rectangle, Square, Ellipse, Circle, Highlighter and Text. Tool selection has an animated active state and clear cursor change.

### Canvas
- Show the captured image at fit-to-workspace by default.
- Preserve source pixel dimensions and aspect ratio.
- Support Fit and fixed 50%, 75%, 100%, 125%, 150% and 200% zoom. Pan with the scrollbars, Space-drag or middle-button drag.
- Maintain crisp selection handles and snapping guides where useful.
- Keep image and annotation layers separate until export.

### Properties panel
Changes according to selected tool/object. Every element has independent properties; changing the default color for a tool during a session affects the current object only unless the user explicitly edits global defaults in Settings.

## Tool details
### Select
Select object, move, resize, rotate only if the object type supports it, delete and edit properties. Show selection handles and bounding box.
### Pen
Freehand path, color, width, opacity. Default opacity 100%. Use this for manual opaque masking; do not create automatic blur.
### Arrow
Start/end points, color, width, arrowhead shape and size. End point and head direction are independent of UI direction; the drawn geometry is not mirrored when locale changes.
### Line
Straight line with color, width and optional dash style.
### Rectangle, square, ellipse and circle
Border color and width, fill color and opacity, and optional no-fill. Rectangles and ellipses have four corner and four edge handles. Squares and circles have four corner handles that preserve equal sides. The opposite corner or edge stays in place during resize. Hold Shift while drawing a rectangle or ellipse to make its sides equal, or while dragging a corner to preserve an existing aspect ratio.
### Highlighter
Freehand transparent stroke with color, width and opacity.
### Text
Multiline text; bundled family; font size; weight; fill color; alignment; line spacing; RTL/LTR text direction for the text object; independent stroke enable/color/width.
### Text Stroke
Independent outline around glyphs. Use Fabric text stroke properties or a tested equivalent. Preserve legibility and test Arabic shaping, diacritics, mixed Arabic/Latin and multiline text.

## Layers and editing history
- Object selection and z-order controls: Bring to Front, Send to Back, Bring Forward, Send Backward.
- Undo/Redo stack covers object creation, deletion, transform and property changes.
- Do not create unbounded history snapshots of the entire bitmap for each pointer movement; store compact object operations or checkpoints.
- A session can be discarded without changing the original screenshot.

## Flattening
Before Copy, Save As, Print or Upload, render the background image plus all annotations to a single raster output. The exported image must not contain editable overlay metadata or hidden annotation layers. A manual opaque pen mark becomes part of the final pixels. No automatic redaction.

## Fonts
Bundle exactly five Arabic and five English font families listed in `assets/fonts/FONT_MANIFEST.md`. Verify upstream licenses and include license notices. Load fonts locally; do not query all fonts installed on Windows. Main UI defaults: Cairo/Inter or IBM Plex Sans Arabic/Inter depending on visual QA.

## Export formats
- PNG default. PNG and WebP preserve transparency. JPEG composites transparent regions on white.
- Preserve dimensions and use high-quality encoding.
- Strip metadata from upload output; preserve local Save As metadata only if a deliberate requirement is added.
- Print shows an in-app fit-to-page preview of the flattened image. Windows handles printer, paper size and orientation. Return to Editor releases the preview and recovers from an unresponsive print callback.

## Tests
Region selection, click full-screen, Escape, Enter, high DPI, RTL toolbar, Arabic text, mixed-script text, Text Stroke, object move/resize, z-order, undo/redo, manual masking flatten, PNG/JPEG/WebP export, copy/paste into external apps, print and upload.
