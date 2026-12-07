#!/usr/bin/env bash
# Builds dist/safari/Squish.app by hand, using only the Command Line Tools.
#
# Xcode's safari-web-extension-packager would normally generate this; without
# Xcode we assemble the same two pieces ourselves: a tiny host app and a
# Safari web extension appex that carries the extension/ folder in Resources.
set -euo pipefail

cd "$(dirname "$0")/.."

# The newest SDK in these Command Line Tools uses a .tbd format the bundled
# linker cannot read ("unknown architecture arm64e.x1-macos"), so prefer the
# newest SDK it does parse when one is installed.
SDK="$(xcrun --show-sdk-path)"
for candidate in /Library/Developer/CommandLineTools/SDKs/MacOSX15.4.sdk \
                 /Library/Developer/CommandLineTools/SDKs/MacOSX15.sdk; do
  if [ -d "$candidate" ]; then SDK="$candidate"; break; fi
done

OUT="dist/safari"
APP="$OUT/Squish.app"
APPEX="$APP/Contents/PlugIns/Squish Extension.appex"
VERSION="$(node -p "require('./extension/manifest.json').version")"

rm -rf "$OUT"
mkdir -p "$APP/Contents/MacOS" "$APPEX/Contents/MacOS" "$APPEX/Contents/Resources"

cp -R extension/. "$APPEX/Contents/Resources/"
find "$APPEX/Contents/Resources" -name '.DS_Store' -delete

cat > "$OUT/SafariWebExtensionHandler.m" <<'OBJC'
#import <Foundation/Foundation.h>
#import <SafariServices/SafariServices.h>

@interface SafariWebExtensionHandler : NSObject <NSExtensionRequestHandling>
@end

@implementation SafariWebExtensionHandler

- (void)beginRequestWithExtensionContext:(NSExtensionContext *)context {
    NSExtensionItem *item = context.inputItems.firstObject;
    id payload = item.userInfo[SFExtensionMessageKey] ?: @{};
    NSExtensionItem *response = [[NSExtensionItem alloc] init];
    response.userInfo = @{ SFExtensionMessageKey: @{ @"echo": payload } };
    [context completeRequestReturningItems:@[ response ] completionHandler:nil];
}

@end
OBJC

cat > "$OUT/host.m" <<'OBJC'
int main(int argc, const char *argv[]) {
    return 0;
}
OBJC

xcrun clang -isysroot "$SDK" -target "$(uname -m)-apple-macos14.0" \
  -o "$APP/Contents/MacOS/Squish" "$OUT/host.m"

xcrun clang -isysroot "$SDK" -target "$(uname -m)-apple-macos14.0" \
  -fobjc-arc -Wl,-e,_NSExtensionMain \
  -framework Foundation -framework SafariServices \
  -o "$APPEX/Contents/MacOS/Squish Extension" \
  "$OUT/SafariWebExtensionHandler.m"

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key><string>en</string>
  <key>CFBundleExecutable</key><string>Squish</string>
  <key>CFBundleIdentifier</key><string>com.snippetzlabs.squish</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>Squish</string>
  <key>CFBundleDisplayName</key><string>Squish</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>NSPrincipalClass</key><string>NSApplication</string>
</dict>
</plist>
PLIST

cat > "$APPEX/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key><string>en</string>
  <key>CFBundleExecutable</key><string>Squish Extension</string>
  <key>CFBundleIdentifier</key><string>com.snippetzlabs.squish.extension</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>Squish</string>
  <key>CFBundleDisplayName</key><string>Squish</string>
  <key>CFBundlePackageType</key><string>XPC!</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>NSExtension</key>
  <dict>
    <key>NSExtensionPointIdentifier</key><string>com.apple.Safari.web-extension</string>
    <key>NSExtensionPrincipalClass</key><string>SafariWebExtensionHandler</string>
  </dict>
</dict>
</plist>
PLIST

# PlugInKit refuses any Safari web extension whose process is not sandboxed
# ("plug-ins must be sandboxed" in its log), so both bundles carry the
# sandbox entitlement plus network access for the stats ping.
cat > "$OUT/appex.entitlements" <<'ENTS'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>com.apple.security.app-sandbox</key><true/>
  <key>com.apple.security.network.client</key><true/>
</dict>
</plist>
ENTS

cat > "$OUT/app.entitlements" <<'ENTS'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>com.apple.security.app-sandbox</key><true/>
</dict>
</plist>
ENTS

codesign --force --sign - --timestamp=none --entitlements "$OUT/appex.entitlements" "$APPEX"
codesign --force --sign - --timestamp=none --entitlements "$OUT/app.entitlements" "$APP"

# Install to /Applications and register only that copy: registering the build
# folder as well makes Safari list Squish twice.
DEST=/Applications/Squish.app
rm -rf "$DEST"
cp -R "$APP" "$DEST"

LSREGISTER=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister
"$LSREGISTER" -f "$DEST" || true
pluginkit -a "$DEST/Contents/PlugIns/Squish Extension.appex" || true

echo
echo "Installed $DEST"
pluginkit -m -p com.apple.Safari.web-extension | grep -i squish || echo "(not registered yet)"
