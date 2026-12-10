import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  assertSemver,
  compareSemver,
  parseReleaseTag,
  RELEASE_TAG_PATTERN,
} from "./release-version-order.mjs";

const NOTES_MARKER = "<!-- xmatrix-release-notes:v1 -->";
const MAX_AUTHORED_NOTES_BYTES = 32_768;

/**
 * Canonical per-surface release note parts under `docs/releases/<version>/`.
 * Surfaces are composed by allowlist rather than section-heading denylists so
 * each store/distribution channel only ever receives its own relevant notes.
 */
export const RELEASE_NOTE_PARTS = Object.freeze([
  Object.freeze({ file: "summary.md", heading: null }),
  Object.freeze({ file: "ios.md", heading: "iOS" }),
  Object.freeze({ file: "android.md", heading: "Android" }),
  Object.freeze({ file: "web.md", heading: "Website" }),
  Object.freeze({ file: "desktop.md", heading: "Desktop" }),
  Object.freeze({ file: "cli.md", heading: "CLI and daemon" }),
  Object.freeze({ file: "hub.md", heading: "Hub and automation" }),
  Object.freeze({ file: "notes.md", heading: "Compatibility and notes" }),
]);

export const RELEASE_NOTE_PART_FILES = Object.freeze(RELEASE_NOTE_PARTS.map((part) => part.file));

export const RELEASE_NOTE_SURFACES = Object.freeze({
  full: RELEASE_NOTE_PART_FILES,
  ios: Object.freeze(["ios.md", "web.md"]),
  android: Object.freeze(["android.md", "web.md"]),
});

/** Validate one part file inside `docs/releases/<version>/<fileName>`. */
export function validateReleaseNotePart(version, fileName, rawText) {
  assertSemver(version);
  if (!RELEASE_NOTE_PART_FILES.includes(fileName)) {
    throw new Error(`Unsupported release notes part 'docs/releases/${version}/${fileName}'. Allowed: ${RELEASE_NOTE_PART_FILES.join(", ")}.`);
  }
  const text = String(rawText ?? "").replace(/\r\n/gu, "\n");
  const body = text.trim();
  if (!body || Buffer.byteLength(text) > MAX_AUTHORED_NOTES_BYTES || /<!--\s*xmatrix-release-/u.test(text)) {
    throw new Error(`docs/releases/${version}/${fileName} must contain user-facing changes, fit 32 KiB and contain no release control markers`);
  }
  if (/^#\s+/u.test(body)) {
    throw new Error(`docs/releases/${version}/${fileName} must not start with a top-level '# ' heading`);
  }
  return body;
}

