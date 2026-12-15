#!/usr/bin/env bash
# Builds the Android app as a signed release bundle (.aab), the file Google
# Play takes for every track, internal testing included.
#
#   mise run android-release      (Java 21 comes from mise.toml)
#
# Signing uses the Play upload key, which is kept out of git. Gradle reads its
# place and passwords from a properties file: DD_UPLOAD_KEY_PROPERTIES, or
# ~/.dinner-decisions/play-upload/keystore.properties (see android/app/build.gradle
# and store/README.md). Without it this script stops rather than hand over a
# bundle Play would refuse.
#
# Each upload to Play needs a higher versionCode than the last one; it is set
# in android/app/build.gradle.
#
# Needs the Android SDK (platform 36, build-tools 36). It is looked for in
# ANDROID_HOME, then in the place Android Studio would put it.
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -z "${ANDROID_HOME:-}" ]; then
  for d in "${LOCALAPPDATA:-}/Android/Sdk" "$HOME/Library/Android/sdk" "$HOME/Android/Sdk"; do
    if [ -d "$d/platforms" ]; then export ANDROID_HOME="$d"; break; fi
  done
fi
if [ -z "${ANDROID_HOME:-}" ]; then
  echo "Android SDK not found: set ANDROID_HOME" >&2
  exit 1
fi

KEY_PROPS="${DD_UPLOAD_KEY_PROPERTIES:-$HOME/.dinner-decisions/play-upload/keystore.properties}"
if [ ! -f "$KEY_PROPS" ]; then
  echo "Upload key not found: $KEY_PROPS" >&2
  echo "A release bundle must be signed with the Play upload key; see store/README.md." >&2
  exit 1
fi

node scripts/build-app.mjs
npx cap sync android

cd android
if [ -n "${WINDIR:-}" ]; then
  cmd //c ".\gradlew.bat bundleRelease --console=plain"
else
  ./gradlew bundleRelease --console=plain
fi
cd ..

AAB=android/app/build/outputs/bundle/release/app-release.aab
# A bundle signed by Gradle carries the signature under META-INF; an unsigned
# one has none, and Play refuses it only after the upload. The listing is read
# whole first: piped straight into grep -q under pipefail, unzip is cut off
# once grep matches, and a large bundle (1.4) then reads as unsigned.
LISTING="$(unzip -l "$AAB")"
if ! grep -qE 'META-INF/.*\.(RSA|EC|DSA)$' <<<"$LISTING"; then
  echo "The bundle is not signed: $AAB" >&2
  exit 1
fi

mkdir -p build
OUT=build/DinnerDecisions-release.aab
cp "$AAB" "$OUT"
echo "Bundle: $(pwd)/$OUT"
