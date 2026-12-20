import type { ChannelAttachment } from "@xmatrix/protocol";
import type {
  MessageAttachmentMediaProgress,
  MessageAttachmentMediaStore,
} from "./message-attachment-media-store";
import type { MediaDownloadProgressSnapshot } from "./message-media-frame";
import {
  attachmentSource,
  presentationAttachmentKind,
  relayV2AttachmentMediaIdentity,
} from "./workspace-shell-helpers";

export interface ResolvedMessageAttachmentPresentation {
  readonly display: ChannelAttachment;
  readonly source: string;
  readonly mediaLoadFailed: boolean;
  readonly mediaProgress: MessageAttachmentMediaProgress | undefined;
  readonly width: number | undefined;
  readonly height: number | undefined;
}

export interface LiveBlockExistingAttachmentProjection {
  readonly id: string;
  readonly contentHash?: string;
  readonly name: string;
  readonly kind?: string;
  readonly mimeType?: string;
  readonly url?: string;
  readonly poster?: string;
  readonly width?: number;
  readonly height?: number;
  readonly downloadProgress?: MediaDownloadProgressSnapshot;
  readonly loadFailed?: boolean;
}

/**
 * Single authoritative attachment presentation projection shared by Read mode
 * (`MessageRow.renderAttachment`) and Edit mode (`LiveBlockEditor.existingAttachments`).
 */
export function resolveMessageAttachmentPresentation(
  attachment: ChannelAttachment,
  mediaStore: MessageAttachmentMediaStore,
): ResolvedMessageAttachmentPresentation {
  const mediaId = relayV2AttachmentMediaIdentity(attachment);
  const base = mediaId ? mediaStore.resolved.get(mediaId) ?? attachment : attachment;
  const display: ChannelAttachment = { ...base, kind: presentationAttachmentKind(base) };
  const source = attachmentSource(display);
  const mediaLoadFailed = mediaId ? mediaStore.failures.has(mediaId) : !source;
  const mediaProgress = mediaId ? mediaStore.progress.get(mediaId) : undefined;
  const decodedDimensions = source ? mediaStore.videoDimensions.get(source) : undefined;
  return {
    display,
    source,
    mediaLoadFailed,
    mediaProgress,
    width: decodedDimensions?.width ?? display.width,
    height: decodedDimensions?.height ?? display.height,
  };
}

export function buildLiveBlockExistingAttachments(
  attachments: readonly ChannelAttachment[] | undefined,
  mediaStore: MessageAttachmentMediaStore,
): LiveBlockExistingAttachmentProjection[] {
  return (attachments ?? []).map((attachment) => {
    const { display, source, mediaLoadFailed, mediaProgress, width, height } =
      resolveMessageAttachmentPresentation(attachment, mediaStore);
    return {
      id: display.id,
      ...(attachment.contentHash ? { contentHash: attachment.contentHash } : {}),
      name: display.name,
      kind: display.kind,
      mimeType: display.mimeType,
      url: source || undefined,
      ...(display.thumbnailUrl ? { poster: display.thumbnailUrl } : {}),
      ...(width !== undefined ? { width } : {}),
      ...(height !== undefined ? { height } : {}),
      ...(mediaProgress ? { downloadProgress: mediaProgress } : {}),
      ...(mediaLoadFailed ? { loadFailed: true } : {}),
    };
  });
}
