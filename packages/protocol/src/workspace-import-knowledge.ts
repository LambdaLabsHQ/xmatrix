import { lowercaseHex } from "./hex.js";
import { parseCsvRows, type ParsedNotionExportPage } from "./notion-migration.js";
import type { ParsedWorkspaceImport, WorkspaceImportRawFile } from "./workspace-import-types.js";

const SKIP_DIR = new Set([".obsidian", ".trash", ".git", "__MACOSX", "node_modules"]);

function posix(path: string): string {
  const parts: string[] = [];
  for (const seg of path.replaceAll("\\", "/").split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return parts.join("/");
}

function decodeEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/giu, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#(\d+);/gu, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&nbsp;/giu, " ")
    .replace(/&amp;/giu, "&")
    .replace(/&lt;/giu, "<")
    .replace(/&gt;/giu, ">")
    .replace(/&quot;/giu, '"')
    .replace(/&apos;/giu, "'");
}

function stripDangerous(html: string): string {
  return html
    .replace(/<head\b[^>]*>[\s\S]*?<\/head>/giu, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/giu, "");
}

function attr(tag: string, name: string): string {
  const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "iu").exec(tag);
  return decodeEntities(match?.[1] ?? match?.[2] ?? match?.[3] ?? "");
}

/** HTML subset → Markdown. Headings, lists, tables, checkboxes, panels, links, images. */
export function htmlToMarkdown(html: string): string {
  let src = stripDangerous(html).replace(/\r\n?/gu, "\n");
  src = src.replace(/<en-todo\b([^>]*)\/?>/giu, (_, attrs: string) => {
    const checked = /\bchecked\s*=\s*["']?true["']?/iu.test(attrs);
    return checked ? "\n- [x] " : "\n- [ ] ";
  });
  src = src.replace(/<input\b([^>]*)>/giu, (_, attrs: string) => {
    if (!/\btype\s*=\s*["']?checkbox["']?/iu.test(attrs)) return "";
    const checked = /\bchecked\b/iu.test(attrs);
    return checked ? "\n- [x] " : "\n- [ ] ";
  });
  src = src.replace(/<br\s*\/?>/giu, "\n");
  src = src.replace(/<hr\s*\/?>/giu, "\n\n---\n\n");
  src = src.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/giu, (_, level: string, inner: string) => {
    const text = inline(inner).trim();
    return `\n\n${"#".repeat(Number(level))} ${text}\n\n`;
  });
  src = src.replace(
    /<(?:ac:structured-macro|div)\b[^>]*(?:ac:name=["']info["']|class=["'][^"']*panel[^"']*["'])[^>]*>([\s\S]*?)<\/(?:ac:structured-macro|div)>/giu,
    (_, inner: string) => `\n\n> ${inline(inner).trim().replaceAll("\n", "\n> ")}\n\n`,
  );
  src = src.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/giu, (_, inner: string) => {
    const text = blockInner(inner).trim();
    return `\n\n${text.split("\n").map((line) => `> ${line}`).join("\n")}\n\n`;
  });
  src = src.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/giu, (_, inner: string) => {
    const code = decodeEntities(inner.replace(/<[^>]+>/gu, "")).replace(/\n$/u, "");
    return `\n\n\`\`\`\n${code}\n\`\`\`\n\n`;
  });
  src = src.replace(/<table\b[^>]*>([\s\S]*?)<\/table>/giu, (_, inner: string) => `\n\n${tableToMarkdown(inner)}\n\n`);
  src = replaceInnermostLists(src);
  src = src.replace(/<p\b[^>]*>([\s\S]*?)<\/p>/giu, (_, inner: string) => `\n\n${inline(inner).trim()}\n\n`);
  src = src.replace(/<div\b[^>]*>([\s\S]*?)<\/div>/giu, (_, inner: string) => `\n${inline(inner).trim()}\n`);
  src = src.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/giu, (_, inner: string) => `\n- ${inline(inner).trim()}\n`);
  let text = inline(src);
  text = decodeEntities(text.replace(/<[^>]+>/gu, ""));
  return text.replace(/[ \t]+\n/gu, "\n").replace(/\n{3,}/gu, "\n\n").trim();
}

