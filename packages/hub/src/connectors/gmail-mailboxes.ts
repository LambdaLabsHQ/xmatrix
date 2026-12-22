import type { Env } from "../types";
import { upstreamMeter, type UpstreamMeter } from "../usage-cost-metering";
import type { AgentRegistrationIdentity } from "./agent-caller";
import type { ConnectorSubscriptionSync } from "./provider";
import { composioGet, deleteComposioAccount } from "./composio";
import { parseAccountList, serializeAccountList, type AccountListField } from "./account-list";
import { connectorCredentialRepository } from "./credentials";
import { ConnectorRemedy, ProviderRequestError } from "./http";
import { oauthClient } from "./oauth";

export interface GmailMailbox { account: string; address: string; owner: string }
export interface GmailCaller { userId: string; agent?: AgentRegistrationIdentity }

const MAILBOXES: AccountListField = {
  providerId: "gmail", field: "mailboxes",
  invalid: { status: 502, message: "the stored Gmail mailboxes are unreadable; reconnect Gmail" },
};
const ACCOUNT_ID = /^[A-Za-z0-9_-]{4,128}$/u;
const ADDRESS = /^[^\s@<>(),;:"\\[\]]{1,64}@[^\s@<>(),;:"\\[\]]{1,189}$/u;
const OWNER = /^(?:user:[A-Za-z0-9_.:-]{1,128}|agent:[^/\s]{1,300}\/[^/\s]{1,300}\/[^/\s]{1,300})$/u;
const PROFILE = "https://gmail.googleapis.com/gmail/v1/users/me/profile";

export function parseMailboxes(value: string | undefined): GmailMailbox[] {
  if (!value) throw new ConnectorRemedy(401, "Connect a Gmail mailbox first", { kind: "reconnect" });
  const mailboxes = parseAccountList(MAILBOXES, value, ({ account, address, owner }) =>
    typeof account === "string" && ACCOUNT_ID.test(account) && typeof address === "string" && ADDRESS.test(address)
      && typeof owner === "string" && OWNER.test(owner)
      ? { account, address: address.toLowerCase(), owner } : undefined,
  mailbox => mailbox.address);
  if (!mailboxes.length) throw new ProviderRequestError(MAILBOXES.invalid.status, MAILBOXES.invalid.message);
  return mailboxes;
}

export function serializeMailboxes(mailboxes: readonly GmailMailbox[]): string {
  const value = serializeAccountList(MAILBOXES, mailboxes.map(({ account, address, owner }) => ({ account, address, owner })), "Gmail mailboxes");
  if (!value) throw new ProviderRequestError(400, "a Gmail connection keeps at least one mailbox");
  return value;
}

export const agentMailboxOwner = (agent: AgentRegistrationIdentity): string =>
  `agent:${[agent.ownerUserId, agent.machineId, agent.harness].map(encodeURIComponent).join("/")}`;

export const mayUseMailbox = (mailbox: GmailMailbox, caller: GmailCaller): boolean =>
  mailbox.owner.startsWith("user:")
    ? caller.userId === mailbox.owner.slice("user:".length)
    : caller.agent !== undefined && agentMailboxOwner(caller.agent) === mailbox.owner;

export const GMAIL_SUBSCRIPTIONS: ConnectorSubscriptionSync = {
  async sync({ credentials, source, subscribed, actorUserId }) {
    if (!subscribed) return undefined;
    const owned = parseMailboxes(credentials.mailboxes).filter(m => m.owner === `user:${actorUserId}`);
    return owned.some(m => source === "*" || m.address === source) ? undefined
      : "only a mailbox's own member and their Agents subscribe its notifications";
  },
};

export const mailboxCredentials = (credentials: Readonly<Record<string, string>>, mailbox: GmailMailbox): Record<string, string> => ({
  composioApiKey: credentials.composioApiKey ?? "", composioAccountId: mailbox.account,
});

