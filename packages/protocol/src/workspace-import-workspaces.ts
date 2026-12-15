import {
  csvToMarkdownTable,
  normalizeNotionPosixPath,
  parseCsvRows,
  type ParsedNotionExportPage,
} from "./notion-migration.js";
import { sanitizePageTitle } from "./page-markdown.js";
import { extractFirstMarkdownH1, extractFrontmatterTitle } from "./workspace-import-knowledge.js";
import type {
  ParsedWorkspaceImport,
  WorkspaceImportRawFile,
  WorkspaceImportSourceId,
} from "./workspace-import-types.js";

/**
 * Pure, dependency-free parsers for chat & agent-workspace exports:
 * - Slack workspace export ZIP (`channels.json`, `users.json`, `<channel>/YYYY-MM-DD.json`)
 * - Raft workspace JSON (`target/messages`, `sender.name`, `thread.id`) & Markdown
 * - Multica issue list CSV, CLI JSON, & Markdown
 * - T3 Code `userdata` SQLite (`statev2.sqlite` V2 `orchestration_v2_projection_*` + legacy V1 `state.sqlite`),
 *   T3 Code JSON/JSONL/CSV (`role`/`text`/`created_at`), & T3 Chat `threads-export-*.json`
 * - Orca CLI conversation JSON, `orca worktree show --json`, & Markdown
 */

interface PageDraft {
  readonly sourceKey: string;
  readonly parentSourceKey: string | null;
  readonly exportPath: string;
  readonly title: string;
  readonly rawBody: string;
  readonly sourceKind: "page" | "database" | "folder";
  readonly aliasPaths: readonly string[];
}

function safeTitle(raw: string | null | undefined, fallback = "Untitled"): string {
  const cleaned = (raw ?? "").replace(/\s+/gu, " ").trim();
  return sanitizePageTitle(cleaned || fallback) ?? fallback;
}

function dirnamePosix(path: string): string {
  const idx = path.lastIndexOf("/");
  return idx >= 0 ? path.slice(0, idx) : "";
}

function basenamePosix(path: string): string {
  const idx = path.lastIndexOf("/");
  return idx >= 0 ? path.slice(idx + 1) : path;
}

function relativePosixPath(fromDir: string, toPath: string): string {
  const fromParts = fromDir ? fromDir.split("/").filter(Boolean) : [];
  const toParts = toPath.split("/").filter(Boolean);
  let common = 0;
  while (common < fromParts.length && common < toParts.length && fromParts[common] === toParts[common]) {
    common++;
  }
  const ups = Array<string>(fromParts.length - common).fill("..");
  return [...ups, ...toParts.slice(common)].join("/") || toPath;
}

function parseTimestampMs(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 1e12 ? value : value * 1000;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return 0;
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric)) {
      return numeric > 1e12 ? numeric : numeric * 1000;
    }
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function formatUtcTimestamp(value: unknown): string {
  const ms = parseTimestampMs(value);
  if (ms <= 0) return typeof value === "string" ? value.trim() : "";
  return new Date(ms).toISOString().replace("T", " ").replace(/\.\d{3}Z$/u, " UTC");
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function firstString(obj: Record<string, unknown> | null, keys: readonly string[]): string {
  if (!obj) return "";
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim()) return val.trim();
    if (typeof val === "number" && Number.isFinite(val)) return String(val);
  }
  return "";
}

function extractTextContent(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    const parts: string[] = [];
    for (const item of value) {
      if (typeof item === "string") {
        parts.push(item);
      } else {
        const rec = asRecord(item);
        if (!rec) continue;
        const text = firstString(rec, ["text", "content", "value", "markdown", "body"]);
        if (text) parts.push(text);
        else if (rec.content) {
          const nested = extractTextContent(rec.content);
          if (nested) parts.push(nested);
        }
      }
    }
    return parts.join("\n").trim();
  }
  const rec = asRecord(value);
  if (!rec) return "";
  for (const key of ["text", "content", "markdown", "body", "message", "delta"]) {
    if (rec[key] !== undefined) {
      const extracted = extractTextContent(rec[key]);
      if (extracted) return extracted;
    }
  }
  if (Array.isArray(rec.parts)) {
    const extracted = extractTextContent(rec.parts);
    if (extracted) return extracted;
  }
  return "";
}

function isBinaryAssetFile(file: WorkspaceImportRawFile): boolean {
  if (!file.bytes) return false;
  return !/\.(?:json|jsonl|ndjson|csv|tsv|md|markdown|txt|sqlite|sqlite3|db|sqlite-wal|sqlite-shm)$/iu.test(file.path);
}

function buildAssetLookup(files: readonly WorkspaceImportRawFile[]): {
  readonly assetPaths: string[];
  readonly byLowerPath: Map<string, string>;
  readonly byLowerBase: Map<string, string[]>;
} {
  const assetPaths: string[] = [];
  const byLowerPath = new Map<string, string>();
  const byLowerBase = new Map<string, string[]>();
  for (const file of files) {
    if (!isBinaryAssetFile(file)) continue;
    const clean = normalizeNotionPosixPath(file.path);
    if (!clean) continue;
    assetPaths.push(clean);
    byLowerPath.set(clean.toLowerCase(), clean);
    const base = basenamePosix(clean).toLowerCase();
    const list = byLowerBase.get(base) ?? [];
    list.push(clean);
    byLowerBase.set(base, list);
  }
  return { assetPaths: [...new Set(assetPaths)].sort(), byLowerPath, byLowerBase };
}

