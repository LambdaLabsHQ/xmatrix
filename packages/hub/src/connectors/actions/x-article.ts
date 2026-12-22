import { utf8ByteLength } from "@xmatrix/protocol";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionStatement } from "../provider";
import type { XAccountView } from "../x-accounts";
import { compileXArticleMarkdown, type XArticleMediaItem, type XArticleMediaScheme } from "../x-article";
import {
  isValidXMediaReceipt, parseXAccountJson, parseXMediaSource, uploadXMediaUntilReady, X_ACCOUNT_RE, xMediaSpec,
  type XMediaAllow, type XMediaCapability, type XMediaCategory, type XMediaSourceReference,
} from "../x-media";

const ACCOUNT_DRAFT = /^([0-9]{1,20}|@[A-Za-z0-9_]{1,15})\/([0-9]{1,19})$/u;
const MEDIA_KEY = /^[A-Za-z0-9_-]{1,64}$/u, ID = /^[0-9]{1,19}$/u;
const MAX_MARKDOWN_BYTES = 24_000, MAX_ARTICLE_JSON_BYTES = 36_000, MAX_ARTICLE_MEDIA = 8;

interface ArticleHelpers {
  capability(context: ConnectorActionContext): NonNullable<ConnectorActionContext["x"]>;
  prepareAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>>;
  frozenAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccountView>;
  pause?(milliseconds: number): Promise<void>;
}
type ArticleMediaInput =
  | { kind: "attachment"; ref: XMediaSourceReference; allow: XMediaAllow }
  | { kind: "receipt"; receipt: string; allow: XMediaAllow };
type FrozenArticleMediaEntry =
  | { kind: "attachment"; prepared: Record<string, string>; allow: XMediaAllow }
  | { kind: "receipt"; receipt: string; allow: XMediaAllow };
interface FrozenArticleMedia { cover?: FrozenArticleMediaEntry; inline: Record<string, FrozenArticleMediaEntry> }

const ALLOWED_CATEGORY: Readonly<Record<Exclude<XMediaAllow, "any">, { category: XMediaCategory; msg: string }>> = {
  image: { category: "tweet_image", msg: "a PNG, JPEG, or WebP image" },
  gif: { category: "tweet_gif", msg: "a GIF" },
  video: { category: "tweet_video", msg: "an MP4 or MOV video" },
};

const parseMediaEntry = (value: unknown, allow: XMediaAllow): ArticleMediaInput | undefined => {
  if (isValidXMediaReceipt(value)) return { kind: "receipt", receipt: value, allow };
  const ref = parseXMediaSource(value);
  return ref ? { kind: "attachment", ref, allow } : undefined;
};
const schemeToAllow = (scheme: XArticleMediaScheme | undefined): XMediaAllow =>
  scheme === "image" || scheme === "gif" || scheme === "video" ? scheme : "any";
const isImageEntry = (entry: FrozenArticleMediaEntry): boolean =>
  entry.kind === "attachment" ? xMediaSpec(entry.prepared.sourceMimeType ?? "video/mp4")?.kind === "image" : entry.allow === "image";

function parseMediaRecord(raw: unknown, fieldName: "images" | "media", allow: XMediaAllow): Record<string, ArticleMediaInput> | string {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return `${fieldName} must be an object mapping media keys to <messageId>/<attachmentId> or upload receipts`;
  }
  const parsed: Record<string, ArticleMediaInput> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!MEDIA_KEY.test(key)) return `invalid article media key "${key}"; use letters, digits, - or _`;
    const entry = parseMediaEntry(value, allow);
    if (!entry) return `${fieldName}.${key} must name a Channel attachment as <messageId>/<attachmentId> or an upload_media/upload_video receipt`;
    parsed[key] = entry;
  }
  return parsed;
}

