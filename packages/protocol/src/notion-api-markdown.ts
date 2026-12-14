import { extractNotionIdFromUrl, normalizeNotionId, safeNotionPageTitle, type NotionSyncDiscoveredChild } from "./notion-migration.js";
import { isPlainRecord } from "./plain-record.js";

/**
 * Pure converter from Notion REST API JSON objects (rich text, nested blocks,
 * page properties, databases & rows) into clean xMatrix Page Markdown.
 *
 * Also extracts `discoveredChildren` (`child_page` / `child_database`) so
 * online migration traverses the full hierarchy rather than trusting `/v1/search` alone.
 */

export interface NotionApiBlock {
  readonly id?: string;
  readonly type?: string;
  readonly has_children?: boolean;
  readonly archived?: boolean;
  readonly in_trash?: boolean;
  readonly children?: readonly NotionApiBlock[];
  readonly [key: string]: unknown;
}

export interface NotionApiMediaRef {
  readonly placeholder: string;
  readonly kind: "image" | "video" | "file" | "pdf" | "audio";
  readonly sourceType: "file" | "external";
  readonly url: string;
  readonly caption: string;
  readonly filename: string;
}

export type NotionDiscoveredChild = NotionSyncDiscoveredChild;

export interface NotionBlocksRenderOptions {
  /** Map from canonical lowercase Notion UUID → target xMatrix `pageId`. */
  readonly pageIdByNotionId: ReadonlyMap<string, string>;
  /** Parent Notion UUID owning these blocks (attached to discovered children). */
  readonly parentNotionId: string;
  /** Optional synchronous replacement for a media URL (when already uploaded to R2). */
  readonly resolveMedia?: (ref: NotionApiMediaRef) => { readonly url: string; readonly inlineImage: boolean } | null;
}

export interface NotionBlocksRenderResult {
  readonly markdown: string;
  readonly discoveredChildren: readonly NotionDiscoveredChild[];
  readonly mediaRefs: readonly NotionApiMediaRef[];
}

