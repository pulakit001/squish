#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v xcrun >/dev/null 2>&1; then
  echo "Needs Xcode: install it from the App Store, then run this again." >&2
  exit 1
fi

# The tool was renamed to safari-web-extension-packager; newer Xcode ships both
# names, older Xcode only the converter.
PACKAGER=safari-web-extension-packager
if ! xcrun --find "$PACKAGER" >/dev/null 2>&1; then
  PACKAGER=safari-web-extension-converter
fi

if ! xcrun --find "$PACKAGER" >/dev/null 2>&1; then
  echo "Xcode's Safari web extension packager is missing. Install the full Xcode" >&2
  echo "from the App Store, point the toolchain at it with" >&2
  echo "  sudo xcode-select -s /Applications/Xcode.app" >&2
  echo "then run this script again." >&2
  exit 1
fi

mkdir -p dist/safari

# Safari can't load an unpacked extension, so Xcode wraps the same folder in a
# tiny host app. Open the generated project and press Run to install it.
xcrun "$PACKAGER" extension \
  --app-name Squish \
  --bundle-identifier com.snippetzlabs.squish \
  --project-location dist/safari \
  --macos-only \
  --no-open \
  --force

echo
echo "Built dist/safari — open the generated .xcodeproj and press Run."
echo "Then in Safari: Settings > Developer > Allow unsigned extensions, and"
echo "Settings > Extensions > enable Squish. The unsigned setting resets when"
echo "Safari quits, so tick it again after each restart."