function parseArticleJson(
  statement: ConnectorActionStatement,
): { title: string; markdown: string; cover?: ArticleMediaInput; inline: Record<string, ArticleMediaInput> } | string {
  const fields = parseXAccountJson(
    statement,
    MAX_ARTICLE_JSON_BYTES,
    ["title", "markdown", "coverImage", "coverMedia", "images", "media"],
    'supply a JSON object: {"title":"…","markdown":"…","coverImage":"optional <msg>/<att>",'
      + '"images":{"key":"<msg>/<att>"},"media":{"key":"<msg>/<att> or receipt"}}',
    "article JSON accepts only title, markdown, optional coverImage/coverMedia, optional images, and optional media",
    "article input is too large; keep markdown within 24,000 UTF-8 bytes",
  );
  if (typeof fields === "string") return fields;
  if (typeof fields.title !== "string" || !fields.title.trim() || fields.title.trim().length > 200) return "article title must be 1 to 200 characters";
  if (typeof fields.markdown !== "string" || !fields.markdown.trim() || utf8ByteLength(fields.markdown) > MAX_MARKDOWN_BYTES) {
    return "article markdown must be nonempty and at most 24,000 UTF-8 bytes";
  }
  if (Object.hasOwn(fields, "coverImage") && Object.hasOwn(fields, "coverMedia")) return "supply either coverImage or coverMedia, not both";
  const parseCover = (key: "coverImage" | "coverMedia", allow: XMediaAllow, hint: string) =>
    Object.hasOwn(fields, key) ? (parseMediaEntry(fields[key], allow) ?? hint) : undefined;
  const cover = parseCover("coverImage", "image", "coverImage must name a Channel image attachment as <messageId>/<attachmentId> or an upload_media receipt")
    ?? parseCover("coverMedia", "any", "coverMedia must name a Channel media attachment as <messageId>/<attachmentId> or an upload_media/upload_video receipt");
  if (typeof cover === "string") return cover;
  const images = Object.hasOwn(fields, "images") ? parseMediaRecord(fields.images, "images", "image") : {};
  if (typeof images === "string") return images;
  const media = Object.hasOwn(fields, "media") ? parseMediaRecord(fields.media, "media", "any") : {};
  if (typeof media === "string") return media;
  for (const key of Object.keys(media)) if (Object.hasOwn(images, key)) return `duplicate article media key "${key}" declared in both images and media`;
  if (Object.keys(images).length + Object.keys(media).length > MAX_ARTICLE_MEDIA) {
    return `X Article accepts at most ${MAX_ARTICLE_MEDIA} inline media items`;
  }
  const compiled = compileXArticleMarkdown({
    title: fields.title, markdown: fields.markdown, declaredImageKeys: Object.keys(images), declaredMediaKeys: Object.keys(media),
  });
  if (compiled.error) return compiled.error;
  const inline: Record<string, ArticleMediaInput> = { ...images };
  for (const [key, entry] of Object.entries(media)) inline[key] = { ...entry, allow: schemeToAllow(compiled.referencedMedia?.[key]) };
  return { title: fields.title.trim(), markdown: fields.markdown, ...(cover ? { cover } : {}), inline };
}

function mediaCapability(context: ConnectorActionContext): XMediaCapability {
  if (!context.xMedia) throw new ProviderRequestError(403, "Media uploads are unavailable in this Channel");
  return context.xMedia;
}

function responseField(payload: Record<string, unknown>, field: "id" | "post_id"): string {
  const data = payload.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new ProviderRequestError(502, "X did not return a valid Article response");
  const value = (data as Record<string, unknown>)[field];
  if (typeof value !== "string" || !ID.test(value)) throw new ProviderRequestError(502, `X did not return a valid Article ${field}`);
  return value;
}

function readFrozenMedia(input: Record<string, string>): FrozenArticleMedia {
  if (input.frozenMedia) return JSON.parse(input.frozenMedia) as FrozenArticleMedia;
  if (!input.frozenImages) return { inline: {} };
  const legacy = JSON.parse(input.frozenImages) as { cover?: Record<string, string>; inline?: Record<string, Record<string, string>> };
  const mapImg = (prepared: Record<string, string>): FrozenArticleMediaEntry => ({ kind: "attachment", prepared, allow: "image" });
  const inline = Object.fromEntries(Object.entries(legacy.inline ?? {}).map(([k, p]) => [k, mapImg(p)]));
  return { ...(legacy.cover ? { cover: mapImg(legacy.cover) } : {}), inline };
}