function blockInner(html: string): string {
  return htmlToMarkdown(html);
}

function inline(html: string): string {
  let src = html;
  src = src.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/giu, (_, inner: string) => `\`${decodeEntities(inner.replace(/<[^>]+>/gu, ""))}\``);
  src = src.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/giu, (_, _t, inner: string) => `**${inline(inner).trim()}**`);
  src = src.replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/giu, (_, _t, inner: string) => `*${inline(inner).trim()}*`);
  src = src.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/giu, (tag, _attrs: string, inner: string) => {
    const href = attr(tag, "href");
    const label = inline(inner).trim() || href;
    return href ? `[${label}](${href})` : label;
  });
  src = src.replace(/<img\b([^>]*)\/?>/giu, (tag) => {
    const srcAttr = attr(tag, "src");
    const alt = attr(tag, "alt") || "image";
    return srcAttr ? `![${alt}](${srcAttr})` : "";
  });
  return src;
}

function replaceInnermostLists(html: string): string {
  let src = html;
  const flat = /<(ul|ol)\b[^>]*>(?:(?!<\/?(?:ul|ol)\b)[\s\S])*<\/\1>/giu;
  for (let guard = 0; guard < 20; guard += 1) {
    flat.lastIndex = 0;
    if (!flat.test(src)) break;
    flat.lastIndex = 0;
    src = src.replace(flat, (block, kind: string) => {
      const inner = block.replace(/^<(ul|ol)\b[^>]*>/iu, "").replace(/<\/(ul|ol)>$/iu, "");
      return `\n${listToMarkdown(inner, kind.toLowerCase() === "ol", 0)}\n`;
    });
  }
  return src;
}

function listToMarkdown(inner: string, ordered: boolean, depth: number): string {
  const items: string[] = [];
  const re = /<li\b[^>]*>([\s\S]*?)<\/li>/giu;
  let match: RegExpExecArray | null;
  let index = 1;
  while ((match = re.exec(inner))) {
    const body = match[1] ?? "";
    const pad = "  ".repeat(depth);
    const marker = ordered ? `${index}.` : "-";
    const text = inline(body).replace(/<[^>]+>/gu, "").trim();
    const [first, ...rest] = text.split("\n");
    items.push(`${pad}${marker} ${first ?? ""}`);
    for (const line of rest) {
      if (line.trim()) items.push(`${pad}  ${line.trim()}`);
    }
    index += 1;
  }
  return items.join("\n");
}

function tableToMarkdown(inner: string): string {
  const rows: string[][] = [];
  const rowRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/giu;
  let row: RegExpExecArray | null;
  while ((row = rowRe.exec(inner))) {
    const cells: string[] = [];
    const cellRe = /<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/giu;
    let cell: RegExpExecArray | null;
    while ((cell = cellRe.exec(row[1] ?? ""))) {
      cells.push(inline(cell[1] ?? "").replace(/<[^>]+>/gu, "").replaceAll("|", "\\|").replaceAll("\n", " ").trim());
    }
    if (cells.length) rows.push(cells);
  }
  if (!rows.length) return "";
  const width = Math.max(...rows.map((r) => r.length));
  const norm = rows.map((r) => [...r, ...Array(width - r.length).fill("")]);
  const header = `| ${norm[0]!.join(" | ")} |`;
  const sep = `| ${norm[0]!.map(() => "---").join(" | ")} |`;
  const body = norm.slice(1).map((r) => `| ${r.join(" | ")} |`);
  return [header, sep, ...body].join("\n");
}

interface DraftPage {
  sourceKey: string;
  parentSourceKey: string | null;
  exportPath: string;
  title: string;
  rawBody: string;
  sourceKind: ParsedNotionExportPage["sourceKind"];
  aliasPaths: string[];
}

