import { lowercaseHex } from "./hex.js";
import { parseCsvRows } from "./notion-migration.js";
import {
  dirnamePosix,
  escapeTableCell,
  extractFirstMarkdownH1,
  extractFrontmatterTitle,
  formatMarkdownTable,
  ImportTreeBuilder,
  normalizePosixPath,
  preferFrontmatterTitle,
  relativePosixPath,
  SKIP_IMPORT_SEGMENTS,
  splitFrontmatter,
  stemTitle,
} from "./workspace-import-core.js";
import type { ParsedWorkspaceImport, WorkspaceImportRawFile } from "./workspace-import-types.js";

export { extractFirstMarkdownH1, extractFrontmatterTitle };

const NAMED_HTML_ENTITIES: Readonly<Record<string, string>> = {
  nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
};

function decodeEntities(text: string): string {
  return text.replace(
    /&(?:#x([0-9a-f]+)|#(\d+)|(nbsp|amp|lt|gt|quot|apos));/giu,
    (full, hex?: string, dec?: string, named?: string) => {
      const code = hex !== undefined ? Number.parseInt(hex, 16) : dec !== undefined ? Number.parseInt(dec, 10) : NaN;
      if (Number.isFinite(code)) return code <= 0x10ffff ? String.fromCodePoint(code) : full;
      return NAMED_HTML_ENTITIES[named!.toLowerCase()] ?? full;
    },
  );
}

function isTagNameBoundary(ch: string | undefined): boolean {
  return ch === ">" || ch === "/" || ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f";
}

function findClosingTag(lower: string, tagName: string, from: number): { start: number; end: number } | null {
  const closeNeedle = `</${tagName}`;
  for (let searchFrom = from; searchFrom < lower.length;) {
    const hit = lower.indexOf(closeNeedle, searchFrom);
    if (hit < 0) return null;
    const afterClose = hit + closeNeedle.length;
    if (isTagNameBoundary(lower[afterClose])) {
      const gt = lower.indexOf(">", afterClose);
      if (gt >= 0) return { start: hit, end: gt };
    }
    searchFrom = afterClose;
  }
  return null;
}

function stripDangerous(html: string): string {
  let current = html;
  const tags = ["head", "script", "style"];
  for (let pass = 0; pass < 16; pass += 1) {
    const lower = current.toLowerCase();
    let out = "";
    let cursor = 0;
    while (cursor < current.length) {
      const lt = lower.indexOf("<", cursor);
      if (lt < 0) {
        out += current.slice(cursor);
        break;
      }
      const matched = tags.find((tag) => lower.startsWith(tag, lt + 1) && isTagNameBoundary(lower[lt + 1 + tag.length]));
      if (!matched) {
        out += current.slice(cursor, lt + 1);
        cursor = lt + 1;
        continue;
      }
      out += current.slice(cursor, lt);
      const openEnd = lower.indexOf(">", lt + 1 + matched.length);
      if (openEnd < 0) break;
      const closing = findClosingTag(lower, matched, openEnd + 1);
      if (!closing) break;
      cursor = closing.end + 1;
    }
    if (out === current) return current;
    current = out;
  }
  return current;
}

/** Strips HTML/XML tags in O(n) without regex backtracking or nested tag reassembly. */
function stripHtmlTags(text: string): string {
  let out = "";
  let cursor = 0;
  while (cursor < text.length) {
    const lt = text.indexOf("<", cursor);
    if (lt < 0) return out + text.slice(cursor);
    out += text.slice(cursor, lt);
    const gt = text.indexOf(">", lt + 1);
    if (gt < 0) return out;
    cursor = gt + 1;
  }
  return out;
}

function extractXmlTagContents(xml: string, tagName: string): string[] {
  const lower = xml.toLowerCase();
  const lowerTag = tagName.toLowerCase();
  const openNeedle = `<${lowerTag}`;
  const results: string[] = [];
  for (let cursor = 0; cursor < xml.length;) {
    const openStart = lower.indexOf(openNeedle, cursor);
    if (openStart < 0) break;
    const afterName = openStart + openNeedle.length;
    if (!isTagNameBoundary(lower[afterName])) {
      cursor = afterName;
      continue;
    }
    const openEnd = lower.indexOf(">", afterName);
    if (openEnd < 0) break;
    if (xml[openEnd - 1] === "/") {
      cursor = openEnd + 1;
      continue;
    }
    const closing = findClosingTag(lower, lowerTag, openEnd + 1);
    if (!closing) break;
    results.push(xml.slice(openEnd + 1, closing.start));
    cursor = closing.end + 1;
  }
  return results;
}

function stripCdata(text: string): string {
  let out = "";
  let cursor = 0;
  while (cursor < text.length) {
    const start = text.indexOf("<![CDATA[", cursor);
    if (start < 0) return out + text.slice(cursor);
    const end = text.indexOf("]]>", start + 9);
    if (end < 0) return out + text.slice(cursor);
    out += text.slice(cursor, start) + text.slice(start + 9, end);
    cursor = end + 3;
  }
  return out;
}

function extractMarkdownImageTargets(body: string): string[] {
  const targets: string[] = [];
  for (let cursor = 0; cursor < body.length;) {
    const start = body.indexOf("![", cursor);
    if (start < 0) break;
    let altPos = start + 2;
    let closeBracket = -1;
    while (altPos < body.length) {
      const ch = body[altPos];
      if (ch === "]") {
        closeBracket = altPos;
        break;
      }
      if (ch === "[") break;
      altPos += 1;
    }
    if (closeBracket < 0) {
      cursor = altPos;
      continue;
    }
    if (body[closeBracket + 1] !== "(") {
      cursor = closeBracket + 1;
      continue;
    }
    const urlStart = closeBracket + 2;
    let urlEnd = urlStart;
    while (urlEnd < body.length && !") \t\n\r\f".includes(body[urlEnd]!)) urlEnd += 1;
    if (urlEnd > urlStart && body[urlEnd] === ")") {
      targets.push(body.slice(urlStart, urlEnd));
      cursor = urlEnd + 1;
    } else {
      cursor = urlEnd > urlStart ? urlEnd : urlStart;
    }
  }
  return targets;
}

function attr(tag: string, name: string): string {
  const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "iu").exec(tag);
  return decodeEntities(match?.[1] ?? match?.[2] ?? match?.[3] ?? "");
}

