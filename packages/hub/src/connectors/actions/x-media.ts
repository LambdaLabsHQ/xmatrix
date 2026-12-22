import { utf8ByteLength } from "@xmatrix/protocol";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext } from "../provider";
import type { XAccountView } from "../x-accounts";
import {
  isValidXMediaReceipt, parseXAccountJson, parseXMediaSource, uploadXMediaUntilReady,
  validateXMediaCombination, X_ACCOUNT_RE, X_ID_RE, xMediaSpec,
  type XMediaCapability, type XMediaCategory, type XMediaSourceReference,
} from "../x-media";
import { quoteRetrievedText } from "./common";

const MAX_THREAD_POSTS = 10, MAX_THREAD_ATTACHMENTS = 12;

interface AccountHelpers {
  prepareAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>>;
  frozenAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccountView>;
  postText(value: unknown): value is string;
  publish(context: ConnectorActionContext, account: XAccountView,
    post: { text: string; mediaId?: string; mediaIds?: readonly string[]; replyToPostId?: string }): Promise<{ id: string; url: string }>;
  pause?(milliseconds: number): Promise<void>;
}
interface FrozenThreadPost { text: string; media: Record<string, string>[] }

function parseMediaList(value: unknown): XMediaSourceReference[] | string {
  const raw = typeof value === "string" ? [value] : value;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 4) return "media must list 1 to 4 Channel attachments as <messageId>/<attachmentId>";
  const refs: XMediaSourceReference[] = [];
  for (const item of raw) {
    const parsed = parseXMediaSource(item);
    if (!parsed) return "every media entry must name a Channel attachment as <messageId>/<attachmentId>";
    refs.push(parsed);
  }
  return refs;
}

const parseOptionalReplyTo = (fields: Record<string, unknown>): string | undefined | null =>
  !Object.hasOwn(fields, "replyTo") ? undefined : typeof fields.replyTo === "string" && X_ID_RE.test(fields.replyTo) ? fields.replyTo : null;

function media(context: ConnectorActionContext): XMediaCapability {
  if (!context.xMedia) throw new ProviderRequestError(403, "Video uploads are unavailable in this Channel");
  return context.xMedia;
}

const categoryOfPrepared = (prepared: Record<string, string>): XMediaCategory =>
  xMediaSpec(prepared.sourceMimeType ?? "video/mp4")?.category ?? "tweet_video";

function assertValidCombo(categories: readonly XMediaCategory[], prefix?: string): void {
  const error = validateXMediaCombination(categories);
  if (error) throw new ProviderRequestError(400, prefix ? `${prefix}: ${error}` : error);
}

