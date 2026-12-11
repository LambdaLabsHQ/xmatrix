/**
 * Pure Markdown → X Articles API v2 (`POST /2/articles/draft`) compiler.
 * Matches X's live OpenAPI schema:
 *   - `blocks`: `{ text, type, inline_style_ranges?, entity_ranges? }[]`
 *   - `entities`: `{ key: string, value: { type, mutability, data } }[]`
 *   - `inline_style_ranges` uses lowercase `"bold" | "italic" | "strikethrough"`
 *     and UTF-16 code-unit offsets/lengths (matching JavaScript string indices).
 */

export type XArticleBlockType =
  | "unstyled"
  | "header-one"
  | "header-two"
  | "unordered-list-item"
  | "ordered-list-item"
  | "blockquote"
  | "atomic";

export interface XArticleInlineStyleRange {
  offset: number;
  length: number;
  style: "bold" | "italic" | "strikethrough";
}

export interface XArticleEntityRange {
  offset: number;
  length: number;
  key: number;
}

export interface XArticleBlock {
  text: string;
  type: XArticleBlockType;
  inline_style_ranges?: XArticleInlineStyleRange[];
  entity_ranges?: XArticleEntityRange[];
}

export interface XArticleEntity {
  key: string;
  value: {
    type: "post" | "link" | "image" | "markdown" | "divider" | "latex";
    mutability: "immutable" | "mutable";
    data: Record<string, unknown>;
  };
}

export interface XArticleDraftPayload {
  title: string;
  content_state: {
    blocks: XArticleBlock[];
    entities: XArticleEntity[];
  };
  cover_media?: {
    media_category: "tweet_image";
    media_id: string;
  };
}

const IMAGE_LINE = /^!\[([^\]]*)\]\(image:([A-Za-z0-9_-]{1,64})\)\s*$/u;
const POST_EMBED_LINE = /^!\[[^\]]*\]\(post:([0-9]{1,19})\)\s*$/u;
const EXTERNAL_IMAGE_LINE = /^!\[[^\]]*\]\(([^)]+)\)\s*$/u;
const DIVIDER_LINE = /^(?:---+|\*\*\*+|___+)\s*$/u;
const HEADING_LINE = /^(#{1,6})\s+(.+)$/u;
const UNORDERED_LINE = /^[-*+]\s+(.+)$/u;
const ORDERED_LINE = /^\d+\.\s+(.+)$/u;
const QUOTE_LINE = /^>\s?(.*)$/u;
const FENCE_OPEN = /^```([A-Za-z0-9_+-]*)\s*$/u;
const TABLE_SEP = /^\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/u;
const HTTP_URL = /^https?:\/\/\S+$/iu;

function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.includes("|") && !trimmed.startsWith("```");
}