/** HTML subset → Markdown. Headings, lists, tables, checkboxes, panels, links, images. */
export function htmlToMarkdown(html: string): string {
  let src = stripDangerous(html).replace(/\r\n?/gu, "\n");
  src = src.replace(/<en-todo\b([^>]*)\/?>/giu, (_, attrs: string) =>
    /\bchecked\s*=\s*["']?true["']?/iu.test(attrs) ? "\n- [x] " : "\n- [ ] ");
  src = src.replace(/<input\b([^>]*)>/giu, (_, attrs: string) =>
    !/\btype\s*=\s*["']?checkbox["']?/iu.test(attrs) ? "" : /\bchecked\b/iu.test(attrs) ? "\n- [x] " : "\n- [ ] ");
  src = src.replace(/<br\s*\/?>/giu, "\n").replace(/<hr\s*\/?>/giu, "\n\n---\n\n");
  src = src.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/giu, (_, level: string, inner: string) =>
    `\n\n${"#".repeat(Number(level))} ${inline(inner).trim()}\n\n`);
  src = src.replace(
    /<(?:ac:structured-macro|div)\b[^>]*(?:ac:name=["']info["']|class=["'][^"']*panel[^"']*["'])[^>]*>([\s\S]*?)<\/(?:ac:structured-macro|div)>/giu,
    (_, inner: string) => `\n\n> ${inline(inner).trim().replaceAll("\n", "\n> ")}\n\n`,
  );
  src = src.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/giu, (_, inner: string) =>
    `\n\n${htmlToMarkdown(inner).split("\n").map((line) => `> ${line}`).join("\n")}\n\n`);
  src = src.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/giu, (_, inner: string) =>
    `\n\n\`\`\`\n${decodeEntities(stripHtmlTags(inner)).replace(/\n$/u, "")}\n\`\`\`\n\n`);
  src = src.replace(/<table\b[^>]*>([\s\S]*?)<\/table>/giu, (_, inner: string) => `\n\n${tableToMarkdown(inner)}\n\n`);
  src = replaceInnermostLists(src);
  src = src.replace(/<p\b[^>]*>([\s\S]*?)<\/p>/giu, (_, inner: string) => `\n\n${inline(inner).trim()}\n\n`);
  src = src.replace(/<div\b[^>]*>([\s\S]*?)<\/div>/giu, (_, inner: string) => `\n${inline(inner).trim()}\n`);
  src = src.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/giu, (_, inner: string) => `\n- ${inline(inner).trim()}\n`);
  return decodeEntities(stripHtmlTags(inline(src))).replace(/[ \t]+\n/gu, "\n").replace(/\n{3,}/gu, "\n\n").trim();
}

