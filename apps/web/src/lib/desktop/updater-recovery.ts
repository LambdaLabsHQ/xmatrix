import { compareClientVersions } from "@xmatrix/protocol";
import type { DesktopBridge, DesktopUpdateStatus } from "@/lib/desktop/bridge";
import { siteHref } from "@/lib/site-url";

/** First release that shipped the dynamic CJS `electron-updater` import regression (#2652). */
const FIRST_BROKEN_UPDATER_VERSION = "4.16.1-beta.256";
/** First stable release with the fixed AOT CJS updater loader (#3177, shipped in 5.1.5 wave 2). */
const FIRST_FIXED_STABLE_UPDATER_VERSION = "5.1.5";
/** First beta release with the fixed AOT CJS updater loader (#3177). */
const FIRST_FIXED_DEV_UPDATER_VERSION = "5.1.6-beta.6";

export const DESKTOP_BROKEN_UPDATER_DESCRIPTION =
  "This desktop build can't install updates automatically. Download and install the latest version once to restore automatic updates.";

// Every Mac browser reports "Intel Mac OS X"; only Chromium can tell the CPU
// apart, through User-Agent Client Hints. Elsewhere Apple Silicon is the default
// and the Intel build is one link away.
export async function detectIntelMac(): Promise<boolean> {
  if (typeof navigator === "undefined") return false;
  const uaData = (navigator as Navigator & {
    userAgentData?: { getHighEntropyValues(hints: string[]): Promise<{ architecture?: string }> };
  }).userAgentData;
  if (!uaData) return false;
  const { architecture } = await uaData.getHighEntropyValues(["architecture"]);
  return architecture === "x86";
}

/** @testonly */
export function isBrokenDesktopUpdaterError(message?: string | null): boolean {
  if (!message) return false;
  const normalized = message.toLowerCase();
  return (
    (normalized.includes("cannot read properties of undefined") &&
      (normalized.includes("checkforupdates") || normalized.includes("autodownload"))) ||
    normalized.includes("did not export autoupdater")
  );
}

function desktopReleaseChannelForVersion(version?: string | null): "dev" | "stable" {
  return (version?.split("+", 1)[0] ?? "").includes("-") ? "dev" : "stable";
}

export function classifyDesktopUpdaterVersion(
  version?: string | null,
): "broken" | "ambiguous" | "ok" {
  if (!version) return "ok";
  const sinceFirstBroken = compareClientVersions(version, FIRST_BROKEN_UPDATER_VERSION);
  if (sinceFirstBroken === undefined || sinceFirstBroken < 0) return "ok";
  if (desktopReleaseChannelForVersion(version) === "dev") {
    const cmpDev = compareClientVersions(version, FIRST_FIXED_DEV_UPDATER_VERSION);
    return cmpDev !== undefined && cmpDev < 0 ? "broken" : "ok";
  }
  const cmp = compareClientVersions(version, FIRST_FIXED_STABLE_UPDATER_VERSION);
  if (cmp === undefined) return "ok";
  if (cmp < 0) return "broken";
  if (cmp === 0) return "ambiguous";
  return "ok";
}

function isFixedDesktopReleaseAvailable(
  installedVersion?: string | null,
  latestVersion?: string | null,
): boolean {
  if (!latestVersion) return false;
  const minFixed =
    desktopReleaseChannelForVersion(installedVersion) === "dev"
      ? FIRST_FIXED_DEV_UPDATER_VERSION
      : FIRST_FIXED_STABLE_UPDATER_VERSION;
  const cmp = compareClientVersions(latestVersion, minFixed);
  return cmp !== undefined && cmp >= 0;
}

// The native mobile shells also expose xmatrixDesktop, but never shipped
// the Electron updater. Their admission is decided by Hub compatibility.
export function usesDesktopUpdater(platform?: string | null): boolean {
  return /^(darwin|macos|win32|windows|linux)$/iu.test(platform ?? "");
}

export function desktopUpdaterNeedsManualReinstall(input: {
  version?: string | null;
  status?: DesktopUpdateStatus | null;
  latestVersion?: string | null;
}): boolean {
  const { status, latestVersion } = input;
  if (status?.state === "error" && isBrokenDesktopUpdaterError(status.message)) {
    return true;
  }
  if (
    status?.state === "downloaded" ||
    status?.state === "downloading" ||
    status?.state === "installing"
  ) {
    return false;
  }
  const effectiveVersion = input.version || status?.currentVersion;
  if (classifyDesktopUpdaterVersion(effectiveVersion) !== "broken") {
    return false;
  }
  return !latestVersion || isFixedDesktopReleaseAvailable(effectiveVersion, latestVersion);
}

