#!/usr/bin/env node
import {
  runPrepareDesktopReleaseCli,
  stageSinglePlatformDesktopRelease,
} from "./prepare-desktop-release-stage.mjs";

export function prepareLinuxDesktopRelease(options) {
  // Normalize AppImage arch naming to `x64` (electron-builder emits `x86_64` by default)
  // so versioned filenames and blockmap lookups match macOS/Windows.
  return stageSinglePlatformDesktopRelease({
    ...options,
    primary: {
      label: "Linux AppImage",
      match: (name) => name.endsWith(".AppImage"),
      targetName: (version) => `xMatrix-${version}-x64.AppImage`,
    },
    extras: [
      {
        label: "Linux tar.gz archive",
        match: (name) => name.endsWith(".tar.gz"),
        targetName: (version) => `xMatrix-${version}-x64.tar.gz`,
      },
    ],
    manifestName: "latest-linux.yml",
    embeddedBlockmap: true,
  });
}

await runPrepareDesktopReleaseCli(
  import.meta.url,
  "scripts/prepare-linux-desktop-release.mjs",
  prepareLinuxDesktopRelease,
);
