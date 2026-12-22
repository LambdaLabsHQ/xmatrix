import { compileXArticleMarkdown as mbtCompileXArticleMarkdown } from "#mbt/domain_policies";
import type { XMediaCategory } from "./x-media";

export type XArticleBlockType =
  | "unstyled" | "header-one" | "header-two" | "unordered-list-item"
  | "ordered-list-item" | "blockquote" | "atomic";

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
  content_state: { blocks: XArticleBlock[]; entities: XArticleEntity[] };
  cover_media?: { media_category: XMediaCategory; media_id: string };
}

export interface CompileXArticleResult {
  payload?: XArticleDraftPayload;
  referencedMedia?: Readonly<Record<string, XArticleMediaScheme>>;
  error?: string;
}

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
    ? { mediaId: input.coverMediaId, mediaCategory: "tweet_image" as const } : undefined);
  const imageEntries = Object.entries(input.imageMediaIds ?? {});
  const res = mbtCompileXArticleMarkdown({
    title: input.title,
    markdown: input.markdown,
    hasCover: Boolean(cover),
    coverMediaId: cover?.mediaId ?? "",
    coverMediaCategory: cover?.mediaCategory ?? "",
    imageMediaKeys: imageEntries.map(([k]) => k),
    imageMediaIds: imageEntries.map(([, v]) => v),
    mediaItems: Object.entries(input.mediaItems ?? {}).map(([key, item]) => ({
      key, mediaId: item.mediaId, mediaCategory: item.mediaCategory,
    })),
    hasDeclaredImageKeys: input.declaredImageKeys !== undefined,
    declaredImageKeys: input.declaredImageKeys ? [...input.declaredImageKeys] : [],
    declaredMediaKeys: input.declaredMediaKeys ? [...input.declaredMediaKeys] : [],
  });
  if (res.error !== undefined) return { error: res.error };
  const referencedMedia: Record<string, XArticleMediaScheme> = {};
  for (let i = 0; i < res.referencedMediaKeys.length; i += 1) {
    referencedMedia[res.referencedMediaKeys[i]!] = res.referencedMediaSchemes[i]! as XArticleMediaScheme;
  }
  return { payload: JSON.parse(res.payloadJson!) as XArticleDraftPayload, referencedMedia };
}
