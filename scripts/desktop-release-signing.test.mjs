import { parse } from "yaml";
import { assert, fs, path, test, rootDir, readRepoFile, spawnSync, withTempDir } from "./script-test-fixture.mjs";
const signingPreparation = readRepoFile("scripts/macos-signing-keychain.sh");
const workflow = readRepoFile(".github/workflows/desktop-release.yml");

test("macOS desktop releases use one isolated keychain for the pinned complete chain", () => {
  const chainStep = workflow.indexOf(
    "name: Prepare isolated Developer ID signing keychain",
  );
  const buildStep = workflow.indexOf("name: Build signed macOS apps (arm64, x64)");

  assert.notEqual(chainStep, -1);
  assert.match(workflow, /source scripts\/macos-signing-keychain\.sh/u);
  assert.match(workflow, /prepare_developer_id_keychain "\$certificate" "\$intermediate" "\$keychain" "\$keychain_password"/u);
  assert.ok(chainStep < buildStep);
  assert.ok(signingPreparation.includes("https://www.apple.com/certificateauthority/DeveloperIDG2CA.cer"));
  assert.match(
    signingPreparation,
    /f16cd3c54c7f83cea4bf1a3e6a0819c8aaa8e4a1528fd144715f350643d2df3a/,
  );
  assert.match(signingPreparation, /security import "\$intermediate" -k "\$keychain"/);
  assert.match(signingPreparation, /security import "\$certificate" -k "\$keychain"/);
  assert.match(workflow, /echo "CSC_KEYCHAIN=\$keychain" >> "\$GITHUB_ENV"/);
  assert.match(signingPreparation, /macos-keychain-search-list\.sh add "\$keychain"/);
  const macBuild = workflow.slice(
    workflow.indexOf("name: Build signed macOS apps (arm64, x64)"),
    workflow.indexOf("name: Verify macOS app signing identity"),
  );
  const packaging = workflow.slice(
    workflow.indexOf("name: Package macOS artifacts"),
    workflow.indexOf("name: Stage stable macOS release assets on runner"),
  );
  for (const step of [macBuild, packaging]) {
    assert.match(step, /unset CSC_LINK CSC_KEY_PASSWORD/);
  }
  const macosRelease = workflow.slice(
    workflow.indexOf("\n  release:\n"),
    workflow.indexOf("\n  windows-release:\n"),
  );
  // One app per architecture, never a universal build: each carries its own
  // CLI seed, and the updater feed picks the file by architecture.
  for (const arch of ["arm64", "x64"]) {
    for (const extension of ["dmg", "zip", "dmg.blockmap", "zip.blockmap"]) {
      assert.ok(macosRelease.includes(`"xMatrix-$version-${arch}.${extension}"`), `${arch} ${extension} is never staged`);
    }
  }
  assert.doesNotMatch(macosRelease, /--universal/u);
  assert.match(workflow, /name: Remove isolated Developer ID signing keychain/);
  assert.match(workflow, /macos-keychain-search-list\.sh remove "\$CSC_KEYCHAIN"/);
  assert.match(workflow, /security delete-keychain "\$CSC_KEYCHAIN"/);
  assert.doesNotMatch(workflow, /login\.keychain-db/);
});

test("macOS desktop releases use resilient checksum-aware binary mirrors and caches", () => {
  assert.match(
    workflow,
    /ELECTRON_MIRROR: https:\/\/npmmirror\.com\/mirrors\/electron\//,
  );
  assert.match(
    workflow,
    /ELECTRON_BUILDER_BINARIES_MIRROR: https:\/\/npmmirror\.com\/mirrors\/electron-builder-binaries\//,
  );
  assert.doesNotMatch(workflow, /rm -rf "\$HOME\/Library\/Caches\/electron"/);
  assert.doesNotMatch(
    workflow,
    /rm -rf "\$HOME\/Library\/Caches\/electron-builder"/,
  );
  assert.doesNotMatch(workflow, /rm -rf "\$HOME\/Library\/pnpm"/);

  // One install policy for the macOS CLI and Desktop release jobs.
  const macosInstall = fs.readFileSync(
    path.join(rootDir, ".github", "actions", "macos-pnpm-install", "action.yml"),
    "utf8",
  );
  assert.match(macosInstall, /pnpm_config_fetch_timeout: "\d+"/);
  assert.match(macosInstall, /pnpm_config_fetch_retries: "\d+"/);
  assert.doesNotMatch(macosInstall, /unset .*PROXY|NO_PROXY=["']?\*/);
  assert.match(workflow, /name: Install dependencies\n\s+uses: \.\/\.github\/actions\/macos-pnpm-install/);
  assert.doesNotMatch(workflow, /pnpm store prune/);
  const cliBuild = fs.readFileSync(
    path.join(rootDir, ".github", "workflows", "cli-build.yml"),
    "utf8",
  );
  // CLI build jobs upload via zero-dependency scripts/r2-sigv4.mjs and never install npm deps.
  assert.doesNotMatch(cliBuild, /uses: \.\/\.github\/actions\/macos-pnpm-install|\bpnpm install\s+--/u);

  const packageStart = workflow.indexOf("name: Package macOS artifacts");
  const packageEnd = workflow.indexOf("name: Stage stable macOS release assets on runner");
  assert.ok(packageStart >= 0);
  assert.ok(packageEnd > packageStart);
  const packageStep = workflow.slice(packageStart, packageEnd);
  assert.equal(
    (
      packageStep.match(
        /ELECTRON_MIRROR="\$ELECTRON_BUILDER_BINARIES_MIRROR" \\\s+pnpm exec electron-builder --mac dmg zip/g,
      ) ?? []
    ).length,
    1,
  );
});

test("desktop release checks the host's signed CLI seed before starting the native app", async () => {
  const release = parse(workflow).jobs.release;
  const probe = release.steps.find((step) => step.id === "native_seed");
  assert.ok(probe, "the release must verify a native CLI on either Mac host");
  await withTempDir("desktop-native-seed-", async (root) => {
    const envFile = path.join(root, "env");
    for (const arch of ["arm64", "x64"]) {
      fs.mkdirSync(path.join(root, arch));
      fs.writeFileSync(path.join(root, arch, "xmatrix"),
        `#!/bin/sh
test "$1" = --version || exit 1
echo "xmatrix 1.0.0-${arch}"
`, { mode: 0o755 });
    }
    const run = (host, target) => spawnSync("bash", ["-c", probe.run], {
      encoding: "utf8",
      env: { PATH: process.env.PATH, GITHUB_ENV: envFile, CLI_SEED_ROOT: root, RUNNER_ARCH: host, DESKTOP_VERSION: `1.0.0-${target}` },
    });
    for (const [host, target] of [["ARM64", "arm64"], ["X64", "x64"]]) {
      fs.writeFileSync(envFile, "");
      const result = run(host, target);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(fs.readFileSync(envFile, "utf8").trim(), `DESKTOP_NATIVE_ARCH=${target}`);
      assert.notEqual(run(host, "wrong").status, 0);
    }
    assert.notEqual(run("unsupported", "x64").status, 0);
  });
});