async function authorizeArticleWrite(context: ConnectorActionContext): Promise<void> {
  if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
  await context.authorizeWrite();
}

export function createXArticleActions(helpers: ArticleHelpers): Record<string, ConnectorAction> {
  const freezeEntry = async (context: ConnectorActionContext, account: XAccountView, entry: ArticleMediaInput): Promise<FrozenArticleMediaEntry> =>
    entry.kind === "receipt"
      ? { kind: "receipt", receipt: entry.receipt, allow: entry.allow }
      : { kind: "attachment", prepared: await mediaCapability(context).prepareUpload(account, entry.ref, { allow: entry.allow }), allow: entry.allow };

  async function prepareArticle(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>> {
    const prepared = await helpers.prepareAccount(context, input);
    if (input.draftId) return prepared;
    const account = await helpers.frozenAccount(context, prepared);
    const coverInput: ArticleMediaInput | undefined = input.coverMediaInput
      ? JSON.parse(input.coverMediaInput) as ArticleMediaInput
      : input.coverImageRef ? { kind: "attachment", ref: JSON.parse(input.coverImageRef) as XMediaSourceReference, allow: "image" } : undefined;
    const inlineInputs: Record<string, ArticleMediaInput> = input.mediaInputs
      ? JSON.parse(input.mediaInputs) as Record<string, ArticleMediaInput>
      : input.imageRefs
        ? Object.fromEntries(
          Object.entries(JSON.parse(input.imageRefs) as Record<string, XMediaSourceReference>)
            .map(([k, ref]) => [k, { kind: "attachment", ref, allow: "image" as const }]),
        )
        : {};
    const frozen: FrozenArticleMedia = { inline: {} };
    if (coverInput) frozen.cover = await freezeEntry(context, account, coverInput);
    for (const [key, entry] of Object.entries(inlineInputs)) frozen.inline[key] = await freezeEntry(context, account, entry);
    const entries = [...(frozen.cover ? [frozen.cover] : []), ...Object.values(frozen.inline)];
    const imageCount = entries.filter(isImageEntry).length;
    return {
      ...prepared,
      ...(entries.length ? { frozenMedia: JSON.stringify(frozen), mediaCount: String(entries.length) } : {}),
      ...(imageCount ? { imageCount: String(imageCount) } : {}),
    };
  }

  async function resolveArticleMedia(
    context: ConnectorActionContext, account: XAccountView, entry: FrozenArticleMediaEntry, label: string, startedAt: number,
  ): Promise<XArticleMediaItem> {
    const cap = mediaCapability(context);
    let mediaId: string, mediaCategory: XMediaCategory;
    if (entry.kind === "receipt") {
      if (cap.readyInfo) ({ mediaId, mediaCategory } = await cap.readyInfo(account, entry.receipt));
      else {
        mediaId = await cap.ready(account, entry.receipt);
        mediaCategory = entry.allow === "video" ? "tweet_video" : entry.allow === "gif" ? "tweet_gif" : "tweet_image";
      }
      if (!ID.test(mediaId)) throw new ProviderRequestError(502, `X did not confirm the uploaded media for Article ${label}`);
    } else {
      ({ mediaId, mediaCategory } = await uploadXMediaUntilReady({
        media: cap, account, preparedSource: entry.prepared, startedAt,
        timeoutMessage: `X did not finish processing Article ${label} in time; no draft was created`,
        failedMessage: `X could not process Article ${label}; no draft was created`,
        ...(helpers.pause ? { pause: helpers.pause } : {}),
      }));
    }
    if (entry.allow !== "any" && mediaCategory !== ALLOWED_CATEGORY[entry.allow].category) {
      throw new ProviderRequestError(400, `Article ${label} must be ${ALLOWED_CATEGORY[entry.allow].msg}`);
    }
    return { mediaId, mediaCategory };
  }

  async function createDraft(context: ConnectorActionContext, account: XAccountView, input: Record<string, string>) {
    const frozen = readFrozenMedia(input), startedAt = Date.now();
    const coverMedia = frozen.cover ? await resolveArticleMedia(context, account, frozen.cover, "cover media", startedAt) : undefined;
    const mediaItems: Record<string, XArticleMediaItem> = {};
    for (const [key, entry] of Object.entries(frozen.inline)) {
      mediaItems[key] = await resolveArticleMedia(context, account, entry, `media "${key}"`, startedAt);
    }
    const compiled = compileXArticleMarkdown({
      title: input.title ?? "", markdown: input.markdown ?? "", ...(coverMedia ? { coverMedia } : {}), mediaItems,
    });
    if (compiled.error || !compiled.payload) throw new ProviderRequestError(400, compiled.error ?? "Article markdown is invalid");
    await authorizeArticleWrite(context);
    const body = compiled.payload as unknown as Record<string, unknown>;
    return { id: responseField(await helpers.capability(context).request(account, "POST", "/2/articles/draft", body), "id"), title: compiled.payload.title };
  }

  async function publishDraft(context: ConnectorActionContext, account: XAccountView, draftId: string) {
    await authorizeArticleWrite(context);
    const postId = responseField(await helpers.capability(context).request(account, "POST", `/2/articles/${draftId}/publish`), "post_id");
    return { postId, url: `https://x.com/${account.username}/status/${postId}` };
  }

  function parseMarkdownStatement(statement: ConnectorActionStatement): Record<string, string> | string {
    if (!X_ACCOUNT_RE.test(statement.target)) return "name an explicit X account ID or @handle; there is no default account";
    const parsed = parseArticleJson(statement);
    return typeof parsed === "string" ? parsed : {
      account: statement.target, title: parsed.title, markdown: parsed.markdown,
      ...(parsed.cover ? { coverMediaInput: JSON.stringify(parsed.cover) } : {}),
      ...(Object.keys(parsed.inline).length ? { mediaInputs: JSON.stringify(parsed.inline) } : {}),
    };
  }

  const articleAction = (
    parse: ConnectorAction["parse"],
    run: (context: ConnectorActionContext, account: XAccountView, input: Record<string, string>) => ReturnType<ConnectorAction["execute"]>,
  ): ConnectorAction => ({
    effect: "write", requires: [], parse, prepare: prepareArticle,
    async execute(context, input) {
      if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
      return run(context, await helpers.frozenAccount(context, input), input);
    },
  });

  const asAccount = (account: XAccountView) => `as @${account.username} (X account ${account.id})`;
  const publishResult = async (context: ConnectorActionContext, account: XAccountView, draftId: string, label: string) => {
    const published = await publishDraft(context, account, draftId);
    return { summary: `Published ${label} ${asAccount(account)}: post ${published.postId}`, url: published.url };
  };

  return {
    draft_article: articleAction(parseMarkdownStatement, async (context, account, input) => {
      const draft = await createDraft(context, account, input);
      return {
        summary: `Created X Article draft ${draft.id} ("${draft.title}") ${asAccount(account)}. `
          + `Publish with @x:publish_article:${account.id}/${draft.id} or review it in X Articles drafts.`,
      };
    }),
    publish_article: articleAction(statement => {
      const draftMatch = statement.target.match(ACCOUNT_DRAFT);
      if (!draftMatch) return parseMarkdownStatement(statement);
      return statement.text.trim()
        ? "publishing an existing Article draft takes no extra text: @x:publish_article:<account>/<draftId>"
        : { account: draftMatch[1]!, draftId: draftMatch[2]! };
    }, async (context, account, input) => {
      if (input.draftId) {
        if (!ID.test(input.draftId)) throw new ProviderRequestError(400, "Name a valid X Article draft ID");
        return publishResult(context, account, input.draftId, `X Article draft ${input.draftId}`);
      }
      const draft = await createDraft(context, account, input);
      try {
        return await publishResult(context, account, draft.id, `X Article "${draft.title}" (draft ${draft.id})`);
      } catch (error) {
        const reason = error instanceof ProviderRequestError ? error.message : "publishing the created draft failed";
        throw new ProviderRequestError(
          error instanceof ProviderRequestError ? error.status : 502,
          `Created X Article draft ${draft.id}, but publishing failed (${reason}). Publish it later with @x:publish_article:${account.id}/${draft.id}.`,
        );
      }
    }),
  };
}
