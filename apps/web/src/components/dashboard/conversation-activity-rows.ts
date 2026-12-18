import {
  evalTraceAttachSlot,
} from "@xmatrix/core-mbt";
import {
  channelActivityOf, CONNECTOR_RECEIPT_FIXES_KEY, connectorReceiptFixesOf,
  GITHUB_PULL_REQUEST_FACT_METADATA_KEY, GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY, githubPullRequestFactOf,
  isRetiredPlanActivity, legacyConnectorEventFactIdentity, messageExternalAppSource, NORN_ASK_MESSAGE_PREFIX,
  parseConnectorInvocation, parseConnectorReceipt, parseLegacyGitHubWorkflowRunBody, parseNornRequestCardMetadata,
  type ChannelActivity, type CommandResultConnectorReceipt, type GitHubPullRequestFact,
  type GitHubPullRequestFactCheck, type GitHubPullRequestLatestCi, type GitHubWorkflowRunFact,
  type GitHubWorkflowRunGroupEntry,
} from "@xmatrix/protocol";
import { summarizeConnectorCalls } from "./connector-calls-fold";
import {
  connectorGroupProviderIds,
  connectorGroupReceiptUrls,
  extractMessageInlineEmbedRefs,
  githubSlipEntryMatchKeys,
  resolveWorkflowRunFact,
} from "./flow-inline-embeds-model";
import { resolveExplicitTraceSubjectBlockId } from "./proof-term-model";
import { agentProblemRows } from "./agent-problem-rows";
import { stalledTurnNoticeInfoOf } from "./turn-failure";
import { formatWorkingCursorElapsed } from "./working-cursor-state";
import type { GitHubSlipEntry, TimelineItem } from "./workspace-shell-message-model";

function exhaustive(value: never): never {
  throw new Error(`Unhandled GitHub fact: ${JSON.stringify(value)}`);
}

/**
 * How a live document reads (Wave A/B declarative projection):
 *
 * Prose stays whole. Bare pull request facts read as one slip unaffected by
 * execution traces. Contiguous blocks by the same author drop repeated chrome
 * without chat-room 10-minute windows or retagged chat headers.
 */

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
  return resolveWorkflowRunFact(item);
}

function validIsoTimestamp(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && Number.isFinite(Date.parse(trimmed)) ? trimmed : undefined;
}

/**
 * Effective ISO start timestamp for a running workflow run entry: prefers
 * GitHub's `startedAt` (`run_started_at ?? created_at`), and falls back to the
 * fact block's own timestamp (`sentAt` for a single-run block, `editedAt ?? sentAt`
 * when earlier runs already occupied the same commit block).
 */
export function workflowRunEntryStartedAt(
  entry: Pick<GitHubWorkflowRunGroupEntry, "startedAt">,
  item: Pick<TimelineItem, "sentAt" | "editedAt">,
  totalRuns: number,
): string | undefined {
  return validIsoTimestamp(entry.startedAt)
    ?? (totalRuns <= 1 ? validIsoTimestamp(item.sentAt) : validIsoTimestamp(item.editedAt) ?? validIsoTimestamp(item.sentAt));
}

/** Effective ISO start timestamp for a running PR CI check on a status fact block. */
export function pullRequestRunningCiStartedAt(
  latestCi: Pick<GitHubPullRequestLatestCi, "startedAt"> | undefined,
  item: Pick<TimelineItem, "sentAt" | "editedAt">,
): string | undefined {
  return validIsoTimestamp(latestCi?.startedAt) ?? validIsoTimestamp(item.editedAt) ?? validIsoTimestamp(item.sentAt);
}

/** Formats how long a running GitHub workflow or PR CI has been active (`12s` / `3m 15s` / `1h 5m`). */
export function formatGitHubRunningElapsed(startedAt: string | undefined, nowMs: number): string | undefined {
  const valid = validIsoTimestamp(startedAt);
  if (!valid) return undefined;
  return formatWorkingCursorElapsed(Date.parse(valid), nowMs);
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

/** Same author in the same external-app context: contiguous document blocks share one chrome header. */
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
  return Boolean(key && key === actorKey(previous));
}

/** Whether a block can drop repeated author chrome directly under the block above. */
export function continuesPrevious(previous: TimelineItem | undefined, item: TimelineItem): boolean {
  if (!previous) return false;
  return sameTurn(previous, item);
}

function maxFoldSequence(items: readonly TimelineItem[]): number | undefined {
  let max: number | undefined;
  for (const item of items) {
    if (typeof item.sequence === "number" && Number.isFinite(item.sequence)) {
      max = max === undefined ? item.sequence : Math.max(max, item.sequence);
    }
  }
  return max;
}

