import type { XMediaCategory } from "./x-media";

/**
 * Pure Markdown → X Articles API v2 (`POST /2/articles/draft`) compiler.
 * Matches X's live OpenAPI schema (v2.175):
 *   - `blocks`: `{ text, type, inline_style_ranges?, entity_ranges? }[]`
 *   - `entities`: `{ key: string, value: { type, mutability, data } }[]`
 *   - `inline_style_ranges` uses lowercase `"bold" | "italic" | "strikethrough"`
 *     and UTF-16 code-unit offsets/lengths (matching JavaScript string indices).
 *   - Inline media embeds use entity `type: "image"` (the sole media entity type
 *     in X's Articles OpenAPI schema) with `data.media_items: [{ media_category, media_id }]`.
 *   - Display LaTeX blocks (`$$ ... $$`) use `type: "latex"`, `data: {}`, with the
 *     LaTeX source in the atomic block's `text`.
 */

export type XArticleBlockType =
  | "unstyled"
  | "header-one"
  | "header-two"
  | "unordered-list-item"
  | "ordered-list-item"
  | "blockquote"
  | "atomic";

export type XArticleMediaScheme = "image" | "gif" | "video" | "media";

export interface XArticleMediaItem {
  mediaId: string;
  mediaCategory: XMediaCategory;
}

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
    type: "post" | "link" | "image" | "emoji" | "markdown" | "divider" | "latex";
    mutability: "immutable" | "mutable" | "segmented";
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
    media_category: XMediaCategory;
    media_id: string;
  };
}

