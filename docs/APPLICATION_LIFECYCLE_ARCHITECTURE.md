# Application lifecycle architecture

The Electron main process owns the single-instance lock, startup reconciliation, tray, Windows, the clipboard listener and both keyboard replacement services. Background services are initialized before the first workspace window is created. A launch with the registered startup argument creates the tray and starts eligible background services without creating the workspace. Onboarding and clipboard consent still apply.

| Request | Primary instance action |
|---|---|
| Manual launch | Create or restore one workspace. |
| Login launch | Initialize as a tray application. |
| Duplicate manual launch | Restore the existing workspace. An early event is retained. |
| Duplicate login launch | Keep the primary instance's existing visibility. |
| Main window close, including system close | Save placement, hide the window and preserve renderer state. |
| Tray Settings | Restore the workspace and deliver a narrow settings-navigation request. The first renderer load also checks for a pending request. |
| Tray Exit | Confirm if there is active editor or backup work, cancel tracked work, then use Electron's orderly quit path. |
| Windows session ending | Allow Windows to end the session. If Electron delivers the session event, stop resources without cancelling system shutdown. |

The shutdown handler is idempotent. It stops clipboard event intake and the native hook worker, clears timers and registered shortcuts, locks the vault, cancels capture and uploads, and destroys the tray. Electron closes the windows and the app closes the database on quit. Interrupted staging is cleaned at the next launch. Exit preserves startup approval.

Lifecycle diagnostics are limited to 80 in-memory events per session. The existing diagnostics export includes event names, timestamps and enumerated outcomes. Commands, paths, environment values, clipboard data and vault data are excluded.

## Renderer recovery and maintenance

Renderer termination removes the affected window. The visible workspace permits one automatic restart in 30 seconds. A hidden or repeatedly failing workspace can reopen through the tray. Periodic retention logs a redacted incident on failure and is retried on schedule. [Recovery architecture](ERROR_HANDLING_AND_RECOVERY_ARCHITECTURE.md)