function finish(
  sourceId: ParsedWorkspaceImport["sourceId"],
  workspaceName: string,
  drafts: DraftPage[],
  assetPaths: string[],
  extractedBinaries?: Map<string, Uint8Array>,
  warnings?: string[],
): ParsedWorkspaceImport {
  const pages: ParsedNotionExportPage[] = drafts.map((page) => ({
    sourceKey: page.sourceKey,
    notionId: null,
    parentSourceKey: page.parentSourceKey,
    exportPath: page.exportPath,
    title: page.title,
    rawBody: page.rawBody,
    sourceKind: page.sourceKind,
    aliasPaths: [...new Set(page.aliasPaths.map((p) => p.toLowerCase()))],
  }));
  return {
    sourceId,
    workspaceName: workspaceName.trim() || "Imported workspace",
    pages,
    assetPaths: [...new Set(assetPaths)],
    ...(extractedBinaries && extractedBinaries.size ? { extractedBinaries } : {}),
    ...(warnings?.length ? { warnings } : {}),
  };
}

function visibleFiles(files: readonly WorkspaceImportRawFile[]): WorkspaceImportRawFile[] {
  return files
    .map((file) => ({ ...file, path: posix(file.path) }))
    .filter((file) => file.path && !file.path.split("/").some((seg) => SKIP_DIR.has(seg) || seg === ".DS_Store"));
}

