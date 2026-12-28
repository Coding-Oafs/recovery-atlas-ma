#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
derived="$(mktemp -d)"
device="$(xcrun simctl list devices available -j | python3 -c 'import json,sys; print(next(d["udid"] for key,devices in sorted(json.load(sys.stdin)["devices"].items(),reverse=True) if ".iOS-" in key for d in devices if d["name"].startswith("iPhone") and d["isAvailable"]))')"
xcodebuild -project RecoveryAtlas.xcodeproj -scheme RecoveryAtlas -configuration Release -destination "platform=iOS Simulator,id=$device" -derivedDataPath "$derived" CODE_SIGNING_ALLOWED=NO build
xcrun simctl boot "$device" || xcrun simctl bootstatus "$device" -b
xcrun simctl bootstatus "$device" -b
xcrun simctl install "$device" "$derived/Build/Products/Release-iphonesimulator/RecoveryAtlas.app"
xcrun simctl launch "$device" org.recoveryatlas.directory
