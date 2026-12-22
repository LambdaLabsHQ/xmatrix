import {
  x_media_format_publish_summary,
  x_media_format_status_summary,
  x_media_format_thread_partial_error,
  x_media_format_thread_summary,
  x_media_format_upload_summary,
  x_media_parse_action,
} from "#mbt/connectors_core";
import { shieldJson, unshieldValue } from "../../mbt-json";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext } from "../provider";
import type { XAccountView } from "../x-accounts";
import {
  isValidXMediaReceipt,
  uploadXMediaUntilReady,
  validateXMediaCombination,
  xMediaSpec,
  type XMediaCategory,
  type XMediaCapability,
  type XMediaSourceReference,
} from "../x-media";

const ID = /^[0-9]{1,20}$/u;
const MAX_THREAD_POSTS = 10;

type AccountInput = (context: ConnectorActionContext, input: Record<string, string>) => Promise<XAccountView>;
interface AccountHelpers {
  prepareAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>>;
  frozenAccount: AccountInput;
  postText(value: unknown): value is string;
  publish(
    context: ConnectorActionContext,
    account: XAccountView,
    post: { text: string; mediaId?: string; mediaIds?: readonly string[]; replyToPostId?: string },
  ): Promise<{ id: string; url: string }>;
  pause?(milliseconds: number): Promise<void>;
}

interface FrozenThreadPost { text: string; media: Record<string, string>[] }

function media(context: ConnectorActionContext): XMediaCapability {
  if (!context.xMedia) throw new ProviderRequestError(403, "Video uploads are unavailable in this Channel");
  return context.xMedia;
}

function categoryOfPrepared(prepared: Record<string, string>): XMediaCategory {
  return xMediaSpec(prepared.sourceMimeType ?? "video/mp4")?.category ?? "tweet_video";
}

