import {
  gmail_build_from_header, gmail_build_raw_message, gmail_decode_entities, gmail_extract_bodies,
  gmail_extract_links, gmail_extract_sender_address, gmail_file_headers, gmail_find_external_bodies,
  gmail_format_list_summary, gmail_format_message_line, gmail_format_message_text, gmail_format_receipt,
  gmail_html_to_text, gmail_parse_action, gmail_parse_send_as_aliases, gmail_plan_reply_headers,
  gmail_preview_json, gmail_resolve_sending_identity, gmail_summarize_draft, gmail_validate_path,
} from "#mbt/connectors_core";
import { shieldJson, shieldText, unshieldText, unshieldValue } from "../../mbt-json";
import type { UpstreamMeter } from "../../usage-cost-metering";
import { composioGet, composioPost, type ComposioBound } from "../composio";
import { MAX_MAIL_ATTACHMENT_BYTES, MAX_MAIL_ATTACHMENTS, validMailAttachment, type MailAttachment } from "../gmail-attachments";
import { mailboxCredentials, mayUseMailbox, parseMailboxes, type GmailMailbox } from "../gmail-mailboxes";
import { gmailReadPhase } from "../gmail-read-failure";
import { MAIL_SNAPSHOT_RESPONSE_BYTES, ProviderRequestError } from "../http";
import type { MailSnapshotLinks } from "../mail-snapshot-link";
import type { ConnectorAction } from "../provider";
import { record } from "../record";

const MESSAGE_ID = /^[0-9a-f]{8,32}$/u, DRAFT_ID = /^[A-Za-z0-9_-]{1,64}$/u;
const MAIL_SNAPSHOT: ComposioBound = { mailSnapshot: true, maxBytes: MAIL_SNAPSHOT_RESPONSE_BYTES, timeoutMs: 60_000 };
const SEARCH_LIMIT = 10, MAX_EXTERNAL_BODY = 2_000_000, EXTERNAL_BODY_RESPONSE_BYTES = 3 * 1024 * 1024;
const FULL_MESSAGE_RESPONSE: ComposioBound = { maxBytes: 4 * 1024 * 1024 };

function gmailPath(method: "GET" | "POST", path: string, upload = path === "/drafts/send"): string {
  const res = gmail_validate_path(method, path, upload);
  if (!res.ok) throw new ProviderRequestError(res.status, res.error);
  return res.payload_json;
}

const gmailGet = (credentials: Readonly<Record<string, string>>, path: string, query: Record<string, string> = {}, meter?: UpstreamMeter, bound?: ComposioBound) =>
  composioGet(credentials, gmailPath("GET", path), query, meter, bound);

/** @testonly */
export function decodeEntities(value: string): string {
  const { text, shielded } = shieldText(value);
  return unshieldText(gmail_decode_entities(text), shielded);
}

/** @testonly */
export function gmailBodies(payload: Record<string, unknown>): { plain?: string; html?: string; incomplete?: boolean } {
  const { json, shielded } = shieldJson(payload);
  return unshieldValue(JSON.parse(gmail_extract_bodies(json)) as { plain?: string; html?: string; incomplete?: boolean }, shielded);
}

/** @testonly */
export function htmlText(html: string): string {
  const { text, shielded } = shieldText(html);
  return unshieldText(gmail_html_to_text(text), shielded);
}

/** @testonly */
export function gmailLinks(bodies: { plain?: string; html?: string }): { url: string; label: string }[] {
  const p = shieldText(bodies.plain ?? ""), h = shieldText(bodies.html ?? "");
  return unshieldValue(JSON.parse(gmail_extract_links(p.text, h.text)) as { url: string; label: string }[], p.shielded || h.shielded);
}

/** @testonly */
export function gmailPreview(prepared: Record<string, string>): Record<string, string> {
  const { json, shielded } = shieldJson(prepared);
  return unshieldValue(JSON.parse(gmail_preview_json(json)) as Record<string, string>, shielded);
}

