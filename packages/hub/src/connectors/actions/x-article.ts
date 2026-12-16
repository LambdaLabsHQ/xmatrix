import { utf8ByteLength } from "@xmatrix/protocol";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionStatement } from "../provider";
import type { XAccountView } from "../x-accounts";
import { compileXArticleMarkdown, type XArticleMediaItem, type XArticleMediaScheme } from "../x-article";
import {
  isValidXMediaReceipt,
  uploadXMediaUntilReady,
  xMediaSpec,
  type XMediaAllow,
  type XMediaCapability,
  type XMediaCategory,
  type XMediaSourceReference,
} from "../x-media";

const ACCOUNT = /^(?:[0-9]{1,20}|@[A-Za-z0-9_]{1,15})$/u;
const ACCOUNT_DRAFT = /^([0-9]{1,20}|@[A-Za-z0-9_]{1,15})\/([0-9]{1,19})$/u;
const SOURCE = /^([A-Za-z0-9_.:-]{1,200})\/([A-Za-z0-9_.:-]{1,200})$/u;
const MEDIA_KEY = /^[A-Za-z0-9_-]{1,64}$/u;
const ID = /^[0-9]{1,19}$/u;
const MAX_MARKDOWN_BYTES = 24_000;
const MAX_ARTICLE_JSON_BYTES = 36_000;
const MAX_ARTICLE_MEDIA = 8;

interface ArticleHelpers {
  capability(context: ConnectorActionContext): NonNullable<ConnectorActionContext["x"]>;
  prepareAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>>;
  frozenAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccountView>;
  pause?(milliseconds: number): Promise<void>;
}

type ArticleMediaInput =
  | { kind: "attachment"; ref: XMediaSourceReference; allow: XMediaAllow }
  | { kind: "receipt"; receipt: string; allow: XMediaAllow };

interface ParsedArticleSource {
  title: string;
  markdown: string;
  cover?: ArticleMediaInput;
  inline: Record<string, ArticleMediaInput>;
}

type FrozenArticleMediaEntry =
  | { kind: "attachment"; prepared: Record<string, string>; allow: XMediaAllow }
  | { kind: "receipt"; receipt: string; allow: XMediaAllow };

interface FrozenArticleMedia {
  cover?: FrozenArticleMediaEntry;
  inline: Record<string, FrozenArticleMediaEntry>;
}

interface LegacyFrozenArticleImages {
  cover?: Record<string, string>;
  inline: Record<string, Record<string, string>>;
}

function parseMediaEntry(value: unknown, allow: XMediaAllow): ArticleMediaInput | undefined {
  if (isValidXMediaReceipt(value)) return { kind: "receipt", receipt: value, allow };
  if (typeof value !== "string") return undefined;
  const match = value.match(SOURCE);
  return match ? { kind: "attachment", ref: { messageId: match[1]!, attachmentId: match[2]! }, allow } : undefined;
}

function schemeToAllow(scheme: XArticleMediaScheme | undefined): XMediaAllow {
  if (scheme === "image" || scheme === "gif" || scheme === "video") return scheme;
  return "any";
}

function isImageEntry(entry: FrozenArticleMediaEntry): boolean {
  if (entry.kind === "attachment") {
    return xMediaSpec(entry.prepared.sourceMimeType ?? "video/mp4")?.kind === "image";
  }
  return entry.allow === "image";
}

function validateCategoryForAllow(category: XMediaCategory, allow: XMediaAllow, label: string): void {
  if (allow === "image" && category !== "tweet_image") {
    throw new ProviderRequestError(400, `Article ${label} must be a PNG, JPEG, or WebP image`);
  }
  if (allow === "gif" && category !== "tweet_gif") {
    throw new ProviderRequestError(400, `Article ${label} must be a GIF`);
  }
  if (allow === "video" && category !== "tweet_video") {
    throw new ProviderRequestError(400, `Article ${label} must be an MP4 or MOV video`);
  }
}

function parseMediaRecord(
  raw: unknown,
  fieldName: "images" | "media",
  allow: XMediaAllow,
): Record<string, ArticleMediaInput> | string {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return `${fieldName} must be an object mapping media keys to <messageId>/<attachmentId> or upload receipts`;
  }
  const parsed: Record<string, ArticleMediaInput> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!MEDIA_KEY.test(key)) return `invalid article media key "${key}"; use letters, digits, - or _`;
    const entry = parseMediaEntry(value, allow);
    if (!entry) {
      return `${fieldName}.${key} must name a Channel attachment as <messageId>/<attachmentId> or an upload_media/upload_video receipt`;
    }
    parsed[key] = entry;
  }
  return parsed;
}

