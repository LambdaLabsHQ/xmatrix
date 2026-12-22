import * as mbt from "#mbt/connectors_and_product_core";
import { shieldJson, shieldText, unshieldValue } from "../../mbt-json";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionStatement } from "../provider";
import type { XAccountView } from "../x-accounts";
import { compileXArticleMarkdown, type XArticleMediaItem, type XArticleMediaScheme } from "../x-article";
import {
  uploadXMediaUntilReady,
  xMediaSpec,
  type XMediaAllow,
  type XMediaCapability,
  type XMediaCategory,
  type XMediaSourceReference,
} from "../x-media";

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

interface FrozenArticleMedia {
  cover?: FrozenArticleMediaEntry;
  inline: Record<string, FrozenArticleMediaEntry>;
}

const schemeToAllow = (scheme: XArticleMediaScheme | undefined): XMediaAllow =>
  scheme === "image" || scheme === "gif" || scheme === "video" ? scheme : "any";

const isImageEntry = (entry: FrozenArticleMediaEntry): boolean =>
  entry.kind === "attachment" ? xMediaSpec(entry.prepared.sourceMimeType ?? "video/mp4")?.kind === "image" : entry.allow === "image";

function mediaCapability(context: ConnectorActionContext): XMediaCapability {
  if (!context.xMedia) throw new ProviderRequestError(403, "Media uploads are unavailable in this Channel");
  return context.xMedia;
}

function responseField(payload: Record<string, unknown>, field: "id" | "post_id"): string {
  const res = JSON.parse(mbt.xArticleParseResponseFieldJson(shieldJson(payload).json, field)) as {
    ok: boolean; value?: string; status?: number; error?: string;
  };
  if (!res.ok || !res.value) throw new ProviderRequestError(res.status ?? 502, res.error ?? `X did not return a valid Article ${field}`);
  return res.value;
}

function parseArticleStatement(action: "draft_article" | "publish_article", statement: ConnectorActionStatement): Record<string, string> | string {
  const sT = shieldText(statement.target), sX = shieldText(statement.text);
  const parsed = unshieldValue(JSON.parse(mbt.xArticleParseStatementJson(action, sT.text, sX.text)) as {
    ok: boolean; error?: string; mode?: string; account?: string; draftId?: string; rawTitle?: string;
    title?: string; markdown?: string; cover?: ArticleMediaInput;
    images?: Record<string, ArticleMediaInput>; media?: Record<string, ArticleMediaInput>;
  }, sT.shielded || sX.shielded);
  if (!parsed.ok) return parsed.error!;
  if (parsed.mode === "existing_draft") return { account: parsed.account!, draftId: parsed.draftId! };
  const images = parsed.images ?? {}, media = parsed.media ?? {};
  const compiled = compileXArticleMarkdown({
    title: parsed.rawTitle!, markdown: parsed.markdown!,
    declaredImageKeys: Object.keys(images), declaredMediaKeys: Object.keys(media),
  });
  if (compiled.error) return compiled.error;
  const inline: Record<string, ArticleMediaInput> = { ...images };
  for (const [key, entry] of Object.entries(media)) {
    inline[key] = { ...entry, allow: schemeToAllow(compiled.referencedMedia?.[key]) };
  }
  return {
    account: parsed.account!, title: parsed.title!, markdown: parsed.markdown!,
    ...(parsed.cover ? { coverMediaInput: JSON.stringify(parsed.cover) } : {}),
    ...(Object.keys(inline).length ? { mediaInputs: JSON.stringify(inline) } : {}),
  };
}