async function mailboxAddress(apiKey: string, account: string, meter: UpstreamMeter): Promise<string> {
  const profile = await composioGet({ composioApiKey: apiKey, composioAccountId: account }, PROFILE, {}, meter);
  const address = typeof profile.emailAddress === "string" ? profile.emailAddress.toLowerCase() : "";
  if (!ADDRESS.test(address)) throw new ProviderRequestError(502, "Google did not confirm the Gmail address");
  return address;
}

function apiKey(env: Env): string {
  const key = oauthClient(env, "gmail")?.clientSecret;
  if (!key) throw new ProviderRequestError(503, "Composio is not configured on this Hub");
  return key;
}

export async function addConnectedMailbox(env: Env, input: { spaceId: string; actorUserId: string; account: string }): Promise<Record<string, string>> {
  const key = apiKey(env);
  if (!ACCOUNT_ID.test(input.account)) throw new ProviderRequestError(400, "Composio did not confirm the Gmail sign-in; restart Connect");
  const meter = upstreamMeter(env, { spaceId: input.spaceId, connector: "gmail", action: "connect" });
  const address = await mailboxAddress(key, input.account, meter);
  const stored = await connectorCredentialRepository(env).resolveForAdmin({
    requestId: crypto.randomUUID(), spaceId: input.spaceId, providerId: "gmail", actorUserId: input.actorUserId,
  });
  const current = stored?.values.mailboxes ? parseMailboxes(stored.values.mailboxes) : [];
  const replaced = current.filter(m => m.address === address), kept = current.filter(m => m.address !== address);
  const owner = replaced[0]?.owner ?? `user:${input.actorUserId}`;
  let mailboxes: string;
  try {
    mailboxes = serializeMailboxes([...kept, { account: input.account, address, owner }]);
  } catch (error) {
    await deleteComposioAccount(key, input.account, meter);
    throw error;
  }
  for (const old of replaced) if (old.account !== input.account) await deleteComposioAccount(key, old.account, meter);
  return { mailboxes };
}

export async function listMailboxes(env: Env, input: { spaceId: string; actorUserId: string }): Promise<{ address: string; owner: string }[]> {
  const stored = await connectorCredentialRepository(env).resolveForAdmin({
    requestId: crypto.randomUUID(), spaceId: input.spaceId, providerId: "gmail", actorUserId: input.actorUserId,
  });
  return stored?.values.mailboxes ? parseMailboxes(stored.values.mailboxes).map(({ address, owner }) => ({ address, owner })) : [];
}

export async function updateMailbox(
  env: Env,
  input: { spaceId: string; actorUserId: string; address: string; owner: string | null },
): Promise<{ address: string; owner: string }[]> {
  if (input.owner !== null && !OWNER.test(input.owner)) {
    throw new ProviderRequestError(400, "owner is user:<member id> or agent:<owner>/<machine>/<harness>");
  }
  const repository = connectorCredentialRepository(env);
  const stored = await repository.resolveForAdmin({
    requestId: crypto.randomUUID(), spaceId: input.spaceId, providerId: "gmail", actorUserId: input.actorUserId,
  });
  const current = stored?.values.mailboxes ? parseMailboxes(stored.values.mailboxes) : [];
  const address = input.address.trim().toLowerCase(), target = current.find(m => m.address === address);
  if (!stored || !target) throw new ProviderRequestError(404, `${address || "that mailbox"} is not connected`);
  const next = input.owner === null
    ? current.filter(m => m !== target)
    : current.map(m => (m === target ? { ...m, owner: input.owner! } : m));
  if (input.owner === null) {
    await deleteComposioAccount(apiKey(env), target.account, upstreamMeter(env, { spaceId: input.spaceId, connector: "gmail", action: "mailbox_remove" }));
  }
  await repository.put({
    requestId: crypto.randomUUID(), spaceId: input.spaceId, providerId: "gmail", actorUserId: input.actorUserId,
    fields: { mailboxes: next.length ? serializeMailboxes(next) : null },
    expectedGrant: stored, policy: { allowed: ["mailboxes"] }, at: new Date().toISOString(),
  });
  return next.map(({ address: entry, owner }) => ({ address: entry, owner }));
}
