import { utf8ByteLength } from "@xmatrix/protocol";
import { ConnectorRemedy, ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionStatement } from "../provider";
import type { RetiredXAccountView } from "../x-accounts";
import { isValidXMediaReceipt, validateXMediaCombination, type XMediaCategory } from "../x-media";
import { quoteRetrievedText } from "./common";
import { createXAdsActions } from "./x-ads";
import { createXArticleActions } from "./x-article";
import { createXMediaActions } from "./x-media";

const ID = /^\d{1,20}$/u;
const USERNAME = /^[A-Za-z0-9_]{1,15}$/u;
const ACCOUNT = /^(?:\d{1,20}|@[A-Za-z0-9_]{1,15})$/u;
const ACCOUNT_POST = /^(\d{1,20}|@[A-Za-z0-9_]{1,15})\/(\d{1,20})$/u;
const MAX_POST_CHARS = 25_000;
const MAX_POST_UTF8_BYTES = 28_000;
const MAX_POST_JSON_BYTES = 30_000;
type XCapability = NonNullable<ConnectorActionContext["x"]>;
type XAccount = Awaited<ReturnType<XCapability["accounts"]>>[number];

function capability(context: ConnectorActionContext): XCapability {
  if (!context.x) throw new ProviderRequestError(403, "Connect an X account before running this action");
  return context.x;
}

async function accounts(context: ConnectorActionContext): Promise<XAccount[]> {
  const values = await capability(context).accounts();
  if (values.some(value => !ID.test(value.id) || !USERNAME.test(value.username) ||
      !value.generation || value.generation.length > 200)) {
    throw new ProviderRequestError(409, "X account connections are inconsistent; reconnect the account");
  }
  return values;
}

async function retiredAccounts(context: ConnectorActionContext): Promise<RetiredXAccountView[]> {
  const cap = capability(context);
  if (!cap.retiredAccounts) return [];
  const values = await cap.retiredAccounts();
  return values.filter(value => ID.test(value.id) && USERNAME.test(value.username));
}

function selector(statement: ConnectorActionStatement, withPost = false): Record<string, string> | string {
  if (withPost) {
    const match = statement.target.match(ACCOUNT_POST);
    return match ? { account: match[1]!, postId: match[2]! } : "name an explicit X account and post ID: <account ID or @handle>/<post ID>";
  }
  return ACCOUNT.test(statement.target) ? { account: statement.target } : "name an explicit X account ID or @handle; there is no default account";
}

function matchesAccountSelector(value: { id: string; username: string }, selectorValue: string | undefined): boolean {
  return selectorValue?.startsWith("@")
    ? value.username.toLowerCase() === selectorValue.slice(1).toLowerCase()
    : value.id === selectorValue;
}

async function resolveAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccount> {
  const active = await accounts(context);
  const candidates = active.filter(value => matchesAccountSelector(value, input.account));
  if (candidates.length === 1) return candidates[0]!;
  if (candidates.length === 0) {
    const retired = await retiredAccounts(context);
    if (retired.some(value => matchesAccountSelector(value, input.account))) {
      throw new ConnectorRemedy(
        401,
        "This X account used retired OAuth 2.0; reconnect it with your X Developer App OAuth 1.0a keys in Apps → X",
        { kind: "reconnect" },
      );
    }
    if (active.length === 0 && retired.length > 0) {
      throw new ConnectorRemedy(
        401,
        "Your X accounts used retired OAuth 2.0; reconnect them with your X Developer App OAuth 1.0a keys in Apps → X",
        { kind: "reconnect" },
      );
    }
    if (active.length === 0) {
      throw new ConnectorRemedy(
        409,
        "You have no connected X accounts; add one with your X Developer App OAuth 1.0a keys in Apps → X",
        { kind: "reconnect" },
      );
    }
  }
  throw new ProviderRequestError(409,
    "Select exactly one of your connected X accounts by account ID or @handle");
}

/** An approval binds to the stable provider identity and this exact OAuth grant. */
async function prepareAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>> {
  const account = await resolveAccount(context, input);
  return { ...input, accountId: account.id, accountGeneration: account.generation, accountUsername: account.username };
}

