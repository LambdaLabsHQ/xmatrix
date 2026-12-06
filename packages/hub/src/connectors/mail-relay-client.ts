import { ProviderRequestError, providerJson, providerUrl } from "./http";
import type { ProviderEgress } from "./provider-egress";

/*
 * Calls the Space's configured mail IMAP/SMTP relay (`deploy/mail-relay`).
 * Mailbox secrets stay in Hub credentials and ride in the JSON body for one
 * request; the relay must not store them.
 */

export interface MailMailboxCredentials {
  email: string;
  password: string;
  imapHost: string;
  smtpHost?: string;
  smtpPort?: number;
}

const ACTIONS = ["list_folders", "status", "search", "get", "send"] as const;
export type MailRelayAction = (typeof ACTIONS)[number];

export async function callMailRelay(
  egress: ProviderEgress,
  action: MailRelayAction,
  mailbox: MailMailboxCredentials,
  input: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  if (!ACTIONS.includes(action)) throw new ProviderRequestError(500, `unknown mail relay action ${action}`);
  const url = providerUrl(egress.origin, `v1/${action}`);
  const result = await providerJson(url, {
    method: "POST",
    headers: { authorization: `Bearer ${egress.token}` },
    json: { mailbox, ...input },
    timeoutMs: 28_000,
  });
  if (result.ok !== true || !result.data || typeof result.data !== "object" || Array.isArray(result.data)) {
    throw new ProviderRequestError(502, "mail relay did not confirm the action");
  }
  return result.data as Record<string, unknown>;
}

export function mailboxFromCredentials(credentials: Readonly<Record<string, string>>): MailMailboxCredentials {
  const email = credentials.email?.trim().toLowerCase() ?? "";
  const password = credentials.password ?? "";
  const imapHost = credentials.imapHost?.trim().toLowerCase() ?? "";
  const smtpHost = credentials.smtpHost?.trim().toLowerCase() || undefined;
  const smtpPort = credentials.smtpPort ? Number(credentials.smtpPort) : undefined;
  if (!email || !password || !imapHost) {
    throw new ProviderRequestError(401, "Save the mailbox email, app password and IMAP host");
  }
  return { email, password, imapHost, ...(smtpHost ? { smtpHost } : {}), ...(smtpPort ? { smtpPort } : {}) };
}
