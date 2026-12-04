#include <napi.h>
#include <windows.h>
#include <shellapi.h>

#include <atomic>
#include <cstdint>
#include <future>
#include <memory>
#include <thread>
#include <vector>

Napi::Value captureDisplay(const Napi::CallbackInfo& info);
Napi::Value showPasswordReveal(const Napi::CallbackInfo& info);
Napi::Value hidePasswordReveal(const Napi::CallbackInfo& info);
Napi::Value registerInterfaceFonts(const Napi::CallbackInfo& info);

namespace {
constexpr UINT kSetHook = WM_APP + 1;
constexpr UINT kStop = WM_APP + 2;
constexpr UINT kResetKeyboard = WM_APP + 3;
constexpr auto kWindowClass = L"TakwedClipboardListener";
constexpr WORD kMenuMaskKey = 0xE8; // Unassigned. Prevents a consumed Win chord from opening Start on release.
constexpr ULONG_PTR kPasteInput = 0x746b6376;

Napi::Value startupEntry(const Napi::CallbackInfo& info) {
  const auto env = info.Env();
  constexpr auto run = L"Software\\Microsoft\\Windows\\CurrentVersion\\Run";
  constexpr auto name = L"com.takwed.clipboardpro";
  constexpr DWORD flags = RRF_RT_REG_SZ | RRF_RT_REG_EXPAND_SZ | RRF_NOEXPAND;
  DWORD bytes = 0;
  const auto size = RegGetValueW(HKEY_CURRENT_USER, run, name, flags, nullptr, nullptr, &bytes);
  if (size == ERROR_FILE_NOT_FOUND || size == ERROR_PATH_NOT_FOUND) return env.Null();
  if (size != ERROR_SUCCESS || bytes < sizeof(wchar_t) || bytes > 65536) {
    Napi::Error::New(env, "Startup entry unavailable").ThrowAsJavaScriptException();
    return env.Undefined();
  }
  std::vector<wchar_t> value(bytes / sizeof(wchar_t) + 1);
  if (RegGetValueW(HKEY_CURRENT_USER, run, name, flags, nullptr, value.data(), &bytes) != ERROR_SUCCESS) {
    Napi::Error::New(env, "Startup entry unavailable").ThrowAsJavaScriptException();
    return env.Undefined();
  }
  int count = 0;
  auto* argv = value[0] ? CommandLineToArgvW(value.data(), &count) : nullptr;
  const auto result = Napi::Object::New(env);
  const auto args = Napi::Array::New(env);
  const auto toString = [&](const wchar_t* text) {
    return Napi::String::New(env, reinterpret_cast<const char16_t*>(text), lstrlenW(text));
  };
  result.Set("path", toString(argv && count > 0 ? argv[0] : L""));
  for (int index = 1; index < count; ++index) args.Set(index - 1, toString(argv[index]));
  result.Set("args", args);
  if (argv) LocalFree(argv);
  return result;
}

enum class EventKind { Clipboard, QuickPaste, Capture };
enum Shortcut : unsigned { WinV = 1, PrintScreen = 2 };
struct KeyPress {
  bool down = false;
  bool consumed = false;
};
struct KeyState {
  KeyPress hardware;
  KeyPress injected;

  bool consumed() const { return hardware.consumed || injected.consumed; }
};
struct ShortcutEpochs {
  std::atomic<uint64_t> winV{0};
  std::atomic<uint64_t> printScreen{0};