export function createXMediaActions(helpers: AccountHelpers): Record<string, ConnectorAction> {
  async function requireWriteAccount(context: ConnectorActionContext, input: Record<string, string>, validateReply = false): Promise<XAccountView> {
    if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
    if (validateReply && input.replyTo !== undefined && !X_ID_RE.test(input.replyTo)) throw new ProviderRequestError(400, "replyTo must be a valid X post ID");
    return helpers.frozenAccount(context, input);
  }
  const prepareAccountAndFreeze = async (context: ConnectorActionContext, input: Record<string, string>) => {
    const prepared = await helpers.prepareAccount(context, input);
    return { prepared, account: await helpers.frozenAccount(context, prepared) };
  };
  const prepareSingleSource = async (context: ConnectorActionContext, input: Record<string, string>, allow: "video" | "any") => {
    const { prepared, account } = await prepareAccountAndFreeze(context, input);
    const ref = { messageId: input.messageId!, attachmentId: input.attachmentId! };
    return { ...prepared, ...await media(context).prepareUpload(account, ref, { allow }) };
  };
  async function prepareMediaGroup(context: ConnectorActionContext, account: XAccountView, refs: readonly XMediaSourceReference[], prefix?: string) {
    const items: Record<string, string>[] = [];
    for (const ref of refs) items.push(await media(context).prepareUpload(account, ref, { allow: "any" }));
    if (items.length) assertValidCombo(items.map(categoryOfPrepared), prefix);
    return items;
  }
  const uploadUntilReady = async (context: ConnectorActionContext, account: XAccountView, preparedSource: Record<string, string>, startedAt: number) => {
    const ready = await uploadXMediaUntilReady({
      media: media(context), account, preparedSource, startedAt,
      ...(helpers.pause ? { pause: helpers.pause } : {}),
    });
    return { mediaId: ready.mediaId, category: ready.mediaCategory };
  };
  async function uploadMediaGroup(context: ConnectorActionContext, account: XAccountView, items: readonly Record<string,
    string>[], startedAt: number, prefix?: string) {
    if (!items.length) return [];
    assertValidCombo(items.map(categoryOfPrepared), prefix);
    const uploaded: { mediaId: string; category: XMediaCategory }[] = [];
    for (const item of items) uploaded.push(await uploadUntilReady(context, account, item, startedAt));
    assertValidCombo(uploaded.map(u => u.category), prefix);
    return uploaded.map(u => u.mediaId);
  }
  const actionName = (kind: string, id: string, account: XAccountView) => `${kind} as @${account.username} (X account ${account.id}): ${id}`;
  const writeAccountAction = (
    parse: ConnectorAction["parse"],
    prepare: NonNullable<ConnectorAction["prepare"]>,
    run: (context: ConnectorActionContext, account: XAccountView, input: Record<string, string>) => ReturnType<ConnectorAction["execute"]>,
    validateReply = true,
  ): ConnectorAction => ({
    effect: "write", requires: [], parse, prepare,
    async execute(context, input) { return run(context, await requireWriteAccount(context, input, validateReply), input); },
  });
  const uploadAction = (
    allow: "video" | "any", name: "upload_video" | "upload_media", desc: string, fallbackName: string, receiptLabel: string,
  ): ConnectorAction => writeAccountAction(
    statement => {
      const source = parseXMediaSource(statement.text.trim());
      return X_ACCOUNT_RE.test(statement.target) && source ? { account: statement.target, ...source }
        : `select an explicit account and ${desc} in this Channel: @x:${name}:<account ID or @handle> <messageId>/<attachmentId>`;
    },
    (context, input) => prepareSingleSource(context, input, allow),
    async (context, account, input) => {
      const result = await media(context).upload(account, input), kind = allow === "video" ? "video" : (result.kind ?? "media");
      return {
        summary: `Uploaded ${kind} as @${account.username} (X account ${account.id}); media ${result.mediaId}; processing ${result.state}.`
          + `${result.checkAfterSeconds ? ` Check media_status after ${result.checkAfterSeconds} seconds.` : ""}\n`
          + `Approved source: ${input.messageId}/${input.attachmentId}; ${input.sourceSize} bytes; SHA-256 ${input.sourceHash}.\n`
          + `Filename:\n${quoteRetrievedText(input.sourceName ?? fallbackName, 255)}\n${receiptLabel} (valid for this `
            + `account and Channel only):\n${result.receipt}`,
      };
    },
    false,
  );

  return {
    upload_video: uploadAction("video", "upload_video", "an MP4 or MOV attachment", "video.mp4", "Video receipt"),
    upload_media: uploadAction("any", "upload_media", "an image/GIF/MP4/MOV attachment", "media", "Media receipt"),
    publish_video: writeAccountAction(statement => {
      const usage =
        'select an explicit account, the post text and an MP4 or MOV attachment in this Channel: '
        + '@x:publish_video:<account ID or @handle> {"text":"…","video":"<messageId>/<attachmentId>"}';
      const fields = X_ACCOUNT_RE.test(statement.target) && utf8ByteLength(statement.text) <= 30_000
        ? parseXAccountJson(statement, 30_000, ["text", "video", "replyTo"], usage, usage) : usage;
      if (typeof fields === "string") return fields;
      const video = parseXMediaSource(fields.video), replyTo = parseOptionalReplyTo(fields);
      if (!video || replyTo === null) return usage;
      return helpers.postText(fields.text)
        ? { account: statement.target, text: fields.text, ...video, ...(replyTo ? { replyTo } : {}) }
        : "write a nonempty post within X's character limit";
    }, (context, input) => prepareSingleSource(context, input, "video"), async (context, account, input) => {
      if (!helpers.postText(input.text)) throw new ProviderRequestError(400, "X post input is invalid");
      const uploaded = await uploadUntilReady(context, account, input, Date.now());
      const post = await helpers.publish(context, account, {
        text: input.text, mediaId: uploaded.mediaId, ...(input.replyTo ? { replyToPostId: input.replyTo } : {}),
      });
      return {
        summary: `${actionName("Posted with video", post.id, account)}\n`
          + `Approved source: ${input.messageId}/${input.attachmentId}; ${input.sourceSize} bytes; SHA-256 ${input.sourceHash}.`,
        url: post.url,
      };
    }),
    publish_media: writeAccountAction(statement => {
      const fields = parseXAccountJson(statement, 30_000, ["text", "media", "replyTo"],
        'supply JSON: @x:publish_media:<account> {"text":"…","media":["<messageId>/<attachmentId>"]}',
        "publish_media accepts only text, media (1–4 attachments), and optional replyTo");
      if (typeof fields === "string") return fields;
      const replyTo = parseOptionalReplyTo(fields);
      if (replyTo === null) return "replyTo must be a numeric X post ID";
      if (!helpers.postText(fields.text)) return "write a nonempty post within X's character limit";
      const mediaRefs = parseMediaList(fields.media);
      return typeof mediaRefs === "string"
        ? mediaRefs
        : { account: statement.target, text: fields.text, mediaRefs: JSON.stringify(mediaRefs), ...(replyTo ? { replyTo } : {}) };
    }, async (context, input) => {
      const { prepared, account } = await prepareAccountAndFreeze(context, input);
      const items = await prepareMediaGroup(context, account, JSON.parse(input.mediaRefs!) as XMediaSourceReference[]);
      return { ...prepared, mediaItems: JSON.stringify(items), mediaCount: String(items.length), mediaNames: items.map(i => i.sourceName).join(", ") };
    }, async (context, account, input) => {
      if (!helpers.postText(input.text)) throw new ProviderRequestError(400, "X post input is invalid");
      const items = input.mediaItems ? JSON.parse(input.mediaItems) as Record<string, string>[] : [];
      if (!items.length) throw new ProviderRequestError(400, "attach at least one media item");
      const mediaIds = await uploadMediaGroup(context, account, items, Date.now());
      const post = await helpers.publish(context, account, {
        text: input.text, mediaIds, ...(input.replyTo ? { replyToPostId: input.replyTo } : {}),
      });
      const sources = items.map(i => `${i.messageId}/${i.attachmentId} (${i.sourceSize} bytes, SHA-256 ${i.sourceHash})`).join("; ");
      return {
        summary: `${actionName(`Posted with ${items.length} media attachment${items.length === 1 ? "" : "s"}`, post.id, account)}\n`
          + `Approved sources: ${sources}.`,
        url: post.url,
      };
    }),
    thread: writeAccountAction(statement => {
      const fields = parseXAccountJson(statement, 28_000, ["posts", "replyTo"],
        'supply JSON: @x:thread:<account> {"posts":[{"text":"…","media":["optional <msg>/<att>"]},{"text":"…"}]}',
        "thread accepts only posts (2–10 items) and optional replyTo");
      if (typeof fields === "string") return fields;
      const replyTo = parseOptionalReplyTo(fields);
      if (replyTo === null) return "replyTo must be a numeric X post ID";
      if (!Array.isArray(fields.posts) || fields.posts.length < 2 || fields.posts.length > MAX_THREAD_POSTS) {
        return `thread requires 2 to ${MAX_THREAD_POSTS} posts`;
      }
      const parsedPosts: { text: string; media: XMediaSourceReference[] }[] = [];
      let totalMedia = 0;
      for (let i = 0; i < fields.posts.length; i++) {
        const item = fields.posts[i];
        if (!item || typeof item !== "object" || Array.isArray(item) || Object.keys(item).some(k => k !== "text" && k !== "media")) {
          return `thread post #${i + 1} accepts only text and optional media`;
        }
        const postFields = item as Record<string, unknown>;
        if (!helpers.postText(postFields.text)) return `thread post #${i + 1} must be nonempty and within X's character limit`;
        let mediaRefs: XMediaSourceReference[] = [];
        if (Object.hasOwn(postFields, "media") && postFields.media !== undefined) {
          const parsed = parseMediaList(postFields.media);
          if (typeof parsed === "string") return `thread post #${i + 1}: ${parsed}`;
          mediaRefs = parsed;
          totalMedia += mediaRefs.length;
        }
        parsedPosts.push({ text: postFields.text, media: mediaRefs });
      }
      if (totalMedia > MAX_THREAD_ATTACHMENTS) return `thread accepts at most ${MAX_THREAD_ATTACHMENTS} total media attachments`;
      return { ...(replyTo ? { replyTo } : {}), postCount: String(parsedPosts.length), threadInput: JSON.stringify(parsedPosts), account: statement.target };
    }, async (context, input) => {
      const { prepared, account } = await prepareAccountAndFreeze(context, input);
      const parsedPosts = JSON.parse(input.threadInput!) as { text: string; media: XMediaSourceReference[] }[];
      const frozenPosts: FrozenThreadPost[] = [];
      let mediaCount = 0;
      for (let i = 0; i < parsedPosts.length; i++) {
        const post = parsedPosts[i]!, frozenMedia = await prepareMediaGroup(context, account, post.media, `Thread post #${i + 1}`);
        mediaCount += frozenMedia.length;
        frozenPosts.push({ text: post.text, media: frozenMedia });
      }
      return {
        ...prepared, threadPosts: JSON.stringify(frozenPosts), postCount: String(frozenPosts.length),
        ...(mediaCount ? { mediaCount: String(mediaCount) } : {}),
      };
    }, async (context, account, input) => {
      const posts = input.threadPosts ? JSON.parse(input.threadPosts) as FrozenThreadPost[] : [];
      if (posts.length < 2 || posts.length > MAX_THREAD_POSTS) {
        throw new ProviderRequestError(409, "The approved thread payload is incomplete; request a new approval");
      }
      const startedAt = Date.now(), uploadedMediaIds: string[][] = [];
      for (let i = 0; i < posts.length; i++) {
        const post = posts[i]!;
        if (!helpers.postText(post.text)) throw new ProviderRequestError(400, `Thread post #${i + 1} text is invalid`);
        uploadedMediaIds.push(await uploadMediaGroup(context, account, post.media, startedAt, `Thread post #${i + 1}`));
      }
      const published: { id: string; url: string }[] = [];
      let previousId = input.replyTo;
      for (let i = 0; i < posts.length; i++) {
        const ids = uploadedMediaIds[i]!;
        try {
          const created = await helpers.publish(context, account, {
            text: posts[i]!.text, ...(ids.length ? { mediaIds: ids } : {}), ...(previousId ? { replyToPostId: previousId } : {}),
          });
          published.push(created);
          previousId = created.id;
        } catch (error) {
          if (!published.length) throw error;
          const reason = error instanceof ProviderRequestError ? error.message : "posting failed";
          const already = published.map((item, idx) => `#${idx + 1} ${item.id} (${item.url})`).join(", ");
          throw new ProviderRequestError(error instanceof ProviderRequestError ? error.status : 502,
            `Thread stopped at post #${i + 1} (${reason}). Already published: ${already}. Continue manually with replyTo "${published.at(-1)!.id}".`);
        }
      }
      const lines = published.map((item, idx) => `${idx + 1}. ${item.id} — ${item.url}`).join("\n");
      return {
        summary: `Published thread (${published.length} posts) as @${account.username} (X account ${account.id}):\n${lines}`,
        url: published[0]!.url,
      };
    }),
    media_status: {
      effect: "read", requires: [], prepare: helpers.prepareAccount,
      parse(statement) {
        const receipt = statement.text.trim();
        return X_ACCOUNT_RE.test(statement.target) && isValidXMediaReceipt(receipt)
          ? { account: statement.target, receipt }
          : "select an explicit account and its upload_media or upload_video receipt: @x:media_status:<account ID or @handle> <receipt>";
      },
      async execute(context, input) {
        const account = await helpers.frozenAccount(context, input), result = await media(context).status(account, input.receipt!);
        return {
          summary: `X media ${result.mediaId} for @${account.username} (X account ${account.id}): ${result.state}.`
            + `${result.checkAfterSeconds ? ` Check again after ${result.checkAfterSeconds} seconds.` : ""}`,
        };
      },
    },
  };
}
