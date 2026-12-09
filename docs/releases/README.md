# Authoring release notes

The stable release Agent writes `docs/releases/<version>.md` before choosing
the final beta candidate. Start with `# xMatrix <version>`, followed by concise,
user-facing Markdown covering features, improvements, fixes, compatibility or
upgrade actions, and known limitations since the previous stable. Omit empty
sections. Describe verified behavior; do not substitute deployment logs or a
list of PR titles for the summary. Keep the document within 32 KiB.

Merge the notes through a PR on `main`, then request stable with the intended
bump against an already-verified beta candidate (`patch`, `minor`, `major`, or
`same` for a subsequent wave of remaining components under the current stable
version). Both the intent and the train validate `docs/releases/<version>.md`
on `main` and stamp that exact file into the immutable stable release commit
alongside the version manifests, so authoring or polishing release notes never
requires rebuilding already-verified client betas. If the chosen bump changes,
update the filename and heading on `main` before requesting stable.

A major or coordinated stable release can ship in multiple waves under the same
`X.Y.Z` product version (for example, wave 1 `xmatrix-v5.0.0` for `android,ios`
with `ios_release_type=MANUAL`, followed by wave 2 `xmatrix-v5.0.0+wave.2` via
`bump=same` for `web,cli,desktop`). Per-component immutability still holds: once
a component has shipped under `X.Y.Z`, shipping it again requires a new bump.

The successful release receipt publishes this text to the immutable GitHub
Release. Beta releases use GitHub's generated change list for their exact tag.
The Web page `/releases/<version>` reads that published Release and presents
only the user-facing notes. Deployment evidence remains on GitHub. Update
manifests, Desktop settings and dialogs, Machine version rows, and CLI update
output link to that exact version. Older releases without notes explicitly say
they are unavailable. A GitHub outage offers retry instead of showing a different
version's notes. Before the final receipt exists, stable pages can already read
the authored document from that exact immutable tag. Beta notes become available
with the receipt. Verify the notes after the entire release succeeds.

Download cards resolve the selected component's stable/dev feed before opening
its exact notes. For iOS stable releases, CI only uploads and verifies the exact
`VALID` build; the iOS App Store review Agent in xMatrix reviews the release
notes and metadata (ensuring iOS-focused What's New with no third-party platform
references) before submitting via the App Store Connect connector. Beta uploads
stay TestFlight-only.

After publication, verify the GitHub Release, the exact public page, and the
update entry point before reporting completion. Recover receipt failures by
re-running the same release's failed jobs; never modify an immutable tag or
replace a published release's notes in place.
