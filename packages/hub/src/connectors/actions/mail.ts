import type { ConnectorAction } from "../provider";
import { shieldDeliveryText } from "../event-format";
import { ProviderRequestError } from "../http";
import { callMailRelay, mailboxFromCredentials } from "../mail-relay-client";
import { asRecord, quoteRetrievedText, requireText, titleAndBody } from "./common";

const ADDRESS = /^[^\s@<>(),;:"\\[\]]{1,64}@[^\s@<>(),;:"\\[\]]{1,189}$/u;
const ADDRESS_IN_TEXT = /[^\s@<>(),;:"\\[\]]{1,64}@[^\s@<>(),;:"\\[\]]{1,189}/u;
const REQUIRED = ["email", "password", "imapHost"] as const;

const isValidFolder = (value: string) =>
  value.length >= 1 && value.length <= 200 && ![...value].some(c => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f);

const line = (value: unknown, max = 300) => shieldDeliveryText(String(value ?? "").slice(0, max).replace(/[\r\n\t]+/gu, " "));

const relay = (
  context: Parameters<ConnectorAction["execute"]>[0],
  op: Parameters<typeof callMailRelay>[1],
  payload?: Record<string, unknown>,
) => {
  if (!context.egress) throw new ProviderRequestError(503, "Mail relay is not configured on this Hub (CONNECTOR_MAIL_RELAY_URL / TOKEN)");
  return callMailRelay(context.egress, op, mailboxFromCredentials(context.credentials), payload);
};

const mailAction = (effect: ConnectorAction["effect"], parse: ConnectorAction["parse"], execute: ConnectorAction["execute"]): ConnectorAction =>
  ({ effect, requires: [...REQUIRED], parse, execute });

export const MAIL_ACTIONS: Record<string, ConnectorAction> = {
  list_folders: mailAction("read",
    s => s.target === "*" && !s.text.trim() ? {} : "use @mail:list_folders:*",
    async context => {
      const reply = await relay(context, "list_folders");
      const folders = Array.isArray(reply.folders) ? reply.folders.map(e => shieldDeliveryText(String(e))) : [];
      return { summary: `Mail folders:\n${quoteRetrievedText(folders.join("\n") || "(none)")}` };
    }),
  status: mailAction("read", s => {
    const folder = s.target === "*" ? "INBOX" : s.target;
    return isValidFolder(folder) && !s.text.trim() ? { folder } : "name a folder: @mail:status:INBOX";
  }, async (context, input) => {
    const r = await relay(context, "status", { folder: input.folder });
    return { summary: `Mail ${line(r.folder)}: ${Number(r.messages) || 0} messages, ${Number(r.unseen) || 0} unseen, uidNext ${Number(r.uidNext) || 0}` };
  }),
  search: mailAction("read", s => {
    const folder = s.target === "*" ? "INBOX" : s.target;
    return isValidFolder(folder) ? { folder, query: s.text.trim().slice(0, 500) } : "name a folder: @mail:search:INBOX [query]";
  }, async (context, input) => {
      const r = await relay(context, "search", { folder: input.folder, query: input.query || undefined });
      const lines = (Array.isArray(r.messages) ? r.messages : []).map(raw => {
        const item = asRecord(raw);
        return [item.uid, item.date, item.from, item.subject].map(v => line(v)).join("\t");
      });
      return {
        summary: `Mail in ${line(input.folder)}${input.query ? ` matching ${line(input.query)}` : ""} (uid, date, from, subject):\n`
          + quoteRetrievedText(lines.join("\n") || "(no messages)"),
      };
    }),
  read: mailAction("read", s => {
    const uid = Number(s.target);
    if (!Number.isInteger(uid) || uid < 1) return "name a uid from @mail:search: @mail:read:<uid> [folder]";
    const folder = s.text.trim() || "INBOX";
    return isValidFolder(folder) ? { uid: String(uid), folder } : "folder name is invalid";
  }, async (context, input) => {
    const r = await relay(context, "get", { uid: Number(input.uid), folder: input.folder });
    const header = [`uid ${r.uid}`, `from ${line(r.from)}`, r.replyTo ? `reply-to ${line(r.replyTo)}` : "", `to ${line(r.to)}`,
      `subject ${line(r.subject)}`, `date ${line(r.date)}`, r.messageId ? `message-id ${line(r.messageId)}` : ""].filter(Boolean).join("\n");
    return { summary: `${header}\n\n${quoteRetrievedText(shieldDeliveryText(String(r.text ?? "")), 8_000)}` };
  }),
  send: mailAction("write", s => {
    const to = s.target.trim();
    if (!ADDRESS.test(to)) return "name one recipient: @mail:send:<to> <subject>\\n<body>";
    const { title, body } = titleAndBody(requireText(s) ?? "");
    return title ? { to, subject: title, body } : "write the subject after the recipient";
  }, async (context, input) => {
    const r = await relay(context, "send", { to: input.to, subject: input.subject, text: input.body ?? "" });
    return { summary: `Sent mail to ${input.to}${r.messageId ? ` as ${line(r.messageId)}` : ""}.` };
  }),
  reply: mailAction("write", s => {
    const uid = Number(s.target);
    if (!Number.isInteger(uid) || uid < 1) return "name a uid from @mail:search: @mail:reply:<uid> <body>";
    const body = requireText(s);
    return body ? { uid: String(uid), body } : "write the reply after the uid";
  }, async (context, input) => {
    const orig = await relay(context, "get", { uid: Number(input.uid), folder: "INBOX" });
    const to = String(orig.replyTo || orig.from || "").match(ADDRESS_IN_TEXT)?.[0];
    if (!to) throw new ProviderRequestError(502, "original message has no reply address");
    const subject = /^re:/iu.test(String(orig.subject ?? "")) ? String(orig.subject) : `Re: ${String(orig.subject ?? "").slice(0, 240)}`;
    const r = await relay(context, "send", { to, subject, text: input.body, inReplyTo: orig.messageId, references: orig.messageId });
    return { summary: `Replied to uid ${input.uid} as ${line(r.messageId || to)}.` };
  }),
};

export async function verifyMail(credentials: Readonly<Record<string, string>>, _meter?: unknown, egress?: { origin: string; token: string }): Promise<void> {
  if (!egress) throw new ProviderRequestError(503, "Mail relay is not configured on this Hub");
  const reply = await callMailRelay(egress, "list_folders", mailboxFromCredentials(credentials));
  if (!Array.isArray(reply.folders)) throw new ProviderRequestError(502, "mail relay did not list folders");
}