async function frozenAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccount> {
  const frozenFields = [input.accountId, input.accountGeneration, input.accountUsername];
  if (frozenFields.every(value => value === undefined)) {
    // Direct execution uses the same binding; the approval engine calls prepare first.
    return frozenAccount(context, await prepareAccount(context, input));
  }
  if (frozenFields.some(value => !value)) throw new ProviderRequestError(409, "X account approval is incomplete; request a new approval");
  const matches = (await accounts(context)).filter(value => value.id === input.accountId &&
    value.generation === input.accountGeneration && value.username === input.accountUsername);
  if (matches.length !== 1) throw new ProviderRequestError(409, "The approved X account changed or was reconnected; request a new approval");
  return matches[0]!;
}

/**
 * X standard accounts allow up to 280 weighted characters; X Premium accounts
 * allow long posts up to 25,000 characters. The Hub enforces a bounded payload
 * size (<= 25,000 chars and <= 28,000 UTF-8 bytes) and lets X enforce the
 * authenticated account's tier limit.
 */
function postText(value: unknown): value is string {
  return typeof value === "string" && Boolean(value.trim()) &&
    value.length <= MAX_POST_CHARS && utf8ByteLength(value) <= MAX_POST_UTF8_BYTES;
}

const validReceipt = isValidXMediaReceipt;

function parsePost(statement: ConnectorActionStatement, quote: boolean): Record<string, string> | string {
  const target = selector(statement, quote);
  if (typeof target === "string") return target;
  if (utf8ByteLength(statement.text) > (quote ? MAX_POST_UTF8_BYTES : MAX_POST_JSON_BYTES)) {
    return "post input is too large; keep text within 25,000 characters (28,000 UTF-8 bytes)";
  }
  let text: unknown = statement.text;
  let mediaReceipt: string | undefined;
  let mediaReceipts: string[] | undefined;
  let replyTo: string | undefined;
  if (!quote) {
    let body: unknown;
    try { body = JSON.parse(statement.text); } catch { return "supply a JSON object containing text"; }
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        Object.keys(body).some(key => !["text", "mediaReceipt", "mediaReceipts", "replyTo"].includes(key))) {
      return "supply text and optional replyTo, mediaReceipt, or mediaReceipts; arbitrary media IDs and other post fields are not accepted";
    }
    const fields = body as Record<string, unknown>;
    text = fields.text;
    if (Object.hasOwn(fields, "mediaReceipt") && Object.hasOwn(fields, "mediaReceipts")) {
      return "supply either mediaReceipt or mediaReceipts, not both";
    }
    if (Object.hasOwn(fields, "mediaReceipt")) {
      if (!validReceipt(fields.mediaReceipt)) {
        return "mediaReceipt must be the receipt issued by upload_media or upload_video for this account and Channel";
      }
      mediaReceipt = fields.mediaReceipt;
    }
    if (Object.hasOwn(fields, "mediaReceipts")) {
      if (!Array.isArray(fields.mediaReceipts) || fields.mediaReceipts.length < 1 || fields.mediaReceipts.length > 4 ||
          !fields.mediaReceipts.every(validReceipt)) {
        return "mediaReceipts must be an array of 1 to 4 receipts issued by upload_media or upload_video for this account and Channel";
      }
      mediaReceipts = fields.mediaReceipts;
    }
    if (Object.hasOwn(fields, "replyTo")) {
      if (typeof fields.replyTo !== "string" || !ID.test(fields.replyTo)) {
        return "replyTo must be a numeric X post ID";
      }
      replyTo = fields.replyTo;
    }
  }
  if (!postText(text)) return "write a nonempty post within X's 25,000-character Premium limit (280 for standard accounts)";
  return {
    ...target,
    text,
    ...(replyTo ? { replyTo } : {}),
    ...(mediaReceipt ? { mediaReceipt } : {}),
    ...(mediaReceipts ? { mediaReceipts: JSON.stringify(mediaReceipts) } : {}),
  };
}