  std::atomic<uint64_t>& forShortcut(Shortcut shortcut) {
    return shortcut == WinV ? winV : printScreen;
  }
};
struct Event {
  EventKind kind;
  DWORD sequence;
  std::shared_ptr<ShortcutEpochs> epochs;
  uint64_t epoch;
  HWND foreground;
};

struct Listener {
  Napi::ThreadSafeFunction callback;
  Napi::ThreadSafeFunction hotkeyCallback;
  std::thread worker;
  HWND window = nullptr;
  DWORD threadId = 0;
  HHOOK hook = nullptr;
  std::atomic<unsigned> requestedShortcuts{0};
  std::atomic<unsigned> shortcuts{0};
  std::shared_ptr<ShortcutEpochs> epochs = std::make_shared<ShortcutEpochs>();
  KeyState v;
  KeyState snapshot;
  std::atomic_bool heldReplacedV{false};
  std::atomic<HWND> target{nullptr};
  std::atomic<DWORD> targetPid{0};
  std::atomic<DWORD> targetThread{0};
  std::atomic<HWND> targetFocus{nullptr};
};

thread_local Listener* current = nullptr;

bool emit(Listener& state, EventKind kind, DWORD sequence = 0, uint64_t epoch = 0) {
  const bool hotkey = kind != EventKind::Clipboard;
  auto* event = new (std::nothrow) Event{kind, sequence, hotkey ? state.epochs : nullptr, epoch,
      kind == EventKind::QuickPaste ? GetForegroundWindow() : nullptr};
  if (event == nullptr) return false;
  auto& queue = hotkey ? state.hotkeyCallback : state.callback;
  const auto status = queue.NonBlockingCall(event,
      [](Napi::Env env, Napi::Function callback, Event* payload) {
        const std::unique_ptr<Event> owned(payload);
        const auto& event = *owned;
        if (event.epochs && event.epoch != event.epochs->forShortcut(
            event.kind == EventKind::QuickPaste ? WinV : PrintScreen).load()) return;
        if (env != nullptr && callback != nullptr) {
          const char* name = "clipboard";
          if (event.kind == EventKind::QuickPaste) name = "quick-paste";
          if (event.kind == EventKind::Capture) name = "capture";
          callback.Call({
              Napi::String::New(env, name),
              Napi::Number::New(env, event.sequence),
              Napi::Boolean::New(env, event.foreground && event.foreground == GetForegroundWindow())});
        }
      });
  if (status != napi_ok) delete event;
  return status == napi_ok;
}

bool held(int key) {
  return (GetAsyncKeyState(key) & 0x8000) != 0;
}

bool pasteModifiersHeld(const Listener* state) {
  return held(VK_CONTROL) || held(VK_SHIFT) || held(VK_MENU) ||
      held(VK_LWIN) || held(VK_RWIN) || held('V') || (state && state->heldReplacedV.load());
}

bool ownsClipboard(DWORD sequence) {
  DWORD pid = 0;
  GetWindowThreadProcessId(GetClipboardOwner(), &pid);
  return pid == GetCurrentProcessId() && sequence == GetClipboardSequenceNumber();
}

void rememberTarget(Listener& state) {
  state.target.store(nullptr);
  const HWND window = GetForegroundWindow();
  DWORD pid = 0;
  const DWORD thread = GetWindowThreadProcessId(window, &pid);
  if (!thread || !pid || pid == GetCurrentProcessId() || window == GetShellWindow() ||
      window == GetDesktopWindow() || !IsWindowVisible(window) || IsIconic(window)) return;
  GUITHREADINFO gui{sizeof(GUITHREADINFO)};
  if (!GetGUIThreadInfo(thread, &gui) || gui.hwndActive != window || !gui.hwndFocus ||
      (gui.hwndFocus != window && !IsChild(window, gui.hwndFocus)) ||
      (gui.flags & (GUI_INMENUMODE | GUI_INMOVESIZE | GUI_POPUPMENUMODE | GUI_SYSTEMMENUMODE))) return;
  state.targetPid.store(pid);
  state.targetThread.store(thread);
  state.targetFocus.store(gui.hwndFocus);
  state.target.store(window);
}

bool pasteTargetReady(const Listener& state, HWND target, DWORD sequence) {
  DWORD pid = 0;
  const DWORD thread = GetWindowThreadProcessId(target, &pid);
  GUITHREADINFO gui{sizeof(GUITHREADINFO)};
  return pid && pid == state.targetPid.load() && thread == state.targetThread.load() &&
      !IsIconic(target) && GetGUIThreadInfo(thread, &gui) && gui.hwndActive == target &&
      gui.hwndFocus == state.targetFocus.load() &&
      !(gui.flags & (GUI_INMENUMODE | GUI_INMOVESIZE | GUI_POPUPMENUMODE | GUI_SYSTEMMENUMODE)) &&
      !pasteModifiersHeld(&state) && GetForegroundWindow() == target && ownsClipboard(sequence);
}

bool consumeShortcut(Listener& state, const KBDLLHOOKSTRUCT& key, WPARAM message) {
  const bool snapshot = key.vkCode == VK_SNAPSHOT;
  const bool injected = (key.flags & LLKHF_INJECTED) != 0;
  if ((!snapshot && key.vkCode != 'V') || (key.flags & LLKHF_LOWER_IL_INJECTED) ||
      (injected && key.dwExtraInfo == kPasteInput)) return false;
  auto& tracked = snapshot ? state.snapshot : state.v;
  auto& press = injected ? tracked.injected : tracked.hardware;
  const auto shortcut = snapshot ? PrintScreen : WinV;
  const auto queue = [&] {
    const auto epoch = state.epochs->forShortcut(shortcut).load();
    if (!(state.shortcuts.load() & shortcut)) return false;
    const bool win = held(VK_LWIN) || held(VK_RWIN);
    if ((snapshot ? win : !win) || (key.flags & LLKHF_ALTDOWN) ||
        held(VK_CONTROL) || held(VK_SHIFT) || held(VK_MENU)) return false;
    return emit(state, snapshot ? EventKind::Capture : EventKind::QuickPaste, 0, epoch);
  };
  if (message == WM_KEYUP || message == WM_SYSKEYUP) {
    // Some drivers report Print Screen as a release only.
    const bool consume = press.consumed || (snapshot && !press.down && queue());
    press = {};
    if (!snapshot) state.heldReplacedV.store(tracked.consumed());
    if (consume && !state.shortcuts.load()) PostMessageW(state.window, kSetHook, 0, 0);
    return consume;
  }
  if (message != WM_KEYDOWN && message != WM_SYSKEYDOWN) return false;
  if (press.down) return press.consumed;
  press.down = true;
  if (!queue()) return false;
  press.consumed = true;
  if (!snapshot) {
    state.heldReplacedV.store(true);
    INPUT mask[2]{};
    mask[0].type = mask[1].type = INPUT_KEYBOARD;
    mask[0].ki.wVk = mask[1].ki.wVk = kMenuMaskKey;
    mask[1].ki.dwFlags = KEYEVENTF_KEYUP;
    if (SendInput(ARRAYSIZE(mask), mask, sizeof(INPUT)) == 1) SendInput(1, &mask[1], sizeof(INPUT));
  }
  return true;
}

LRESULT CALLBACK keyboard(int code, WPARAM message, LPARAM param) {
  if (code == HC_ACTION && current != nullptr &&
      consumeShortcut(*current, *reinterpret_cast<const KBDLLHOOKSTRUCT*>(param), message)) return 1;
  return CallNextHookEx(nullptr, code, message, param);
}

LRESULT CALLBACK listenerProc(HWND window, UINT message, WPARAM flag, LPARAM param) {
  if (current == nullptr) return DefWindowProcW(window, message, flag, param);
  if (message == WM_CLIPBOARDUPDATE) {
    emit(*current, EventKind::Clipboard, GetClipboardSequenceNumber());
    return 0;
  }
  if (message == kSetHook || message == kResetKeyboard) {
    if (message == kResetKeyboard) {
      current->v = {};
      current->snapshot = {};
      current->heldReplacedV.store(false);
    }
    const bool required = current->requestedShortcuts.load() != 0;
    if (required && current->hook == nullptr) {
      HMODULE module = nullptr;
      if (GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS |
                            GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
                            reinterpret_cast<LPCWSTR>(&keyboard), &module)) {
        current->hook = SetWindowsHookExW(WH_KEYBOARD_LL, keyboard, module, 0);
        current->v.hardware.down = held('V');
        current->snapshot.hardware.down = held(VK_SNAPSHOT);
      }
    } else if (!required && current->hook != nullptr && !current->v.consumed() && !current->snapshot.consumed()) {
      if (!UnhookWindowsHookEx(current->hook) && GetLastError() != ERROR_INVALID_HOOK_HANDLE) return 0;
      current->hook = nullptr;
      current->v = {};
      current->snapshot = {};
    }
    return !required || current->hook != nullptr;
  }
  if (message == kStop) {
    PostQuitMessage(0);
    return 0;
  }
  return DefWindowProcW(window, message, flag, param);
}