function frontmatter(text: string): { title: string | null; body: string } {
  if (!text.startsWith("---\n") && !text.startsWith("---\r\n")) return { title: null, body: text };
  const end = text.indexOf("\n---", 3);
  if (end < 0) return { title: null, body: text };
  const yaml = text.slice(4, end);
  const title = /^title:\s*["']?(.+?)["']?\s*$/imu.exec(yaml)?.[1]?.trim() ?? null;
  return { title, body: text.slice(end + 4).replace(/^\r?\n/u, "") };
}

function preferFrontmatterTitle(title: string | null, body: string): string {
  if (!title) return body;
  const trimmed = body.trimStart();
  const match = /^#\s+([^\n]+)(?:\n|$)/u.exec(trimmed);
  if (!match || match[1]!.trim() === title.trim()) return body;
  return `## ${match[1]!.trim()}\n\n${trimmed.slice(match[0].length).trimStart()}`.trim();
}

function stemTitle(path: string): string {
  const base = path.split("/").pop() ?? path;
  return base.replace(/\.[^.]+$/u, "").replaceAll("+", " ");
}

function rememberPath(index: Map<string, string>, key: string, path: string): void {
  const current = index.get(key);
  if (!current || path.split("/").length < current.split("/").length || (path.split("/").length === current.split("/").length && path < current)) {
    index.set(key, path);
  }
}

function resolveBySuffix(index: ReadonlyMap<string, string>, key: string): string | undefined {
  let best: string | undefined;
  for (const [candidate, path] of index) {
    if (candidate !== key && !candidate.endsWith(`/${key}`)) continue;
    if (!best || path.split("/").length < best.split("/").length) best = path;
  }
  return best;
}

function dirnameOf(path: string): string {
  const index = path.lastIndexOf("/");
  return index < 0 ? "" : path.slice(0, index);
}

function relativeTo(fromDir: string, targetPath: string): string {
  const from = fromDir ? fromDir.split("/") : [];
  const to = targetPath.split("/").filter(Boolean);
  let shared = 0;
  while (shared < from.length && shared < to.length && from[shared] === to[shared]) shared += 1;
  const rel = [...from.slice(shared).map(() => ".."), ...to.slice(shared)].join("/");
  return rel || ".";
}

function resolveLocalFirst(index: ReadonlyMap<string, string>, fromDir: string, key: string): string | undefined {
  let dir = fromDir.toLowerCase();
  while (dir) {
    const hit = index.get(`${dir}/${key}`);
    if (hit) return hit;
    const slash = dir.lastIndexOf("/");
    dir = slash >= 0 ? dir.slice(0, slash) : "";
  }
  return undefined;
}

function rewriteWikilinks(body: string, noteByStem: ReadonlyMap<string, string>, fromFile: string): string {
  const fromDir = dirnameOf(fromFile);
  return body.replace(/!?\[\[([^\]|#]+)(?:#([^\]|]+))?(?:\|([^\]]+))?\]\]/gu, (full, target: string, heading?: string, alias?: string) => {
    const raw = target.trim().replaceAll("\\", "/");
    const isEmbed = full.startsWith("!");
    const sized = isEmbed && alias != null && /^\d+$/u.test(alias.trim());
    const fileLabel = raw.split("/").at(-1) ?? raw;
    const label = (sized ? fileLabel : alias?.trim() || fileLabel).trim();
    const key = raw.toLowerCase();
    const absolute = resolveLocalFirst(noteByStem, fromDir, key)
      ?? noteByStem.get(key)
      ?? resolveBySuffix(noteByStem, key)
      ?? (raw.includes("/") ? undefined : noteByStem.get(stemTitle(key).toLowerCase()));
    const path = absolute ? relativeTo(fromDir, absolute) : raw;
    const anchor = heading?.trim() ? `#${heading.trim().replaceAll(" ", "%20")}` : "";
    if (isEmbed) {
      const image = /\.(png|jpe?g|gif|webp|svg)$/iu.test(raw);
      return image ? `![${label}](${path}${anchor})` : `[${label}](${path}${anchor})`;
    }
    return `[${label}](${path}${anchor})`;
  });
}

function ensureFolders(
  prefix: string,
  drafts: DraftPage[],
  byPath: Map<string, string>,
  dir: string,
): string | null {
  if (!dir) return null;
  const existing = byPath.get(dir.toLowerCase());
  if (existing) return existing;
  const parent = dir.includes("/") ? dir.slice(0, dir.lastIndexOf("/")) : "";
  const parentKey = parent ? ensureFolders(prefix, drafts, byPath, parent) : null;
  const sourceKey = `${prefix}folder:${dir}`;
  byPath.set(dir.toLowerCase(), sourceKey);
  drafts.push({
    sourceKey,
    parentSourceKey: parentKey,
    exportPath: dir,
    title: stemTitle(dir),
    rawBody: "",
    sourceKind: "folder",
    aliasPaths: [dir],
  });
  return sourceKey;
}

export function parseObsidianExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Obsidian",
): ParsedWorkspaceImport {
  const entries = visibleFiles(files);
  const notes = entries.filter((file) => /\.(md|markdown)$/iu.test(file.path) && file.text != null);
  const assets = entries.filter((file) => !/\.(md|markdown)$/iu.test(file.path)).map((file) => file.path);
  const noteByStem = new Map<string, string>();
  for (const note of notes) {
    rememberPath(noteByStem, note.path.toLowerCase(), note.path);
    rememberPath(noteByStem, note.path.replace(/\.(md|markdown)$/iu, "").toLowerCase(), note.path);
    rememberPath(noteByStem, stemTitle(note.path).toLowerCase(), note.path);
  }
  for (const asset of entries) {
    if (/\.(md|markdown)$/iu.test(asset.path)) continue;
    rememberPath(noteByStem, asset.path.toLowerCase(), asset.path);
    rememberPath(noteByStem, asset.path.replace(/\.[^/.]+$/u, "").toLowerCase(), asset.path);
    rememberPath(noteByStem, stemTitle(asset.path).toLowerCase(), asset.path);
  }
  const drafts: DraftPage[] = [];
  const byPath = new Map<string, string>();
  const titles = new Map<string, number>();
  for (const note of notes) {
    const dir = note.path.includes("/") ? note.path.slice(0, note.path.lastIndexOf("/")) : "";
    const parent = ensureFolders("obsidian:", drafts, byPath, dir);
    const fm = frontmatter(note.text ?? "");
    const baseTitle = fm.title || stemTitle(note.path);
    const seen = titles.get(baseTitle.toLowerCase()) ?? 0;
    titles.set(baseTitle.toLowerCase(), seen + 1);
    const title = seen === 0 ? baseTitle : `${baseTitle} (${seen + 1})`;
    const sourceKey = `obsidian:${note.path}`;
    byPath.set(note.path.toLowerCase(), sourceKey);
    drafts.push({
      sourceKey,
      parentSourceKey: parent,
      exportPath: note.path,
      title,
      rawBody: preferFrontmatterTitle(fm.title, rewriteWikilinks(fm.body, noteByStem, note.path).trim()),
      sourceKind: "page",
      aliasPaths: [note.path, note.path.replace(/\.(md|markdown)$/iu, "")],
    });
  }
  const root = notes[0]?.path.split("/")[0];
  const workspaceName = notes.every((n) => n.path.startsWith(`${root}/`)) && root && !root.includes(".")
    ? root
    : defaultWorkspaceName;
  return finish("obsidian", workspaceName, drafts, assets);
}

function tagText(xml: string, tag: string): string | null {
  const match = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "iu").exec(xml);
  return match ? decodeEntities(match[1]!.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gu, "$1")).trim() : null;
}

