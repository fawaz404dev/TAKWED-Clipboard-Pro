#include <napi.h>
#include <windows.h>
#include <commctrl.h>
#include <dwmapi.h>

#include <algorithm>
#include <cmath>
#include <cstring>
#include <memory>
#include <string>

namespace {
constexpr wchar_t kRevealClass[] = L"TakwedPasswordReveal";
constexpr int kHideButton = 101;
constexpr UINT_PTR kDeadlineTimer = 1;
constexpr DWORD kStyle = WS_POPUP | WS_CAPTION | WS_SYSMENU | WS_CLIPCHILDREN;
constexpr DWORD kExStyle = WS_EX_DLGMODALFRAME;

struct Palette {
  COLORREF surface, field, border, ink, muted, accent, button, hover, buttonText, chip;
};

Palette colors(bool dark) {
  HIGHCONTRASTW contrast{sizeof(contrast)};
  if (SystemParametersInfoW(SPI_GETHIGHCONTRAST, sizeof(contrast), &contrast, 0) &&
      (contrast.dwFlags & HCF_HIGHCONTRASTON)) {
    return {GetSysColor(COLOR_WINDOW), GetSysColor(COLOR_WINDOW), GetSysColor(COLOR_WINDOWTEXT),
        GetSysColor(COLOR_WINDOWTEXT), GetSysColor(COLOR_WINDOWTEXT), GetSysColor(COLOR_HIGHLIGHT),
        GetSysColor(COLOR_HIGHLIGHT), GetSysColor(COLOR_HIGHLIGHT), GetSysColor(COLOR_HIGHLIGHTTEXT),
        GetSysColor(COLOR_WINDOW)};
  }
  return dark ? Palette{RGB(12,29,52),RGB(7,20,38),RGB(40,65,95),RGB(244,248,255),RGB(167,184,206),
      RGB(110,179,255),RGB(20,101,206),RGB(15,82,173),RGB(255,255,255),RGB(18,59,104)}
    : Palette{RGB(255,255,255),RGB(242,247,254),RGB(204,218,235),RGB(10,26,51),RGB(83,103,129),
      RGB(8,102,214),RGB(8,102,214),RGB(8,79,174),RGB(255,255,255),RGB(220,236,255)};
}

struct Reveal {
  HWND window{}, owner{}, fieldLabel{}, field{}, button{};
  HFONT heading{}, regular{}, secretFont{};
  HBRUSH surfaceBrush{}, fieldBrush{};
  Napi::ThreadSafeFunction onClose;
  Palette palette{};
  std::wstring title, notice, label, hide, remaining, secondsUnit, secret;
  ULONGLONG deadline{};
  UINT dpi{96};
  bool rtl{}, dark{}, restoreOwner{}, started{};

