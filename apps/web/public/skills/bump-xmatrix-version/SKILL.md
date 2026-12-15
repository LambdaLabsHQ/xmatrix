---
name: bump-xmatrix-version
description: >-
  Explain, verify, or prepare xMatrix release versions across Web, CLI, daemon,
  desktop, Android, and iOS. Use when checking why the default branch trails a
  release tag or when a branch needs a specific version in its manifests.
---

# Bump xMatrix Version

## Overview

The release train stamps the version on a separate release commit. The
default branch (`beta`) can therefore carry an older `version.json` than the
latest `xmatrix-v*` tag.

For a normal release, follow `docs/release-updates.md`. Check for an existing
intent that covers the change before requesting a beta. For example, to
request Hub, Web and CLI together after merging, use
`gh workflow run production-release-intent.yml --ref beta -f release_components=hub,web,cli`.
The stable release Agent selects a verified beta and the components to publish.

Use the manifest workflow below only when a branch needs a specific version,
such as for a local client update test or to plan a new minor or major line.

## Canonical Policy

Read `docs/release-updates.md` before changing a version. The root `version.json` file is the canonical xMatrix version source of each released revision, and released web, CLI, daemon, desktop, Android, and iOS artifacts for a train carry that same version.

Do not bump only `Cargo.toml`, a package manifest, an app project file, or a GitHub release tag. Use the repository version script so all generated manifests stay synchronized.

## Setting a branch version

1. Confirm the worktree and current version.

   ```bash
   git status --short --branch
   node scripts/version.mjs check
   node -p "require('./version.json').version"
   ```

2. Set the intended version with `node scripts/version.mjs set <version>`.
   The script updates the files listed in `versionedPaths` in `scripts/version.mjs`.
   In the Rust workspace only the `xmatrix` binary carries the release version.
   Internal library crates stay at `0.0.0`.

3. Check the manifests and review the changes.

   ```bash
   node scripts/version.mjs check
   git diff -- version.json package.json apps packages
   ```

4. For a repository change, stage only the intended files and follow the PR
   guardrails. Include the version, reason, and check result. Keep a local
   update simulation in its isolated checkout.

## Release Behavior

A beta train normally chooses a prerelease of the patch after the latest stable
version. It can use a higher version already on the default branch. A stable
release can start a new patch, minor, or major version, or ship remaining
components in another wave of the latest stable version. When checking a
client update, verify the tag and the components in the deployment receipt.