function parseInline(
  raw: string,
  addEntity: (value: XArticleEntity["value"]) => number,
): { text: string; styles: XArticleInlineStyleRange[]; entities: XArticleEntityRange[] } {
  let out = "";
  const styles: XArticleInlineStyleRange[] = [];
  const entities: XArticleEntityRange[] = [];
  let i = 0;

  const appendSpan = (slice: string, style?: XArticleInlineStyleRange["style"], linkUrl?: string) => {
    const start = out.length;
    const inner = parseInline(slice, addEntity);
    out += inner.text;
    for (const s of inner.styles) styles.push({ offset: start + s.offset, length: s.length, style: s.style });
    for (const e of inner.entities) entities.push({ offset: start + e.offset, length: e.length, key: e.key });
    if (inner.text.length > 0) {
      if (style) styles.push({ offset: start, length: inner.text.length, style });
      if (linkUrl) {
        const key = addEntity({ type: "link", mutability: "mutable", data: { url: linkUrl } });
        entities.push({ offset: start, length: inner.text.length, key });
      }
    }
  };

  while (i < raw.length) {
    // Escaped markdown punctuation
    if (raw[i] === "\\" && i + 1 < raw.length && /[\\`*_{}[\]()#+\-.!~]/u.test(raw[i + 1]!)) {
      out += raw[i + 1];
      i += 2;
      continue;
    }
    // Inline link: [label](https://...)
    if (raw[i] === "[") {
      const closeBracket = raw.indexOf("]", i + 1);
      if (closeBracket > i + 1 && raw[closeBracket + 1] === "(") {
        const closeParen = raw.indexOf(")", closeBracket + 2);
        if (closeParen > closeBracket + 2) {
          const url = raw.slice(closeBracket + 2, closeParen).trim();
          if (HTTP_URL.test(url)) {
            appendSpan(raw.slice(i + 1, closeBracket), undefined, url);
            i = closeParen + 1;
            continue;
          }
        }
      }
    }
    // Inline code span: `code`
    if (raw[i] === "`") {
      const close = raw.indexOf("`", i + 1);
      if (close > i + 1) {
        out += raw.slice(i + 1, close);
        i = close + 1;
        continue;
      }
    }
    // Bold (** or __) and strikethrough (~~)
    const twoCharStyle: XArticleInlineStyleRange["style"] | undefined =
      raw.startsWith("**", i) || raw.startsWith("__", i) ? "bold"
      : raw.startsWith("~~", i) ? "strikethrough"
      : undefined;
    if (twoCharStyle) {
      const marker = raw.slice(i, i + 2);
      const close = raw.indexOf(marker, i + 2);
      if (close > i + 2) {
        appendSpan(raw.slice(i + 2, close), twoCharStyle);
        i = close + 2;
        continue;
      }
    }
    // Italic: *text* (not followed by space or *)
    if (raw[i] === "*" && raw[i + 1] !== "*" && raw[i + 1] !== " ") {
      const close = raw.indexOf("*", i + 1);
      if (close > i + 1 && raw[close - 1] !== " ") {
        appendSpan(raw.slice(i + 1, close), "italic");
        i = close + 1;
        continue;
      }
    }
    out += raw[i];
    i += 1;
  }

  return { text: out, styles, entities };
}

export interface CompileXArticleResult {
  payload?: XArticleDraftPayload;
  error?: string;
}

/**
 * Compile Markdown to an X Articles API v2 draft payload.
 * When `imageMediaIds` is omitted (parse/validation phase), `declaredImageKeys`
 * validates that every `![caption](image:<key>)` refers to a declared Channel attachment.
 */
export function compileXArticleMarkdown(input: {
  title: string;
  markdown: string;
  coverMediaId?: string;
  imageMediaIds?: Readonly<Record<string, string>>;
  declaredImageKeys?: readonly string[];
}): CompileXArticleResult {
  const title = input.title.trim();
  if (!title || title.length > 200) return { error: "article title must be 1 to 200 characters" };

  const lines = input.markdown.replace(/\r\n?/gu, "\n").split("\n");
  const blocks: XArticleBlock[] = [];
  const entities: XArticleEntity[] = [];
  const declared = new Set(input.declaredImageKeys ?? Object.keys(input.imageMediaIds ?? {}));
  let markdownEntityChars = 0;

  const addEntity = (value: XArticleEntity["value"]): number => {
    const key = entities.length;
    entities.push({ key: String(key), value });
    return key;
  };

  const pushTextBlock = (type: Exclude<XArticleBlockType, "atomic">, raw: string) => {
    const parsed = parseInline(raw.trim(), addEntity);
    if (!parsed.text) return;
    blocks.push({
      text: parsed.text,
      type,
      ...(parsed.styles.length ? { inline_style_ranges: parsed.styles } : {}),
      ...(parsed.entities.length ? { entity_ranges: parsed.entities } : {}),
    });
  };

  const pushAtomic = (value: XArticleEntity["value"]) => {
    const key = addEntity(value);
    blocks.push({ text: " ", type: "atomic", entity_ranges: [{ offset: 0, length: 1, key }] });
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();
    if (!trimmed) { i += 1; continue; }

    // Fenced code block → markdown entity
    if (FENCE_OPEN.test(trimmed)) {
      const start = i;
      i += 1;
      while (i < lines.length && lines[i]!.trim() !== "```") i += 1;
      if (i >= lines.length) return { error: "unclosed fenced code block in article markdown" };
      const fenced = lines.slice(start, i + 1).join("\n");
      markdownEntityChars += fenced.length;
      if (markdownEntityChars > 10_000) return { error: "code blocks and tables exceed X Articles' 10,000-character markdown entity limit" };
      pushAtomic({ type: "markdown", mutability: "mutable", data: { markdown: fenced } });
      i += 1;
      continue;
    }

    // GFM pipe table → markdown entity
    if (i + 1 < lines.length && isTableRow(line) && TABLE_SEP.test(lines[i + 1]!.trim())) {
      const start = i;
      i += 2;
      while (i < lines.length && lines[i]!.trim() && isTableRow(lines[i]!)) i += 1;
      const table = lines.slice(start, i).join("\n");
      markdownEntityChars += table.length;
      if (markdownEntityChars > 10_000) return { error: "code blocks and tables exceed X Articles' 10,000-character markdown entity limit" };
      pushAtomic({ type: "markdown", mutability: "mutable", data: { markdown: table } });
      continue;
    }

    // Horizontal divider
    if (DIVIDER_LINE.test(trimmed)) {
      pushAtomic({ type: "divider", mutability: "immutable", data: {} });
      i += 1;
      continue;
    }

    // Embedded Channel image: ![caption](image:<key>)
    const imageMatch = trimmed.match(IMAGE_LINE);
    if (imageMatch) {
      const caption = imageMatch[1]!.trim();
      const imageKey = imageMatch[2]!;
      if (!declared.has(imageKey)) {
        return { error: `article references undeclared image:${imageKey}; declare it in images` };
      }
      const mediaId = input.imageMediaIds?.[imageKey] ?? "0";
      pushAtomic({
        type: "image",
        mutability: "immutable",
        data: {
          media_items: [{ media_category: "tweet_image", media_id: mediaId }],
          ...(caption ? { caption } : {}),
        },
      });
      i += 1;
      continue;
    }

    // Embedded X post: ![...](post:<postId>)
    const postMatch = trimmed.match(POST_EMBED_LINE);
    if (postMatch) {
      pushAtomic({ type: "post", mutability: "immutable", data: { post_id: postMatch[1]! } });
      i += 1;
      continue;
    }

    // Reject arbitrary external image URLs (all images must come from scoped Channel attachments)
    if (EXTERNAL_IMAGE_LINE.test(trimmed)) {
      return { error: "article images must reference declared Channel attachments as ![caption](image:<key>), not external URLs" };
    }

    // Headings (X Articles supports header-one and header-two; deeper headings map to header-two)
    const headingMatch = trimmed.match(HEADING_LINE);
    if (headingMatch) {
      const level = headingMatch[1]!.length;
      pushTextBlock(level === 1 ? "header-one" : "header-two", headingMatch[2]!);
      i += 1;
      continue;
    }

    // Unordered list item
    const ulMatch = trimmed.match(UNORDERED_LINE);
    if (ulMatch) {
      pushTextBlock("unordered-list-item", ulMatch[1]!);
      i += 1;
      continue;
    }

    // Ordered list item
    const olMatch = trimmed.match(ORDERED_LINE);
    if (olMatch) {
      pushTextBlock("ordered-list-item", olMatch[1]!);
      i += 1;
      continue;
    }

    // Blockquote (consecutive > lines become one blockquote block)
    if (QUOTE_LINE.test(trimmed)) {
      const parts: string[] = [];
      while (i < lines.length && QUOTE_LINE.test(lines[i]!.trim())) {
        const text = lines[i]!.trim().match(QUOTE_LINE)![1]!.trim();
        if (text) parts.push(text);
        i += 1;
      }
      if (parts.length) pushTextBlock("blockquote", parts.join(" "));
      continue;
    }

    // Paragraph (join consecutive plain lines until blank line or next block construct)
    const para: string[] = [];
    while (i < lines.length) {
      const current = lines[i]!.trim();
      if (!current || FENCE_OPEN.test(current) || DIVIDER_LINE.test(current) ||
          HEADING_LINE.test(current) || UNORDERED_LINE.test(current) || ORDERED_LINE.test(current) ||
          QUOTE_LINE.test(current) || IMAGE_LINE.test(current) || POST_EMBED_LINE.test(current) ||
          EXTERNAL_IMAGE_LINE.test(current) ||
          (i + 1 < lines.length && isTableRow(lines[i]!) && TABLE_SEP.test(lines[i + 1]!.trim()))) {
        break;
      }
      para.push(current);
      i += 1;
    }
    if (para.length) pushTextBlock("unstyled", para.join(" "));
  }

  if (!blocks.length) return { error: "article markdown must contain at least one content block" };

  return {
    payload: {
      title,
      content_state: { blocks, entities },
      ...(input.coverMediaId ? { cover_media: { media_category: "tweet_image", media_id: input.coverMediaId } } : {}),
    },
  };
}