function rec(value: unknown): Record<string, unknown> {
  return isPlainRecord(value) ? value : {};
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Extracts the display title from a Notion Page or Database API payload. */
export function notionObjectTitle(obj: Record<string, unknown>): string {
  if (obj.object === "database" && Array.isArray(obj.title)) {
    return safeNotionPageTitle(notionRichTextPlain(obj.title), "Untitled Database");
  }
  const properties = rec(obj.properties);
  for (const rawProp of Object.values(properties)) {
    const prop = rec(rawProp);
    if (prop.type === "title" && Array.isArray(prop.title)) {
      return safeNotionPageTitle(notionRichTextPlain(prop.title), "Untitled");
    }
  }
  if (Array.isArray(obj.title)) {
    return safeNotionPageTitle(notionRichTextPlain(obj.title), "Untitled");
  }
  return "Untitled";
}

/** Extracts the plain text from a Notion `rich_text` array. */
export function notionRichTextPlain(items: unknown): string {
  if (!Array.isArray(items)) return "";
  return items
    .map((item) => {
      const r = rec(item);
      return str(r.plain_text) || str(rec(r.text).content);
    })
    .join("");
}

/** Converts a Notion `rich_text` array into formatted Markdown with `page:<id>` rewriting. */
export function notionRichTextToMarkdown(
  items: unknown,
  pageIdByNotionId: ReadonlyMap<string, string>,
): string {
  if (!Array.isArray(items)) return "";
  return items
    .map((raw) => {
      const item = rec(raw);
      const type = str(item.type);
      const annotations = rec(item.annotations);

      if (type === "mention") {
        const mention = rec(item.mention);
        const mType = str(mention.type);
        if (mType === "page" || mType === "database") {
          const targetId = normalizeNotionId(str(rec(mention[mType]).id));
          const xmatrixId = targetId ? pageIdByNotionId.get(targetId) : undefined;
          if (xmatrixId) return `page:${xmatrixId}`;
        }
        if (mType === "date") {
          const d = rec(mention.date);
          const start = str(d.start);
          const end = str(d.end);
          return end ? `${start} → ${end}` : start || str(item.plain_text);
        }
        const plain = str(item.plain_text);
        const href = str(item.href);
        return href ? `[${plain || href}](${href})` : plain;
      }

      if (type === "equation") {
        const expr = str(rec(item.equation).expression) || str(item.plain_text);
        return expr ? `\`${expr}\`` : "";
      }

      const text = str(item.plain_text) || str(rec(item.text).content);
      if (!text) return "";

      const trimmedStart = text.trimStart();
      const leading = text.slice(0, text.length - trimmedStart.length);
      const core = trimmedStart.trimEnd();
      if (!core) return text;
      const trailing = trimmedStart.slice(core.length);

      let out = core;
      if (annotations.code === true) {
        out = out.includes("`") ? `\`\` ${out} \`\`` : `\`${out}\``;
      } else {
        if (annotations.bold === true) out = `**${out}**`;
        if (annotations.italic === true) out = `*${out}*`;
        if (annotations.strikethrough === true) out = `~~${out}~~`;
      }

      const href = str(item.href) || str(rec(rec(item.text).link).url);
      if (href) {
        const notionId = extractNotionIdFromUrl(href);
        const xmatrixId = notionId ? pageIdByNotionId.get(notionId) : undefined;
        if (xmatrixId) {
          out = `${out} (page:${xmatrixId})`;
        } else {
          out = `[${out}](${href})`;
        }
      }
      return `${leading}${out}${trailing}`;
    })
    .join("");
}

function escapeCell(value: string): string {
  return value.replace(/\r?\n/gu, "<br>").replace(/[\\|]/gu, "\\$&").trim();
}

/** Formats a single Notion page property value for Markdown display or database tables. */
export function formatNotionPropertyValue(
  rawProp: unknown,
  pageIdByNotionId: ReadonlyMap<string, string>,
): string {
  const prop = rec(rawProp);
  const type = str(prop.type);
  switch (type) {
    case "title":
      return notionRichTextPlain(prop.title).trim();
    case "rich_text":
      return notionRichTextToMarkdown(prop.rich_text, pageIdByNotionId).trim();
    case "number":
      return typeof prop.number === "number" ? String(prop.number) : "";
    case "select":
      return str(rec(prop.select).name);
    case "status":
      return str(rec(prop.status).name);
    case "multi_select":
      return Array.isArray(prop.multi_select)
        ? prop.multi_select.map((opt) => str(rec(opt).name)).filter(Boolean).join(", ")
        : "";
    case "date": {
      const d = rec(prop.date);
      const start = str(d.start);
      const end = str(d.end);
      return end ? `${start} → ${end}` : start;
    }
    case "checkbox":
      return prop.checkbox === true ? "Yes" : "No";
    case "url": {
      const u = str(prop.url);
      return u ? `[${u}](${u})` : "";
    }
    case "email":
      return str(prop.email);
    case "phone_number":
      return str(prop.phone_number);
    case "people":
      return Array.isArray(prop.people)
        ? prop.people.map((u) => str(rec(u).name) || str(rec(u).id)).filter(Boolean).join(", ")
        : "";
    case "relation":
      return Array.isArray(prop.relation)
        ? prop.relation
            .map((rel) => {
              const id = normalizeNotionId(str(rec(rel).id));
              const mapped = id ? pageIdByNotionId.get(id) : undefined;
              return mapped ? `page:${mapped}` : id ?? "";
            })
            .filter(Boolean)
            .join(", ")
        : "";
    case "files":
      return Array.isArray(prop.files)
        ? prop.files
            .map((f) => {
              const file = rec(f);
              const name = str(file.name) || "file";
              const url = str(rec(file.external).url) || str(rec(file.file).url);
              return url ? `[${name}](${url})` : name;
            })
            .filter(Boolean)
            .join(", ")
        : "";
    case "created_time":
      return str(prop.created_time);
    case "last_edited_time":
      return str(prop.last_edited_time);
    case "created_by":
      return str(rec(prop.created_by).name);
    case "last_edited_by":
      return str(rec(prop.last_edited_by).name);
    case "unique_id": {
      const uid = rec(prop.unique_id);
      const prefix = str(uid.prefix);
      const num = typeof uid.number === "number" ? String(uid.number) : "";
      return prefix && num ? `${prefix}-${num}` : num;
    }
    case "formula": {
      const f = rec(prop.formula);
      const ft = str(f.type);
      if (ft === "string") return str(f.string);
      if (ft === "number") return typeof f.number === "number" ? String(f.number) : "";
      if (ft === "boolean") return f.boolean === true ? "Yes" : "No";
      if (ft === "date") return str(rec(f.date).start);
      return "";
    }
    case "rollup": {
      const r = rec(prop.rollup);
      const rt = str(r.type);
      if (rt === "number") return typeof r.number === "number" ? String(r.number) : "";
      if (rt === "date") return str(rec(r.date).start);
      if (rt === "array" && Array.isArray(r.array)) {
        return r.array.map((item) => formatNotionPropertyValue(item, pageIdByNotionId)).filter(Boolean).join(", ");
      }
      return "";
    }
    default:
      return "";
  }
}

/** Renders non-title properties of a Notion database row page as a concise Markdown metadata block. */
export function notionPagePropertiesToMarkdown(
  page: Record<string, unknown>,
  pageIdByNotionId: ReadonlyMap<string, string>,
): string {
  const properties = rec(page.properties);
  const lines: string[] = [];
  for (const [name, rawProp] of Object.entries(properties)) {
    const prop = rec(rawProp);
    if (prop.type === "title") continue;
    const formatted = formatNotionPropertyValue(prop, pageIdByNotionId).trim();
    if (!formatted) continue;
    lines.push(`- **${name}**: ${formatted}`);
  }
  return lines.join("\n");
}

/** Converts a Notion Database schema + queried rows into a Markdown table with `page:<rowId>` links. */
export function notionDatabaseToMarkdown(
  database: Record<string, unknown>,
  rows: readonly Record<string, unknown>[],
  pageIdByNotionId: ReadonlyMap<string, string>,
): string {
  const desc = notionRichTextToMarkdown(database.description, pageIdByNotionId).trim();
  const schemaProps = rec(database.properties);
  const propNames = Object.keys(schemaProps);
  const titlePropName =
    propNames.find((name) => rec(schemaProps[name]).type === "title") ?? propNames[0] ?? "Name";
  const orderedColumns = [titlePropName, ...propNames.filter((name) => name !== titlePropName)];

  const parts: string[] = [];
  if (desc) parts.push(desc);
  if (rows.length === 0) {
    parts.push("_(No rows in this database)_");
    return parts.join("\n\n");
  }

  const lines = [
    `| ${orderedColumns.map(escapeCell).join(" | ")} |`,
    `| ${orderedColumns.map(() => "---").join(" | ")} |`,
  ];
  for (const row of rows) {
    const rowNotionId = normalizeNotionId(str(row.id));
    const rowXmatrixId = rowNotionId ? pageIdByNotionId.get(rowNotionId) : undefined;
    const rowProps = rec(row.properties);
    const cells = orderedColumns.map((col, idx) => {
      if (idx === 0 && rowXmatrixId) {
        return `page:${rowXmatrixId}`;
      }
      return escapeCell(formatNotionPropertyValue(rowProps[col], pageIdByNotionId));
    });
    lines.push(`| ${cells.join(" | ")} |`);
  }
  parts.push(lines.join("\n"));
  return parts.join("\n\n");
}

function mediaUrlAndName(
  content: Record<string, unknown>,
  kind: NotionApiMediaRef["kind"],
): { sourceType: "file" | "external"; url: string; filename: string } | null {
  const sourceType = content.type === "file" ? "file" : content.type === "external" ? "external" : null;
  if (!sourceType) return null;
  const payload = rec(content[sourceType]);
  const url = str(payload.url).trim();
  if (!url) return null;
  const explicitName = str(content.name).trim();
  let filename = explicitName;
  if (!filename) {
    try {
      const parsed = new URL(url);
      filename = decodeURIComponent(parsed.pathname.split("/").filter(Boolean).at(-1) ?? "");
    } catch {
      filename = "";
    }
  }
  return { sourceType, url, filename: filename || kind };
}

/** Converts a tree of Notion API blocks into Markdown while recording child pages/databases and media refs. */
export function notionBlocksToMarkdown(
  blocks: readonly NotionApiBlock[],
  options: NotionBlocksRenderOptions,
): NotionBlocksRenderResult {
  const discoveredChildren: NotionDiscoveredChild[] = [];
  const mediaRefs: NotionApiMediaRef[] = [];
  let mediaCounter = 0;

  const renderList = (items: readonly NotionApiBlock[], indent: number): string => {
    const lines: string[] = [];
    const pad = "  ".repeat(indent);
    let numberedIndex = 0;

    for (const block of items) {
      if (block.archived === true || block.in_trash === true) continue;
      const type = str(block.type);
      const content = rec(block[type]);
      const text = notionRichTextToMarkdown(content.rich_text, options.pageIdByNotionId);

      if (type !== "numbered_list_item") numberedIndex = 0;

      const renderChildren = (childIndent = indent): string =>
        Array.isArray(block.children) && block.children.length > 0 ? renderList(block.children, childIndent) : "";
      const pushBlockWithChildren = (line: string | null) => {
        if (line !== null) lines.push(line);
        const sub = renderChildren(indent);
        if (sub) lines.push(sub);
        if (indent === 0) lines.push("");
      };

      switch (type) {
        case "paragraph":
          pushBlockWithChildren(text ? `${pad}${text}` : null);
          break;
        case "heading_1":
        case "heading_2":
        case "heading_3": {
          const hashes = type === "heading_1" ? "##" : type === "heading_2" ? "###" : "####";
          pushBlockWithChildren(`${pad}${hashes} ${text || "Untitled"}`);
          break;
        }
        case "bulleted_list_item": {
          lines.push(`${pad}- ${text}`);
          const sub = renderChildren(indent + 1);
          if (sub) lines.push(sub);
          break;
        }
        case "numbered_list_item": {
          numberedIndex++;
          lines.push(`${pad}${numberedIndex}. ${text}`);
          const sub = renderChildren(indent + 1);
          if (sub) lines.push(sub);
          break;
        }
        case "to_do": {
          const checked = content.checked === true ? "x" : " ";
          lines.push(`${pad}- [${checked}] ${text}`);
          const sub = renderChildren(indent + 1);
          if (sub) lines.push(sub);
          break;
        }
        case "toggle": {
          lines.push(`${pad}**${text || "Details"}**`);
          const sub = renderChildren(indent + 1);
          if (sub) lines.push(sub);
          if (indent === 0) lines.push("");
          break;
        }
        case "quote":
        case "callout": {
          const icon = type === "callout" ? rec(content.icon) : {};
          const emoji = icon.type === "emoji" ? `${str(icon.emoji)} ` : "";
          const quoteText = `${emoji}${text}`;
          lines.push(...quoteText.split("\n").map((l) => `${pad}> ${l}`));
          const sub = renderChildren(indent);
          if (sub) lines.push(...sub.split("\n").map((l) => `${pad}> ${l}`));
          if (indent === 0) lines.push("");
          break;
        }
        case "code": {
          const lang = str(content.language).replace(/^plain text$/iu, "");
          const code = notionRichTextPlain(content.rich_text);
          const caption = notionRichTextToMarkdown(content.caption, options.pageIdByNotionId).trim();
          lines.push(`${pad}\`\`\`${lang}`, code, `${pad}\`\`\``);
          if (caption) lines.push(`${pad}_${caption}_`);
          if (indent === 0) lines.push("");
          break;
        }
        case "equation": {
          const expr = str(content.expression);
          if (expr) lines.push(`${pad}\`\`\`math`, expr, `${pad}\`\`\``);
          if (indent === 0) lines.push("");
          break;
        }
        case "divider":
          lines.push(`${pad}---`);
          if (indent === 0) lines.push("");
          break;
        case "table": {
          const tableRows = (block.children ?? []).filter((child) => child.type === "table_row");
          if (tableRows.length > 0) {
            const matrix = tableRows.map((row) => {
              const cells = rec(row.table_row).cells;
              return Array.isArray(cells)
                ? cells.map((cell) => escapeCell(notionRichTextToMarkdown(cell, options.pageIdByNotionId)))
                : [];
            });
            const colCount = Math.max(1, ...matrix.map((r) => r.length));
            const normalizeRow = (r: string[]) =>
              Array.from({ length: colCount }, (_, idx) => r[idx] ?? "");
            const header = normalizeRow(matrix[0] ?? []);
            lines.push(`${pad}| ${header.join(" | ")} |`);
            lines.push(`${pad}| ${header.map(() => "---").join(" | ")} |`);
            for (const row of matrix.slice(1)) {
              lines.push(`${pad}| ${normalizeRow(row).join(" | ")} |`);
            }
            if (indent === 0) lines.push("");
          }
          break;
        }
        case "column_list":
        case "column":
        case "synced_block": {
          const sub = renderChildren(indent);
          if (sub) lines.push(sub);
          if (indent === 0) lines.push("");
          break;
        }
        case "child_page":
        case "child_database": {
          const childId = normalizeNotionId(str(block.id));
          const childTitle = safeNotionPageTitle(str(content.title), type === "child_database" ? "Database" : "Untitled");
          if (childId) {
            discoveredChildren.push({
              id: childId,
              kind: type === "child_database" ? "database" : "page",
              title: childTitle,
              parentId: options.parentNotionId,
            });
            const mapped = options.pageIdByNotionId.get(childId);
            lines.push(mapped ? `${pad}- page:${mapped}` : `${pad}- ${childTitle}`);
          } else {
            lines.push(`${pad}- ${childTitle}`);
          }
          break;
        }
        case "link_to_page": {
          const targetId = normalizeNotionId(str(content.page_id) || str(content.database_id));
          const mapped = targetId ? options.pageIdByNotionId.get(targetId) : undefined;
          if (mapped) lines.push(`${pad}page:${mapped}`);
          if (indent === 0) lines.push("");
          break;
        }
        case "bookmark":
        case "embed":
        case "link_preview": {
          const url = str(content.url).trim();
          const caption = notionRichTextToMarkdown(content.caption, options.pageIdByNotionId).trim();
          if (url) lines.push(`${pad}[${caption || url}](${url})`);
          if (indent === 0) lines.push("");
          break;
        }
        case "image":
        case "video":
        case "file":
        case "pdf":
        case "audio": {
          const info = mediaUrlAndName(content, type);
          const caption = notionRichTextToMarkdown(content.caption, options.pageIdByNotionId).trim();
          if (info) {
            const placeholder = `__XMATRIX_NOTION_MEDIA_${++mediaCounter}__`;
            const ref: NotionApiMediaRef = {
              placeholder,
              kind: type,
              sourceType: info.sourceType,
              url: info.url,
              caption,
              filename: info.filename,
            };
            mediaRefs.push(ref);
            const resolved = options.resolveMedia?.(ref);
            if (resolved) {
              const label = caption || info.filename;
              lines.push(resolved.inlineImage ? `${pad}![${label}](${resolved.url})` : `${pad}[${label}](${resolved.url})`);
            } else {
              lines.push(`${pad}${placeholder}`);
            }
          }
          if (indent === 0) lines.push("");
          break;
        }
        case "table_of_contents":
        case "breadcrumb":
          break;
        default: {
          if (text) lines.push(`${pad}${text}`);
          const sub = renderChildren(indent);
          if (sub) lines.push(sub);
          break;
        }
      }
    }

    return lines.join("\n").replace(/\n{3,}/gu, "\n\n").trimEnd();
  };

  return {
    markdown: renderList(blocks, 0).trim(),
    discoveredChildren,
    mediaRefs,
  };
}