async function withExternalBodies(credentials: Readonly<Record<string, string>>, id: string, message: Record<string, unknown>, meter?: UpstreamMeter) {
  const refs = JSON.parse(gmail_find_external_bodies(shieldJson(record(message.payload)).json)) as Array<{ path: number[]; attachmentId: string }>;
  await Promise.all(refs.map(async ({ path, attachmentId }) => {
    const fetched = await gmailGet(credentials, `/messages/${id}/attachments/${attachmentId}`, {}, meter, { maxBytes: EXTERNAL_BODY_RESPONSE_BYTES });
    if (typeof fetched.data !== "string" || fetched.data.length > MAX_EXTERNAL_BODY * 2) return;
    let node = record(message.payload);
    for (const idx of path) node = record((Array.isArray(node.parts) ? node.parts : [])[idx]);
    record(node.body).data = fetched.data;
  }));
  return message;
}

function gmailMessageText(message: Record<string, unknown>, id: string, mailbox?: string): string {
  const { json, shielded } = shieldJson(message);
  const res = gmail_format_message_text(json, id, mailbox ?? "");
  if (!res.ok) throw new ProviderRequestError(res.status, res.error, (res.code || "unclassified") as ProviderRequestError["failureKind"]);
  return unshieldValue(res.payload_json, shielded);
}

export async function readGmailMessage(credentials: Readonly<Record<string, string>>, mailbox: GmailMailbox, id: string, meter?: UpstreamMeter): Promise<string> {
  if (!MESSAGE_ID.test(id)) throw new ProviderRequestError(400, "name a message id from @gmail:search");
  const scoped = mailboxCredentials(credentials, mailbox);
  const message = await gmailReadPhase("message", () => gmailGet(scoped, `/messages/${id}`, { format: "full" }, meter, FULL_MESSAGE_RESPONSE));
  const complete = await gmailReadPhase("external_body", () => withExternalBodies(scoped, id, message, meter));
  return gmailReadPhase("format", () => gmailMessageText(complete, id, mailbox.address));
}

function base64Lines(bytes: Uint8Array): Uint8Array[] {
  const enc = new TextEncoder(), lines: Uint8Array[] = [];
  for (let offset = 0; offset < bytes.byteLength; offset += 57 * 1024) {
    const chunk = bytes.subarray(offset, offset + 57 * 1024);
    let binary = "";
    for (let i = 0; i < chunk.byteLength; i += 8192) binary += String.fromCharCode(...chunk.subarray(i, i + 8192));
    lines.push(enc.encode(btoa(binary).replace(/.{1,76}/gu, "$&\r\n")));
  }
  return lines;
}

function gmailMixed(raw: string, files: { file: MailAttachment; bytes: Uint8Array }[]): Uint8Array {
  const message = atob(raw.replace(/-/gu, "+").replace(/_/gu, "/"));
  const split = message.indexOf("\r\n\r\n");
  if (split < 0) throw new ProviderRequestError(409, "the approved message is incomplete; ask again");
  const headers = message.slice(0, split).split("\r\n").filter(l => !/^(?:MIME-Version|Content-Type|Content-Transfer-Encoding):/iu.test(l));
  const boundary = `xmatrix-${crypto.randomUUID()}`, enc = new TextEncoder();
  const parts: Uint8Array[] = [
    enc.encode([...headers, "MIME-Version: 1.0", `Content-Type: multipart/mixed; boundary="${boundary}"`, "",
      `--${boundary}`, "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", ""].join("\r\n")),
    Uint8Array.from(message.slice(split + 4), ch => ch.charCodeAt(0)),
  ];
  for (const { file, bytes } of files) parts.push(enc.encode([`\r\n--${boundary}`, ...gmail_file_headers(file.name, file.mimeType), "", ""].join("\r\n")), ...base64Lines(bytes));
  parts.push(enc.encode(`\r\n--${boundary}--\r\n`));
  const whole = new Uint8Array(parts.reduce((total, p) => total + p.byteLength, 0));
  let offset = 0;
  for (const p of parts) { whole.set(p, offset); offset += p.byteLength; }
  return whole;
}

