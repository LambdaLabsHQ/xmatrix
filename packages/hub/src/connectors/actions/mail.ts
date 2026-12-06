import type { ConnectorAction } from "../provider";
import { shieldDeliveryText } from "../event-format";
import { ProviderRequestError } from "../http";
import { callMailRelay, mailboxFromCredentials } from "../mail-relay-client";
import { quoteRetrievedText, requireText, titleAndBody } from "./common";

/*
 * Generic IMAP/SMTP mail through the Hub-held mailbox credentials and the
 * Cloud Run mail relay (docs/connectors/mail.md). Single mailbox per
 * connection in the first cut; multi-mailbox ownership follows Gmail's
 * account-list pattern next.
 */

const ADDRESS = /^[^\s@<>(),;:"\\[\]]{1,64}@[^\s@<>(),;:"\\[\]]{1,189}$/u;
const ADDRESS_IN_TEXT = /[^\s@<>(),;:"\\[\]]{1,64}@[^\s@<>(),;:"\\[\]]{1,189}/u;
const REQUIRED = ["email", "password", "imapHost"] as const;

function isValidFolder(value: string): boolean {
  if (value.length < 1 || value.length > 200) return false;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return false;
  }
  return true;
}

function line(value: unknown, max = 300): string {
  return shieldDeliveryText(String(value ?? "").slice(0, max).replace(/[\r\n\t]+/gu, " "));
}

function requireEgress(context: { egress?: { origin: string; token: string } }) {
  if (!context.egress) {
    throw new ProviderRequestError(503, "Mail relay is not configured on this Hub (CONNECTOR_MAIL_RELAY_URL / TOKEN)");
  }
  return context.egress;
}