function foldRow(items: TimelineItem[]): TimelineItem {
  const first = items[0]!;
  const last = items[items.length - 1]!;
  const sequence = maxFoldSequence(items);
  return {
    // Keyed by the run's first entry, so appending to it keeps the row.
    id: `fold:${first.id}`,
    channelId: first.channelId,
    ...(sequence !== undefined ? { sequence } : {}),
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

function ownedConnectorReceiptItem(owner: TimelineItem, receipt: CommandResultConnectorReceipt): TimelineItem {
  return {
    id: `message:${receipt.id}`,
    messageId: receipt.id,
    body: receipt.body,
    author: receipt.appName,
    sentAt: receipt.at,
    face: { kind: "app", id: receipt.appId, name: receipt.appName },
    senderKind: "app",
    provenance: "system_fact",
    replyToMessageId: owner.messageId,
    metadata: {
      xmatrixProvenance: "system_fact",
      ...(receipt.privateOwnerUserId ? { xmatrixPrivateConnectorResultOwner: receipt.privateOwnerUserId } : {}),
      ...(receipt.fixes?.length ? { [CONNECTOR_RECEIPT_FIXES_KEY]: receipt.fixes } : {}),
    },
  };
}

/**
 * Receipts for connector commands loaded in the same timeline, oldest first, keyed by their command:
 * the command draws its result right after its `@`, so a receipt takes no row of its own. Owned
 * receipts (`commandResult.connectorReceipts`) live directly on the invocation block; legacy
 * standalone app receipt messages are merged and deduplicated by receipt id.
 */
function collectConnectorReceipts(timeline: readonly TimelineItem[]): {
  results: Map<string, TimelineItem[]>;
  absorbedReceipts: Set<TimelineItem>;
  commandsWithFix: Set<string>;
} {
  const commands = new Set<string>();
  const results = new Map<string, TimelineItem[]>();
  const absorbedReceipts = new Set<TimelineItem>();
  const seenIdsByCommand = new Map<string, Set<string>>();
  const commandsWithFix = new Set<string>();
  const pushResult = (commandId: string, receiptItem: TimelineItem) => {
    const seen = seenIdsByCommand.get(commandId) ?? new Set<string>();
    const dedupKey = receiptItem.messageId ?? receiptItem.id;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    seenIdsByCommand.set(commandId, seen);
    const list = results.get(commandId);
    if (list) list.push(receiptItem);
    else results.set(commandId, [receiptItem]);
  };
  for (const item of timeline) {
    if (item.messageId && item.senderKind !== "app" && !item.recalledAt) {
      if (item.ownedConnectorReceipts?.length) {
        for (const owned of item.ownedConnectorReceipts) {
          if (owned.fixes?.length) commandsWithFix.add(item.messageId);
          pushResult(item.messageId, ownedConnectorReceiptItem(item, owned));
        }
      }
      if (!item.editedAt && parseConnectorInvocation(item.body)) {
        commands.add(item.messageId);
      }
    }
    const commandId = connectorReceiptCommandId(item);
    if (!commandId || !commands.has(commandId)) continue;
    if (connectorReceiptFixesOf(item.metadata).length) {
      commandsWithFix.add(commandId);
      continue;
    }
    absorbedReceipts.add(item);
    pushResult(commandId, item);
  }
  return { results, absorbedReceipts, commandsWithFix };
}

const NORN_RUN_BLOCK_PATTERN = /^(?:`{3,}|~{3,})[ \t]*norn(?:[ \t]+\d+(?:\.\d+)*)?[ \t]+run\b/mu;
const GITHUB_FAILURE_ALERT_PREFIX = "app:github:alert:";
const GITHUB_PR_BLOCK_PREFIX = "app:github:pr:";
const GITHUB_RUN_BLOCK_PREFIX = "app:github:run:";
const GITHUB_COMMIT_BLOCK_PREFIX = "app:github:commit:";
const ALERT_HEX_SHA_RE = /^[0-9a-f]{7,40}$/iu;
const POSITIVE_INT_RE = /^[1-9][0-9]*$/u;
const MORE_CHECKS_RE = /^and ([1-9][0-9]*) more$/u;
const GITHUB_HTTPS_PREFIX = "https://github.com/";

function isGitHubFailureAlert(item: TimelineItem): boolean {
  return item.senderKind === "app"
    && !item.recalledAt
    && !item.isEvent
    && Boolean(item.messageId?.startsWith(GITHUB_FAILURE_ALERT_PREFIX));
}

function splitAlertCheckItems(raw: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let brackets = 0;
  let parens = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === "[") brackets += 1;
    else if (ch === "]" && brackets > 0) brackets -= 1;
    else if (ch === "(") parens += 1;
    else if (ch === ")" && parens > 0) parens -= 1;
    else if (ch === "," && raw[i + 1] === " " && brackets === 0 && parens === 0) {
      const piece = raw.slice(start, i).trim();
      if (piece) parts.push(piece);
      i += 1;
      start = i + 1;
    }
  }
  const tail = raw.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

/** Linear-time decoder for historical `app:github:alert:ci:*` alert bodies. */
function parseLegacyGitHubCiAlertBody(body: string): GitHubPullRequestFact | undefined {
  const prefix = "CI failed on [";
  const trimmed = body.trim();
  if (!trimmed.startsWith(prefix)) return undefined;
  const labelEnd = trimmed.indexOf("](", prefix.length);
  if (labelEnd < 0) return undefined;
  const label = trimmed.slice(prefix.length, labelEnd);
  const hashIdx = label.lastIndexOf("#");
  if (hashIdx <= 0) return undefined;
  const repository = label.slice(0, hashIdx).trim();
  const rawNumber = label.slice(hashIdx + 1).trim();
  if (!repository.includes("/") || !POSITIVE_INT_RE.test(rawNumber)) return undefined;
  const urlStart = labelEnd + 2;
  const urlEnd = trimmed.indexOf(") at ", urlStart);
  if (urlEnd < 0) return undefined;
  const url = trimmed.slice(urlStart, urlEnd).trim();
  if (!url.startsWith(GITHUB_HTTPS_PREFIX) || /\s/u.test(url)) return undefined;
  const afterAt = trimmed.slice(urlEnd + 5);
  const colonIdx = afterAt.indexOf(": ");
  const shaRaw = (colonIdx >= 0 ? afterAt.slice(0, colonIdx) : afterAt.replace(/\.$/u, "")).trim();
  if (!ALERT_HEX_SHA_RE.test(shaRaw)) return undefined;
  const failed: GitHubPullRequestFactCheck[] = [];
  let more = 0;
  if (colonIdx >= 0) {
    const detail = afterAt.slice(colonIdx + 2).replace(/\.$/u, "").trim();
    const tokens = detail ? splitAlertCheckItems(detail) : [];
    for (let idx = 0; idx < tokens.length; idx += 1) {
      const token = tokens[idx]!;
      const moreMatch = idx === tokens.length - 1 ? MORE_CHECKS_RE.exec(token) : null;
      if (moreMatch) {
        more = Number(moreMatch[1]);
        continue;
      }
      if (token.startsWith("[") && token.endsWith(")")) {
        const sep = token.lastIndexOf("](");
        if (sep > 1) {
          const name = token.slice(1, sep).trim();
          const checkUrl = token.slice(sep + 2, -1).trim();
          if (name && checkUrl.startsWith(GITHUB_HTTPS_PREFIX) && !/\s/u.test(checkUrl)) {
            failed.push({ name, url: checkUrl });
            continue;
          }
        }
      }
      failed.push({ name: token });
    }
  }
  return {
    repository,
    number: Number(rawNumber),
    url,
    event: "ci_failed",
    sha: shaRaw.toLowerCase().slice(0, 7),
    failed,
    more,
  };
}

type ParsedGitHubFailureAlert =
  | { kind: "ci"; number: number; repository?: string; fact?: GitHubPullRequestFact }
  | { kind: "run"; runId: number; fact?: GitHubWorkflowRunFact };

function parseGitHubFailureAlert(item: TimelineItem): ParsedGitHubFailureAlert | undefined {
  const id = item.messageId;
  if (!id?.startsWith(GITHUB_FAILURE_ALERT_PREFIX)) return undefined;
  const rest = id.slice(GITHUB_FAILURE_ALERT_PREFIX.length);
  if (rest.startsWith("ci:")) {
    const parts = rest.slice(3).split(":");
    const sha = parts[0] ?? "";
    const rawNumber = parts[1] ?? "";
    if (!ALERT_HEX_SHA_RE.test(sha) || !POSITIVE_INT_RE.test(rawNumber)) return undefined;
    const fact = parseLegacyGitHubCiAlertBody(item.body);
    let repository = fact?.repository;
    const replyTo = item.replyToMessageId ?? item.replyTo?.messageId;
    if (!repository && replyTo?.startsWith(GITHUB_PR_BLOCK_PREFIX)) {
      const inner = replyTo.slice(GITHUB_PR_BLOCK_PREFIX.length);
      const hashIdx = inner.lastIndexOf("#");
      if (hashIdx > 0) repository = inner.slice(0, hashIdx);
    }
    return { kind: "ci", number: Number(rawNumber), ...(repository ? { repository } : {}), ...(fact ? { fact } : {}) };
  }
  if (rest.startsWith("run:")) {
    const rawRunId = rest.slice(4).split(":")[0] ?? "";
    if (!POSITIVE_INT_RE.test(rawRunId)) return undefined;
    const fact = parseLegacyGitHubWorkflowRunBody(item.body);
    return { kind: "run", runId: Number(rawRunId), ...(fact ? { fact } : {}) };
  }
  return undefined;
}

function workflowRunIdFromUrl(url: string): number | undefined {
  const marker = "/actions/runs/";
  const idx = url.indexOf(marker);
  if (idx < 0) return undefined;
  const rest = url.slice(idx + marker.length);
  let end = 0;
  while (end < rest.length && rest[end]! >= "0" && rest[end]! <= "9") end += 1;
  if (end === 0) return undefined;
  const value = Number(rest.slice(0, end));
  return Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

/**
 * Reconciles historical `app:github:alert:*` failure replies emitted before the
 * Hub woke subscribers directly on in-place PR/workflow fact blocks. Alerts
 * whose authoritative fact block is already in the timeline are absorbed so
 * they never duplicate or override the live state; orphan alerts (outside the
 * loaded window) collapse to one latest alert per PR/run and carry synthetic
 * fact metadata so they fold into `PullRequestSlip`. Rows with direct replies,
 * thread comments, or reactions are preserved untouched.
 */
function collectAbsorbedGitHubFailureAlerts(
  timeline: readonly TimelineItem[],
  anchoredIds: ReadonlySet<string>,
): {
  absorbedAlerts: Set<TimelineItem>;
  orphanFacts: Map<TimelineItem, Record<string, unknown>>;
} {
  const factBlockIds = new Set<string>();
  const prFactKeys = new Set<string>();
  const runFactIds = new Set<number>();

  for (const item of timeline) {
    if (item.recalledAt || item.isEvent) continue;
    const id = item.messageId;
    if (id && (
      id.startsWith(GITHUB_PR_BLOCK_PREFIX)
      || id.startsWith(GITHUB_RUN_BLOCK_PREFIX)
      || id.startsWith(GITHUB_COMMIT_BLOCK_PREFIX)
    )) {
      factBlockIds.add(id);
    }
    const prFact = timelineItemGitHubFact(item);
    if (prFact && prFact.event !== "subscribed" && prFact.event !== "reviewed" && prFact.event !== "commented") {
      if (id) factBlockIds.add(id);
      prFactKeys.add(`${prFact.repository.toLowerCase()}#${prFact.number}`);
    }
    const runFact = timelineItemWorkflowRun(item);
    if (runFact) {
      if (id) factBlockIds.add(id);
      if (runFact.kind === "group") {
        for (const entry of runFact.runs) runFactIds.add(entry.runId);
      } else {
        const directId = workflowRunIdFromUrl(runFact.run.url);
        if (directId !== undefined) runFactIds.add(directId);
        if (runFact.kind !== "completed") {
          const nextId = workflowRunIdFromUrl(runFact.replacedBy.url);
          if (nextId !== undefined) runFactIds.add(nextId);
        }
      }
    }
    if (id?.startsWith(GITHUB_RUN_BLOCK_PREFIX)) {
      const rawRunId = id.slice(GITHUB_RUN_BLOCK_PREFIX.length).split(":")[0] ?? "";
      if (POSITIVE_INT_RE.test(rawRunId)) runFactIds.add(Number(rawRunId));
    }
  }

  const absorbedAlerts = new Set<TimelineItem>();
  const orphanFacts = new Map<TimelineItem, Record<string, unknown>>();
  const orphanLatestByKey = new Map<string, TimelineItem>();

  for (const item of timeline) {
    if (!isGitHubFailureAlert(item)) continue;
    if (
      item.reactions?.length
      || (item.threadReplyCount && item.threadReplyCount > 0)
      || (item.messageId && anchoredIds.has(item.messageId))
    ) {
      continue;
    }
    const replyTo = item.replyToMessageId ?? item.replyTo?.messageId;
    const parsed = parseGitHubFailureAlert(item);
    if (
      (replyTo && factBlockIds.has(replyTo))
      || (parsed?.kind === "ci" && parsed.repository && prFactKeys.has(`${parsed.repository.toLowerCase()}#${parsed.number}`))
      || (parsed?.kind === "run" && runFactIds.has(parsed.runId))
    ) {
      absorbedAlerts.add(item);
      continue;
    }
    const orphanKey = parsed?.kind === "ci"
      ? (parsed.repository ? `ci:${parsed.repository.toLowerCase()}#${parsed.number}` : `ci:#${parsed.number}`)
      : parsed?.kind === "run"
        ? `run:${parsed.runId}`
        : replyTo
          ? `reply:${replyTo}`
          : undefined;
    if (orphanKey) {
      const previous = orphanLatestByKey.get(orphanKey);
      if (previous) {
        absorbedAlerts.add(previous);
        orphanFacts.delete(previous);
      }
      orphanLatestByKey.set(orphanKey, item);
    }
    if (parsed?.kind === "ci" && parsed.fact) {
      orphanFacts.set(item, { [GITHUB_PULL_REQUEST_FACT_METADATA_KEY]: parsed.fact });
    } else if (parsed?.kind === "run" && parsed.fact) {
      orphanFacts.set(item, { [GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY]: parsed.fact });
    }
  }

  return { absorbedAlerts, orphanFacts };
}