function extractEnexContent(note: string): string {
  const openStart = note.toLowerCase().indexOf("<content");
  if (openStart < 0) return "";
  const openEnd = note.indexOf(">", openStart);
  const closeStart = note.toLowerCase().indexOf("</content>", openEnd + 1);
  if (openEnd < 0 || closeStart < 0) return "";
  const inner = note.slice(openEnd + 1, closeStart).trim();
  if (inner.startsWith("<![CDATA[") && inner.endsWith("]]>")) {
    return inner.slice("<![CDATA[".length, -"]]>".length);
  }
  return decodeEntities(inner);
}

function md5(bytes: Uint8Array): string {
  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14,
    20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10,
    15, 21,
  ];
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(2 ** 32 * Math.abs(Math.sin(i + 1))));
  const bitLen = bytes.length * 8;
  const withPad = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
  withPad.set(bytes);
  withPad[bytes.length] = 0x80;
  const view = new DataView(withPad.buffer);
  view.setUint32(withPad.length - 8, bitLen >>> 0, true);
  view.setUint32(withPad.length - 4, Math.floor(bitLen / 2 ** 32), true);
  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  const add = (x: number, y: number) => (x + y) >>> 0;
  const rot = (x: number, n: number) => (x << n) | (x >>> (32 - n));
  for (let offset = 0; offset < withPad.length; offset += 64) {
    const M = Array.from({ length: 16 }, (_, i) => view.getUint32(offset + i * 4, true));
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;
    for (let i = 0; i < 64; i += 1) {
      let F = 0;
      let g = 0;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      F = add(add(add(F, A), K[i]!), M[g]!);
      A = D;
      D = C;
      C = B;
      B = add(B, rot(F, s[i]!));
    }
    a0 = add(a0, A);
    b0 = add(b0, B);
    c0 = add(c0, C);
    d0 = add(d0, D);
  }
  const out = new Uint8Array(16);
  const words = [a0, b0, c0, d0];
  words.forEach((word, i) => new DataView(out.buffer).setUint32(i * 4, word, true));
  return lowercaseHex(out);
}

function decodeBase64(data: string): Uint8Array {
  const clean = data.replace(/\s+/gu, "");
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of clean) {
    if (char === "=") break;
    const value = alphabet.indexOf(char);
    if (value < 0) continue;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(bytes);
}

