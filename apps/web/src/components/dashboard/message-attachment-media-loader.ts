import { attachmentKind, playableMediaKind, type ChannelAttachment } from "@xmatrix/protocol";
import type { ProductMessageAttachmentMediaClient } from "@/lib/relay-v2/product-message-attachment-media";
import {
  clearMessageAttachmentMediaProgress,
  commitMessageAttachmentMedia,
  commitMessageAttachmentStreamUrl,
  invalidateMessageAttachmentStreamUrl,
  noteMessageAttachmentMediaProgress,
  resolvedMessageAttachmentMedia,
  type MessageAttachmentMediaStore,
} from "./message-attachment-media-store";
import {
  attachmentDownloadHref,
  attachmentSource,
  presentationAttachmentKind,
  relayV2AttachmentMediaIdentity,
} from "./workspace-shell-helpers";

/** Video and audio attachments stream via short-lived HTTP Range URLs instead of full-blob buffering. */
export function isStreamableMessageAttachment(attachment: ChannelAttachment): boolean {
  return (
    presentationAttachmentKind(attachment) === "video" ||
    playableMediaKind(attachment.mimeType, attachment.name) === "audio"
  );
}

/**
 * Only inline-rendered media resolves automatically on message mount: images
 * fetch bytes directly from the Hub, while video/audio mint lightweight stream
 * tickets. Generic files and unopened markdown wait until the user clicks them.
 */
export function shouldEagerlyResolveMessageAttachment(attachment: ChannelAttachment): boolean {
  return presentationAttachmentKind(attachment) === "image" || isStreamableMessageAttachment(attachment);
}

function isStreamTicketFallbackError(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return status === 404 || status === 405 || status === 503;
}

export interface ResolveMessageAttachmentContext {
  client: ProductMessageAttachmentMediaClient;
  mediaStore: MessageAttachmentMediaStore;
  token: string | null | undefined;
  channelId: string | undefined;
  messageId: string | undefined;
  onUpdate: () => void;
}

/**
 * Resolves a channel attachment into a playable/viewable attachment record.
 * Streamable video/audio mints a short-lived signed stream URL for instant
 * Range playback (falling back to blob download if the Hub does not yet serve
 * stream tickets); images and markdown hydrate a cached Blob URL directly from Hub.
 */
export async function resolveChannelAttachmentMedia(
  ctx: ResolveMessageAttachmentContext,
  attachment: ChannelAttachment,
): Promise<ChannelAttachment> {
  if (!ctx.messageId && attachmentSource(attachment)) return attachment;
  const identity = relayV2AttachmentMediaIdentity(attachment);
  if (!identity) return attachment;
  if (!ctx.mediaStore.active || ctx.mediaStore.released) throw new Error("Attachment view was closed");
  const resolved = resolvedMessageAttachmentMedia(ctx.mediaStore, identity);
  if (resolved) return resolved;

  let load = ctx.mediaStore.loads.get(identity);
  if (!load) {
    if (!ctx.token || !ctx.channelId || !ctx.messageId) {
      const reason = "Local attachment media is unavailable";
      ctx.mediaStore.failures.set(identity, reason);
      ctx.onUpdate();
      throw new Error(reason);
    }
    const ref = { channelId: ctx.channelId, messageId: ctx.messageId, attachmentId: attachment.id };
    const streamable = isStreamableMessageAttachment(attachment);
    load = (async () => {
      if (streamable) {
        try {
          const stream = await ctx.client.requestMediaStreamUrl(ctx.token!, ref);
          if (!ctx.mediaStore.active || ctx.mediaStore.released) throw new Error("Attachment view was closed");
          const next = {
            ...attachment,
            ...stream.attachment,
            kind: attachmentKind(stream.attachment.mimeType, stream.attachment.name),
            dataUrl: undefined,
            url: stream.url,
          } as ChannelAttachment;
          if (!commitMessageAttachmentStreamUrl(ctx.mediaStore, identity, next, stream.expiresAt)) {
            throw new Error("Attachment view was closed");
          }
          ctx.mediaStore.failures.delete(identity);
          return next;
        } catch (error) {
          if (!isStreamTicketFallbackError(error)) throw error;
        }
      }
      const result = await ctx.client.loadMessageAttachment(
        ctx.token!,
        ref,
        (received, total) => noteMessageAttachmentMediaProgress(
          ctx.mediaStore,
          identity,
          received,
          total ?? (attachment.size || null),
        ),
        { expectedSize: attachment.size },
      );
      if (!ctx.mediaStore.active || ctx.mediaStore.released) throw new Error("Attachment view was closed");
      const objectUrl = URL.createObjectURL(result.body);
      const next = {
        ...attachment,
        ...result.attachment,
        kind: attachmentKind(result.attachment.mimeType, result.attachment.name),
        dataUrl: undefined,
        url: objectUrl,
        localMediaBlob: result.body,
      } as ChannelAttachment;
      if (!commitMessageAttachmentMedia(ctx.mediaStore, identity, next, objectUrl, result.body.size)) {
        throw new Error("Attachment view was closed");
      }
      ctx.mediaStore.failures.delete(identity);
      return next;
    })().catch((err) => {
      if (!ctx.mediaStore.active || ctx.mediaStore.released) throw err;
      ctx.mediaStore.failures.set(identity, "attachment media load failed");
      throw err;
    }).finally(() => {
      ctx.mediaStore.loads.delete(identity);
      clearMessageAttachmentMediaProgress(ctx.mediaStore, identity);
    });
    ctx.mediaStore.loads.set(identity, load);
  }
  try {
    const next = await load;
    ctx.onUpdate();
    return next;
  } catch (err) {
    ctx.onUpdate();
    throw err;
  }
}