function resolveLocalAssetPath(
  hint: string,
  lookup: ReturnType<typeof buildAssetLookup>,
  preferredDir = "",
): string | null {
  const cleaned = normalizeNotionPosixPath(hint.replace(/^file:\/\//iu, ""));
  if (!cleaned) return null;
  const direct = lookup.byLowerPath.get(cleaned.toLowerCase());
  if (direct) return direct;
  if (preferredDir) {
    const combined = normalizeNotionPosixPath(`${preferredDir}/${cleaned}`);
    const relHit = lookup.byLowerPath.get(combined.toLowerCase());
    if (relHit) return relHit;
  }
  const base = basenamePosix(cleaned).toLowerCase();
  const matches = lookup.byLowerBase.get(base);
  if (!matches || matches.length === 0) return null;
  if (matches.length === 1) return matches[0]!;
  if (cleaned.includes("/")) {
    const suffix = `/${cleaned.toLowerCase()}`;
    const suffixMatches = matches.filter((candidate) => candidate.toLowerCase().endsWith(suffix));
    if (suffixMatches.length === 1) return suffixMatches[0]!;
  }
  return null;
}

function resolveAssetByIdHint(
  idHint: string,
  name: string,
  lookup: ReturnType<typeof buildAssetLookup>,
): string | null {
  const idLower = idHint.toLowerCase();
  const baseLower = basenamePosix(name).toLowerCase();
  const exactSegment = lookup.assetPaths.filter((candidate) => {
    const lower = candidate.toLowerCase();
    return lower.includes(`/${idLower}/`) || lower.startsWith(`${idLower}/`) || basenamePosix(lower).includes(idLower);
  });
  const pool = exactSegment.length > 0
    ? exactSegment
    : lookup.assetPaths.filter((candidate) => candidate.toLowerCase().includes(idLower));
  if (pool.length === 1) return pool[0]!;
  if (pool.length > 1 && baseLower) {
    const named = pool.filter((candidate) => basenamePosix(candidate).toLowerCase() === baseLower);
    if (named.length === 1) return named[0]!;
  }
  return null;
}

function formatAttachmentMarkdown(
  raw: unknown,
  pageDir: string,
  lookup: ReturnType<typeof buildAssetLookup>,
): string[] {
  const list = Array.isArray(raw) ? raw : [];
  const lines: string[] = [];
  for (const item of list) {
    if (typeof item === "string") {
      const local = resolveLocalAssetPath(item, lookup, pageDir);
      const target = local ? relativePosixPath(pageDir, local) : item;
      const name = basenamePosix(local ?? item) || "attachment";
      const isImg = /\.(?:png|jpe?g|gif|webp|svg|bmp|avif)$/iu.test(name);
      lines.push(isImg ? `![${name}](${target})` : `[${name}](${target})`);
      continue;
    }
    const rec = asRecord(item);
    if (!rec) continue;
    const name = firstString(rec, ["name", "title", "filename", "fileName", "original_name"]) || "attachment";
    const pathHint = firstString(rec, ["local_path", "localPath", "path", "file_path", "filePath", "storagePath", "relativePath"]);
    const idHint = firstString(rec, ["id", "file_id", "attachmentId"]);
    const url = firstString(rec, ["url_private_download", "url_private", "permalink", "url", "href"]);
    // Priority: explicit path > unique file ID > unique basename; leave original URL when ambiguous.
    const local =
      (pathHint ? resolveLocalAssetPath(pathHint, lookup, pageDir) : null)
      ?? (idHint ? resolveAssetByIdHint(idHint, name, lookup) : null)
      ?? resolveLocalAssetPath(name, lookup, pageDir);
    const target = local ? relativePosixPath(pageDir, local) : url;
    const isImg = /\.(?:png|jpe?g|gif|webp|svg|bmp|avif)$/iu.test(local ?? name);
    if (target) {
      lines.push(isImg && local ? `![${name}](${target})` : `[${name}](${target})`);
    } else {
      lines.push(`Attachment: ${name}`);
    }
  }
  return lines;
}

function claimSourceKey(used: Set<string>, base: string): string {
  let key = base;
  let suffix = 2;
  while (used.has(key)) key = `${base}#${suffix++}`;
  used.add(key);
  return key;
}

function finalizeWorkspaceImport(
  sourceId: WorkspaceImportSourceId,
  workspaceName: string,
  drafts: readonly PageDraft[],
  assetPaths: readonly string[],
  warnings: readonly string[],
): ParsedWorkspaceImport {
  const usedKeys = new Set<string>();
  const pages: ParsedNotionExportPage[] = [];
  for (const draft of drafts) {
    const sourceKey = claimSourceKey(usedKeys, draft.sourceKey);
    pages.push({
      sourceKey,
      notionId: null,
      parentSourceKey: draft.parentSourceKey,
      exportPath: draft.exportPath,
      title: safeTitle(draft.title),
      rawBody: draft.rawBody.trim(),
      sourceKind: draft.sourceKind,
      aliasPaths: [...new Set(draft.aliasPaths.map((a) => a.toLowerCase()))],
    });
  }
  return {
    sourceId,
    workspaceName: safeTitle(workspaceName, `${sourceId} Workspace`),
    pages,
    assetPaths: [...new Set(assetPaths)].sort(),
    warnings: warnings.length > 0 ? warnings : undefined,
  };
}

function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function parseJsonOrJsonl(text: string): unknown[] {
  const whole = safeJsonParse(text);
  if (whole !== undefined) {
    return Array.isArray(whole) ? whole : [whole];
  }
  const rows: unknown[] = [];
  for (const line of text.split(/\r?\n/u)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parsed = safeJsonParse(trimmed);
    if (parsed !== undefined) rows.push(parsed);
  }
  return rows;
}

function appendMarkdownFilesAsPages(
  prefix: string,
  files: readonly WorkspaceImportRawFile[],
  drafts: PageDraft[],
  ensureFolder: (folderPath: string) => string | null,
): void {
  const mdFiles = files
    .filter((f) => /\.(?:md|markdown)$/iu.test(f.path) && typeof f.text === "string")
    .sort((a, b) => a.path.localeCompare(b.path));
  for (const file of mdFiles) {
    const clean = normalizeNotionPosixPath(file.path);
    const dir = dirnamePosix(clean);
    const parentSourceKey = ensureFolder(dir);
    let body = (file.text ?? "").replace(/^\uFEFF/u, "");
    let title = basenamePosix(clean).replace(/\.(?:md|markdown)$/iu, "");
    const fm = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/u.exec(body);
    if (fm) {
      const fmTitle = extractFrontmatterTitle(fm[1] ?? "");
      if (fmTitle) title = fmTitle;
      body = body.slice(fm[0].length);
    }
    const h1 = !fm ? extractFirstMarkdownH1(body) : null;
    if (h1) {
      title = h1.title;
      body = h1.withoutLine;
    }
    drafts.push({
      sourceKey: `${prefix}:md:${clean.toLowerCase()}`,
      parentSourceKey,
      exportPath: clean,
      title,
      rawBody: body.trim(),
      sourceKind: "page",
      aliasPaths: [clean],
    });
  }
}

function makeFolderSynthesizer(prefix: string, drafts: PageDraft[]): (folderPath: string) => string | null {
  const byLower = new Map<string, string>();
  const ensure = (folderPath: string): string | null => {
    const clean = normalizeNotionPosixPath(folderPath);
    if (!clean) return null;
    const lower = clean.toLowerCase();
    const existing = byLower.get(lower);
    if (existing) return existing;
    const parentSourceKey = ensure(dirnamePosix(clean));
    const sourceKey = `${prefix}:folder:${lower}`;
    byLower.set(lower, sourceKey);
    drafts.push({
      sourceKey,
      parentSourceKey,
      exportPath: `${clean}/index.md`,
      title: basenamePosix(clean),
      rawBody: "",
      sourceKind: "folder",
      aliasPaths: [clean],
    });
    return sourceKey;
  };
  return ensure;
}

function sortedTextFiles(files: readonly WorkspaceImportRawFile[], extRe: RegExp): WorkspaceImportRawFile[] {
  return files
    .filter((f) => extRe.test(f.path) && typeof f.text === "string")
    .sort((a, b) => a.path.localeCompare(b.path));
}

function parsedJsonFiles(
  files: readonly WorkspaceImportRawFile[],
): Array<{ clean: string; dir: string; parsedItems: unknown[] }> {
  return sortedTextFiles(files, JSON_EXT_RE).map((file) => {
    const clean = normalizeNotionPosixPath(file.path);
    return {
      clean,
      dir: dirnamePosix(clean),
      parsedItems: parseJsonOrJsonl(file.text ?? ""),
    };
  });
}

function createWorkspaceParserContext(prefix: string, files: readonly WorkspaceImportRawFile[]) {
  const warnings: string[] = [];
  const lookup = buildAssetLookup(files);
  const drafts: PageDraft[] = [];
  const ensureFolder = makeFolderSynthesizer(prefix, drafts);
  const groupKeys = new Map<string, string>();
  const ensureGroup = (groupName: string | null | undefined, parentKey: string | null): string | null => {
    const clean = (groupName ?? "").trim();
    if (!clean) return parentKey;
    const key = `${parentKey ?? ""}:${clean.toLowerCase()}`;
    const existing = groupKeys.get(key);
    if (existing) return existing;
    const sourceKey = `${prefix}:group:${key}`;
    groupKeys.set(key, sourceKey);
    drafts.push({
      sourceKey,
      parentSourceKey: parentKey,
      exportPath: `${clean}/index.md`,
      title: clean,
      rawBody: "",
      sourceKind: "folder",
      aliasPaths: [],
    });
    return sourceKey;
  };
  return { warnings, lookup, drafts, ensureFolder, ensureGroup };
}

const JSON_EXT_RE = /\.(?:json|jsonl|ndjson)$/iu;
const CSV_EXT_RE = /\.csv$/iu;

interface NormalizedChatMessage {
  readonly id: string;
  readonly author: string;
  readonly text: string;
  readonly timestampMs: number;
  readonly timestampLabel: string;
  readonly parentId: string | null;
  readonly attachments: readonly string[];
  readonly orderIndex: number;
}

function renderThreadedTimelineMarkdown(messages: readonly NormalizedChatMessage[]): string {
  const ordered = [...messages].sort((a, b) => a.timestampMs - b.timestampMs || a.orderIndex - b.orderIndex);
  const byId = new Map<string, NormalizedChatMessage>();
  for (const msg of ordered) {
    if (msg.id) byId.set(msg.id, msg);
  }
  const repliesByParent = new Map<string, NormalizedChatMessage[]>();
  const roots: NormalizedChatMessage[] = [];
  for (const msg of ordered) {
    if (msg.parentId && msg.parentId !== msg.id && byId.has(msg.parentId)) {
      const bucket = repliesByParent.get(msg.parentId) ?? [];
      bucket.push(msg);
      repliesByParent.set(msg.parentId, bucket);
    } else {
      roots.push(msg);
    }
  }

  const sections: string[] = [];
  const emitMessage = (msg: NormalizedChatMessage, quotePrefix: string): void => {
    const header = msg.timestampLabel ? `**${msg.author}** (${msg.timestampLabel})` : `**${msg.author}**`;
    const bodyLines: string[] = [];
    if (msg.text) {
      for (const line of msg.text.split(/\r?\n/u)) {
        bodyLines.push(`${quotePrefix}${line}`);
      }
    }
    for (const att of msg.attachments) {
      bodyLines.push(`${quotePrefix}${att}`);
    }
    sections.push([`${quotePrefix}${header}`, ...bodyLines].join("\n"));
    const children = msg.id ? repliesByParent.get(msg.id) : undefined;
    if (children && children.length > 0) {
      children.sort((a, b) => a.timestampMs - b.timestampMs || a.orderIndex - b.orderIndex);
      for (const child of children) {
        emitMessage(child, quotePrefix ? `${quotePrefix}> ` : "> ");
      }
    }
  };

  for (const root of roots) emitMessage(root, "");
  return sections.join("\n\n");
}

// ============================================================================
// 1. Slack Workspace Export Parser
// ============================================================================

function formatSlackMrkdwn(
  text: string,
  userNameById: ReadonlyMap<string, string>,
  channelLinkById: ReadonlyMap<string, { name: string; relPath: string }>,
): string {
  return text
    .replace(/<!(here|channel|everyone)(?:\|[^>]+)?>/gu, (_, tag: string) => `@${tag}`)
    .replace(/<@([A-Z0-9]+)(?:\|([^>]+))?>/gu, (_, id: string, label?: string) => {
      const resolved = userNameById.get(id) || label || id;
      return `@${resolved}`;
    })
    .replace(/<#([A-Z0-9]+)(?:\|([^>]+))?>/gu, (_, id: string, label?: string) => {
      const target = channelLinkById.get(id);
      if (target) return `[#${label || target.name}](${target.relPath})`;
      return `#${label || id}`;
    })
    .replace(/<(https?:\/\/[^|>]+)\|([^>]+)>/gu, (_, url: string, label: string) => `[${label}](${url})`)
    .replace(/<(https?:\/\/[^>]+)>/gu, (_, url: string) => url)
    .replace(/&(amp|lt|gt);/gu, (_, entity: string) => (entity === "amp" ? "&" : entity === "lt" ? "<" : ">"));
}

export function parseSlackExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Slack Workspace",
): ParsedWorkspaceImport {
  const warnings: string[] = [];
  const lookup = buildAssetLookup(files);
  const drafts: PageDraft[] = [];

  // Strip optional single top-level wrapper directory in Slack ZIP exports.
  const normalized = files.map((f) => ({ ...f, path: normalizeNotionPosixPath(f.path) })).filter((f) => Boolean(f.path));
  const topDirs = new Set(normalized.map((f) => f.path.split("/")[0]!));
  const stripRoot = topDirs.size === 1 && normalized.every((f) => f.path.includes("/"));
  const rootName = stripRoot ? [...topDirs][0]! : "";
  const workspaceName = rootName && !/^slack/iu.test(rootName) ? rootName : defaultWorkspaceName;
  const relPathOf = (p: string): string => (stripRoot ? p.slice(rootName.length + 1) : p);

  const userNameById = new Map<string, string>();
  const channelMetaByName = new Map<string, { id: string; name: string; topic: string; purpose: string }>();
  const channelMetaById = new Map<string, { id: string; name: string; topic: string; purpose: string }>();
  const dailyFilesByChannel = new Map<string, { dir: string; files: WorkspaceImportRawFile[] }>();

  for (const file of normalized) {
    if (!/\.json$/iu.test(file.path) || typeof file.text !== "string") continue;
    const rel = relPathOf(file.path);
    const lowerRel = rel.toLowerCase();
    const parsed = safeJsonParse(file.text);
    if (lowerRel === "users.json" && Array.isArray(parsed)) {
      for (const entry of parsed) {
        const rec = asRecord(entry);
        const id = firstString(rec, ["id"]);
        if (!id || !rec) continue;
        const profile = asRecord(rec.profile);
        const name =
          firstString(profile, ["display_name", "real_name"])
          || firstString(rec, ["real_name", "name"])
          || id;
        userNameById.set(id, name);
      }
      continue;
    }
    if (["channels.json", "groups.json", "dms.json", "mpims.json"].includes(lowerRel) && Array.isArray(parsed)) {
      for (const entry of parsed) {
        const rec = asRecord(entry);
        const id = firstString(rec, ["id"]);
        const name = firstString(rec, ["name"]) || id;
        if (!name || !rec) continue;
        const topic = firstString(asRecord(rec.topic), ["value"]);
        const purpose = firstString(asRecord(rec.purpose), ["value"]);
        const meta = { id: id || name, name, topic, purpose };
        channelMetaByName.set(name.toLowerCase(), meta);
        if (id) channelMetaById.set(id, meta);
      }
      continue;
    }
    const slashIdx = rel.lastIndexOf("/");
    if (slashIdx > 0 && Array.isArray(parsed)) {
      const channelDir = rel.slice(0, slashIdx);
      const key = channelDir.toLowerCase();
      const bucket = dailyFilesByChannel.get(key) ?? { dir: channelDir, files: [] };
      bucket.files.push(file);
      dailyFilesByChannel.set(key, bucket);
    } else if (slashIdx < 0 && Array.isArray(parsed)) {
      const base = rel.replace(/\.json$/iu, "");
      const bucket = dailyFilesByChannel.get(base.toLowerCase()) ?? { dir: base, files: [] };
      bucket.files.push(file);
      dailyFilesByChannel.set(base.toLowerCase(), bucket);
    }
  }

  const channelLinkById = new Map<string, { name: string; relPath: string }>();
  for (const [, bucket] of dailyFilesByChannel) {
    const channelName = basenamePosix(bucket.dir);
    const meta = channelMetaByName.get(channelName.toLowerCase());
    if (meta?.id) {
      channelLinkById.set(meta.id, { name: meta.name, relPath: `${bucket.dir}.md` });
    }
  }

  for (const [, bucket] of [...dailyFilesByChannel.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const channelName = basenamePosix(bucket.dir);
    const meta = channelMetaByName.get(channelName.toLowerCase());
    const pageExportPath = `${bucket.dir}.md`;
    const pageDir = dirnamePosix(pageExportPath);

    const byTs = new Map<string, NormalizedChatMessage>();
    let orderCounter = 0;
    const sortedDayFiles = [...bucket.files].sort((a, b) => a.path.localeCompare(b.path));
    for (const dayFile of sortedDayFiles) {
      const rows = safeJsonParse(dayFile.text ?? "");
      if (!Array.isArray(rows)) continue;
      for (const rawMsg of rows) {
        const msg = asRecord(rawMsg);
        if (!msg) continue;
        const ts = firstString(msg, ["ts", "client_msg_id"]);
        if (!ts) continue;
        const userId = firstString(msg, ["user", "bot_id"]);
        const userProfile = asRecord(msg.user_profile);
        const author =
          (userId ? userNameById.get(userId) : undefined)
          || firstString(userProfile, ["display_name", "real_name", "name"])
          || firstString(msg, ["username"])
          || userId
          || "Unknown";
        const rawText = firstString(msg, ["text"]);
        const formattedText = rawText ? formatSlackMrkdwn(rawText, userNameById, channelLinkById) : "";
        const threadTs = firstString(msg, ["thread_ts"]);
        const parentId = threadTs && threadTs !== ts ? threadTs : null;
        const attachments = formatAttachmentMarkdown(msg.files, pageDir, lookup);
        if (!formattedText && attachments.length === 0) continue;
        const entry: NormalizedChatMessage = {
          id: ts,
          author,
          text: formattedText,
          timestampMs: parseTimestampMs(ts),
          timestampLabel: formatUtcTimestamp(ts),
          parentId,
          attachments,
          orderIndex: orderCounter++,
        };
        if (!byTs.has(ts)) byTs.set(ts, entry);
      }
    }

    const headerLines: string[] = [];
    if (meta?.purpose) headerLines.push(`> ${meta.purpose}`);
    if (meta?.topic && meta.topic !== meta.purpose) headerLines.push(`Topic: ${meta.topic}`);
    const timelineMd = renderThreadedTimelineMarkdown([...byTs.values()]);
    const fullBody = [...headerLines, timelineMd].filter(Boolean).join("\n\n");
    drafts.push({
      sourceKey: `slack:channel:${meta?.id || bucket.dir.toLowerCase()}`,
      parentSourceKey: null,
      exportPath: pageExportPath,
      title: `#${meta?.name || channelName}`,
      rawBody: fullBody,
      sourceKind: "page",
      aliasPaths: [pageExportPath, `${channelName}.md`],
    });
  }

  return finalizeWorkspaceImport("slack", workspaceName, drafts, lookup.assetPaths, warnings);
}

// ============================================================================
// 2. Raft Workspace Export Parser (`target/messages`, `sender.name`, `thread.id`, JSON & Markdown)
// ============================================================================

export function parseRaftExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Raft Workspace",
): ParsedWorkspaceImport {
  const { warnings, lookup, drafts, ensureFolder } = createWorkspaceParserContext("raft", files);
  let workspaceName = defaultWorkspaceName;
  const histories = new Map<string, {
    dir: string;
    containerId: string;
    containerTitle: string;
    rawMessages: Record<string, unknown>[];
    paginated: boolean;
  }>();
  for (const { clean, dir, parsedItems } of parsedJsonFiles(files)) {
    const fileTitle = basenamePosix(clean).replace(/\.(?:json|jsonl|ndjson)$/iu, "");

    for (const item of parsedItems) {
      let rec = asRecord(item);
      if (!rec) continue;
      if (rec.ok === false) {
        const errMsg = firstString(asRecord(rec.error), ["message"]) || firstString(rec, ["error"]);
        if (errMsg) warnings.push(`Skipped failed Raft output in "${clean}": ${errMsg}`);
        continue;
      }
      // Unwrap Raft SDK `read()` envelope: `{ ok: true, state: "page", data: { target, messages }, next, text }`.
      const nextKind = firstString(asRecord(rec.next), ["kind"]);
      const dataRec = asRecord(rec.data);
      if (
        dataRec
        && (
          Array.isArray(dataRec.messages)
          || dataRec.target !== undefined
          || Array.isArray(dataRec.channels)
          || Array.isArray(dataRec.notes)
          || Array.isArray(dataRec.memories)
          || Array.isArray(dataRec.memory)
        )
      ) {
        rec = dataRec;
      }
      const ws = firstString(asRecord(rec.workspace), ["name"]) || firstString(rec, ["workspaceName", "spaceName"]);
      if (ws) workspaceName = ws;

      // Raft channel/target object: { target: { id, name }, messages: [...] } or { channels: [...] }
      const targetRec = asRecord(rec.target);
      const targetName = firstString(targetRec, ["name", "title", "slug"]) || (typeof rec.target === "string" ? rec.target : "");
      const targetId = firstString(targetRec, ["id", "slug"]) || targetName;

      let handledContainer = false;
      const pushRaftDocuments = (kind: "note" | "memory", list: unknown) => {
        if (!Array.isArray(list)) return;
        handledContainer = true;
        for (const docRaw of list) {
          const doc = asRecord(docRaw);
          if (!doc) continue;
          const docId = firstString(doc, ["id", "slug"]) || `${kind}-${drafts.length + 1}`;
          const docTitle = firstString(doc, ["title", "name", "key"]) || (kind === "memory" ? "Memory" : "Untitled Note");
          const docBody = extractTextContent(doc.content ?? doc.body ?? doc.markdown ?? doc.text ?? doc.summary);
          drafts.push({
            sourceKey: `raft:${kind}:${docId}`,
            parentSourceKey: ensureFolder(dir),
            exportPath: `${dir ? `${dir}/` : ""}${docId}.md`,
            title: docTitle,
            rawBody: docBody,
            sourceKind: "page",
            aliasPaths: [],
          });
        }
      };

      if (Array.isArray(rec.channels)) {
        handledContainer = true;
        for (const chRaw of rec.channels) {
          const ch = asRecord(chRaw);
          if (!ch) continue;
          const chId = firstString(ch, ["id", "slug", "name"]) || `channel-${drafts.length + 1}`;
          const chName = firstString(ch, ["name", "title"]) || chId;
          const msgs = Array.isArray(ch.messages) ? ch.messages : [];
          const normalizedMsgs = normalizeRaftMessages(msgs, dir, lookup);
          drafts.push({
            sourceKey: `raft:channel:${chId}`,
            parentSourceKey: ensureFolder(dir),
            exportPath: `${dir ? `${dir}/` : ""}${chName}.md`,
            title: chName,
            rawBody: renderThreadedTimelineMarkdown(normalizedMsgs),
            sourceKind: "page",
            aliasPaths: [`${dir ? `${dir}/` : ""}${chName}.md`],
          });
        }
      }

      pushRaftDocuments("note", rec.notes);
      pushRaftDocuments("memory", rec.memories ?? rec.memory);

      const messages = Array.isArray(rec.messages) ? rec.messages : null;
      if (!messages && (handledContainer || !(rec.sender || rec.text || rec.content || rec.body))) continue;
      // Only a history target identifies a conversation. On a flat message, target can
      // instead be its individual reply address. Never join separate export folders.
      const containerId = messages && targetId ? targetId : clean.toLowerCase();
      const workspace = firstString(asRecord(rec.workspace), ["id"]) || ws;
      const key = JSON.stringify([dir, workspace, containerId]);
      let history = histories.get(key);
      if (!history) {
        history = { dir, containerId, containerTitle: targetName || fileTitle, rawMessages: [], paginated: false };
        histories.set(key, history);
      }
      if (messages) {
        history.paginated ||= rec.hasOlder === true || rec.hasNewer === true
          || rec.has_older === true || rec.has_newer === true
          || nextKind === "read_older" || nextKind === "read_newer";
        for (const message of messages) {
          const row = asRecord(message);
          if (row) history.rawMessages.push(row);
        }
      } else {
        history.rawMessages.push(rec);
      }
    }
  }

  const targetKeys = new Set<string>();
  for (const { dir, containerId, containerTitle, rawMessages, paginated } of histories.values()) {
    if (paginated) {
      warnings.push(`Raft returned a page of history for "${containerTitle}". Only messages in the selected files will be imported.`);
    }
    if (rawMessages.length > 0) {
      const parentSourceKey = ensureFolder(dir);
      const byThread = new Map<string, { title: string; msgs: Record<string, unknown>[] }>();
      const channelRootMsgs: Record<string, unknown>[] = [];
      for (const msg of rawMessages) {
        const threadRec = asRecord(msg.thread);
        const threadId = firstString(threadRec, ["id"]) || firstString(msg, ["threadId", "thread_id"]);
        const threadTitle = firstString(threadRec, ["title", "name"]);
        if (threadId) {
          const bucket = byThread.get(threadId) ?? { title: threadTitle || `Thread ${threadId}`, msgs: [] };
          if (threadTitle && bucket.title.startsWith("Thread ")) bucket.title = threadTitle;
          bucket.msgs.push(msg);
          byThread.set(threadId, bucket);
        } else {
          channelRootMsgs.push(msg);
        }
      }

      const exportPath = `${dir ? `${dir}/` : ""}${containerTitle}.md`;
      const normalizedRoot = normalizeRaftMessages(channelRootMsgs, dir, lookup);
      if (byThread.size === 1 && normalizedRoot.length === 0) {
        const [onlyId, onlyThread] = [...byThread.entries()][0]!;
        drafts.push({
          sourceKey: `raft:thread:${containerId}:${onlyId}`,
          parentSourceKey,
          exportPath,
          title: containerTitle !== "messages" ? containerTitle : onlyThread.title,
          rawBody: renderThreadedTimelineMarkdown(normalizeRaftMessages(onlyThread.msgs, dir, lookup)),
          sourceKind: "page",
          aliasPaths: [exportPath],
        });
      } else {
        // Resolve same-name targets in separate exports before linking their children.
        const channelKey = claimSourceKey(targetKeys, `raft:target:${containerId}`);
        drafts.push({
          sourceKey: channelKey,
          parentSourceKey,
          exportPath,
          title: containerTitle,
          rawBody: renderThreadedTimelineMarkdown(normalizedRoot),
          sourceKind: byThread.size > 0 && normalizedRoot.length === 0 ? "folder" : "page",
          aliasPaths: [exportPath],
        });
        for (const [threadId, bucket] of byThread) {
          const threadExportPath = `${dir ? `${dir}/` : ""}${containerTitle}/${threadId}.md`;
          drafts.push({
            sourceKey: `raft:thread:${containerId}:${threadId}`,
            parentSourceKey: channelKey,
            exportPath: threadExportPath,
            title: bucket.title,
            rawBody: renderThreadedTimelineMarkdown(normalizeRaftMessages(bucket.msgs, dirnamePosix(threadExportPath), lookup)),
            sourceKind: "page",
            aliasPaths: [threadExportPath],
          });
        }
      }
    }
  }

  appendMarkdownFilesAsPages("raft", files, drafts, ensureFolder);
  return finalizeWorkspaceImport("raft", workspaceName, drafts, lookup.assetPaths, warnings);
}

