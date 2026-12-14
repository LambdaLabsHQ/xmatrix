import { utf8ByteLength } from "@xmatrix/protocol";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext } from "../provider";
import type { XAccountView } from "../x-accounts";
import {
  validateXMediaCombination,
  xMediaSpec,
  type XMediaCategory,
  type XMediaCapability,
  type XMediaSourceReference,
} from "../x-media";
import { quoteRetrievedText } from "./common";

const ACCOUNT = /^(?:[0-9]{1,20}|@[A-Za-z0-9_]{1,15})$/u;
const ID = /^[0-9]{1,20}$/u;
const SOURCE = /^([A-Za-z0-9_.:-]{1,200})\/([A-Za-z0-9_.:-]{1,200})$/u;

/** How long one publish may take from its first provider call: under the durable executor's recovery window. */
const PUBLISH_MS = 140_000;
const MAX_THREAD_POSTS = 10;
const MAX_THREAD_ATTACHMENTS = 12;

type AccountInput = (context: ConnectorActionContext, input: Record<string, string>) => Promise<XAccountView>;
interface AccountHelpers {
  prepareAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>>;
  frozenAccount: AccountInput;
  /** Whether a text is a post X accepts. */
  postText(value: unknown): value is string;
  /** Publishes one post as the account, with uploaded media and/or reply target when given. Never retried. */
  publish(
    context: ConnectorActionContext,
    account: XAccountView,
    post: { text: string; mediaId?: string; mediaIds?: readonly string[]; replyToPostId?: string },
  ): Promise<{ id: string; url: string }>;
  /** Waits between two reads of a media's processing state. */
  pause?(milliseconds: number): Promise<void>;
}

interface FrozenThreadPost {
  text: string;
  media: Record<string, string>[];
}

function parseSource(value: unknown): XMediaSourceReference | null {
  if (typeof value !== "string") return null;
  const match = value.match(SOURCE);
  return match ? { messageId: match[1]!, attachmentId: match[2]! } : null;
}

function parseMediaList(value: unknown): XMediaSourceReference[] | string {
  const raw = typeof value === "string" ? [value] : value;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 4) {
    return "media must list 1 to 4 Channel attachments as <messageId>/<attachmentId>";
  }
  const refs: XMediaSourceReference[] = [];
  for (const item of raw) {
    const parsed = parseSource(item);
    if (!parsed) return "every media entry must name a Channel attachment as <messageId>/<attachmentId>";
    refs.push(parsed);
  }
  return refs;
}

function parseOptionalReplyTo(fields: Record<string, unknown>): string | undefined | null {
  if (!Object.hasOwn(fields, "replyTo")) return undefined;
  if (typeof fields.replyTo !== "string" || !ID.test(fields.replyTo)) return null;
  return fields.replyTo;
}

/** The text of `publish_video`: the exact post, MP4 attachment in this Channel, and optional replyTo. */
function publishVideoInput(text: string): { text: unknown; video: XMediaSourceReference | null; replyTo?: string | null } | undefined {
  let body: unknown;
  try { body = JSON.parse(text); } catch { return undefined; }
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).some(key => !["text", "video", "replyTo"].includes(key))) return undefined;
  const fields = body as Record<string, unknown>;
  return { text: fields.text, video: parseSource(fields.video), replyTo: parseOptionalReplyTo(fields) };
}

function media(context: ConnectorActionContext): XMediaCapability {
  if (!context.xMedia) throw new ProviderRequestError(403, "Video uploads are unavailable in this Channel");
  return context.xMedia;
}

function categoryOfPrepared(prepared: Record<string, string>): XMediaCategory {
  return xMediaSpec(prepared.sourceMimeType ?? "video/mp4")?.category ?? "tweet_video";
}