export const MAIL_ACTIONS: Record<string, ConnectorAction> = {
  list_folders: {
    effect: "read",
    requires: [...REQUIRED],
    parse: (statement) => statement.target === "*" && !statement.text.trim() ? {} : "use @mail:list_folders:*",
    async execute(context) {
      const reply = await callMailRelay(requireEgress(context), "list_folders", mailboxFromCredentials(context.credentials));
      const folders = Array.isArray(reply.folders) ? reply.folders.map((entry) => shieldDeliveryText(String(entry))) : [];
      return { summary: `Mail folders:\n${quoteRetrievedText(folders.join("\n") || "(none)")}` };
    },
  },
  status: {
    effect: "read",
    requires: [...REQUIRED],
    parse(statement) {
      const folder = statement.target === "*" ? "INBOX" : statement.target;
      return isValidFolder(folder) && !statement.text.trim() ? { folder } : "name a folder: @mail:status:INBOX";
    },
    async execute(context, input) {
      const reply = await callMailRelay(requireEgress(context), "status", mailboxFromCredentials(context.credentials), {
        folder: input.folder,
      });
      return {
        summary: `Mail ${line(reply.folder)}: ${Number(reply.messages) || 0} messages, `
          + `${Number(reply.unseen) || 0} unseen, uidNext ${Number(reply.uidNext) || 0}`,
      };
    },
  },
  search: {
    effect: "read",
    requires: [...REQUIRED],
    parse(statement) {
      const folder = statement.target === "*" ? "INBOX" : statement.target;
      if (!isValidFolder(folder)) return "name a folder: @mail:search:INBOX [query]";
      return { folder, query: statement.text.trim().slice(0, 500) };
    },
    async execute(context, input) {
      const reply = await callMailRelay(requireEgress(context), "search", mailboxFromCredentials(context.credentials), {
        folder: input.folder,
        query: input.query || undefined,
      });
      const rows = Array.isArray(reply.messages) ? reply.messages : [];
      const lines = rows.map((raw) => {
        const item = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
        return [item.uid, item.date, item.from, item.subject].map((value) => line(value)).join("\t");
      });
      return {
        summary: `Mail in ${line(input.folder)}${input.query ? ` matching ${line(input.query)}` : ""} `
          + `(uid, date, from, subject):\n${quoteRetrievedText(lines.join("\n") || "(no messages)")}`,
      };
    },
  },
  read: {
    effect: "read",
    requires: [...REQUIRED],
    parse(statement) {
      const uid = Number(statement.target);
      if (!Number.isInteger(uid) || uid < 1) return "name a uid from @mail:search: @mail:read:<uid> [folder]";
      const folder = statement.text.trim() || "INBOX";
      return isValidFolder(folder) ? { uid: String(uid), folder } : "folder name is invalid";
    },
    async execute(context, input) {
      const reply = await callMailRelay(requireEgress(context), "get", mailboxFromCredentials(context.credentials), {
        uid: Number(input.uid),
        folder: input.folder,
      });
      const header = [
        `uid ${reply.uid}`,
        `from ${line(reply.from)}`,
        reply.replyTo ? `reply-to ${line(reply.replyTo)}` : "",
        `to ${line(reply.to)}`,
        `subject ${line(reply.subject)}`,
        `date ${line(reply.date)}`,
        reply.messageId ? `message-id ${line(reply.messageId)}` : "",
      ].filter(Boolean).join("\n");
      return { summary: `${header}\n\n${quoteRetrievedText(shieldDeliveryText(String(reply.text ?? "")), 8_000)}` };
    },
  },
  send: {
    effect: "write",
    requires: [...REQUIRED],
    parse(statement) {
      const to = statement.target.trim();
      if (!ADDRESS.test(to)) return "name one recipient: @mail:send:<to> <subject>\\n<body>";
      const text = requireText(statement);
      const { title, body } = titleAndBody(text ?? "");
      return title ? { to, subject: title, body } : "write the subject after the recipient";
    },
    async execute(context, input) {
      const reply = await callMailRelay(requireEgress(context), "send", mailboxFromCredentials(context.credentials), {
        to: input.to,
        subject: input.subject,
        text: input.body ?? "",
      });
      return { summary: `Sent mail to ${input.to}${reply.messageId ? ` as ${line(reply.messageId)}` : ""}.` };
    },
  },
  reply: {
    effect: "write",
    requires: [...REQUIRED],
    parse(statement) {
      const uid = Number(statement.target);
      if (!Number.isInteger(uid) || uid < 1) return "name a uid from @mail:search: @mail:reply:<uid> <body>";
      const body = requireText(statement);
      return body ? { uid: String(uid), body } : "write the reply after the uid";
    },
    async execute(context, input) {
      const original = await callMailRelay(requireEgress(context), "get", mailboxFromCredentials(context.credentials), {
        uid: Number(input.uid),
        folder: "INBOX",
      });
      const to = String(original.replyTo || original.from || "").match(ADDRESS_IN_TEXT)?.[0];
      if (!to) throw new ProviderRequestError(502, "original message has no reply address");
      const subject = /^re:/iu.test(String(original.subject ?? ""))
        ? String(original.subject)
        : `Re: ${String(original.subject ?? "").slice(0, 240)}`;
      const reply = await callMailRelay(requireEgress(context), "send", mailboxFromCredentials(context.credentials), {
        to,
        subject,
        text: input.body,
        inReplyTo: original.messageId,
        references: original.messageId,
      });
      return { summary: `Replied to uid ${input.uid} as ${line(reply.messageId || to)}.` };
    },
  },
};

/** Confirm IMAP login with a folder list through the relay. */
export async function verifyMail(
  credentials: Readonly<Record<string, string>>,
  _meter?: unknown,
  egress?: { origin: string; token: string },
): Promise<void> {
  if (!egress) throw new ProviderRequestError(503, "Mail relay is not configured on this Hub");
  const reply = await callMailRelay(egress, "list_folders", mailboxFromCredentials(credentials));
  if (!Array.isArray(reply.folders)) throw new ProviderRequestError(502, "mail relay did not list folders");
}