function normalizeRaftMessages(
  rows: readonly unknown[],
  pageDir: string,
  lookup: ReturnType<typeof buildAssetLookup>,
): NormalizedChatMessage[] {
  const out: NormalizedChatMessage[] = [];
  const seen = new Set<string>();
  let idx = 0;
  for (const raw of rows) {
    const rec = asRecord(raw);
    if (!rec) continue;
    const senderRec = asRecord(rec.sender) ?? asRecord(rec.author);
    const author =
      firstString(senderRec, ["name", "displayName", "handle"])
      || firstString(rec, ["senderName", "sender_name", "authorName"])
      || firstString(senderRec, ["id"])
      || firstString(rec, ["sender", "author", "role"])
      || "Unknown";
    const text = extractTextContent(rec.text ?? rec.content ?? rec.body ?? rec.markdown);
    const id = firstString(rec, ["id", "messageId", "message_id"]);
    const threadRec = asRecord(rec.thread);
    const parentId =
      firstString(rec, ["replyTo", "reply_to", "parentId", "parent_id", "parentMessageId"])
      || firstString(threadRec, ["parentMessageId", "rootMessageId"])
      || null;
    const tsRaw = rec.createdAt ?? rec.created_at ?? rec.timestamp ?? rec.ts;
    const attachments = formatAttachmentMarkdown(rec.attachments ?? rec.files, pageDir, lookup);
    if (!text && attachments.length === 0) continue;
    if (id && seen.has(id)) continue;
    if (id) seen.add(id);
    out.push({
      id,
      author,
      text,
      timestampMs: parseTimestampMs(tsRaw),
      timestampLabel: formatUtcTimestamp(tsRaw),
      parentId,
      attachments,
      orderIndex: idx++,
    });
  }
  return out;
}