const MEDIA_EMBED_LINE = /^!\[([^\]]*)\]\((image|gif|video|media):([A-Za-z0-9_-]{1,64})\)\s*$/u;
const POST_EMBED_LINE = /^!\[[^\]]*\]\(post:([0-9]{1,19})\)\s*$/u;
const EXTERNAL_IMAGE_LINE = /^!\[[^\]]*\]\(([^)]+)\)\s*$/u;
const DIVIDER_LINE = /^(?:---+|\*\*\*+|___+)\s*$/u;
const HEADING_LINE = /^(#{1,6})\s+(.+)$/u;
const UNORDERED_LINE = /^[-*+]\s+(.+)$/u;
const ORDERED_LINE = /^\d+\.\s+(.+)$/u;
const QUOTE_LINE = /^>\s?(.*)$/u;
const FENCE_OPEN = /^```([A-Za-z0-9_+-]*)\s*$/u;
const LATEX_FENCE = /^\$\$\s*$/u;
const LATEX_SINGLE_LINE = /^\$\$(.+)\$\$\s*$/u;
const TABLE_SEP = /^\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/u;
const HTTP_URL = /^https?:\/\/\S+$/iu;

function expectedCategoryForScheme(scheme: XArticleMediaScheme): XMediaCategory | undefined {
  if (scheme === "image") return "tweet_image";
  if (scheme === "gif") return "tweet_gif";
  if (scheme === "video") return "tweet_video";
  return undefined;
}

function placeholderCategoryForScheme(scheme: XArticleMediaScheme): XMediaCategory {
  return expectedCategoryForScheme(scheme) ?? "tweet_image";
}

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
  referencedMedia?: Readonly<Record<string, XArticleMediaScheme>>;
  error?: string;
}

/**
 * Compile Markdown to an X Articles API v2 draft payload.
 * When `mediaItems`/`imageMediaIds` are omitted (parse/validation phase),
 * `declaredImageKeys` and `declaredMediaKeys` validate every inline media embed.
 */
export function compileXArticleMarkdown(input: {
  title: string;
  markdown: string;
  coverMediaId?: string;
  coverMedia?: XArticleMediaItem;
  imageMediaIds?: Readonly<Record<string, string>>;
  mediaItems?: Readonly<Record<string, XArticleMediaItem>>;
  declaredImageKeys?: readonly string[];
  declaredMediaKeys?: readonly string[];
}): CompileXArticleResult {
  const title = input.title.trim();
  if (!title || title.length > 200) return { error: "article title must be 1 to 200 characters" };

  const lines = input.markdown.replace(/\r\n?/gu, "\n").split("\n");
  const blocks: XArticleBlock[] = [];
  const entities: XArticleEntity[] = [];
  const declaredImages = new Set(input.declaredImageKeys ?? Object.keys(input.imageMediaIds ?? {}));
  const declaredAll = new Set([
    ...declaredImages,
    ...(input.declaredMediaKeys ?? []),
    ...Object.keys(input.mediaItems ?? {}),
  ]);
  const referencedMedia: Record<string, XArticleMediaScheme> = {};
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

  const pushAtomic = (value: XArticleEntity["value"], text = " ") => {
    const key = addEntity(value);
    blocks.push({ text, type: "atomic", entity_ranges: [{ offset: 0, length: text.length, key }] });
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

    // Display LaTeX block: multi-line $$\n...\n$$ or single-line $$E = mc^2$$
    const latexSingleMatch = LATEX_FENCE.test(trimmed) ? null : trimmed.match(LATEX_SINGLE_LINE);
    if (LATEX_FENCE.test(trimmed) || latexSingleMatch) {
      let rawTex: string;
      if (latexSingleMatch) {
        rawTex = latexSingleMatch[1]!;
      } else {
        const start = i + 1;
        i += 1;
        while (i < lines.length && !LATEX_FENCE.test(lines[i]!.trim())) i += 1;
        if (i >= lines.length) return { error: "unclosed LaTeX block in article markdown" };
        rawTex = lines.slice(start, i).join("\n");
      }
      const tex = rawTex.trim();
      if (!tex) return { error: "LaTeX block in article markdown must be nonempty" };
      pushAtomic({ type: "latex", mutability: "immutable", data: {} }, tex);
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

    // Embedded Channel media: ![caption](image|gif|video|media:<key>)
    const mediaMatch = trimmed.match(MEDIA_EMBED_LINE);
    if (mediaMatch) {
      const caption = mediaMatch[1]!.trim();
      const scheme = mediaMatch[2] as XArticleMediaScheme;
      const mediaKey = mediaMatch[3]!;
      if (!declaredAll.has(mediaKey)) {
        return {
          error: scheme === "image"
            ? `article references undeclared image:${mediaKey}; declare it in images or media`
            : `article references undeclared ${scheme}:${mediaKey}; declare it in media`,
        };
      }
      if (declaredImages.has(mediaKey) && (scheme === "video" || scheme === "gif")) {
        return {
          error: `article references ${scheme}:${mediaKey}, but "${mediaKey}" is declared in images; declare GIFs and videos in media`,
        };
      }
      const prevScheme = referencedMedia[mediaKey];
      if (!prevScheme || prevScheme === "media") {
        referencedMedia[mediaKey] = scheme;
      } else if (scheme !== "media" && scheme !== prevScheme) {
        return { error: `article references "${mediaKey}" as both ${prevScheme}: and ${scheme}:` };
      }

      const resolved: XArticleMediaItem | undefined =
        input.mediaItems?.[mediaKey] ??
        (input.imageMediaIds?.[mediaKey]
          ? { mediaId: input.imageMediaIds[mediaKey]!, mediaCategory: "tweet_image" }
          : undefined);
      const expectedCategory = expectedCategoryForScheme(scheme);
      if (resolved && expectedCategory && resolved.mediaCategory !== expectedCategory) {
        return {
          error: `article references ${scheme}:${mediaKey}, but "${mediaKey}" has category ${resolved.mediaCategory} (expected ${expectedCategory})`,
        };
      }
      const mediaId = resolved?.mediaId ?? "0";
      const mediaCategory = resolved?.mediaCategory ?? placeholderCategoryForScheme(scheme);
      pushAtomic({
        type: "image",
        mutability: "immutable",
        data: {
          media_items: [{ media_category: mediaCategory, media_id: mediaId }],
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

    // Reject arbitrary external media URLs (all media must come from scoped Channel attachments or receipts)
    if (EXTERNAL_IMAGE_LINE.test(trimmed)) {
      return {
        error: "article media must reference declared Channel attachments or receipts as ![caption](image|gif|video|media:<key>), not external URLs",
      };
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
      if (!current || FENCE_OPEN.test(current) || LATEX_FENCE.test(current) || LATEX_SINGLE_LINE.test(current) ||
          DIVIDER_LINE.test(current) || HEADING_LINE.test(current) || UNORDERED_LINE.test(current) ||
          ORDERED_LINE.test(current) || QUOTE_LINE.test(current) || MEDIA_EMBED_LINE.test(current) ||
          POST_EMBED_LINE.test(current) || EXTERNAL_IMAGE_LINE.test(current) ||
          (i + 1 < lines.length && isTableRow(lines[i]!) && TABLE_SEP.test(lines[i + 1]!.trim()))) {
        break;
      }
      para.push(current);
      i += 1;
    }
    if (para.length) pushTextBlock("unstyled", para.join(" "));
  }

  if (!blocks.length) return { error: "article markdown must contain at least one content block" };

  const cover = input.coverMedia ?? (input.coverMediaId
    ? { mediaId: input.coverMediaId, mediaCategory: "tweet_image" as const }
    : undefined);

  return {
    payload: {
      title,
      content_state: { blocks, entities },
      ...(cover ? { cover_media: { media_category: cover.mediaCategory, media_id: cover.mediaId } } : {}),
    },
    referencedMedia,
  };
}
