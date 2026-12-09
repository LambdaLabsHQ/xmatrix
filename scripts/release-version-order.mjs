import { execFileSync } from "node:child_process";

const releaseTagPattern = /^(cli|desktop|android|xmatrix)-v(.+)$/;
const semverPattern =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

export function parseSemver(version) {
  const match = version.match(semverPattern);
  if (!match) {
    throw new Error(`Invalid version '${version}'. Expected semver like 1.2.3.`);
  }

  const prerelease = match[4]?.split(".") ?? [];
  for (const identifier of prerelease) {
    if (
      /^\d+$/.test(identifier) &&
      identifier.length > 1 &&
      identifier.startsWith("0")
    ) {
      throw new Error(
        `Invalid version '${version}'. Numeric prerelease identifiers must not have leading zeroes.`,
      );
    }
  }

  return {
    core: [BigInt(match[1]), BigInt(match[2]), BigInt(match[3])],
    prerelease,
  };
}

export function assertSemver(version) {
  parseSemver(version);
}

// A release is a stable `X.Y.Z` or a beta `X.Y.Z-beta.N` that precedes the
// stable `X.Y.Z`. The version alone says which channel it belongs to: no
// workflow input, GitHub prerelease flag or channel pointer decides that.
const releaseVersionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-beta\.([1-9]\d*))?$/;
// A production release tag is `xmatrix-vX.Y.Z` (stable wave 1),
// `xmatrix-vX.Y.Z+wave.N` (stable wave N >= 2 for remaining components of the
// same stable version), or `xmatrix-vX.Y.Z-beta.N` (beta).
const releaseTagVersionPattern =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:(?:-beta\.([1-9]\d*))|(?:\+wave\.([2-9]\d*|1\d+)))?$/;

/** "stable" for `X.Y.Z`, "beta" for `X.Y.Z-beta.N`; throws for any other version. */
export function releaseChannel(version) {
  const match = releaseVersionPattern.exec(version ?? "");
  if (!match) {
    throw new Error(
      `Invalid release version '${version ?? ""}'. Expected X.Y.Z (stable) or X.Y.Z-beta.N (beta).`,
    );
  }
  return match[4] === undefined ? "stable" : "beta";
}

/** The stable `X.Y.Z` a release version is, or precedes. */
export function releaseCore(version) {
  releaseChannel(version);
  return version.split("-")[0];
}

/** A production release tag: `xmatrix-v` and a release version (or stable `+wave.N`). */
export const RELEASE_TAG_PATTERN = new RegExp(`^xmatrix-v${releaseTagVersionPattern.source.slice(1)}`, "u");

/**
 * Parse a production release tag into its canonical product version (`X.Y.Z` or
 * `X.Y.Z-beta.N`), channel (`stable` or `beta`), core (`X.Y.Z`), and wave
 * (`1` for primary tags, `>= 2` for stable `+wave.N` tags).
 */
export function parseReleaseTag(tag) {
  const match = RELEASE_TAG_PATTERN.exec(tag ?? "");
  if (!match) {
    throw new Error(
      `Invalid production tag '${tag ?? ""}'. Expected xmatrix-vMAJOR.MINOR.PATCH (stable), ` +
        "xmatrix-vMAJOR.MINOR.PATCH+wave.N (stable wave >= 2), or xmatrix-vMAJOR.MINOR.PATCH-beta.N (beta).",
    );
  }
  const core = `${match[1]}.${match[2]}.${match[3]}`;
  const beta = match[4];
  const wave = match[5] ? Number(match[5]) : 1;
  const version = beta !== undefined ? `${core}-beta.${beta}` : core;
  return {
    tag,
    version,
    core,
    channel: beta !== undefined ? "beta" : "stable",
    wave,
  };
}

/** Canonical production tag for a release version and wave number. */
export function releaseTagForVersion(version, wave = 1) {
  const channel = releaseChannel(version);
  if (!Number.isSafeInteger(wave) || wave < 1) {
    throw new Error(`Invalid release wave '${wave}'. Expected a positive integer.`);
  }
  if (wave > 1 && channel !== "stable") {
    throw new Error(`Wave releases belong to stable versions, not ${version}`);
  }
  return wave === 1 ? `xmatrix-v${version}` : `xmatrix-v${version}+wave.${wave}`;
}

/** Order production release tags by SemVer version, breaking same-version ties by wave. */
export function compareReleaseTags(leftTag, rightTag) {
  const left = parseReleaseTag(leftTag);
  const right = parseReleaseTag(rightTag);
  const versionDiff = compareSemver(left.version, right.version);
  if (versionDiff !== 0) return versionDiff;
  return left.wave - right.wave;
}