export function createXArticleActions(helpers: ArticleHelpers): Record<string, ConnectorAction> {
  async function freezeEntry(context: ConnectorActionContext, account: XAccountView, entry: ArticleMediaInput): Promise<FrozenArticleMediaEntry> {
    if (entry.kind === "receipt") return { kind: "receipt", receipt: entry.receipt, allow: entry.allow };
    return { kind: "attachment", prepared: await mediaCapability(context).prepareUpload(account, entry.ref, { allow: entry.allow }), allow: entry.allow };
  }

  async function prepareArticle(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>> {
    const prepared = await helpers.prepareAccount(context, input);
    if (input.draftId) return prepared;
    const account = await helpers.frozenAccount(context, prepared);
    const coverInput: ArticleMediaInput | undefined = input.coverMediaInput
      ? JSON.parse(input.coverMediaInput) as ArticleMediaInput
      : input.coverImageRef ? { kind: "attachment", ref: JSON.parse(input.coverImageRef) as XMediaSourceReference, allow: "image" } : undefined;
    const inlineInputs: Record<string, ArticleMediaInput> = input.mediaInputs
      ? JSON.parse(input.mediaInputs) as Record<string, ArticleMediaInput>
      : input.imageRefs ? Object.fromEntries(Object.entries(JSON.parse(input.imageRefs) as Record<string, XMediaSourceReference>)
        .map(([key, ref]) => [key, { kind: "attachment", ref, allow: "image" as const }])) : {};
    const frozen: FrozenArticleMedia = { inline: {} };
    if (coverInput) frozen.cover = await freezeEntry(context, account, coverInput);
    for (const [key, entry] of Object.entries(inlineInputs)) frozen.inline[key] = await freezeEntry(context, account, entry);
    const entries = [...(frozen.cover ? [frozen.cover] : []), ...Object.values(frozen.inline)];
    const mediaCount = entries.length, imageCount = entries.filter(isImageEntry).length;
    return {
      ...prepared,
      ...(mediaCount ? { frozenMedia: JSON.stringify(frozen), mediaCount: String(mediaCount) } : {}),
      ...(imageCount ? { imageCount: String(imageCount) } : {}),
    };
  }

  async function resolveArticleMedia(
    context: ConnectorActionContext, account: XAccountView, entry: FrozenArticleMediaEntry, label: string, startedAt: number,
  ): Promise<XArticleMediaItem> {
    const cap = mediaCapability(context);
    let mediaId: string, mediaCategory: XMediaCategory;
    if (entry.kind === "receipt") {
      if (cap.readyInfo) {
        ({ mediaId, mediaCategory } = await cap.readyInfo(account, entry.receipt));
      } else {
        mediaId = await cap.ready(account, entry.receipt);
        mediaCategory = entry.allow === "video" ? "tweet_video" : entry.allow === "gif" ? "tweet_gif" : "tweet_image";
      }
      if (!mbt.xArticleIsValidId19(mediaId)) throw new ProviderRequestError(502, `X did not confirm the uploaded media for Article ${label}`);
    } else {
      ({ mediaId, mediaCategory } = await uploadXMediaUntilReady({
        media: cap, account, preparedSource: entry.prepared, startedAt,
        timeoutMessage: `X did not finish processing Article ${label} in time; no draft was created`,
        failedMessage: `X could not process Article ${label}; no draft was created`,
        ...(helpers.pause ? { pause: helpers.pause } : {}),
      }));
    }
    const err = mbt.xArticleValidateCategoryForAllow(mediaCategory, entry.allow, label);
    if (err) throw new ProviderRequestError(400, err);
    return { mediaId, mediaCategory };
  }

  async function createDraft(context: ConnectorActionContext, account: XAccountView, input: Record<string, string>): Promise<{ id: string; title: string }> {
    const frozen = JSON.parse(mbt.xArticleReadFrozenMediaJson(
      Boolean(input.frozenMedia), input.frozenMedia ?? "", Boolean(input.frozenImages), input.frozenImages ?? "",
    )) as FrozenArticleMedia;
    const startedAt = Date.now();
    const coverMedia = frozen.cover ? await resolveArticleMedia(context, account, frozen.cover, "cover media", startedAt) : undefined;
    const mediaItems: Record<string, XArticleMediaItem> = {};
    for (const [key, entry] of Object.entries(frozen.inline)) {
      mediaItems[key] = await resolveArticleMedia(context, account, entry, `media "${key}"`, startedAt);
    }
    const compiled = compileXArticleMarkdown({ title: input.title ?? "", markdown: input.markdown ?? "", ...(coverMedia ? { coverMedia } : {}), mediaItems });
    if (compiled.error || !compiled.payload) throw new ProviderRequestError(400, compiled.error ?? "Article markdown is invalid");
    if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
    await context.authorizeWrite();
    const response = await helpers.capability(context).request(account, "POST", "/2/articles/draft", compiled.payload as unknown as Record<string, unknown>);
    return { id: responseField(response, "id"), title: compiled.payload.title };
  }

  async function publishDraft(context: ConnectorActionContext, account: XAccountView, draftId: string): Promise<{ postId: string; url: string }> {
    if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
    await context.authorizeWrite();
    const postId = responseField(await helpers.capability(context).request(account, "POST", `/2/articles/${draftId}/publish`), "post_id");
    return { postId, url: `https://x.com/${account.username}/status/${postId}` };
  }

  async function requireArticleAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccountView> {
    if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
    return helpers.frozenAccount(context, input);
  }

  return {
    draft_article: {
      effect: "write", requires: [], parse: s => parseArticleStatement("draft_article", s), prepare: prepareArticle,
      async execute(context, input) {
        const account = await requireArticleAccount(context, input);
        const draft = await createDraft(context, account, input);
        return { summary: `Created X Article draft ${draft.id} ("${draft.title}") as @${account.username} (X account ${account.id}). Publish with @x:publish_article:${account.id}/${draft.id} or review it in X Articles drafts.` };
      },
    },
    publish_article: {
      effect: "write", requires: [], parse: s => parseArticleStatement("publish_article", s), prepare: prepareArticle,
      async execute(context, input) {
        const account = await requireArticleAccount(context, input);
        if (input.draftId) {
          if (!mbt.xArticleIsValidId19(input.draftId)) throw new ProviderRequestError(400, "Name a valid X Article draft ID");
          const published = await publishDraft(context, account, input.draftId);
          return { summary: `Published X Article draft ${input.draftId} as @${account.username} (X account ${account.id}): post ${published.postId}`, url: published.url };
        }
        const draft = await createDraft(context, account, input);
        try {
          const published = await publishDraft(context, account, draft.id);
          return { summary: `Published X Article "${draft.title}" (draft ${draft.id}) as @${account.username} (X account ${account.id}): post ${published.postId}`, url: published.url };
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
