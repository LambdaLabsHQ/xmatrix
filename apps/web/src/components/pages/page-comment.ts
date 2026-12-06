import {
  isAddressableAgentInstance,
  isAutoLaunchSummonText,
  isLiveAgentStatus,
  pageReferenceToken,
  type AgentInvocationSelection,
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

export interface PageResolverInstance {
  readonly label?: string;
  readonly agentName: string;
  readonly status?: unknown;
  readonly rest?: unknown;
}

function resolverMentionName(instance: PageResolverInstance): string {
  return (instance.label || instance.agentName).trim();
}

/**
 * Picks the single addressable Agent in a Page discussion that should summarize
 * the conversation and crystallize its conclusions into the page:
 * idle live first, then busy live, then resting addressable, else `null` (`@auto`).
 */
export function selectPageDiscussionResolver(input: {
  readonly instances?: readonly PageResolverInstance[];
  readonly listedAgents?: ReadonlyArray<{ readonly name: string; readonly status?: unknown }>;
}): string | null {
  const addressable = (input.instances ?? []).filter(
    (inst) => isAddressableAgentInstance(inst) && resolverMentionName(inst).length > 0,
  );
  if (addressable.length > 0) {
    const idleLive = addressable.find((inst) => inst.status === "idle" || inst.status === "online");
    if (idleLive) return resolverMentionName(idleLive);
    const anyLive = addressable.find((inst) => isLiveAgentStatus(inst.status));
    if (anyLive) return resolverMentionName(anyLive);
    return resolverMentionName(addressable[0]!);
  }

  const listed = (input.listedAgents ?? []).filter((agent) => agent.name.trim().length > 0);
  if (listed.length > 0) {
    const idleListed = listed.find((agent) => agent.status === "idle" || agent.status === "online");
    if (idleListed) return idleListed.name.trim();
    const liveListed = listed.find((agent) => isLiveAgentStatus(agent.status));
    if (liveListed) return liveListed.name.trim();
  }

  return null;
}

/**
 * Formats the message sent into a Page discussion when a person initiates
 * resolution, asking AI to summarize, crystallize into the page, and resolve the link.
 */
export function formatPageDiscussionResolveMessage(input: {
  readonly pageId: string;
  readonly blockId?: string | null;
  readonly quote?: string | null;
  readonly linkId: string;
  readonly resolverAgentName?: string | null;
}): string {
  const mention = input.resolverAgentName?.trim() ? `@${input.resolverAgentName.trim()}` : "@auto";
  const pageRef = pageReferenceToken(input.pageId, input.blockId || null);
  const collapsedQuote = input.quote?.replace(/\s+/gu, " ").trim() ?? "";
  const quotePart = collapsedQuote ? `（围绕「${collapsedQuote}」）` : "";
  return `${mention} 发起解决：请总结这段讨论${quotePart}，将结论结晶写入 ${pageRef}，写完后标记该讨论已解决（link: ${input.linkId.trim()}）。`;
}

export interface PageCommentReplySummary {
  readonly authorLabel: string;
  readonly body: string;
}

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

/**
 * Formats the message sent into a promoted/co-writer Channel when initiating AI resolution
 * on an in-place Page comment.
 */
export function formatPageCommentResolveMessage(input: {
  readonly pageId: string;
  readonly blockId?: string | null;
  readonly quote?: string | null;
  readonly commentId: string;
  readonly body: string;
  readonly replies?: readonly PageCommentReplySummary[];
  readonly resolverAgentName?: string | null;
}): string {
  const resolver = input.resolverAgentName?.trim();
  const targetRef = pageReferenceToken(input.pageId, input.blockId || null);
  const snippet = input.quote?.replace(/\s+/gu, " ").trim();
  const threadLines = (input.replies ?? []).map((reply) => `- ${reply.authorLabel}: ${reply.body.trim()}`);
  const header = `${resolver ? `@${resolver}` : "@auto"} 发起解决：请结合这条页面原位评论${snippet ? `（围绕「${snippet}」）` : ""}「${input.body.trim()}」将结论结晶写入 ${targetRef}，写完后将该评论标记为已解决（comment: ${input.commentId.trim()}）。`;
  return threadLines.length > 0 ? `${header}\n\n原位回复：\n${threadLines.join("\n")}` : header;
}
