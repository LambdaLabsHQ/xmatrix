/**
 * A file sent with its message before its upload finished.
 *
 * Send is never held up by an upload: the message shows at once as pending,
 * its files drawn from the local copies with their progress, and it is
 * appended only once every file has landed, so nobody reading the channel
 * ever sees the words without the files they were sent with. The composer
 * hands over the run it already started; a failed file is uploaded again from
 * the same local file when the message is sent again.
 */
import type { ChannelAttachment } from "@xmatrix/protocol";

export type SentUploadState = {
  status: "reading" | "compressing" | "uploading" | "uploaded" | "failed";
  progress: number;
};

export type SentUpload = {
  /** The composer row id, which is also the id of `preview`. */
  readonly id: string;
  /** What the pending message shows meanwhile: the local file under its own name. */
  readonly preview: ChannelAttachment;
  /** A quality change of this draft attachment; when it fails the message keeps that one. */
  readonly replacesId?: string;
  state(): SentUploadState;
  subscribe(listener: () => void): () => void;
  /** The run in flight; rejects when it fails. */
  result(): Promise<ChannelAttachment>;
  /** Uploads the file again after a failure. */
  retry(): void;
  cancel(): void;
  /** Lets go of the local preview once nothing draws it. */
  release(): void;
  /** The composer's side of the run it hands over. */
  readonly handover: {
    update(patch: Partial<SentUploadState>): void;
    resolve(attachment: ChannelAttachment): void;
    reject(error: unknown): void;
  };
};

/**
 * The attachments the message is appended with, once every upload has landed:
 * the draft's own in their order, a quality change in place of what it changes,
 * then the files sent while still uploading. Throws when one of those failed.
 */
export async function settleSentUploads(
  attachments: readonly ChannelAttachment[],
  uploads: readonly SentUpload[],
): Promise<ChannelAttachment[]> {
  const results = await Promise.allSettled(uploads.map((upload) => upload.result()));
  const replaced = new Map<string, ChannelAttachment>();
  const added: ChannelAttachment[] = [];
  for (const [index, upload] of uploads.entries()) {
    const result = results[index];
    if (upload.replacesId) {
      if (result.status === "fulfilled") replaced.set(upload.replacesId, result.value);
      continue;
    }
    if (result.status === "rejected") throw new SentUploadFailed(upload.preview.name, result.reason);
    added.push(result.value);
  }
  return [...attachments.map((attachment) => replaced.get(attachment.id) ?? attachment), ...added];
}

/** Names the file; `reason` is the upload's own failure, which says why. */
export class SentUploadFailed extends Error {
  constructor(readonly fileName: string, readonly reason: unknown) {
    super(`Couldn't upload ${fileName}`);
    this.name = "SentUploadFailed";
  }
}