/** Validate and compose a map of `{ [fileName]: rawText }` for `surface` (`full`, `ios`, `android`). */
export function composeReleaseNoteParts(version, parts, surface = "full") {
  assertSemver(version);
  const surfaceFiles = RELEASE_NOTE_SURFACES[surface];
  if (!surfaceFiles) {
    throw new Error(`Unknown release notes surface '${surface}'. Expected ${Object.keys(RELEASE_NOTE_SURFACES).join(", ")}.`);
  }
  const entries = Object.entries(parts ?? {});
  if (!entries.length) {
    throw new Error(`Missing release notes: docs/releases/${version}/. Write and merge docs/releases/${version}/<part>.md on main before requesting stable.`);
  }
  let totalBytes = 0;
  const validated = new Map();
  for (const [fileName, rawText] of entries) {
    totalBytes += Buffer.byteLength(String(rawText ?? "").replace(/\r\n/gu, "\n"));
    validated.set(fileName, validateReleaseNotePart(version, fileName, rawText));
  }
  if (totalBytes > MAX_AUTHORED_NOTES_BYTES) {
    throw new Error(`docs/releases/${version}/ total size exceeds 32 KiB`);
  }
  const sections = [];
  for (const part of RELEASE_NOTE_PARTS) {
    if (!surfaceFiles.includes(part.file)) continue;
    const body = validated.get(part.file);
    if (!body) continue;
    sections.push(part.heading && !/^##\s+/u.test(body) ? `## ${part.heading}\n\n${body}` : body);
  }
  if (!sections.length) {
    throw new Error(`docs/releases/${version}/ has no release note parts for surface '${surface}'`);
  }
  return sections.join("\n\n");
}

/** Read every part file under `docs/releases/<version>/` from `revision` or the working tree. */
export function readReleaseNoteParts(root, version, revision) {
  assertSemver(version);
  const dir = `docs/releases/${version}`;
  const parts = {};
  if (revision) {
    let listing;
    try {
      listing = execFileSync("git", ["ls-tree", "-z", "--name-only", `${revision}:${dir}`], {
        cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
      });
    } catch {
      throw new Error(`Missing release notes: ${dir}/. Write and merge ${dir}/<part>.md on main before requesting stable.`);
    }
    const files = listing.split("\0").filter(Boolean);
    if (!files.length) {
      throw new Error(`Missing release notes: ${dir}/. Write and merge ${dir}/<part>.md on main before requesting stable.`);
    }
    for (const fileName of files) {
      if (!RELEASE_NOTE_PART_FILES.includes(fileName)) {
        throw new Error(`Unsupported release notes part '${dir}/${fileName}'. Allowed: ${RELEASE_NOTE_PART_FILES.join(", ")}.`);
      }
      parts[fileName] = execFileSync("git", ["show", `${revision}:${dir}/${fileName}`], {
        cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
      });
    }
    return parts;
  }
  let entries;
  try {
    entries = readdirSync(path.join(root, dir), { withFileTypes: true });
  } catch {
    throw new Error(`Missing release notes: ${dir}/. Write and merge ${dir}/<part>.md on main before requesting stable.`);
  }
  for (const entry of entries) {
    if (!entry.isFile() || !RELEASE_NOTE_PART_FILES.includes(entry.name)) {
      throw new Error(`Unsupported release notes entry '${dir}/${entry.name}'. Allowed files: ${RELEASE_NOTE_PART_FILES.join(", ")}.`);
    }
    parts[entry.name] = readFileSync(path.join(root, dir, entry.name), "utf8");
  }
  if (!Object.keys(parts).length) {
    throw new Error(`Missing release notes: ${dir}/. Write and merge ${dir}/<part>.md on main before requesting stable.`);
  }
  return parts;
}

/** Read, validate and compose full authored stable notes from `revision` (or the working tree). */
export function authoredReleaseNotes(root, version, revision) {
  return composeReleaseNoteParts(version, readReleaseNoteParts(root, version, revision), "full");
}

const RATE_LIMIT_DELAY_CAP_MS = 60_000;
const RELEASE_NOTES_ATTEMPTS = 4;

function responseHeader(response, name) {
  return response?.headers?.get?.(name) ?? null;
}

/**
 * How long to wait before repeating a refused GitHub read, or null when the
 * refusal is final. GitHub throttles with 429, or with 403 carrying rate-limit
 * evidence (primary: remaining 0 and reset; secondary: Retry-After or a rate
 * limit message). A 403 without that evidence is a permission refusal, so
 * retrying it would only delay the failure.
 */
export function githubRetryDelayMs(response, body, attempt) {
  if (!response) return Math.min(RATE_LIMIT_DELAY_CAP_MS, 1_000 * 2 ** attempt);
  const retryAfter = Number(responseHeader(response, "retry-after"));
  if (Number.isFinite(retryAfter) && retryAfter > 0) {
    return Math.min(RATE_LIMIT_DELAY_CAP_MS, retryAfter * 1_000);
  }
  if (response.status === 429 || response.status >= 500) {
    return Math.min(RATE_LIMIT_DELAY_CAP_MS, 1_000 * 2 ** attempt);
  }
  if (response.status !== 403) return null;
  const reset = Number(responseHeader(response, "x-ratelimit-reset"));
  if (responseHeader(response, "x-ratelimit-remaining") === "0" && Number.isFinite(reset) && reset > 0) {
    return Math.max(1_000, Math.min(RATE_LIMIT_DELAY_CAP_MS, reset * 1_000 - Date.now()));
  }
  if (/rate limit|secondary rate|abuse/iu.test(body ?? "")) {
    return Math.min(RATE_LIMIT_DELAY_CAP_MS, 1_000 * 2 ** attempt);
  }
  return null;
}

export async function generatedBetaReleaseNotes({
  repository, tag, token, attempts = RELEASE_NOTES_ATTEMPTS,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  const version = tag.replace(/^xmatrix-v/u, "");
  assertSemver(version);
  const api = async (suffix, body) => {
    for (let attempt = 0; ; attempt++) {
      let response;
      let text = "";
      try {
        const url = new URL(`https://api.github.com/repos/${repository}/releases${suffix}`);
        if (!body) url.searchParams.set("_xmatrix_read", randomUUID());
        response = await fetch(url.toString(), {
          method: body ? "POST" : "GET",
          headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json", "Cache-Control": "no-cache" },
          cache: "no-store",
          ...(body ? { body: JSON.stringify(body) } : {}),
          signal: AbortSignal.timeout(15_000),
        });
        if (response.ok) return await response.json();
        text = await response.text().catch(() => "");
      } catch (error) {
        if (error instanceof SyntaxError) throw error;
        if (attempt + 1 >= attempts) throw error;
        await sleep(githubRetryDelayMs(undefined, "", attempt));
        continue;
      }
      const delay = attempt + 1 >= attempts ? null : githubRetryDelayMs(response, text, attempt);
      if (delay === null) {
        const detail = text.trim().slice(0, 300);
        throw new Error(`Reading release notes failed (${response.status})${detail ? `: ${detail}` : ""}`);
      }
      await sleep(delay);
    }
  };
  // GitHub's implicit baseline can start at the first public commit when tags
  // are stamped siblings. Name the preceding published version explicitly.
  const releases = await api("?per_page=100");
  const previous = releases.filter((release) => !release.draft && RELEASE_TAG_PATTERN.test(release.tag_name) &&
    compareSemver(parseReleaseTag(release.tag_name).version, version) < 0)
    .sort((left, right) => compareSemver(parseReleaseTag(right.tag_name).version, parseReleaseTag(left.tag_name).version))[0];
  if (!previous && releases.length) throw new Error(`No published release baseline found before ${tag}`);
  const generated = await api("/generate-notes", { tag_name: tag, ...(previous ? { previous_tag_name: previous.tag_name } : {}) });
  return generated.body;
}

export function composeReleaseNotes({ notes, receipt }) {
  if (!notes?.trim() || notes.length > 100_000 || /<!--\s*xmatrix-release-/u.test(notes)) {
    throw new Error("Release notes must contain bounded text without release control markers");
  }
  return `${NOTES_MARKER}\n${notes.trim()}\n\n## Deployment receipt\n\n${receipt.trim()}`;
}

/** Apple normalizes LF to CRLF when checking the 4,000-character What's New limit. */
export function appleTextLength(text) {
  return [...text].length + (text.match(/\n/gu)?.length ?? 0);
}

/**
 * App Store / Play Store release notes are plain text: Apple refuses the whole
 * version write with HTTP 409 when it sees anything shaped like markup, such as
 * `<words>` in a command example. Headings, emphasis, code spans and links
 * become their text, and angle brackets become single guillemets.
 */
export function plainStoreText(markdown) {
  return markdown
    .replace(/^#{1,6}\s+/gmu, "")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/gu, "$1 ($2)")
    .replace(/(\*\*|__)(.+?)\1/gu, "$2")
    .replace(/`([^`]+)`/gu, "$1")
    .replace(/</gu, "‹")
    .replace(/>/gu, "›");
}

/** Apple's What's New field is plain text composed only from `ios.md` + `web.md`, bounded to 4,000 CRLF chars. */
export function appStoreReleaseNotes(root, version, revision) {
  const notes = plainStoreText(composeReleaseNoteParts(version, readReleaseNoteParts(root, version, revision), "ios"));
  const link = `\n\nFull release notes: https://xmatrix.page/releases/${version}`;
  const available = 4_000 - appleTextLength(link);
  if (appleTextLength(notes) <= available) return notes + link;
  let used = 0;
  let out = "";
  for (const ch of notes) {
    const cost = ch === "\n" ? 2 : 1;
    if (used + cost > available - 1) break;
    out += ch;
    used += cost;
  }
  return `${out}…${link}`;
}

/** Google Play release notes composed only from `android.md` + `web.md` as plain text. */
export function playStoreReleaseNotes(root, version, revision) {
  return plainStoreText(composeReleaseNoteParts(version, readReleaseNoteParts(root, version, revision), "android"));
}

async function publish(root) {
  const { version, channel } = parseReleaseTag(process.env.RELEASE_TAG);
  let notes;
  if (channel === "stable") {
    notes = authoredReleaseNotes(root, version);
  } else {
    // Beta notes describe the exact tag's merged PRs; stable gets an authored
    // summary of the user-visible changes since the previous stable instead.
    notes = await generatedBetaReleaseNotes({ repository: process.env.GITHUB_REPOSITORY,
      tag: process.env.RELEASE_TAG, token: process.env.GITHUB_TOKEN });
  }
  process.env.RELEASE_NOTES = composeReleaseNotes({ notes, receipt: process.env.RELEASE_NOTES });
  await import("./publish-github-release.mjs");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
  if (process.argv[2] === "render") {
    const version = process.argv[3];
    const surface = process.argv[4] ?? "full";
    if (surface === "ios") {
      console.log(appStoreReleaseNotes(root, version));
    } else if (surface === "android") {
      console.log(playStoreReleaseNotes(root, version));
    } else if (surface === "full") {
      console.log(authoredReleaseNotes(root, version));
    } else {
      throw new Error(`Unknown render surface '${surface}'. Expected full, ios, or android.`);
    }
  } else {
    await publish(root);
  }
}