function inline(html: string): string {
  return html
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/giu, (_, inner: string) => `\`${decodeEntities(stripHtmlTags(inner))}\``)
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/giu, (_, _t, inner: string) => `**${inline(inner).trim()}**`)
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/giu, (_, _t, inner: string) => `*${inline(inner).trim()}*`)
    .replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/giu, (tag, _attrs: string, inner: string) => {
      const href = attr(tag, "href");
      const label = inline(inner).trim() || href;
      return href ? `[${label}](${href})` : label;
    })
    .replace(/<img\b([^>]*)\/?>/giu, (tag) => {
      const srcAttr = attr(tag, "src");
      return srcAttr ? `![${attr(tag, "alt") || "image"}](${srcAttr})` : "";
    });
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
      const ordered = kind.toLowerCase() === "ol";
      const items: string[] = [];
      let index = 1;
      for (const match of inner.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/giu)) {
        const [first, ...rest] = stripHtmlTags(inline(match[1] ?? "")).trim().split("\n");
        items.push(`${ordered ? `${index}.` : "-"} ${first ?? ""}`);
        for (const line of rest) if (line.trim()) items.push(`  ${line.trim()}`);
        index += 1;
      }
      return `\n${items.join("\n")}\n`;
    });
  }
  return src;
}

function tableToMarkdown(inner: string): string {
  const rows = [...inner.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/giu)]
    .map((row) =>
      [...(row[1] ?? "").matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/giu)]
        .map((cell) => stripHtmlTags(inline(cell[1] ?? "")).replace(/[\\|]/gu, "\\$&").replaceAll("\n", " ").trim()),
    )
    .filter((cells) => cells.length > 0);
  return rows.length ? formatMarkdownTable(rows[0]!, rows.slice(1)) : "";
}

function visibleFiles(files: readonly WorkspaceImportRawFile[]): WorkspaceImportRawFile[] {
  return files
    .map((file) => ({ ...file, path: normalizePosixPath(file.path) }))
    .filter((file) => file.path && !file.path.split("/").some((seg) => SKIP_IMPORT_SEGMENTS.has(seg)));
}

function rememberPath(index: Map<string, string>, key: string, path: string): void {
  const cur = index.get(key);
  const depth = path.split("/").length;
  const curDepth = cur?.split("/").length ?? Infinity;
  if (!cur || depth < curDepth || (depth === curDepth && path < cur)) index.set(key, path);
}

function resolveBySuffix(index: ReadonlyMap<string, string>, key: string): string | undefined {
  let best: string | undefined;
  for (const [candidate, path] of index) {
    if (candidate !== key && !candidate.endsWith(`/${key}`)) continue;
    if (!best || path.split("/").length < best.split("/").length) best = path;
  }
  return best;
}

function resolveLocalFirst(index: ReadonlyMap<string, string>, fromDir: string, key: string): string | undefined {
  for (let dir = fromDir.toLowerCase(); dir;) {
    const hit = index.get(`${dir}/${key}`);
    if (hit) return hit;
    const slash = dir.lastIndexOf("/");
    dir = slash >= 0 ? dir.slice(0, slash) : "";
  }
  return undefined;
}

