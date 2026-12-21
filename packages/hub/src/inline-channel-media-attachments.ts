import {
  attachmentKind,
  CHANNEL_MEDIA_SCHEME,
  channelMediaReferences,
  parseChannelMedia,
} from "@xmatrix/protocol";
import type { PostgresMessagePlacement } from "@xmatrix/db";

export interface InlineChannelMediaRef {
  readonly file: string;
  readonly contentHash: string;
  readonly mimeType: string;
  readonly name: string;
}

export interface InlineChannelMediaSizeReader {
  inlineChannelMediaSizes(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    contentHashes: readonly string[];
    placement?: PostgresMessagePlacement;
  }): Promise<ReadonlyMap<string, number>>;
}

const INLINE_CHANNEL_MEDIA_IMAGE_RE =
  /!\[((?:[^\]\\\n]|\\.)*)\]\(xmatrix:channel-media\/([0-9a-f]{64}\.[a-z0-9]{2,5})\)/gu;

function cleanAltName(rawAlt: string, fallbackFile: string): string {
  const unescaped = rawAlt
    .replace(/\\([[\]\\])/gu, "$1")
    .replace(/[\p{Cc}\r\n]+/gu, " ")
    .trim();
  if (!unescaped) return fallbackFile;
  return unescaped.length > 200 ? unescaped.slice(0, 200).trim() || fallbackFile : unescaped;
}

/**
 * Extracts inline `xmatrix:channel-media/<hash>.<ext>` media references from
 * Markdown body text, preserving image alt names and deduplicating by hash.
 */
export function extractInlineChannelMediaRefs(body: string): InlineChannelMediaRef[] {
  if (!body || !body.includes(CHANNEL_MEDIA_SCHEME)) return [];
  const seen = new Set<string>();
  const refs: InlineChannelMediaRef[] = [];
  const addRef = (file: string, rawAlt?: string) => {
    const parsed = parseChannelMedia(`${CHANNEL_MEDIA_SCHEME}${file}`);
    if (!parsed || seen.has(parsed.contentHash)) return;
    seen.add(parsed.contentHash);
    refs.push({
      file: parsed.file,
      contentHash: parsed.contentHash,
      mimeType: parsed.mimeType,
      name: rawAlt === undefined ? parsed.file : cleanAltName(rawAlt, parsed.file),
    });
  };

  for (const match of body.matchAll(INLINE_CHANNEL_MEDIA_IMAGE_RE)) {
    addRef(match[2] ?? "", match[1] ?? "");
  }
  for (const file of channelMediaReferences(body)) {
    addRef(file);
  }
  return refs;
}

export function inlineChannelMediaAttachmentId(file: string): string {
  return `cm-${file}`;
}

/**
 * Projects channel-held inline `xmatrix:channel-media/` references that are not
 * already listed in `message.attachments` into canonical attachment descriptors
 * backed by `attachmentAuthority` (`cm-<hash>.<ext>`), so Agents and
 * `xmatrix channel history` can download images pasted directly into live blocks.
 *
 * Fast path: performs zero DB queries when no message has unrepresented inline
 * channel-media references.
 */
export async function hydrateInlineChannelMediaAttachments(
  reader: InlineChannelMediaSizeReader,
  input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly placement?: PostgresMessagePlacement;
    readonly messages: readonly Record<string, unknown>[];
  },
): Promise<void> {
  const pending: Array<{
    readonly message: Record<string, unknown>;
    readonly existing: Record<string, unknown>[];
    readonly missing: InlineChannelMediaRef[];
  }> = [];
  const hashesToQuery = new Set<string>();

  for (const message of input.messages) {
    if (message.recalledAt || message.deletedAt) continue;
    const body = typeof message.body === "string" ? message.body : "";
    const refs = extractInlineChannelMediaRefs(body);
    if (refs.length === 0) continue;

    const existing = Array.isArray(message.attachments)
      ? message.attachments.filter(
          (item): item is Record<string, unknown> =>
            Boolean(item) && typeof item === "object" && !Array.isArray(item),
        )
      : [];
    const coveredHashes = new Set<string>();
    for (const att of existing) {
      if (typeof att.contentHash === "string" && att.contentHash) {
        coveredHashes.add(att.contentHash);
      }
      if (typeof att.id === "string" && att.id.startsWith("cm-")) {
        const parsed = parseChannelMedia(`${CHANNEL_MEDIA_SCHEME}${att.id.slice(3)}`);
        if (parsed) coveredHashes.add(parsed.contentHash);
      }
    }
    const missing = refs.filter((ref) => !coveredHashes.has(ref.contentHash));
    if (missing.length === 0) continue;

    for (const ref of missing) hashesToQuery.add(ref.contentHash);
    pending.push({ message, existing, missing });
  }

  if (hashesToQuery.size === 0) return;

  const sizes = await reader.inlineChannelMediaSizes({
    requestId: `${input.requestId}:inline-media`.slice(0, 200),
    spaceId: input.spaceId,
    channelId: input.channelId,
    contentHashes: [...hashesToQuery],
    ...(input.placement ? { placement: input.placement } : {}),
  });
  if (sizes.size === 0) return;

  for (const { message, existing, missing } of pending) {
    const messageId = typeof message.messageId === "string" ? message.messageId : "";
    const messageChannelId = typeof message.channelId === "string" && message.channelId
      ? message.channelId
      : input.channelId;
    const additions: Record<string, unknown>[] = [];
    for (const ref of missing) {
      const size = sizes.get(ref.contentHash);
      if (size === undefined) continue;
      additions.push({
        id: inlineChannelMediaAttachmentId(ref.file),
        name: ref.name,
        mimeType: ref.mimeType,
        size,
        contentHash: ref.contentHash,
        version: 1,
        channelId: messageChannelId,
        messageId,
        kind: attachmentKind(ref.mimeType, ref.name),
      });
    }
    if (additions.length > 0) {
      message.attachments = [...existing, ...additions];
    }
  }
}