interface XPostPublicMetrics {
  impression_count?: number;
  like_count?: number;
  retweet_count?: number;
  reply_count?: number;
  quote_count?: number;
  bookmark_count?: number;
}

function parsePublicMetrics(value: unknown): XPostPublicMetrics | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const out: XPostPublicMetrics = {};
  for (const key of ["impression_count", "like_count", "retweet_count", "reply_count", "quote_count", "bookmark_count"] as const) {
    if (typeof raw[key] === "number" && Number.isFinite(raw[key])) out[key] = raw[key];
  }
  return Object.keys(out).length ? out : undefined;
}

function formatPublicMetrics(metrics: XPostPublicMetrics | undefined): string {
  if (!metrics) return "";
  const parts: string[] = [];
  if (metrics.impression_count !== undefined) parts.push(`views=${metrics.impression_count}`);
  if (metrics.like_count !== undefined) parts.push(`likes=${metrics.like_count}`);
  if (metrics.retweet_count !== undefined) parts.push(`reposts=${metrics.retweet_count}`);
  if (metrics.reply_count !== undefined) parts.push(`replies=${metrics.reply_count}`);
  if (metrics.bookmark_count !== undefined) parts.push(`bookmarks=${metrics.bookmark_count}`);
  if (metrics.quote_count !== undefined) parts.push(`quotes=${metrics.quote_count}`);
  return parts.join(" · ");
}

function responsePost(value: unknown): { id: string; text: string; createdAt?: string; publicMetrics?: XPostPublicMetrics } {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ProviderRequestError(502, "X did not return a post");
  const post = value as Record<string, unknown>;
  if (typeof post.id !== "string" || !ID.test(post.id) || typeof post.text !== "string") {
    throw new ProviderRequestError(502, "X did not return a valid post");
  }
  const createdAt = typeof post.created_at === "string" && post.created_at.trim() ? post.created_at.trim() : undefined;
  const publicMetrics = parsePublicMetrics(post.public_metrics);
  return { id: post.id, text: post.text, ...(createdAt ? { createdAt } : {}), ...(publicMetrics ? { publicMetrics } : {}) };
}

/** One post as the account. Channel write policy is read again immediately before it. */
async function publish(
  context: ConnectorActionContext,
  account: XAccount,
  post: {
    text: string;
    quotedPostId?: string;
    replyToPostId?: string;
    editPostId?: string;
    mediaId?: string;
    mediaIds?: readonly string[];
  },
): Promise<{ id: string; url: string }> {
  if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
  await context.authorizeWrite();
  const mediaIds = post.mediaIds?.length ? [...post.mediaIds] : post.mediaId ? [post.mediaId] : undefined;
  // No retries: a lost response can mean the public post already exists.
  // X currently limits quote_tweet_id to Enterprise plans; the provider
  // rejects unavailable capabilities rather than silently changing a quote.
  const payload = await capability(context).request(account, "POST", "/2/tweets", {
    text: post.text,
    ...(post.quotedPostId ? { quote_tweet_id: post.quotedPostId } : {}),
    ...(post.replyToPostId ? { reply: { in_reply_to_tweet_id: post.replyToPostId } } : {}),
    ...(post.editPostId ? { edit_options: { previous_post_id: post.editPostId } } : {}),
    ...(mediaIds ? { media: { media_ids: mediaIds } } : {}),
  });
  const published = responsePost(payload.data);
  return { id: published.id, url: `https://x.com/${account.username}/status/${published.id}` };
}

