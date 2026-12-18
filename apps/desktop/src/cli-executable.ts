import fs from "node:fs";
import path from "node:path";

type Platform = NodeJS.Platform | string;

type CliPathOptions = {
  platform?: Platform;
  homeDir: string;
  envCliPath?: string;
  localAppData?: string;
  xdgDataHome?: string;
  programFiles?: string;
};

type ResolveCliExecutableOptions = CliPathOptions & {
  envPath?: string;
  desktopExecPath?: string;
  exists?: (candidate: string) => boolean;
};

const WINDOWS_EXECUTABLE_EXTENSIONS = [".exe", ".cmd", ".bat"];

function platformPath(platform: Platform | undefined) {
  return platform === "win32" ? path.win32 : path;
}

function pathDelimiter(platform: Platform | undefined) {
  return platform === "win32" ? ";" : path.delimiter;
}

export function cliPathCandidates(options: CliPathOptions): string[] {
  const platform = options.platform || process.platform;
  const pathApi = platformPath(platform);
  const baseNames = platform === "win32"
    ? ["xmatrix.exe", "xmatrix.cmd", "xmatrix.bat", "xmatrix"]
    : ["xmatrix"];
  return [
    options.envCliPath,
    pathApi.join(options.homeDir, ".cargo", "bin", platform === "win32" ? "xmatrix.exe" : "xmatrix"),
    "/usr/local/bin/xmatrix",
    "/opt/homebrew/bin/xmatrix",
    pathApi.join(options.homeDir, ".local", "bin", platform === "win32" ? "xmatrix.exe" : "xmatrix"),
    pathApi.join(options.homeDir, "bin", platform === "win32" ? "xmatrix.exe" : "xmatrix"),
    ...baseNames,
  ].filter(Boolean) as string[];
}

function isExistingDir(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isDirectory();
  } catch {
    return false;
  }
}

function parseSemverKey(name: string): readonly [number, number, number, number] | null {
  const trimmed = name.startsWith("v") ? name.slice(1) : name;
  const dash = trimmed.indexOf("-");
  const core = dash === -1 ? trimmed : trimmed.slice(0, dash);
  const parts = core.split(".");
  const major = Number(parts[0]);
  if (!Number.isInteger(major) || major < 0 || !parts[0]) return null;
  const minor = parts[1] && /^\d+$/u.test(parts[1]) ? Number(parts[1]) : 0;
  const patch = parts[2] && /^\d+$/u.test(parts[2]) ? Number(parts[2]) : 0;
  return [major, minor, patch, dash === -1 ? 1 : 0];
}

function sortedVersionSubdirs(root: string, pathApi: typeof path.posix | typeof path.win32): string[] {
  try {
    return fs.readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => ({ name: entry.name, full: pathApi.join(root, entry.name), key: parseSemverKey(entry.name) }))
      .sort((left, right) => {
        if (left.key && right.key) {
          for (let i = 0; i < 4; i += 1) {
            if (right.key[i]! !== left.key[i]!) return right.key[i]! - left.key[i]!;
          }
        } else if (left.key || right.key) {
          return left.key ? -1 : 1;
        }
        return right.name.localeCompare(left.name);
      })
      .slice(0, 8)
      .map((entry) => entry.full);
  } catch {
    return [];
  }
}