function rewriteWikilinks(body: string, noteByStem: ReadonlyMap<string, string>, fromFile: string): string {
  const fromDir = dirnamePosix(fromFile);
  let out = "";
  let cursor = 0;
  while (cursor < body.length) {
    const open = body.indexOf("[[", cursor);
    if (open < 0) return out + body.slice(cursor);
    const isEmbed = open > cursor && body[open - 1] === "!";
    const firstClose = body.indexOf("]", open + 2);
    if (firstClose < 0) return out + body.slice(cursor);
    if (body[firstClose + 1] !== "]") {
      out += body.slice(cursor, firstClose + 1);
      cursor = firstClose + 1;
      continue;
    }
    const inner = body.slice(open + 2, firstClose);
    const pipeIdx = inner.indexOf("|");
    const targetAndHeading = pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner;
    const alias = pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : undefined;
    const hashIdx = targetAndHeading.indexOf("#");
    const target = hashIdx >= 0 ? targetAndHeading.slice(0, hashIdx) : targetAndHeading;
    const heading = hashIdx >= 0 ? targetAndHeading.slice(hashIdx + 1) : undefined;
    if (!target) {
      out += body.slice(cursor, firstClose + 2);
      cursor = firstClose + 2;
      continue;
    }
    out += body.slice(cursor, isEmbed ? open - 1 : open);
    const raw = target.trim().replaceAll("\\", "/");
    const fileLabel = raw.split("/").at(-1) ?? raw;
    const label = (isEmbed && alias != null && /^\d+$/u.test(alias.trim()) ? fileLabel : alias?.trim() || fileLabel).trim();
    const key = raw.toLowerCase();
    const absolute = resolveLocalFirst(noteByStem, fromDir, key)
      ?? noteByStem.get(key)
      ?? resolveBySuffix(noteByStem, key)
      ?? (raw.includes("/") ? undefined : noteByStem.get(stemTitle(key).toLowerCase()));
    const path = absolute ? relativePosixPath(fromDir, absolute) : raw;
    const anchor = heading?.trim() ? `#${heading.trim().replaceAll(" ", "%20")}` : "";
    out += isEmbed && /\.(png|jpe?g|gif|webp|svg)$/iu.test(raw) ? `![${label}](${path}${anchor})` : `[${label}](${path}${anchor})`;
    cursor = firstClose + 2;
  }
  return out;
}

export function parseObsidianExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Obsidian",
): ParsedWorkspaceImport {
  const entries = visibleFiles(files);
  const notes = entries.filter((f) => /\.(md|markdown)$/iu.test(f.path) && f.text != null);
  const assets = entries.filter((f) => !/\.(md|markdown)$/iu.test(f.path)).map((f) => f.path);
  const noteByStem = new Map<string, string>();
  for (const entry of entries) {
    rememberPath(noteByStem, entry.path.toLowerCase(), entry.path);
    rememberPath(noteByStem, entry.path.replace(/\.[^/.]+$/u, "").toLowerCase(), entry.path);
    rememberPath(noteByStem, stemTitle(entry.path).toLowerCase(), entry.path);
  }
  const tree = new ImportTreeBuilder("obsidian", files, "knowledge");
  for (const note of notes) {
    const fm = splitFrontmatter(note.text ?? "");
    tree.addPage({
      sourceKey: `obsidian:${note.path}`,
      parentSourceKey: tree.ensureFolder(dirnamePosix(note.path)),
      exportPath: note.path,
      title: tree.uniqueTitle(fm.title || stemTitle(note.path)),
      rawBody: preferFrontmatterTitle(fm.title, rewriteWikilinks(fm.body, noteByStem, note.path).trim()),
      sourceKind: "page",
      aliasPaths: [note.path, note.path.replace(/\.(md|markdown)$/iu, "")],
    });
  }
  const root = notes[0]?.path.split("/")[0];
  const workspaceName = notes.every((n) => n.path.startsWith(`${root}/`)) && root && !root.includes(".")
    ? root
    : defaultWorkspaceName;
  return tree.finalize("obsidian", workspaceName, { assetPaths: assets });
}

function tagText(xml: string, tag: string): string | null {
  const found = extractXmlTagContents(xml, tag)[0];
  return found !== undefined ? decodeEntities(stripCdata(found)).trim() : null;
}

function extractEnexContent(note: string): string {
  const openStart = note.toLowerCase().indexOf("<content");
  if (openStart < 0) return "";
  const openEnd = note.indexOf(">", openStart);
  const closeStart = note.toLowerCase().indexOf("</content>", openEnd + 1);
  if (openEnd < 0 || closeStart < 0) return "";
  const inner = note.slice(openEnd + 1, closeStart).trim();
  return inner.startsWith("<![CDATA[") && inner.endsWith("]]>")
    ? inner.slice(9, -3)
    : decodeEntities(inner);
}

