const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

let augmentPath;
let extractProbeVersion;
let resolveCliExecutable;
let resolveLauncherCandidates;
let resolveWindowsExecutableFromPath;

test.before(async () => {
  const loaded = await import("./cli-executable.ts");
  augmentPath = loaded.augmentPath;
  extractProbeVersion = loaded.extractProbeVersion;
  resolveCliExecutable = loaded.resolveCliExecutable;
  resolveLauncherCandidates = loaded.resolveLauncherCandidates;
  resolveWindowsExecutableFromPath = loaded.resolveWindowsExecutableFromPath;
});

function windowsExists(paths) {
  const normalized = new Set(paths.map((candidate) => candidate.toLowerCase()));
  return (candidate) => normalized.has(candidate.toLowerCase());
}

test("Windows CLI resolver rejects the desktop executable from PATH", () => {
  const desktopExe = "C:\\Program Files\\xMatrix\\xMatrix.exe";
  const resolved = resolveCliExecutable({
    platform: "win32",
    homeDir: "C:\\Users\\Yuexi",
    envPath: "C:\\Program Files\\xMatrix",
    desktopExecPath: desktopExe,
    exists: windowsExists([desktopExe]),
  });

  assert.equal(resolved, null);
});

test("Windows CLI resolver finds the user CLI before PATH fallbacks", () => {
  const userCli = "C:\\Users\\Yuexi\\.local\\bin\\xmatrix.exe";
  const desktopExe = "C:\\Program Files\\xMatrix\\xMatrix.exe";
  const resolved = resolveCliExecutable({
    platform: "win32",
    homeDir: "C:\\Users\\Yuexi",
    envPath: "C:\\Program Files\\xMatrix",
    desktopExecPath: desktopExe,
    exists: windowsExists([desktopExe, userCli]),
  });

  assert.equal(resolved, userCli);
});

test("Windows PATH search skips desktop executable and returns later real CLI", () => {
  const desktopExe = "C:\\Program Files\\xMatrix\\xMatrix.exe";
  const userCli = "C:\\Tools\\xmatrix.exe";
  const resolved = resolveWindowsExecutableFromPath("xmatrix", {
    platform: "win32",
    homeDir: "C:\\Users\\Yuexi",
    envPath: "C:\\Program Files\\xMatrix;C:\\Tools",
    desktopExecPath: desktopExe,
    exists: windowsExists([desktopExe, userCli]),
  });

  assert.equal(resolved, userCli);
});

test("Windows PATH augmentation uses semicolons and deduplicates case-insensitively", () => {
  const value = augmentPath("C:\\Users\\Yuexi\\.local\\bin;c:\\users\\yuexi\\.LOCAL\\bin", {
    platform: "win32",
    homeDir: "C:\\Users\\Yuexi",
  });

  assert.equal(value.includes(";"), true);
  assert.equal(
    value.toLowerCase().split(";").filter((part) => part === "c:\\users\\yuexi\\.local\\bin").length,
    1
  );
});