  int px(int logical) const { return MulDiv(logical, dpi, 96); }
  void clearSecret() {
    if (!secret.empty()) SecureZeroMemory(secret.data(), secret.size() * sizeof(wchar_t));
    secret.clear();
  }
  ~Reveal() {
    clearSecret();
    for (auto font : {heading, regular, secretFont}) if (font) DeleteObject(font);
    if (surfaceBrush) DeleteObject(surfaceBrush);
    if (fieldBrush) DeleteObject(fieldBrush);
  }
};

thread_local Reveal* current = nullptr;

void fill(HDC dc, const RECT& box, COLORREF color) {
  const HBRUSH brush = CreateSolidBrush(color);
  if (brush) {
    FillRect(dc, &box, brush);
    DeleteObject(brush);
  }
}

void rounded(HDC dc, const RECT& box, int radius, COLORREF edge, COLORREF background) {
  const HPEN pen = CreatePen(PS_SOLID, 1, edge);
  const HBRUSH brush = CreateSolidBrush(background);
  const auto oldPen = SelectObject(dc, pen);
  const auto oldBrush = SelectObject(dc, brush);
  RoundRect(dc, box.left, box.top, box.right, box.bottom, radius, radius);
  SelectObject(dc, oldBrush);
  SelectObject(dc, oldPen);
  DeleteObject(brush);
  DeleteObject(pen);
}

void text(Reveal& view, HDC dc, const std::wstring& value, RECT box, HFONT font, COLORREF color, UINT flags = 0) {
  const auto old = SelectObject(dc, font);
  SetBkMode(dc, TRANSPARENT);
  SetTextColor(dc, color);
  if (view.rtl && !(flags & DT_CENTER)) flags |= DT_RIGHT | DT_RTLREADING;
  DrawTextW(dc, value.c_str(), static_cast<int>(value.size()), &box, flags | DT_NOPREFIX);
  SelectObject(dc, old);
}

void updateFonts(Reveal& view) {
  const auto make = [&view](int size, int weight) {
    return CreateFontW(-view.px(size), 0, 0, 0, weight, FALSE, FALSE, FALSE, DEFAULT_CHARSET,
        OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, CLEARTYPE_QUALITY, DEFAULT_PITCH, L"thmanyah sans");
  };
  for (auto font : {view.heading, view.regular, view.secretFont}) if (font) DeleteObject(font);
  view.heading = make(21, FW_BOLD);
  view.regular = make(14, FW_NORMAL);
  view.secretFont = make(16, FW_NORMAL);
  SendMessageW(view.fieldLabel, WM_SETFONT, reinterpret_cast<WPARAM>(view.regular), TRUE);
  SendMessageW(view.field, WM_SETFONT, reinterpret_cast<WPARAM>(view.secretFont), TRUE);
  SendMessageW(view.field, EM_SETMARGINS, EC_LEFTMARGIN | EC_RIGHTMARGIN, MAKELPARAM(view.px(4), view.px(4)));
}

void layout(Reveal& view) {
  RECT box{};
  GetClientRect(view.window, &box);
  const int inset = view.px(20);
  const int buttonWidth = view.px(156);
  const int footer = box.bottom-view.px(54);
  MoveWindow(view.fieldLabel,inset,view.px(83),box.right-2*inset,view.px(22),TRUE);
  MoveWindow(view.field, inset+view.px(6), view.px(113),
      std::max(1, static_cast<int>(box.right)-2*(inset+view.px(6))), std::max(1, footer-view.px(126)), TRUE);
  RECT editArea{};
  SendMessageW(view.field, EM_GETRECT, 0, reinterpret_cast<LPARAM>(&editArea));
  const HDC fieldDc = GetDC(view.field);
  if (fieldDc) {
    const auto previous = SelectObject(fieldDc, view.secretFont);
    TEXTMETRICW metrics{};
    if (GetTextMetricsW(fieldDc, &metrics)) {
      const auto lines = SendMessageW(view.field, EM_GETLINECOUNT, 0, 0);
      ShowScrollBar(view.field, SB_VERT, lines*metrics.tmHeight > editArea.bottom-editArea.top);
    }
    SelectObject(fieldDc, previous);
    ReleaseDC(view.field, fieldDc);
  }
  MoveWindow(view.button, view.rtl ? inset : box.right-inset-buttonWidth,
      footer+view.px(7), buttonWidth, view.px(34), TRUE);
}

void closeReveal(Reveal& view) {
  const HWND owner = view.owner;
  const bool restoreFocus = view.restoreOwner && GetForegroundWindow() == view.window;
  if (view.restoreOwner && IsWindow(view.owner)) {
    EnableWindow(view.owner, TRUE);
    view.restoreOwner = false;
  }
  if (view.field) SetWindowTextW(view.field, L"");
  DestroyWindow(view.window);
  if (restoreFocus && IsWindow(owner) && IsWindowVisible(owner)) SetActiveWindow(owner);
}

LRESULT CALLBACK controlProc(HWND window, UINT message, WPARAM wParam, LPARAM lParam, UINT_PTR, DWORD_PTR data) {
  auto& view = *reinterpret_cast<Reveal*>(data);
  if (window == view.field && (message == WM_COPY || message == WM_CUT || message == WM_CONTEXTMENU)) return 0;
  if (message == WM_KEYDOWN) {
    if (window == view.field && (GetKeyState(VK_CONTROL) & 0x8000) &&
        (wParam == 'C' || wParam == 'X' || wParam == VK_INSERT)) return 0;
    if (wParam == VK_ESCAPE || wParam == VK_RETURN) {
      PostMessageW(view.window, WM_CLOSE, 0, 0);
      return 0;
    }
    if (wParam == VK_TAB) {
      SetFocus(window == view.field ? view.button : view.field);
      return 0;
    }
  }
  if (message == WM_CHAR && (wParam == VK_TAB || wParam == VK_ESCAPE || wParam == VK_RETURN ||
      (window == view.field && (wParam == 3 || wParam == 24)))) return 0;
  return DefSubclassProc(window, message, wParam, lParam);
}

void paint(Reveal& view) {
  PAINTSTRUCT paintInfo{};
  const auto dc = BeginPaint(view.window, &paintInfo);
  RECT box{};
  GetClientRect(view.window, &box);
  const auto p = [&view](int value) { return view.px(value); };
  fill(dc, box, view.palette.surface);
  const int badge = view.rtl ? box.right-p(58) : p(20);
  rounded(dc, {badge,p(18),badge+p(38),p(56)}, p(10),view.palette.chip,view.palette.chip);
  const auto pen = CreatePen(PS_SOLID, p(2), view.palette.accent);
  const auto old = SelectObject(dc, pen);
  const POINT shield[] = {{badge+p(19),p(25)},{badge+p(27),p(29)},{badge+p(27),p(37)},
      {badge+p(24),p(44)},{badge+p(19),p(48)},{badge+p(14),p(44)},{badge+p(11),p(37)},
      {badge+p(11),p(29)},{badge+p(19),p(25)}};
  const POINT check[] = {{badge+p(15),p(36)},{badge+p(18),p(39)},{badge+p(23),p(33)}};
  Polyline(dc, shield, ARRAYSIZE(shield));
  Polyline(dc, check, ARRAYSIZE(check));
  SelectObject(dc, old);
  DeleteObject(pen);
  const int left = view.rtl ? p(20) : p(70);
  const int right = box.right-(view.rtl ? p(70) : p(20));
  text(view,dc,view.title,{left,p(16),right,p(43)},view.heading,view.palette.ink,DT_SINGLELINE|DT_END_ELLIPSIS);
  text(view,dc,view.notice,{left,p(45),right,p(80)},view.regular,view.palette.muted,DT_WORDBREAK);
  const int footer = box.bottom-p(54);
  rounded(dc,{p(20),p(106),box.right-p(20),footer-p(7)},p(10),view.palette.border,view.palette.field);
  const auto now=GetTickCount64();
  const auto seconds=(view.deadline>now ? view.deadline-now+999 : 0)/1000;
  const int x1 = view.rtl ? p(184) : p(20);
  const int x2 = view.rtl ? box.right-p(20) : box.right-p(184);
  const std::wstring timer = view.remaining + L"  " + std::to_wstring(seconds) + L" " + view.secondsUnit;
  text(view,dc,timer,{x1,footer+p(9),x2,footer+p(31)},view.regular,view.palette.muted,DT_SINGLELINE|DT_END_ELLIPSIS);
  EndPaint(view.window,&paintInfo);
}

LRESULT CALLBACK revealProc(HWND window, UINT message, WPARAM wParam, LPARAM lParam) {
  if (message == WM_NCCREATE) {
    auto* view = static_cast<Reveal*>(reinterpret_cast<CREATESTRUCTW*>(lParam)->lpCreateParams);
    SetWindowLongPtrW(window, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(view));
    view->window = window;
  }
  auto* view = reinterpret_cast<Reveal*>(GetWindowLongPtrW(window,GWLP_USERDATA));
  if (!view) return DefWindowProcW(window,message,wParam,lParam);
  switch (message) {
    case WM_PAINT: paint(*view); return 0;
    case WM_ERASEBKGND: return 1;
    case WM_SIZE:
      if (view->field && view->button) layout(*view);
      return 0;
    case WM_DPICHANGED: {
      view->dpi = HIWORD(wParam);
      const auto& suggested = *reinterpret_cast<RECT*>(lParam);
      updateFonts(*view);
      SetWindowPos(window,nullptr,suggested.left,suggested.top,suggested.right-suggested.left,
          suggested.bottom-suggested.top,SWP_NOZORDER|SWP_NOACTIVATE);
      InvalidateRect(window,nullptr,FALSE);
      return 0;
    }
    case WM_CTLCOLORSTATIC:
      if (reinterpret_cast<HWND>(lParam) == view->fieldLabel || reinterpret_cast<HWND>(lParam) == view->field) {
        const auto dc = reinterpret_cast<HDC>(wParam);
        const bool label = reinterpret_cast<HWND>(lParam) == view->fieldLabel;
        SetTextColor(dc,label ? view->palette.muted : view->palette.ink);
        SetBkColor(dc,label ? view->palette.surface : view->palette.field);
        return reinterpret_cast<LRESULT>(label ? view->surfaceBrush : view->fieldBrush);
      }
      break;
    case WM_DRAWITEM: {
      const auto& item = *reinterpret_cast<DRAWITEMSTRUCT*>(lParam);
      const auto background = (item.itemState & ODS_SELECTED) ? view->palette.hover : view->palette.button;
      fill(item.hDC,item.rcItem,view->palette.surface);
      rounded(item.hDC,item.rcItem,view->px(8),view->palette.accent,background);
      if (item.itemState & ODS_FOCUS) {
        auto ring=item.rcItem;
        InflateRect(&ring,-view->px(3),-view->px(3));
        rounded(item.hDC,ring,view->px(6),view->palette.buttonText,background);
      }
      text(*view,item.hDC,view->hide,item.rcItem,view->regular,view->palette.buttonText,DT_CENTER|DT_SINGLELINE|DT_VCENTER);
      return TRUE;
    }
    case WM_TIMER:
      if (GetTickCount64() >= view->deadline) closeReveal(*view);
      else {
        RECT footer{};
        GetClientRect(window,&footer);
        footer.top=footer.bottom-view->px(54);
        InvalidateRect(window,&footer,FALSE);
      }
      return 0;
    case WM_COMMAND:
      if (LOWORD(wParam) == kHideButton && HIWORD(wParam) == BN_CLICKED) closeReveal(*view);
      return 0;
    case WM_CLOSE:
      closeReveal(*view);
      return 0;
    case WM_NCDESTROY:
      SetWindowLongPtrW(window,GWLP_USERDATA,0);
      if (view->started) {
        if (current == view) current = nullptr;
        if (view->restoreOwner && IsWindow(view->owner)) EnableWindow(view->owner,TRUE);
        view->onClose.NonBlockingCall();
        view->onClose.Release();
        delete view;
      }
      break;
    default: break;
  }
  return DefWindowProcW(window,message,wParam,lParam);
}

bool registerRevealClass() {
  WNDCLASSEXW cls{sizeof(cls)};
  cls.lpfnWndProc = revealProc;
  cls.hInstance = GetModuleHandleW(nullptr);
  cls.hCursor = LoadCursorW(nullptr,IDC_ARROW);
  cls.lpszClassName = kRevealClass;
  return RegisterClassExW(&cls) != 0 || GetLastError() == ERROR_CLASS_ALREADY_EXISTS;
}

bool readText(Napi::Object settings, const char* key, std::wstring& output, size_t limit, bool sensitive = false) {
  const auto entry = settings.Get(key);
  if (!entry.IsString()) return false;
  auto raw = entry.As<Napi::String>().Utf16Value();
  const bool valid = !raw.empty() && raw.size() <= limit && raw.find(u'\0') == raw.npos;
  if (valid) output.assign(raw.begin(),raw.end());
  if (sensitive && !raw.empty()) SecureZeroMemory(raw.data(),raw.size()*sizeof(char16_t));
  return valid;
}
}