const MD5_SHIFTS = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const MD5_K = Array.from({ length: 64 }, (_, i) => Math.floor(2 ** 32 * Math.abs(Math.sin(i + 1))));

function md5(bytes: Uint8Array): string {
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array(((bytes.length + 72) >> 6) << 6);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, bitLen >>> 0, true);
  view.setUint32(padded.length - 4, Math.floor(bitLen / 2 ** 32), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let offset = 0; offset < padded.length; offset += 64) {
    const M = Array.from({ length: 16 }, (_, i) => view.getUint32(offset + i * 4, true));
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i += 1) {
      const round = i >> 4;
      const F = round === 0 ? (B & C) | (~B & D) : round === 1 ? (D & B) | (~D & C) : round === 2 ? B ^ C ^ D : C ^ (B | ~D);
      const g = round === 0 ? i : round === 1 ? (5 * i + 1) & 15 : round === 2 ? (3 * i + 5) & 15 : (7 * i) & 15;
      const sum = (F + A + MD5_K[i]! + M[g]!) >>> 0;
      const shift = MD5_SHIFTS[(round << 2) | (i & 3)]!;
      A = D;
      D = C;
      C = B;
      B = (B + ((sum << shift) | (sum >>> (32 - shift)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }
  const out = new Uint8Array(16);
  [a0, b0, c0, d0].forEach((word, i) => new DataView(out.buffer).setUint32(i * 4, word, true));
  return lowercaseHex(out);
}

function decodeBase64(data: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const bytes: number[] = [];
  let buffer = 0, bits = 0;
  for (const char of data.replace(/\s+/gu, "")) {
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
  const enex = visibleFiles(files).filter((f) => f.path.toLowerCase().endsWith(".enex") && f.text);
  const tree = new ImportTreeBuilder("evernote", files, "knowledge");
  const binaries = new Map<string, Uint8Array>();
  const assets: string[] = [];
  let workspace = defaultWorkspaceName;
  for (const file of enex) {
    const notebook = /<en-export\b[^>]*\bexported-from=["']([^"']+)["']/iu.exec(file.text ?? "")?.[1];
    if (notebook && workspace === defaultWorkspaceName) workspace = decodeEntities(notebook);
    else if (enex.length === 1) workspace = stemTitle(file.path);
    const notes = extractXmlTagContents(file.text!, "note");
    const fileDir = dirnamePosix(file.path);
    for (const note of notes) {
      const title = tree.uniqueTitle(tagText(note, "title") || "Untitled");
      const tags = extractXmlTagContents(note, "tag").map((inner) => decodeEntities(inner.trim()));
      const byHash = new Map<string, { path: string; mime: string }>();
      extractXmlTagContents(note, "resource").forEach((resource, index) => {
        const bytes = decodeBase64(extractXmlTagContents(resource, "data")[0] ?? "");
        const hash = md5(bytes);
        const mime = tagText(resource, "mime") ?? "application/octet-stream";
        const fileName = tagText(resource, "file-name") || `resource-${index + 1}`;
        const path = normalizePosixPath(`${fileDir}/${hash.slice(0, 12)}/${fileName}`);
        binaries.set(path, bytes);
        assets.push(path);
        byHash.set(hash, { path, mime });
      });
      let body = htmlToMarkdown(extractEnexContent(note).replace(/<en-media\b([^>]*)\/?>/giu, (tag) => {
        const found = byHash.get(attr(tag, "hash").toLowerCase());
        if (!found) return "";
        const name = found.path.split("/").pop() ?? "file";
        const href = relativePosixPath(fileDir, found.path);
        return found.mime.startsWith("image/") ? `![${name}](${href})` : `[${name}](${href})`;
      }));
      if (tags.length) body = `${body}\n\nTags: ${tags.join(", ")}`.trim();
      const exportPath = `${file.path}#${title}`;
      tree.addPage({
        sourceKey: `evernote:${file.path}:${title}`,
        parentSourceKey: null,
        exportPath,
        title,
        rawBody: body,
        sourceKind: "page",
        aliasPaths: [exportPath.toLowerCase(), title],
      });
    }
    if (!notes.length) tree.warnings.push(`No notes in ${file.path}`);
  }
  return tree.finalize("evernote", workspace, { assetPaths: assets, extractedBinaries: binaries });
}

function xmlText(node: string): string {
  return decodeEntities(stripHtmlTags(node)).replace(/\s+/gu, " ").trim();
}

function plainRuns(xml: string): string {
  return [...xml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/giu)].map((m) => decodeEntities(m[1] ?? "")).join("");
}

function docxMediaHref(target: string, prefix: string, pageDir: string): string {
  const cleaned = target.replaceAll("\\", "/").replace(/^\//u, "");
  const absolute = cleaned.startsWith(`${prefix}/`) || cleaned.split("/").length > 2
    ? normalizePosixPath(cleaned)
    : normalizePosixPath(`${prefix}/${cleaned}`);
  return pageDir ? relativePosixPath(pageDir, absolute) : absolute;
}

export function parseDocxXmlToMarkdown(input: {
  documentXml: string;
  relsXml?: string;
  mediaPrefix?: string;
  pageDir?: string;
  mediaPaths?: ReadonlySet<string> | readonly string[];
}): string {
  const rels = new Map<string, string>();
  if (input.relsXml) {
    for (const match of input.relsXml.matchAll(/<Relationship\b([^>]*)\/?>/giu)) {
      const id = attr(match[1] ?? "", "Id");
      const target = attr(match[1] ?? "", "Target");
      if (id && target) rels.set(id, target);
    }
  }
  const prefix = input.mediaPrefix ?? "word";
  const mediaList = input.mediaPaths == null ? [] : [...input.mediaPaths];
  const tables = input.documentXml.match(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/giu) ?? [];
  const paragraphs = input.documentXml.replace(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/giu, "").match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/giu) ?? [];
  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    const heading = /^Heading(\d)$/iu.exec(/<w:pStyle\b[^>]*w:val=["']([^"']+)["']/iu.exec(paragraph)?.[1] ?? "");
    const chunks: string[] = [];
    if (/<w:hyperlink\b/iu.test(paragraph)) {
      let cursor = 0;
      for (const link of paragraph.matchAll(/<w:hyperlink\b([^>]*)>([\s\S]*?)<\/w:hyperlink>/giu)) {
        chunks.push(plainRuns(paragraph.slice(cursor, link.index)));
        const id = attr(link[1] ?? "", "r:id") || attr(link[1] ?? "", "id");
        const href = rels.get(id) ?? id;
        const label = plainRuns(link[2] ?? "") || href;
        chunks.push(href ? `[${label}](${href})` : label);
        cursor = link.index! + link[0].length;
      }
      chunks.push(plainRuns(paragraph.slice(cursor)));
    } else {
      for (const token of paragraph.matchAll(/<a:blip\b([^>]*)\/?>|<w:t\b[^>]*>([\s\S]*?)<\/w:t>/giu)) {
        if (token[1] != null && token[2] == null) {
          const id = attr(token[1], "r:embed");
          const rel = rels.get(id) ?? "";
          const fileName = rel.split("/").pop() ?? "";
          const target = mediaList.find((item) => item.includes(id))
            ?? mediaList.find((item) => fileName && (item.endsWith(`/${fileName}`) || item.endsWith(fileName)))
            ?? rel;
          const path = target ? docxMediaHref(target, prefix, input.pageDir ?? "") : "";
          chunks.push(path ? `![${path.split("/").pop() || "image"}](${path})` : "");
        } else if (token[2] != null) {
          chunks.push(decodeEntities(token[2]));
        }
      }
    }
    let line = chunks.join("").replace(/\s+/gu, " ").trim();
    if (!line) continue;
    if (heading) line = `${"#".repeat(Number(heading[1]))} ${line}`;
    else if (/<w:numPr\b/iu.test(paragraph)) line = `- ${line}`;
    lines.push(line);
  }
  for (const table of tables) {
    const rows = [...table.matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/giu)].map((row) =>
      [...row[1]!.matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/giu)].map((cell) => xmlText(cell[1] ?? "")),
    );
    if (rows.length) lines.push(formatMarkdownTable(rows[0]!, rows.slice(1)));
  }
  return lines.join("\n\n").trim();
}