function discoveredToolchainBinPaths(options: CliPathOptions): string[] {
  const platform = options.platform || process.platform;
  const pathApi = platformPath(platform);
  const candidates: string[] = [];
  if (platform === "win32") {
    candidates.push(
      pathApi.join(options.homeDir, ".volta", "bin"),
      pathApi.join(options.homeDir, ".bun", "bin"),
    );
  } else {
    candidates.push(
      pathApi.join(options.homeDir, ".volta", "bin"),
      pathApi.join(options.homeDir, ".local", "share", "mise", "shims"),
      pathApi.join(options.homeDir, ".asdf", "shims"),
      pathApi.join(options.homeDir, ".nodenv", "shims"),
      pathApi.join(options.homeDir, "Library", "Application Support", "fnm", "aliases", "default", "bin"),
      pathApi.join(options.homeDir, ".local", "share", "fnm", "aliases", "default", "bin"),
      pathApi.join(options.homeDir, ".fnm", "aliases", "default", "bin"),
      pathApi.join(options.homeDir, ".nvm", "current", "bin"),
      ...sortedVersionSubdirs(pathApi.join(options.homeDir, ".nvm", "versions", "node"), pathApi)
        .map((dir) => pathApi.join(dir, "bin")),
      pathApi.join(options.homeDir, "n", "bin"),
      pathApi.join(options.homeDir, ".npm-global", "bin"),
      pathApi.join(options.homeDir, ".npm-packages", "bin"),
      pathApi.join(options.homeDir, "Library", "pnpm"),
      pathApi.join(options.homeDir, ".local", "share", "pnpm"),
      pathApi.join(options.homeDir, ".bun", "bin"),
      pathApi.join(options.homeDir, ".yarn", "bin"),
      "/opt/homebrew/opt/node/bin",
      "/usr/local/opt/node/bin",
      "/opt/homebrew/sbin",
      "/opt/local/bin",
      pathApi.join(options.homeDir, ".nix-profile", "bin"),
    );
  }
  return candidates.filter(isExistingDir);
}

