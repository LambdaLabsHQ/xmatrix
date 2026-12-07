import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

export function sha256Hex(value) {
  return createHash("sha256").update(value).digest("hex");
}

/**
 * Computes a deterministic SHA-256 over the Git tree entries of `paths` at `rev`,
 * stripping only `"version"` from `versionStampedManifests` so a `main` commit
 * and its stamped release commit yield the exact same key even in `fetch-depth: 1`
 * shallow checkouts.
 */
export function computeGitTreeContentKey({
  rev = "HEAD",
  paths,
  versionStampedManifests = new Set(),
  extra = {},
  cwd,
} = {}) {
  const git = (args) => execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const listing = git(["ls-tree", "-r", "--full-tree", rev, "--", ...paths]);
  const entries = listing
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const tab = line.indexOf("\t");
      if (tab === -1) throw new Error(`Unexpected git ls-tree line: ${line}`);
      const [mode, , oid] = line.slice(0, tab).split(" ");
      const filePath = line.slice(tab + 1);
      if (versionStampedManifests.has(filePath)) {
        const parsed = JSON.parse(git(["cat-file", "-p", oid]));
        const { version: _ignored, ...rest } = parsed;
        return `${mode} manifest:${sha256Hex(JSON.stringify(rest))} ${filePath}`;
      }
      return `${mode} ${oid} ${filePath}`;
    })
    .sort();
  if (!entries.length) {
    throw new Error(`No content input files found at revision ${rev}`);
  }
  return sha256Hex(JSON.stringify({ schema: 1, ...extra, entries }));
}