function gmailUpload(metadata: Record<string, unknown>, mime: Uint8Array): { bytes: Uint8Array; contentType: string } {
  const boundary = `xmatrix-${crypto.randomUUID()}`, enc = new TextEncoder();
  const head = enc.encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: message/rfc822\r\n\r\n`);
  const tail = enc.encode(`\r\n--${boundary}--\r\n`), bytes = new Uint8Array(head.length + mime.length + tail.length);
  bytes.set(head, 0); bytes.set(mime, head.length); bytes.set(tail, head.length + mime.length);
  return { bytes, contentType: `multipart/related; boundary=${boundary}` };
}

export function draftUpload(metadata: Record<string, unknown>, raw: string): { bytes: Uint8Array; contentType: string } {
  return gmailUpload(metadata, Uint8Array.from(atob(raw.replace(/-/gu, "+").replace(/_/gu, "/")), ch => ch.charCodeAt(0)));
}

type Context = Parameters<ConnectorAction["execute"]>[0];
interface SendAsAlias { address: string; name: string }

async function usableMailboxes({ credentials, caller }: Context, only?: string): Promise<GmailMailbox[]> {
  const mailboxes = parseMailboxes(credentials.mailboxes);
  if (!caller) throw new ProviderRequestError(403, "Gmail needs to know who is asking");
  const agent = caller.agent ? await caller.agent() : undefined;
  if (caller.agent && !agent) throw new ProviderRequestError(403, "this Agent's registration no longer authorizes its Run");
  const usable = mailboxes.filter(mb => mayUseMailbox(mb, { userId: caller.userId, ...(agent ? { agent } : {}) }));
  const chosen = only ? usable.filter(mb => mb.address === only.toLowerCase()) : usable;
  if (!chosen.length) throw new ProviderRequestError(403, only ? `${only} is not a connected Gmail mailbox you may use` : "no connected Gmail mailbox belongs to you; a Space admin assigns mailboxes in Apps → Gmail");
  return chosen;
}

async function sendAsAliases({ credentials, usage }: Context, mailbox: GmailMailbox): Promise<SendAsAlias[]> {
  const { json, shielded } = shieldJson(await gmailGet(mailboxCredentials(credentials, mailbox), "/settings/sendAs", {}, usage));
  const res = gmail_parse_send_as_aliases(json, mailbox.address);
  if (!res.ok) throw new ProviderRequestError(res.status, res.error);
  return unshieldValue(JSON.parse(res.payload_json) as SendAsAlias[], shielded);
}

async function sendingIdentity(context: Context, from: string): Promise<{ mailbox: GmailMailbox; alias?: SendAsAlias }> {
  const usable = await usableMailboxes(context), wanted = from.toLowerCase();
  if (!wanted) {
    if (usable.length > 1) throw new ProviderRequestError(400, "name the sending mailbox: from:<address> before the subject");
    return { mailbox: usable[0]! };
  }
  const own = usable.find(mb => mb.address === wanted);
  if (own) return { mailbox: own };
  const listed = await Promise.all(usable.map(async mailbox => ({ mailboxAddress: mailbox.address, aliases: await sendAsAliases(context, mailbox) })));
  const resolved = gmail_resolve_sending_identity(shieldJson({ from, listed }).json);
  if (!resolved.ok) throw new ProviderRequestError(resolved.status, resolved.error);
  const { mailboxAddress, aliasAddress, aliasName } = JSON.parse(resolved.payload_json) as { mailboxAddress: string; aliasAddress: string; aliasName: string };
  return { mailbox: usable.find(mb => mb.address === mailboxAddress)!, alias: { address: aliasAddress, name: aliasName } };
}

const senderFields = (mailbox: GmailMailbox, alias: SendAsAlias | undefined): Record<string, string> =>
  ({ from: alias?.address ?? mailbox.address, ...(alias ? { via: mailbox.address, fromName: alias.name } : {}), account: mailbox.account, owner: mailbox.owner });

async function findInMailboxes({ credentials, usage }: Context, mailboxes: GmailMailbox[], path: string, format: "full" | "metadata", missing: string) {
  for (const mailbox of mailboxes) {
    try {
      return { mailbox, found: await gmailGet(mailboxCredentials(credentials, mailbox), path, { format }, usage, format === "full" && path.startsWith("/messages/") ? FULL_MESSAGE_RESPONSE : undefined) };
    } catch (error) {
      if (!(error instanceof ProviderRequestError) || (error.status !== 404 && error.status !== 400)) throw error;
    }
  }
  throw new ProviderRequestError(404, missing);
}

async function attachmentFields(context: Context): Promise<Record<string, string>> {
  const sources = context.mailAttachments?.sources ?? [];
  if (!sources.length) return {};
  if (sources.length > MAX_MAIL_ATTACHMENTS) throw new ProviderRequestError(422, `attach at most ${MAX_MAIL_ATTACHMENTS} files to one email`);
  const files = await Promise.all(sources.map(s => context.mailAttachments!.inspect(s)));
  if (files.reduce((t, f) => t + f.size, 0) > MAX_MAIL_ATTACHMENT_BYTES) throw new ProviderRequestError(422, `Gmail sends at most ${MAX_MAIL_ATTACHMENT_BYTES / 1024 / 1024} MiB of attachments in one email`);
  return { attachments: `${files.length}: ${files.map(f => `${f.name} (${f.size} bytes)`).join("; ")}`, attachmentFiles: JSON.stringify(files) };
}

function approvedFiles(input: Record<string, string>): MailAttachment[] {
  if (!input.attachmentFiles) return [];
  let files: unknown;
  try { files = JSON.parse(input.attachmentFiles); } catch { files = undefined; }
  if (!Array.isArray(files) || !files.length || files.length > MAX_MAIL_ATTACHMENTS || !files.every(validMailAttachment)) {
    throw new ProviderRequestError(409, "the approved attachments are incomplete; ask again");
  }
  return files;
}

async function gmailSend(credentials: Readonly<Record<string, string>>, path: "/messages/send" | "/drafts/send",
  body: Parameters<typeof composioPost>[2], meter: UpstreamMeter | undefined, bound?: ComposioBound): Promise<string> {
  const sent = await composioPost(credentials, gmailPath("POST", path, path === "/drafts/send" || "binary" in body), body, meter, bound);
  if (typeof sent.id !== "string") throw new ProviderRequestError(502, "Google did not confirm the sent message");
  return sent.id.slice(0, 32).replace(/[\r\n\t]+/gu, " ");
}

async function sendSnapshot(staging: MailSnapshotLinks, credentials: Readonly<Record<string, string>>,
  path: "/messages/send" | "/drafts/send", upload: ReturnType<typeof gmailUpload>, meter: UpstreamMeter | undefined): Promise<string> {
  const staged = await staging.stage(upload.bytes, upload.contentType);
  try {
    return await gmailSend(credentials, path, { query: { uploadType: "multipart" }, binary: { url: staged.url, contentType: upload.contentType } }, meter, MAIL_SNAPSHOT);
  } finally {
    try { await staged.remove(); } catch { console.warn("Gmail upload snapshot cleanup failed"); }
  }
}

async function prepareSend(context: Context, input: Record<string, string>): Promise<Record<string, string>> {
  const { mailbox, alias } = await sendingIdentity(context, input.from ?? "");
  const headers: [string, string][] = [...(alias ? [["From", gmail_build_from_header(alias.address, alias.name)]] as [string, string][] : []), ["To", input.to!], ["Subject", input.subject!]];
  return { ...input, ...senderFields(mailbox, alias), ...await attachmentFields(context), raw: gmail_build_raw_message(JSON.stringify(headers), input.body!) };
}

async function prepareReply(context: Context, input: Record<string, string>): Promise<Record<string, string>> {
  const { mailbox, found: original } = await findInMailboxes(context, await usableMailboxes(context), `/messages/${input.id}`, "metadata", `none of your Gmail mailboxes has message ${input.id}`);
  const { json, shielded } = shieldJson({ original, mailboxAddress: mailbox.address });
  const planned = gmail_plan_reply_headers(json);
  if (!planned.ok) throw new ProviderRequestError(planned.status, planned.error);
  const plan = unshieldValue(JSON.parse(planned.payload_json) as { to: string; recipients: string[]; hasOtherRecipient: boolean; hasSelf: boolean; threadId: string; subject: string; messageId: string; references: string }, shielded);
  const alias = plan.hasOtherRecipient ? (await sendAsAliases(context, mailbox)).find(c => plan.recipients.includes(c.address)) : undefined;
  if (!alias && !plan.hasSelf) {
    throw new ProviderRequestError(409, `this message was sent to ${plan.recipients.join(", ") || "no listed address"}, not to ${mailbox.address}; add the address it was sent to as a verified send-as address of ${mailbox.address} in Gmail, or reply from the mailbox it was sent to`);
  }
  const headers: [string, string][] = [...(alias ? [["From", gmail_build_from_header(alias.address, alias.name)]] as [string, string][] : []),
    ["To", plan.to], ["Subject", plan.subject], ...(plan.messageId ? [["In-Reply-To", plan.messageId], ["References", plan.references]] as [string, string][] : [])];
  return { ...input, to: plan.to, subject: plan.subject, ...senderFields(mailbox, alias), threadId: plan.threadId, ...await attachmentFields(context), raw: gmail_build_raw_message(JSON.stringify(headers), input.body!) };
}

async function sendPrepared(context: Context, input: Record<string, string>): Promise<string> {
  const mailbox = (await usableMailboxes(context, input.via || input.from))[0]!;
  if (mailbox.account !== input.account || mailbox.owner !== input.owner) throw new ProviderRequestError(409, "the sending mailbox changed; ask again");
  if (input.via) {
    const alias = (await sendAsAliases(context, mailbox)).find(c => c.address === input.from);
    if (!alias || alias.name !== (input.fromName ?? "")) throw new ProviderRequestError(409, `${input.from} is no longer a verified send-as address of ${mailbox.address}; ask again`);
  }
  const files = approvedFiles(input);
  if (!files.length) {
    await context.authorizeWrite?.();
    return gmailSend(mailboxCredentials(context.credentials, mailbox), "/messages/send", { raw: input.raw!, ...(input.threadId ? { threadId: input.threadId } : {}) }, context.usage);
  }
  if (!context.mailAttachments) throw new ProviderRequestError(503, "the Hub cannot read Channel attachments for Gmail");
  if (!context.mailSnapshot) throw new ProviderRequestError(503, "the Hub has no staging for Gmail attachments (ATTACHMENT_BUCKET and HUB_URL)");
  const read: { file: MailAttachment; bytes: Uint8Array }[] = [];
  for (const file of files) read.push({ file, bytes: await context.mailAttachments.read(file) });
  const upload = gmailUpload(input.threadId ? { threadId: input.threadId } : {}, gmailMixed(input.raw!, read));
  await context.authorizeWrite?.();
  return sendSnapshot(context.mailSnapshot, mailboxCredentials(context.credentials, mailbox), "/messages/send", upload, context.usage);
}

function draftSummary(draft: Record<string, unknown>) {
  const { json, shielded } = shieldJson(draft);
  const res = gmail_summarize_draft(json);
  if (!res.ok) throw new ProviderRequestError(res.status, res.error);
  return unshieldValue(JSON.parse(res.payload_json) as { draftId: string; messageId: string; from: string; to: string; cc: string; bcc: string; subject: string; attachments: string[]; inline: string[]; body: string }, shielded);
}

async function requireDraftSender(context: Context, mailbox: GmailMailbox, from: string): Promise<void> {
  const sender = gmail_extract_sender_address(from, mailbox.address);
  if (sender !== mailbox.address && !(await sendAsAliases(context, mailbox)).some(a => a.address === sender)) {
    throw new ProviderRequestError(409, `the draft's sender ${sender} is not a verified Gmail send-as address of ${mailbox.address}`);
  }
}