function parseArticleJson(text: string): ParsedArticleSource | string {
  if (utf8ByteLength(text) > MAX_ARTICLE_JSON_BYTES) {
    return "article input is too large; keep markdown within 24,000 UTF-8 bytes";
  }
  let body: unknown;
  try { body = JSON.parse(text); } catch {
    return 'supply a JSON object: {"title":"…","markdown":"…","coverImage":"optional <msg>/<att>","images":{"key":"<msg>/<att>"},"media":{"key":"<msg>/<att> or receipt"}}';
  }
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).some(key => !["title", "markdown", "coverImage", "coverMedia", "images", "media"].includes(key))) {
    return "article JSON accepts only title, markdown, optional coverImage/coverMedia, optional images, and optional media";
  }
  const fields = body as Record<string, unknown>;
  if (typeof fields.title !== "string" || !fields.title.trim() || fields.title.trim().length > 200) {
    return "article title must be 1 to 200 characters";
  }
  if (typeof fields.markdown !== "string" || !fields.markdown.trim() || utf8ByteLength(fields.markdown) > MAX_MARKDOWN_BYTES) {
    return "article markdown must be nonempty and at most 24,000 UTF-8 bytes";
  }
  if (Object.hasOwn(fields, "coverImage") && Object.hasOwn(fields, "coverMedia")) {
    return "supply either coverImage or coverMedia, not both";
  }
  let cover: ArticleMediaInput | undefined;
  if (Object.hasOwn(fields, "coverImage")) {
    cover = parseMediaEntry(fields.coverImage, "image");
    if (!cover) return "coverImage must name a Channel image attachment as <messageId>/<attachmentId> or an upload_media receipt";
  } else if (Object.hasOwn(fields, "coverMedia")) {
    cover = parseMediaEntry(fields.coverMedia, "any");
    if (!cover) return "coverMedia must name a Channel media attachment as <messageId>/<attachmentId> or an upload_media/upload_video receipt";
  }

  let images: Record<string, ArticleMediaInput> = {};
  if (Object.hasOwn(fields, "images")) {
    const parsedImages = parseMediaRecord(fields.images, "images", "image");
    if (typeof parsedImages === "string") return parsedImages;
    images = parsedImages;
  }
  let media: Record<string, ArticleMediaInput> = {};
  if (Object.hasOwn(fields, "media")) {
    const parsedMedia = parseMediaRecord(fields.media, "media", "any");
    if (typeof parsedMedia === "string") return parsedMedia;
    media = parsedMedia;
  }

  for (const key of Object.keys(media)) {
    if (Object.hasOwn(images, key)) {
      return `duplicate article media key "${key}" declared in both images and media`;
    }
  }
  const totalInline = Object.keys(images).length + Object.keys(media).length;
  if (totalInline > MAX_ARTICLE_MEDIA) {
    return `X Article accepts at most ${MAX_ARTICLE_MEDIA} inline media items`;
  }

  const compiled = compileXArticleMarkdown({
    title: fields.title,
    markdown: fields.markdown,
    declaredImageKeys: Object.keys(images),
    declaredMediaKeys: Object.keys(media),
  });
  if (compiled.error) return compiled.error;

  const inline: Record<string, ArticleMediaInput> = { ...images };
  for (const [key, entry] of Object.entries(media)) {
    inline[key] = { ...entry, allow: schemeToAllow(compiled.referencedMedia?.[key]) };
  }
  return { title: fields.title.trim(), markdown: fields.markdown, ...(cover ? { cover } : {}), inline };
}

function mediaCapability(context: ConnectorActionContext): XMediaCapability {
  if (!context.xMedia) throw new ProviderRequestError(403, "Media uploads are unavailable in this Channel");
  return context.xMedia;
}

function responseField(payload: Record<string, unknown>, field: "id" | "post_id"): string {
  const data = payload.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new ProviderRequestError(502, "X did not return a valid Article response");
  }
  const value = (data as Record<string, unknown>)[field];
  if (typeof value !== "string" || !ID.test(value)) {
    throw new ProviderRequestError(502, `X did not return a valid Article ${field}`);
  }
  return value;
}

