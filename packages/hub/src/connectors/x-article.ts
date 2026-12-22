import { compileXArticleMarkdown as mbtCompileXArticleMarkdown } from "#mbt/domain_policies";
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
  const cover = input.coverMedia ?? (input.coverMediaId
    ? { mediaId: input.coverMediaId, mediaCategory: "tweet_image" as const }
    : undefined);
  const imageEntries = Object.entries(input.imageMediaIds ?? {});
  const mediaEntries = Object.entries(input.mediaItems ?? {}).map(([key, item]) => ({
    key,
    mediaId: item.mediaId,
    mediaCategory: item.mediaCategory,
  }));
  const res = mbtCompileXArticleMarkdown({
    title: input.title,
    markdown: input.markdown,
    hasCover: Boolean(cover),
    coverMediaId: cover?.mediaId ?? "",
    coverMediaCategory: cover?.mediaCategory ?? "",
    imageMediaKeys: imageEntries.map(([k]) => k),
    imageMediaIds: imageEntries.map(([, v]) => v),
    mediaItems: mediaEntries,
    hasDeclaredImageKeys: input.declaredImageKeys !== undefined,
    declaredImageKeys: input.declaredImageKeys ? [...input.declaredImageKeys] : [],
    declaredMediaKeys: input.declaredMediaKeys ? [...input.declaredMediaKeys] : [],
  });
  if (res.error !== undefined) {
    return { error: res.error };
  }
  const referencedMedia: Record<string, XArticleMediaScheme> = {};
  for (let i = 0; i < res.referencedMediaKeys.length; i += 1) {
    referencedMedia[res.referencedMediaKeys[i]!] = res.referencedMediaSchemes[i]! as XArticleMediaScheme;
  }
  return {
    payload: JSON.parse(res.payloadJson!) as XArticleDraftPayload,
    referencedMedia,
  };
}