/**
 * Same-channel Norn request cards (`norn:<ref>:0`) opened by a visible `norn run`
 * block in the loaded timeline: they attach directly to their source program message
 * so the interactive Yes/No/Choose/Ask card unfurls inline right under the active
 * waiting line inside the code block instead of detaching at the bottom of the Channel.
 * Standalone `⟦doc ask/choose/confirm⟧` (`norn-ask:`) cards and cards with direct
 * replies/comments anchored on them stay as top-level timeline rows.
 */
function collectAnchoredReplyTargets(
  timeline: readonly TimelineItem[],
  ignored?: ReadonlySet<TimelineItem>,
): Set<string> {
  const anchoredIds = new Set<string>();
  for (const item of timeline) {
    if (item.recalledAt || ignored?.has(item)) continue;
    if (item.parentMessageId) anchoredIds.add(item.parentMessageId);
    const replyTo = item.replyToMessageId ?? item.replyTo?.messageId;
    if (
      replyTo
      && !item.messageId?.startsWith("norn:")
      && !item.messageId?.startsWith("norn-end:")
      && !item.messageId?.startsWith(GITHUB_FAILURE_ALERT_PREFIX)
    ) {
      anchoredIds.add(replyTo);
    }
  }
  return anchoredIds;
}

function collectOwnedNornCards(timeline: readonly TimelineItem[]): {
  cardsBySource: Map<string, TimelineItem[]>;
  absorbedCards: Set<TimelineItem>;
} {
  const nornRunSources = new Set<string>();
  const anchoredIds = collectAnchoredReplyTargets(timeline);
  for (const item of timeline) {
    if (item.recalledAt) continue;
    if (
      item.messageId
      && !item.messageId.startsWith(NORN_ASK_MESSAGE_PREFIX)
      && !item.messageId.startsWith("norn:")
      && !item.messageId.startsWith("norn-end:")
      && NORN_RUN_BLOCK_PATTERN.test(item.body)
    ) {
      nornRunSources.add(item.messageId);
    }
  }
  const cardsBySource = new Map<string, TimelineItem[]>();
  const absorbedCards = new Set<TimelineItem>();
  if (nornRunSources.size === 0) return { cardsBySource, absorbedCards };

  for (const item of timeline) {
    if (item.recalledAt || !item.messageId?.startsWith("norn:")) continue;
    if (anchoredIds.has(item.messageId)) continue;
    if (!parseNornRequestCardMetadata(item.metadata)) continue;
    const sourceId = item.replyToMessageId ?? item.replyTo?.messageId;
    if (!sourceId || !nornRunSources.has(sourceId)) continue;
    absorbedCards.add(item);
    const existing = cardsBySource.get(sourceId);
    if (existing) existing.push(item);
    else cardsBySource.set(sourceId, [item]);
  }
  return { cardsBySource, absorbedCards };
}

