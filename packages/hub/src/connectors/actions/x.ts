import { utf8ByteLength } from "@xmatrix/protocol";
import { ConnectorRemedy, ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionStatement } from "../provider";
import type { RetiredXAccountView } from "../x-accounts";
import { isValidXMediaReceipt, parseXAccountJson, validateXMediaCombination, X_ACCOUNT_RE, X_ID_RE, type XMediaCategory } from "../x-media";
import { nonEmptyStr, quoteRetrievedText } from "./common";
import { createXAdsActions } from "./x-ads";
import { createXArticleActions } from "./x-article";
import { createXMediaActions } from "./x-media";

const USERNAME = /^[A-Za-z0-9_]{1,15}$/u;
const ACCOUNT_POST = /^(\d{1,20}|@[A-Za-z0-9_]{1,15})\/(\d{1,20})$/u;
const MAX_POST_CHARS = 25_000, MAX_POST_UTF8_BYTES = 28_000, MAX_POST_JSON_BYTES = 30_000;
const METRIC_LABELS: ReadonlyArray<readonly [keyof XPostPublicMetrics, string]> = [
  ["impression_count", "views"], ["like_count", "likes"], ["retweet_count", "reposts"],
  ["reply_count", "replies"], ["bookmark_count", "bookmarks"], ["quote_count", "quotes"],
];

type XCapability = NonNullable<ConnectorActionContext["x"]>;
type XAccount = Awaited<ReturnType<XCapability["accounts"]>>[number];
interface XPostPublicMetrics {
  impression_count?: number; like_count?: number; retweet_count?: number;
  reply_count?: number; quote_count?: number; bookmark_count?: number;
}

function capability(context: ConnectorActionContext): XCapability {
  if (!context.x) throw new ProviderRequestError(403, "Connect an X account before running this action");
  return context.x;
}

async function accounts(context: ConnectorActionContext): Promise<XAccount[]> {
  const values = await capability(context).accounts();
  if (values.some(v => !X_ID_RE.test(v.id) || !USERNAME.test(v.username) || !v.generation || v.generation.length > 200)) {
    throw new ProviderRequestError(409, "X account connections are inconsistent; reconnect the account");
  }
  return values;
}

async function retiredAccounts(context: ConnectorActionContext): Promise<RetiredXAccountView[]> {
  const cap = capability(context);
  return cap.retiredAccounts ? (await cap.retiredAccounts()).filter(v => X_ID_RE.test(v.id) && USERNAME.test(v.username)) : [];
}

function selector(statement: ConnectorActionStatement, withPost = false): Record<string, string> | string {
  if (withPost) {
    const match = statement.target.match(ACCOUNT_POST);
    return match ? { account: match[1]!, postId: match[2]! } : "name an explicit X account and post ID: <account ID or @handle>/<post ID>";
  }
  return X_ACCOUNT_RE.test(statement.target) ? { account: statement.target } : "name an explicit X account ID or @handle; there is no default account";
}

const matchesAccount = (v: { id: string; username: string }, sel: string | undefined) =>
  sel?.startsWith("@") ? v.username.toLowerCase() === sel.slice(1).toLowerCase() : v.id === sel;

async function resolveAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccount> {
  const active = await accounts(context), candidates = active.filter(v => matchesAccount(v, input.account));
  if (candidates.length === 1) return candidates[0]!;
  if (candidates.length === 0) {
    const retired = await retiredAccounts(context);
    if (retired.some(v => matchesAccount(v, input.account))) {
      throw new ConnectorRemedy(
        401, "This X account used retired OAuth 2.0; reconnect it with your X Developer App OAuth 1.0a keys in Apps → X", { kind: "reconnect" },
      );
    }
    if (!active.length && retired.length) {
      throw new ConnectorRemedy(
        401, "Your X accounts used retired OAuth 2.0; reconnect them with your X Developer App OAuth 1.0a keys in Apps → X", { kind: "reconnect" },
      );
    }
    if (!active.length) {
      throw new ConnectorRemedy(
        409, "You have no connected X accounts; add one with your X Developer App OAuth 1.0a keys in Apps → X", { kind: "reconnect" },
      );
    }
  }
  throw new ProviderRequestError(409, "Select exactly one of your connected X accounts by account ID or @handle");
}

async function prepareAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>> {
  const account = await resolveAccount(context, input);
  return { ...input, accountId: account.id, accountGeneration: account.generation, accountUsername: account.username };
}