// ============================================================================
// 3. Multica Export Parser (Issue List CSV, CLI JSON, Markdown)
// ============================================================================

export function parseMulticaExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Multica Workspace",
): ParsedWorkspaceImport {
  const { warnings, lookup, drafts, ensureFolder, ensureGroup: ensureProjectFolder } = createWorkspaceParserContext("multica", files);
  let workspaceName = defaultWorkspaceName;

  // 1. Parse Multica Issue List CSV files
  const csvFiles = sortedTextFiles(files, CSV_EXT_RE);
  for (const file of csvFiles) {
    const clean = normalizeNotionPosixPath(file.path);
    const dir = dirnamePosix(clean);
    const rows = parseCsvRows(file.text ?? "");
    if (rows.length === 0) continue;
    const headers = rows[0]!.map((h) => h.trim().toLowerCase());
    const colIdx = (names: readonly string[]): number => headers.findIndex((h) => names.includes(h));
    const idCol = colIdx(["id", "identifier", "key", "issue_id", "number"]);
    const titleCol = colIdx(["title", "name", "subject", "summary"]);
    const descCol = colIdx(["description", "body", "content", "details"]);
    const statusCol = colIdx(["status", "state"]);
    const priorityCol = colIdx(["priority"]);
    const projectCol = colIdx(["project", "project_name", "team", "workspace"]);
    const assigneeCol = colIdx(["assignee", "assignee_name", "owner"]);
    const labelsCol = colIdx(["labels", "tags"]);
    const createdCol = colIdx(["created_at", "created", "createdat"]);

    const baseTitle = basenamePosix(clean).replace(/\.csv$/iu, "");
    const tableKey = `multica:csv-index:${clean.toLowerCase()}`;
    const { markdown: tableMd } = csvToMarkdownTable(file.text ?? "");
    drafts.push({
      sourceKey: tableKey,
      parentSourceKey: ensureFolder(dir),
      exportPath: clean.replace(/\.csv$/iu, ".md"),
      title: baseTitle,
      rawBody: tableMd,
      sourceKind: "page",
      aliasPaths: [clean],
    });

    if (titleCol < 0) continue;
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r]!;
      const rawTitle = (row[titleCol] ?? "").trim();
      const issueId = (idCol >= 0 ? row[idCol] ?? "" : "").trim() || `row-${r}`;
      if (!rawTitle && !issueId) continue;
      const project = (projectCol >= 0 ? row[projectCol] ?? "" : "").trim();
      const parentSourceKey = project ? ensureProjectFolder(project, tableKey) : tableKey;
      const metaLines: string[] = [];
      if (idCol >= 0 && row[idCol]?.trim()) metaLines.push(`- **ID**: ${row[idCol]!.trim()}`);
      if (statusCol >= 0 && row[statusCol]?.trim()) metaLines.push(`- **Status**: ${row[statusCol]!.trim()}`);
      if (priorityCol >= 0 && row[priorityCol]?.trim()) metaLines.push(`- **Priority**: ${row[priorityCol]!.trim()}`);
      if (assigneeCol >= 0 && row[assigneeCol]?.trim()) metaLines.push(`- **Assignee**: ${row[assigneeCol]!.trim()}`);
      if (labelsCol >= 0 && row[labelsCol]?.trim()) metaLines.push(`- **Labels**: ${row[labelsCol]!.trim()}`);
      if (createdCol >= 0 && row[createdCol]?.trim()) metaLines.push(`- **Created**: ${formatUtcTimestamp(row[createdCol])}`);
      const desc = (descCol >= 0 ? row[descCol] ?? "" : "").trim();
      const body = [metaLines.join("\n"), desc].filter(Boolean).join("\n\n");
      drafts.push({
        sourceKey: `multica:issue:${clean.toLowerCase()}:${issueId}:${r}`,
        parentSourceKey,
        exportPath: `${dir ? `${dir}/` : ""}${issueId}.md`,
        title: rawTitle || issueId,
        rawBody: body,
        sourceKind: "page",
        aliasPaths: [],
      });
    }
  }

  // 2. Parse Multica CLI / Workspace JSON files
  const projectsById = new Map<string, string>();
  const parsedMulticaJson = parsedJsonFiles(files);
  for (const { parsedItems } of parsedMulticaJson) {
    for (const item of parsedItems) {
      const rec = asRecord(item);
      if (!rec || !Array.isArray(rec.projects)) continue;
      for (const projRaw of rec.projects) {
        const proj = asRecord(projRaw);
        if (!proj) continue;
        const pid = firstString(proj, ["id", "project_id", "projectId", "slug"]);
        const pname = firstString(proj, ["name", "title"]);
        if (pid && pname && !projectsById.has(pid)) {
          projectsById.set(pid, pname);
        }
      }
    }
  }

  for (const { clean, dir, parsedItems } of parsedMulticaJson) {
    const items: Record<string, unknown>[] = [];
    for (const item of parsedItems) {
      const rec = asRecord(item);
      if (!rec) continue;
      const ws = firstString(asRecord(rec.workspace), ["name"]) || firstString(rec, ["workspaceName"]);
      if (ws) workspaceName = ws;
      let handledContainer = Array.isArray(rec.projects);
      if (Array.isArray(rec.issues)) {
        handledContainer = true;
        for (const row of rec.issues) {
          const r = asRecord(row);
          if (r) items.push(r);
        }
      }
      if (Array.isArray(rec.items)) {
        handledContainer = true;
        for (const row of rec.items) {
          const r = asRecord(row);
          if (r) items.push(r);
        }
      }
      if (Array.isArray(rec.agents)) {
        handledContainer = true;
        const agentLines = rec.agents
          .map((a) => asRecord(a))
          .filter((a): a is Record<string, unknown> => Boolean(a))
          .map((a) => `- **${firstString(a, ["name", "id"]) || "Agent"}** (${firstString(a, ["role", "model", "status"]) || "agent"})`);
        if (agentLines.length > 0) {
          drafts.push({
            sourceKey: `multica:agents:${clean.toLowerCase()}`,
            parentSourceKey: ensureFolder(dir),
            exportPath: clean.replace(/\.json$/iu, ".md"),
            title: "Agents",
            rawBody: agentLines.join("\n"),
            sourceKind: "page",
            aliasPaths: [],
          });
        }
      }
      if (!handledContainer) {
        items.push(rec);
      }
    }

    for (let i = 0; i < items.length; i++) {
      const rec = items[i]!;
      const id = firstString(rec, ["id", "identifier", "key"]) || `${clean}-${i + 1}`;
      const title = firstString(rec, ["title", "name", "subject"]) || id;
      const projectRec = asRecord(rec.project);
      const projectId = firstString(projectRec, ["id", "project_id", "projectId"]) || firstString(rec, ["project_id", "projectId"]);
      const rawProjectField = typeof rec.project === "string" ? rec.project.trim() : "";
      const project =
        firstString(projectRec, ["name", "title"])
        || firstString(rec, ["projectName", "project_name"])
        || (projectId ? projectsById.get(projectId) ?? "" : "")
        || (rawProjectField ? projectsById.get(rawProjectField) ?? rawProjectField : "")
        || projectId;
      const parentSourceKey = ensureProjectFolder(project, ensureFolder(dir));
      const pageDir = dir;
      const meta: string[] = [];
      const status = firstString(rec, ["status", "state"]);
      const priority = firstString(rec, ["priority"]);
      const assignee = firstString(asRecord(rec.assignee), ["name"]) || firstString(rec, ["assignee"]);
      if (status) meta.push(`- **Status**: ${status}`);
      if (priority) meta.push(`- **Priority**: ${priority}`);
      if (assignee) meta.push(`- **Assignee**: ${assignee}`);
      const desc = extractTextContent(rec.description ?? rec.body ?? rec.content ?? rec.markdown);
      const attachments = formatAttachmentMarkdown(rec.attachments ?? rec.files, pageDir, lookup);
      const commentsRaw = Array.isArray(rec.comments)
        ? rec.comments
        : Array.isArray(rec.messages)
          ? rec.messages
          : [];
      const commentsMd = commentsRaw.length > 0
        ? `## Comments\n\n${renderThreadedTimelineMarkdown(normalizeRaftMessages(commentsRaw, pageDir, lookup))}`
        : "";
      const body = [meta.join("\n"), desc, attachments.join("\n"), commentsMd].filter(Boolean).join("\n\n");
      drafts.push({
        sourceKey: `multica:json:${id}:${i}`,
        parentSourceKey,
        exportPath: `${dir ? `${dir}/` : ""}${id}.md`,
        title,
        rawBody: body,
        sourceKind: "page",
        aliasPaths: [],
      });
    }
  }

  appendMarkdownFilesAsPages("multica", files, drafts, ensureFolder);
  return finalizeWorkspaceImport("multica", workspaceName, drafts, lookup.assetPaths, warnings);
}

