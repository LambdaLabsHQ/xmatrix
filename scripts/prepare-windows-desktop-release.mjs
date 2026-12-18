#!/usr/bin/env node
import {
  runPrepareDesktopReleaseCli,
  stageSinglePlatformDesktopRelease,
} from "./prepare-desktop-release-stage.mjs";

export function prepareWindowsDesktopRelease(options) {
  return stageSinglePlatformDesktopRelease({
    ...options,
    primary: {
      label: "Windows installer",
      match: (name) => name.endsWith(".exe") && !name.endsWith(".__uninstaller.exe"),
      targetName: (version) => `xMatrix-${version}-x64.exe`,
    },
    manifestName: "latest.yml",
  });
}

await runPrepareDesktopReleaseCli(
  import.meta.url,
  "scripts/prepare-windows-desktop-release.mjs",
  prepareWindowsDesktopRelease,
);
