# Troubleshooting Windows startup and background operation

1. In the installed app, open **Settings → Windows behavior → Startup and tray**. A checked switch means TAKWED's installed executable and hidden-start argument are registered and approved. If Windows Startup Apps has disabled it, switch it on to grant approval again or remove the entry from the same page.
2. In Windows, check **Settings → Apps → Startup**. Windows can disable the entry independently. TAKWED reads its approval status when reopening Settings or the tray menu.
3. Closing the workspace with X or Alt+F4 keeps the app running. Look next to the clock or under **Show hidden icons**. A left click restores the workspace. Right click opens the native menu. Windows controls where the icon appears.
4. To stop the current session, select **Exit TAKWED Clipboard Pro** from the tray. Startup consent stays in effect and can be changed separately.
5. Use the installed Windows x64 package for permanent startup registration. An entry pointing to a different executable appears as misconfigured. Re-enabling startup writes the command for the current installation.
6. From **Diagnostics**, export the redacted report. Startup and tray state plus the lifecycle log show the last Windows read, hidden launch, icon initialization, window visibility, shortcuts and explicit Exit events available during the session. The report excludes the command line and registry paths.

For a release check in an isolated Windows account, sign out and back in once with the switch disabled and once with it enabled. In the enabled case verify that the app appears in the tray without opening its workspace. In the disabled case verify that there is no TAKWED process or tray icon from that login. Use Task Manager to distinguish a stopped app from a hidden icon.