async function frozenAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccount> {
  const frozen = [input.accountId, input.accountGeneration, input.accountUsername];
  if (frozen.every(v => v === undefined)) return frozenAccount(context, await prepareAccount(context, input));
  if (frozen.some(v => !v)) throw new ProviderRequestError(409, "X account approval is incomplete; request a new approval");
  const matches = (await accounts(context)).filter(
    v => v.id === input.accountId && v.generation === input.accountGeneration && v.username === input.accountUsername,
  );
  if (matches.length !== 1) throw new ProviderRequestError(409, "The approved X account changed or was reconnected; request a new approval");
  return matches[0]!;
}

const postText = (value: unknown): value is string =>
  typeof value === "string" && Boolean(value.trim()) && value.length <= MAX_POST_CHARS && utf8ByteLength(value) <= MAX_POST_UTF8_BYTES;

function parsePost(statement: ConnectorActionStatement, quote: boolean): Record<string, string> | string {
  const target = selector(statement, quote);
  if (typeof target === "string") return target;
  const tooLarge = "post input is too large; keep text within 25,000 characters (28,000 UTF-8 bytes)";
  if (quote && utf8ByteLength(statement.text) > MAX_POST_UTF8_BYTES) return tooLarge;
  let text: unknown = statement.text, mediaReceipt: string | undefined, mediaReceipts: string[] | undefined, replyTo: string | undefined;
  if (!quote) {
    const fields = parseXAccountJson(
      statement, MAX_POST_JSON_BYTES, ["text", "mediaReceipt", "mediaReceipts", "replyTo"],
      "supply a JSON object containing text",
      "supply text and optional replyTo, mediaReceipt, or mediaReceipts; arbitrary media IDs and other post fields are not accepted",
      tooLarge,
    );
    if (typeof fields === "string") return fields;
    text = fields.text;
    if (Object.hasOwn(fields, "mediaReceipt") && Object.hasOwn(fields, "mediaReceipts")) {
      return "supply either mediaReceipt or mediaReceipts, not both";
    }
    if (Object.hasOwn(fields, "mediaReceipt")) {
      if (!isValidXMediaReceipt(fields.mediaReceipt)) {
        return "mediaReceipt must be the receipt issued by upload_media or upload_video for this account and Channel";
      }
      mediaReceipt = fields.mediaReceipt;
    }
    if (Object.hasOwn(fields, "mediaReceipts")) {
      if (!Array.isArray(fields.mediaReceipts) || fields.mediaReceipts.length < 1
        || fields.mediaReceipts.length > 4 || !fields.mediaReceipts.every(isValidXMediaReceipt)) {
        return "mediaReceipts must be an array of 1 to 4 receipts issued by upload_media or upload_video for this account and Channel";
      }
      mediaReceipts = fields.mediaReceipts;
    }
    if (Object.hasOwn(fields, "replyTo")) {
      if (typeof fields.replyTo !== "string" || !X_ID_RE.test(fields.replyTo)) return "replyTo must be a numeric X post ID";
      replyTo = fields.replyTo;
    }
  }
  if (!postText(text)) return "write a nonempty post within X's 25,000-character Premium limit (280 for standard accounts)";
  return {
    ...target, text, ...(replyTo ? { replyTo } : {}),
    ...(mediaReceipt ? { mediaReceipt } : {}), ...(mediaReceipts ? { mediaReceipts: JSON.stringify(mediaReceipts) } : {}),
  };
}

function parsePublicMetrics(value: unknown): XPostPublicMetrics | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>, out: XPostPublicMetrics = {};
  for (const [key] of METRIC_LABELS) if (typeof raw[key] === "number" && Number.isFinite(raw[key])) out[key] = raw[key];
  return Object.keys(out).length ? out : undefined;
}

const formatPublicMetrics = (metrics: XPostPublicMetrics | undefined): string =>
  metrics ? METRIC_LABELS.flatMap(([k, label]) => metrics[k] !== undefined ? [`${label}=${metrics[k]}`] : []).join(" · ") : "";

function responsePost(value: unknown): { id: string; text: string; createdAt?: string; publicMetrics?: XPostPublicMetrics } {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ProviderRequestError(502, "X did not return a post");
  const post = value as Record<string, unknown>;
  if (typeof post.id !== "string" || !X_ID_RE.test(post.id) || typeof post.text !== "string") {
    throw new ProviderRequestError(502, "X did not return a valid post");
  }
  const createdAt = nonEmptyStr(post.created_at), publicMetrics = parsePublicMetrics(post.public_metrics);
  return { id: post.id, text: post.text, ...(createdAt ? { createdAt } : {}), ...(publicMetrics ? { publicMetrics } : {}) };
}

