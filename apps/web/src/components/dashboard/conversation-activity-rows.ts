import {
  workTraceAttachmentSlot,
} from "@xmatrix/core-mbt";
import {
  channelActivityOf, connectorReceiptFixesOf, githubPullRequestFactOf, githubWorkflowRunFactOf,
  isRetiredPlanActivity, messageExternalAppSource, parseConnectorInvocation, parseConnectorReceipt,
  parseLegacyGitHubWorkflowRunBody,
  type ChannelActivity, type GitHubPullRequestFact, type GitHubWorkflowRunFact,
} from "@xmatrix/protocol";
import type { GitHubSlipEntry, TimelineItem } from "./workspace-shell-message-model";

function exhaustive(value: never): never {
  throw new Error(`Unhandled GitHub fact: ${JSON.stringify(value)}`);
}

/**
 * How a conversation reads (docs/design/conversation-activity.md §4.1).
 *
 * Talk stays whole. A stretch of bare pull request facts reads as one slip.
 * A message that directly follows its sender's own message drops the
 * repeated header.
 */

/** Messages from one sender this close together read as one turn of talk. */
export const CONTINUATION_WINDOW_MS = 10 * 60 * 1000;

export function timelineItemActivity(item: TimelineItem): ChannelActivity | undefined {
  return channelActivityOf(item.metadata);
}

/**
 * A pull request fact GitHub reported (CI verdict, merge, close, a person's
 * review or comment). Not a message: the timeline draws it on its pull
 * request's line, or, with a person's words, as a line over those words.
 */
export function timelineItemGitHubFact(item: TimelineItem): GitHubPullRequestFact | undefined {
  if (item.senderKind !== "app" || item.recalledAt) return undefined;
  return githubPullRequestFactOf(item.metadata);
}

type PullRequestRef = { repository: string; number: number; url: string };

/**
 * The pull request an entry is a bare fact about: a Run's "opened", or
 * GitHub's CI verdict, merge or close. A review or comment carries a
 * person's words and is never folded away.
 */
export function timelineItemPullRequest(item: TimelineItem): PullRequestRef | undefined {
  if (!item.messageId || item.sendStatus || item.isEvent) return undefined;
  const activity = timelineItemActivity(item);
  if (activity?.kind === "pull_request" && !item.recalledAt) {
    return { repository: activity.repository, number: activity.number, url: activity.url };
  }
  const fact = timelineItemGitHubFact(item);
  if (!fact) return undefined;
  switch (fact.event) {
    case "status":
    case "subscribed":
    case "ci_passed":
    case "ci_failed":
    case "merged":
    case "closed":
      return { repository: fact.repository, number: fact.number, url: fact.url };
    case "reviewed":
    case "commented":
      return undefined;
    default:
      return exhaustive(fact);
  }
}

/**
 * The verdict or handoff of a workflow run the conversation followed: GitHub's
 * bare fact, drawn on the same slip as its pull request facts, not as talk.
 * Reads typed Hub metadata first and falls back to the legacy prose parser for
 * historical `app:github:run:` messages stored before metadata was added.
 */
export function timelineItemWorkflowRun(item: TimelineItem): GitHubWorkflowRunFact | undefined {
  if (item.senderKind !== "app" || item.recalledAt || item.sendStatus || item.isEvent) return undefined;
  const fact = githubWorkflowRunFactOf(item.metadata);
  if (fact) return fact;
  if (!item.messageId?.startsWith("app:github:run:")) return undefined;
  return parseLegacyGitHubWorkflowRunBody(item.body);
}

function pullRequestKey(ref: PullRequestRef): string {
  return `${ref.repository.toLowerCase()}#${ref.number}`;
}

/** The narrowest sender identity: two Instances of one Agent are different work. */
function actorKey(item: TimelineItem): string | undefined {
  if (!item.senderId) return undefined;
  return item.senderKind === "agent"
    ? `${item.senderId}#${item.senderInstanceId ?? ""}`
    : `${item.senderKind ?? "user"}:${item.senderId}`;
}

/**
 * A runtime plan entry stored before plans were retired: stale progress the
 * Agent's own messages already say, so the timeline leaves it out.
 */
function retiredActivity(item: TimelineItem): boolean {
  return Boolean(item.messageId) && isRetiredPlanActivity(item.metadata);
}

