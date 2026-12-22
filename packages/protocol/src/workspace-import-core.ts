import { sanitizePageTitle } from "./page-markdown.js";
import { isPlainRecord } from "./plain-record.js";

export interface ImportRawFileLike {
  readonly path: string;
  readonly text?: string;
  readonly bytes?: Uint8Array;
}

export interface ImportPageDraft {
  readonly sourceKey: string;
  readonly notionId?: string | null;
  readonly parentSourceKey: string | null;
  readonly exportPath: string;
  readonly title: string;
  readonly rawBody: string;
  readonly sourceKind: "page" | "database" | "database_row" | "folder";
  readonly aliasPaths: readonly string[];
}

export const SKIP_IMPORT_SEGMENTS = new Set([
  ".obsidian", ".trash", ".git", "__MACOSX", "node_modules", ".DS_Store",
]);

export function normalizePosixPath(path: string): string {
  const stack: string[] = [];
  for (const seg of path.replaceAll("\\", "/").split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") stack.pop();
    else stack.push(seg);
  }
  return stack.join("/");
}

export function dirnamePosix(path: string): string {
  const idx = path.lastIndexOf("/");
  return idx < 0 ? "" : path.slice(0, idx);
}

export function basenamePosix(path: string): string {
  const idx = path.lastIndexOf("/");
  return idx >= 0 ? path.slice(idx + 1) : path;
}

export function stemTitle(path: string): string {
  return basenamePosix(path).replace(/\.[^.]+$/u, "").replaceAll("+", " ");
}

export function relativePosixPath(fromDir: string, toPath: string, fallback = "."): string {
  const from = fromDir ? fromDir.split("/").filter(Boolean) : [];
  const to = toPath.split("/").filter(Boolean);
  let shared = 0;
  while (shared < from.length && shared < to.length && from[shared] === to[shared]) shared += 1;
  return [...from.slice(shared).map(() => ".."), ...to.slice(shared)].join("/") || fallback;
}

export function safeImportTitle(raw: string | null | undefined, fallback = "Untitled"): string {
  const cleaned = (raw ?? "").replace(/\s+/gu, " ").trim();
  return sanitizePageTitle(cleaned || fallback) ?? fallback;
}

export function asObj(value: unknown): Record<string, unknown> | null {
  return isPlainRecord(value) ? value : null;
}

export function firstStr(obj: Record<string, unknown> | null, keys: readonly string[]): string {
  if (!obj) return "";
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim()) return val.trim();
    if (typeof val === "number" && Number.isFinite(val)) return String(val);
  }
  return "";
}

export function extractTextContent(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    const parts: string[] = [];
    for (const item of value) {
      if (typeof item === "string") parts.push(item);
      else {
        const rec = asObj(item);
        if (!rec) continue;
        const text = firstStr(rec, ["text", "content", "value", "markdown", "body"]);
        if (text) parts.push(text);
        else if (rec.content) {
          const nested = extractTextContent(rec.content);
          if (nested) parts.push(nested);
        }
      }
    }
    return parts.join("\n").trim();
  }
  const rec = asObj(value);
  if (!rec) return "";
  for (const key of ["text", "content", "markdown", "body", "message", "delta", "parts"]) {
    if (rec[key] !== undefined) {
      const extracted = extractTextContent(rec[key]);
      if (extracted) return extracted;
    }
  }
  return "";
}

export function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function parseJsonOrJsonl(text: string): unknown[] {
  const whole = safeJsonParse(text);
  if (whole !== undefined) return Array.isArray(whole) ? whole : [whole];
  const rows: unknown[] = [];
  for (const line of text.split(/\r?\n/u)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parsed = safeJsonParse(trimmed);
    if (parsed !== undefined) rows.push(parsed);
  }
  return rows;
}

export function parseTimestampMs(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value > 1e12 ? value : value * 1000;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return 0;
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric)) return numeric > 1e12 ? numeric : numeric * 1000;
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function formatUtcTimestamp(value: unknown): string {
  const ms = parseTimestampMs(value);
  if (ms <= 0) return typeof value === "string" ? value.trim() : "";
  return new Date(ms).toISOString().replace("T", " ").replace(/\.\d{3}Z$/u, " UTC");
}