function readFrozenMedia(input: Record<string, string>): FrozenArticleMedia {
  if (input.frozenMedia) return JSON.parse(input.frozenMedia) as FrozenArticleMedia;
  if (input.frozenImages) {
    const legacy = JSON.parse(input.frozenImages) as LegacyFrozenArticleImages;
    const inline: Record<string, FrozenArticleMediaEntry> = {};
    for (const [key, prepared] of Object.entries(legacy.inline ?? {})) {
      inline[key] = { kind: "attachment", prepared, allow: "image" };
    }
    return {
      ...(legacy.cover ? { cover: { kind: "attachment", prepared: legacy.cover, allow: "image" } } : {}),
      inline,
    };
  }
  return { inline: {} };
}

export function createXArticleActions(helpers: ArticleHelpers): Record<string, ConnectorAction> {
  async function freezeEntry(
    context: ConnectorActionContext,
    account: XAccountView,
    entry: ArticleMediaInput,
  ): Promise<FrozenArticleMediaEntry> {
    if (entry.kind === "receipt") {
      return { kind: "receipt", receipt: entry.receipt, allow: entry.allow };
    }
    const prepared = await mediaCapability(context).prepareUpload(account, entry.ref, { allow: entry.allow });
    return { kind: "attachment", prepared, allow: entry.allow };
  }

  async function prepareArticle(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>> {
    const prepared = await helpers.prepareAccount(context, input);
    if (input.draftId) return prepared;
    const account = await helpers.frozenAccount(context, prepared);
    const coverInput: ArticleMediaInput | undefined = input.coverMediaInput
      ? JSON.parse(input.coverMediaInput) as ArticleMediaInput
      : input.coverImageRef
        ? { kind: "attachment", ref: JSON.parse(input.coverImageRef) as XMediaSourceReference, allow: "image" }
        : undefined;
    const inlineInputs: Record<string, ArticleMediaInput> = input.mediaInputs
      ? JSON.parse(input.mediaInputs) as Record<string, ArticleMediaInput>
      : input.imageRefs
        ? Object.fromEntries(
          Object.entries(JSON.parse(input.imageRefs) as Record<string, XMediaSourceReference>)
            .map(([key, ref]) => [key, { kind: "attachment", ref, allow: "image" as const }]),
        )
        : {};
    const frozen: FrozenArticleMedia = { inline: {} };
    if (coverInput) {
      frozen.cover = await freezeEntry(context, account, coverInput);
    }
    for (const [key, entry] of Object.entries(inlineInputs)) {
      frozen.inline[key] = await freezeEntry(context, account, entry);
    }
    const entries = [...(frozen.cover ? [frozen.cover] : []), ...Object.values(frozen.inline)];
    const mediaCount = entries.length;
    const imageCount = entries.filter(isImageEntry).length;
    return {
      ...prepared,
      ...(mediaCount ? { frozenMedia: JSON.stringify(frozen), mediaCount: String(mediaCount) } : {}),
      ...(imageCount ? { imageCount: String(imageCount) } : {}),
    };
  }

  async function resolveArticleMedia(
    context: ConnectorActionContext,
    account: XAccountView,
    entry: FrozenArticleMediaEntry,
    label: string,
    startedAt: number,
  ): Promise<XArticleMediaItem> {
    const cap = mediaCapability(context);
    let mediaId: string;
    let mediaCategory: XMediaCategory;
    if (entry.kind === "receipt") {
      if (cap.readyInfo) {
        const info = await cap.readyInfo(account, entry.receipt);
        mediaId = info.mediaId;
        mediaCategory = info.mediaCategory;
      } else {
        mediaId = await cap.ready(account, entry.receipt);
        mediaCategory = entry.allow === "video" ? "tweet_video" : entry.allow === "gif" ? "tweet_gif" : "tweet_image";
      }
      if (!ID.test(mediaId)) throw new ProviderRequestError(502, `X did not confirm the uploaded media for Article ${label}`);
    } else {
      const ready = await uploadXMediaUntilReady({
        media: cap,
        account,
        preparedSource: entry.prepared,
        startedAt,
        timeoutMessage: `X did not finish processing Article ${label} in time; no draft was created`,
        failedMessage: `X could not process Article ${label}; no draft was created`,
        ...(helpers.pause ? { pause: helpers.pause } : {}),
      });
      mediaId = ready.mediaId;
      mediaCategory = ready.mediaCategory;
    }
    validateCategoryForAllow(mediaCategory, entry.allow, label);
    return { mediaId, mediaCategory };
  }

  async function createDraft(context: ConnectorActionContext, account: XAccountView, input: Record<string, string>): Promise<{ id: string; title: string }> {
    const title = input.title ?? "";
    const markdown = input.markdown ?? "";
    const frozen = readFrozenMedia(input);
    const startedAt = Date.now();
    const coverMedia = frozen.cover
      ? await resolveArticleMedia(context, account, frozen.cover, "cover media", startedAt)
      : undefined;
    const mediaItems: Record<string, XArticleMediaItem> = {};
    for (const [key, entry] of Object.entries(frozen.inline)) {
      mediaItems[key] = await resolveArticleMedia(context, account, entry, `media "${key}"`, startedAt);
    }
    const compiled = compileXArticleMarkdown({
      title,
      markdown,
      ...(coverMedia ? { coverMedia } : {}),
      mediaItems,
    });
    if (compiled.error || !compiled.payload) {
      throw new ProviderRequestError(400, compiled.error ?? "Article markdown is invalid");
    }
    if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
    await context.authorizeWrite();
    const response = await helpers.capability(context).request(
      account,
      "POST",
      "/2/articles/draft",
      compiled.payload as unknown as Record<string, unknown>,
    );
    return { id: responseField(response, "id"), title: compiled.payload.title };
  }

  async function publishDraft(context: ConnectorActionContext, account: XAccountView, draftId: string): Promise<{ postId: string; url: string }> {
    if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
    await context.authorizeWrite();
    const response = await helpers.capability(context).request(account, "POST", `/2/articles/${draftId}/publish`);
    const postId = responseField(response, "post_id");
    return { postId, url: `https://x.com/${account.username}/status/${postId}` };
  }

  function parseMarkdownStatement(statement: ConnectorActionStatement): Record<string, string> | string {
    if (!ACCOUNT.test(statement.target)) {
      return "name an explicit X account ID or @handle; there is no default account";
    }
    const parsed = parseArticleJson(statement.text);
    if (typeof parsed === "string") return parsed;
    return {
      account: statement.target,
      title: parsed.title,
      markdown: parsed.markdown,
      ...(parsed.cover ? { coverMediaInput: JSON.stringify(parsed.cover) } : {}),
      ...(Object.keys(parsed.inline).length ? { mediaInputs: JSON.stringify(parsed.inline) } : {}),
    };
  }

  async function requireArticleAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccountView> {
    if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
    return helpers.frozenAccount(context, input);
  }

  return {
    draft_article: {
      effect: "write",
      requires: [],
      parse: parseMarkdownStatement,
      prepare: prepareArticle,
      async execute(context, input) {
        const account = await requireArticleAccount(context, input);
        const draft = await createDraft(context, account, input);
        return {
          summary: `Created X Article draft ${draft.id} ("${draft.title}") as @${account.username} (X account ${account.id}). ` +
            `Publish with @x:publish_article:${account.id}/${draft.id} or review it in X Articles drafts.`,
        };
      },
    },
    publish_article: {
      effect: "write",
      requires: [],
      parse(statement) {
        const draftMatch = statement.target.match(ACCOUNT_DRAFT);
        if (draftMatch) {
          return statement.text.trim()
            ? "publishing an existing Article draft takes no extra text: @x:publish_article:<account>/<draftId>"
            : { account: draftMatch[1]!, draftId: draftMatch[2]! };
        }
        return parseMarkdownStatement(statement);
      },
      prepare: prepareArticle,
      async execute(context, input) {
        const account = await requireArticleAccount(context, input);
        if (input.draftId) {
          if (!ID.test(input.draftId)) throw new ProviderRequestError(400, "Name a valid X Article draft ID");
          const published = await publishDraft(context, account, input.draftId);
          return {
            summary: `Published X Article draft ${input.draftId} as @${account.username} (X account ${account.id}): post ${published.postId}`,
            url: published.url,
          };
        }
        const draft = await createDraft(context, account, input);
        try {
          const published = await publishDraft(context, account, draft.id);
          return {
            summary: `Published X Article "${draft.title}" (draft ${draft.id}) as @${account.username} (X account ${account.id}): post ${published.postId}`,
            url: published.url,
          };
        } catch (error) {
          const reason = error instanceof ProviderRequestError ? error.message : "publishing the created draft failed";
          throw new ProviderRequestError(
            error instanceof ProviderRequestError ? error.status : 502,
            `Created X Article draft ${draft.id}, but publishing failed (${reason}). Publish it later with @x:publish_article:${account.id}/${draft.id}.`,
          );
        }
      },
    },
  };
}