export function parseEvernoteExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Evernote",
): ParsedWorkspaceImport {
  const enex = visibleFiles(files).filter((file) => file.path.toLowerCase().endsWith(".enex") && file.text);
  const drafts: DraftPage[] = [];
  const binaries = new Map<string, Uint8Array>();
  const assets: string[] = [];
  const warnings: string[] = [];
  const titleCounts = new Map<string, number>();
  let workspace = defaultWorkspaceName;
  for (const file of enex) {
    const notebook = /<en-export\b[^>]*\bexported-from=["']([^"']+)["']/iu.exec(file.text ?? "")?.[1];
    if (notebook && workspace === defaultWorkspaceName) workspace = decodeEntities(notebook);
    else if (enex.length === 1) workspace = stemTitle(file.path);
    const notes = file.text!.match(/<note\b[^>]*>[\s\S]*?<\/note>/giu) ?? [];
    for (const note of notes) {
      const titleRaw = tagText(note, "title") || "Untitled";
      const seen = titleCounts.get(titleRaw.toLowerCase()) ?? 0;
      titleCounts.set(titleRaw.toLowerCase(), seen + 1);
      const title = seen === 0 ? titleRaw : `${titleRaw} (${seen + 1})`;
      const content = extractEnexContent(note);
      const tags = [...note.matchAll(/<tag>([\s\S]*?)<\/tag>/giu)].map((m) => decodeEntities(m[1]!.trim()));
      const resources = [...note.matchAll(/<resource>([\s\S]*?)<\/resource>/giu)].map((m) => m[1]!);
      const byHash = new Map<string, { path: string; mime: string }>();
      resources.forEach((resource, index) => {
        const data = /<data\b[^>]*>([\s\S]*?)<\/data>/iu.exec(resource)?.[1] ?? "";
        const bytes = decodeBase64(data);
        const hash = md5(bytes);
        const mime = tagText(resource, "mime") ?? "application/octet-stream";
        const fileName = tagText(resource, "file-name") || `resource-${index + 1}`;
        const path = posix(`${dirnameOf(file.path)}/${hash.slice(0, 12)}/${fileName}`);
        binaries.set(path, bytes);
        assets.push(path);
        byHash.set(hash, { path, mime });
      });
      let body = content.replace(/<en-media\b([^>]*)\/?>/giu, (tag) => {
        const hash = attr(tag, "hash").toLowerCase();
        const found = byHash.get(hash);
        if (!found) return "";
        const image = found.mime.startsWith("image/");
        const name = found.path.split("/").pop() ?? "file";
        const href = relativeTo(dirnameOf(file.path), found.path);
        return image ? `![${name}](${href})` : `[${name}](${href})`;
      });
      body = htmlToMarkdown(body);
      if (tags.length) body = `${body}\n\nTags: ${tags.join(", ")}`.trim();
      const sourceKey = `evernote:${file.path}:${title}`;
      drafts.push({
        sourceKey,
        parentSourceKey: null,
        exportPath: `${file.path}#${title}`,
        title,
        rawBody: body,
        sourceKind: "page",
        aliasPaths: [`${file.path}#${title}`.toLowerCase(), title],
      });
    }
    if (!notes.length) warnings.push(`No notes in ${file.path}`);
  }
  return finish("evernote", workspace, drafts, assets, binaries, warnings);
}

function xmlText(node: string): string {
  return decodeEntities(node.replace(/<[^>]+>/gu, "")).replace(/\s+/gu, " ").trim();
}