test("Unix PATH augmentation discovers existing nvm and volta bin directories in semver order", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-desktop-path-"));
  try {
    const v20 = path.join(home, ".nvm", "versions", "node", "v20.18.1", "bin");
    const v22 = path.join(home, ".nvm", "versions", "node", "v22.14.0", "bin");
    const volta = path.join(home, ".volta", "bin");
    fs.mkdirSync(v20, { recursive: true });
    fs.mkdirSync(v22, { recursive: true });
    fs.mkdirSync(volta, { recursive: true });

    const parts = augmentPath("/usr/bin", { platform: "darwin", homeDir: home }).split(":");
    assert.ok(parts.includes(volta));
    assert.ok(parts.includes(v22));
    assert.ok(parts.includes(v20));
    assert.ok(parts.indexOf(v22) < parts.indexOf(v20));
    assert.equal(parts.includes(path.join(home, ".asdf", "shims")), false);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("Unix PATH augmentation places ~/.local/bin before toolchains and Homebrew and includes native installer dirs", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-desktop-order-"));
  try {
    const localBin = path.join(home, ".local", "bin");
    const volta = path.join(home, ".volta", "bin");
    const opencode = path.join(home, ".opencode", "bin");
    const codexNative = path.join(home, "Library", "Application Support", "xmatrix", "codex", "current", "bin");
    fs.mkdirSync(localBin, { recursive: true });
    fs.mkdirSync(volta, { recursive: true });
    fs.mkdirSync(opencode, { recursive: true });
    fs.mkdirSync(codexNative, { recursive: true });

    const parts = augmentPath("", { platform: "darwin", homeDir: home }).split(":");
    assert.ok(parts.includes(opencode));
    assert.ok(parts.includes(codexNative));
    assert.ok(parts.indexOf(localBin) < parts.indexOf(volta));
    assert.ok(parts.indexOf(localBin) < parts.indexOf("/opt/homebrew/bin"));
    assert.ok(parts.indexOf(volta) < parts.indexOf("/opt/homebrew/bin"));
    assert.ok(parts.indexOf(opencode) < parts.indexOf("/opt/homebrew/bin"));
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("resolveLauncherCandidates returns ordered fallback executables, deduplicates names and symlinks, and skips non-executable files", () => {
  if (process.platform === "win32") return;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-desktop-candidates-"));
  try {
    const home = path.join(root, "home");
    const localBin = path.join(home, ".local", "bin");
    const extraDir = path.join(root, "extra");
    const aliasDir = path.join(root, "alias");
    fs.mkdirSync(localBin, { recursive: true });
    fs.mkdirSync(extraDir, { recursive: true });
    fs.mkdirSync(aliasDir, { recursive: true });

    const localCodex = path.join(localBin, "codex");
    const extraCodex = path.join(extraDir, "codex");
    const symlinkCodex = path.join(aliasDir, "codex");
    const nonExec = path.join(localBin, "broken");
    fs.writeFileSync(localCodex, "#!/bin/sh\necho local\n", { mode: 0o755 });
    fs.writeFileSync(extraCodex, "#!/bin/sh\necho extra\n", { mode: 0o755 });
    fs.symlinkSync(localCodex, symlinkCodex);
    fs.writeFileSync(nonExec, "not executable\n", { mode: 0o644 });

    const candidates = resolveLauncherCandidates(["codex", "codex", "broken"], {
      platform: "darwin",
      homeDir: home,
      envPath: `${aliasDir}:${extraDir}`,
    });
    assert.deepEqual(candidates, [symlinkCodex, extraCodex]);

    const defaultOrder = resolveLauncherCandidates(["codex"], {
      platform: "darwin",
      homeDir: home,
      envPath: "",
    });
    assert.equal(defaultOrder[0], localCodex);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("extractProbeVersion returns strict version tokens without surrounding output", () => {
  assert.equal(extractProbeVersion("codex-cli 0.177.3\n"), "0.177.3");
  assert.equal(extractProbeVersion("opencode v2.6.4"), "2.6.4");
  assert.equal(extractProbeVersion("2026.12.15-99da7c2"), "2026.12.15-99da7c2");
  assert.equal(extractProbeVersion("tool 1.2+build.9"), "1.2+build.9");
  assert.equal(extractProbeVersion("tool 1.2.3.4"), "1.2.3.4");
  assert.equal(extractProbeVersion("warning: something\nclaude 2.1.352 (Claude Code)"), "2.1.352");
  assert.equal(extractProbeVersion("no version here"), undefined);
  assert.equal(extractProbeVersion(`1.0.0-${"a".repeat(70)}`), undefined);
});

test("resolveLauncherCandidates prefers cursor-agent and ignores unrelated bare agent binaries", () => {
  if (process.platform === "win32") return;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-desktop-cursor-"));
  try {
    const home = path.join(root, "home");
    const otherBin = path.join(root, "other");
    const cursorBin = path.join(root, "cursor");
    fs.mkdirSync(home, { recursive: true });
    fs.mkdirSync(otherBin, { recursive: true });
    fs.mkdirSync(cursorBin, { recursive: true });

    const unrelatedAgent = path.join(otherBin, "agent");
    const cursorAgent = path.join(cursorBin, "cursor-agent");
    const cursorAlias = path.join(cursorBin, "agent");
    fs.writeFileSync(unrelatedAgent, "#!/bin/sh\necho other\n", { mode: 0o755 });
    fs.writeFileSync(cursorAgent, "#!/bin/sh\necho cursor\n", { mode: 0o755 });
    fs.writeFileSync(cursorAlias, "#!/bin/sh\necho cursor-alias\n", { mode: 0o755 });

    const candidates = resolveLauncherCandidates(["agent", "cursor-agent"], {
      presetId: "cursor",
      platform: "darwin",
      homeDir: home,
      envPath: `${otherBin}:${cursorBin}`,
    });
    assert.deepEqual(candidates, [cursorAgent, cursorAlias]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