/** Whether a message is a standalone connector call that can collapse into a consecutive call group. */
function isFoldableConnectorCall(item: TimelineItem, commandsWithFix?: ReadonlySet<string>): boolean {
  if (item.senderKind === "app" || item.recalledAt || item.editedAt || item.isEvent || item.writing) return false;
  if (item.sendStatus === "unconfirmed" || item.sendStatus === "failed") return false;
  if (item.attachments?.length || (item.threadReplyCount && item.threadReplyCount > 0)) return false;
  if (item.provenance || item.linkOrigin || item.reservedSystemAgent) return false;
  if (item.messageId && commandsWithFix?.has(item.messageId)) return false;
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

/** Whether a visible timeline row is purely folded/foldable machine activity
 *  (a connector-call fold group, a standalone foldable connector call, or a bare
 *  PR slip) rather than prose, attachments, threaded discussion, or a fix card. */
export function isFoldOnlyTimelineRow(row: TimelineItem): boolean {
  if (row.connectorCalls?.length) return true;
  if (timelineItemPullRequest(row)) return true;
  if (row.connectorResults?.some((receipt) => connectorReceiptFixesOf(receipt.metadata).length > 0)) {
    return false;
  }
  return isFoldableConnectorCall(row);
}

/** Whether a connector call is a runtime-recorded read-only call (Proof Term, not prose). */
function isReadOnlyConnectorTrace(item: TimelineItem, commandsWithFix: ReadonlySet<string>): boolean {
  return item.metadata?.xmatrixConnectorResultVisibility !== undefined
    && isFoldableConnectorCall(item, commandsWithFix);
}

function isWorkBlock(item: TimelineItem): boolean {
  return timelineItemActivity(item)?.kind === "work" && !item.recalledAt;
}

function stalledTurnStretchKey(item: TimelineItem): string | undefined {
  if (item.recalledAt || item.sendStatus || item.isEvent) return undefined;
  const info = stalledTurnNoticeInfoOf(item.metadata);
  if (!info) return undefined;
  if (info.instanceId) return `i:${info.instanceId}`;
  if (info.address) return `a:${info.address}`;
  return "legacy";
}

function stalledTurnStretch(items: TimelineItem[]): TimelineItem {
  const last = items[items.length - 1]!;
  const sequence = maxFoldSequence(items);
  return {
    ...last,
    ...(sequence !== undefined ? { sequence } : {}),
    folded: items,
    foldedStalledNotices: items,
  };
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
 * attach as block-level proof terms to their causal host block via `evalTraceAttachSlot`.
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
    rows.push(item);
  };

  let slip = new Map<string, GitHubSlipEntry>();
  let stretchItems: TimelineItem[] = [];
  let connectorStretch: TimelineItem[] = [];
  let stalledStretch: TimelineItem[] = [];
  let stalledStretchKeyValue: string | undefined;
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
  const flushStalledNotices = () => {
    if (stalledStretch.length === 1) {
      pushMessage(stalledStretch[0]!);
    } else if (stalledStretch.length > 1) {
      pushMessage(stalledTurnStretch(stalledStretch));
    }
    stalledStretch = [];
    stalledStretchKeyValue = undefined;
  };
  const { results: connectorResults, absorbedReceipts: drawnOnCommand, commandsWithFix } = collectConnectorReceipts(timeline);
  const { cardsBySource: ownedNornCardsBySource, absorbedCards: drawnOnProgram } = collectOwnedNornCards(timeline);
  const anchoredIdsForAlerts = collectAnchoredReplyTargets(timeline, drawnOnCommand);
  const { absorbedAlerts, orphanFacts } = collectAbsorbedGitHubFailureAlerts(timeline, anchoredIdsForAlerts);
  const ignoredAnchors = absorbedAlerts.size > 0
    ? new Set<TimelineItem>([...drawnOnCommand, ...absorbedAlerts])
    : drawnOnCommand;
  for (const listed of agentProblemRows(timeline)) {
    if (drawnOnCommand.has(listed) || drawnOnProgram.has(listed) || absorbedAlerts.has(listed)) continue;
    const results = listed.messageId ? connectorResults.get(listed.messageId) : undefined;
    const ownedCards = listed.messageId ? ownedNornCardsBySource.get(listed.messageId) : undefined;
    const syntheticFactMeta = orphanFacts.get(listed);
    const item = results || ownedCards || syntheticFactMeta
      ? {
          ...listed,
          ...(results ? { connectorResults: results } : {}),
          ...(ownedCards ? { ownedNornCards: ownedCards } : {}),
          ...(syntheticFactMeta ? { metadata: { ...listed.metadata, ...syntheticFactMeta } } : {}),
        }
      : listed;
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
    const stalledKey = stalledTurnStretchKey(item);
    if (stalledKey) {
      flushSlip();
      flushConnectorCalls();
      if (stalledStretchKeyValue && stalledStretchKeyValue !== stalledKey) {
        flushStalledNotices();
      }
      stalledStretchKeyValue = stalledKey;
      stalledStretch.push(item);
      continue;
    }
    flushStalledNotices();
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
  flushStalledNotices();
  flushSlip();
  flushConnectorCalls();

  if (pendingTraces.length === 0) {
    const coalescedRows = coalesceContiguousAppFactRows(rows, timeline, ignoredAnchors);
    return absorbEmbeddedRowsIntoProse(coalescedRows, timeline, commandsWithFix, ignoredAnchors);
  }

  // Pass 2: Attach buffered execution traces to their causal host block via the Z3-verified slot rule.
  // Explicit subjectBlockId (or same-actor/fact legacy anchor) wins over adjacency, and unanchored
  // traces NEVER attach onto an unrelated human's message block.
  const hostIndexByMessageId = new Map<string, number>();
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]!;
    if (row.messageId) hostIndexByMessageId.set(row.messageId, i);
    for (const child of row.folded ?? []) {
      if (child.messageId) hostIndexByMessageId.set(child.messageId, i);
    }
  }

  const workByHost = new Map<number, TimelineItem[]>();
  const connectorsByHost = new Map<number, TimelineItem[]>();
  const unanchoredByHostIndex = new Map<number, PendingTrace[]>();

  const explicitTargetIndexFor = (trace: PendingTrace, traceActor: string | undefined): number | undefined => {
    const meta = trace.item.metadata as Record<string, unknown> | undefined;
    const rawActivity = meta?.xmatrixActivity as Record<string, unknown> | undefined;
    const hasHardSubject = Boolean(
      (typeof rawActivity?.subjectBlockId === "string" && rawActivity.subjectBlockId.trim().length > 0)
      || (typeof meta?.subjectBlockId === "string" && meta.subjectBlockId.trim().length > 0),
    );
    const subjectId = resolveExplicitTraceSubjectBlockId(trace.item);
    if (!subjectId) return undefined;
    const idx = hostIndexByMessageId.get(subjectId);
    if (idx === undefined) return undefined;
    if (hasHardSubject) return idx;
    // Legacy `afterMessageId`/`parentMessageId`: only treat as explicit causal host when
    // targeting the same actor's block or an external fact slip (not an unrelated human prompt).
    const candidate = rows[idx];
    if (!candidate) return undefined;
    if (candidate.githubSlip) return idx;
    if (traceActor && actorKey(candidate) === traceActor) return idx;
    return undefined;
  };

  for (const trace of pendingTraces) {
    const nextRow = rows[trace.hostIndex];
    const prevRow = trace.hostIndex > 0 ? rows[trace.hostIndex - 1] : undefined;
    const traceActor = actorKey(trace.item);
    const explicitHostIdx = explicitTargetIndexFor(trace, traceActor);
    const hasNextSameActor = Boolean(
      nextRow && !nextRow.githubSlip && traceActor && actorKey(nextRow) === traceActor,
    );
    const hasNextFact = Boolean(nextRow?.githubSlip);
    const hasPrevSameActor = Boolean(
      prevRow && !prevRow.githubSlip && traceActor && actorKey(prevRow) === traceActor,
    );
    const hasPrevFact = Boolean(prevRow?.githubSlip);

    const slot = evalTraceAttachSlot({
      hasExplicitSubject: explicitHostIdx !== undefined,
      hasNextSameActor,
      hasNextFact,
      hasPrevSameActor,
      hasPrevFact,
    });
    if (slot === "unanchored") {
      const bucket = unanchoredByHostIndex.get(trace.hostIndex);
      if (bucket) bucket.push(trace);
      else unanchoredByHostIndex.set(trace.hostIndex, [trace]);
      continue;
    }
    const targetIdx = slot === "attach_explicit_subject"
      ? explicitHostIdx!
      : slot === "attach_prev_same_actor" || slot === "attach_prev_fact"
        ? trace.hostIndex - 1
        : trace.hostIndex;
    const bucket = trace.kind === "work" ? workByHost : connectorsByHost;
    const list = bucket.get(targetIdx);
    if (list) list.push(trace.item);
    else bucket.set(targetIdx, [trace.item]);
  }

  const foldUnanchoredTraces = (traces: readonly PendingTrace[]): TimelineItem[] => {
    const connectorBuckets: TimelineItem[][] = [];
    const workBuckets: Array<{ actor: string | undefined; items: TimelineItem[] }> = [];
    const order: Array<{ kind: "connector"; index: number } | { kind: "work"; index: number }> = [];

    for (const trace of traces) {
      if (trace.kind === "connector") {
        // Group read-only connector traces by compatible sender within the same
        // unanchored slot so invisible `work` traces and interleaved parallel
        // Agent instances never fragment one Agent's calls or spill lone calls
        // unfolded into the document flow.
        const existingIndex = connectorBuckets.findIndex((bucket) =>
          continuesPrevious(bucket[bucket.length - 1]!, trace.item),
        );
        if (existingIndex >= 0) {
          connectorBuckets[existingIndex]!.push(trace.item);
        } else {
          order.push({ kind: "connector", index: connectorBuckets.length });
          connectorBuckets.push([trace.item]);
        }
        continue;
      }
      const actor = actorKey(trace.item);
      const existingIndex = actor !== undefined
        ? workBuckets.findIndex((bucket) => bucket.actor === actor)
        : -1;
      if (existingIndex >= 0) {
        workBuckets[existingIndex]!.items.push(trace.item);
      } else {
        order.push({ kind: "work", index: workBuckets.length });
        workBuckets.push({ actor, items: [trace.item] });
      }
    }

    const out: TimelineItem[] = [];
    for (const entry of order) {
      if (entry.kind === "connector") {
        out.push(connectorCallsStretch(connectorBuckets[entry.index]!));
        continue;
      }
      const workBatch = workBuckets[entry.index]!.items;
      if (workBatch.length === 1) {
        out.push({ ...workBatch[0]!, continuation: true });
      } else {
        const first = workBatch[0]!;
        const last = workBatch[workBatch.length - 1]!;
        const sequences = workBatch
          .map((item) => item.sequence)
          .filter((seq): seq is number => typeof seq === "number" && Number.isFinite(seq));
        out.push({
          ...last,
          id: `work-fold:${first.id}`,
          sentAt: first.sentAt,
          ...(sequences.length > 0 ? { sequence: Math.max(...sequences) } : {}),
          continuation: true,
          folded: workBatch,
          foldedWorkTraces: workBatch,
        });
      }
    }
    return out;
  };

  if (rows.length === 0) {
    return foldUnanchoredTraces(unanchoredByHostIndex.get(0) ?? []);
  }

  const finalRows: TimelineItem[] = [];
  for (let idx = 0; idx <= rows.length; idx += 1) {
    const unanchored = unanchoredByHostIndex.get(idx);
    if (unanchored?.length) {
      finalRows.push(...foldUnanchoredTraces(unanchored));
    }
    if (idx === rows.length) break;
    const row = rows[idx]!;
    const attachedWork = workByHost.get(idx);
    const attachedConnectors = connectorsByHost.get(idx);
    if (!attachedWork && !attachedConnectors) {
      finalRows.push(row);
    } else {
      finalRows.push({
        ...row,
        ...(attachedWork ? { attachedWorkTraces: attachedWork } : {}),
        ...(attachedConnectors ? { attachedConnectorTraces: attachedConnectors } : {}),
      });
    }
  }
  const coalescedRows = coalesceContiguousAppFactRows(finalRows, timeline, ignoredAnchors);
  return absorbEmbeddedRowsIntoProse(coalescedRows, timeline, commandsWithFix, ignoredAnchors);
}

