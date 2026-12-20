"use client";

/**
 * A message's pictures where its words put them (inline-attachments.ts): `![name](attachment:<n>)` draws the
 * message's n-th attachment there, and pictures on adjacent lines are one row, wrapping when it runs out of room.
 * The message row says how an attachment is drawn, as it draws the ones under its words.
 */
import { createContext, useContext, type ReactNode } from "react";

import { documentMediaUrl } from "./inline-attachments";

export const DocumentChannelContext = createContext<string | undefined>(undefined);

export function DocumentFile({ src, children }: { src: string; children: ReactNode }) {
  const url = documentMediaUrl(useContext(DocumentChannelContext), src);
  return url ? <a href={url} download>{children}</a> : <span>{children}</span>;
}

export { messageUrlTransform } from "./page-doc-hast";

/** Draws the message's attachment at a 1-based place, or nothing when it has none there. */
export const MessagePicturesContext = createContext<((place: number | string) => ReactNode) | null>(null);

export function MessagePicture({ place, alt }: { readonly place: number | string; readonly alt: string }) {
  const draw = useContext(MessagePicturesContext);
  const drawn = draw?.(place);
  // Size lives on the attachment frame itself (12rem image / video player), so
  // inlined videos are not crushed to a square tile.
  return drawn
    ? <span className="message-picture block max-w-full min-w-0">{drawn}</span>
    : <span className="message-picture-missing">{alt}</span>;
}