async function prepareDraft(context: Context, input: Record<string, string>): Promise<Record<string, string>> {
  const { mailbox, found } = await findInMailboxes(context, await usableMailboxes(context), `/drafts/${input.draftId}`, "full", `none of your Gmail mailboxes has draft ${input.draftId}; list them with @gmail:drafts:*`);
  const s = draftSummary(found);
  if (!s.to && !s.cc && !s.bcc) throw new ProviderRequestError(422, `draft ${input.draftId} has no recipient`);
  await requireDraftSender(context, mailbox, s.from);
  return {
    ...input, draftId: s.draftId, messageId: s.messageId, mailbox: mailbox.address, account: mailbox.account, owner: mailbox.owner,
    from: s.from || mailbox.address, to: s.to, cc: s.cc, bcc: s.bcc, subject: s.subject, body: s.body,
    attachments: s.attachments.length ? `${s.attachments.length}: ${s.attachments.join("; ")}` : "none",
    inlineImages: s.inline.length ? `${s.inline.length}: ${s.inline.join("; ")}` : "",
  };
}

async function sendDraftPrepared(context: Context, input: Record<string, string>): Promise<string> {
  const mailbox = (await usableMailboxes(context, input.mailbox))[0]!;
  if (mailbox.account !== input.account || mailbox.owner !== input.owner) throw new ProviderRequestError(409, "the sending mailbox changed; ask again");
  const credentials = mailboxCredentials(context.credentials, mailbox);
  const message = record((await gmailGet(credentials, `/drafts/${input.draftId}`, { format: "raw" }, context.usage, MAIL_SNAPSHOT)).message);
  if (message.id !== input.messageId) throw new ProviderRequestError(409, `draft ${input.draftId} changed after it was approved; ask again`);
  if (typeof message.raw !== "string" || !message.raw) throw new ProviderRequestError(502, "Google did not return the draft's message");
  await requireDraftSender(context, mailbox, input.from!);
  await context.authorizeWrite?.();
  const threadId = typeof message.threadId === "string" && MESSAGE_ID.test(message.threadId) ? message.threadId : undefined;
  if (!context.mailSnapshot) throw new ProviderRequestError(503, "the Hub has no staging for large Gmail drafts (ATTACHMENT_BUCKET and HUB_URL)");
  return sendSnapshot(context.mailSnapshot, credentials, "/drafts/send", draftUpload({ id: input.draftId!, message: threadId ? { threadId } : {} }, message.raw), context.usage);
}

