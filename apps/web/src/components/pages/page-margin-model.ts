import { faceOfSender, type FaceOf, type LiveAgentStatus, type PageConversation, type PageLink }
  from "@xmatrix/protocol";

/**
 * Which conversations sit beside a page, where, and in what order
 * (docs/design/pages-live-document.md §4.4). Pure, so the margin, the
 * headings and the footers all read one derivation.
 */

/** How long a conversation stays active after anything last happened in it. */
export const MARGIN_ACTIVE_MS = 24 * 60 * 60 * 1000;

/** An Agent live in a conversation, by its face: its harness's when this client knows it, else its Instance's. */
export interface MarginAgent {
  instanceId: string;
  name: string;
  status: LiveAgentStatus;
  face: FaceOf;
}

/** How an Agent's state reads on a conversation row: working on a turn, or there and idle. */
export function agentState(status: MarginAgent["status"]): string {
  return status === "busy" ? "Working" : "Idle";
}

/** A conversation's newest message: whose face it is, their name, and what it said. */
export interface MarginMessage {
  face: FaceOf;
  label: string;
  bodyPreview: string;
  sentAt: string;
}

/** A message as the listing gives it, by its sender's face (`faceOfSender`): a person and an Agent by their ids. */
export function listedMessage(message: PageConversation["lastMessage"]): MarginMessage | null {
  return message ? { face: faceOfSender(message.from), label: message.from.label, bodyPreview: message.bodyPreview,
    sentAt: message.sentAt } : null;
}

/** The Agents the listing gives, by their Instances' faces. */
export function listedAgents(agents: PageConversation["agents"]): MarginAgent[] {
  return agents.map(({ instanceId, name, status, harness }) => ({ instanceId, name, status,
    face: { kind: "agent", name, harness: harness ?? null, id: instanceId } }));
}

export interface MarginConversation {
  conversationId: string;
  name: string | null;
  /**
   * Where it sits: `text:<linkId>` beside a discussion's passage,
   * `block:<blockId>` beside a section's heading, or `page` beside the title.
   */
  anchor: string;
  blockId: string;
  /** An open discussion's passage, and the link that resolves it. */
  quote: string | null;
  linkId: string | null;
  lastMessage: MarginMessage | null;
  agents: MarginAgent[];
  unread: number;
  activityAt: string;
  /** In the margin now; otherwise it has sunk into its section's footer and the conversation list. */
  live: boolean;
  /** A discussion whose outcome is written into the page. */
  resolved: boolean;
}

/** What this client already knows live about a conversation; newer facts win over the page's listing. */
export interface LiveConversation {
  name?: string | null;
  lastMessage?: MarginMessage | null;
  agents?: MarginAgent[];
  headSequence?: number;
  readSequence?: number;
}

/** A discussion's passage first, then a section, then the whole page. */
function placement(link: PageLink): number {
  if (link.anchor && !link.resolvedAt) return 0;
  return link.blockId ? 1 : 2;
}

export function anchorOf(link: PageLink): string {
  if (link.anchor && !link.resolvedAt) return `text:${link.linkId}`;
  return link.blockId ? `block:${link.blockId}` : "page";
}

function newest<T extends { sentAt: string } | null | undefined>(left: T, right: T): T {
  if (!left) return right;
  if (!right) return left;
  return Date.parse(right.sentAt) > Date.parse(left.sentAt) ? right : left;
}

function later(left: string, right: string | undefined): string {
  return right && Date.parse(right) > Date.parse(left) ? right : left;
}

/**
 * One entry per conversation linked to the page, placed by its most specific
 * link. `conversations` is the page's listing of them for this reader; a link
 * whose conversation the listing leaves out is one the reader cannot open.
 * An older Hub lists none, and then every link still shows, by what is known.
 */
export function marginConversations(input: {
  links: readonly PageLink[];
  conversations?: readonly PageConversation[];
  live?: (conversationId: string) => LiveConversation | null;
  now: number;
}): MarginConversation[] {
  const listed = input.conversations ? new Map(input.conversations.map((item) => [item.conversationId, item])) : null;
  const byConversation = new Map<string, PageLink[]>();
  for (const link of input.links) {
    const links = byConversation.get(link.conversationId) ?? [];
    links.push(link);
    byConversation.set(link.conversationId, links);
  }
  const out: MarginConversation[] = [];
  for (const [conversationId, links] of byConversation) {
    const summary = listed ? listed.get(conversationId) : null;
    if (listed && !summary) continue;
    const link = [...links].sort((a, b) => placement(a) - placement(b))[0]!;
    const live = input.live?.(conversationId) ?? null;
    const lastMessage = newest(listedMessage(summary?.lastMessage ?? null), live?.lastMessage ?? null);
    const head = Math.max(summary?.headSequence ?? 0, live?.headSequence ?? 0);
    const read = Math.max(summary?.readSequence ?? 0, live?.readSequence ?? 0);
    // Someone who never opened it has nothing unread there; it is not theirs to catch up on.
    const unread = read > 0 ? Math.max(0, head - read) : 0;
    const agents = live?.agents ?? listedAgents(summary?.agents ?? []);
    const activityAt = later(later(summary?.activityAt ?? link.lastSeenAt, link.lastSeenAt), lastMessage?.sentAt);
    const discussion = placement(link) === 0;
    out.push({
      conversationId,
      name: live?.name || summary?.name || null,
      anchor: anchorOf(link),
      blockId: link.blockId,
      quote: discussion ? link.anchor!.quote : null,
      linkId: link.resolvedAt ? null : link.linkId,
      lastMessage,
      agents,
      unread,
      activityAt,
      live: discussion || agents.length > 0 || unread > 0 || input.now - Date.parse(activityAt) < MARGIN_ACTIVE_MS,
      resolved: !discussion && links.some((item) => Boolean(item.resolvedAt)),
    });
  }
  return out;
}
