# Recovery Atlas for iPhone

Open RecoveryAtlas.xcodeproj in Xcode. This is a native SwiftUI app (iOS 17+) backed by the public directory API, not a repackaged Next.js website. Search, details, opt-in device copies and personal reminder scheduling are native. Full maps, account and community features open on the existing website. No account, tracking SDK, remote push token, or permission is required to browse. Native reminders use UserNotifications on the device, not APNs. The Home Screen web app separately supports server-delivered Web Push.

## Build and beta distribution

- Run the shared RecoveryAtlas scheme on an iPhone simulator; bash ios/check-simulator.sh builds the Release configuration, installs and launches the simulator app. No signing credentials are needed.
- On a Mac with Xcode, choose your signing team under Signing & Capabilities and connect your iPhone for a development build. org.recoveryatlas.directory is a proposed bundle ID, not a claimed identifier. Replace it if required; update the smoke script too.
- For TestFlight, enroll in the Apple Developer Program, register the final bundle ID, create its app record, select the correct team, increment the build number, archive for a generic iOS device, validate and upload through Organizer. Never put signing credentials in Git or chat.
- Before public review: verify physical device search, offline reading/removal, airplane mode, date/time, denied permission, VoiceOver and larger text, Lock Screen delivery, and production server availability. Supply real support/privacy URLs, store descriptions, screenshots from the finished build, age rating, privacy labels (including hosted API processing), rights and review notes. Assess Guideline 4.2 and health/community content. Simulator success is not App Store approval. No enrollment, agreements, upload or submission is performed by CI.

Apple: https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/