export function desktopUpdaterNeedsQuietProbe(input: {
  version?: string | null;
  status?: DesktopUpdateStatus | null;
}): boolean {
  const { status } = input;
  if (!status?.enabled || status.state !== "idle") return false;
  return classifyDesktopUpdaterVersion(input.version || status.currentVersion) === "ambiguous";
}

/** @testonly */
export function resolveDesktopDirectInstallerUrl(input: {
  version?: string | null;
  platform?: string | null;
  intelMac?: boolean;
}): string {
  const channel = desktopReleaseChannelForVersion(input.version);
  const platform = (input.platform || "").toLowerCase();
  if (platform === "darwin" || platform === "macos") {
    return siteHref(`/api/desktop/releases/${channel}/latest-${input.intelMac ? "x64" : "arm64"}.dmg`);
  }
  if (platform === "win32" || platform === "windows") {
    return siteHref(`/api/desktop/releases/${channel}/latest-x64.exe`);
  }
  if (platform === "linux") {
    return siteHref(channel === "dev" ? "/download?channel=preview" : "/download");
  }
  return siteHref(channel === "dev" ? "/download?channel=dev" : "/download");
}

export async function openDesktopDirectInstaller(input: {
  bridge?: Pick<DesktopBridge, "openExternal" | "platform" | "version"> | null;
  version?: string | null;
  platform?: string | null;
}): Promise<string> {
  const platform = input.platform || input.bridge?.platform;
  const version = input.version || input.bridge?.version;
  const intelMac =
    (platform || "").toLowerCase() === "darwin"
      ? await detectIntelMac().catch(() => false)
      : false;
  const url = resolveDesktopDirectInstallerUrl({ version, platform, intelMac });
  if (input.bridge?.openExternal) {
    await input.bridge.openExternal(url);
  } else if (typeof window !== "undefined") {
    window.open(url, "_blank", "noopener,noreferrer");
  }
  return url;
}

function isConfirmedHealthyUpdateStatus(status?: DesktopUpdateStatus | null): boolean {
  return Boolean(
    status &&
      (status.state === "not-available" ||
        status.state === "available" ||
        status.state === "downloading" ||
        status.state === "downloaded" ||
        status.state === "installing"),
  );
}

/**
 * Checks for desktop updates without ever triggering the broken #2652 native
 * `Cannot read properties of undefined (reading 'checkForUpdates')` dialog.
 * Broken builds open the direct installer immediately; ambiguous `5.1.5` builds
 * run a single silent `checkForUpdatesQuietly()` probe before touching
 * `checkForUpdates()`.
 */
export async function safeCheckDesktopUpdates(input: {
  bridge: Pick<
    DesktopBridge,
    "checkForUpdates" | "checkForUpdatesQuietly" | "openExternal" | "platform" | "version"
  >;
  version?: string | null;
  platform?: string | null;
  currentStatus?: DesktopUpdateStatus | null;
  onStatus?: (status: DesktopUpdateStatus) => void;
}): Promise<{ handledByDirectInstaller: boolean; status?: DesktopUpdateStatus }> {
  const version = input.version || input.bridge.version || input.currentStatus?.currentVersion;
  const platform = input.platform || input.bridge.platform;

  if (desktopUpdaterNeedsManualReinstall({ version, status: input.currentStatus })) {
    await openDesktopDirectInstaller({ bridge: input.bridge, version, platform });
    return { handledByDirectInstaller: true, status: input.currentStatus ?? undefined };
  }

  if (
    classifyDesktopUpdaterVersion(version) === "ambiguous" &&
    !isConfirmedHealthyUpdateStatus(input.currentStatus) &&
    input.bridge.checkForUpdatesQuietly
  ) {
    const probed = await input.bridge.checkForUpdatesQuietly();
    if (probed) input.onStatus?.(probed);
    if (desktopUpdaterNeedsManualReinstall({ version, status: probed ?? input.currentStatus })) {
      await openDesktopDirectInstaller({ bridge: input.bridge, version, platform });
      return { handledByDirectInstaller: true, status: probed ?? input.currentStatus ?? undefined };
    }
    if (probed) {
      return { handledByDirectInstaller: false, status: probed };
    }
  }

  const status = await input.bridge.checkForUpdates();
  if (status) input.onStatus?.(status);
  return { handledByDirectInstaller: false, status: status ?? undefined };
}