/**
 * Invalidates an expired/errored stream URL and mints a fresh one so `<video>`
 * or `<audio>` can seamlessly recover after a tab stays idle past ticket TTL.
 */
export async function recoverChannelAttachmentStreamMedia(
  ctx: ResolveMessageAttachmentContext,
  attachment: ChannelAttachment,
): Promise<ChannelAttachment | null> {
  const identity = relayV2AttachmentMediaIdentity(attachment);
  if (!identity || !ctx.mediaStore.streamExpiresAt.has(identity)) return null;
  // A late error from a second player must not invalidate its sibling's new ticket.
  const failedUrl = attachmentSource(attachment);
  if (!failedUrl || ctx.mediaStore.resolved.get(identity)?.url === failedUrl) {
    invalidateMessageAttachmentStreamUrl(ctx.mediaStore, identity);
  }
  try {
    return await resolveChannelAttachmentMedia(ctx, attachment);
  } catch {
    return null;
  }
}

/**
 * Resolves a browser-downloadable URL for an attachment. For Relay v2 files
 * without an in-memory Blob, prefers a signed stream URL with `?download=1`
 * so the browser streams the file straight to disk without JS Blob buffering.
 */
export async function resolveChannelAttachmentDownload(
  ctx: ResolveMessageAttachmentContext,
  attachment: ChannelAttachment,
): Promise<{ attachment: ChannelAttachment; href: string } | null> {
  if (!ctx.mediaStore.active || ctx.mediaStore.released) return null;
  const directSource = attachmentSource(attachment);
  if (directSource && (directSource.startsWith("blob:") || directSource.startsWith("data:"))) {
    return { attachment, href: directSource };
  }
  const identity = relayV2AttachmentMediaIdentity(attachment);
  if (identity) {
    const cached = resolvedMessageAttachmentMedia(ctx.mediaStore, identity);
    if (cached && attachmentSource(cached)) {
      return { attachment: cached, href: attachmentDownloadHref(cached) };
    }
    if (ctx.token && ctx.channelId && ctx.messageId) {
      try {
        const stream = await ctx.client.requestMediaStreamUrl(ctx.token, {
          channelId: ctx.channelId,
          messageId: ctx.messageId,
          attachmentId: attachment.id,
        });
        if (!ctx.mediaStore.active || ctx.mediaStore.released) return null;
        const ready = { ...attachment, ...stream.attachment, url: stream.url } as ChannelAttachment;
        return { attachment: ready, href: attachmentDownloadHref(ready) };
      } catch (error) {
        if (!isStreamTicketFallbackError(error)) throw error;
      }
    }
    const ready = await resolveChannelAttachmentMedia(ctx, attachment);
    const href = attachmentDownloadHref(ready);
    return href ? { attachment: ready, href } : null;
  }
  const href = attachmentDownloadHref(attachment);
  return href ? { attachment, href } : null;
}
