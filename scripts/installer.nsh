!macro customUnInstall
  ${ifNot} ${isUpdated}
    SetRegView 64
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.takwed.clipboardpro"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "com.takwed.clipboardpro"
  ${endIf}
!macroend