function readZipStored(bytes: Uint8Array): Map<string, Uint8Array> | null {
  const files = new Map<string, Uint8Array>();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset = 0; offset + 30 <= bytes.length;) {
    if (view.getUint32(offset, true) !== 0x04034b50) break;
    if (view.getUint16(offset + 8, true) !== 0) return null;
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(offset + 30, offset + 30 + nameLen));
    const dataStart = offset + 30 + nameLen + extraLen;
    files.set(normalizePosixPath(name), bytes.subarray(dataStart, dataStart + compSize));
    offset = dataStart + compSize;
  }
  return files.size ? files : null;
}

export function parseGenericDocsExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Documents",
): ParsedWorkspaceImport {
  const tree = new ImportTreeBuilder("docs", files, "knowledge");
  const expanded: WorkspaceImportRawFile[] = [];
  const binaries = new Map<string, Uint8Array>();
  for (const file of visibleFiles(files)) {
    if (file.path.toLowerCase().endsWith(".docx") && file.bytes && typeof file.text !== "string") {
      const unzipped = readZipStored(file.bytes);
      if (!unzipped) {
        tree.warnings.push(`${file.path} is a compressed .docx; pass word/document.xml or an uncompressed zip`);
        continue;
      }
      const base = file.path.replace(/\.docx$/iu, "");
      for (const [name, bytes] of unzipped) {
        const path = `${base}/${name}`;
        if (/\.(xml|rels)$/iu.test(name)) expanded.push({ path, text: new TextDecoder().decode(bytes) });
        else if (!name.endsWith("/")) {
          binaries.set(path, bytes);
          expanded.push({ path, bytes });
        }
      }
      continue;
    }
    expanded.push(file);
  }
  const assets: string[] = [...binaries.keys()];
  const docFiles = expanded.filter(
    (f) => /\.(md|markdown|txt|html?|csv)$/iu.test(f.path)
      || (/\.docx$/iu.test(f.path) && typeof f.text === "string")
      || /word\/document\.xml$/iu.test(f.path),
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
      const rows = parseCsvRows(body).map((row) => row.map(escapeTableCell));
      if (rows.length) body = formatMarkdownTable(rows[0]!, rows.slice(1));
    } else if (/\.html?$/iu.test(file.path)) {
      const h1 = extractXmlTagContents(body, "h1")[0];
      if (h1 !== undefined) title = decodeEntities(stripHtmlTags(h1)).trim() || title;
      body = htmlToMarkdown(body);
    } else if (/document\.xml$/iu.test(file.path)) {
      const rels = expanded.find((item) => item.path.endsWith("word/_rels/document.xml.rels"))?.text;
      const media = [...binaries.keys()].filter((p) => p.includes("/word/media/"));
      body = parseDocxXmlToMarkdown({
        documentXml: body,
        relsXml: rels,
        mediaPrefix: dirnamePosix(file.path),
        pageDir: dirnamePosix(file.path.replace(/\/word\/document\.xml$/iu, ".docx")),
        mediaPaths: media,
      });
      title = extractFirstMarkdownH1(body)?.title ?? title;
    } else if (/\.docx$/iu.test(file.path)) {
      title = extractFirstMarkdownH1(body)?.title ?? title;
    } else if (/\.(md|markdown)$/iu.test(file.path)) {
      const fm = splitFrontmatter(body);
      title = fm.title || title;
      body = preferFrontmatterTitle(fm.title, rewriteWikilinks(fm.body, stems, file.path));
    }
    tree.addPage({
      sourceKey: `docs:${file.path}`,
      parentSourceKey: tree.ensureFolder(dirnamePosix(file.path).replace(/\/word$/u, "")),
      exportPath: file.path,
      title: tree.uniqueTitle(title),
      rawBody: body.trim(),
      sourceKind: "page",
      aliasPaths: [file.path, stemTitle(file.path)],
    });
    assets.push(...extractMarkdownImageTargets(body).filter((p) => !p.includes("://")));
  }
  for (const file of expanded) {
    if (file.bytes && !binaries.has(file.path) && !docFiles.includes(file)) assets.push(file.path);
  }
  return tree.finalize("docs", defaultWorkspaceName, { assetPaths: assets, extractedBinaries: binaries });
}