/** RFC 4180 CSV parser supporting UTF-8 BOM, quoted fields, escaped quotes, and multiline cells. */
export function parseCsvRows(input: string): string[][] {
  const text = input.startsWith("\uFEFF") ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell.length === 0) inQuotes = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((v) => v.length > 0)) rows.push(row);
  }
  return rows;
}

export function escapeTableCell(value: string): string {
  return value.replace(/\r?\n/gu, "<br>").replace(/[\\|]/gu, "\\$&").trim();
}

export function formatMarkdownTable(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const width = Math.max(headers.length, ...rows.map((r) => r.length));
  if (width === 0) return "";
  const padRow = (row: readonly string[]) =>
    `| ${Array.from({ length: width }, (_, i) => row[i] ?? "").join(" | ")} |`;
  return [
    padRow(headers),
    `| ${Array(width).fill("---").join(" | ")} |`,
    ...rows.map(padRow),
  ].join("\n");
}

/** Extracts `title:` from YAML frontmatter in O(n) time without backtracking. */
export function extractFrontmatterTitle(yaml: string): string | null {
  for (const rawLine of yaml.split(/\r?\n/u)) {
    if (rawLine.length >= 6 && rawLine.slice(0, 6).toLowerCase() === "title:") {
      let value = rawLine.slice(6).trim();
      if (value.startsWith('"') || value.startsWith("'")) value = value.slice(1);
      if (value.endsWith('"') || value.endsWith("'")) value = value.slice(0, -1);
      value = value.trim();
      if (value) return value;
    }
  }
  return null;
}

export function splitFrontmatter(text: string): { title: string | null; body: string; hasFrontmatter: boolean } {
  if (!text.startsWith("---\n") && !text.startsWith("---\r\n")) {
    return { title: null, body: text, hasFrontmatter: false };
  }
  const end = text.indexOf("\n---", 3);
  if (end < 0) return { title: null, body: text, hasFrontmatter: false };
  const title = extractFrontmatterTitle(text.slice(4, end));
  return { title, body: text.slice(end + 4).replace(/^\r?\n/u, ""), hasFrontmatter: true };
}

/** Extracts the first `# Heading` line in O(n) time without backtracking. */
export function extractFirstMarkdownH1(markdown: string): {
  readonly title: string;
  readonly withoutLine: string;
} | null {
  let offset = 0;
  while (offset <= markdown.length) {
    const nl = markdown.indexOf("\n", offset);
    const lineEnd = nl < 0 ? markdown.length : nl;
    const rawLine = lineEnd > offset && markdown[lineEnd - 1] === "\r"
      ? markdown.slice(offset, lineEnd - 1)
      : markdown.slice(offset, lineEnd);
    if (rawLine.length >= 2 && rawLine[0] === "#" && (rawLine[1] === " " || rawLine[1] === "\t")) {
      const title = rawLine.slice(1).trim();
      if (title) {
        const nextOffset = nl < 0 ? markdown.length : nl + 1;
        return { title, withoutLine: (markdown.slice(0, offset) + markdown.slice(nextOffset)).trim() };
      }
    }
    if (nl < 0) break;
    offset = nl + 1;
  }
  return null;
}

export function preferFrontmatterTitle(title: string | null, body: string): string {
  if (!title) return body;
  const trimmed = body.trimStart();
  if (trimmed.length < 2 || trimmed[0] !== "#" || (trimmed[1] !== " " && trimmed[1] !== "\t")) return body;
  const nl = trimmed.indexOf("\n");
  const firstLine = (nl < 0 ? trimmed : trimmed.slice(0, nl)).replace(/\r$/u, "");
  const h1Text = firstLine.slice(1).trim();
  if (!h1Text || h1Text === title.trim()) return body;
  const rest = nl < 0 ? "" : trimmed.slice(nl + 1).trimStart();
  return `## ${h1Text}\n\n${rest}`.trim();
}

export function claimSourceKey(used: Set<string>, base: string): string {
  let key = base;
  let suffix = 2;
  while (used.has(key)) key = `${base}#${suffix++}`;
  used.add(key);
  return key;
}

export interface AssetLookup {
  readonly assetPaths: string[];
  readonly byLowerPath: Map<string, string>;
  readonly byLowerBase: Map<string, string[]>;
}

