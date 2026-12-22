import { lowercaseHex, utf8ByteLength } from "@xmatrix/protocol";
import { handleRelayV2MessageAttachmentProductMedia, type RelayR2MessageAttachmentAuthority } from "../relay-r2-private-api";
import { postgresMessageAttachmentAuthorityRequest } from "../postgres-message-attachment-authority";
import { ProviderRequestError } from "./http";
import type { ConnectorCommandInput } from "./provider";

export const MAX_MAIL_ATTACHMENT_BYTES = 25 * 1024 * 1024;
export const MAX_MAIL_ATTACHMENTS = 20;
const REF = /^[A-Za-z0-9_.:-]{1,200}$/u;
const HASH = /^[a-f0-9]{64}$/u;
const MIME = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,126}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,126}$/u;

export interface MailAttachmentSource { messageId: string; attachmentId: string }
export interface MailAttachment extends MailAttachmentSource { name: string; mimeType: string; size: number; hash: string; version: number }
export interface MailAttachments {
  readonly sources: readonly MailAttachmentSource[];
  inspect(source: MailAttachmentSource): Promise<MailAttachment>;
  read(approved: MailAttachment): Promise<Uint8Array>;
}

export function validMailAttachment(value: unknown): value is MailAttachment {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const f = value as Record<string, unknown>;
  return typeof f.messageId === "string" && REF.test(f.messageId)
    && typeof f.attachmentId === "string" && REF.test(f.attachmentId)
    && typeof f.name === "string" && f.name.length > 0 && utf8ByteLength(f.name) <= 255 && !/\p{Cc}/u.test(f.name)
    && typeof f.mimeType === "string" && MIME.test(f.mimeType)
    && Number.isSafeInteger(f.size) && Number(f.size) > 0 && Number(f.size) <= MAX_MAIL_ATTACHMENT_BYTES
    && typeof f.hash === "string" && HASH.test(f.hash) && Number.isSafeInteger(f.version) && Number(f.version) >= 1;
}

const sameFile = (a: MailAttachment, b: MailAttachment): boolean =>
  a.messageId === b.messageId && a.attachmentId === b.attachmentId && a.name === b.name
  && a.mimeType === b.mimeType && a.size === b.size && a.hash === b.hash && a.version === b.version;

export function createMailAttachments(input: {
  channelId: string; actorUserId: string; sources: readonly MailAttachmentSource[];
  attachmentAuthority: RelayR2MessageAttachmentAuthority; bucket: R2Bucket | undefined;
}): MailAttachments {
  async function open(source: MailAttachmentSource): Promise<{ response: Response; file: MailAttachment }> {
    const { bucket } = input;
    if (!bucket) throw new ProviderRequestError(503, "the Hub cannot read Channel attachments for Gmail");
    if (!REF.test(source.messageId) || !REF.test(source.attachmentId)) {
      throw new ProviderRequestError(400, "an attachment of this command could not be identified");
    }
    let response: Response;
    try {
      response = await handleRelayV2MessageAttachmentProductMedia({
        request: new Request("https://hub.internal/api/relay-v2/message-attachments/product-media", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ channelId: input.channelId, messageId: source.messageId, attachmentId: source.attachmentId }),
        }),
        userId: input.actorUserId, requiredChannelId: input.channelId, attachmentAuthority: input.attachmentAuthority, bucket,
      });
    } catch {
      throw new ProviderRequestError(409, "an attachment of this command is no longer available to you; attach it again");
    }
    let name = "";
    try { name = decodeURIComponent(response.headers.get("x-xmatrix-attachment-name") ?? ""); } catch { /* invalid encoding */ }
    const mime = (response.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
    const file = {
      ...source, name, mimeType: MIME.test(mime) ? mime : "application/octet-stream",
      size: Number(response.headers.get("x-xmatrix-attachment-size")),
      hash: response.headers.get("x-xmatrix-content-hash") ?? "",
      version: Number(response.headers.get("x-xmatrix-attachment-version")),
    };
    if (!validMailAttachment(file)) {
      await response.body?.cancel();
      throw new ProviderRequestError(422,
        `an attachment must be a nonempty file of at most ${MAX_MAIL_ATTACHMENT_BYTES / 1024 / 1024} MiB with a name of at most 255 bytes`);
    }
    return { response, file };
  }
  return {
    sources: input.sources,
    async inspect(source) {
      const { response, file } = await open(source);
      await response.body?.cancel();
      return file;
    },
    async read(approved) {
      const { response, file } = await open(approved);
      if (!sameFile(file, approved)) {
        await response.body?.cancel();
        throw new ProviderRequestError(409, `attachment ${approved.name} changed after it was approved; ask again`);
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength !== approved.size || lowercaseHex(await crypto.subtle.digest("SHA-256", bytes)) !== approved.hash) {
        throw new ProviderRequestError(409, `attachment ${approved.name} changed after it was approved; ask again`);
      }
      return bytes;
    },
  };
}

type FileCommandInput = Pick<ConnectorCommandInput, "env" | "channelId" | "messageId" | "actorUserId" | "attachments">;

export const commandFiles = (input: FileCommandInput): MailAttachments =>
  createMailAttachments({
    channelId: input.channelId, actorUserId: input.actorUserId, bucket: input.env.RELAY_PAYLOAD_BUCKET,
    sources: (input.attachments ?? []).map(a => ({ messageId: input.messageId, attachmentId: a.id })),
    attachmentAuthority: request => postgresMessageAttachmentAuthorityRequest(input.env, request),
  });

export const commandMailAttachments = (actionId: string, input: FileCommandInput): MailAttachments | undefined =>
  actionId === "send" || actionId === "reply" ? commandFiles(input) : undefined;
