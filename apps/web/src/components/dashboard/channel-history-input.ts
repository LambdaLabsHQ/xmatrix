import type { ChannelMessage, HumanServerMessage } from "@xmatrix/protocol";
import { parseChannelContentRevision } from "../../lib/relay-v2/channel-content-revision";

type PageFields = Readonly<{
  channelId: string;
  messages: readonly ChannelMessage[];
  hasMore: boolean;
  historyHeadSequence?: number;
  contentRevision?: number;
}>;
type EditFields = Readonly<{ channelId: string; message: ChannelMessage; contentRevision?: number }>;

type HeadFields = Readonly<{ channelId: string; historyHeadSequence: number; contentRevision: number }>;
type RemovalFields = Readonly<{ channelId: string; messageId: string; contentRevision?: number }>;
type Inputs = { page: PageFields; edit: EditFields; head: HeadFields; removal: RemovalFields };

// The transport decoders own construction. A private slot survives neither
// object spread nor JSON serialization. Check the slot again at runtime for
// JavaScript callers, clones and erased TypeScript assertions.
const ingress = Symbol();
class Received<K extends keyof Inputs> {
  readonly #kind: K;
  readonly #fields: Inputs[K];
  constructor(key: typeof ingress, kind: K, fields: Inputs[K]) {
    if (key !== ingress) throw new TypeError("History input must come from the decoder");
    this.#kind = kind;
    Object.freeze(fields);
    this.#fields = fields;
    Object.freeze(this);
  }

  static read<K extends keyof Inputs>(
    input: Received<K>, kind: K,
  ): Inputs[K] {
    if (input.#kind !== kind) throw new TypeError("Wrong history input kind");
    return input.#fields;
  }
}

export type HistorySnapshot = Received<"page">;
export type HistoryEdit = Received<"edit">;
export type HistoryRemoval = Received<"removal">;
export const removalFields = (input: HistoryRemoval): RemovalFields => Received.read(input, "removal");
export type HistoryHead = Received<"head">;
export const headFields = (input: HistoryHead): HeadFields => Received.read(input, "head");
export const snapshotFields = (input: HistorySnapshot): PageFields => Received.read(input, "page");
export const editFields = (input: HistoryEdit): EditFields => Received.read(input, "edit");

type HistoryQuery = {
  before?: string;
  beforeSequence?: number;
  afterSequence?: number;
  beforePosition?: string;
  beforeMessageId?: string;
  senderKind?: string;
};

/** Only an unfiltered position tail or an explicit conditional replacement covers a window. */
export function decodeHistorySnapshot(
  channelId: string,
  wire: { messages: ChannelMessage[]; hasMore: boolean; contentAuthority?: unknown; historyHeadSequence?: number; unchanged?: boolean },
  query: HistoryQuery,
): HistorySnapshot | undefined {
  if (wire.unchanged === true || query.before !== undefined || query.beforeSequence !== undefined || query.afterSequence !== undefined
    || query.beforePosition !== undefined || query.beforeMessageId !== undefined || query.senderKind !== undefined) return undefined;
  if (!channelId || typeof wire.hasMore !== "boolean" || wire.messages.some(row => row.channelId !== channelId)) {
    throw new TypeError("History snapshot has no matching channel coverage");
  }
  const messages = wire.messages.map(row => Object.freeze(row));
  Object.freeze(messages);
  return new Received(ingress, "page", {
    channelId, messages, hasMore: wire.hasMore,
    contentRevision: parseChannelContentRevision(wire.contentAuthority),
    historyHeadSequence: wire.historyHeadSequence,
  });
}

export function decodeHistoryHead(frame: Extract<HumanServerMessage, { type: "channel_history" }>): HistoryHead {
  const contentRevision = parseChannelContentRevision(frame.contentAuthority);
  const head = frame.historyHeadSequence;
  if (frame.type !== "channel_history" || frame.unchanged !== true || contentRevision === undefined
    || head === undefined || !Number.isSafeInteger(head) || head < 0) {
    throw new TypeError("Missing conditional history confirmation");
  }
  return new Received(ingress, "head", { channelId: frame.channelId, historyHeadSequence: head, contentRevision });
}

export function decodeHistoryRemoval(frame: Extract<HumanServerMessage, { type: "channel_message_updated" }>): HistoryRemoval {
  if (frame.type !== "channel_message_updated" || frame.message.channelId !== frame.channelId
    || !frame.message.deletedAt || !frame.message.messageId) throw new TypeError("Invalid history removal");
  return new Received(ingress, "removal", {
    channelId: frame.channelId, messageId: frame.message.messageId,
    contentRevision: parseChannelContentRevision(frame.contentAuthority),
  });
}

export function decodeHistoryEdit(frame: Extract<HumanServerMessage, { type: "channel_message_updated" }>): HistoryEdit {
  if (frame.type !== "channel_message_updated" || frame.message.channelId !== frame.channelId || frame.message.deletedAt) {
    throw new TypeError("Invalid history edit");
  }
  return new Received(ingress, "edit", {
    channelId: frame.channelId,
    message: Object.freeze(frame.message),
    contentRevision: parseChannelContentRevision(frame.contentAuthority),
  });
}

export function requireSnapshot(page: { readonly snapshot?: HistorySnapshot }): HistorySnapshot {
  if (!page.snapshot) throw new TypeError("A partial history response cannot replace a window");
  return page.snapshot;
}