function appEventFactIdentity(item: TimelineItem): { key: string; rank?: number } | undefined {
  if (
    item.senderKind !== "app"
    || item.provenance === "system_fact"
    || item.recalledAt
    || item.isEvent
    || item.githubSlip
    || item.connectorCalls?.length
    || !item.senderId
  ) {
    return undefined;
  }
  const meta = item.metadata as Record<string, unknown> | undefined;
  const storedKey = typeof meta?.xmatrixFactKey === "string" && meta.xmatrixFactKey.trim()
    ? meta.xmatrixFactKey.trim()
    : undefined;
  if (storedKey) {
    const storedRank = typeof meta?.xmatrixFactRank === "number" && Number.isFinite(meta.xmatrixFactRank)
      ? meta.xmatrixFactRank
      : undefined;
    return { key: `${item.senderId}\0${storedKey}`, ...(storedRank !== undefined ? { rank: storedRank } : {}) };
  }
  const legacy = legacyConnectorEventFactIdentity(item.senderId, item.body);
  if (!legacy) return undefined;
  return {
    key: `${item.senderId}\0${legacy.factKey}`,
    ...(legacy.factRank !== undefined ? { rank: legacy.factRank } : {}),
  };
}

/**
 * Provider-agnostic coalescing of contiguous historical inbound app events that
 * refer to the same external entity (`xmatrixFactKey` or legacy fact identity,
 * e.g. `created` + `prereleased` + `published` deliveries for one release).
 * Keeps the highest-rank (or latest) state per entity in first-seen order while
 * never dropping rows with direct replies/comments or reactions anchored on them.
 */