export function compareSemver(left, right) {
  const parsedLeft = parseSemver(left);
  const parsedRight = parseSemver(right);

  for (let index = 0; index < parsedLeft.core.length; index += 1) {
    if (parsedLeft.core[index] < parsedRight.core[index]) return -1;
    if (parsedLeft.core[index] > parsedRight.core[index]) return 1;
  }

  if (parsedLeft.prerelease.length === 0 && parsedRight.prerelease.length === 0) return 0;
  if (parsedLeft.prerelease.length === 0) return 1;
  if (parsedRight.prerelease.length === 0) return -1;

  const identifierCount = Math.max(
    parsedLeft.prerelease.length,
    parsedRight.prerelease.length,
  );
  for (let index = 0; index < identifierCount; index += 1) {
    const leftIdentifier = parsedLeft.prerelease[index];
    const rightIdentifier = parsedRight.prerelease[index];
    if (leftIdentifier === undefined) return -1;
    if (rightIdentifier === undefined) return 1;
    if (leftIdentifier === rightIdentifier) continue;

    const leftIsNumeric = /^\d+$/.test(leftIdentifier);
    const rightIsNumeric = /^\d+$/.test(rightIdentifier);
    if (leftIsNumeric && rightIsNumeric) {
      return BigInt(leftIdentifier) < BigInt(rightIdentifier) ? -1 : 1;
    }
    if (leftIsNumeric) return -1;
    if (rightIsNumeric) return 1;
    return leftIdentifier < rightIdentifier ? -1 : 1;
  }

  return 0;
}

export function highestReleaseTag(tagNames) {
  let highest = null;
  for (const tag of tagNames) {
    const match = tag.match(releaseTagPattern);
    if (!match) continue;

    try {
      parseSemver(match[2]);
    } catch {
      continue;
    }

    if (!highest || compareSemver(match[2], highest.version) > 0) {
      highest = { tag, version: match[2] };
    }
  }
  return highest;
}

export function validateReleaseVersionOrder({
  currentVersion,
  baselineVersion,
  baselineLabel = "the comparison ref",
  tagNames = [],
  requireNewVersion = false,
  allowStableWave = false,
}) {
  assertSemver(currentVersion);

  if (baselineVersion) {
    assertSemver(baselineVersion);
    const baselineComparison = compareSemver(currentVersion, baselineVersion);
    if (baselineComparison < 0) {
      throw new Error(
        `Release version downgrade detected: version.json is ${currentVersion}, ` +
          `but ${baselineLabel} uses ${baselineVersion}. ` +
          "Bump the release version before merging or publishing.",
      );
    }
    // requireNewVersion no longer demands a strict train bump on every release
    // workflow fire. Same version as the comparison ref is allowed so a failed
    // pre-publish attempt can retry; published releases stay immutable in the
    // GitHub publication policy. The flag remains for workflow compatibility.
    void requireNewVersion;
  }

  const effectiveTags =
    allowStableWave && releaseChannel(currentVersion) === "stable"
      ? tagNames.filter((tag) => {
          const match = tag.match(releaseTagPattern);
          if (!match) return false;
          try {
            return parseSemver(match[2]).prerelease.length === 0;
          } catch {
            return false;
          }
        })
      : tagNames;

  const highestTag = highestReleaseTag(effectiveTags);
  if (highestTag && compareSemver(currentVersion, highestTag.version) < 0) {
    throw new Error(
      `Release version downgrade detected: version.json is ${currentVersion}, ` +
        `but published tag ${highestTag.tag} is ${highestTag.version}. ` +
        "Bump the release version before merging or publishing.",
    );
  }

  return { highestTag };
}

function runGit(rootDir, args) {
  return execFileSync("git", args, {
    cwd: rootDir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

/**
 * Release tags, optionally only those in HEAD's history. Releases are cut as
 * release commits off main, so main's own version.json is only ever compared
 * with the releases it contains; a release request still compares against all.
 */
export function listReleaseTags(rootDir, { mergedOnly = false } = {}) {
  const output = runGit(rootDir, [
    "tag",
    ...(mergedOnly ? ["--merged", "HEAD"] : []),
    "--list",
    "cli-v*",
    "desktop-v*",
    "android-v*",
    "xmatrix-v*",
  ]);
  return output ? output.split(/\r?\n/) : [];
}

export function readVersionAtRef(rootDir, ref) {
  const commit = runGit(rootDir, [
    "rev-parse",
    "--verify",
    "--end-of-options",
    `${ref}^{commit}`,
  ]);
  if (!/^[0-9a-f]{40,64}$/i.test(commit)) {
    throw new Error(`Could not resolve comparison ref '${ref}' to a commit.`);
  }

  const versionJson = runGit(rootDir, ["show", `${commit}:version.json`]);
  const version = JSON.parse(versionJson).version;
  assertSemver(version);
  return version;
}