function writeAction(quote: boolean): ConnectorAction {
  return {
    effect: "write", requires: [], parse: statement => parsePost(statement, quote), prepare: prepareAccount,
    async execute(context, input) {
      if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
      if (!postText(input.text) || (quote && !ID.test(input.postId ?? "")) ||
          (!quote && input.replyTo !== undefined && !ID.test(input.replyTo))) {
        throw new ProviderRequestError(400, "X post input is invalid");
      }
      const account = await frozenAccount(context, input);
      const mediaIds: string[] = [];
      if (!quote && (input.mediaReceipt !== undefined || input.mediaReceipts !== undefined)) {
        if (!context.xMedia) throw new ProviderRequestError(403, "Media uploads are unavailable in this Channel");
        const receipts: string[] = input.mediaReceipts !== undefined
          ? JSON.parse(input.mediaReceipts) as string[]
          : [input.mediaReceipt!];
        if (!Array.isArray(receipts) || receipts.length < 1 || receipts.length > 4 || !receipts.every(validReceipt)) {
          throw new ProviderRequestError(400, "Select 1 to 4 valid upload_media or upload_video receipts");
        }
        const categories: XMediaCategory[] = [];
        for (const receipt of receipts) {
          if (context.xMedia.readyInfo) {
            const info = await context.xMedia.readyInfo(account, receipt);
            if (!ID.test(info.mediaId)) throw new ProviderRequestError(502, "X did not confirm the uploaded media");
            mediaIds.push(info.mediaId);
            categories.push(info.mediaCategory);
          } else {
            const id = await context.xMedia.ready(account, receipt);
            if (!ID.test(id)) throw new ProviderRequestError(502, "X did not confirm the uploaded video");
            mediaIds.push(id);
            categories.push("tweet_video");
          }
        }
        const comboError = validateXMediaCombination(categories);
        if (comboError) throw new ProviderRequestError(400, comboError);
      }
      const post = await publish(context, account, {
        text: input.text,
        ...(quote ? { quotedPostId: input.postId! } : {}),
        ...(!quote && input.replyTo ? { replyToPostId: input.replyTo } : {}),
        ...(mediaIds.length ? { mediaIds } : {}),
      });
      const verb = quote ? "Quote-posted" : input.replyTo ? `Replied to ${input.replyTo}` : "Posted";
      return { summary: `${verb} as @${account.username} (X account ${account.id}): ${post.id}`, url: post.url };
    },
  };
}

