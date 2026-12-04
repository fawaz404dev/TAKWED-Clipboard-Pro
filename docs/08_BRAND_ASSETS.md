# 08 — Brand Assets and Usage Rules

## Approved product assets
- `assets/brand/takwed-clipboard-pro-full-logo.png` — approved full product logo, transparent RGBA.
- `assets/brand/takwed-clipboard-pro-full-logo-source.webp` — original WebP source asset.
- `assets/brand/takwed-clipboard-pro-app-icon-original.png` — approved standalone app icon, transparent RGBA.
- `assets/brand/app-icon.png` and `app-icon.ico` — packaging derivatives made by resizing the approved icon only; no redesign or recoloring.
- Additional standard PNG sizes are provided for Windows, taskbar, installer and documentation use.

## Rejected concept
The circular app-icon concept was explicitly rejected. Do not include it in the application, installer, README, website assets or future generated mockups.

## Integrity rules
- Do not redraw, recolor, crop important details, distort proportions or place text over the approved icon.
- Use contain-fit with transparent padding when a host surface requires a different aspect ratio.
- Do not create a circular background version unless the product owner explicitly changes the decision.
- Preserve transparency. Do not export on a black or white matte.
- For small Windows icon sizes, use the provided resized assets; do not generate new artwork.

## Usage
- Full logo: About page, README, website, splash/installer branding and release notes where a wordmark is useful.
- Standalone icon: executable, taskbar, tray (with suitable high-contrast variant only if derived without changing the master artwork), app identity and window icon.
- Never use the full logo as a tiny taskbar glyph.

## Brand color tokens
See `config/brand-tokens.json`. The six core colors are derived from the logo. Neutral surfaces and contrast-safe action variants are system tokens, not replacements for the logo colors.

## Asset rights
The product source code is GPL-3.0-only. The TAKWED name, logo, product logo and icon are brand assets and are not automatically licensed for unrelated forks by the software license. Refer to `TRADEMARK_POLICY.md` and `assets/brand/ASSET_NOTICE.md`.
