#!/bin/bash
# Packages the app from an unsigned .xcarchive into an .ipa. Runs on macOS.
# Usage: package-ipa.sh <archive> <output.ipa>
#
# No Apple certificate is used. The app gets an ad-hoc signature that only carries
# entitlements: the vault lives in the Keychain, which needs an application identifier
# when the IPA is installed with TrollStore. SideStore, AltStore and Sideloadly replace
# this signature with your own.
set -euo pipefail
ARCHIVE="$1"
OUTPUT="$2"
# Keep this value: a different prefix would lock existing installs out of their vault.
TEAM="${TEAM_PREFIX:-JAYZ000001}"

WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
mkdir "$WORK/Payload"
cp -R "$ARCHIVE"/Products/Applications/*.app "$WORK/Payload/"
APP=$(ls -d "$WORK"/Payload/*.app)

# A Release build has to embed the JavaScript bundle, or the app opens to an error.
test -s "$APP/main.jsbundle"

BUNDLE_ID=$(/usr/libexec/PlistBuddy -c "Print :CFBundleIdentifier" "$APP/Info.plist")
cat > "$WORK/app.entitlements" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>application-identifier</key>
  <string>${TEAM}.${BUNDLE_ID}</string>
  <key>com.apple.developer.team-identifier</key>
  <string>${TEAM}</string>
  <key>keychain-access-groups</key>
  <array>
    <string>${TEAM}.${BUNDLE_ID}</string>
  </array>
</dict>
</plist>
PLIST
plutil -lint "$WORK/app.entitlements"

# Nested code first, then the app.
if [ -d "$APP/Frameworks" ]; then
  find "$APP/Frameworks" -maxdepth 1 \( -name '*.framework' -o -name '*.dylib' \) \
    -exec codesign --force --sign - {} \;
fi
codesign --force --sign - --entitlements "$WORK/app.entitlements" "$APP"
codesign --verify --deep --strict "$APP"

(cd "$WORK" && zip -qry app.ipa Payload)
mkdir -p "$(dirname "$OUTPUT")"
mv "$WORK/app.ipa" "$OUTPUT"

echo "Bundle ID:   $BUNDLE_ID"
echo "Version:     $(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$APP/Info.plist")"
echo "Minimum iOS: $(/usr/libexec/PlistBuddy -c "Print :MinimumOSVersion" "$APP/Info.plist")"
echo "Face ID:     $(/usr/libexec/PlistBuddy -c "Print :NSFaceIDUsageDescription" "$APP/Info.plist")"
ls -lh "$OUTPUT"