function coalesceContiguousAppFactRows(
  rows: readonly TimelineItem[],
  timeline: readonly TimelineItem[],
  absorbedReceipts: ReadonlySet<TimelineItem>,
): TimelineItem[] {
  if (rows.length < 2) return [...rows];
  const anchoredIds = collectAnchoredReplyTargets(timeline, absorbedReceipts);
  const out: TimelineItem[] = [];
  let run: Array<{ row: TimelineItem; key: string; rank?: number }> = [];

  const flushRun = () => {
    if (run.length === 0) return;
    const byKey = new Map<string, Array<{ row: TimelineItem; rank?: number }>>();
    const order: string[] = [];
    for (const entry of run) {
      let bucket = byKey.get(entry.key);
      if (!bucket) {
        bucket = [];
        byKey.set(entry.key, bucket);
        order.push(entry.key);
      }
      bucket.push({ row: entry.row, ...(entry.rank !== undefined ? { rank: entry.rank } : {}) });
    }
    for (const key of order) {
      const bucket = byKey.get(key)!;
      if (bucket.length === 1) {
        out.push(bucket[0]!.row);
        continue;
      }
      let winner = bucket[0]!;
      for (let idx = 1; idx < bucket.length; idx += 1) {
        const candidate = bucket[idx]!;
        const winnerRank = winner.rank;
        const candidateRank = candidate.rank;
        if (winnerRank !== undefined && candidateRank !== undefined) {
          if (candidateRank >= winnerRank) winner = candidate;
        } else if (candidateRank !== undefined) {
          winner = candidate;
        } else if (winnerRank === undefined) {
          winner = candidate;
        }
      }
      const items = bucket.map((entry) => entry.row);
      const first = items[0]!;
      const sequence = maxFoldSequence(items);
      out.push({
        ...winner.row,
        sentAt: first.sentAt,
        ...(sequence !== undefined ? { sequence } : {}),
        ...(first.continuation !== undefined ? { continuation: first.continuation } : {}),
        folded: items,
      });
    }
    run = [];
  };

  for (const row of rows) {
    const identity = !row.reactions?.length && !(row.messageId && anchoredIds.has(row.messageId))
      ? appEventFactIdentity(row)
      : undefined;
    if (identity) {
      run.push({ row, key: identity.key, ...(identity.rank !== undefined ? { rank: identity.rank } : {}) });
    } else {
      flushRun();
      out.push(row);
    }
  }
  flushRun();
  return out;
}