void run(Listener* state, std::promise<bool> ready) {
  current = state;
  state->threadId = GetCurrentThreadId();
  HINSTANCE instance = GetModuleHandleW(nullptr);
  WNDCLASSW cls{};
  cls.lpfnWndProc = listenerProc;
  cls.hInstance = instance;
  cls.lpszClassName = kWindowClass;

  const ATOM registered = RegisterClassW(&cls);
  if (registered) {
    state->window = CreateWindowExW(WS_EX_TOOLWINDOW, kWindowClass, L"", WS_POPUP,
        0, 0, 0, 0, nullptr, nullptr, instance, nullptr);
  }
  const bool listening = state->window && AddClipboardFormatListener(state->window);
  ready.set_value(listening);
  if (listening) {
    MSG message;
    while (GetMessageW(&message, nullptr, 0, 0) > 0) {
      TranslateMessage(&message);
      DispatchMessageW(&message);
    }
    RemoveClipboardFormatListener(state->window);
  }
  if (state->hook) UnhookWindowsHookEx(state->hook);
  if (state->window) DestroyWindow(state->window);
  if (registered) UnregisterClassW(kWindowClass, instance);
  state->callback.Release();
  state->hotkeyCallback.Release();
  current = nullptr;
}

struct Bridge {
  Listener* state = nullptr;

