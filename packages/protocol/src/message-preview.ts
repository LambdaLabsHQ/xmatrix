import {
  compactMessageBodyPreviewPlain,
  finalizeLabeledPreview,
  inlinePreviewSegmentsCore,
  plainPreviewText,
  prepareBodyForPreviewLabel,
  stripCommentHeaderForPreview,
} from "#mbt/preview";

export type PreviewMark = "text" | "strong" | "em" | "code" | "strike";
export interface PreviewSegment { mark: PreviewMark; text: string }

const IDENTITY_LABEL = (text: string): string => text;

export { plainPreviewText, stripCommentHeaderForPreview };

export function compactMessageBodyPreview(body: string, label: (text: string) => string = IDENTITY_LABEL): string {
  return label === IDENTITY_LABEL
    ? compactMessageBodyPreviewPlain(body)
    : finalizeLabeledPreview(label(prepareBodyForPreviewLabel(body)));
}

export function inlinePreviewSegments(source: string): PreviewSegment[] {
  return inlinePreviewSegmentsCore(source).map(({ mark, text }) => ({ mark: mark as PreviewMark, text }));
}
