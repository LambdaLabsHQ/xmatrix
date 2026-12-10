/**
 * Inline rich-text marks for conversation and page previews.
 *
 * Delegates Markdown block/inline segmentation to `@xmatrix/protocol` so Hub,
 * live client updates, and rendered rows share one parser. HTML stays text —
 * message bodies are untrusted, and this never builds markup from them.
 */

import {
  inlinePreviewSegments,
  plainPreviewText,
  stripCommentHeaderForPreview,
  type PreviewMark,
  type PreviewSegment,
} from "@xmatrix/protocol";

export { inlinePreviewSegments, plainPreviewText };
export type { PreviewMark, PreviewSegment };

export interface ChannelPreviewSource {
  lastMessage?: { from: { label: string }; bodyPreview?: string } | null;
  topic?: string | null;
  summary?: string | null;
}

export type ChannelPreviewModel =
  | { kind: "plain"; text: string }
  | { kind: "rich"; label: string; body: string };

/** The row's second line: author and body when there is one, otherwise the channel's own line. */
export function channelPreviewModel(channel: ChannelPreviewSource): ChannelPreviewModel {
  const last = channel.lastMessage;
  if (last?.bodyPreview) return { kind: "rich", label: last.from.label, body: stripCommentHeaderForPreview(last.bodyPreview) };
  if (last) return { kind: "plain", text: last.from.label };
  return { kind: "plain", text: channel.topic || channel.summary || "No messages yet" };
}
