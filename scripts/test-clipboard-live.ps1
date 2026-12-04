param([switch]$FocusFixture,[switch]$ApplicationFixture,[switch]$EditorUploadFixture,[switch]$QuickPasteFixture,[switch]$InteractiveQuickPaste)

$ErrorActionPreference = 'Stop'

# The live test preserves the formats it understands and declines unknown clipboard payloads.
Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public sealed class TakwedClipboardFixture : IDisposable {
  readonly Dictionary<uint,byte[]> formats = new Dictionary<uint,byte[]>();
  readonly IntPtr window;
  public uint Sequence { get; private set; }

  [DllImport("user32.dll", CharSet=CharSet.Unicode)]
  static extern IntPtr CreateWindowEx(int style, string className, string title, uint windowStyle,
    int x, int y, int width, int height, IntPtr parent, IntPtr menu, IntPtr instance, IntPtr param);
  [DllImport("user32.dll")] static extern bool DestroyWindow(IntPtr handle);
  [DllImport("user32.dll")] static extern bool OpenClipboard(IntPtr handle);
  [DllImport("user32.dll")] static extern bool CloseClipboard();
  [DllImport("user32.dll")] static extern bool EmptyClipboard();
  [DllImport("user32.dll")] static extern uint GetClipboardSequenceNumber();
  [DllImport("user32.dll")] static extern uint EnumClipboardFormats(uint previous);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)]
  static extern int GetClipboardFormatName(uint format, StringBuilder name, int capacity);
  [DllImport("user32.dll")] static extern IntPtr GetClipboardData(uint format);
  [DllImport("user32.dll")] static extern IntPtr SetClipboardData(uint format, IntPtr bytes);
  [DllImport("kernel32.dll")] static extern UIntPtr GlobalSize(IntPtr handle);
  [DllImport("kernel32.dll")] static extern IntPtr GlobalLock(IntPtr handle);
  [DllImport("kernel32.dll")] static extern bool GlobalUnlock(IntPtr handle);
  [DllImport("kernel32.dll")] static extern IntPtr GlobalAlloc(uint options, UIntPtr size);
  [DllImport("kernel32.dll")] static extern IntPtr GlobalFree(IntPtr handle);

  public TakwedClipboardFixture() {
    window = CreateWindowEx(0, "STATIC", "", 0x80000000, 0, 0, 0, 0,
      IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
    if (window == IntPtr.Zero) throw new InvalidOperationException("Cannot create fixture window.");
    try {
      Open();
      try {
        int total = 0;
        uint format = 0;
        while ((format = EnumClipboardFormats(format)) != 0) {
          if (!Supported(format)) throw new InvalidOperationException("Clipboard contains a format the live test cannot safely preserve.");
          IntPtr handle = GetClipboardData(format);
          var count = GlobalSize(handle).ToUInt64();
          if (count == 0 || count > 32*1024*1024 || (long)count + total > 64*1024*1024)
            throw new InvalidOperationException("Clipboard data exceeds the fixture preservation limit.");
          var bytes = new byte[(int)count];
          IntPtr data = GlobalLock(handle);
          if (data == IntPtr.Zero) throw new InvalidOperationException("Cannot preserve current clipboard data.");
          try { Marshal.Copy(data,bytes,0,bytes.Length); } finally { GlobalUnlock(handle); }
          formats.Add(format,bytes);
          total += bytes.Length;
        }
        Sequence = GetClipboardSequenceNumber();
      } finally { CloseClipboard(); }
    } catch { Dispose(); throw; }
  }

  bool Supported(uint format) {
    if (format == 1 || format == 7 || format == 8 || format == 13 || format == 16 || format == 17) return true;
    var name = new StringBuilder(256);
    GetClipboardFormatName(format,name,name.Capacity);
    return name.ToString() == "HTML Format" || name.ToString() == "Rich Text Format" || name.ToString() == "PNG" ||
      name.ToString() == "UniformResourceLocatorW" || name.ToString() == "UniformResourceLocator" ||
      name.ToString() == "CanIncludeInClipboardHistory" || name.ToString() == "CanUploadToCloudClipboard" ||
      name.ToString() == "Chromium internal source RFH token" || name.ToString() == "Chromium internal source URL";
  }

  void Open() {
    for (int attempt = 0; attempt < 12; attempt++) {
      if (OpenClipboard(window)) return;
      Thread.Sleep(25);
    }
    throw new InvalidOperationException("Clipboard is busy.");
  }

  public bool Restore(string token) {
    Open();
    var pending = new Dictionary<uint,IntPtr>();
    try {
      if (GetClipboardSequenceNumber() == Sequence) return true;
      IntPtr handle = GetClipboardData(13);
      IntPtr text = GlobalLock(handle);
      if (text == IntPtr.Zero) return false;
      bool ours;
      try { string value = Marshal.PtrToStringUni(text); ours = value == token || value == token + " second" || value == token + " third"; } finally { GlobalUnlock(handle); }
      if (!ours) return false;
      foreach (var saved in formats) {
        IntPtr copy = GlobalAlloc(2,(UIntPtr)saved.Value.Length);
        if (copy == IntPtr.Zero) throw new InvalidOperationException("Cannot allocate original clipboard data.");
        pending.Add(saved.Key,copy);
        IntPtr memory = GlobalLock(copy);
        if (memory == IntPtr.Zero) throw new InvalidOperationException("Cannot restore original clipboard data.");
        try { Marshal.Copy(saved.Value,0,memory,saved.Value.Length); } finally { GlobalUnlock(copy); }
      }
      if (!EmptyClipboard()) throw new InvalidOperationException("Cannot restore original clipboard contents.");
      foreach (var saved in formats) {
        if (SetClipboardData(saved.Key,pending[saved.Key]) == IntPtr.Zero)
          throw new InvalidOperationException("Cannot restore one of the original clipboard formats.");
        pending.Remove(saved.Key);
      }
      return true;
    } finally {
      foreach (IntPtr handle in pending.Values) GlobalFree(handle);
      CloseClipboard();
    }
  }

  public void Dispose() {
    foreach (byte[] array in formats.Values) Array.Clear(array,0,array.Length);
    DestroyWindow(window);
  }
}
"@
$guard = [TakwedClipboardFixture]::new()
$token = 'TAKWED automated clipboard fixture ' + [Guid]::NewGuid().ToString('N')
try {
  if ($EditorUploadFixture) {
    $env:TAKWED_EDITOR_URL_FILE = Join-Path ([System.IO.Path]::GetTempPath()) ('takwed-upload-fixture-' + [guid]::NewGuid().ToString('N') + '.txt')
    $env:TAKWED_CLIPBOARD_FIXTURE_SEQUENCE = [string]$guard.Sequence
    & npm exec --yes --package=node@24.23.0 --package=pnpm@10.34.9 -- pnpm test:e2e tests/e2e/editor.spec.ts --grep 'real BasePic and Windows clipboard'
  } elseif ($ApplicationFixture -or $QuickPasteFixture -or $InteractiveQuickPaste) {
    $env:TAKWED_CLIPBOARD_FIXTURE_TOKEN = $token
    $env:TAKWED_CLIPBOARD_FIXTURE_SEQUENCE = [string]$guard.Sequence
    $pattern = if ($InteractiveQuickPaste) {
      $env:TAKWED_INTERACTIVE_FOCUS = '1'
      $compiler = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
      $env:TAKWED_INTERACTIVE_TARGET = Join-Path ([System.IO.Path]::GetTempPath()) ('takwed-paste-target-' + [guid]::NewGuid().ToString('N') + '.exe')
      & $compiler /nologo /target:winexe /reference:System.Windows.Forms.dll /reference:System.Drawing.dll "/out:$env:TAKWED_INTERACTIVE_TARGET" (Join-Path $PSScriptRoot 'quick-paste-target.cs') | Out-Host
      if ($LASTEXITCODE -ne 0) { throw 'Could not compile the isolated Quick Paste destination fixture.' }
      'guarded external target'
    } elseif ($QuickPasteFixture) { 'guarded Windows clipboard' } else { 'live clipboard fixture' }
    & npm exec --yes --package=node@24.23.0 --package=pnpm@10.34.9 -- pnpm test:e2e --grep $pattern
  } else {
    $extra = @()
    if ($FocusFixture) { $extra += '--focus-fixture' }
    & node (Join-Path $PSScriptRoot 'test-native.cjs') "--clipboard-fixture=$token" "--clipboard-initial=$($guard.Sequence)" --screen @extra
  }
  if ($LASTEXITCODE -ne 0) { throw "Native smoke test failed with exit code $LASTEXITCODE." }
} finally {
  try {
    if ($EditorUploadFixture -and (Test-Path -LiteralPath $env:TAKWED_EDITOR_URL_FILE -PathType Leaf)) {
      $fixtureUrl = Get-Content -Raw -LiteralPath $env:TAKWED_EDITOR_URL_FILE
      if ($fixtureUrl -cmatch '^https://basepic\.com/[A-Za-z0-9_-]{1,80}/?$') { $token = $fixtureUrl }
    }
    if (-not $guard.Restore($token)) { Write-Output 'A newer clipboard value was detected and retained.' }
  } finally {
    if ($EditorUploadFixture -and (Test-Path -LiteralPath $env:TAKWED_EDITOR_URL_FILE -PathType Leaf)) {
      Remove-Item -LiteralPath $env:TAKWED_EDITOR_URL_FILE
    }
    Remove-Item Env:TAKWED_EDITOR_URL_FILE -ErrorAction SilentlyContinue
    if ($InteractiveQuickPaste -and $env:TAKWED_INTERACTIVE_TARGET) {
      Remove-Item -LiteralPath $env:TAKWED_INTERACTIVE_TARGET -ErrorAction SilentlyContinue
      Remove-Item Env:TAKWED_INTERACTIVE_TARGET -ErrorAction SilentlyContinue
    }
    Remove-Item Env:TAKWED_CLIPBOARD_FIXTURE_TOKEN,Env:TAKWED_CLIPBOARD_FIXTURE_SEQUENCE,Env:TAKWED_INTERACTIVE_FOCUS -ErrorAction SilentlyContinue
    $guard.Dispose()
  }
}