/** The header tags a message carries, by the key its tag is drawn with. */
function headerTags(item: TimelineItem): Map<string, string> {
  const tags = new Map<string, string>([
    ["branch", item.senderGitBranch ?? ""],
    ["owner", item.senderOwnerLabel ?? ""],
    ["machine", [item.senderMachineLabel, item.senderMachineId, item.senderMachineOwnerUserId].join("|")],
    ["goal", `${item.senderGoal?.objective ?? ""}|${item.senderGoal?.status ?? ""}`],
  ]);
  for (const chip of item.senderStatusChips ?? []) {
    const key = chip.id.toLowerCase();
    // Compare models by their runtime id when known so resolving a raw id to
    // its catalog display name mid-turn is never shown as a model switch.
    tags.set(key, key === "model" && item.senderModelId ? item.senderModelId : (chip.value ?? ""));
  }
  return tags;
}

/** Keys of the tags that differ between two messages, sorted. */
function changedTags(previous: TimelineItem, next: TimelineItem): string[] {
  const before = headerTags(previous);
  const after = headerTags(next);
  const keys = new Set([...before.keys(), ...after.keys()]);
  return [...keys].filter((key) => (before.get(key) ?? "") !== (after.get(key) ?? "")).sort();
}

/** Same sender moments later on the same day: everything continuation asks but the tags. */
function sameTurn(previous: TimelineItem, item: TimelineItem): boolean {
  if (previous.isEvent || item.isEvent) return false;
  // Keep the source visible when the person switches between xMatrix and an
  // outside app, or between two apps. It is attribution, not another identity.
  const before = messageExternalAppSource(previous.metadata);
  const after = messageExternalAppSource(item.metadata);
  if (before?.clientId !== after?.clientId || before?.name !== after?.name) return false;
  // A send that failed, or whose result is unknown, says so in its header.
  if (item.sendStatus === "unconfirmed" || item.sendStatus === "failed") return false;
  // A provenance badge or a link origin is part of what the reader must see.
  if (item.provenance || item.linkOrigin || item.reservedSystemAgent || previous.reservedSystemAgent) {
    return false;
  }
  const key = actorKey(item);
  if (!key || key !== actorKey(previous)) return false;
  const gap = Date.parse(item.sentAt) - Date.parse(previous.sentAt);
  if (!Number.isFinite(gap) || gap < 0 || gap > CONTINUATION_WINDOW_MS) return false;
  // The timeline has no day dividers: a header's timestamp is what says a new
  // day began, so a turn that crosses local midnight starts a new header.
  return new Date(item.sentAt).toDateString() === new Date(previous.sentAt).toDateString();
}

/** Whether a message can drop its avatar and header under the row above. */
export function continuesPrevious(previous: TimelineItem | undefined, item: TimelineItem): boolean {
  if (!previous) return false;
  return sameTurn(previous, item) && changedTags(previous, item).length === 0;
}

/**
 * The tags that brought a header back within one sender's turn: the previous
 * message of the same Instance, past any fold of its own activity, is moments
 * old, but a tag changed. The header names what changed so it is not read as
 * a repeat: only the changed tags, each as its old value → new value (user
 * 2026-10-09: 签变了能否有个更好的 UX 提示 / 搞个箭头那种，其他的签没必要显示).
 */
export function retaggedFrom(
  rows: readonly TimelineItem[],
  item: TimelineItem,
): { keys: string[]; previous: TimelineItem } | undefined {
  let index = rows.length - 1;
  while (index >= 0 && rows[index]!.folded && actorKey(rows[index]!) === actorKey(item)) index -= 1;
  const previous = rows[index];
  if (!previous || previous.folded || !sameTurn(previous, item)) return undefined;
  const keys = changedTags(previous, item);
  return keys.length > 0 ? { keys, previous } : undefined;
}

function foldRow(items: TimelineItem[]): TimelineItem {
  const first = items[0]!;
  const last = items[items.length - 1]!;
  const sequences = items
    .map((item) => item.sequence)
    .filter((sequence): sequence is number => typeof sequence === "number" && Number.isFinite(sequence));
  return {
    // Keyed by the run's first entry, so appending to it keeps the row.
    id: `fold:${first.id}`,
    channelId: first.channelId,
    ...(sequences.length > 0 ? { sequence: Math.max(...sequences) } : {}),
    author: last.author,
    body: foldSummary(items).segments.join(" · "),
    sentAt: first.sentAt,
    face: last.face,
    own: last.own,
    senderKind: last.senderKind,
    senderId: last.senderId,
    senderInstanceId: last.senderInstanceId,
    folded: items,
  };
}

