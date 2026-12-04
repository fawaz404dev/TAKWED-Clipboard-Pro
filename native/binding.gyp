{
  "targets": [
    {
      "target_name": "takwed_native",
      "sources": ["windows.cc", "capture-display.cc", "password-reveal.cc"],
      "include_dirs": ["<!@(node -p \"require('node-addon-api').include\")"],
      "defines": ["NAPI_DISABLE_CPP_EXCEPTIONS", "UNICODE", "_UNICODE", "NOMINMAX"],
      "libraries": ["user32.lib", "gdi32.lib", "comctl32.lib", "dwmapi.lib", "advapi32.lib", "shell32.lib"],
      "msvs_settings": {
        "VCCLCompilerTool": { "WarningLevel": 4 }
      }
    }
  ]
}