Napi::Value showPasswordReveal(const Napi::CallbackInfo& info) {
  const auto env = info.Env();
  const auto no = [&] { return Napi::Boolean::New(env,false); };
  if (info.Length() != 3 || !info[0].IsBuffer() || !info[1].IsObject() || !info[2].IsFunction()) return no();
  const auto input = info[0].As<Napi::Buffer<uint8_t>>();
  auto view = std::make_unique<Reveal>();
  if (input.Length() != sizeof(HWND)) return no();
  std::memcpy(&view->owner,input.Data(),sizeof(HWND));
  DWORD pid = 0;
  GetWindowThreadProcessId(view->owner,&pid);
  if (pid != GetCurrentProcessId() || !IsWindowVisible(view->owner) || IsIconic(view->owner) || current ||
      !registerRevealClass()) return no();
  const auto settings = info[1].As<Napi::Object>();
  const auto duration = settings.Get("durationMs");
  const auto rtl = settings.Get("rtl");
  const auto dark = settings.Get("dark");
  if (!duration.IsNumber() || !rtl.IsBoolean() || !dark.IsBoolean() ||
      !readText(settings,"title",view->title,128) || !readText(settings,"notice",view->notice,256) ||
      !readText(settings,"label",view->label,128) || !readText(settings,"hide",view->hide,128) ||
      !readText(settings,"remaining",view->remaining,128) || !readText(settings,"secondsUnit",view->secondsUnit,32) ||
      !readText(settings,"password",view->secret,8192,true)) return no();
  const double millis = duration.As<Napi::Number>().DoubleValue();
  if (!std::isfinite(millis) || millis < 1 || millis > 12000) return no();
  view->rtl = rtl.As<Napi::Boolean>().Value();
  view->dark = dark.As<Napi::Boolean>().Value();
  view->dpi = GetDpiForWindow(view->owner);
  view->palette = colors(view->dark);
  view->deadline = GetTickCount64()+static_cast<ULONGLONG>(millis);
  RECT parent{}, bounds{0,0,view->px(456),view->px(248)};
  GetWindowRect(view->owner,&parent);
  MONITORINFO monitor{sizeof(monitor)};
  if (!GetMonitorInfoW(MonitorFromWindow(view->owner,MONITOR_DEFAULTTONEAREST),&monitor)) return no();
  AdjustWindowRectExForDpi(&bounds,kStyle,FALSE,kExStyle,view->dpi);
  const auto& area = monitor.rcWork;
  const LONG width = std::min(bounds.right-bounds.left,area.right-area.left);
  const LONG height = std::min(bounds.bottom-bounds.top,area.bottom-area.top);
  const LONG x = std::clamp((parent.left+parent.right-width)/2,area.left,area.right-width);
  const LONG y = std::clamp((parent.top+parent.bottom-height)/2,area.top,area.bottom-height);
  const auto instance=GetModuleHandleW(nullptr);
  const HWND window = CreateWindowExW(kExStyle,kRevealClass,view->title.c_str(),kStyle,x,y,width,height,
      view->owner,nullptr,instance,view.get());
  if (!window) return no();
  const BOOL darkMode = view->dark;
  DwmSetWindowAttribute(window,DWMWA_USE_IMMERSIVE_DARK_MODE,&darkMode,sizeof(darkMode));
  DwmSetWindowAttribute(window,DWMWA_CAPTION_COLOR,&view->palette.surface,sizeof(COLORREF));
  DwmSetWindowAttribute(window,DWMWA_TEXT_COLOR,&view->palette.ink,sizeof(COLORREF));
  view->surfaceBrush = CreateSolidBrush(view->palette.surface);
  view->fieldBrush = CreateSolidBrush(view->palette.field);
  view->fieldLabel = CreateWindowExW(view->rtl ? WS_EX_RTLREADING : 0,L"STATIC",view->label.c_str(),
      WS_CHILD|WS_VISIBLE|SS_NOPREFIX|(view->rtl ? SS_RIGHT : SS_LEFT),0,0,1,1,window,nullptr,instance,nullptr);
  view->field = CreateWindowExW(0,L"EDIT",view->secret.c_str(),
      WS_CHILD|WS_VISIBLE|WS_TABSTOP|WS_VSCROLL|ES_MULTILINE|ES_READONLY|ES_AUTOVSCROLL,
      0,0,1,1,window,nullptr,instance,nullptr);
  view->clearSecret();
  view->button = CreateWindowExW(0,L"BUTTON",view->hide.c_str(),WS_CHILD|WS_VISIBLE|WS_TABSTOP|BS_OWNERDRAW,
      0,0,1,1,window,reinterpret_cast<HMENU>(static_cast<INT_PTR>(kHideButton)),instance,nullptr);
  if (!view->fieldLabel || !view->field || !view->button || !view->surfaceBrush || !view->fieldBrush ||
      !SetWindowSubclass(view->field,controlProc,1,reinterpret_cast<DWORD_PTR>(view.get())) ||
      !SetWindowSubclass(view->button,controlProc,1,reinterpret_cast<DWORD_PTR>(view.get())) ||
      !SetTimer(window,kDeadlineTimer,200,nullptr)) {
    closeReveal(*view);
    return no();
  }
  updateFonts(*view);
  layout(*view);
  view->onClose = Napi::ThreadSafeFunction::New(env,info[2].As<Napi::Function>(),"PasswordRevealClose",0,1);
  view->started = true;
  view->restoreOwner = IsWindowEnabled(view->owner);
  current = view.release();
  if (current->restoreOwner) EnableWindow(current->owner,FALSE);
  ShowWindow(window,SW_SHOW);
  if (current && current->window == window) SetFocus(current->button);
  return Napi::Boolean::New(env,true);
}

Napi::Value hidePasswordReveal(const Napi::CallbackInfo& info) {
  if (current) closeReveal(*current);
  return info.Env().Undefined();
}

Napi::Value registerInterfaceFonts(const Napi::CallbackInfo& info) {
  for (size_t index = 0; index < info.Length(); ++index) {
    if (!info[index].IsString()) continue;
    const auto value = info[index].As<Napi::String>().Utf16Value();
    const std::wstring file(value.begin(),value.end());
    AddFontResourceExW(file.c_str(),FR_PRIVATE,nullptr);
  }
  return info.Env().Undefined();
}
