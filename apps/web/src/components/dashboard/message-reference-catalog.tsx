"use client";

/**
 * The channels this reader can see, for `#` completion in the composer and for
 * drawing `channel:<id>` chips in messages. It is the reader's own channel
 * list: a channel missing from it renders as one they cannot open.
 */
import { createContext, use, type ReactNode } from "react";
import type { ChannelSnapshot } from "@xmatrix/protocol";
import { shareByKey } from "../../lib/same-value";
import type { ChannelReferenceResolutionState } from "./channel-reference-resolver";

/** What a reference to a channel shows of it: what `#` completion and chips read. */
export type ChannelReference = Pick<ChannelSnapshot, "id" | "spaceId" | "name" | "topic" | "summary">;

export type MessageReferenceCatalog = {
  channels: readonly ChannelReference[];
  pages?: readonly { pageId: string; title: string; headRevision?: number }[];
  /**
   * When a channel was last active, read from the live list at the moment of asking, so `#` completion ranks
   * recent channels first while the references themselves stay the same between messages.
   */
  channelActivityMs: (channelId: string) => number;
  onOpenChannel: (channelId: string) => void;
  /** Request batched Hub resolution for a channel missing from the loaded catalog pages. */
  requestChannel?: (channelId: string) => void;
  /** Whether a channel missing from `channels` is still resolving or confirmed unavailable. */
  channelResolutionState?: (channelId: string) => ChannelReferenceResolutionState;
};

/**
 * The channels as references, keeping the ones that read the same: a message
 * changes its channel many times a minute and none of what a reference shows.
 * The same list comes back while every reference does.
 */
export function channelReferences(
  previous: readonly ChannelReference[],
  channels: readonly ChannelSnapshot[],
): readonly ChannelReference[] {
  return shareByKey(previous, channels.map(({ id, spaceId, name, topic, summary }) => ({ id, spaceId, name, topic, summary })),
    (reference) => reference.id);
}

const MessageReferenceCatalogContext = createContext<MessageReferenceCatalog | null>(null);

export function MessageReferenceCatalogProvider({ catalog, children }: {
  catalog: MessageReferenceCatalog | null;
  children: ReactNode;
}) {
  return <MessageReferenceCatalogContext.Provider value={catalog}>{children}</MessageReferenceCatalogContext.Provider>;
}

/** React's conditional use() subscribes only while a consumer needs a reference. */
export function useMessageReferenceCatalog(active = true): MessageReferenceCatalog | null {
  return active ? use(MessageReferenceCatalogContext) : null;
}
