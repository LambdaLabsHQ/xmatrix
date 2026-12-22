import * as mbt from "#mbt/connectors_and_product_core";
import { shieldJson, shieldText, unshieldValue } from "../../mbt-json";
import { ConnectorRemedy, ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionStatement } from "../provider";
import type { RetiredXAccountView } from "../x-accounts";
import { isValidXMediaReceipt, validateXMediaCombination, type XMediaCategory } from "../x-media";
import { createXAdsActions } from "./x-ads";
import { createXArticleActions } from "./x-article";
import { createXMediaActions } from "./x-media";

type XCapability = NonNullable<ConnectorActionContext["x"]>;
type XAccount = Awaited<ReturnType<XCapability["accounts"]>>[number];

function capability(context: ConnectorActionContext): XCapability {
  if (!context.x) throw new ProviderRequestError(403, "Connect an X account before running this action");
  return context.x;
}

async function accounts(context: ConnectorActionContext): Promise<XAccount[]> {
  const values = await capability(context).accounts();
  if (!mbt.xValidateAccountsJson(shieldJson(values).json)) {
    throw new ProviderRequestError(409, "X account connections are inconsistent; reconnect the account");
  }
  return values;
}

async function retiredAccounts(context: ConnectorActionContext): Promise<RetiredXAccountView[]> {
  const cap = capability(context);
  if (!cap.retiredAccounts) return [];
  const s = shieldJson(await cap.retiredAccounts());
  return unshieldValue(JSON.parse(mbt.xFilterRetiredAccountsJson(s.json)) as RetiredXAccountView[], s.shielded);
}

async function resolveAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccount> {
  const active = await accounts(context);
  const retired = await retiredAccounts(context);
  const res = JSON.parse(mbt.xResolveAccountJson(
    shieldJson(active).json, shieldJson(retired).json, input.account ?? "",
  )) as { ok: boolean; index?: number; remedy?: boolean; status?: number; error?: string };
  if (res.ok && res.index !== undefined) return active[res.index]!;
  if (res.remedy) throw new ConnectorRemedy(res.status ?? 401, res.error ?? "", { kind: "reconnect" });
  throw new ProviderRequestError(res.status ?? 409, res.error ?? "Select exactly one of your connected X accounts by account ID or @handle");
}

/** An approval binds to the stable provider identity and this exact OAuth grant. */
async function prepareAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>> {
  const account = await resolveAccount(context, input);
  return { ...input, accountId: account.id, accountGeneration: account.generation, accountUsername: account.username };
}

async function frozenAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccount> {
  if (input.accountId === undefined && input.accountGeneration === undefined && input.accountUsername === undefined) {
    return frozenAccount(context, await prepareAccount(context, input));
  }
  const active = await accounts(context);
  const res = JSON.parse(mbt.xVerifyFrozenAccountJson(
    shieldJson(active).json, input.accountId ?? "", input.accountGeneration ?? "", input.accountUsername ?? "",
  )) as { ok: boolean; index?: number; status?: number; error?: string };
  if (!res.ok || res.index === undefined) throw new ProviderRequestError(res.status ?? 409, res.error ?? "The approved X account changed or was reconnected; request a new approval");
  return active[res.index]!;
}

function postText(value: unknown): value is string {
  return typeof value === "string" && mbt.xIsValidPostText(shieldText(value).text);
}

function parseXAction(action: string, statement: ConnectorActionStatement): Record<string, string> | string {
  const sTarget = shieldText(statement.target), sText = shieldText(statement.text);
  const res = unshieldValue(
    JSON.parse(mbt.xParseActionJson(action, sTarget.text, sText.text)) as { ok: boolean; value?: Record<string, string>; error?: string },
    sTarget.shielded || sText.shielded,
  );
  return res.ok ? res.value! : res.error!;
}

async function publish(
  context: ConnectorActionContext,
  account: XAccount,
  post: { text: string; quotedPostId?: string; replyToPostId?: string; editPostId?: string; mediaId?: string; mediaIds?: readonly string[] },
): Promise<{ id: string; url: string }> {
  if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
  await context.authorizeWrite();
  const mediaIds = post.mediaIds?.length ? [...post.mediaIds] : post.mediaId ? [post.mediaId] : undefined;
  const payload = await capability(context).request(account, "POST", "/2/tweets", {
    text: post.text,
    ...(post.quotedPostId ? { quote_tweet_id: post.quotedPostId } : {}),
    ...(post.replyToPostId ? { reply: { in_reply_to_tweet_id: post.replyToPostId } } : {}),
    ...(post.editPostId ? { edit_options: { previous_post_id: post.editPostId } } : {}),
    ...(mediaIds ? { media: { media_ids: mediaIds } } : {}),
  });
  const parsed = JSON.parse(mbt.xParseResponsePostJson(shieldJson(payload).json)) as { ok: boolean; id?: string; status?: number; error?: string };
  if (!parsed.ok || !parsed.id) throw new ProviderRequestError(parsed.status ?? 502, parsed.error ?? "X did not return a valid post");
  return { id: parsed.id, url: `https://x.com/${account.username}/status/${parsed.id}` };
}