/** The command a connector receipt answers, when the item is a receipt the Hub wrote. */
function connectorReceiptCommandId(item: TimelineItem): string | undefined {
  if (item.senderKind !== "app" || item.provenance !== "system_fact" || item.recalledAt) return undefined;
  const commandId = item.replyToMessageId ?? item.replyTo?.messageId;
  return commandId && parseConnectorReceipt(item.body) ? commandId : undefined;
}

/**
 * Receipts for connector commands loaded in the same timeline, oldest first, keyed by their command:
 * the command draws its result right after its `@`, so a receipt takes no row of its own. A receipt
 * whose command is not loaded, was edited or recalled, or that carries a fix for a person to make
 * keeps its row, where its settings card is.
 */
function collectConnectorReceipts(timeline: readonly TimelineItem[]): {
  results: Map<string, TimelineItem[]>;
  commandsWithFix: Set<string>;
} {
  const commands = new Set<string>();
  const results = new Map<string, TimelineItem[]>();
  const commandsWithFix = new Set<string>();
  for (const item of timeline) {
    if (item.messageId && item.senderKind !== "app" && !item.editedAt && !item.recalledAt && parseConnectorInvocation(item.body)) {
      commands.add(item.messageId);
    }
    const commandId = connectorReceiptCommandId(item);
    if (!commandId || !commands.has(commandId)) continue;
    if (connectorReceiptFixesOf(item.metadata).length) {
      commandsWithFix.add(commandId);
      continue;
    }
    const list = results.get(commandId);
    if (list) list.push(item);
    else results.set(commandId, [item]);
  }
  return { results, commandsWithFix };
}

/** Whether a message is a standalone connector call that can collapse into a consecutive call group. */
function isFoldableConnectorCall(item: TimelineItem, commandsWithFix: ReadonlySet<string>): boolean {
  if (item.senderKind === "app" || item.recalledAt || item.editedAt || item.isEvent || item.writing) return false;
  if (item.sendStatus === "unconfirmed" || item.sendStatus === "failed") return false;
  if (item.attachments?.length || (item.threadReplyCount && item.threadReplyCount > 0)) return false;
  if (item.provenance || item.linkOrigin || item.reservedSystemAgent) return false;
  if (item.messageId && commandsWithFix.has(item.messageId)) return false;
  const invocation = parseConnectorInvocation(item.body);
  if (!invocation) return false;
  return item.body.slice(invocation.end).trim().length === 0
    || item.metadata?.xmatrixConnectorResultVisibility !== undefined;
}

/**
 * Two or more consecutive connector calls by the same sender in one turn,
 * folded into one expandable row keyed by the first call so live appends keep
 * row identity and open state.
 */
function connectorCallsStretch(items: TimelineItem[]): TimelineItem {
  const first = items[0]!;
  const sequences = items
    .flatMap((item) => [item.sequence, ...(item.connectorResults ?? []).map((receipt) => receipt.sequence)])
    .filter((seq): seq is number => typeof seq === "number" && Number.isFinite(seq));
  return {
    ...first,
    id: `connector-calls:${first.id}`,
    ...(sequences.length > 0 ? { sequence: Math.max(...sequences) } : {}),
    folded: items,
    connectorCalls: items,
    connectorResults: undefined,
  };
}

/** Whether a connector call is a runtime-recorded read-only call (Proof Term, not prose). */
function isReadOnlyConnectorTrace(item: TimelineItem, commandsWithFix: ReadonlySet<string>): boolean {
  return item.metadata?.xmatrixConnectorResultVisibility !== undefined
    && isFoldableConnectorCall(item, commandsWithFix);
}

function isWorkBlock(item: TimelineItem): boolean {
  return timelineItemActivity(item)?.kind === "work" && !item.recalledAt;
}

/** Whether a GitHub slip entry has reached a terminal/settled normal form vs a live Redex. */
export function isGitHubSlipEntrySettled(entry: GitHubSlipEntry): boolean {
  if (entry.kind === "workflow_run") {
    const fact = timelineItemWorkflowRun(entry.item);
    if (!fact) return false;
    if (fact.kind === "group") return fact.state === "passed";
    if (fact.kind === "handed_off") return false;
    return !/fail|error|timeout|timed_out|cancel/iu.test(fact.verdict);
  }
  let ended = false;
  for (const item of entry.items) {
    const fact = timelineItemGitHubFact(item);
    if (!fact) continue;
    if (fact.event === "status") {
      ended = fact.state === "merged" || fact.state === "closed" || fact.state === "released";
    } else if (fact.event === "merged" || fact.event === "closed") {
      ended = true;
    }
  }
  return ended;
}

