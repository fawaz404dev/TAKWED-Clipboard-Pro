param([Parameter(Mandatory=$true)][ValidateSet('Click','MenuOpen','Inspect')][string]$Action,[int]$OwnerPid)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class TrayShellInput {
  [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags,uint x,uint y,uint data,UIntPtr extra);
}
'@

$root = [System.Windows.Automation.AutomationElement]::RootElement
$trueCondition = [System.Windows.Automation.Condition]::TrueCondition
$children = [System.Windows.Automation.TreeScope]::Children
$descendants = [System.Windows.Automation.TreeScope]::Descendants
function Named($name) {
  [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty,$name)
}
function Find-TrayIcon {
  foreach ($surface in $root.FindAll($children,$trueCondition)) {
    if ($surface.Current.ClassName -notin @('Shell_TrayWnd','Shell_SecondaryTrayWnd','NotifyIconOverflowWindow','TopLevelWindowForOverflowXamlIsland')) { continue }
    $match = $surface.FindAll($descendants,$trueCondition) |
      Where-Object { $_.Current.Name.Trim() -eq 'TAKWED Clipboard Pro' -and -not $_.Current.IsOffscreen } |
      Select-Object -First 1
    if ($match -and -not $match.Current.IsOffscreen) { return $match }
  }
}

function Click-Element($element,[bool]$right) {
  $bounds = $element.Current.BoundingRectangle
  if ($element.Current.IsOffscreen -or $bounds.IsEmpty -or $bounds.Width -lt 1 -or $bounds.Height -lt 1) {
    throw 'The tray control is not visible.'
  }
  $x = [int]($bounds.Left + $bounds.Width / 2)
  $y = [int]($bounds.Top + $bounds.Height / 2)
  if (-not [TrayShellInput]::SetCursorPos($x,$y)) { throw 'Could not reach the tray icon.' }
  Start-Sleep -Milliseconds 120
  $flags = if ($right) { 8,16 } else { 2,4 }
  foreach ($flag in $flags) { [TrayShellInput]::mouse_event($flag,0,0,0,[UIntPtr]::Zero) }
}

$prior = [TrayShellInput]::SetThreadDpiAwarenessContext([IntPtr](-4))
try {
  $icon = Find-TrayIcon
  if (-not $icon) {
    $barCondition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ClassNameProperty,'Shell_TrayWnd')
    $bar = $root.FindFirst($children,$barCondition)
    if (-not $bar) { throw 'Windows taskbar is unavailable.' }
    $overflow = $bar.FindFirst($descendants,(Named 'Show Hidden Icons'))
    if (-not $overflow) { throw 'Windows hidden icons button is unavailable.' }
    $invoker=$overflow.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
    $invoker.Invoke()
    for ($attempt=0; $attempt -lt 15 -and -not $icon; $attempt++) {
      Start-Sleep -Milliseconds 150
      $icon = Find-TrayIcon
    }
  }
  if (-not $icon) { throw 'TAKWED was not found in the Windows notification area.' }
  if ($Action -eq 'Click') {
    $pattern = $null
    if ($icon.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$pattern)) {
      $pattern.Invoke()
    } else { Click-Element $icon $false }
    return
  }
  if ($Action -eq 'Inspect') { Write-Output 'Windows notification area contains TAKWED Clipboard Pro.'; return }
  Click-Element $icon $true
  $item = $null
  for ($attempt=0; $attempt -lt 15 -and -not $item; $attempt++) {
    Start-Sleep -Milliseconds 150
    foreach ($surface in $root.FindAll($children,$trueCondition)) {
      if ($OwnerPid -and $surface.Current.ProcessId -ne $OwnerPid) { continue }
      $item = $surface.FindAll($descendants,(Named 'Open TAKWED Clipboard Pro')) |
        Where-Object { $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::MenuItem -and -not $_.Current.IsOffscreen } |
        Select-Object -First 1
      if ($item) { break }
    }
  }
  if (-not $item) { throw 'The TAKWED native tray menu did not expose Open TAKWED Clipboard Pro.' }
  $pattern = $null
  if ($item.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$pattern)) {
    $pattern.Invoke()
  } else { Click-Element $item $false }
} finally {
  if ($prior -ne [IntPtr]::Zero) { [void][TrayShellInput]::SetThreadDpiAwarenessContext($prior) }
}