async function authorizeXWrite(context: ConnectorActionContext): Promise<void> {
  if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
  await context.authorizeWrite();
}

async function publish(
  context: ConnectorActionContext, account: XAccount,
  post: { text: string; quotedPostId?: string; replyToPostId?: string; editPostId?: string; mediaId?: string; mediaIds?: readonly string[] },
): Promise<{ id: string; url: string }> {
  await authorizeXWrite(context);
  const mediaIds = post.mediaIds?.length ? [...post.mediaIds] : post.mediaId ? [post.mediaId] : undefined;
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

const xAccountAction = (
  effect: "read" | "write",
  parse: ConnectorAction["parse"],
  run: (context: ConnectorActionContext, account: XAccount, input: Record<string, string>) => ReturnType<ConnectorAction["execute"]>,
): ConnectorAction => ({
  effect, requires: [], parse, prepare: prepareAccount,
  async execute(context, input) {
    if (effect === "write" && !context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
    return run(context, await frozenAccount(context, input), input);
  },
});

const writeAction = (quote: boolean): ConnectorAction => xAccountAction("write", s => parsePost(s, quote), async (context, account, input) => {
  if (!postText(input.text) || (quote && !X_ID_RE.test(input.postId ?? "")) || (!quote && input.replyTo !== undefined && !X_ID_RE.test(input.replyTo))) {
    throw new ProviderRequestError(400, "X post input is invalid");
  }
  const mediaIds: string[] = [];
  if (!quote && (input.mediaReceipt !== undefined || input.mediaReceipts !== undefined)) {
    if (!context.xMedia) throw new ProviderRequestError(403, "Media uploads are unavailable in this Channel");
    const receipts: string[] = input.mediaReceipts !== undefined ? JSON.parse(input.mediaReceipts) as string[] : [input.mediaReceipt!];
    if (!Array.isArray(receipts) || receipts.length < 1 || receipts.length > 4 || !receipts.every(isValidXMediaReceipt)) {
      throw new ProviderRequestError(400, "Select 1 to 4 valid upload_media or upload_video receipts");
    }
    const categories: XMediaCategory[] = [];
    for (const receipt of receipts) {
      const info = context.xMedia.readyInfo
        ? await context.xMedia.readyInfo(account, receipt)
        : { mediaId: await context.xMedia.ready(account, receipt), mediaCategory: "tweet_video" as const };
      if (!X_ID_RE.test(info.mediaId)) {
        throw new ProviderRequestError(502, `X did not confirm the uploaded ${context.xMedia.readyInfo ? "media" : "video"}`);
      }
      mediaIds.push(info.mediaId);
      categories.push(info.mediaCategory);
    }
    const comboError = validateXMediaCombination(categories);
    if (comboError) throw new ProviderRequestError(400, comboError);
  }
  const post = await publish(context, account, {
    text: input.text, ...(quote ? { quotedPostId: input.postId! } : {}),
    ...(!quote && input.replyTo ? { replyToPostId: input.replyTo } : {}), ...(mediaIds.length ? { mediaIds } : {}),
  });
  const verb = quote ? "Quote-posted" : input.replyTo ? `Replied to ${input.replyTo}` : "Posted";
  return { summary: `${verb} as @${account.username} (X account ${account.id}): ${post.id}`, url: post.url };
});

const postMeta = (post: { id: string; createdAt?: string; publicMetrics?: XPostPublicMetrics }) => ({
  id: post.id, ...(post.createdAt ? { createdAt: post.createdAt } : {}), ...(post.publicMetrics ? { publicMetrics: post.publicMetrics } : {}),
});

export const X_ACTIONS: Record<string, ConnectorAction> = {
  accounts: {
    effect: "read", requires: [],
    parse: s => s.target === "*" && !s.text.trim() ? {} : "list your connected X accounts with @x:accounts:*",
    async execute(context) {
      const [values, retired] = await Promise.all([accounts(context), retiredAccounts(context)]);
      const formatList = (list: ReadonlyArray<{ id: string; username: string }>) => list.map(v => `@${v.username} (${v.id})`).join("\n");
      const retiredNote = retired.length ? `Retired OAuth 2.0 X accounts awaiting BYO OAuth 1.0a keys in Apps → X:\n${formatList(retired)}` : "";
      if (values.length) return { summary: `Your connected X accounts:\n${formatList(values)}${retiredNote ? `\n\n${retiredNote}` : ""}` };
      return { summary: retiredNote ? `You have no active OAuth 1.0a X accounts.\n\n${retiredNote}` : "You have no connected X accounts." };
    },
  },
  read_post: xAccountAction("read", s => s.text.trim() ? "read_post does not take extra text" : selector(s, true), async (context, account, input) => {
    if (!X_ID_RE.test(input.postId ?? "")) throw new ProviderRequestError(400, "Name a valid X post ID");
    const path = `/2/tweets/${input.postId}?tweet.fields=author_id,created_at,public_metrics`;
    const post = responsePost((await capability(context).request(account, "GET", path)).data);
    if (post.id !== input.postId) throw new ProviderRequestError(502, "X returned a different post");
    const metaPrefix = [post.createdAt, formatPublicMetrics(post.publicMetrics)].filter(Boolean).join(" | ");
    return {
      summary: `X post ${post.id}, read as @${account.username} (X account ${account.id})${metaPrefix ? ` [${metaPrefix}]` : ""}:\n`
        + quoteRetrievedText(post.text, 4_000),
      url: `https://x.com/i/status/${post.id}`, data: postMeta(post),
    };
  }),
  timeline: xAccountAction("read", s => s.text.trim() ? "timeline does not take extra text" : selector(s), async (context, account) => {
    const path = `/2/users/${account.id}/tweets?max_results=10&tweet.fields=author_id,created_at,public_metrics`;
    const payload = await capability(context).request(account, "GET", path);
    const rows = payload.data === undefined && !payload.errors ? [] : payload.data;
    if (!Array.isArray(rows)) throw new ProviderRequestError(502, "X did not return a valid timeline");
    const posts = rows.slice(0, 10).map(responsePost);
    const content = posts
      .map(post => `${[post.id, post.createdAt, formatPublicMetrics(post.publicMetrics)].filter(Boolean).join(" | ")}\n`
        + `${post.text.slice(0, 1_000)}${post.text.length > 1_000 ? "\n[Post text truncated.]" : ""}`)
      .join("\n\n");
    return {
      summary: `X timeline for @${account.username} (X account ${account.id}); ${posts.length} posts:\n`
        + quoteRetrievedText(content || "No posts returned.", 12_000),
      data: { account: account.username, posts: posts.map(postMeta) },
    };
  }),
  post: writeAction(false),
  edit_post: xAccountAction("write", statement => {
    const target = selector(statement, true);
    if (typeof target === "string") return target;
    const fields = parseXAccountJson(
      { target: target.account!, text: statement.text }, MAX_POST_JSON_BYTES, ["text"],
      'supply a JSON object containing text: @x:edit_post:<account>/<postId> {"text":"…"}',
      'edit_post JSON accepts only {"text":"…"}',
      "edit_post input is too large",
    );
    if (typeof fields === "string") return fields;
    return postText(fields.text) ? { ...target, text: fields.text } : "write a nonempty replacement post within X's character limit";
  }, async (context, account, input) => {
    if (!X_ID_RE.test(input.postId ?? "") || !postText(input.text)) throw new ProviderRequestError(400, "X edit_post input is invalid");
    const post = await publish(context, account, { text: input.text, editPostId: input.postId! });
    return { summary: `Edited post ${input.postId} → ${post.id} as @${account.username} (X account ${account.id})`, url: post.url };
  }),
  delete_post: xAccountAction("write", s => s.text.trim() ? "delete_post does not take extra text" : selector(s, true), async (context, account, input) => {
    if (!X_ID_RE.test(input.postId ?? "")) throw new ProviderRequestError(400, "Name a valid X post ID");
    await authorizeXWrite(context);
    const data = (await capability(context).request(account, "DELETE", `/2/tweets/${input.postId}`)).data;
    if (!data || typeof data !== "object" || Array.isArray(data) || (data as Record<string, unknown>).deleted !== true) {
      throw new ProviderRequestError(502, "X did not confirm post deletion");
    }
    return { summary: `Deleted post ${input.postId} as @${account.username} (X account ${account.id})` };
  }),
  quote: writeAction(true),
  ...createXMediaActions({ prepareAccount, frozenAccount, postText, publish }),
  ...createXArticleActions({ capability, prepareAccount, frozenAccount }),
  ...createXAdsActions({ capability, prepareAccount, frozenAccount }),
};