function writeAction(quote: boolean): ConnectorAction {
  return {
    effect: "write", requires: [], parse: statement => parseXAction(quote ? "quote" : "post", statement), prepare: prepareAccount,
    async execute(context, input) {
      if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
      if (!postText(input.text) || (quote && !mbt.xIsValidId(input.postId ?? "")) || (!quote && input.replyTo !== undefined && !mbt.xIsValidId(input.replyTo))) {
        throw new ProviderRequestError(400, "X post input is invalid");
      }
      const account = await frozenAccount(context, input);
      const mediaIds: string[] = [];
      if (!quote && (input.mediaReceipt !== undefined || input.mediaReceipts !== undefined)) {
        if (!context.xMedia) throw new ProviderRequestError(403, "Media uploads are unavailable in this Channel");
        const receipts: string[] = input.mediaReceipts !== undefined ? JSON.parse(input.mediaReceipts) as string[] : [input.mediaReceipt!];
        if (!Array.isArray(receipts) || receipts.length < 1 || receipts.length > 4 || !receipts.every(isValidXMediaReceipt)) {
          throw new ProviderRequestError(400, "Select 1 to 4 valid upload_media or upload_video receipts");
        }
        const categories: XMediaCategory[] = [];
        for (const receipt of receipts) {
          if (context.xMedia.readyInfo) {
            const info = await context.xMedia.readyInfo(account, receipt);
            if (!mbt.xIsValidId(info.mediaId)) throw new ProviderRequestError(502, "X did not confirm the uploaded media");
            mediaIds.push(info.mediaId);
            categories.push(info.mediaCategory);
          } else {
            const id = await context.xMedia.ready(account, receipt);
            if (!mbt.xIsValidId(id)) throw new ProviderRequestError(502, "X did not confirm the uploaded video");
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
    effect: "read", requires: [], parse: statement => parseXAction("accounts", statement),
    async execute(context) {
      return { summary: mbt.xFormatAccountsSummaryJson(shieldJson(await accounts(context)).json, shieldJson(await retiredAccounts(context)).json) };
    },
  },
  read_post: {
    effect: "read", requires: [], parse: statement => parseXAction("read_post", statement), prepare: prepareAccount,
    async execute(context, input) {
      if (!mbt.xIsValidId(input.postId ?? "")) throw new ProviderRequestError(400, "Name a valid X post ID");
      const account = await frozenAccount(context, input);
      const s = shieldJson(await capability(context).request(account, "GET", `/2/tweets/${input.postId}?tweet.fields=author_id,created_at,public_metrics`));
      const res = unshieldValue(JSON.parse(mbt.xFormatReadPostJson(input.postId!, account.id, account.username, s.json)) as {
        ok: boolean; summary?: string; url?: string; data?: Record<string, unknown>; status?: number; error?: string;
      }, s.shielded);
      if (!res.ok) throw new ProviderRequestError(res.status ?? 502, res.error ?? "X did not return a valid post");
      return { summary: res.summary!, url: res.url!, data: res.data };
    },
  },
  timeline: {
    effect: "read", requires: [], parse: statement => parseXAction("timeline", statement), prepare: prepareAccount,
    async execute(context, input) {
      const account = await frozenAccount(context, input);
      const s = shieldJson(await capability(context).request(account, "GET", `/2/users/${account.id}/tweets?max_results=10&tweet.fields=author_id,created_at,public_metrics`));
      const res = unshieldValue(JSON.parse(mbt.xFormatTimelineJson(account.id, account.username, s.json)) as {
        ok: boolean; summary?: string; data?: Record<string, unknown>; status?: number; error?: string;
      }, s.shielded);
      if (!res.ok) throw new ProviderRequestError(res.status ?? 502, res.error ?? "X did not return a valid timeline");
      return { summary: res.summary!, data: res.data };
    },
  },
  post: writeAction(false),
  edit_post: {
    effect: "write", requires: [], parse: statement => parseXAction("edit_post", statement), prepare: prepareAccount,
    async execute(context, input) {
      if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
      if (!mbt.xIsValidId(input.postId ?? "") || !postText(input.text)) throw new ProviderRequestError(400, "X edit_post input is invalid");
      const account = await frozenAccount(context, input);
      const post = await publish(context, account, { text: input.text, editPostId: input.postId! });
      return { summary: `Edited post ${input.postId} → ${post.id} as @${account.username} (X account ${account.id})`, url: post.url };
    },
  },
  delete_post: {
    effect: "write", requires: [], parse: statement => parseXAction("delete_post", statement), prepare: prepareAccount,
    async execute(context, input) {
      if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
      if (!mbt.xIsValidId(input.postId ?? "")) throw new ProviderRequestError(400, "Name a valid X post ID");
      const account = await frozenAccount(context, input);
      await context.authorizeWrite();
      const payload = await capability(context).request(account, "DELETE", `/2/tweets/${input.postId}`);
      if (!mbt.xVerifyDeleteResponse(shieldJson(payload).json)) throw new ProviderRequestError(502, "X did not confirm post deletion");
      return { summary: `Deleted post ${input.postId} as @${account.username} (X account ${account.id})` };
    },
  },
  quote: writeAction(true),
  ...createXMediaActions({ prepareAccount, frozenAccount, postText, publish }),
  ...createXArticleActions({ capability, prepareAccount, frozenAccount }),
  ...createXAdsActions({ capability, prepareAccount, frozenAccount }),
};
