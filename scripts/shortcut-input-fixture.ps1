$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Windows.Forms @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

public static class ShortcutInputFixture {
  private const byte Snapshot = 0x2C;
  private const byte V = 0x56;
  private const byte LeftWin = 0x5B;
  private const byte RightWin = 0x5C;
  private const byte MenuMask = 0xE8;
  private static readonly UIntPtr Marker = new UIntPtr(0x746B7073);
  private static readonly UIntPtr PasteMarker = new UIntPtr(0x746B6376);
  private static readonly Hook OnKey = Observe;
  private delegate IntPtr Hook(int code, IntPtr message, IntPtr data);
  private delegate bool WindowVisitor(IntPtr window, IntPtr data);

  [StructLayout(LayoutKind.Sequential)]
  private struct KeyboardEvent {
    public uint Key, Scan, Flags, Time;
    public UIntPtr Extra;
  }

  [DllImport("user32.dll", SetLastError=true)]
  private static extern IntPtr SetWindowsHookEx(int kind, Hook callback, IntPtr module, uint thread);
  [DllImport("user32.dll")] private static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr message, IntPtr data);
  [DllImport("user32.dll")] private static extern bool UnhookWindowsHookEx(IntPtr hook);
  [DllImport("user32.dll")] private static extern bool PostThreadMessage(uint thread, uint message, UIntPtr flags, IntPtr param);
  [DllImport("user32.dll")] private static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] private static extern bool EnumWindows(WindowVisitor visitor, IntPtr data);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetClassName(IntPtr window, StringBuilder name, int size);
  [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
  [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] private static extern bool PostMessage(IntPtr window, uint message, UIntPtr flags, IntPtr param);
  [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] private static extern IntPtr GetModuleHandle(string name);

  private static IntPtr Observe(int code, IntPtr message, IntPtr data) {
    if (code == 0) {
      var key = (KeyboardEvent)Marshal.PtrToStructure(data, typeof(KeyboardEvent));
      if ((key.Key == Snapshot || key.Key == V) && key.Extra == Marker) {
        Console.WriteLine("forwarded");
        return new IntPtr(1);
      }
      if (key.Key == V && key.Extra == PasteMarker) {
        Console.WriteLine("paste-forwarded");
        return new IntPtr(1);
      }
      if (key.Key == MenuMask && key.Extra != Marker && (key.Flags & 0x80) == 0)
        Console.WriteLine("masked");
    }
    return CallNextHookEx(IntPtr.Zero, code, message, data);
  }

  private static void Key(byte key, bool up = false) {
    bool extended = key == Snapshot || key == LeftWin || key == RightWin;
    keybd_event(key, key == Snapshot ? (byte)0x37 : (byte)0, (extended ? 1u : 0u) | (up ? 2u : 0u), Marker);
  }

  private static void Press(byte key) { Key(key); Key(key, true); }

  private static void ClipboardBurst(uint pid) {
    bool delivered = false;
    EnumWindows(delegate(IntPtr window, IntPtr ignored) {
      uint owner;
      GetWindowThreadProcessId(window, out owner);
      if (owner != pid) return true;
      var name = new StringBuilder(64);
      GetClassName(window, name, name.Capacity);
      if (name.ToString() != "TakwedClipboardListener") return true;
      delivered = true;
      for (int i = 0; i < 150; i++) PostMessage(window, 0x031D, UIntPtr.Zero, IntPtr.Zero);
      return false;
    }, IntPtr.Zero);
    if (delivered) Console.WriteLine("clipboard-burst");
  }

  public static void Run() {
    uint thread = GetCurrentThreadId();
    var hook = SetWindowsHookEx(13, OnKey, GetModuleHandle(null), 0);
    if (hook == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
    bool ready = false;
    EventHandler signal = delegate {
      if (ready) return;
      ready = true;
      Console.WriteLine("ready");
    };
    Application.Idle += signal;
    new Thread(delegate() {
      string command;
      byte heldWin = 0;
      bool heldV = false;
      bool heldSnapshot = false;
      while ((command = Console.ReadLine()) != null) {
        if (command.StartsWith("clipboard-burst ")) ClipboardBurst(uint.Parse(command.Substring(16)));
        else if (command.StartsWith("alt-f4 ")) {
          uint owner;
          GetWindowThreadProcessId(GetForegroundWindow(), out owner);
          if (owner == uint.Parse(command.Substring(7))) {
            Key(0x12); Press(0x73); Key(0x12, true);
          } else Console.WriteLine("foreign-focus");
        }
        else if (command == "snapshot-burst") {
          for (int i = 0; i < 10; i++) Press(Snapshot);
        }
        else if (command == "paste-input") {
          Key(0x11);
          keybd_event(V, 0, 0, PasteMarker);
          keybd_event(V, 0, 2, PasteMarker);
          Key(0x11, true);
        }
        else if (command.StartsWith("win-")) {
          if (command == "win-up" || command == "win-release-modifier") {
            if (command == "win-up" && heldV) {Key(V, true); heldV = false;}
            if (heldWin != 0) {Press(MenuMask); Key(heldWin, true); heldWin = 0;}
          } else {
            byte win = command == "win-right" ? RightWin : LeftWin;
            if (command == "win-modified") Key(0x11);
            if (command == "win-v-first") Key(V);
            Key(win); Key(V);
            if (command == "win-repeat") Key(V);
            if (command == "win-down") {heldWin = win; heldV = true;}
            else {
              Key(V, true); Press(MenuMask); Key(win, true);
              if (command == "win-modified") Key(0x11, true);
            }
          }
        } else {
          if (command == "modified") Key(0x11);
          if (command != "release") Key(Snapshot);
          if (command == "repeat") Key(Snapshot);
          heldSnapshot = command == "down";
          if (!heldSnapshot) Key(Snapshot, true);
          if (command == "modified") Key(0x11, true);
        }
        Console.WriteLine("sent");
      }
      if (heldV) Key(V, true);
      if (heldWin != 0) { Press(MenuMask); Key(heldWin, true); }
      if (heldSnapshot) Key(Snapshot, true);
      PostThreadMessage(thread, 0x0012, UIntPtr.Zero, IntPtr.Zero);
    }) { IsBackground = true }.Start();
    try { Application.Run(); }
    finally {
      Application.Idle -= signal;
      UnhookWindowsHookEx(hook);
    }
  }
}
'@
[ShortcutInputFixture]::Run()