/**
 * Declarative in-place absorption: when a prose block explicitly cites a GitHub PR/workflow-run
 * URL, embeds `xmatrix:connector/<provider>` / `` `connector:<provider>` ``, or cites a settled
 * same-actor connector group's receipt URL, absorb those standalone outer rows onto the prose
 * host block so they render right under the exact referencing paragraph instead of piling at the
 * tail. Standalone rows with direct human replies/comments anchored on them are never absorbed.
 */
function absorbEmbeddedRowsIntoProse(
  rows: readonly TimelineItem[],
  timeline: readonly TimelineItem[],
  commandsWithFix: ReadonlySet<string>,
  absorbedReceipts: ReadonlySet<TimelineItem>,
): TimelineItem[] {
  if (rows.length < 2) return [...rows];

  const anchoredIds = collectAnchoredReplyTargets(timeline, absorbedReceipts);

  const latestGitHubHostByKey = new Map<string, number>();
  const latestExplicitConnectorHost = new Map<string, number>();
  const latestExplicitConnectorHostByActor = new Map<string, number>();
  const latestUrlHostByActor = new Map<string, number>();

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]!;
    if (
      !row.messageId
      || row.senderKind === "app"
      || row.recalledAt
      || row.isEvent
      || row.githubSlip
      || row.connectorCalls?.length
      || row.foldedWorkTraces?.length
      || row.foldedStalledNotices?.length
      || isFoldableConnectorCall(row, commandsWithFix)
      || !row.body.trim()
    ) {
      continue;
    }
    const refs = extractMessageInlineEmbedRefs(row.body);
    const actor = actorKey(row);
    for (const key of refs.githubKeys) {
      latestGitHubHostByKey.set(key, i);
    }
    for (const provider of refs.connectorProviders) {
      latestExplicitConnectorHost.set(provider, i);
      if (actor) latestExplicitConnectorHostByActor.set(`${actor}\0${provider}`, i);
    }
    if (actor) {
      for (const url of refs.urls) {
        latestUrlHostByActor.set(`${actor}\0${url}`, i);
      }
    }
  }

  if (
    latestGitHubHostByKey.size === 0
    && latestExplicitConnectorHost.size === 0
    && latestUrlHostByActor.size === 0
  ) {
    return [...rows];
  }

  const ownedGitHubByHost = new Map<number, GitHubSlipEntry[]>();
  const ownedConnectorsByHost = new Map<number, TimelineItem[]>();
  const transferredWorkByHost = new Map<number, TimelineItem[]>();
  const transferredConnectorsByHost = new Map<number, TimelineItem[]>();
  const droppedRowIndices = new Set<number>();
  const remainingSlipsByRow = new Map<number, GitHubSlipEntry[]>();

  const transferTraces = (fromRow: TimelineItem, toHostIdx: number) => {
    if (fromRow.attachedWorkTraces?.length) {
      const list = transferredWorkByHost.get(toHostIdx) ?? [];
      list.push(...fromRow.attachedWorkTraces);
      transferredWorkByHost.set(toHostIdx, list);
    }
    if (fromRow.attachedConnectorTraces?.length) {
      const list = transferredConnectorsByHost.get(toHostIdx) ?? [];
      list.push(...fromRow.attachedConnectorTraces);
      transferredConnectorsByHost.set(toHostIdx, list);
    }
  };

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]!;

    if (row.githubSlip?.length) {
      const members = row.folded ?? [row];
      if (members.some((member) => member.messageId && anchoredIds.has(member.messageId))) continue;
      const remaining: GitHubSlipEntry[] = [];
      let firstHostIdx: number | undefined;
      for (const entry of row.githubSlip) {
        const keys = githubSlipEntryMatchKeys(entry);
        let matchedHost: number | undefined;
        for (const key of keys) {
          const candidate = latestGitHubHostByKey.get(key);
          if (candidate !== undefined && candidate !== i) {
            matchedHost = matchedHost === undefined ? candidate : Math.max(matchedHost, candidate);
          }
        }
        if (matchedHost !== undefined) {
          const list = ownedGitHubByHost.get(matchedHost) ?? [];
          list.push(entry);
          ownedGitHubByHost.set(matchedHost, list);
          if (firstHostIdx === undefined) firstHostIdx = matchedHost;
        } else {
          remaining.push(entry);
        }
      }
      if (remaining.length === 0 && firstHostIdx !== undefined) {
        droppedRowIndices.add(i);
        transferTraces(row, firstHostIdx);
      } else if (remaining.length < row.githubSlip.length) {
        remainingSlipsByRow.set(i, remaining);
      }
      continue;
    }

    const isGroupRow = Boolean(row.connectorCalls?.length);
    const isLoneWriteCall = !isGroupRow
      && isFoldableConnectorCall(row, commandsWithFix)
      && !isReadOnlyConnectorTrace(row, commandsWithFix);
    if (!isGroupRow && !isLoneWriteCall) continue;

    const calls = isGroupRow ? row.connectorCalls! : [row];
    if (calls.some((call) => call.messageId && (anchoredIds.has(call.messageId) || commandsWithFix.has(call.messageId)))) {
      continue;
    }

    const actor = actorKey(row);
    const providers = connectorGroupProviderIds(calls);
    let matchedHost: number | undefined;

    for (const provider of providers) {
      const sameActorHost = actor ? latestExplicitConnectorHostByActor.get(`${actor}\0${provider}`) : undefined;
      const candidate = sameActorHost ?? latestExplicitConnectorHost.get(provider);
      if (candidate !== undefined && candidate !== i) {
        matchedHost = matchedHost === undefined ? candidate : Math.max(matchedHost, candidate);
      }
    }

    if (matchedHost === undefined && actor && summarizeConnectorCalls(calls).statusKind === "settled") {
      for (const url of connectorGroupReceiptUrls(calls)) {
        const candidate = latestUrlHostByActor.get(`${actor}\0${url}`);
        if (candidate !== undefined && candidate !== i) {
          matchedHost = matchedHost === undefined ? candidate : Math.max(matchedHost, candidate);
        }
      }
    }

    if (matchedHost !== undefined) {
      const groupItem: TimelineItem = isGroupRow ? row : { ...row, connectorCalls: calls };
      const list = ownedConnectorsByHost.get(matchedHost) ?? [];
      list.push(groupItem);
      ownedConnectorsByHost.set(matchedHost, list);
      droppedRowIndices.add(i);
      transferTraces(row, matchedHost);
    }
  }

  if (droppedRowIndices.size === 0 && remainingSlipsByRow.size === 0) {
    return [...rows];
  }

  const out: TimelineItem[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    if (droppedRowIndices.has(i)) continue;
    let row = rows[i]!;
    const remainingSlip = remainingSlipsByRow.get(i);
    if (remainingSlip) {
      row = rebuildGitHubSlipRow(row, remainingSlip);
    }
    const ownedGitHub = ownedGitHubByHost.get(i);
    const ownedConnectors = ownedConnectorsByHost.get(i);
    const extraWork = transferredWorkByHost.get(i);
    const extraConnectors = transferredConnectorsByHost.get(i);
    if (ownedGitHub || ownedConnectors || extraWork || extraConnectors) {
      row = {
        ...row,
        ...(ownedGitHub ? { ownedGitHubSlips: [...(row.ownedGitHubSlips ?? []), ...ownedGitHub] } : {}),
        ...(ownedConnectors ? { ownedConnectorGroups: [...(row.ownedConnectorGroups ?? []), ...ownedConnectors] } : {}),
        ...(extraWork ? { attachedWorkTraces: [...(row.attachedWorkTraces ?? []), ...extraWork] } : {}),
        ...(extraConnectors ? { attachedConnectorTraces: [...(row.attachedConnectorTraces ?? []), ...extraConnectors] } : {}),
      };
    }
    out.push(row);
  }
  return out;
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