// ============================================================================
// Pure-TS Read-Only SQLite 3 B-Tree Reader (for T3 Code `userdata/*.sqlite`)
// ============================================================================

const SQLITE_MAGIC = "SQLite format 3\0";

function readSqliteVarint(bytes: Uint8Array, offset: number): { value: number; length: number } {
  let value = 0n;
  for (let i = 0; i < 8; i++) {
    const b = bytes[offset + i] ?? 0;
    value = (value << 7n) | BigInt(b & 0x7f);
    if ((b & 0x80) === 0) return { value: Number(value), length: i + 1 };
  }
  const last = bytes[offset + 8] ?? 0;
  value = (value << 8n) | BigInt(last);
  return { value: Number(value), length: 9 };
}

function readSignedIntBE(bytes: Uint8Array, offset: number, width: number): number {
  let acc = 0n;
  for (let i = 0; i < width; i++) {
    acc = (acc << 8n) | BigInt(bytes[offset + i] ?? 0);
  }
  const signBit = 1n << BigInt(width * 8 - 1);
  if ((acc & signBit) !== 0n) {
    acc -= 1n << BigInt(width * 8);
  }
  return Number(acc);
}

function decodeSqliteText(slice: Uint8Array, encoding: number): string {
  if (encoding === 2) return new TextDecoder("utf-16le", { fatal: false }).decode(slice);
  if (encoding === 3) return new TextDecoder("utf-16be", { fatal: false }).decode(slice);
  return new TextDecoder("utf-8", { fatal: false }).decode(slice);
}

function readCellPayload(
  bytes: Uint8Array,
  pageSize: number,
  usableSize: number,
  payloadStart: number,
  payloadSize: number,
): Uint8Array {
  const maxLocal = usableSize - 35;
  if (payloadSize <= maxLocal) {
    return bytes.subarray(payloadStart, payloadStart + payloadSize);
  }
  const minLocal = Math.floor(((usableSize - 12) * 32) / 255) - 23;
  const k = minLocal + ((payloadSize - minLocal) % (usableSize - 4));
  const localSize = k <= maxLocal ? k : minLocal;

  const out = new Uint8Array(payloadSize);
  out.set(bytes.subarray(payloadStart, payloadStart + localSize), 0);
  let written = localSize;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let overflowPage = view.getUint32(payloadStart + localSize, false);
  const visited = new Set<number>();

  while (overflowPage > 0 && written < payloadSize && !visited.has(overflowPage)) {
    visited.add(overflowPage);
    const pageStart = (overflowPage - 1) * pageSize;
    if (pageStart + 4 > bytes.byteLength) break;
    const nextPage = view.getUint32(pageStart, false);
    const chunkLen = Math.min(payloadSize - written, usableSize - 4);
    out.set(bytes.subarray(pageStart + 4, pageStart + 4 + chunkLen), written);
    written += chunkLen;
    overflowPage = nextPage;
  }
  return out;
}

function decodeSqliteRecord(payload: Uint8Array, encoding: number): unknown[] {
  const headerLenVar = readSqliteVarint(payload, 0);
  let headerPos = headerLenVar.length;
  const headerEnd = headerLenVar.value;
  const serialTypes: number[] = [];
  while (headerPos < headerEnd && headerPos < payload.byteLength) {
    const st = readSqliteVarint(payload, headerPos);
    serialTypes.push(st.value);
    headerPos += st.length;
  }

  let bodyPos = headerEnd;
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const values: unknown[] = [];
  for (const st of serialTypes) {
    if (st === 0) {
      values.push(null);
    } else if (st === 1) {
      values.push(readSignedIntBE(payload, bodyPos, 1));
      bodyPos += 1;
    } else if (st === 2) {
      values.push(readSignedIntBE(payload, bodyPos, 2));
      bodyPos += 2;
    } else if (st === 3) {
      values.push(readSignedIntBE(payload, bodyPos, 3));
      bodyPos += 3;
    } else if (st === 4) {
      values.push(readSignedIntBE(payload, bodyPos, 4));
      bodyPos += 4;
    } else if (st === 5) {
      values.push(readSignedIntBE(payload, bodyPos, 6));
      bodyPos += 6;
    } else if (st === 6) {
      values.push(readSignedIntBE(payload, bodyPos, 8));
      bodyPos += 8;
    } else if (st === 7) {
      values.push(view.getFloat64(bodyPos, false));
      bodyPos += 8;
    } else if (st === 8) {
      values.push(0);
    } else if (st === 9) {
      values.push(1);
    } else if (st >= 12 && st % 2 === 0) {
      const len = (st - 12) / 2;
      values.push(payload.slice(bodyPos, bodyPos + len));
      bodyPos += len;
    } else if (st >= 13 && st % 2 === 1) {
      const len = (st - 13) / 2;
      values.push(decodeSqliteText(payload.subarray(bodyPos, bodyPos + len), encoding));
      bodyPos += len;
    } else {
      values.push(null);
    }
  }
  return values;
}

function parseCreateTableColumns(sql: string): string[] {
  const openIdx = sql.indexOf("(");
  const closeIdx = sql.lastIndexOf(")");
  if (openIdx < 0 || closeIdx <= openIdx) return [];
  const inner = sql.slice(openIdx + 1, closeIdx);
  const defs: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i]!;
    if (quote) {
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
    } else if (ch === "(") {
      depth++;
    } else if (ch === ")") {
      depth = Math.max(0, depth - 1);
    } else if (ch === "," && depth === 0) {
      defs.push(inner.slice(start, i));
      start = i + 1;
    }
  }
  defs.push(inner.slice(start));

  const cols: string[] = [];
  for (const rawDef of defs) {
    const trimmed = rawDef.replace(/--[^\n]*/gu, "").trim();
    if (!trimmed || /^(?:PRIMARY|FOREIGN|UNIQUE|CHECK|CONSTRAINT)\b/iu.test(trimmed)) continue;
    const match = /^(?:"([^"]+)"|`([^`]+)`|\[([^\]]+)\]|([A-Za-z_][A-Za-z0-9_]*))/u.exec(trimmed);
    const col = match?.[1] ?? match?.[2] ?? match?.[3] ?? match?.[4];
    if (col) cols.push(col.toLowerCase());
  }
  return cols;
}

function readSqliteDatabaseTables(bytes: Uint8Array): Map<string, Record<string, unknown>[]> | null {
  if (bytes.byteLength < 100) return null;
  const magic = new TextDecoder("ascii").decode(bytes.subarray(0, 16));
  if (magic !== SQLITE_MAGIC) return null;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const rawPageSize = view.getUint16(16, false);
  const pageSize = rawPageSize === 1 ? 65536 : rawPageSize;
  const reserved = bytes[20] ?? 0;
  const usableSize = pageSize - reserved;
  const encoding = view.getUint32(56, false) || 1;
  if (pageSize < 512 || usableSize < 480) return null;

  const walkTableBtree = (pageNum: number, visited = new Set<number>()): Array<{ rowid: number; values: unknown[] }> => {
    if (pageNum < 1 || visited.has(pageNum)) return [];
    visited.add(pageNum);
    const pageStart = (pageNum - 1) * pageSize;
    if (pageStart + 12 > bytes.byteLength) return [];
    const headerOffset = pageNum === 1 ? pageStart + 100 : pageStart;
    const pageType = bytes[headerOffset]!;
    const cellCount = view.getUint16(headerOffset + 3, false);

    if (pageType === 0x05) {
      // Interior table B-tree page
      const pointerArrayStart = headerOffset + 12;
      const rightMostChild = view.getUint32(headerOffset + 8, false);
      const rows: Array<{ rowid: number; values: unknown[] }> = [];
      for (let i = 0; i < cellCount; i++) {
        const cellOffset = pageStart + view.getUint16(pointerArrayStart + i * 2, false);
        const leftChild = view.getUint32(cellOffset, false);
        rows.push(...walkTableBtree(leftChild, visited));
      }
      rows.push(...walkTableBtree(rightMostChild, visited));
      return rows;
    }

    if (pageType === 0x0d) {
      // Leaf table B-tree page
      const pointerArrayStart = headerOffset + 8;
      const rows: Array<{ rowid: number; values: unknown[] }> = [];
      for (let i = 0; i < cellCount; i++) {
        const cellOffset = pageStart + view.getUint16(pointerArrayStart + i * 2, false);
        const payloadLenVar = readSqliteVarint(bytes, cellOffset);
        const rowidVar = readSqliteVarint(bytes, cellOffset + payloadLenVar.length);
        const payloadStart = cellOffset + payloadLenVar.length + rowidVar.length;
        const payload = readCellPayload(bytes, pageSize, usableSize, payloadStart, payloadLenVar.value);
        rows.push({ rowid: rowidVar.value, values: decodeSqliteRecord(payload, encoding) });
      }
      return rows;
    }

    return [];
  };

  const tables = new Map<string, Record<string, unknown>[]>();
  const masterRows = walkTableBtree(1);
  for (const row of masterRows) {
    const [type, name, , rootPage, sql] = row.values;
    if (type !== "table" || typeof name !== "string" || typeof rootPage !== "number" || typeof sql !== "string") {
      continue;
    }
    const cols = parseCreateTableColumns(sql);
    const dataRows = walkTableBtree(rootPage);
    const records: Record<string, unknown>[] = [];
    for (const dataRow of dataRows) {
      const rec: Record<string, unknown> = { _rowid: dataRow.rowid };
      for (let c = 0; c < cols.length; c++) {
        rec[cols[c]!] = dataRow.values[c] ?? null;
      }
      records.push(rec);
    }
    tables.set(name.toLowerCase(), records);
  }
  return tables;
}

