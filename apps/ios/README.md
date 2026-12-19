# xMatrix iOS

This is a native iOS shell for the existing xMatrix web app. Electron cannot run on iOS, so this target reuses the same `/app` web surface through `WKWebView` and injects a compatible `window.xmatrixDesktop` bridge.

## Open in Xcode

```sh
open apps/ios/xMatrix.xcodeproj
```

Select the `xMatrix` scheme, choose an iPhone simulator or device, then run.

## Web URL

The app loads the Web named by its `XMatrixWebURL`, which is the `XMATRIX_WEB_URL` build setting (`https://xmatrix.page/app` by default). It trusts only that channel's https hosts with in-place navigation and the bridge (including `www.xmatrix.page` and legacy `.xmatrix.sh` hosts during domain migration). `scripts/ios-testflight.sh` sets the build setting from the release version: a beta `X.Y.Z-beta.N` loads `https://beta.xmatrix.page/app`, a stable `X.Y.Z` loads `https://xmatrix.page/app`. The App Store version drops `-beta.N`, so the archive is the only place a build learns its channel.

For local development, set `XMATRIX_WEB_URL` to a reachable URL, either under the xMatrix target's User-Defined build settings or on the command line:

```sh
xcodebuild -project apps/ios/xMatrix.xcodeproj -scheme xMatrix XMATRIX_WEB_URL=http://localhost:3001/app build
```

When running on a physical device, use the Mac LAN IP instead of `localhost`.

## Voice call sounds

The trusted main frame can request a bundled cue through the optional
`setVoiceCallCue` bridge. Only an active voice session can start playback.
The native player replaces the previous cue on ringback, pickup or hangup.
The microphone stops with WebRTC. Only the local ending sound may delay
audio session release, for its 480 ms duration plus 120 ms of headroom.
Redial, navigation and WebContent termination cancel previous playback.
Older app builds use the Web audio elements.

After changing the Web synthesizer, run `node apps/web/scripts/generate-ios-voice-cues.mjs`
from the repository root and commit the updated asset catalog. On a physical
device, check ringback, pickup, manual and remote hangup, immediate redial,
silent teardown, speaker and Bluetooth output.

## App Store continuous delivery

Production Release Intent with `release_components=ios` runs the existing immutable
release train, simulator gate, signing, and TestFlight upload. A beta stops at
TestFlight; a stable continues with App Store version metadata and review
submission. Both use the release's `X.Y.Z` as the store version and the run ID as the build number. The app icon is bundled by Xcode; selecting
the exact uploaded build updates the store icon as part of that version.

Public listing text lives in `app-store/metadata.json`. Contact information, review
credentials, and evidence remain in App Store Connect; never commit them here.
See [the App Store CD runbook](../../docs/operations/ios-app-store-cd.md) for first-time
setup, deferred review states, private notes, and recovery.

## TestFlight

The release helper archives, exports, and uploads the app:

```sh
IOS_DEVELOPMENT_TEAM=YOUR_APPLE_TEAM_ID \
IOS_BUILD_NUMBER=2026050601 \
ASC_API_KEY_ID=YOUR_APP_STORE_CONNECT_KEY_ID \
ASC_API_ISSUER_ID=YOUR_APP_STORE_CONNECT_ISSUER_ID \
ASC_P8_PATH=/path/to/AuthKey_YOUR_KEY_ID.p8 \
PNPM ios:testflight
```

The TestFlight marketing version is the root `version.json` version. `IOS_MARKETING_VERSION` may only be set to that same value; mismatches fail before archiving.

Set `SKIP_TESTFLIGHT_UPLOAD=1` to stop after exporting the IPA.

## Bridge compatibility

The injected bridge mirrors the Electron preload API used by `apps/web/src/lib/desktop/bridge.ts`:

- `getContext`, `setBadge`, `notify`, and `openExternal` map to native iOS APIs.
- `pushDevice` asks for notification permission and returns the device's APNs token, which the web app registers with the Hub; the app carries the `aps-environment` entitlement for it.
- `checkCliInstalled` always returns `{ "installed": false }`.
- Desktop auto-update methods return a disabled status because iOS updates are handled by the App Store or TestFlight.
- `xmatrix://channel/:id` and `xmatrix://login?...` deep links are mapped to the same web routes as the Electron app.
- `<a download>` links (including the blob: URLs attachment downloads use) and `Content-Disposition: attachment` responses become native `WKDownload`s: MP4/MOV videos and images are saved straight to Photos, everything else is offered to Files.

## Native mobile tab dock

On iPhone the bottom tab dock is rendered by a native UIKit tab bar instead of the web surface. The dock has Flow, Memory, Agents, and More, in the web dock's order. It renders immediately from launch and stays visible across startup loading and top-level tab roots, hiding on pushed screens (conversations, open pages, search) and unauthenticated or gate routes (`/login`, `/reset-password`, `/upgrade-required`).

- The app targets iOS 26 and uses the system `UITabBar` without a custom appearance. It is hosted by a transparent controller with no content child, so the native dock never covers the `WKWebView`. iOS supplies the native selection treatment and accessibility adaptations; the app does not simulate those with gradients, materials, overlays, or shaders.
- The dock floats on the screen bottom, not on the home-indicator inset. Its side and bottom gap is the display corner radius minus the capsule's own corner radius (never under 12pt, and never so wide that the capsule is under 240pt), so the capsule shares a center with the device corners. The web layer receives that gap and the capsule's height above the home indicator.
- The app is one `WKWebView`. A tab tap calls `onMobileTabChange` listeners in that page, which switch to the tab's pane (or pop back to that tab's root when already inside a pushed conversation or page); the web shell keeps one mounted pane per dock tab, so switching tabs never loads, boots, or rebuilds a screen. Deep links load in the same page.
- `setMobileTabState({ visible, activeView })` reports the page's current view and whether the dock shows (`true` throughout startup loading and top-level tab roots, `false` inside pushed screens or when signed out); the native bar highlights the tab that owns the view (Flow, Memory and Agents own themselves, every other view is in More). The web layer also sends `spaceId` and `userId`, which only older app builds that kept a page per tab use.
- The web-rendered `MobileTabDock` is hidden when the iOS shell is detected, so only the native capsule dock is visible.

## Native regression tests

Run `xcodebuild -project apps/ios/xMatrix.xcodeproj -scheme xMatrix -destination 'platform=iOS Simulator,name=iPhone 17 Pro' test` from the repository root (or select another available iOS 26 simulator).

PR CI and the production release gate share `.github/actions/ios-simulator-test`.
They select Xcode and an installed iOS 26 iPhone simulator by UDID. Every beta
and stable train that ships iOS tests the exact stamped release revision before
upload and fails if no suitable simulator is available. These checks run without
a physical iPhone, Apple ID, TestFlight installation, or signing credentials.

The `xMatrixTests` target exercises the production coordinator with real
`WKWebView` instances whose top-level loads are recorded locally. It checks
single-page startup, tabs, deep links, resume, and bridge state, as well as the
native file picker's cancellation and disk-backed selection callbacks. The Web
browser suite checks composer animation and whether cancelling a picker restores
Send. See [physical device verification](../../docs/operations/ios-app-store-cd.md#physical-device-verification)
for hardware coverage.
