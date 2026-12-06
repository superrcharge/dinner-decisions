#!/usr/bin/env bash
# Builds the iPhone app for the App Store and uploads it to App Store Connect,
# where it appears under TestFlight a few minutes later (Mac only).
#
#   mise run ios-release              (archive, then upload)
#   bash scripts/ios-release.sh --no-upload   (archive and export an .ipa only)
#
# Signing is Xcode's automatic signing with the paid team, so Xcode must be
# signed in to the Apple account that owns the team (Xcode, Settings,
# Accounts). Nothing secret is stored in this repo. DD_APPLE_TEAM overrides
# the team.
#
# Each upload needs a higher build number than the last one for the same
# version: CURRENT_PROJECT_VERSION in ios/App/App.xcodeproj/project.pbxproj,
# or DD_BUILD_NUMBER=<n> for this run only.
#
# Written on Windows on Dec 5, 2026. First run on the Mac on Dec 6, 2026:
# archive, export and upload all worked unchanged (Xcode 27.2); see
# store/README.md, "On the MacBook".
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "$(uname)" != "Darwin" ]; then
  echo "iPhone builds need a Mac with Xcode." >&2
  exit 1
fi

TEAM="${DD_APPLE_TEAM:-WS7948G939}"
ARCHIVE=build/ios-release/DinnerDecisions.xcarchive
EXPORT=build/ios-release/export
OPTIONS=build/ios-release/ExportOptions.plist
DESTINATION=upload
if [ "${1:-}" = "--no-upload" ]; then DESTINATION=export; fi

node scripts/build-app.mjs
npx cap sync ios

rm -rf build/ios-release
mkdir -p build/ios-release

EXTRA=()
if [ -n "${DD_BUILD_NUMBER:-}" ]; then EXTRA+=("CURRENT_PROJECT_VERSION=$DD_BUILD_NUMBER"); fi

xcodebuild archive \
  -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination "generic/platform=iOS" \
  -archivePath "$ARCHIVE" \
  -allowProvisioningUpdates \
  DEVELOPMENT_TEAM="$TEAM" CODE_SIGN_STYLE=Automatic ${EXTRA[@]+"${EXTRA[@]}"}

cat > "$OPTIONS" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>method</key>
	<string>app-store-connect</string>
	<key>destination</key>
	<string>$DESTINATION</string>
	<key>teamID</key>
	<string>$TEAM</string>
	<key>signingStyle</key>
	<string>automatic</string>
	<key>manageAppVersionAndBuildNumber</key>
	<false/>
</dict>
</plist>
PLIST

xcodebuild -exportArchive \
  -archivePath "$ARCHIVE" \
  -exportOptionsPlist "$OPTIONS" \
  -exportPath "$EXPORT" \
  -allowProvisioningUpdates

if [ "$DESTINATION" = "upload" ]; then
  echo "Uploaded. The build shows in App Store Connect, TestFlight, once Apple has processed it."
else
  echo "Exported: $(pwd)/$EXPORT"
fi
