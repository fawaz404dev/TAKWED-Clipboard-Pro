param([Parameter(Mandatory=$true)][string]$Installer,[string]$PreviousInstaller,[string]$ResultsFile)

$ErrorActionPreference = 'Stop'
$binary = (Resolve-Path -LiteralPath $Installer).Path
$existing = Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue |
  Where-Object { $_.DisplayName -eq 'TAKWED Clipboard Pro' }
if ($existing) { throw 'An existing TAKWED installation was found. Use a test Windows profile.' }
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$approvalKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run'
$startupName = 'com.takwed.clipboardpro'
function Read-StartupValue($key) {
  $subkey = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($key.Substring(6))
  if ($null -ne $subkey) {
    try { $subkey.GetValue($startupName) } finally { $subkey.Dispose() }
  }
}
if ($null -ne (Read-StartupValue $runKey) -or $null -ne (Read-StartupValue $approvalKey)) {
  throw 'Existing TAKWED startup state found. Use a clean test Windows profile.'
}
$installDir = New-Item -ItemType Directory -Path (Join-Path ([System.IO.Path]::GetTempPath()) ('takwed-installer-test-' + [guid]::NewGuid().ToString('N')))
$installed = Join-Path $installDir.FullName 'TAKWED Clipboard Pro.exe'
$legacyCommand = '"' + $installed + '" --hidden'
try {
  if ($PreviousInstaller) {
    $previous = (Resolve-Path -LiteralPath $PreviousInstaller).Path
    $old = Start-Process -FilePath $previous -ArgumentList @('/S',('/D=' + $installDir.FullName)) -WindowStyle Hidden -Wait -PassThru
    if ($old.ExitCode -ne 0 -or -not (Test-Path -LiteralPath $installed -PathType Leaf)) { throw 'Baseline installation failed.' }
    if (-not (Test-Path -LiteralPath $runKey)) { New-Item -Path $runKey | Out-Null }
    New-ItemProperty -LiteralPath $runKey -Name $startupName -Value $legacyCommand -PropertyType String | Out-Null
    $env:TAKWED_UPGRADE_FIXTURE = '1'
  }
  $runner = Start-Process -FilePath $binary -ArgumentList @('/S',('/D=' + $installDir.FullName)) -WindowStyle Hidden -Wait -PassThru
  if ($runner.ExitCode -ne 0) { throw 'The NSIS silent installation failed.' }
  if (-not (Test-Path -LiteralPath $installed -PathType Leaf)) { throw 'The executable was not installed in the test directory.' }
  if ($PreviousInstaller) {
    if ((Read-StartupValue $runKey) -ne $legacyCommand) { throw 'Upgrade changed the existing startup registration.' }
    Write-Output 'NSIS update retained the existing startup command.'
  }
  $env:TAKWED_PACKAGED_EXE = $installed
  $env:TAKWED_LIFECYCLE_QA = '1'
  $reporters = @()
  if ($ResultsFile) {
    $env:PLAYWRIGHT_JSON_OUTPUT_FILE = [System.IO.Path]::GetFullPath($ResultsFile)
    $reporters = @('--reporter=list,json','--output',($env:PLAYWRIGHT_JSON_OUTPUT_FILE + '.artifacts'))
  }
  & npm exec --yes --package=node@24.23.0 --package=pnpm@10.34.9 -- pnpm test:e2e tests/e2e/package.spec.ts tests/e2e/windows-lifecycle.spec.ts @reporters
  if ($LASTEXITCODE -ne 0) { throw 'Installed executable smoke test failed.' }
  $running = Get-CimInstance Win32_Process -Filter "Name = 'TAKWED Clipboard Pro.exe'" |
    Where-Object { $_.ExecutablePath -eq $installed }
  if ($running) { throw 'An installed TAKWED process survived the lifecycle tests.' }
  if ($null -eq (Read-StartupValue $runKey)) { throw 'Missing enabled startup entry for the uninstall check.' }
  if (-not (Test-Path -LiteralPath $approvalKey)) { New-Item -Path $approvalKey | Out-Null }
  New-ItemProperty -LiteralPath $approvalKey -Name $startupName -PropertyType Binary -Value ([byte[]](3,0,0,0,0,0,0,0,0,0,0,0)) -Force | Out-Null
} finally {
  Remove-Item Env:TAKWED_PACKAGED_EXE -ErrorAction SilentlyContinue
  Remove-Item Env:TAKWED_LIFECYCLE_QA,Env:TAKWED_UPGRADE_FIXTURE -ErrorAction SilentlyContinue
  if ($ResultsFile) { Remove-Item Env:PLAYWRIGHT_JSON_OUTPUT_FILE -ErrorAction SilentlyContinue }
  $uninstaller = Join-Path $installDir.FullName 'Uninstall TAKWED Clipboard Pro.exe'
  if (Test-Path -LiteralPath $uninstaller -PathType Leaf) {
    $runner = Start-Process -FilePath $uninstaller -ArgumentList '/S' -WindowStyle Hidden -Wait -PassThru
    if ($runner.ExitCode -ne 0) { throw 'The NSIS silent uninstall failed.' }
    if (Test-Path -LiteralPath $installed) { throw 'The executable remains after uninstall.' }
    $remaining = Read-StartupValue $runKey
    if ($null -ne $remaining -or $null -ne (Read-StartupValue $approvalKey)) {
      if ($null -eq $remaining -or $remaining.StartsWith('"' + $installed + '" ',[StringComparison]::OrdinalIgnoreCase)) {
        Remove-ItemProperty -LiteralPath $runKey -Name $startupName -ErrorAction SilentlyContinue
        Remove-ItemProperty -LiteralPath $approvalKey -Name $startupName -ErrorAction SilentlyContinue
      }
      throw 'Uninstaller left a startup registration or approval value.'
    }
    Write-Output 'NSIS clean installation and uninstall passed.'
  }
}