export const X_ACTIONS: Record<string, ConnectorAction> = {
  accounts: {
    effect: "read", requires: [],
    parse: statement => statement.target === "*" && !statement.text.trim() ? {} : "list your connected X accounts with @x:accounts:*",
    async execute(context) {
      const values = await accounts(context);
      const retired = await retiredAccounts(context);
      const retiredNote = retired.length
        ? "Retired OAuth 2.0 X accounts awaiting BYO OAuth 1.0a keys in Apps → X:\n" +
          retired.map(value => `@${value.username} (${value.id})`).join("\n")
        : "";
      if (values.length) {
        const active = "Your connected X accounts:\n" + values.map(value => `@${value.username} (${value.id})`).join("\n");
        return { summary: retiredNote ? `${active}\n\n${retiredNote}` : active };
      }
      if (retiredNote) {
        return { summary: `You have no active OAuth 1.0a X accounts.\n\n${retiredNote}` };
      }
      return { summary: "You have no connected X accounts." };
    },
  },
  read_post: {
    effect: "read", requires: [],
    parse: statement => statement.text.trim() ? "read_post does not take extra text" : selector(statement, true),
    prepare: prepareAccount,
    async execute(context, input) {
      if (!ID.test(input.postId ?? "")) throw new ProviderRequestError(400, "Name a valid X post ID");
      const account = await frozenAccount(context, input);
      const payload = await capability(context).request(account, "GET", `/2/tweets/${input.postId}?tweet.fields=author_id,created_at,public_metrics`);
      const post = responsePost(payload.data);
      if (post.id !== input.postId) throw new ProviderRequestError(502, "X returned a different post");
      const metricsLine = formatPublicMetrics(post.publicMetrics);
      const metaPrefix = [post.createdAt, metricsLine].filter(Boolean).join(" | ");
      return {
        summary: `X post ${post.id}, read as @${account.username} (X account ${account.id})${metaPrefix ? ` [${metaPrefix}]` : ""}:\n${quoteRetrievedText(post.text, 4_000)}`,
        url: `https://x.com/i/status/${post.id}`,
        data: {
          id: post.id,
          ...(post.createdAt ? { createdAt: post.createdAt } : {}),
          ...(post.publicMetrics ? { publicMetrics: post.publicMetrics } : {}),
        },
      };
    },
  },
  timeline: {
    effect: "read", requires: [],
    parse: statement => statement.text.trim() ? "timeline does not take extra text" : selector(statement),
    prepare: prepareAccount,
    async execute(context, input) {
      const account = await frozenAccount(context, input);
      const payload = await capability(context).request(account, "GET", `/2/users/${account.id}/tweets?max_results=10&tweet.fields=author_id,created_at,public_metrics`);
      const rows = payload.data === undefined && !payload.errors ? [] : payload.data;
      if (!Array.isArray(rows)) throw new ProviderRequestError(502, "X did not return a valid timeline");
      const posts = rows.slice(0, 10).map(responsePost);
      const content = posts.map(post => {
        const metricsLine = formatPublicMetrics(post.publicMetrics);
        const header = [post.id, post.createdAt, metricsLine].filter(Boolean).join(" | ");
        return `${header}\n${post.text.slice(0, 1_000)}${post.text.length > 1_000 ? "\n[Post text truncated.]" : ""}`;
      }).join("\n\n");
      return {
        summary: `X timeline for @${account.username} (X account ${account.id}); ${posts.length} posts:\n${quoteRetrievedText(content || "No posts returned.", 12_000)}`,
        data: {
          account: account.username,
          posts: posts.map(p => ({
            id: p.id,
            ...(p.createdAt ? { createdAt: p.createdAt } : {}),
            ...(p.publicMetrics ? { publicMetrics: p.publicMetrics } : {}),
          })),
        },
      };
    },
  },
  post: writeAction(false),
  edit_post: {
    effect: "write", requires: [],
    parse(statement) {
      const target = selector(statement, true);
      if (typeof target === "string") return target;
      if (utf8ByteLength(statement.text) > MAX_POST_JSON_BYTES) return "edit_post input is too large";
      let body: unknown;
      try { body = JSON.parse(statement.text); } catch { return 'supply a JSON object containing text: @x:edit_post:<account>/<postId> {"text":"…"}'; }
      if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some(key => key !== "text")) {
        return 'edit_post JSON accepts only {"text":"…"}';
      }
      const text = (body as Record<string, unknown>).text;
      if (!postText(text)) return "write a nonempty replacement post within X's character limit";
      return { ...target, text };
    },
    prepare: prepareAccount,
    async execute(context, input) {
      if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
      if (!ID.test(input.postId ?? "") || !postText(input.text)) {
        throw new ProviderRequestError(400, "X edit_post input is invalid");
      }
      const account = await frozenAccount(context, input);
      const post = await publish(context, account, { text: input.text, editPostId: input.postId! });
      return {
        summary: `Edited post ${input.postId} → ${post.id} as @${account.username} (X account ${account.id})`,
        url: post.url,
      };
    },
  },
  delete_post: {
    effect: "write", requires: [],
    parse: statement => statement.text.trim() ? "delete_post does not take extra text" : selector(statement, true),
    prepare: prepareAccount,
    async execute(context, input) {
      if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
      if (!ID.test(input.postId ?? "")) throw new ProviderRequestError(400, "Name a valid X post ID");
      const account = await frozenAccount(context, input);
      await context.authorizeWrite();
      const payload = await capability(context).request(account, "DELETE", `/2/tweets/${input.postId}`);
      const data = payload.data;
      if (!data || typeof data !== "object" || Array.isArray(data) || (data as Record<string, unknown>).deleted !== true) {
        throw new ProviderRequestError(502, "X did not confirm post deletion");
      }
      return { summary: `Deleted post ${input.postId} as @${account.username} (X account ${account.id})` };
    },
  },
  quote: writeAction(true),
  ...createXMediaActions({ prepareAccount, frozenAccount, postText, publish }),
  ...createXArticleActions({ capability, prepareAccount, frozenAccount }),
  ...createXAdsActions({ capability, prepareAccount, frozenAccount }),
};