async function listPerMailbox(context: Context, input: Record<string, string>, kind: "messages" | "drafts",
  item: { id: RegExp; format: "full" | "metadata"; render: (found: Record<string, unknown>) => string }) {
  const mailboxes = await usableMailboxes(context, input.mailbox || undefined);
  const lines = await Promise.all(mailboxes.map(async (mailbox) => {
    const credentials = mailboxCredentials(context.credentials, mailbox);
    const result = await gmailGet(credentials, `/${kind}`, { maxResults: String(SEARCH_LIMIT), ...(input.query ? { q: input.query } : {}) }, context.usage);
    if (result[kind] !== undefined && !Array.isArray(result[kind])) throw new ProviderRequestError(502, `Google did not return a Gmail ${kind === "messages" ? "message" : "draft"} list`);
    const ids = ((result[kind] as unknown[] | undefined) ?? []).slice(0, SEARCH_LIMIT).map(v => String(record(v).id)).filter(id => item.id.test(id));
    const found = await Promise.all(ids.map(id => gmailGet(credentials, `/${kind}/${id}`, { format: item.format }, context.usage)));
    return found.map(entry => mailboxes.length > 1 ? `${mailbox.address}\t${item.render(entry)}` : item.render(entry));
  }));
  return { lines: lines.flat(), several: mailboxes.length > 1 };
}