type PendingTrace = {
  readonly kind: "work" | "connector";
  readonly hostIndex: number;
  readonly item: TimelineItem;
};

/**
 * Rows for the timeline, in order. `timeline` is ordered oldest first; the
 * rows keep that order, a fold standing where its first entry stood.
 *
 * Trace Non-Interference invariant: execution traces (`kind: "work"`) and
 * recorded read-only connector calls NEVER interrupt a GitHub fact slip and
 * attach as block-level proof terms to their causal host block whenever any
 * host block exists (`workTraceAttachmentSlot`).
 */
export function buildConversationRows(timeline: readonly TimelineItem[]): TimelineItem[] {
  const rows: TimelineItem[] = [];
  const pendingTraces: PendingTrace[] = [];

  const pushMessage = (item: TimelineItem) => {
    const previous = rows[rows.length - 1];
    // A stretch of work (only when standalone in a host-less timeline) carries no header.
    if (isWorkBlock(item)) {
      rows.push({ ...item, continuation: true });
      return;
    }
    if (!(previous && isWorkBlock(previous)) && continuesPrevious(previous, item)) {
      rows.push({ ...item, continuation: true });
      return;
    }
    const retagged = retaggedFrom(rows, item);
    rows.push(retagged ? { ...item, retagged } : item);
  };

  let slip = new Map<string, GitHubSlipEntry>();
  let stretchItems: TimelineItem[] = [];
  let connectorStretch: TimelineItem[] = [];
  const titles = new Map<string, string>();
  const flushSlip = () => {
    if (slip.size > 0) {
      const entries = [...slip.values()].map((entry) => {
        if (entry.kind !== "pull_request") return entry;
        const title = titles.get(pullRequestKey(entry.ref));
        return title ? { ...entry, title } : entry;
      });
      pushMessage(githubSlipStretch(entries, stretchItems));
    }
    slip = new Map();
    stretchItems = [];
  };
  const flushConnectorCalls = () => {
    if (connectorStretch.length === 1) {
      pushMessage(connectorStretch[0]!);
    } else if (connectorStretch.length > 1) {
      pushMessage(connectorCallsStretch(connectorStretch));
    }
    connectorStretch = [];
  };
  const { results: connectorResults, commandsWithFix } = collectConnectorReceipts(timeline);
  const drawnOnCommand = new Set([...connectorResults.values()].flat());
  for (const listed of timeline) {
    if (drawnOnCommand.has(listed)) continue;
    const results = listed.messageId ? connectorResults.get(listed.messageId) : undefined;
    const item = results ? { ...listed, connectorResults: results } : listed;
    if (retiredActivity(item)) continue;
    // Execution traces & recorded read-only connector calls NEVER flush an active GitHub slip.
    if (isWorkBlock(item)) {
      pendingTraces.push({ kind: "work", hostIndex: rows.length, item });
      continue;
    }
    if (isReadOnlyConnectorTrace(item, commandsWithFix)) {
      pendingTraces.push({ kind: "connector", hostIndex: rows.length, item });
      continue;
    }
    if (isFoldableConnectorCall(item, commandsWithFix)) {
      flushSlip();
      const prevCall = connectorStretch[connectorStretch.length - 1];
      if (prevCall && !continuesPrevious(prevCall, item)) {
        flushConnectorCalls();
      }
      connectorStretch.push(item);
      continue;
    }
    flushConnectorCalls();
    if (timelineItemWorkflowRun(item)) {
      slip.set(`run:${stretchItems.length}:${item.id}`, { kind: "workflow_run", item });
      stretchItems.push(item);
      continue;
    }
    const pull = timelineItemPullRequest(item);
    if (pull) {
      const key = pullRequestKey(pull);
      const fact = timelineItemGitHubFact(item);
      if (fact && "title" in fact && fact.title) titles.set(key, fact.title);
      const entryKey = `pr:${key}`;
      const existing = slip.get(entryKey);
      if (existing && existing.kind === "pull_request") {
        existing.items.push(item);
        slip.delete(entryKey);
        slip.set(entryKey, existing);
      } else {
        slip.set(entryKey, { kind: "pull_request", ref: pull, items: [item] });
      }
      stretchItems.push(item);
      continue;
    }
    flushSlip();
    pushMessage(item);
  }
  flushSlip();
  flushConnectorCalls();

  if (pendingTraces.length === 0) return rows;

  // Pass 2: Attach buffered execution traces to their causal host block via the Z3-verified slot rule.
  const workByHost = new Map<number, TimelineItem[]>();
  const connectorsByHost = new Map<number, TimelineItem[]>();
  const standaloneTraces: PendingTrace[] = [];

  for (const trace of pendingTraces) {
    const nextRow = rows[trace.hostIndex];
    const prevRow = trace.hostIndex > 0 ? rows[trace.hostIndex - 1] : undefined;
    const traceActor = actorKey(trace.item);
    const hasNextSameActor = Boolean(
      nextRow && !nextRow.githubSlip && traceActor && actorKey(nextRow) === traceActor,
    );
    const hasNextFact = Boolean(nextRow?.githubSlip);
    const hasPrevHost = Boolean(prevRow);
    const hasNextHost = Boolean(nextRow);
    const slot = workTraceAttachmentSlot(hasNextSameActor, hasNextFact, hasPrevHost, hasNextHost);
    if (slot === "standalone") {
      standaloneTraces.push(trace);
      continue;
    }
    const targetIdx = slot === "attach_prev_host" ? trace.hostIndex - 1 : trace.hostIndex;
    const bucket = trace.kind === "work" ? workByHost : connectorsByHost;
    const list = bucket.get(targetIdx);
    if (list) list.push(trace.item);
    else bucket.set(targetIdx, [trace.item]);
  }

  if (rows.length === 0 && standaloneTraces.length > 0) {
    // Host-less timeline: preserve traces cleanly without dropping data.
    const standaloneRows: TimelineItem[] = [];
    let standaloneConnectorBatch: TimelineItem[] = [];
    const flushStandaloneConnectors = () => {
      if (standaloneConnectorBatch.length === 1) standaloneRows.push(standaloneConnectorBatch[0]!);
      else if (standaloneConnectorBatch.length > 1) standaloneRows.push(connectorCallsStretch(standaloneConnectorBatch));
      standaloneConnectorBatch = [];
    };
    for (const trace of standaloneTraces) {
      if (trace.kind === "connector") {
        const prev = standaloneConnectorBatch[standaloneConnectorBatch.length - 1];
        if (prev && !continuesPrevious(prev, trace.item)) flushStandaloneConnectors();
        standaloneConnectorBatch.push(trace.item);
      } else {
        flushStandaloneConnectors();
        standaloneRows.push({ ...trace.item, continuation: true });
      }
    }
    flushStandaloneConnectors();
    return standaloneRows;
  }

  return rows.map((row, idx) => {
    const attachedWork = workByHost.get(idx);
    const attachedConnectors = connectorsByHost.get(idx);
    if (!attachedWork && !attachedConnectors) return row;
    return {
      ...row,
      ...(attachedWork ? { attachedWorkTraces: attachedWork } : {}),
      ...(attachedConnectors ? { attachedConnectorTraces: attachedConnectors } : {}),
    };
  });
}