const NON_BINARY_ASSET_EXT = /\.(?:json|jsonl|ndjson|csv|tsv|md|markdown|txt|sqlite|sqlite3|db|sqlite-wal|sqlite-shm)$/iu;
const IMAGE_EXT = /\.(?:png|jpe?g|gif|webp|svg|bmp|avif)$/iu;

export function buildAssetLookup(files: readonly ImportRawFileLike[]): AssetLookup {
  const assetPaths: string[] = [];
  const byLowerPath = new Map<string, string>();
  const byLowerBase = new Map<string, string[]>();
  for (const file of files) {
    if (!file.bytes || NON_BINARY_ASSET_EXT.test(file.path)) continue;
    const clean = normalizePosixPath(file.path);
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

export function resolveLocalAssetPath(hint: string, lookup: AssetLookup, preferredDir = ""): string | null {
  const cleaned = normalizePosixPath(hint.replace(/^file:\/\//iu, ""));
  if (!cleaned) return null;
  const direct = lookup.byLowerPath.get(cleaned.toLowerCase());
  if (direct) return direct;
  if (preferredDir) {
    const relHit = lookup.byLowerPath.get(normalizePosixPath(`${preferredDir}/${cleaned}`).toLowerCase());
    if (relHit) return relHit;
  }
  const matches = lookup.byLowerBase.get(basenamePosix(cleaned).toLowerCase());
  if (!matches?.length) return null;
  if (matches.length === 1) return matches[0]!;
  if (cleaned.includes("/")) {
    const suffix = `/${cleaned.toLowerCase()}`;
    const suffixMatches = matches.filter((c) => c.toLowerCase().endsWith(suffix));
    if (suffixMatches.length === 1) return suffixMatches[0]!;
  }
  return null;
}

function resolveAssetByIdHint(idHint: string, name: string, lookup: AssetLookup): string | null {
  const idLower = idHint.toLowerCase();
  const baseLower = basenamePosix(name).toLowerCase();
  const exact = lookup.assetPaths.filter((c) => {
    const l = c.toLowerCase();
    return l.includes(`/${idLower}/`) || l.startsWith(`${idLower}/`) || basenamePosix(l).includes(idLower);
  });
  const pool = exact.length > 0 ? exact : lookup.assetPaths.filter((c) => c.toLowerCase().includes(idLower));
  if (pool.length === 1) return pool[0]!;
  if (pool.length > 1 && baseLower) {
    const named = pool.filter((c) => basenamePosix(c).toLowerCase() === baseLower);
    if (named.length === 1) return named[0]!;
  }
  return null;
}

export function formatAttachmentMarkdown(raw: unknown, pageDir: string, lookup: AssetLookup): string[] {
  if (!Array.isArray(raw)) return [];
  const lines: string[] = [];
  for (const item of raw) {
    if (typeof item === "string") {
      const local = resolveLocalAssetPath(item, lookup, pageDir);
      const target = local ? relativePosixPath(pageDir, local, local) : item;
      const name = basenamePosix(local ?? item) || "attachment";
      lines.push(IMAGE_EXT.test(name) ? `![${name}](${target})` : `[${name}](${target})`);
      continue;
    }
    const rec = asObj(item);
    if (!rec) continue;
    const name = firstStr(rec, ["name", "title", "filename", "fileName", "original_name"]) || "attachment";
    const pathHint = firstStr(rec, ["local_path", "localPath", "path", "file_path", "filePath", "storagePath", "relativePath"]);
    const idHint = firstStr(rec, ["id", "file_id", "attachmentId"]);
    const url = firstStr(rec, ["url_private_download", "url_private", "permalink", "url", "href"]);
    const local =
      (pathHint ? resolveLocalAssetPath(pathHint, lookup, pageDir) : null)
      ?? (idHint ? resolveAssetByIdHint(idHint, name, lookup) : null)
      ?? resolveLocalAssetPath(name, lookup, pageDir);
    const target = local ? relativePosixPath(pageDir, local, local) : url;
    if (target) lines.push(IMAGE_EXT.test(local ?? name) && local ? `![${name}](${target})` : `[${name}](${target})`);
    else lines.push(`Attachment: ${name}`);
  }
  return lines;
}

export interface NormalizedChatMessage {
  readonly id: string;
  readonly author: string;
  readonly text: string;
  readonly timestampMs: number;
  readonly timestampLabel: string;
  readonly parentId: string | null;
  readonly attachments: readonly string[];
  readonly orderIndex: number;
}

export function normalizeChatMessages(rows: readonly unknown[], pageDir: string, lookup: AssetLookup): NormalizedChatMessage[] {
  const out: NormalizedChatMessage[] = [];
  const seen = new Set<string>();
  let idx = 0;
  for (const raw of rows) {
    const rec = asObj(raw);
    if (!rec) continue;
    const senderRec = asObj(rec.sender) ?? asObj(rec.author);
    const author =
      firstStr(senderRec, ["name", "displayName", "handle"])
      || firstStr(rec, ["senderName", "sender_name", "authorName"])
      || firstStr(senderRec, ["id"])
      || firstStr(rec, ["sender", "author", "role"])
      || "Unknown";
    const text = extractTextContent(rec.text ?? rec.content ?? rec.body ?? rec.markdown);
    const id = firstStr(rec, ["id", "messageId", "message_id"]);
    const threadRec = asObj(rec.thread);
    const parentId =
      firstStr(rec, ["replyTo", "reply_to", "parentId", "parent_id", "parentMessageId"])
      || firstStr(threadRec, ["parentMessageId", "rootMessageId"])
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

export function renderThreadedTimelineMarkdown(messages: readonly NormalizedChatMessage[]): string {
  const ordered = [...messages].sort((a, b) => a.timestampMs - b.timestampMs || a.orderIndex - b.orderIndex);
  const byId = new Map<string, NormalizedChatMessage>();
  for (const msg of ordered) if (msg.id) byId.set(msg.id, msg);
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
  const emit = (msg: NormalizedChatMessage, quotePrefix: string): void => {
    const header = msg.timestampLabel ? `**${msg.author}** (${msg.timestampLabel})` : `**${msg.author}**`;
    const bodyLines = [
      ...(msg.text ? msg.text.split(/\r?\n/u).map((l) => `${quotePrefix}${l}`) : []),
      ...msg.attachments.map((att) => `${quotePrefix}${att}`),
    ];
    sections.push([`${quotePrefix}${header}`, ...bodyLines].join("\n"));
    const children = msg.id ? repliesByParent.get(msg.id) : undefined;
    if (children?.length) {
      children.sort((a, b) => a.timestampMs - b.timestampMs || a.orderIndex - b.orderIndex);
      for (const child of children) emit(child, quotePrefix ? `${quotePrefix}> ` : "> ");
    }
  };
  for (const root of roots) emit(root, "");
  return sections.join("\n\n");
}

/** Shared tree builder unifying folder/group synthesis, title deduplication, markdown ingestion, and finalization. */
export class ImportTreeBuilder {
  readonly drafts: ImportPageDraft[] = [];
  readonly warnings: string[] = [];
  readonly lookup: AssetLookup;
  private readonly folders = new Map<string, string>();
  private readonly groups = new Map<string, string>();
  private readonly titles = new Map<string, number>();

  constructor(
    private readonly prefix: string,
    files: readonly ImportRawFileLike[],
    private readonly mode: "knowledge" | "workspace" = "workspace",
  ) {
    this.lookup = buildAssetLookup(files);
  }

  uniqueTitle(base: string): string {
    const seen = this.titles.get(base.toLowerCase()) ?? 0;
    this.titles.set(base.toLowerCase(), seen + 1);
    return seen === 0 ? base : `${base} (${seen + 1})`;
  }

  ensureFolder(folderPath: string): string | null {
    const clean = this.mode === "workspace" ? normalizePosixPath(folderPath) : folderPath;
    if (!clean) return null;
    const lower = clean.toLowerCase();
    const existing = this.folders.get(lower);
    if (existing) return existing;
    const parentSourceKey = this.ensureFolder(dirnamePosix(clean));
    const sourceKey = this.mode === "workspace"
      ? `${this.prefix}:folder:${lower}`
      : `${this.prefix}:folder:${clean}`;
    this.folders.set(lower, sourceKey);
    this.drafts.push({
      sourceKey,
      parentSourceKey,
      exportPath: this.mode === "workspace" ? `${clean}/index.md` : clean,
      title: this.mode === "workspace" ? basenamePosix(clean) : stemTitle(clean),
      rawBody: "",
      sourceKind: "folder",
      aliasPaths: [clean],
    });
    return sourceKey;
  }

  ensureGroup(groupName: string | null | undefined, parentKey: string | null): string | null {
    const clean = (groupName ?? "").trim();
    if (!clean) return parentKey;
    const key = `${parentKey ?? ""}:${clean.toLowerCase()}`;
    const existing = this.groups.get(key);
    if (existing) return existing;
    const sourceKey = `${this.prefix}:group:${key}`;
    this.groups.set(key, sourceKey);
    this.drafts.push({
      sourceKey,
      parentSourceKey: parentKey,
      exportPath: `${clean}/index.md`,
      title: clean,
      rawBody: "",
      sourceKind: "folder",
      aliasPaths: [],
    });
    return sourceKey;
  }

  addPage(draft: ImportPageDraft): void {
    this.drafts.push(draft);
  }

  addMarkdownFiles(files: readonly ImportRawFileLike[]): void {
    const mdFiles = files
      .filter((f) => /\.(?:md|markdown)$/iu.test(f.path) && typeof f.text === "string")
      .sort((a, b) => a.path.localeCompare(b.path));
    for (const file of mdFiles) {
      const clean = normalizePosixPath(file.path);
      let body = (file.text ?? "").replace(/^\uFEFF/u, "");
      let title = basenamePosix(clean).replace(/\.(?:md|markdown)$/iu, "");
      const fm = splitFrontmatter(body);
      if (fm.hasFrontmatter) {
        if (fm.title) title = fm.title;
        body = fm.body;
      } else {
        const h1 = extractFirstMarkdownH1(body);
        if (h1) {
          title = h1.title;
          body = h1.withoutLine;
        }
      }
      this.drafts.push({
        sourceKey: `${this.prefix}:md:${clean.toLowerCase()}`,
        parentSourceKey: this.ensureFolder(dirnamePosix(clean)),
        exportPath: clean,
        title,
        rawBody: body.trim(),
        sourceKind: "page",
        aliasPaths: [clean],
      });
    }
  }

  finalize<S extends string>(
    sourceId: S,
    workspaceName: string,
    extra?: {
      readonly assetPaths?: readonly string[];
      readonly extractedBinaries?: Map<string, Uint8Array>;
      readonly sortAssets?: boolean;
    },
  ) {
    const usedKeys = new Set<string>();
    const pages = this.drafts.map((draft) => ({
      sourceKey: this.mode === "workspace" ? claimSourceKey(usedKeys, draft.sourceKey) : draft.sourceKey,
      notionId: draft.notionId ?? null,
      parentSourceKey: draft.parentSourceKey,
      exportPath: draft.exportPath,
      title: this.mode === "workspace" ? safeImportTitle(draft.title) : draft.title,
      rawBody: this.mode === "workspace" ? draft.rawBody.trim() : draft.rawBody,
      sourceKind: draft.sourceKind,
      aliasPaths: [...new Set(draft.aliasPaths.map((a) => a.toLowerCase()))],
    }));
    const rawAssets = [...new Set(extra?.assetPaths ?? this.lookup.assetPaths)];
    const assetPaths = extra?.sortAssets ?? (this.mode === "workspace") ? rawAssets.sort() : rawAssets;
    return {
      sourceId,
      workspaceName: this.mode === "workspace"
        ? safeImportTitle(workspaceName, `${sourceId} Workspace`)
        : workspaceName.trim() || "Imported workspace",
      pages,
      assetPaths,
      ...(extra?.extractedBinaries?.size ? { extractedBinaries: extra.extractedBinaries } : {}),
      ...(this.warnings.length > 0 ? { warnings: this.warnings } : {}),
    };
  }
}

export function formatMetaBullets(entries: readonly (readonly [string, string | undefined])[]): string {
  return entries
    .filter(([, value]) => Boolean(value?.trim()))
    .map(([label, value]) => `- **${label}**: ${value!.trim()}`)
    .join("\n");
}