const parseAction = (action: string): ConnectorAction["parse"] => (statement) => {
  const res = gmail_parse_action(action, statement.target, statement.text);
  return res.ok ? JSON.parse(res.payload_json) as Record<string, string> : res.error;
};

export const GMAIL_ACTIONS: Record<string, ConnectorAction> = {
  search: {
    effect: "read", requires: ["mailboxes"], parse: parseAction("search"),
    async execute(context, input) {
      const { lines, several } = await listPerMailbox(context, input, "messages", {
        id: MESSAGE_ID, format: "metadata",
        render: found => { const { json, shielded } = shieldJson(found); return unshieldValue(gmail_format_message_line(json), shielded); },
      });
      const { json, shielded } = shieldJson(lines);
      return { summary: unshieldValue(gmail_format_list_summary("messages", input.query ?? "", several, json), shielded) };
    },
  },
  read: {
    effect: "read", requires: ["mailboxes"], parse: parseAction("read"),
    async execute(context, input) {
      const { mailbox, found: message } = await findInMailboxes(context, await usableMailboxes(context), `/messages/${input.id}`, "full", `none of your Gmail mailboxes has message ${input.id}`);
      return { summary: gmailMessageText(await withExternalBodies(mailboxCredentials(context.credentials, mailbox), input.id!, message, context.usage), input.id!, mailbox.address) };
    },
  },
  send: {
    effect: "write", requires: ["mailboxes"], parse: parseAction("send"), prepare: prepareSend,
    async execute(context, input) {
      const frozen = input.raw ? input : await prepareSend(context, input);
      return { summary: gmail_format_receipt("send", shieldJson(frozen).json, await sendPrepared(context, frozen)) };
    },
  },
  drafts: {
    effect: "read", requires: ["mailboxes"], parse: parseAction("drafts"),
    async execute(context, input) {
      const { lines, several } = await listPerMailbox(context, input, "drafts", {
        id: DRAFT_ID, format: "full",
        render: found => { const d = draftSummary(found); return [d.draftId, d.from, d.to, d.subject, `${d.attachments.length} attachment(s)${d.inline.length ? `, ${d.inline.length} inline image(s)` : ""}`].join("\t"); },
      });
      const { json, shielded } = shieldJson(lines);
      return { summary: unshieldValue(gmail_format_list_summary("drafts", input.query ?? "", several, json), shielded) };
    },
  },
  send_draft: {
    effect: "write", requires: ["mailboxes"], parse: parseAction("send_draft"), prepare: prepareDraft,
    async execute(context, input) {
      const frozen = input.messageId ? input : await prepareDraft(context, input);
      return { summary: gmail_format_receipt("send_draft", shieldJson(frozen).json, await sendDraftPrepared(context, frozen)) };
    },
  },
  reply: {
    effect: "write", requires: ["mailboxes"], parse: parseAction("reply"), prepare: prepareReply,
    async execute(context, input) {
      const frozen = input.raw ? input : await prepareReply(context, input);
      return { summary: gmail_format_receipt("reply", shieldJson(frozen).json, await sendPrepared(context, frozen)) };
    },
  },
};

export async function verifyGmail(credentials: Readonly<Record<string, string>>, meter?: UpstreamMeter): Promise<void> {
  for (const mailbox of parseMailboxes(credentials.mailboxes)) {
    const profile = await gmailGet(mailboxCredentials(credentials, mailbox), "/profile", {}, meter);
    if (typeof profile.emailAddress !== "string") throw new ProviderRequestError(502, `Google did not confirm Gmail access for ${mailbox.address}`);
  }
}