/**
 * A stretch of bare GitHub facts as one message: GitHub's newest one, so it
 * reads, is replied to and reacts as that message, stamped with when the
 * stretch began so the header is never newer than the entries beneath it.
 * Only a stretch GitHub said nothing in is its opener's.
 */
function githubSlipStretch(entries: GitHubSlipEntry[], items: TimelineItem[]): TimelineItem {
  const said = [...items].reverse().find((item) => timelineItemGitHubFact(item) || timelineItemWorkflowRun(item))
    ?? items[items.length - 1]!;
  return {
    ...said,
    id: `pull:${items[0]!.id}`,
    sentAt: items[0]!.sentAt,
    sequence: foldRow(items).sequence,
    folded: items,
    githubSlip: entries,
  };
}

export type FoldSummary = {
  /** One segment per fact, oldest first: `↗ owner/repo#1`. */
  segments: string[];
  pullRequests: { repository: string; number: number; url: string }[];
};

export function foldSummary(items: readonly TimelineItem[]): FoldSummary {
  const summary: FoldSummary = { segments: [], pullRequests: [] };
  for (const item of items) {
    const activity = timelineItemActivity(item);
    if (activity?.kind !== "pull_request") continue;
    summary.pullRequests.push({ repository: activity.repository, number: activity.number, url: activity.url });
    summary.segments.push(`↗ ${activity.repository}#${activity.number}`);
  }
  return summary;
}
