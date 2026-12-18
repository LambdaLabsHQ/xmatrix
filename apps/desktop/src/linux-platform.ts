import path from "node:path";
import type { ElectronCommandLineLike } from "./webrtc-audio-flags";

export const LINUX_DAEMON_SYSTEMD_UNIT = "xmatrix-daemon.service";

const APPIMAGE_STRIP_ENV_KEYS = ["APPIMAGE", "APPDIR", "ARGV0", "OWD"] as const;

export interface LinuxCommandLineLike extends ElectronCommandLineLike {
  hasSwitch?(name: string): boolean;
}

/**
 * Enables native Wayland rendering (including fractional scaling) via Ozone on
 * Linux with automatic fallback to XWayland, unless the user already configured
 * an explicit Ozone platform switch or environment variable.
 */
export function configureLinuxWaylandFlags(
  commandLine: LinuxCommandLineLike,
  options: { platform?: NodeJS.Platform | string; env?: NodeJS.ProcessEnv } = {},
): boolean {
  const platform = options.platform ?? process.platform;
  if (platform !== "linux") return false;

  const env = options.env ?? process.env;
  if (env.ELECTRON_OZONE_PLATFORM_HINT?.trim()) return false;

  const hasSwitch = (name: string) =>
    Boolean(commandLine.hasSwitch?.(name) || commandLine.getSwitchValue(name).trim());
  if (hasSwitch("ozone-platform") || hasSwitch("ozone-platform-hint")) {
    return false;
  }

  commandLine.appendSwitch("ozone-platform-hint", "auto");
  return true;
}

/**
 * On Linux, only AppImage builds support safe in-app replacement via
 * electron-updater. Tarball and package-manager installs (such as AUR) leave
 * upgrades to the user or package manager.
 */
export function linuxPlatformSupportsUpdateChecks(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.APPIMAGE?.trim());
}

function isPathInsideDirectory(candidate: string, directory: string): boolean {
  const normalizedCandidate = path.posix.resolve(candidate);
  const normalizedDir = path.posix.resolve(directory);
  return (
    normalizedCandidate === normalizedDir ||
    normalizedCandidate.startsWith(`${normalizedDir}/`)
  );
}

/**
 * Removes AppImage-injected environment variables before spawning the local CLI
 * or daemon so bundled shared libraries inside the mounted AppDir never leak
 * into user-installed agents or external toolchains.
 */
export function stripAppImageEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const appDir = env.APPDIR?.trim();
  const hasAppImage = Boolean(env.APPIMAGE?.trim() || appDir);
  if (!hasAppImage) return { ...env };

  const next: NodeJS.ProcessEnv = { ...env };
  for (const key of APPIMAGE_STRIP_ENV_KEYS) {
    delete next[key];
  }

  if (appDir && typeof next.LD_LIBRARY_PATH === "string") {
    const kept = next.LD_LIBRARY_PATH
      .split(":")
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0 && !isPathInsideDirectory(entry, appDir));
    if (kept.length > 0) {
      next.LD_LIBRARY_PATH = kept.join(":");
    } else {
      delete next.LD_LIBRARY_PATH;
    }
  }

  return next;
}

/** Returns the first protocol deep link passed on initial launch argv. */
export function findColdLaunchDeepLink(
  argv: readonly string[],
  protocol = "xmatrix",
): string | null {
  const prefix = `${protocol}:`;
  for (let index = 1; index < argv.length; index += 1) {
    const value = argv[index];
    if (typeof value === "string" && value.startsWith(prefix)) {
      return value;
    }
  }
  return null;
}

export function linuxSystemdUnitPath(homeDir: string, env: NodeJS.ProcessEnv = process.env): string {
  const xdgConfigHome = env.XDG_CONFIG_HOME?.trim();
  const configHome = xdgConfigHome ? xdgConfigHome : path.join(homeDir, ".config");
  return path.join(configHome, "systemd", "user", LINUX_DAEMON_SYSTEMD_UNIT);
}

/**
 * Restricts POSIX `ps` scanning to the current user's UID so multi-user Linux
 * machines never match another user's `xmatrix daemon` process.
 */
export function posixPsDaemonArgs(uid?: number): string[] {
  if (typeof uid === "number" && Number.isSafeInteger(uid) && uid >= 0) {
    return ["-u", String(uid), "-o", "pid=,command="];
  }
  return ["-axo", "pid=,command="];
}
