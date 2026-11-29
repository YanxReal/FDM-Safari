#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TEAM="${DEVELOPMENT_TEAM:-36ZZP8X3F5}"
BUILD_DIR="$ROOT/Build"
DIST_DIR="$ROOT/Dist"
APP_NAME="FDM Safari"

cd "$ROOT"
./Scripts/build_web_extension.sh

rm -rf "$BUILD_DIR"
mkdir -p "$DIST_DIR"

xcodebuild \
  -project "$ROOT/FDM Safari.xcodeproj" \
  -scheme "FDM Safari" \
  -configuration Release \
  -derivedDataPath "$BUILD_DIR" \
  CODE_SIGN_STYLE=Automatic \
  DEVELOPMENT_TEAM="$TEAM" \
  -allowProvisioningUpdates \
  build

APP="$BUILD_DIR/Build/Products/Release/$APP_NAME.app"
rm -rf "$DIST_DIR/$APP_NAME.app"
ditto "$APP" "$DIST_DIR/$APP_NAME.app"

# Do not leave a second copy of the app extension registered with PlugInKit.
pluginkit -r "$APP/Contents/PlugIns/FDM Safari Extension.appex" 2>/dev/null || true

codesign --verify --deep --strict --verbose=2 "$DIST_DIR/$APP_NAME.app"
rm -f "$DIST_DIR/FDM-Safari-3.3.15-macOS.zip"
COPYFILE_DISABLE=1 ditto -c -k --norsrc --keepParent "$DIST_DIR/$APP_NAME.app" "$DIST_DIR/FDM-Safari-3.3.15-macOS.zip"

echo
echo "Built: $DIST_DIR/$APP_NAME.app"
echo "Zip:   $DIST_DIR/FDM-Safari-3.3.15-macOS.zip"
echo
echo "Install with:"
echo "  ditto \"$DIST_DIR/$APP_NAME.app\" \"/Applications/$APP_NAME.app\""
echo "  open \"/Applications/$APP_NAME.app\""