/**
 * Rebuilds a `githubSlip` row's canonical identity (`id`, `messageId`, `sentAt`,
 * `sequence`, `folded`) strictly from its surviving entries whenever part of the
 * slip is absorbed into prose or extracted into a `pr_lifecycle` fold.
 */
export function rebuildGitHubSlipRow(
  source: TimelineItem,
  remainingEntries: GitHubSlipEntry[],
): TimelineItem {
  const kept = new Set<TimelineItem>(
    remainingEntries.flatMap((entry) => (entry.kind === "pull_request" ? entry.items : [entry.item])),
  );
  const orderedFromSource = (source.folded ?? []).filter((item) => kept.has(item));
  const remainingItems = orderedFromSource.length === kept.size && orderedFromSource.length > 0
    ? orderedFromSource
    : remainingEntries.flatMap((entry) => (entry.kind === "pull_request" ? entry.items : [entry.item]));
  if (remainingItems.length === 0) {
    return { ...source, githubSlip: remainingEntries, folded: [] };
  }
  const rebuilt = githubSlipStretch(remainingEntries, remainingItems);
  return {
    ...rebuilt,
    ...(source.continuation ? { continuation: true } : {}),
    ...(source.attachedWorkTraces?.length ? { attachedWorkTraces: source.attachedWorkTraces } : {}),
    ...(source.attachedConnectorTraces?.length ? { attachedConnectorTraces: source.attachedConnectorTraces } : {}),
    ...(source.ledgerEvaluationTraces?.length ? { ledgerEvaluationTraces: source.ledgerEvaluationTraces } : {}),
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
