# Install Recovery Atlas as a web app

Production: https://recoveryatlas.vercel.app/

On iPhone: open the production URL in Safari, tap Share (or More → Share), choose Add to Home Screen, turn on Open as Web App if shown, and tap Add. Launch Recovery Atlas from its icon. The install button in the directory explains these steps, or invokes the browser's installation prompt where supported. No App Store account or new hosting is required.

## Offline and privacy

The service worker precaches only a small self-contained public offline shell and icons. It never caches live directory HTML, Next.js flight data, API responses, search/location queries, maps, account pages, profiles, messages, or export responses. Live public page navigation is network-first; if unavailable, the static shell is shown. Saved listings are an explicit local device copy created through Saved → Keep an optional offline copy. The copy includes the export timestamp and source review dates; it is not a live schedule. Verify details with the original source before travel. Sign-out does not clear an explicitly saved device copy; use Remove offline copy on the offline screen. Safari and installed web apps may use separate storage: create a fresh copy inside the installed app. OS/browser storage pressure may remove copies.

The new worker atomically precaches its shell before claiming control and removes only older Atlas public caches. Change the CACHE identifier and update offline-tools.tsx when the offline shell changes. Push permission is requested only from the optional Reminders screen. See [iPhone reminders](IPHONE_REMINDERS.md) for opt-in, delivery and removal. Calendar reminders already provided by the directory remain opt-in.

## Release checks

- Verify manifest and 192/512/maskable PNGs, 180px Apple touch icon, apple-web-app metadata and viewport-fit.
- On iPhone Safari, confirm Install app opens instructions; install from Share and confirm standalone launch and notched-screen layout. Rotate device, enter a ZIP, open filters and inspect map/list switch and detail dialog. Ensure text zoom works and the home indicator does not cover controls.
- On installed app, save a listing and create a device copy. Disable networking, relaunch from Home Screen, inspect saved timestamp and source information, remove copy, then reconnect and retry live directory.
- Check Cache Storage contains only shell and icons; private endpoints and requests with search/location query data are never cached.
- Run npm test, npm run typecheck, npm run build and npm run test:browser. The PWA browser tests exercise manifest, install help and Chromium offline navigation; physical iPhone installation must be verified on-device.

## Native release later

The native SwiftUI beta is in [ios/](../ios/README.md). Any public release should retain the same public links and backend, support app-specific navigation, passkeys and accessibility, and assess Apple distribution requirements, privacy disclosures, moderation, and data retention before TestFlight or App Store submission.

