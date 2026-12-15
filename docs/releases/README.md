# Authoring release notes

The stable release Agent writes per-surface release note files under
`docs/releases/<version>/` before requesting stable:

- `summary.md` — optional release overview (plain intro paragraphs)
- `ios.md` — iOS changes
- `android.md` — Android changes
- `web.md` — Website / Web App changes
- `desktop.md` — Desktop changes
- `cli.md` — CLI and daemon changes
- `hub.md` — Hub and automation changes
- `notes.md` — compatibility, upgrade actions, and known limitations

Omit files with no changes. Write concise, user-facing Markdown describing
verified behavior (no top-level `# ` heading inside part files; default `##`
section headings are added automatically unless a file starts with its own `## `
heading). Keep the combined directory within 32 KiB and free of release control
markers.

Each distribution surface composes only the files meant for its audience
(`node scripts/release-notes.mjs render <version> [full|ios|android]`):

- **GitHub Release & `/releases/<version>` (`full`)**: all present files in
  canonical order.
- **iOS App Store (`ios`)**: `ios.md` + `web.md` (plain text, 4,000 CRLF char
  cap with full-notes link), reviewed in xMatrix before submission via the App
  Store Connect connector.
- **Google Play (`android`)**: `android.md` + `web.md` (plain text).

Merge `docs/releases/<version>/` through a PR on `beta`, then request stable
with the intended bump against an already-verified beta candidate (`patch`,
`minor`, `major`, or `same` for a subsequent wave of remaining components under
the current stable version). PRs that touch only `docs/releases/` Markdown files
skip build, test, CodeQL, and cache-warm jobs—running only format validation and
the public-repo deny scan—and leave `refs/ci-ledger/` keys unchanged so
subsequent beta releases do not re-run gates. Both the intent and the train
validate `docs/releases/<version>/` on `beta` and stamp that directory into the
immutable stable release commit alongside the version manifests, so authoring or
polishing release notes never requires rebuilding already-verified client betas.
If the chosen bump changes, rename the directory on `beta` before requesting
stable.

A major or coordinated stable release can ship in multiple waves under the same
`X.Y.Z` product version (for example, wave 1 `xmatrix-v5.0.0` for `android,ios`
with `ios_release_type=MANUAL`, followed by wave 2 `xmatrix-v5.0.0+wave.2` via
`bump=same` for `web,cli,desktop`). Per-component immutability still holds: once
a component has shipped under `X.Y.Z`, shipping it again requires a new bump.

The successful release receipt publishes the composed `full` text to the
immutable GitHub Release. Beta releases use GitHub's generated change list for
their exact tag. The Web page `/releases/<version>` reads that published Release
and presents only the user-facing notes. Deployment evidence remains on GitHub.
Update manifests, Desktop settings and dialogs, Machine version rows, and CLI
update output link to that exact version. Older releases without notes
explicitly say they are unavailable. A GitHub outage offers retry instead of
showing a different version's notes. Before the final receipt exists, stable
pages can already read and compose `docs/releases/<version>/` from that exact
immutable tag. Beta notes become available with the receipt. Verify the notes
after the entire release succeeds.

Download cards resolve the selected component's stable/dev feed before opening
its exact notes. For iOS stable releases, CI only uploads and verifies the exact
`VALID` build; the iOS App Store review Agent in xMatrix reviews the composed
`ios` notes and metadata before submitting via the App Store Connect connector.
Beta uploads stay TestFlight-only.

After publication, verify the GitHub Release, the exact public page, and the
update entry point before reporting completion. Recover receipt failures by
re-running the same release's failed jobs; never modify an immutable tag or
replace a published release's notes in place.
