# iOS App Store continuous delivery

Request iOS through the existing `production-release-intent.yml` workflow. The
release train still freezes `beta`, validates the candidate, creates the immutable
tag, checks live compatibility, and invokes `ios-testflight.yml` in the protected
production environment. Public repositories always use an ephemeral GitHub-hosted
macOS runner, even if a stale self-hosted fleet variable remains. There is no new dispatch, PR-secret, unsigned-build, or
browser-session release path.

## Public and private data

- `apps/ios/app-store/metadata.json` contains only public listing copy, the public
  bundle identifier, and copyright. The schema rejects additional fields, including
  review credentials. Changes receive normal PR CI. The 1024px icon remains in the
  native asset catalog and travels with the build, not an independent upload.
- Existing production secrets `ASC_API_KEY_ID`, `ASC_API_ISSUER_ID`, `ASC_P8_BASE64`
  and iOS signing secrets stay in the protected environment. CI uses the API key
  only to upload builds and verify exact build processing (`VALID`); App Store
  version metadata, review notes, and review submissions are performed inside
  xMatrix via the App Store Connect connector after pre-submission review.
- Contact, demo-account, and review-notes fields stay at Apple and are inherited
  when the App Store Connect connector creates or updates a version. Maintain
  current reviewer login/setup instructions and private evidence at Apple (never
  in public metadata JSON or CI logs).
- Screenshots, recordings, review attachments, and credentials are **not** uploaded
  from checkout or published as Actions artifacts. Review assets separately in
  App Store Connect. Use demonstration data; never upload internal workspaces or
  recordings containing personal account information without a reviewed basis.
- API JWTs last ten minutes, stay in memory, and go only to Apple's fixed HTTPS API
  origin. Redirects and foreign pagination links are refused. Neither requests nor
  Apple response/error bodies are printed. Safe receipts contain only version,
  build number, outcome and state. Temporary API key files are removed even after
  a failed step; the upload helper uses `API_PRIVATE_KEYS_DIR`, not `$HOME` storage.

## Physical device verification

The Web attachment picker can open the system camera for a photo or video.
The shipped app must include nonempty camera and microphone purpose strings;
video capture uses both, and iOS terminates an app that accesses a protected
resource without its purpose string. The hosted simulator suite checks the
built app's Info.plist, file selection callbacks, and cancellation before
TestFlight and App Store upload. The browser suite covers the composer and
the Web side of cancellation.

Use a dedicated team iPhone with a test account and synthetic files for checks
that need physical hardware or the installed TestFlight build, including camera
and microphone capture, iCloud assets, and system VoiceOver gestures. Connect
the device by USB to its Mac test host for XCUITest. Record the iOS version,
TestFlight build, Web revision, and observed results. If a team device is
unavailable, record the hardware checks as pending. CI and Apple's upload
receipt do not establish those results.

## Version and retry behavior

The public support URL is `https://xmatrix.page/support`, which provides direct
contact information without requiring an account; the user guide is separate.

Apple's store version is the release's `X.Y.Z`: a beta `X.Y.Z-beta.N` and the
stable `X.Y.Z` it precedes upload under the same store version, told apart by
build number. The archive carries the channel in the Web it loads, set from the
release version: a beta's build loads `https://beta.xmatrix.page/app`, a
stable's `https://xmatrix.page/app` (`XMATRIX_WEB_URL` in
`scripts/ios-testflight.sh`). CI builds with Xcode 27, signs, uploads to App
Store Connect, and waits until Apple processes the exact build as `VALID`. It
never writes App Store metadata or submits to App Review directly:

- A **beta** stops after TestFlight (`testflight-only` in the job summary).
- A **stable** stops once the exact build is `VALID` (`awaiting-xmatrix-review`
  in the job summary, carrying the requested `releaseType`: `AFTER_APPROVAL` by
  default or `MANUAL` for coordinated major launches). Apple's `Build upload
  COMPLETE` event notifies the iOS App Store review channel in xMatrix, where
  an Agent runs a pre-submission review (iOS-focused What's New, all locales in
  `apps/ios/app-store/metadata.json`, EULA/privacy links, Apple review
  guidelines, release type, and review notes) and submits via the App Store
  Connect connector (`create_version`, `set_metadata`, `set_build`, `submit`).

The build number is the Production Release run ID. It is stable across attempts of
that run and unique across release runs. Before archiving, the workflow queries
Apple by app, iOS marketing version, and that build number. An existing exact build
is reused; expired/invalid or ambiguous builds stop the job. Otherwise the signed
binary is uploaded normally. No `latest build` lookup is used.

Build verification waits up to 60 observations at 20-second intervals; individual
API calls time out at 30 seconds. Only read requests retry transient 429/5xx
failures.

Outcomes in the Actions job summary:

- `testflight-only`: beta build was processed as `VALID` by Apple and stays in
  TestFlight.
- `awaiting-xmatrix-review`: stable build was processed as `VALID` by Apple and
  awaits xMatrix pre-submission review and App Store Connect connector submission.

## Migration and recovery

This adds metadata/review operations after the existing upload and does not change
signing identity, bundle identifier, deployment authority or release gates. Existing
historical timestamp build numbers remain untouched; the run-ID convention applies
only to newly released versions. First rollout must inspect existing rejected or
in-flight submissions and confirm the private review contact, access instructions,
screenshots, evidence and policy declarations are current. Apple review requirements
are not waived by green CI.

On an uncertain mutation, inspect the private app record and rerun the **same** failed
Production Release job; do not create a new build to guess around it. Partial version
or localization writes are reconciled by their identifiers and locale on retry. A
published release's deferred result is addressed by a new regular iOS release after
the review blocker is resolved, not by bypassing version-order checks. If the API
contract changes, fix the script in a normal PR and release forward. Never cancel
a review other than the queued older version a stable replaces, clear audit evidence, change tags, or dump raw API bodies to
public logs while diagnosing.

Validation: `node --test scripts/ios-app-store.test.mjs` and
`node scripts/ios-app-store.mjs validate`. The tests use only generated signing keys
and synthetic Apple responses; they cannot access production secrets.

References: [Apple API](https://developer.apple.com/documentation/appstoreconnectapi),
[review submissions](https://developer.apple.com/documentation/appstoreconnectapi/review-submissions),
[submit an app](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app).