export function createXMediaActions(helpers: AccountHelpers): Record<string, ConnectorAction> {
  async function requireWriteAccount(context: ConnectorActionContext, input: Record<string, string>, validateReply = false): Promise<XAccountView> {
    if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
    if (validateReply && input.replyTo !== undefined && !ID.test(input.replyTo)) throw new ProviderRequestError(400, "replyTo must be a valid X post ID");
    return helpers.frozenAccount(context, input);
  }

  async function prepareAccountAndFreeze(context: ConnectorActionContext, input: Record<string, string>) {
    const prepared = await helpers.prepareAccount(context, input);
    return { prepared, account: await helpers.frozenAccount(context, prepared) };
  }

  async function prepareSingleSource(context: ConnectorActionContext, input: Record<string, string>, allow: "video" | "any") {
    const { prepared, account } = await prepareAccountAndFreeze(context, input);
    const source = await media(context).prepareUpload(account, { messageId: input.messageId!, attachmentId: input.attachmentId! }, { allow });
    return { ...prepared, ...source };
  }

  async function uploadUntilReady(context: ConnectorActionContext, account: XAccountView, preparedSource: Record<string, string>, startedAt: number) {
    const ready = await uploadXMediaUntilReady({
      media: media(context), account, preparedSource, startedAt,
      ...(helpers.pause ? { pause: helpers.pause } : {}),
    });
    return { mediaId: ready.mediaId, category: ready.mediaCategory };
  }

  async function prepareMediaGroup(context: ConnectorActionContext, account: XAccountView, refs: readonly XMediaSourceReference[], prefix?: string) {
    const items: Record<string, string>[] = [];
    for (const ref of refs) items.push(await media(context).prepareUpload(account, ref, { allow: "any" }));
    if (items.length) {
      const error = validateXMediaCombination(items.map(categoryOfPrepared));
      if (error) throw new ProviderRequestError(400, prefix ? `${prefix}: ${error}` : error);
    }
    return items;
  }

  async function uploadMediaGroup(context: ConnectorActionContext, account: XAccountView, items: readonly Record<string, string>[], startedAt: number, prefix?: string) {
    if (!items.length) return [];
    const preError = validateXMediaCombination(items.map(categoryOfPrepared));
    if (preError) throw new ProviderRequestError(400, prefix ? `${prefix}: ${preError}` : preError);
    const uploaded: { mediaId: string; category: XMediaCategory }[] = [];
    for (const item of items) uploaded.push(await uploadUntilReady(context, account, item, startedAt));
    const postError = validateXMediaCombination(uploaded.map(u => u.category));
    if (postError) throw new ProviderRequestError(400, prefix ? `${prefix}: ${postError}` : postError);
    return uploaded.map(u => u.mediaId);
  }

  function uploadAction(allow: "video" | "any", actionName: "upload_video" | "upload_media", fallbackName: string, receiptLabel: string): ConnectorAction {
    return {
      effect: "write", requires: [],
      parse(statement) {
        const res = x_media_parse_action(actionName, statement.target, statement.text);
        return res.ok ? JSON.parse(res.payload_json) as Record<string, string> : res.error;
      },
      prepare: (context, input) => prepareSingleSource(context, input, allow),
      async execute(context, input) {
        const account = await requireWriteAccount(context, input);
        const result = await media(context).upload(account, input);
        const { json, shielded } = shieldJson({
          kind: allow === "video" ? "video" : (result.kind ?? "media"),
          username: account.username, accountId: account.id, mediaId: result.mediaId, state: result.state,
          checkAfterSeconds: result.checkAfterSeconds ?? 0, messageId: input.messageId, attachmentId: input.attachmentId,
          sourceSize: input.sourceSize, sourceHash: input.sourceHash, sourceName: input.sourceName ?? fallbackName,
          receiptLabel, receipt: result.receipt,
        });
        return { summary: unshieldValue(x_media_format_upload_summary(json), shielded) };
      },
    };
  }

  function parsePublishWithMedia(action: "publish_video" | "publish_media", statement: { target: string; text: string }) {
    const res = x_media_parse_action(action, statement.target, statement.text);
    if (!res.ok) return res.error;
    const { textRaw, ...rest } = JSON.parse(res.payload_json) as { textRaw?: unknown } & Record<string, string>;
    if (!helpers.postText(textRaw)) return "write a nonempty post within X's character limit";
    return { ...rest, text: textRaw };
  }

  return {
    upload_video: uploadAction("video", "upload_video", "video.mp4", "Video receipt"),
    upload_media: uploadAction("any", "upload_media", "media", "Media receipt"),
    publish_video: {
      effect: "write", requires: [],
      parse: statement => parsePublishWithMedia("publish_video", statement),
      prepare: (context, input) => prepareSingleSource(context, input, "video"),
      async execute(context, input) {
        if (!helpers.postText(input.text)) throw new ProviderRequestError(400, "X post input is invalid");
        const account = await requireWriteAccount(context, input, true);
        const uploaded = await uploadUntilReady(context, account, input, Date.now());
        const post = await helpers.publish(context, account, { text: input.text, mediaId: uploaded.mediaId, ...(input.replyTo ? { replyToPostId: input.replyTo } : {}) });
        const summary = x_media_format_publish_summary(shieldJson({
          mode: "video", username: account.username, accountId: account.id, postId: post.id,
          messageId: input.messageId, attachmentId: input.attachmentId, sourceSize: input.sourceSize, sourceHash: input.sourceHash,
        }).json);
        return { summary, url: post.url };
      },
    },
    publish_media: {
      effect: "write", requires: [],
      parse: statement => parsePublishWithMedia("publish_media", statement),
      async prepare(context, input) {
        const { prepared, account } = await prepareAccountAndFreeze(context, input);
        const items = await prepareMediaGroup(context, account, JSON.parse(input.mediaRefs!) as XMediaSourceReference[]);
        return { ...prepared, mediaItems: JSON.stringify(items), mediaCount: String(items.length), mediaNames: items.map(item => item.sourceName).join(", ") };
      },
      async execute(context, input) {
        if (!helpers.postText(input.text)) throw new ProviderRequestError(400, "X post input is invalid");
        const account = await requireWriteAccount(context, input, true);
        const items = input.mediaItems ? JSON.parse(input.mediaItems) as Record<string, string>[] : [];
        if (!items.length) throw new ProviderRequestError(400, "attach at least one media item");
        const mediaIds = await uploadMediaGroup(context, account, items, Date.now());
        const post = await helpers.publish(context, account, { text: input.text, mediaIds, ...(input.replyTo ? { replyToPostId: input.replyTo } : {}) });
        return {
          summary: x_media_format_publish_summary(shieldJson({ mode: "media", username: account.username, accountId: account.id, postId: post.id, items }).json),
          url: post.url,
        };
      },
    },
    thread: {
      effect: "write", requires: [],
      parse(statement) {
        const res = x_media_parse_action("thread", statement.target, statement.text);
        if (!res.ok) return res.error;
        const parsed = JSON.parse(res.payload_json) as { account: string; postCount: string; replyTo?: string; posts: Array<{ text?: unknown; media: XMediaSourceReference[] }> };
        for (let i = 0; i < parsed.posts.length; i++) {
          if (!helpers.postText(parsed.posts[i]!.text)) return `thread post #${i + 1} must be nonempty and within X's character limit`;
        }
        return {
          ...(parsed.replyTo ? { replyTo: parsed.replyTo } : {}),
          postCount: parsed.postCount,
          threadInput: JSON.stringify(parsed.posts),
          account: parsed.account,
        };
      },
      async prepare(context, input) {
        const { prepared, account } = await prepareAccountAndFreeze(context, input);
        const parsedPosts = JSON.parse(input.threadInput!) as { text: string; media: XMediaSourceReference[] }[];
        const frozenPosts: FrozenThreadPost[] = [];
        let mediaCount = 0;
        for (let i = 0; i < parsedPosts.length; i++) {
          const post = parsedPosts[i]!;
          const frozenMedia = await prepareMediaGroup(context, account, post.media, `Thread post #${i + 1}`);
          mediaCount += frozenMedia.length;
          frozenPosts.push({ text: post.text, media: frozenMedia });
        }
        return { ...prepared, threadPosts: JSON.stringify(frozenPosts), postCount: String(frozenPosts.length), ...(mediaCount ? { mediaCount: String(mediaCount) } : {}) };
      },
      async execute(context, input) {
        const account = await requireWriteAccount(context, input, true);
        const posts = input.threadPosts ? JSON.parse(input.threadPosts) as FrozenThreadPost[] : [];
        if (posts.length < 2 || posts.length > MAX_THREAD_POSTS) throw new ProviderRequestError(409, "The approved thread payload is incomplete; request a new approval");
        const startedAt = Date.now();
        const uploadedMediaIds: string[][] = [];
        for (let i = 0; i < posts.length; i++) {
          if (!helpers.postText(posts[i]!.text)) throw new ProviderRequestError(400, `Thread post #${i + 1} text is invalid`);
          uploadedMediaIds.push(await uploadMediaGroup(context, account, posts[i]!.media, startedAt, `Thread post #${i + 1}`));
        }
        const published: { id: string; url: string }[] = [];
        let previousId = input.replyTo;
        for (let i = 0; i < posts.length; i++) {
          try {
            const ids = uploadedMediaIds[i]!;
            const created = await helpers.publish(context, account, {
              text: posts[i]!.text, ...(ids.length ? { mediaIds: ids } : {}), ...(previousId ? { replyToPostId: previousId } : {}),
            });
            published.push(created);
            previousId = created.id;
          } catch (error) {
            if (!published.length) throw error;
            const reason = error instanceof ProviderRequestError ? error.message : "posting failed";
            throw new ProviderRequestError(
              error instanceof ProviderRequestError ? error.status : 502,
              x_media_format_thread_partial_error(shieldJson({ failedIndex: i, reason, published }).json),
            );
          }
        }
        return {
          summary: x_media_format_thread_summary(shieldJson({ username: account.username, accountId: account.id, published }).json),
          url: published[0]!.url,
        };
      },
    },
    media_status: {
      effect: "read", requires: [], prepare: helpers.prepareAccount,
      parse(statement) {
        const res = x_media_parse_action("media_status", statement.target, statement.text);
        if (!res.ok) return res.error;
        const parsed = JSON.parse(res.payload_json) as { account: string; receipt: string };
        return isValidXMediaReceipt(parsed.receipt)
          ? parsed
          : "select an explicit account and its upload_media or upload_video receipt: @x:media_status:<account ID or @handle> <receipt>";
      },
      async execute(context, input) {
        const account = await helpers.frozenAccount(context, input);
        const result = await media(context).status(account, input.receipt!);
        return { summary: x_media_format_status_summary(account.username, account.id, result.mediaId, result.state, result.checkAfterSeconds ?? 0) };
      },
    },
  };
}
