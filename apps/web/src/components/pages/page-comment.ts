import {
  formatPageCommentResolveMessage as formatPageCommentResolveMessageProtocol,
  formatPageDiscussionResolveMessage as formatPageDiscussionResolveMessageProtocol,
  isAutoLaunchSummonText,
  pageReferenceToken,
  selectPageDiscussionResolver as selectPageDiscussionResolverProtocol,
  type AgentInvocationSelection,
  type CommentResolverCandidate,
  type PageCommentReplySummary,
} from "@xmatrix/protocol";

const MENTION = /(^|\s)[@＠]([\p{L}\p{N}_.:-]+)/gu;

/** An Agent live on the page, as the page's Agent listing gives it. */
export interface CommentTaker { name: string; conversationId: string; blockId: string }

/**
 * Who takes a comment that names nobody: the Agent already at work on the page, nearest the passage first. It is
 * that very Instance, addressed in its own conversation, so only one the reader can write in is offered.
 */
export function commentTaker<Agent extends CommentTaker>(onPage: readonly Agent[], blockId: string,
  reachable: (conversationId: string) => boolean): Agent | undefined {
  return onPage.filter((agent) => reachable(agent.conversationId))
    .sort((a, b) => Number(b.blockId === blockId) - Number(a.blockId === blockId))[0];
}

/**
 * Address the existing Instance in its own conversation. Without one, continue the section's editing
 * conversation when known. Only an explicit new Agent, or a comment with neither destination, starts work
 * in a new discussion. An Agent picked from the box's `@` list (`selections`, measured against `text`), and an
 * `@auto` or condition summon, ask for a new one: such a comment goes as written, with its picks.
 */
export function commentBody<Agent extends CommentTaker>(text: string, agents: readonly string[], taker?: Agent,
  live: readonly Agent[] = [], conversationId?: string, selections: readonly AgentInvocationSelection[] = []):
  { body: string; selections?: AgentInvocationSelection[]; taker?: Agent; conversationId?: string } {
  if (selections.length) return { body: text, selections: [...selections] };
  for (const match of text.matchAll(MENTION)) {
    const name = match[2]!.toLowerCase();
    const start = match.index! + match[1]!.length;
    if (isAutoLaunchSummonText(text.slice(start))) return { body: text };
    const matches = (agent: Agent) => agent.name.toLowerCase() === name
      || (!name.includes(":") && agent.name.split(":")[0]!.toLowerCase() === name);
    const named = taker && matches(taker) ? taker : live.find(matches);
    if (named) {
      return { body: `${text.slice(0, start)}@${named.name}${text.slice(match.index! + match[0].length)}`, taker: named };
    }
    if (agents.some((agent) => agent.toLowerCase() === name.split(":")[0])) return { body: text };
  }
  return taker ? { body: `@${taker.name} ${text}`, taker }
    : conversationId ? { body: text, conversationId } : { body: `@auto ${text}` };
}

export type PageResolverInstance = CommentResolverCandidate;
export type { PageCommentReplySummary };

/** Picks the single addressable Agent in a Page discussion (SSOT in `@xmatrix/protocol`). */
export const selectPageDiscussionResolver = selectPageDiscussionResolverProtocol;

/** Formats the crystallization request for a linked Page discussion (SSOT in `@xmatrix/protocol`). */
export const formatPageDiscussionResolveMessage = formatPageDiscussionResolveMessageProtocol;

/**
 * Formats the opening message when a person explicitly promotes an in-place Page comment
 * into a standalone Channel ("拆出频道"), preserving the anchored passage, source page link,
 * original comment, and every in-place reply.
 */
export function formatPromotedPageCommentMessage(input: {
  readonly pageId: string;
  readonly pageTitle: string;
  readonly blockId?: string | null;
  readonly sectionTitle?: string | null;
  readonly pageHref?: string | null;
  readonly quote?: string | null;
  readonly authorLabel: string;
  readonly body: string;
  readonly replies?: readonly PageCommentReplySummary[];
}): string {
  const place = input.sectionTitle?.trim()
    ? `${input.pageTitle} › ${input.sectionTitle.trim()}`
    : input.pageTitle;
  const pageRef = pageReferenceToken(input.pageId, input.blockId || null);
  const parts: string[] = [];
  const collapsedQuote = input.quote?.replace(/\s+/gu, " ").trim() ?? "";
  if (collapsedQuote) {
    parts.push(`> ${collapsedQuote}`);
  }
  parts.push(
    input.pageHref?.trim()
      ? `— [${place}](${input.pageHref.trim()}) (${pageRef})`
      : `— ${place} (${pageRef})`,
  );
  parts.push(`**${input.authorLabel}**: ${input.body.trim()}`);
  const replies = input.replies ?? [];
  if (replies.length > 0) {
    const thread = replies
      .map((reply) => `- **${reply.authorLabel}**: ${reply.body.trim()}`)
      .join("\n");
    parts.push(`原位回复：\n${thread}`);
  }
  return parts.join("\n\n");
}

/** Formats the crystallization request for an in-place Page comment (SSOT in `@xmatrix/protocol`). */
export const formatPageCommentResolveMessage = formatPageCommentResolveMessageProtocol;