export function parseDocxXmlToMarkdown(input: {
  documentXml: string;
  relsXml?: string;
  mediaPrefix?: string;
  /** Directory of the `.docx` page. Image links are relative to this directory. */
  pageDir?: string;
  mediaPaths?: ReadonlySet<string> | readonly string[];
}): string {
  const rels = new Map<string, string>();
  if (input.relsXml) {
    for (const match of input.relsXml.matchAll(/<Relationship\b([^>]*)\/?>/giu)) {
      const tag = match[1] ?? "";
      const id = attr(tag, "Id");
      const target = attr(tag, "Target");
      if (id && target) rels.set(id, target);
    }
  }
  const prefix = input.mediaPrefix ?? "word";
  const tables = input.documentXml.match(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/giu) ?? [];
  const withoutTables = input.documentXml.replace(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/giu, "");
  const paragraphs = withoutTables.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/giu) ?? [];
  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    const style = /<w:pStyle\b[^>]*w:val=["']([^"']+)["']/iu.exec(paragraph)?.[1] ?? "";
    const heading = /^Heading(\d)$/iu.exec(style);
    const chunks: string[] = [];
    const tokenRe = /<a:blip\b([^>]*)\/?>|<w:t\b[^>]*>([\s\S]*?)<\/w:t>/giu;
    let token: RegExpExecArray | null;
    if (/<w:hyperlink\b/iu.test(paragraph)) {
      const linkRe = /<w:hyperlink\b([^>]*)>([\s\S]*?)<\/w:hyperlink>/giu;
      let link: RegExpExecArray | null;
      let cursor = 0;
      const parts: string[] = [];
      while ((link = linkRe.exec(paragraph))) {
        const before = paragraph.slice(cursor, link.index);
        parts.push(plainRuns(before));
        const id = attr(link[1] ?? "", "r:id") || attr(link[1] ?? "", "id");
        const href = rels.get(id) ?? id;
        const label = plainRuns(link[2] ?? "") || href;
        parts.push(href ? `[${label}](${href})` : label);
        cursor = link.index + link[0].length;
      }
      parts.push(plainRuns(paragraph.slice(cursor)));
      chunks.push(parts.join(""));
    } else {
      while ((token = tokenRe.exec(paragraph))) {
        if (token[1] != null && token[2] == null) {
          const id = attr(token[1], "r:embed");
          const rel = rels.get(id) ?? "";
          const list = input.mediaPaths == null ? [] : [...input.mediaPaths];
          const fileName = rel.split("/").pop() ?? "";
          const listed = list.find((item) => item.includes(id))
            ?? list.find((item) => fileName && (item.endsWith(`/${fileName}`) || item.endsWith(fileName)))
            ?? "";
          const target = listed || rel;
          const path = target ? docxMediaHref(target, prefix, input.pageDir ?? "") : "";
          const name = path.split("/").pop() || "image";
          chunks.push(path ? `![${name}](${path})` : "");
        } else if (token[2] != null) {
          chunks.push(decodeEntities(token[2]));
        }
      }
    }
    let line = chunks.join("").replace(/\s+/gu, " ").trim();
    if (!line) continue;
    const num = /<w:numPr\b/iu.test(paragraph);
    if (heading) line = `${"#".repeat(Number(heading[1]))} ${line}`;
    else if (num) line = `- ${line}`;
    lines.push(line);
  }
  for (const table of tables) {
    const rows = [...table.matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/giu)].map((row) =>
      [...row[1]!.matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/giu)].map((cell) => xmlText(cell[1] ?? "")),
    );
    if (!rows.length) continue;
    const width = Math.max(...rows.map((r) => r.length));
    const norm = rows.map((r) => [...r, ...Array(Math.max(0, width - r.length)).fill("")]);
    const tableLines = [
      `| ${norm[0]!.join(" | ")} |`,
      `| ${norm[0]!.map(() => "---").join(" | ")} |`,
      ...norm.slice(1).map((row) => `| ${row.join(" | ")} |`),
    ];
    lines.push(tableLines.join("\n"));
  }
  return lines.join("\n\n").trim();
}

function docxMediaHref(target: string, prefix: string, pageDir: string): string {
  const cleaned = target.replaceAll("\\", "/").replace(/^\//u, "");
  const alreadyPlaced = cleaned.startsWith(`${prefix}/`) || cleaned.split("/").length > 2;
  const absolute = alreadyPlaced ? posix(cleaned) : posix(`${prefix}/${cleaned}`);
  return pageDir ? relativeTo(pageDir, absolute) : absolute;
}

function plainRuns(xml: string): string {
  return [...xml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/giu)].map((m) => decodeEntities(m[1] ?? "")).join("");
}

function readZipStored(bytes: Uint8Array): Map<string, Uint8Array> | null {
  const files = new Map<string, Uint8Array>();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  while (offset + 30 <= bytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    const method = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(offset + 30, offset + 30 + nameLen));
    const dataStart = offset + 30 + nameLen + extraLen;
    const data = bytes.subarray(dataStart, dataStart + compSize);
    if (method === 0) files.set(posix(name), data);
    else return null;
    offset = dataStart + compSize;
  }
  return files.size ? files : null;
}