// ============================================================================
// 4. T3 Export Parser (T3 Code `userdata` SQLite V2 + V1, JSON/JSONL/CSV, T3 Chat)
// ============================================================================

interface T3ThreadBucket {
  readonly id: string;
  title: string;
  projectId: string | null;
  projectName: string | null;
  readonly messages: NormalizedChatMessage[];
  readonly seenMessageIds: Set<string>;
}

function extractT3TablesIntoStore(
  tables: ReadonlyMap<string, Record<string, unknown>[]>,
  projectsById: Map<string, string>,
  threadsById: Map<string, T3ThreadBucket>,
  lookup: ReturnType<typeof buildAssetLookup>,
): void {
  const getTable = (candidates: readonly string[]): Record<string, unknown>[] => {
    for (const name of candidates) {
      const hit = tables.get(name);
      if (hit && hit.length > 0) return hit;
    }
    return [];
  };

  // Discover both V2 (`orchestration_v2_projection_*`) and V1 (`projection_*` / plain) tables.
  // Match `_projects` strictly so `orchestration_v2_projection_threads` is never mistaken for projects!
  const v2TableNames = [...tables.keys()].filter((name) => name.startsWith("orchestration_v2_projection_"));
  const v2ProjectRows = v2TableNames
    .filter((name) => name.endsWith("_projects"))
    .flatMap((name) => tables.get(name) ?? []);
  const v2ThreadRows = v2TableNames
    .filter((name) => name.endsWith("_threads") || name === "orchestration_v2_projection_threads")
    .flatMap((name) => tables.get(name) ?? []);
  const v2MessageRows = v2TableNames
    .filter((name) => name.includes("message") || name.includes("turn_item"))
    .flatMap((name) => tables.get(name) ?? []);

  const v1ProjectRows = getTable(["projection_projects", "projects"]);
  const v1ThreadRows = getTable(["projection_threads", "threads"]);
  const v1MessageRows = getTable(["projection_thread_messages", "thread_messages", "messages"]);

  const ingestProjects = (rows: readonly Record<string, unknown>[]): void => {
    for (const row of rows) {
      const payload = asRecord(typeof row.payload_json === "string" ? safeJsonParse(row.payload_json) : null);
      const id = firstString(row, ["project_id", "id"]) || firstString(payload, ["projectId", "project_id", "id"]);
      const name =
        firstString(row, ["title", "name", "workspace_name"])
        || firstString(payload, ["title", "name", "workspaceName"])
        || basenamePosix(firstString(row, ["workspace_root", "cwd", "path"]) || firstString(payload, ["workspaceRoot", "cwd", "path"]));
      if (id && name && !projectsById.has(id)) projectsById.set(id, name);
    }
  };

  const ingestThreads = (rows: readonly Record<string, unknown>[], skipExisting: boolean): Set<string> => {
    const added = new Set<string>();
    for (const row of rows) {
      const payload = asRecord(typeof row.payload_json === "string" ? safeJsonParse(row.payload_json) : null);
      const id = firstString(row, ["thread_id", "id"]) || firstString(payload, ["threadId", "thread_id", "id"]);
      if (!id) continue;
      if (skipExisting && threadsById.has(id)) continue;
      const title =
        firstString(row, ["title", "name"])
        || firstString(payload, ["title", "name"])
        || "Untitled Thread";
      const projectId =
        firstString(row, ["project_id"]) || firstString(payload, ["projectId", "project_id"]) || null;
      const projectName =
        (projectId ? projectsById.get(projectId) : null)
        || firstString(row, ["project_title", "project_name"])
        || firstString(payload, ["projectTitle", "projectName"])
        || null;
      if (!threadsById.has(id)) {
        threadsById.set(id, {
          id,
          title,
          projectId,
          projectName,
          messages: [],
          seenMessageIds: new Set(),
        });
        added.add(id);
      }
    }
    return added;
  };

  const ingestMessages = (rows: readonly Record<string, unknown>[], allowedThreadIds: Set<string> | null): void => {
    let idx = 0;
    for (const row of rows) {
      const payload = asRecord(
        typeof row.payload_json === "string"
          ? safeJsonParse(row.payload_json)
          : typeof row.data_json === "string"
            ? safeJsonParse(row.data_json)
            : null,
      );
      const threadId =
        firstString(row, ["thread_id"])
        || firstString(payload, ["threadId", "thread_id"])
        || "default";
      if (allowedThreadIds && !allowedThreadIds.has(threadId)) continue;

      let bucket = threadsById.get(threadId);
      if (!bucket) {
        bucket = {
          id: threadId,
          title: firstString(payload, ["threadTitle"]) || `Thread ${threadId}`,
          projectId: null,
          projectName: null,
          messages: [],
          seenMessageIds: new Set(),
        };
        threadsById.set(threadId, bucket);
      }

      const kind = (firstString(row, ["kind", "type", "item_type"]) || firstString(payload, ["kind", "type"])).toLowerCase();
      // Skip non-message turn items (e.g. tool calls / checkpoints / reasoning traces) when V2 turn_items holds mixed items.
      if (
        kind
        && !kind.includes("message")
        && !kind.includes("user")
        && !kind.includes("assistant")
        && !kind.includes("prompt")
        && !kind.includes("response")
        && !row.role
        && !payload?.role
      ) {
        continue;
      }

      const roleRaw =
        firstString(row, ["role", "sender", "author"])
        || firstString(payload, ["role", "sender", "author"])
        || (kind.includes("user") || kind.includes("prompt")
          ? "user"
          : kind.includes("assistant") || kind.includes("response")
            ? "assistant"
            : "message");
      const text =
        extractTextContent(row.text ?? row.content ?? row.body)
        || extractTextContent(payload?.text ?? payload?.content ?? payload?.message ?? payload?.body ?? payload?.parts);
      const attachments = formatAttachmentMarkdown(
        payload?.attachments ?? (typeof row.attachments_json === "string" ? safeJsonParse(row.attachments_json) : undefined),
        "",
        lookup,
      );
      if (!text && attachments.length === 0) continue;

      const msgId =
        firstString(row, ["message_id", "item_id", "id"])
        || firstString(payload, ["messageId", "itemId", "id"])
        || `row-${String(row._rowid ?? idx)}`;
      if (bucket.seenMessageIds.has(msgId)) continue;
      bucket.seenMessageIds.add(msgId);

      const tsRaw =
        row.created_at ?? row.occurred_at ?? row.timestamp
        ?? payload?.createdAt ?? payload?.created_at ?? payload?.occurredAt ?? payload?.timestamp;
      const author = roleRaw.charAt(0).toUpperCase() + roleRaw.slice(1);
      bucket.messages.push({
        id: msgId,
        author,
        text,
        timestampMs: parseTimestampMs(tsRaw),
        timestampLabel: formatUtcTimestamp(tsRaw),
        parentId: firstString(row, ["parent_id", "reply_to"]) || firstString(payload, ["parentId", "replyTo"]) || null,
        attachments,
        orderIndex: Number(row.sequence ?? row.turn_index ?? row._rowid ?? idx++),
      });
    }
  };

  // V2 tables take priority; V1 tables (or secondary legacy DBs like state.sqlite)
  // only fill threads not already present so legacy rows are never duplicated!
  const previouslyImportedThreadIds = new Set(threadsById.keys());
  const hasV2 = v2ThreadRows.length > 0 || v2MessageRows.length > 0;
  ingestProjects(v2ProjectRows);
  ingestProjects(v1ProjectRows);

  if (hasV2) {
    const addedV2Threads = ingestThreads(v2ThreadRows, true);
    const v2Allowed = previouslyImportedThreadIds.size > 0 ? addedV2Threads : null;
    ingestMessages(v2MessageRows, v2Allowed);
    const extraV1Threads = ingestThreads(v1ThreadRows, true);
    if (extraV1Threads.size > 0) {
      ingestMessages(v1MessageRows, extraV1Threads);
    } else if (v2MessageRows.length === 0 && v1MessageRows.length > 0 && addedV2Threads.size > 0) {
      ingestMessages(v1MessageRows, addedV2Threads);
    }
  } else {
    const addedV1Threads = ingestThreads(v1ThreadRows, true);
    if (previouslyImportedThreadIds.size === 0) {
      ingestMessages(v1MessageRows, null);
    } else if (addedV1Threads.size > 0) {
      ingestMessages(v1MessageRows, addedV1Threads);
    }
  }
}

