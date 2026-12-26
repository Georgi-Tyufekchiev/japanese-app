#!/bin/bash
# Replay the Expo Release bundle phase on a fresh copy of the native app.
set -eo pipefail
app="${1:?expected a path to the native .app}"
test -d "$app"
test ! -e "$app/main.jsbundle" || { echo 'Unexpected JS in the native cache'; exit 1; }

export PROJECT_ROOT="$PWD" PROJECT_DIR="$PWD/ios" PODS_ROOT="$PWD/ios/Pods"
export CONFIGURATION=Release PLATFORM_NAME=iphoneos NODE_ENV=production CI=1
export CONFIGURATION_BUILD_DIR="$(dirname "$app")" UNLOCALIZED_RESOURCES_FOLDER_PATH="$(basename "$app")"
export NODE_BINARY="$(command -v node)"
export PRODUCT_SETTINGS_PATH="$PROJECT_DIR/KanjiApp/Info.plist"
export ENTRY_FILE="$(node -e "require('expo/scripts/resolveAppEntry')" "$PWD" ios absolute | tail -n 1)"
export CLI_PATH="$(node -p "require.resolve('@expo/cli', { paths: [require.resolve('expo/package.json')] })")"
export BUNDLE_COMMAND=export:embed
# Same compiler as the prebuilt Hermes pod (react-native/sdks/hermes-engine/hermes-engine.podspec).
compiler=$(node -p "require('path').dirname(require.resolve('hermes-compiler', {paths: [require.resolve('react-native/package.json')]}))")
export HERMES_CLI_PATH="${HERMES_CLI_PATH:-$compiler/hermesc/osx-bin/hermesc}"
test -x "$HERMES_CLI_PATH"
bash node_modules/react-native/scripts/react-native-xcode.sh
test -s "$app/main.jsbundle"