  void stop() {
    if (!state) return;
    state->shortcuts.store(0);
    state->epochs->winV.fetch_add(1);
    state->epochs->printScreen.fetch_add(1);
    state->requestedShortcuts.store(0);
    if (!PostMessageW(state->window, kStop, 0, 0)) {
      PostThreadMessageW(state->threadId, WM_QUIT, 0, 0);
    }
    state->worker.join();
    delete state;
    state = nullptr;
  }

  bool setShortcut(Shortcut shortcut, bool enabled) {
    if (!state) return false;
    const auto remaining = ~static_cast<unsigned>(shortcut);
    if (enabled) state->requestedShortcuts.fetch_or(shortcut);
    else {
      state->shortcuts.fetch_and(remaining);
      state->epochs->forShortcut(shortcut).fetch_add(1);
      state->requestedShortcuts.fetch_and(remaining);
    }
    DWORD_PTR result = 0;
    const bool sent = SendMessageTimeoutW(state->window, kSetHook, 0, 0, SMTO_ABORTIFHUNG | SMTO_BLOCK, 250, &result);
    if (enabled && sent && result) state->shortcuts.fetch_or(shortcut);
    else if (enabled) state->requestedShortcuts.fetch_and(remaining);
    return sent && result;
  }

  void resetShortcutInput() {
    DWORD_PTR ignored = 0;
    if (state) SendMessageTimeoutW(state->window, kResetKeyboard, 0, 0, SMTO_ABORTIFHUNG | SMTO_BLOCK, 250, &ignored);
  }
};