export function parseT3Export(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "T3 Workspace",
): ParsedWorkspaceImport {
  const { warnings, lookup, drafts, ensureFolder, ensureGroup } = createWorkspaceParserContext("t3", files);

  const projectsById = new Map<string, string>();
  const threadsById = new Map<string, T3ThreadBucket>();

  // 1. Parse T3 Code SQLite databases (`statev2.sqlite` preferred over `state.sqlite`!)
  const sqliteFiles = files
    .filter((f) => f.bytes && /\.(?:sqlite|sqlite3|db)$/iu.test(f.path))
    .sort((a, b) => {
      const aV2 = /statev2\./iu.test(a.path) ? 0 : 1;
      const bV2 = /statev2\./iu.test(b.path) ? 0 : 1;
      return aV2 - bV2 || a.path.localeCompare(b.path);
    });
  for (const dbFile of sqliteFiles) {
    const tables = readSqliteDatabaseTables(dbFile.bytes!);
    if (!tables) {
      warnings.push(`Skipped invalid SQLite file "${dbFile.path}"`);
      continue;
    }
    extractT3TablesIntoStore(tables, projectsById, threadsById, lookup);
  }

  // 2. Parse T3 Chat `threads-export-*.json` and T3 Code JSON / JSONL dumps (`role` / `text` / `created_at`)
  const appendJsonMessageToBucket = (bucket: T3ThreadBucket, m: Record<string, unknown>, fallbackId: string, orderIndex: number) => {
    const role = firstString(m, ["role", "author", "sender"]) || "message";
    const text = extractTextContent(m.text ?? m.content ?? m.body ?? m.parts);
    const attachments = formatAttachmentMarkdown(m.attachments ?? m.files, "", lookup);
    if (!text && attachments.length === 0) return;
    const msgId = firstString(m, ["id", "message_id", "messageId"]) || fallbackId;
    if (bucket.seenMessageIds.has(msgId)) return;
    bucket.seenMessageIds.add(msgId);
    const tsRaw = m.created_at ?? m.createdAt ?? m.timestamp;
    bucket.messages.push({
      id: msgId,
      author: role.charAt(0).toUpperCase() + role.slice(1),
      text,
      timestampMs: parseTimestampMs(tsRaw),
      timestampLabel: formatUtcTimestamp(tsRaw),
      parentId: firstString(m, ["parent_id", "parentId", "reply_to", "replyTo"]) || null,
      attachments,
      orderIndex,
    });
  };

  const jsonFiles = sortedTextFiles(files, JSON_EXT_RE);
  for (const file of jsonFiles) {
    const parsedItems = parseJsonOrJsonl(file.text ?? "");
    const flatMessages: Record<string, unknown>[] = [];
    for (const item of parsedItems) {
      const rec = asRecord(item);
      if (!rec) continue;
      let handledContainer = false;
      if (Array.isArray(rec.projects)) {
        handledContainer = true;
        for (const pRaw of rec.projects) {
          const p = asRecord(pRaw);
          const pid = firstString(p, ["id", "project_id", "projectId"]);
          const pname = firstString(p, ["name", "title"]);
          if (pid && pname && !projectsById.has(pid)) projectsById.set(pid, pname);
        }
      }
      if (Array.isArray(rec.threads)) {
        handledContainer = true;
        for (let t = 0; t < rec.threads.length; t++) {
          const thr = asRecord(rec.threads[t]);
          if (!thr) continue;
          const id = firstString(thr, ["id", "thread_id", "threadId"]) || `${file.path}#${t + 1}`;
          let bucket = threadsById.get(id);
          if (!bucket) {
            const projectId = firstString(thr, ["project_id", "projectId"]) || null;
            bucket = {
              id,
              title: firstString(thr, ["title", "name"]) || `Thread ${t + 1}`,
              projectId,
              projectName: (projectId ? projectsById.get(projectId) : null) || firstString(thr, ["project", "projectName"]) || null,
              messages: [],
              seenMessageIds: new Set(),
            };
            threadsById.set(id, bucket);
          }
          const msgs = Array.isArray(thr.messages) ? thr.messages : [];
          for (let mIdx = 0; mIdx < msgs.length; mIdx++) {
            const m = asRecord(msgs[mIdx]);
            if (m) appendJsonMessageToBucket(bucket, m, `${id}-m-${mIdx}`, bucket.messages.length);
          }
        }
      }
      if (Array.isArray(rec.messages)) {
        handledContainer = true;
        for (const mRaw of rec.messages) {
          const m = asRecord(mRaw);
          if (m) flatMessages.push(m);
        }
      } else if (!handledContainer && (rec.role || rec.text || rec.content)) {
        flatMessages.push(rec);
      }
    }

    if (flatMessages.length > 0) {
      let idx = 0;
      const defaultTid = basenamePosix(file.path).replace(/\.(?:json|jsonl|ndjson)$/iu, "");
      for (const m of flatMessages) {
        const tid = firstString(m, ["thread_id", "threadId", "conversation_id", "conversationId"]) || defaultTid;
        let bucket = threadsById.get(tid);
        if (!bucket) {
          bucket = {
            id: tid,
            title: firstString(m, ["thread_title", "title"]) || tid,
            projectId: firstString(m, ["project_id", "projectId"]) || null,
            projectName: firstString(m, ["project", "project_name"]) || null,
            messages: [],
            seenMessageIds: new Set(),
          };
          threadsById.set(tid, bucket);
        }
        appendJsonMessageToBucket(bucket, m, `${tid}-${idx}`, bucket.messages.length);
        idx++;
      }
    }
  }

  // 3. Parse T3 Code CSV exports (`role`, `text`, `created_at`, optional `thread_id`/`title`/`project`)
  const csvFiles = sortedTextFiles(files, CSV_EXT_RE);
  for (const file of csvFiles) {
    const rows = parseCsvRows(file.text ?? "");
    if (rows.length < 2) continue;
    const headers = rows[0]!.map((h) => h.trim().toLowerCase());
    const col = (names: readonly string[]) => headers.findIndex((h) => names.includes(h));
    const roleCol = col(["role", "sender", "author"]);
    const textCol = col(["text", "content", "body", "message"]);
    const createdCol = col(["created_at", "createdat", "timestamp"]);
    const threadCol = col(["thread_id", "threadid"]);
    const titleCol = col(["title", "thread_title"]);
    const projectCol = col(["project", "project_name"]);
    if (textCol < 0) continue;
    const defaultTid = basenamePosix(file.path).replace(/\.csv$/iu, "");
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r]!;
      const text = (row[textCol] ?? "").trim();
      if (!text) continue;
      const tid = (threadCol >= 0 ? row[threadCol]?.trim() : "") || defaultTid;
      let bucket = threadsById.get(tid);
      if (!bucket) {
        bucket = {
          id: tid,
          title: (titleCol >= 0 ? row[titleCol]?.trim() : "") || tid,
          projectId: null,
          projectName: (projectCol >= 0 ? row[projectCol]?.trim() : "") || null,
          messages: [],
          seenMessageIds: new Set(),
        };
        threadsById.set(tid, bucket);
      }
      const role = (roleCol >= 0 ? row[roleCol]?.trim() : "") || "message";
      const tsRaw = createdCol >= 0 ? row[createdCol]?.trim() : "";
      bucket.messages.push({
        id: `${tid}-csv-${r}`,
        author: role.charAt(0).toUpperCase() + role.slice(1),
        text,
        timestampMs: parseTimestampMs(tsRaw),
        timestampLabel: formatUtcTimestamp(tsRaw),
        parentId: null,
        attachments: [],
        orderIndex: r,
      });
    }
  }

  // Emit project folder pages + thread pages (preserving duplicate thread titles via thread.id!).
  // Keep `exportPath` at root so relative attachment paths (computed with pageDir="") always resolve cleanly,
  // while project hierarchy lives in `parentSourceKey`.
  for (const bucket of threadsById.values()) {
    const projectName = bucket.projectName || (bucket.projectId ? projectsById.get(bucket.projectId) ?? null : null);
    const parentSourceKey = ensureGroup(projectName, null);
    const exportPath = `${bucket.id}.md`;
    drafts.push({
      sourceKey: `t3:thread:${bucket.id}`,
      parentSourceKey,
      exportPath,
      title: bucket.title,
      rawBody: renderThreadedTimelineMarkdown(bucket.messages),
      sourceKind: "page",
      aliasPaths: [exportPath, ...(projectName ? [`${projectName}/${bucket.id}.md`] : [])],
    });
  }

  appendMarkdownFilesAsPages("t3", files, drafts, ensureFolder);
  return finalizeWorkspaceImport("t3", defaultWorkspaceName, drafts, lookup.assetPaths, warnings);
}

// ============================================================================
// 5. Orca Export Parser (CLI Conversation JSON, `orca worktree show --json`, Markdown)
// ============================================================================

