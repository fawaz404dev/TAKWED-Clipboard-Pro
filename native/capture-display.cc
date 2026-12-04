#include <napi.h>
#include <windows.h>

#include <cmath>
#include <memory>

namespace {
class DisplayCapture final : public Napi::AsyncWorker {
 public:
  DisplayCapture(Napi::Env env, RECT expected)
      : Napi::AsyncWorker(env), deferred_(Napi::Promise::Deferred::New(env)), expected_(expected) {}

  Napi::Promise Promise() const { return deferred_.Promise(); }

  void Execute() override {
    const auto previous = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    const bool copied = CopyMonitor();
    if (previous) SetThreadDpiAwarenessContext(previous);
    if (!copied) SetError("Display capture failed");
  }

  void OnOK() override {
    auto snapshot = Napi::Object::New(Env());
    snapshot.Set("x", bounds_.left);
    snapshot.Set("y", bounds_.top);
    snapshot.Set("width", width_);
    snapshot.Set("height", height_);
    snapshot.Set("pixels", Napi::Buffer<uint8_t>::NewOrCopy(
        Env(), pixels_.release(), static_cast<size_t>(width_) * height_ * 3,
        [](Napi::Env, uint8_t* pixels) { delete[] pixels; }));
    deferred_.Resolve(snapshot);
  }

  void OnError(const Napi::Error& error) override { deferred_.Reject(error.Value()); }

 private:
  bool CopyMonitor() {
    MONITORINFO monitor{sizeof(MONITORINFO)};
    if (!GetMonitorInfoW(MonitorFromRect(&expected_, MONITOR_DEFAULTTONULL), &monitor)) return false;
    bounds_ = monitor.rcMonitor;
    width_ = bounds_.right - bounds_.left;
    height_ = bounds_.bottom - bounds_.top;
    const int64_t count = static_cast<int64_t>(width_) * height_;
    if (width_ < 1 || height_ < 1 || width_ > 16384 || height_ > 16384 || count > 48000000) return false;

    const HDC desktop = GetDC(nullptr);
    if (!desktop) return false;
    const HDC destination = CreateCompatibleDC(desktop);
    BITMAPINFO bitmapInfo{};
    bitmapInfo.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
    bitmapInfo.bmiHeader.biWidth = width_;
    bitmapInfo.bmiHeader.biHeight = -height_;
    bitmapInfo.bmiHeader.biPlanes = 1;
    bitmapInfo.bmiHeader.biBitCount = 32;
    bitmapInfo.bmiHeader.biCompression = BI_RGB;
    void* bitmapPixels = nullptr;
    const HBITMAP bitmap = destination
        ? CreateDIBSection(destination, &bitmapInfo, DIB_RGB_COLORS, &bitmapPixels, nullptr, 0)
        : nullptr;
    const HGDIOBJ saved = bitmap ? SelectObject(destination, bitmap) : nullptr;
    const bool selected = saved && saved != HGDI_ERROR;
    if (selected && BitBlt(destination, 0, 0, width_, height_, desktop,
                          bounds_.left, bounds_.top, SRCCOPY | CAPTUREBLT) && GdiFlush()) {
      pixels_.reset(new (std::nothrow) uint8_t[static_cast<size_t>(count) * 3]);
      if (pixels_) {
        const auto* source = static_cast<const uint8_t*>(bitmapPixels);
        for (size_t index = 0; index < static_cast<size_t>(count); ++index) {
          pixels_[index * 3] = source[index * 4 + 2];
          pixels_[index * 3 + 1] = source[index * 4 + 1];
          pixels_[index * 3 + 2] = source[index * 4];
        }
      }
    }
    if (selected) SelectObject(destination, saved);
    if (bitmap) DeleteObject(bitmap);
    if (destination) DeleteDC(destination);
    ReleaseDC(nullptr, desktop);
    return pixels_ != nullptr;
  }

  Napi::Promise::Deferred deferred_;
  RECT expected_;
  RECT bounds_{};
  int width_ = 0;
  int height_ = 0;
  std::unique_ptr<uint8_t[]> pixels_;
};
}

Napi::Value captureDisplay(const Napi::CallbackInfo& info) {
  int values[4]{};
  bool valid = info.Length() == 4;
  for (size_t index = 0; valid && index < 4; ++index) {
    const double value = info[index].IsNumber() ? info[index].As<Napi::Number>().DoubleValue() : NAN;
    valid = std::isfinite(value) && std::trunc(value) == value && std::abs(value) <= 1000000;
    if (valid) values[index] = static_cast<int>(value);
  }
  if (!valid || values[2] < 1 || values[3] < 1) {
    Napi::TypeError::New(info.Env(), "Invalid display bounds").ThrowAsJavaScriptException();
    return info.Env().Undefined();
  }
  const RECT rect{values[0], values[1], values[0] + values[2], values[1] + values[3]};
  auto* worker = new DisplayCapture(info.Env(), rect);
  auto promise = worker->Promise();
  worker->Queue();
  return promise;
}