Napi::Object initialize(Napi::Env env, Napi::Object exports) {
  auto* bridge = new Bridge();
  const auto status = napi_add_env_cleanup_hook(env, [](void* data) {
    auto* bridge = static_cast<Bridge*>(data);
    bridge->stop();
    delete bridge;
  }, bridge);
  if (status != napi_ok) {
    delete bridge;
    Napi::Error::New(env, "Native cleanup registration failed").ThrowAsJavaScriptException();
    return exports;
  }

  exports.Set("start", Napi::Function::New(env, [bridge](const Napi::CallbackInfo& info) {
    const auto env = info.Env();
    if (info.Length() != 1 || !info[0].IsFunction()) {
      Napi::TypeError::New(env, "Expected an event callback").ThrowAsJavaScriptException();
      return env.Undefined();
    }
    if (bridge->state) return Napi::Value(Napi::Boolean::New(env, false));
    auto* state = new Listener();
    state->callback = Napi::ThreadSafeFunction::New(env, info[0].As<Napi::Function>(),
        "TAKWED clipboard events", 64, 1);
    state->callback.Unref(env);
    state->hotkeyCallback = Napi::ThreadSafeFunction::New(env, info[0].As<Napi::Function>(),
        "TAKWED shortcut events", 8, 1);
    state->hotkeyCallback.Unref(env);
    std::promise<bool> ready;
    auto result = ready.get_future();
    state->worker = std::thread(run, state, std::move(ready));
    if (!result.get()) {
      state->worker.join();
      delete state;
      return Napi::Value(Napi::Boolean::New(env, false));
    }
    bridge->state = state;
    return Napi::Value(Napi::Boolean::New(env, true));
  }));

  exports.Set("stop", Napi::Function::New(env, [bridge](const Napi::CallbackInfo&) { bridge->stop(); }));
  exports.Set("sequence", Napi::Function::New(env, [](const Napi::CallbackInfo& info) {
    return Napi::Number::New(info.Env(), GetClipboardSequenceNumber());
  }));
  exports.Set("clipboardHasFiles", Napi::Function::New(env, [](const Napi::CallbackInfo& info) {
    const auto descriptor = RegisterClipboardFormatW(L"FileGroupDescriptorW");
    const auto descriptorAnsi = RegisterClipboardFormatW(L"FileGroupDescriptor");
    return Napi::Boolean::New(info.Env(), IsClipboardFormatAvailable(CF_HDROP) ||
        (descriptor && IsClipboardFormatAvailable(descriptor)) ||
        (descriptorAnsi && IsClipboardFormatAvailable(descriptorAnsi)));
  }));
  exports.Set("clipboardOwner", Napi::Function::New(env, [](const Napi::CallbackInfo& info) {
    DWORD pid = 0;
    HWND owner = GetClipboardOwner();
    if (!owner) owner = GetForegroundWindow();
    GetWindowThreadProcessId(owner, &pid);
    HANDLE process = pid ? OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid) : nullptr;
    if (!process) return info.Env().Null().As<Napi::Value>();
    wchar_t imagePath[32768];
    DWORD length = ARRAYSIZE(imagePath);
    const bool found = QueryFullProcessImageNameW(process, 0, imagePath, &length);
    CloseHandle(process);
    if (!found || !length) return info.Env().Null().As<Napi::Value>();
    const wchar_t* name = imagePath + length;
    while (name > imagePath && name[-1] != L'\\') --name;
    return Napi::Value(Napi::String::New(info.Env(), reinterpret_cast<const char16_t*>(name),
        static_cast<size_t>(imagePath + length - name)));
  }));
  const auto registerShortcut = [&](const char* name, Shortcut shortcut) {
    exports.Set(name, Napi::Function::New(env, [bridge, shortcut](const Napi::CallbackInfo& info) {
      if (info.Length() != 1 || !info[0].IsBoolean()) {
        Napi::TypeError::New(info.Env(), "Expected a boolean").ThrowAsJavaScriptException();
        return info.Env().Undefined();
      }
      return Napi::Value(Napi::Boolean::New(info.Env(), bridge->setShortcut(shortcut, info[0].As<Napi::Boolean>().Value())));
    }));
  };
  registerShortcut("setWinV", WinV);
  registerShortcut("setPrintScreen", PrintScreen);
  exports.Set("startupEntry", Napi::Function::New(env, startupEntry));
  exports.Set("resetShortcutInput", Napi::Function::New(env, [bridge](const Napi::CallbackInfo&) {
    bridge->resetShortcutInput();
  }));
  exports.Set("rememberForeground", Napi::Function::New(env, [bridge](const Napi::CallbackInfo& info) {
    if (!bridge->state) return Napi::Number::New(info.Env(), 0);
    rememberTarget(*bridge->state);
    return Napi::Number::New(info.Env(), bridge->state->target.load() ? bridge->state->targetPid.load() : 0);
  }));
  exports.Set("restoreForeground", Napi::Function::New(env, [bridge](const Napi::CallbackInfo& info) {
    bool restored = false;
    if (bridge->state) {
      HWND target = bridge->state->target.load();
      DWORD pid = 0;
      const DWORD thread = GetWindowThreadProcessId(target, &pid);
      if (pid && pid == bridge->state->targetPid.load() && thread == bridge->state->targetThread.load() &&
          IsWindowVisible(target) && !IsIconic(target)) {
        restored = GetForegroundWindow() == target || SetForegroundWindow(target);
      }
    }
    return Napi::Boolean::New(info.Env(), restored);
  }));
  exports.Set("pasteModifiersHeld", Napi::Function::New(env, [bridge](const Napi::CallbackInfo& info) {
    return Napi::Boolean::New(info.Env(), pasteModifiersHeld(bridge->state));
  }));
  exports.Set("ownsClipboard", Napi::Function::New(env, [](const Napi::CallbackInfo& info) {
    const bool owned = info.Length() == 1 && info[0].IsNumber() &&
        ownsClipboard(info[0].As<Napi::Number>().Uint32Value());
    return Napi::Boolean::New(info.Env(), owned);
  }));
  exports.Set("pasteTargetReady", Napi::Function::New(env, [bridge](const Napi::CallbackInfo& info) {
    const bool ready = bridge->state && info.Length() == 1 && info[0].IsNumber() &&
        pasteTargetReady(*bridge->state, bridge->state->target.load(), info[0].As<Napi::Number>().Uint32Value());
    return Napi::Boolean::New(info.Env(), ready);
  }));
  exports.Set("pasteForeground", Napi::Function::New(env, [bridge](const Napi::CallbackInfo& info) {
    bool pasted = false;
    if (bridge->state && info.Length() == 1 && info[0].IsNumber() &&
        info[0].As<Napi::Number>().Uint32Value() == GetClipboardSequenceNumber()) {
      HWND target = bridge->state->target.exchange(nullptr);
      if (pasteTargetReady(*bridge->state, target, info[0].As<Napi::Number>().Uint32Value())) {
        INPUT input[4]{};
        for (auto& item : input) {
          item.type = INPUT_KEYBOARD;
          item.ki.dwExtraInfo = kPasteInput;
        }
        input[0].ki.wVk = VK_LCONTROL;
        input[1].ki.wVk = 'V';
        input[2].ki.wVk = 'V';
        input[3].ki.wVk = VK_LCONTROL;
        input[2].ki.dwFlags = KEYEVENTF_KEYUP;
        input[3].ki.dwFlags = KEYEVENTF_KEYUP;
        const UINT sent = SendInput(4, input, sizeof(INPUT));
        if (sent && sent < 4) {
          const UINT releaseFrom = sent == 1 ? 3 : (sent == 2 ? 2 : 3);
          SendInput(4 - releaseFrom, input + releaseFrom, sizeof(INPUT));
        }
        // Two accepted events include Ctrl down and V down. Never invite a second paste then.
        pasted = sent >= 2;
      }
    }
    return Napi::Boolean::New(info.Env(), pasted);
  }));
  exports.Set("captureDisplay", Napi::Function::New(env, captureDisplay));
  exports.Set("showPasswordReveal", Napi::Function::New(env, showPasswordReveal));
  exports.Set("hidePasswordReveal", Napi::Function::New(env, hidePasswordReveal));
  exports.Set("registerInterfaceFonts", Napi::Function::New(env, registerInterfaceFonts));
  return exports;
}
}

NODE_API_MODULE(takwed_native, initialize)