export function parseOrcaExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Orca Workspace",
): ParsedWorkspaceImport {
  const { warnings, lookup, drafts, ensureFolder, ensureGroup: ensureOrcaGroup } = createWorkspaceParserContext("orca", files);
  const jsonFiles = sortedTextFiles(files, JSON_EXT_RE);

  for (const file of jsonFiles) {
    const clean = normalizeNotionPosixPath(file.path);
    const dir = dirnamePosix(clean);
    const parsedItems = parseJsonOrJsonl(file.text ?? "");

    const renderOrderedEntries = (entries: readonly unknown[], limited: boolean): string => {
      const blocks: string[] = [];
      for (const entryRaw of entries) {
        const entry = asRecord(entryRaw);
        if (!entry) continue;
        const role = firstString(entry, ["role", "author", "sender", "kind", "type"]) || "entry";
        const text = extractTextContent(entry.text ?? entry.content ?? entry.body ?? entry.output ?? entry.message);
        const attachments = formatAttachmentMarkdown(entry.attachments ?? entry.files, dir, lookup);
        if (!text && attachments.length === 0) continue;
        const tsRaw = entry.timestamp ?? entry.createdAt ?? entry.created_at;
        const tsLabel = formatUtcTimestamp(tsRaw);
        const header = tsLabel ? `**${role}** (${tsLabel})` : `**${role}**`;
        blocks.push([header, text, ...attachments].filter(Boolean).join("\n"));
      }
      if (limited) {
        blocks.push("> Note: Source Orca export was truncated (`limited: true`); only partial entries are included.");
      }
      return blocks.join("\n\n");
    };

    const ingestAgentReadResult = (readRec: Record<string, unknown>, fallbackIdx: number, fallbackProject: string) => {
      const entries = Array.isArray(readRec.entries) ? readRec.entries : [];
      const sessionId =
        firstString(readRec, ["orcaSessionId", "sessionId", "session_id", "conversationId", "id"])
        || `${clean}-entries-${fallbackIdx}`;
      const title =
        firstString(readRec, ["title", "name", "sessionName", "summary", "agentName", "agent"])
        || basenamePosix(clean).replace(/\.(?:json|jsonl|ndjson)$/iu, "")
        || sessionId;
      const wtObj = asRecord(readRec.worktree);
      const group =
        firstString(asRecord(readRec.project), ["name"])
        || firstString(wtObj, ["repoName", "repo", "project", "name", "branch"])
        || firstString(readRec, ["project", "repoName", "repo", "repository", "worktree"])
        || fallbackProject;
      const limited = readRec.limited === true;
      if (limited) {
        warnings.push(`Orca session "${title}" (${sessionId}) was truncated in the source export (limited: true); only partial entries are included.`);
      }
      const parentSourceKey = ensureOrcaGroup(group, ensureFolder(dir));
      drafts.push({
        sourceKey: `orca:session:${sessionId}`,
        parentSourceKey,
        exportPath: `${dir ? `${dir}/` : ""}${sessionId}.md`,
        title,
        rawBody: renderOrderedEntries(entries, limited),
        sourceKind: "page",
        aliasPaths: [],
      });
    };

    const ingestConversationList = (
      list: readonly unknown[],
      containerProject: string,
      keySuffix: string,
    ) => {
      for (let i = 0; i < list.length; i++) {
        const conv = asRecord(list[i]);
        if (!conv) continue;
        if (Array.isArray(conv.entries)) {
          ingestAgentReadResult(conv, i, containerProject);
          continue;
        }
        const convId = firstString(conv, ["orcaSessionId", "id", "sessionId", "session_id", "conversationId"]) || `${clean}-${keySuffix}-${i + 1}`;
        const convTitle = firstString(conv, ["title", "name", "summary"]) || `Conversation ${i + 1}`;
        const group =
          firstString(asRecord(conv.project), ["name"])
          || firstString(conv, ["project", "repoName", "repo", "worktree", "branch"])
          || containerProject;
        const parentSourceKey = ensureOrcaGroup(group, ensureFolder(dir));
        const msgs = Array.isArray(conv.messages)
          ? conv.messages
          : Array.isArray(conv.turns)
            ? conv.turns
            : [];
        drafts.push({
          sourceKey: `orca:conv:${convId}`,
          parentSourceKey,
          exportPath: `${dir ? `${dir}/` : ""}${convId}.md`,
          title: convTitle,
          rawBody: renderThreadedTimelineMarkdown(normalizeRaftMessages(msgs, dir, lookup)),
          sourceKind: "page",
          aliasPaths: [],
        });
      }
    };

    const ingestWorktree = (worktreeRec: Record<string, unknown>, wtIdx: number, fallbackProject: string) => {
      const wtId = firstString(worktreeRec, ["worktreeId", "id", "name", "displayName", "branch"]) || `${basenamePosix(clean).replace(/\.json$/iu, "")}-${wtIdx}`;
      const wtTitle = firstString(worktreeRec, ["title", "displayName", "name", "branch"]) || wtId;
      const project = firstString(asRecord(worktreeRec.project), ["name"])
        || firstString(worktreeRec, ["repoName", "repo", "project", "repository"])
        || fallbackProject;
      const parentSourceKey = ensureOrcaGroup(project, ensureFolder(dir));
      const sections: string[] = [];
      const meta: string[] = [];
      const branch = firstString(worktreeRec, ["branch"]);
      const baseBranch = firstString(worktreeRec, ["baseBranch", "base_branch"]);
      const wtPath = firstString(worktreeRec, ["path", "worktreePath", "rootPath"]);
      const status = firstString(worktreeRec, ["status", "state"]);
      const prUrl = firstString(worktreeRec, ["prUrl", "pr_url"]) || firstString(asRecord(worktreeRec.pr), ["url"]);
      if (branch) meta.push(`- **Branch**: \`${branch}\``);
      if (baseBranch) meta.push(`- **Base branch**: \`${baseBranch}\``);
      if (wtPath) meta.push(`- **Path**: \`${wtPath}\``);
      if (status) meta.push(`- **Status**: ${status}`);
      if (prUrl) meta.push(`- **PR**: ${prUrl}`);
      if (meta.length > 0) sections.push(meta.join("\n"));

      const reviewComments = Array.isArray(worktreeRec.diffComments)
        ? worktreeRec.diffComments
        : Array.isArray(worktreeRec.reviewComments)
          ? worktreeRec.reviewComments
          : Array.isArray(worktreeRec.comments)
            ? worktreeRec.comments
            : [];
      if (reviewComments.length > 0) {
        const commentBlocks: string[] = ["## Review notes"];
        for (const cRaw of reviewComments) {
          const c = asRecord(cRaw);
          if (!c) continue;
          const fileRef = firstString(c, ["file", "path", "filePath"]);
          const lineRef = firstString(c, ["line", "lineRange", "startLine"]);
          const author = firstString(asRecord(c.author), ["name"]) || firstString(c, ["author", "sender"]) || "Reviewer";
          const body = extractTextContent(c.body ?? c.comment ?? c.text ?? c.content);
          const loc = fileRef ? ` \`${fileRef}${lineRef ? `:${lineRef}` : ""}\`` : "";
          commentBlocks.push(`- **${author}**${loc}: ${body}`);
          if (Array.isArray(c.replies)) {
            for (const rRaw of c.replies) {
              const r = asRecord(rRaw);
              if (!r) continue;
              const rAuthor = firstString(asRecord(r.author), ["name"]) || firstString(r, ["author", "sender"]) || "Reply";
              commentBlocks.push(`  - **${rAuthor}**: ${extractTextContent(r.body ?? r.text ?? r.content)}`);
            }
          }
        }
        sections.push(commentBlocks.join("\n"));
      }

      if (Array.isArray(worktreeRec.messages) && worktreeRec.messages.length > 0) {
        sections.push(`## Conversation\n\n${renderThreadedTimelineMarkdown(normalizeRaftMessages(worktreeRec.messages, dir, lookup))}`);
      }
      if (Array.isArray(worktreeRec.entries) && worktreeRec.entries.length > 0) {
        sections.push(`## Entries\n\n${renderOrderedEntries(worktreeRec.entries, worktreeRec.limited === true)}`);
      }

      const nestedConvs = Array.isArray(worktreeRec.conversations)
        ? worktreeRec.conversations
        : Array.isArray(worktreeRec.sessions)
          ? worktreeRec.sessions
          : Array.isArray(worktreeRec.threads)
            ? worktreeRec.threads
            : null;

      if (sections.length > 0 || !nestedConvs) {
        drafts.push({
          sourceKey: `orca:worktree:${wtId}:${wtIdx}`,
          parentSourceKey,
          exportPath: `${dir ? `${dir}/` : ""}${wtId}.md`,
          title: wtTitle,
          rawBody: sections.join("\n\n"),
          sourceKind: "page",
          aliasPaths: [],
        });
      }
      if (nestedConvs) {
        ingestConversationList(nestedConvs, project || wtTitle, `wt-${wtIdx}`);
      }
    };

    // Unwrap official Orca CLI `CommandResultOutput` envelopes (`{ ok: true, result: ... }`).
    const unwrappedItems: Record<string, unknown>[] = [];
    for (const rawItem of parsedItems) {
      const itemRec = asRecord(rawItem);
      if (!itemRec) continue;
      if (itemRec.ok === false) {
        const errMsg = firstString(asRecord(itemRec.error), ["message"]) || firstString(itemRec, ["error"]);
        if (errMsg) warnings.push(`Skipped failed Orca command output in "${clean}": ${errMsg}`);
        continue;
      }
      if (itemRec.ok === true && "result" in itemRec) {
        if (Array.isArray(itemRec.result)) {
          for (const sub of itemRec.result) {
            const subRec = asRecord(sub);
            if (subRec) unwrappedItems.push(subRec);
          }
        } else {
          const resRec = asRecord(itemRec.result);
          if (resRec) unwrappedItems.push(resRec);
        }
        continue;
      }
      unwrappedItems.push(itemRec);
    }

    for (let idx = 0; idx < unwrappedItems.length; idx++) {
      const rec = unwrappedItems[idx]!;
      let handled = false;
      const containerProject =
        firstString(asRecord(rec.project), ["name"])
        || firstString(rec, ["project", "repoName", "repo", "repository", "worktree"]);

      // Case A: Official `AgentReadResult` (`{ orcaSessionId, entries: [{ role, text }], limited? }`)
      if (Array.isArray(rec.entries)) {
        handled = true;
        ingestAgentReadResult(rec, idx, containerProject);
      }

      // Case B: Array of worktrees (`{ worktrees: [{ branch, reviewComments, conversations }] }`)
      if (Array.isArray(rec.worktrees)) {
        handled = true;
        for (let w = 0; w < rec.worktrees.length; w++) {
          const wt = asRecord(rec.worktrees[w]);
          if (wt) ingestWorktree(wt, idx * 100 + w, containerProject);
        }
      }

      // Case C: Single worktree object (`{ worktree: {...} }` or top-level worktree record)
      const explicitWorktree = asRecord(rec.worktree);
      const isTopLevelWorktree = !explicitWorktree
        && !Array.isArray(rec.worktrees)
        && !Array.isArray(rec.entries)
        && Boolean(rec.branch || rec.diffComments || rec.reviewComments || rec.worktreePath || rec.rootPath);
      if (explicitWorktree) {
        handled = true;
        ingestWorktree(explicitWorktree, idx, containerProject);
      } else if (isTopLevelWorktree) {
        handled = true;
        ingestWorktree(rec, idx, containerProject);
      }

      // Case D: Container holding `conversations` / `sessions` / `threads` (when not already ingested inside top-level worktree)
      if (!isTopLevelWorktree) {
        const list = Array.isArray(rec.conversations)
          ? rec.conversations
          : Array.isArray(rec.sessions)
            ? rec.sessions
            : Array.isArray(rec.threads)
              ? rec.threads
              : null;
        if (list) {
          handled = true;
          ingestConversationList(list, containerProject, `c-${idx}`);
        }
      }

      // Case E: Single conversation object (`{ id, title, messages: [...] }`)
      if (!handled && (Array.isArray(rec.messages) || Array.isArray(rec.turns))) {
        ingestConversationList([rec], containerProject, `single-${idx}`);
      }
    }
  }

  appendMarkdownFilesAsPages("orca", files, drafts, ensureFolder);
  return finalizeWorkspaceImport("orca", defaultWorkspaceName, drafts, lookup.assetPaths, warnings);
}