function isExistingFile(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

function userLocalDataDir(options: CliPathOptions): string {
  const platform = options.platform || process.platform;
  const pathApi = platformPath(platform);
  if (platform === "win32") {
    return options.localAppData?.trim() || pathApi.join(options.homeDir, "AppData", "Local");
  }
  if (platform === "darwin") {
    return pathApi.join(options.homeDir, "Library", "Application Support");
  }
  return options.xdgDataHome?.trim() || pathApi.join(options.homeDir, ".local", "share");
}

/** Mirrors Rust `native_launcher_dirs()` so desktop preset discovery sees
 * official-installer directories outside standard PATH entries. */
function nativeLauncherBinPaths(options: CliPathOptions): string[] {
  const platform = options.platform || process.platform;
  const pathApi = platformPath(platform);
  const local = userLocalDataDir(options);
  const candidates = [
    pathApi.join(local, "xmatrix", "codex", "current", "bin"),
    pathApi.join(local, "cursor-agent"),
    pathApi.join(options.homeDir, ".opencode", "bin"),
    pathApi.join(options.homeDir, ".kimi-code", "bin"),
    pathApi.join(options.homeDir, ".qoder", "bin"),
    pathApi.join(options.homeDir, ".qoder", "bin", "qodercli"),
  ];
  if (platform === "win32") {
    const programFiles = options.programFiles?.trim() || "C:\\Program Files";
    candidates.push(
      pathApi.join(local, "agy", "bin"),
      pathApi.join(local, "devin", "cli", "bin"),
      pathApi.join(options.homeDir, ".grok", "bin"),
      pathApi.join(local, "jcode", "bin"),
      pathApi.join(programFiles, "Kiro-Cli", "bin"),
      pathApi.join(programFiles, "Kiro-Cli"),
      pathApi.join(local, "hermes", "bin"),
      pathApi.join(local, "Programs", "TraeCLI", "bin"),
    );
  }
  return candidates.filter(isExistingDir);
}

export function defaultUserBinPaths(options: CliPathOptions): string[] {
  const platform = options.platform || process.platform;
  const pathApi = platformPath(platform);
  // Match Rust `common_user_bin_paths()` precedence: user-local bins precede
  // toolchain managers, native harness installers, and Homebrew/system bins so
  // a shadowed package-manager binary does not mask ~/.local/bin.
  return [
    pathApi.join(options.homeDir, ".cargo", "bin"),
    pathApi.join(options.homeDir, ".local", "bin"),
    pathApi.join(options.homeDir, "bin"),
    ...discoveredToolchainBinPaths(options),
    ...nativeLauncherBinPaths(options),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    "/usr/bin",
    "/bin",
    "/usr/sbin",
    "/sbin",
  ];
}

export function augmentPath(value: string | undefined, options: CliPathOptions): string {
  const platform = options.platform || process.platform;
  const delimiter = pathDelimiter(platform);
  const seen = new Set<string>();
  const parts = [...(value || "").split(delimiter), ...defaultUserBinPaths(options)]
    .map((part) => part.trim())
    .filter(Boolean)
    .filter((part) => {
      const key = platform === "win32" ? part.toLowerCase() : part;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  return parts.join(delimiter);
}

export function executableExists(
  executable: string,
  options: Pick<ResolveCliExecutableOptions, "platform" | "exists"> = {}
): boolean {
  if (!path.isAbsolute(executable) && options.platform !== "win32") {
    return true;
  }

  if (options.exists) {
    return options.exists(executable);
  }

  try {
    fs.accessSync(
      executable,
      options.platform === "win32" ? fs.constants.F_OK : fs.constants.X_OK
    );
    return true;
  } catch {
    return false;
  }
}

export function isDesktopExecutablePath(
  executable: string,
  options: Pick<ResolveCliExecutableOptions, "platform" | "desktopExecPath"> = {}
): boolean {
  const desktopExecPath = options.desktopExecPath;
  if (!desktopExecPath) {
    return false;
  }
  const platform = options.platform || process.platform;
  const pathApi = platformPath(platform);
  const candidate = pathApi.normalize(pathApi.resolve(executable));
  const desktop = pathApi.normalize(pathApi.resolve(desktopExecPath));
  return platform === "win32"
    ? candidate.toLowerCase() === desktop.toLowerCase()
    : candidate === desktop;
}

function windowsExecutableVariants(candidate: string): string[] {
  const ext = path.win32.extname(candidate);
  if (ext) {
    return [candidate];
  }
  return WINDOWS_EXECUTABLE_EXTENSIONS.map((suffix) => `${candidate}${suffix}`);
}

export function resolveWindowsExecutableFromPath(
  candidate: string,
  options: ResolveCliExecutableOptions
): string | null {
  const trimmed = candidate.trim();
  if (!trimmed) {
    return null;
  }

  const hasPathSeparator = trimmed.includes("\\") || trimmed.includes("/");
  const searchDirs = hasPathSeparator || path.win32.isAbsolute(trimmed)
    ? [""]
    : [
        ...(options.envPath || "").split(";"),
        ...defaultUserBinPaths({ ...options, platform: "win32" }),
      ];

  for (const searchDir of searchDirs) {
    if (!searchDir.trim() && !hasPathSeparator && !path.win32.isAbsolute(trimmed)) {
      continue;
    }
    const base = searchDir ? path.win32.join(searchDir, trimmed) : trimmed;
    for (const executable of windowsExecutableVariants(base)) {
      if (!executableExists(executable, { ...options, platform: "win32" })) {
        continue;
      }
      if (isDesktopExecutablePath(executable, { ...options, platform: "win32" })) {
        continue;
      }
      return executable;
    }
  }

  return null;
}

function isRunnableLauncherFile(
  candidate: string,
  options: Pick<ResolveCliExecutableOptions, "platform" | "exists">,
): boolean {
  if (options.exists) {
    return options.exists(candidate);
  }
  if (!isExistingFile(candidate)) {
    return false;
  }
  if (options.platform === "win32") {
    return true;
  }
  try {
    fs.accessSync(candidate, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function launcherStem(candidate: string, pathApi: typeof path.posix | typeof path.win32): string {
  return pathApi.basename(candidate).toLowerCase().replace(/\.(?:exe|cmd|bat)$/u, "");
}

function hasSiblingCursorAgent(
  candidate: string,
  options: ResolveCliExecutableOptions,
  pathApi: typeof path.posix | typeof path.win32,
): boolean {
  const dir = pathApi.dirname(candidate);
  const base = pathApi.join(dir, "cursor-agent");
  const variants = options.platform === "win32" ? windowsExecutableVariants(base) : [base];
  return variants.some((variant) => isRunnableLauncherFile(variant, options));
}

/** Return every matching executable for `launcherNames` along the augmented
 * PATH in precedence order, deduplicated so a caller can fall back to the next
 * copy when an earlier binary fails or times out. */
export function resolveLauncherCandidates(
  launcherNames: readonly string[],
  options: ResolveCliExecutableOptions & { presetId?: string },
): string[] {
  const platform = options.platform || process.platform;
  const pathApi = platformPath(platform);
  const delimiter = pathDelimiter(platform);
  const isCursor = options.presetId === "cursor";
  const orderedNames = isCursor
    ? [...launcherNames].sort((a, b) => Number(launcherStem(a, pathApi) !== "cursor-agent") - Number(launcherStem(b, pathApi) !== "cursor-agent"))
    : launcherNames;
  const searchDirs = augmentPath(options.envPath, options).split(delimiter).filter(Boolean);
  const seenNames = new Set<string>();
  const seenPaths = new Set<string>();
  const results: string[] = [];

  const pushIfRunnable = (candidate: string) => {
    if (!isRunnableLauncherFile(candidate, options)) return;
    if (isCursor && launcherStem(candidate, pathApi) === "agent" && !hasSiblingCursorAgent(candidate, options, pathApi)) {
      return;
    }
    if (options.desktopExecPath && isDesktopExecutablePath(candidate, { platform, desktopExecPath: options.desktopExecPath })) {
      return;
    }
    let resolved = pathApi.normalize(candidate);
    if (!options.exists) {
      try {
        resolved = fs.realpathSync(candidate);
      } catch {
        // Keep normalized path when realpath fails on a dangling/restricted link.
      }
    }
    const key = platform === "win32" ? resolved.toLowerCase() : resolved;
    if (seenPaths.has(key)) return;
    seenPaths.add(key);
    results.push(candidate);
  };

  for (const raw of orderedNames) {
    const launcher = raw.trim();
    if (!launcher) continue;
    const nameKey = platform === "win32" ? launcher.toLowerCase() : launcher;
    if (seenNames.has(nameKey)) continue;
    seenNames.add(nameKey);

    const hasSeparator = launcher.includes("/") || launcher.includes("\\") || pathApi.isAbsolute(launcher);
    const bases = hasSeparator ? [launcher] : searchDirs.map((dir) => pathApi.join(dir, launcher));
    for (const base of bases) {
      const variants = platform === "win32" ? windowsExecutableVariants(base) : [base];
      for (const variant of variants) {
        pushIfRunnable(variant);
      }
    }
  }
  return results;
}

// Matches the unified version regex across packages/protocol/src/agent-presets.json.
const PROBE_VERSION_TOKEN = /\bv?(\d+(?:\.\d+){1,3}(?:[-+][0-9A-Za-z.-]+)?)\b/u;

/** Extract a strict semver-like version token from `--version` output without
 * leaking surrounding stdout/stderr text. */
export function extractProbeVersion(output: string): string | undefined {
  const match = PROBE_VERSION_TOKEN.exec(output);
  const version = match?.[1];
  if (!version || version.length > 64) return undefined;
  return version;
}

export function resolveCliExecutable(options: ResolveCliExecutableOptions): string | null {
  const platform = options.platform || process.platform;
  for (const candidate of cliPathCandidates(options)) {
    if (platform === "win32") {
      const resolved = resolveWindowsExecutableFromPath(candidate, options);
      if (resolved) return resolved;
      continue;
    }
    if (executableExists(candidate, options)) return candidate;
  }
  return platform === "win32" ? null : "xmatrix";
}
