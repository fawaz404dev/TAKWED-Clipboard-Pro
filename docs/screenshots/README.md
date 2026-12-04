# Screenshot gallery

These screenshots show TAKWED Clipboard Pro running on Windows. The demo uses an isolated profile with fictional accounts, sample clipboard entries, reusable snippets, a disposable encrypted archive, and an example upload record. The capture overlay and editor use a screenshot of that same demo workspace as their image source. Native system dialogs are presented by Windows and can vary by device.

## Clipboard workspace

| Overview | Clipboard History |
| --- | --- |
| ![Dashboard with quick actions and recent clipboard activity](overview.webp) | ![History with recent text and links](clipboard-history.webp) |
| **Content Library** | **Favorites** |
| ![Saved content and nested library categories](library.webp) | ![Favorite library items](favorites.webp) |
| **Workspace Search** | **Recycle Bin** |
| ![Search results from clipboard history, library and categories](workspace-search.webp) | ![A library item available to restore from the Recycle Bin](recycle-bin.webp) |
| **First Run** | **Arabic Light Theme** |
| ![First-run language and clipboard setup](onboarding.webp) | ![Arabic library using a light theme and right-to-left navigation](arabic-light-library.webp) |

## Quick Paste

| History | Library | Favorites |
| --- | --- | --- |
| ![Quick Paste showing history entries](quick-paste-history.webp) | ![Quick Paste showing saved library items](quick-paste-library.webp) | ![Quick Paste showing favorites](quick-paste-favorites.webp) |
| **Pinned Items** | **Protected Items** | |
| ![Quick Paste showing pinned items](quick-paste-pinned.webp) | ![Protected Quick Paste entries with separate username and password actions](quick-paste-protected.webp) | |

## Screenshots and sharing

| Capture Overlay | Screenshot Editor |
| --- | --- |
| ![A selected part of the demo workspace with capture dimensions](capture-selection.webp) | ![Screenshot Editor with an editable rectangle annotation](screenshot-editor.webp) |
| **Upload History** | |
| ![Example upload row with link and cleanup actions](upload-history.webp) | |

## Vault and backups

| Password Vault | Credential Editor |
| --- | --- |
| ![Vault with masked values and a session timeout indicator](password-vault.webp) | ![New credential form with empty password field](credential-editor.webp) |
| **Unlock** | **Backup Center** |
| ![PIN unlock dialog](vault-unlock.webp) | ![Backup and restore landing page](backup-center.webp) |
| **Create Backup** | **Restore Preview** |
| ![Create backup with a separate passphrase](backup-create.webp) | ![Preview the archive before choosing merge or replace](backup-restore-preview.webp) |

## Settings

| Appearance | Windows Behavior |
| --- | --- |
| ![Theme, motion, density and language settings](settings-appearance.webp) | ![Windows startup and notification-area behavior](settings-windows.webp) |
| **Clipboard** | **Data Retention** |
| ![Clipboard recording, preview masking and exclusions](settings-clipboard.webp) | ![Clipboard and recycle retention options](settings-retention.webp) |
| **Global Shortcuts** | **Screenshots** |
| ![Windows replacement options and configurable shortcuts](settings-shortcuts.webp) | ![Selection overlay preferences](settings-capture.webp) |
| **Screenshot Export** | **Sharing & Notifications** |
| ![Image format, quality and Quick Save settings](settings-export.webp) | ![Upload and notification preferences](settings-sharing.webp) |
| **System & Support** | |
| ![Vault, backup, diagnostics and system navigation](settings-system.webp) | |

## System and About

| Storage & Data | Diagnostics |
| --- | --- |
| ![Storage and data counts](storage.webp) | ![Workspace health and redacted diagnostic export](diagnostics.webp) |
| **Notifications** | **Help** |
| ![Notifications with a completed demo backup](notifications.webp) | ![Help for shortcuts, capture, and backups](help.webp) |
| **About the Product** | **About the Developer** |
| ![About page introducing TAKWED Clipboard Pro](about-product.webp) | ![TAKWED company and team information](about-developer.webp) |
| **Founder Profile** | **Third-Party Licenses** |
| ![Fawaz Gomaa's profile within the TAKWED About page](about-founder.webp) | ![In-app GPL and third-party license viewer](licenses.webp) |

## Regenerate the gallery

From a prepared Windows x64 checkout, build the application and opt in to the dedicated capture test.

```powershell
pnpm build
$env:TAKWED_CAPTURE_GALLERY = '1'
try {
    pnpm test:e2e tests/e2e/github-gallery.spec.ts --output=test-results/github-gallery
} finally {
    Remove-Item Env:TAKWED_CAPTURE_GALLERY
}
```

The test creates its own profile and source image, captures the actual windows, and saves compressed WebP files. It leaves Windows shortcut overrides and live clipboard recording disabled. Use the [development guide](../48_DEV_ENVIRONMENT.md) to prepare the native dependencies. Review every image for real data and loading states before publication.