function parseAccountJson(
  statement: { target: string; text: string },
  maxBytes: number,
  allowedKeys: readonly string[],
  usage: string,
  keysError: string,
): Record<string, unknown> | string {
  if (!ACCOUNT.test(statement.target)) return "name an explicit X account ID or @handle; there is no default account";
  if (utf8ByteLength(statement.text) > maxBytes) return `input is too large; keep JSON within ${maxBytes} UTF-8 bytes`;
  let body: unknown;
  try { body = JSON.parse(statement.text); } catch { return usage; }
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).some(key => !allowedKeys.includes(key))) {
    return keysError;
  }
  return body as Record<string, unknown>;
}

/** Reuse the X adapter's one account selector and approval binding for all media and thread operations. */
export function createXMediaActions(helpers: AccountHelpers): Record<string, ConnectorAction> {
  async function requireWriteAccount(context: ConnectorActionContext, input: Record<string, string>, validateReply = false): Promise<XAccountView> {
    if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
    if (validateReply && input.replyTo !== undefined && !ID.test(input.replyTo)) {
      throw new ProviderRequestError(400, "replyTo must be a valid X post ID");
    }
    return helpers.frozenAccount(context, input);
  }

  async function prepareMediaGroup(
    context: ConnectorActionContext,
    account: XAccountView,
    refs: readonly XMediaSourceReference[],
    prefix?: string,
  ): Promise<Record<string, string>[]> {
    const items: Record<string, string>[] = [];
    for (const ref of refs) {
      items.push(await media(context).prepareUpload(account, ref, { allow: "any" }));
    }
    if (items.length) {
      const error = validateXMediaCombination(items.map(categoryOfPrepared));
      if (error) throw new ProviderRequestError(400, prefix ? `${prefix}: ${error}` : error);
    }
    return items;
  }

  async function uploadMediaGroup(
    context: ConnectorActionContext,
    account: XAccountView,
    items: readonly Record<string, string>[],
    startedAt: number,
    prefix?: string,
  ): Promise<string[]> {
    if (!items.length) return [];
    const preError = validateXMediaCombination(items.map(categoryOfPrepared));
    if (preError) throw new ProviderRequestError(400, prefix ? `${prefix}: ${preError}` : preError);
    const uploaded: { mediaId: string; category: XMediaCategory }[] = [];
    for (const item of items) {
      uploaded.push(await uploadUntilReady(context, account, item, startedAt));
    }
    const postError = validateXMediaCombination(uploaded.map(u => u.category));
    if (postError) throw new ProviderRequestError(400, prefix ? `${prefix}: ${postError}` : postError);
    return uploaded.map(u => u.mediaId);
  }

  async function prepareAccountAndFreeze(context: ConnectorActionContext, input: Record<string, string>) {
    const prepared = await helpers.prepareAccount(context, input);
    const account = await helpers.frozenAccount(context, prepared);
    return { prepared, account };
  }

  async function prepareSingleSource(
    context: ConnectorActionContext,
    input: Record<string, string>,
    allow: "video" | "any",
  ): Promise<Record<string, string>> {
    const { prepared, account } = await prepareAccountAndFreeze(context, input);
    const source = await media(context).prepareUpload(account, { messageId: input.messageId!, attachmentId: input.attachmentId! }, { allow });
    return { ...prepared, ...source };
  }

  async function uploadUntilReady(
    context: ConnectorActionContext,
    account: XAccountView,
    preparedSource: Record<string, string>,
    startedAt: number,
  ): Promise<{ mediaId: string; category: XMediaCategory }> {
    const uploaded = await media(context).upload(account, preparedSource);
    let state = uploaded.state, after = uploaded.checkAfterSeconds;
    while (state !== "succeeded") {
      const wait = Math.min(Math.max(after ?? 1, 1), 10) * 1_000;
      if (Date.now() + wait - startedAt >= PUBLISH_MS) {
        throw new ProviderRequestError(504, "X did not finish processing the media in time; nothing was posted");
      }
      await (helpers.pause ?? (milliseconds => new Promise<void>(resolve => { setTimeout(resolve, milliseconds); })))(wait);
      const status = await media(context).status(account, uploaded.receipt);
      if (status.state === "failed") throw new ProviderRequestError(422, "X could not process this media; nothing was posted");
      state = status.state; after = status.checkAfterSeconds;
    }
    return { mediaId: uploaded.mediaId, category: uploaded.mediaCategory ?? categoryOfPrepared(preparedSource) };
  }

  function uploadAction(allow: "video" | "any", actionName: "upload_video" | "upload_media", desc: string, fallbackName: string, receiptLabel: string): ConnectorAction {
    return {
      effect: "write", requires: [],
      parse(statement) {
        const source = parseSource(statement.text.trim());
        return ACCOUNT.test(statement.target) && source
          ? { account: statement.target, ...source }
          : `select an explicit account and ${desc} in this Channel: @x:${actionName}:<account ID or @handle> <messageId>/<attachmentId>`;
      },
      prepare: (context, input) => prepareSingleSource(context, input, allow),
      async execute(context, input) {
        const account = await requireWriteAccount(context, input);
        const result = await media(context).upload(account, input);
        const kind = allow === "video" ? "video" : (result.kind ?? "media");
        const source = quoteRetrievedText(input.sourceName ?? fallbackName, 255);
        return {
          summary: `Uploaded ${kind} as @${account.username} (X account ${account.id}); media ${result.mediaId}; processing ${result.state}.` +
            `${result.checkAfterSeconds ? ` Check media_status after ${result.checkAfterSeconds} seconds.` : ""}\n` +
            `Approved source: ${input.messageId}/${input.attachmentId}; ${input.sourceSize} bytes; SHA-256 ${input.sourceHash}.\n` +
            `Filename:\n${source}\n${receiptLabel} (valid for this account and Channel only):\n${result.receipt}`,
        };
      },
    };
  }

  return {
    upload_video: uploadAction("video", "upload_video", "an MP4 attachment", "video.mp4", "Video receipt"),
    upload_media: uploadAction("any", "upload_media", "an image/GIF/MP4 attachment", "media", "Media receipt"),
    /*
     * Upload and post in one approved action, for a post that goes out later than it is approved: an upload
     * receipt lives an hour at most, so the video is uploaded when the post is published, from the exact
     * attachment that was approved. Nothing is posted unless X finished processing that upload.
     */
    publish_video: {
      effect: "write", requires: [],
      parse(statement) {
        const input = utf8ByteLength(statement.text) <= 30_000 ? publishVideoInput(statement.text) : undefined;
        if (!ACCOUNT.test(statement.target) || !input?.video || input.replyTo === null) {
          return 'select an explicit account, the post text and an MP4 attachment in this Channel: @x:publish_video:<account ID or @handle> {"text":"…","video":"<messageId>/<attachmentId>"}';
        }
        if (!helpers.postText(input.text)) return "write a nonempty post within X's character limit";
        return {
          account: statement.target,
          text: input.text,
          ...input.video,
          ...(input.replyTo ? { replyTo: input.replyTo } : {}),
        };
      },
      prepare: (context, input) => prepareSingleSource(context, input, "video"),
      async execute(context, input) {
        if (!helpers.postText(input.text)) throw new ProviderRequestError(400, "X post input is invalid");
        const account = await requireWriteAccount(context, input, true);
        const startedAt = Date.now();
        const uploaded = await uploadUntilReady(context, account, input, startedAt);
        const post = await helpers.publish(context, account, {
          text: input.text,
          mediaId: uploaded.mediaId,
          ...(input.replyTo ? { replyToPostId: input.replyTo } : {}),
        });
        return {
          summary: `Posted with video as @${account.username} (X account ${account.id}): ${post.id}\n` +
            `Approved source: ${input.messageId}/${input.attachmentId}; ${input.sourceSize} bytes; SHA-256 ${input.sourceHash}.`,
          url: post.url,
        };
      },
    },
    publish_media: {
      effect: "write", requires: [],
      parse(statement) {
        const fields = parseAccountJson(
          statement, 30_000, ["text", "media", "replyTo"],
          'supply JSON: @x:publish_media:<account> {"text":"…","media":["<messageId>/<attachmentId>"]}',
          "publish_media accepts only text, media (1–4 attachments), and optional replyTo",
        );
        if (typeof fields === "string") return fields;
        const replyTo = parseOptionalReplyTo(fields);
        if (replyTo === null) return "replyTo must be a numeric X post ID";
        if (!helpers.postText(fields.text)) return "write a nonempty post within X's character limit";
        const mediaRefs = parseMediaList(fields.media);
        if (typeof mediaRefs === "string") return mediaRefs;
        return {
          account: statement.target,
          text: fields.text,
          mediaRefs: JSON.stringify(mediaRefs),
          ...(replyTo ? { replyTo } : {}),
        };
      },
      async prepare(context, input) {
        const { prepared, account } = await prepareAccountAndFreeze(context, input);
        const items = await prepareMediaGroup(context, account, JSON.parse(input.mediaRefs!) as XMediaSourceReference[]);
        return {
          ...prepared,
          mediaItems: JSON.stringify(items),
          mediaCount: String(items.length),
          mediaNames: items.map(item => item.sourceName).join(", "),
        };
      },
      async execute(context, input) {
        if (!helpers.postText(input.text)) throw new ProviderRequestError(400, "X post input is invalid");
        const account = await requireWriteAccount(context, input, true);
        const items = input.mediaItems ? JSON.parse(input.mediaItems) as Record<string, string>[] : [];
        if (!items.length) throw new ProviderRequestError(400, "attach at least one media item");
        const mediaIds = await uploadMediaGroup(context, account, items, Date.now());
        const post = await helpers.publish(context, account, {
          text: input.text,
          mediaIds,
          ...(input.replyTo ? { replyToPostId: input.replyTo } : {}),
        });
        const sources = items.map(item => `${item.messageId}/${item.attachmentId} (${item.sourceSize} bytes, SHA-256 ${item.sourceHash})`).join("; ");
        return {
          summary: `Posted with ${items.length} media attachment${items.length === 1 ? "" : "s"} as @${account.username} (X account ${account.id}): ${post.id}\n` +
            `Approved sources: ${sources}.`,
          url: post.url,
        };
      },
    },
    thread: {
      effect: "write", requires: [],
      parse(statement) {
        const fields = parseAccountJson(
          statement, 28_000, ["posts", "replyTo"],
          'supply JSON: @x:thread:<account> {"posts":[{"text":"…","media":["optional <msg>/<att>"]},{"text":"…"}]}',
          "thread accepts only posts (2–10 items) and optional replyTo",
        );
        if (typeof fields === "string") return fields;
        const replyTo = parseOptionalReplyTo(fields);
        if (replyTo === null) return "replyTo must be a numeric X post ID";
        if (!Array.isArray(fields.posts) || fields.posts.length < 2 || fields.posts.length > MAX_THREAD_POSTS) {
          return `thread requires 2 to ${MAX_THREAD_POSTS} posts`;
        }
        const parsedPosts: { text: string; media: XMediaSourceReference[] }[] = [];
        let totalMedia = 0;
        for (let index = 0; index < fields.posts.length; index++) {
          const item = fields.posts[index];
          if (!item || typeof item !== "object" || Array.isArray(item) ||
              Object.keys(item).some(key => !["text", "media"].includes(key))) {
            return `thread post #${index + 1} accepts only text and optional media`;
          }
          const postFields = item as Record<string, unknown>;
          if (!helpers.postText(postFields.text)) {
            return `thread post #${index + 1} must be nonempty and within X's character limit`;
          }
          let mediaRefs: XMediaSourceReference[] = [];
          if (Object.hasOwn(postFields, "media") && postFields.media !== undefined) {
            const parsed = parseMediaList(postFields.media);
            if (typeof parsed === "string") return `thread post #${index + 1}: ${parsed}`;
            mediaRefs = parsed;
            totalMedia += mediaRefs.length;
          }
          parsedPosts.push({ text: postFields.text, media: mediaRefs });
        }
        if (totalMedia > MAX_THREAD_ATTACHMENTS) {
          return `thread accepts at most ${MAX_THREAD_ATTACHMENTS} total media attachments`;
        }
        return {
          ...(replyTo ? { replyTo } : {}),
          postCount: String(parsedPosts.length),
          threadInput: JSON.stringify(parsedPosts),
          account: statement.target,
        };
      },
      async prepare(context, input) {
        const { prepared, account } = await prepareAccountAndFreeze(context, input);
        const parsedPosts = JSON.parse(input.threadInput!) as { text: string; media: XMediaSourceReference[] }[];
        const frozenPosts: FrozenThreadPost[] = [];
        let mediaCount = 0;
        for (let index = 0; index < parsedPosts.length; index++) {
          const post = parsedPosts[index]!;
          const frozenMedia = await prepareMediaGroup(context, account, post.media, `Thread post #${index + 1}`);
          mediaCount += frozenMedia.length;
          frozenPosts.push({ text: post.text, media: frozenMedia });
        }
        return {
          ...prepared,
          threadPosts: JSON.stringify(frozenPosts),
          postCount: String(frozenPosts.length),
          ...(mediaCount ? { mediaCount: String(mediaCount) } : {}),
        };
      },
      async execute(context, input) {
        const account = await requireWriteAccount(context, input, true);
        const posts = input.threadPosts ? JSON.parse(input.threadPosts) as FrozenThreadPost[] : [];
        if (posts.length < 2 || posts.length > MAX_THREAD_POSTS) {
          throw new ProviderRequestError(409, "The approved thread payload is incomplete; request a new approval");
        }
        // Upload and finish processing every attachment before publishing post #1 so media failure leaves zero partial posts.
        const startedAt = Date.now();
        const uploadedMediaIds: string[][] = [];
        for (let index = 0; index < posts.length; index++) {
          const post = posts[index]!;
          if (!helpers.postText(post.text)) throw new ProviderRequestError(400, `Thread post #${index + 1} text is invalid`);
          uploadedMediaIds.push(await uploadMediaGroup(context, account, post.media, startedAt, `Thread post #${index + 1}`));
        }
        const published: { id: string; url: string }[] = [];
        let previousId = input.replyTo;
        for (let index = 0; index < posts.length; index++) {
          const post = posts[index]!;
          const ids = uploadedMediaIds[index]!;
          try {
            const created = await helpers.publish(context, account, {
              text: post.text,
              ...(ids.length ? { mediaIds: ids } : {}),
              ...(previousId ? { replyToPostId: previousId } : {}),
            });
            published.push(created);
            previousId = created.id;
          } catch (error) {
            if (!published.length) throw error;
            const reason = error instanceof ProviderRequestError ? error.message : "posting failed";
            const already = published.map((item, i) => `#${i + 1} ${item.id} (${item.url})`).join(", ");
            throw new ProviderRequestError(
              error instanceof ProviderRequestError ? error.status : 502,
              `Thread stopped at post #${index + 1} (${reason}). Already published: ${already}. Continue manually with replyTo "${published.at(-1)!.id}".`,
            );
          }
        }
        const lines = published.map((item, i) => `${i + 1}. ${item.id} — ${item.url}`).join("\n");
        return {
          summary: `Published thread (${published.length} posts) as @${account.username} (X account ${account.id}):\n${lines}`,
          url: published[0]!.url,
        };
      },
    },
    media_status: {
      effect: "read", requires: [],
      prepare: helpers.prepareAccount,
      parse(statement) {
        const receipt = statement.text.trim();
        return ACCOUNT.test(statement.target) && receipt.length <= 4096 && /^xm1\.[A-Za-z0-9_-]+\.[a-f0-9]{64}$/u.test(receipt)
          ? { account: statement.target, receipt }
          : "select an explicit account and its upload_media or upload_video receipt: @x:media_status:<account ID or @handle> <receipt>";
      },
      async execute(context, input) {
        const account = await helpers.frozenAccount(context, input);
        const result = await media(context).status(account, input.receipt!);
        return {
          summary: `X media ${result.mediaId} for @${account.username} (X account ${account.id}): ${result.state}.` +
            `${result.checkAfterSeconds ? ` Check again after ${result.checkAfterSeconds} seconds.` : ""}`,
        };
      },
    },
  };
}