export function parseGenericDocsExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Documents",
): ParsedWorkspaceImport {
  const entries = visibleFiles(files);
  const expanded: WorkspaceImportRawFile[] = [];
  const binaries = new Map<string, Uint8Array>();
  const warnings: string[] = [];
  for (const file of entries) {
    if (file.path.toLowerCase().endsWith(".docx") && file.bytes && typeof file.text !== "string") {
      const unzipped = readZipStored(file.bytes);
      if (!unzipped) {
        warnings.push(`${file.path} is a compressed .docx; pass word/document.xml or an uncompressed zip`);
        continue;
      }
      const base = file.path.replace(/\.docx$/iu, "");
      for (const [name, bytes] of unzipped) {
        const path = `${base}/${name}`;
        if (/\.(xml|rels)$/iu.test(name)) {
          expanded.push({ path, text: new TextDecoder().decode(bytes) });
        } else if (!name.endsWith("/")) {
          binaries.set(path, bytes);
          expanded.push({ path, bytes });
        }
      }
      continue;
    }
    expanded.push(file);
  }
  const drafts: DraftPage[] = [];
  const byPath = new Map<string, string>();
  const assets: string[] = [...binaries.keys()];
  const titleCounts = new Map<string, number>();
  const docFiles = expanded.filter(
    (file) =>
      /\.(md|markdown|txt|html?|csv)$/iu.test(file.path)
      || (/\.docx$/iu.test(file.path) && typeof file.text === "string")
      || /word\/document\.xml$/iu.test(file.path),
  );
  const stems = new Map<string, string>();
  for (const file of docFiles) {
    rememberPath(stems, stemTitle(file.path).toLowerCase(), file.path);
    rememberPath(stems, file.path.toLowerCase(), file.path);
    rememberPath(stems, file.path.replace(/\.(md|markdown|txt|html?|csv|docx)$/iu, "").toLowerCase(), file.path);
  }
  for (const file of docFiles) {
    let body = file.text ?? "";
    let title = stemTitle(file.path);
    if (file.path.toLowerCase().endsWith(".csv")) {
      const rows = parseCsvRows(body).map((row) => row.map((cell) => cell.replaceAll("|", "\\|").replace(/[\r\n]+/gu, "<br>")));
      if (rows.length) {
        const width = Math.max(...rows.map((row) => row.length));
        const norm = rows.map((row) => [...row, ...Array(width - row.length).fill("")]);
        body = [
          `| ${norm[0]!.join(" | ")} |`,
          `| ${Array(width).fill("---").join(" | ")} |`,
          ...norm.slice(1).map((row) => `| ${row.join(" | ")} |`),
        ].join("\n");
      }
    } else if (/\.html?$/iu.test(file.path)) {
      const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/iu.exec(body);
      if (h1) title = decodeEntities(h1[1]!.replace(/<[^>]+>/gu, "")).trim() || title;
      body = htmlToMarkdown(body);
    } else if (/document\.xml$/iu.test(file.path)) {
      const rels = expanded.find((item) => item.path.endsWith("word/_rels/document.xml.rels"))?.text;
      const media = [...binaries.keys()].filter((p) => p.includes("/word/media/"));
      const docxPage = file.path.replace(/\/word\/document\.xml$/iu, ".docx");
      body = parseDocxXmlToMarkdown({
        documentXml: body,
        relsXml: rels,
        mediaPrefix: dirnameOf(file.path),
        pageDir: dirnameOf(docxPage),
        mediaPaths: media,
      });
      const heading = /^#\s+(.+)$/mu.exec(body);
      if (heading) title = heading[1]!.trim();
    } else if (/\.docx$/iu.test(file.path)) {
      const heading = /^#\s+(.+)$/mu.exec(body);
      if (heading) title = heading[1]!.trim();
    } else if (/\.(md|markdown)$/iu.test(file.path)) {
      const fm = frontmatter(body);
      title = fm.title || title;
      body = preferFrontmatterTitle(fm.title, rewriteWikilinks(fm.body, stems, file.path));
    }
    const dir = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/")) : "";
    const parent = ensureFolders("docs:", drafts, byPath, dir.replace(/\/word$/u, ""));
    const seen = titleCounts.get(title.toLowerCase()) ?? 0;
    titleCounts.set(title.toLowerCase(), seen + 1);
    const uniqueTitle = seen === 0 ? title : `${title} (${seen + 1})`;
    const sourceKey = `docs:${file.path}`;
    drafts.push({
      sourceKey,
      parentSourceKey: parent,
      exportPath: file.path,
      title: uniqueTitle,
      rawBody: body.trim(),
      sourceKind: "page",
      aliasPaths: [file.path, stemTitle(file.path)],
    });
    assets.push(...[...body.matchAll(/!\[[^[\]]*\]\(([^)\s]+)\)/gu)].map((m) => m[1]!).filter((p) => !p.includes("://")));
  }
  for (const file of expanded) {
    if (file.bytes && !binaries.has(file.path) && !docFiles.includes(file)) assets.push(file.path);
  }
  return finish("docs", defaultWorkspaceName, drafts, assets, binaries, warnings);
}
