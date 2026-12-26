import { voiceHandoffOf, channelActivityOf, channelActivityLine, isAddressableAgentInstance, isRetiredPlanActivity, isWorkActivity, type ChannelMessage,
  type ChannelSummarySource, type InstanceRecord, type PageDocument } from "@xmatrix/protocol";
import { browserPageLine, needsDocumentWindow, renderAgentTurnMessage, type AgentTurnReader } from "./agent-turn-message";

/**
 * What a newly launched Agent reads before its first turn: the conversation it
 * was started in, rendered once here so the wording, budget and order change
 * with a Hub deploy instead of a CLI release.
 *
 * A daemon-spawned Run joins its Channel replaying nothing, so without this a
 * new Instance re-asks what the conversation already answered. The text goes
 * into the first prompt as read-only context; it is not a join replay, which
 * would turn every old message into a turn of its own.
 */

/** Ceiling on the transcript: the newest part of the conversation, about its last few dozen
 * messages. What came before is carried by the linked pages (the conversation's state) and the
 * Channel's About summary, which a cut transcript brings along; the Run reads older messages with
 * `xmatrix channel history` when it needs them. Read whole, a long conversation put 150k+ tokens in
 * front of every new Run's first turn (about 2s more to its first output on Claude) and wrote them
 * to the prompt cache again on every summon. */
const LAUNCH_HISTORY_MAX_CHARS = 24_000;

/** Ceiling on the linked pages put in front of the transcript. A page that does not fit whole is
 * named with the read that gets it, never cut: a part of a page would be edited as if it were all. */
const LAUNCH_PAGES_MAX_CHARS = 120_000;

interface LaunchCoWrite { version: 1; spaceId: string; pageId: string; active: boolean }

export interface LaunchContext {
  /** Context and transcript, ready to append to the first prompt; absent when there is nothing to say. */
  text?: string;
  /** The newest sequence the text covers: the Run has read through it. */
  throughSequence?: number;
  /** Monotonic Channel content revision at the launch snapshot read. */
  contentRevision?: number;
  /** Exact RFC-3339 millisecond timestamp recorded when the launch snapshot was read. */
  snapshotAt?: string;
  /** Oldest sequence covered by `editedVersions` in this snapshot window. */
  snapshotFromSequence?: number;
  /** `messageId -> entityVersion` for messages in `[snapshotFromSequence, throughSequence]` with `entityVersion > 1`. */
  editedVersions?: Record<string, number>;
  /** The message the Run was started for, which the launch otherwise carries only as a body. */
  startedFor?: ChannelMessage;
  /** The first message uses the same Hub envelope as subsequent deliveries. */
  startedForPrompt?: string;
  /** The latest co-writing instruction read here, which the join floor then steps past. */
  coWrite?: LaunchCoWrite;
}

/** Floored, never rounded up: a stated age has always already elapsed. */
export function relativeAge(sentAt: string, now: string): string | undefined {
  const sent = Date.parse(sentAt);
  const at = Date.parse(now);
  if (!Number.isFinite(sent) || !Number.isFinite(at)) return undefined;
  const seconds = Math.max(0, Math.floor((at - sent) / 1000));
  if (seconds < 60) return "just now";
  if (seconds < 3_600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3_600)}h ago`;
  return `${Math.floor(seconds / 86_400)}d ago`;
}

/** One transcript entry: the UTC instant, then how long before the read it was. The age is the part
 * that matters: an Instance that subtracts `sentAt` from its own clock is wrong by its UTC offset. */
function renderHistoryEntry(message: ChannelMessage, readAt: string | undefined): string {
  const sequence = message.sequence === undefined ? "" : ` #${message.sequence}`;
  const age = readAt ? relativeAge(message.sentAt, readAt) : undefined;
  const head = `${message.sentAt}${age ? ` (${age})` : ""}${sequence} ${message.from.label} [${message.from.kind}] ` +
    `[messageId=${message.messageId}]` +
    // Who answers whom is read from replies, so a reply says which message it answers.
    (message.replyToMessageId ? ` [replyToMessageId=${message.replyToMessageId}]` : "");
  // Activity folds to one line, as it does on the web.
  const activity = message.recalledAt ? undefined : channelActivityOf(message.metadata);
  if (activity) return `${head}: ▸ ${channelActivityLine(activity)}\n`;
  // A retired runtime plan entry still folds, as the line the Hub stored.
  if (!message.recalledAt && isRetiredPlanActivity(message.metadata)) {
    return `${head}: ▸ ${message.body.replace(/\s+/gu, " ").trim()}\n`;
  }
  if (message.recalledAt || message.deletedAt) return "";
  let entry = `${head}:\n`;
  for (const line of message.body.split(/\r?\n/u)) entry += `  ${line}\n`;
  // Name each file and the read that saves it: downloading every image up front would slow every
  // launch for files most turns never look at.
  for (const attachment of message.attachments ?? []) {
    entry += `  [attachment] ${attachment.name} (${attachment.mimeType}, ${attachment.size} bytes) — run ` +
      `\`xmatrix channel history ${message.channelId}\` to save it locally and read it from the printed \`local:\` path\n`;
  }
  // Written in the Chrome side panel: tell a newly launched Agent which page the sender was viewing.
  const pageLine = browserPageLine(message.metadata);
  if (pageLine) entry += `  ${pageLine}\n`;
  return entry;
}

function compareMessages(left: ChannelMessage, right: ChannelMessage): number {
  const order = (left.sequence ?? -1) - (right.sequence ?? -1);
  if (order) return order;
  if (left.sentAt !== right.sentAt) return left.sentAt < right.sentAt ? -1 : 1;
  return left.messageId < right.messageId ? -1 : left.messageId > right.messageId ? 1 : 0;
}

/** The Hub's own co-writing instruction, as the runtime would accept it. */
function launchCoWrite(message: ChannelMessage): LaunchCoWrite | undefined {
  const metadata = message.metadata;
  if (message.from.kind !== "system" || !metadata || metadata.xmatrixProvenance !== "system_fact" ||
      metadata.xmatrixSystemNotice !== true || !(Number(message.sequence) > 0) || !message.body ||
      message.editedAt || message.recalledAt || message.deletedAt) return undefined;
  return parseLaunchCoWrite(metadata.xmatrixPageCoWrite);
}

export function parseLaunchCoWrite(instruction: unknown): LaunchCoWrite | undefined {
  const value = instruction as Partial<LaunchCoWrite> | undefined;
  if (!value || value.version !== 1 || typeof value.spaceId !== "string" || !value.spaceId ||
      typeof value.pageId !== "string" || !value.pageId || typeof value.active !== "boolean") return undefined;
  return { version: 1, spaceId: value.spaceId, pageId: value.pageId, active: value.active };
}

/** The Channel's About, given only with a transcript cut to fit: it is derived from the transcript and
 * adds nothing to a whole one. Escaped so authored text cannot forge the block's markers. */
function renderAbout(about: { summary?: string; summarySource?: ChannelSummarySource } | undefined): string {
  let out = "## Channel context (read-only)\n";
  const summary = about?.summary?.trim();
  if (!summary) return `${out}\nSummary: unavailable.\n`;
  const source = about?.summarySource;
  const written = source
    ? `by ${source.author.agentName.replace(/</gu, "&lt;")}` +
      `${source.throughSequence === undefined ? "" : ` through #${source.throughSequence}`}` +
      ` at ${source.generatedAt.replace(/</gu, "&lt;")}; `
    : "";
  out += `\nSummary (${written}derived; may lag recent edits; where it contradicts the document, the document wins):\n`;
  for (const line of about!.summary!.split(/\r?\n/u)) out += `  ${line.replace(/</gu, "&lt;")}\n`;
  return out;
}

/**
 * The pages the conversation is linked to, whole, at the revision read here, so a Run (a schedule's
 * occurrence above all, whose conversation holds only its line) starts from its page instead of
 * spending its first step reading it. Each names the revision an edit is based on.
 *
 * A page in `readOnly` was only read from this conversation, never linked, referenced or edited in
 * it: it is named with its one line and the read that gets it. One Run looking a page up must not
 * make every later Run of the conversation carry that page whole.
 */
export function renderLinkedPages(
  pages: readonly Pick<PageDocument, "pageId" | "title" | "headRevision" | "body" | "summary">[],
  maxChars = LAUNCH_PAGES_MAX_CHARS, readOnly: ReadonlySet<string> = new Set()): string | undefined {
  if (!pages.length) return undefined;
  const whole: string[] = [];
  const left: string[] = [];
  const looked: string[] = [];
  let used = 0;
  for (const page of pages) {
    const title = page.title.replace(/\s+/gu, " ").trim() || "Untitled";
    if (readOnly.has(page.pageId)) {
      const about = page.summary?.text.replace(/\s+/gu, " ").trim();
      looked.push(`- ${title}${about ? `: ${about}` : ""} — \`xmatrix page read ${page.pageId}\``);
      continue;
    }
    const entry = `### ${title} (page ${page.pageId} · r${page.headRevision})\n\n${page.body.trimEnd()}\n\n` +
      `End of page ${page.pageId}.\n`;
    const length = [...entry].length;
    if (used + length > maxChars) {
      left.push(`- ${title}: \`xmatrix page read ${page.pageId}\``);
      continue;
    }
    used += length;
    whole.push(entry);
  }
  let out = "## Pages linked to this conversation (read at launch)\n\n";
  if (whole.length || left.length) {
    out += "Each is whole, at the revision named; edit one with `xmatrix page edit <page-id> --base <revision>`, " +
      "and reread it with `xmatrix page read <page-id>` when its current state matters.\n\n" + whole.join("\n");
  }
  if (left.length) out += `\nLeft out to fit; read them when needed:\n${left.join("\n")}\n`;
  if (looked.length) {
    out += `${whole.length || left.length ? "\n" : ""}Read earlier in this conversation, not carried here; ` +
      `read one when the work needs it:\n${looked.join("\n")}\n`;
  }
  return out;
}

const FIRST_MESSAGE_SUMMON_PREFIX = "xmatrix-summon:";

/**
 * When a launch was triggered by an automatic first-message summon
 * (`xmatrix-summon:<id>`), locate the Flow's actual content block (`<id>`) so
 * its prose and attachments become the Agent's first turn instead of hiding in
 * read-only history behind a bare `@harness` summon line.
 */
function summonedTargetOf(
  startedFor: ChannelMessage | undefined,
  channelId: string,
  all: readonly ChannelMessage[],
  document?: readonly ChannelMessage[],
): ChannelMessage | undefined {
  if (!startedFor?.messageId.startsWith(FIRST_MESSAGE_SUMMON_PREFIX)) return undefined;
  const targetId = startedFor.messageId.slice(FIRST_MESSAGE_SUMMON_PREFIX.length);
  if (!targetId) return undefined;
  const target = all.find((message) => message.messageId === targetId) ??
    document?.find((message) => message.channelId === channelId && message.messageId === targetId);
  return target && !target.recalledAt && !target.deletedAt ? target : undefined;
}

/**
 * Renders what a launch reads. `messages` is the newest part of the Channel, any order; `complete`
 * says it reaches the Channel's first message. It states what the Channel holds and says nothing
 * about how to read it: what is open, done or meant for someone else is in the messages.
 */
export function renderLaunchContext(input: {
  channelId: string;
  messages: ChannelMessage[];
  complete: boolean;
  startedForId?: string;
  reader?: AgentTurnReader;
  readAt?: string;
  maxChars?: number;
  about?: { summary?: string; summarySource?: ChannelSummarySource } | null;
}): LaunchContext & { cut: boolean } {
  const maxChars = input.maxChars ?? LAUNCH_HISTORY_MAX_CHARS;
  const seen = new Set<string>();
  const all = input.messages.slice().sort(compareMessages).filter((message) =>
    !seen.has(message.messageId) && Boolean(seen.add(message.messageId)));
  const result: LaunchContext & { cut: boolean } = { cut: false };
  const through = all.reduce<number | undefined>((max, message) =>
    message.sequence === undefined ? max : Math.max(max ?? 0, message.sequence), undefined);
  if (through !== undefined) result.throughSequence = through;
  const fromSequence = all.reduce<number | undefined>((min, message) =>
    message.sequence === undefined ? min : Math.min(min ?? message.sequence, message.sequence), undefined);
  const editedCandidates = all.filter(
    (message) =>
      typeof message.entityVersion === "number" &&
      Number.isSafeInteger(message.entityVersion) &&
      message.entityVersion > 1,
  );
  // Prioritize most-recently-edited blocks (by `editedAt DESC`, then `sequence DESC`) up to the
  // 256-entry protocol bound. If any edited block still had to be omitted, advance
  // `snapshotFromSequence` past the highest omitted sequence so `snapshotFromSequence..through`
  // NEVER claims an omitted edited block was at v1.
  const MAX_SNAPSHOT_EDITED_VERSIONS = 256;
  const prioritizedEdited = editedCandidates.length <= MAX_SNAPSHOT_EDITED_VERSIONS
    ? editedCandidates
    : [...editedCandidates].sort((left, right) => {
        const leftMs = left.editedAt ? Date.parse(left.editedAt) : Number.NEGATIVE_INFINITY;
        const rightMs = right.editedAt ? Date.parse(right.editedAt) : Number.NEGATIVE_INFINITY;
        if (leftMs !== rightMs) return rightMs - leftMs;
        return (right.sequence ?? -1) - (left.sequence ?? -1);
      });
  const keptEdited = prioritizedEdited.slice(0, MAX_SNAPSHOT_EDITED_VERSIONS);
  const omittedEdited = prioritizedEdited.slice(MAX_SNAPSHOT_EDITED_VERSIONS);
  const editedVersions: Record<string, number> = {};
  for (const message of keptEdited) {
    editedVersions[message.messageId] = message.entityVersion as number;
  }
  let safeFromSequence = fromSequence;
  for (const omitted of omittedEdited) {
    if (typeof omitted.sequence === "number" && Number.isSafeInteger(omitted.sequence)) {
      safeFromSequence = safeFromSequence === undefined
        ? omitted.sequence + 1
        : Math.max(safeFromSequence, omitted.sequence + 1);
    }
  }
  if (safeFromSequence !== undefined) result.snapshotFromSequence = safeFromSequence;
  if (Object.keys(editedVersions).length > 0) result.editedVersions = editedVersions;
  const startedFor = input.startedForId
    ? all.find(message => message.messageId === input.startedForId) ??
      input.reader?.document?.find(message => message.channelId === input.channelId && message.messageId === input.startedForId)
    : undefined;
  const summonedTarget = summonedTargetOf(startedFor, input.channelId, all, input.reader?.document);
  if (startedFor) {
    const backfilledAttachments = !startedFor.attachments?.length && summonedTarget?.attachments?.length
      ? summonedTarget.attachments.map((attachment) => ({
          ...attachment,
          channelId: attachment.channelId || summonedTarget.channelId || input.channelId,
          messageId: attachment.messageId || summonedTarget.messageId,
        }))
      : undefined;
    result.startedFor = backfilledAttachments ? { ...startedFor, attachments: backfilledAttachments } : startedFor;
    if (summonedTarget) {
      const baseReader = input.reader ?? {};
      const existingDoc = baseReader.document ?? [];
      const docWithSummon = existingDoc.some((block) => block.messageId === startedFor.messageId)
        ? existingDoc
        : [
            ...existingDoc,
            ...(existingDoc.some((block) => block.messageId === summonedTarget.messageId) ? [] : [summonedTarget]),
            startedFor,
          ];
      const launchTarget: ChannelMessage = {
        ...summonedTarget,
        entityVersion: 1,
        editedAt: undefined,
        editedBy: undefined,
      };
      result.startedForPrompt = renderAgentTurnMessage(
        launchTarget,
        { ...baseReader, document: docWithSummon },
        input.readAt ?? startedFor.sentAt,
      );
    } else {
      result.startedForPrompt = renderAgentTurnMessage(startedFor, input.reader ?? {}, input.readAt ?? startedFor.sentAt);
    }
  }
  for (const message of all) {
    const coWrite = launchCoWrite(message);
    if (coWrite) result.coWrite = coWrite;
  }
  // Work activity entries record a Run's own tool steps for humans; Agents skip
  // them in launch history so peers do not narrate or react to each other's steps.
  // Voice routing records have no human-facing prose. The current request already
  // carries its intent. The full transcript remains available by its visible id.
  const voice = voiceHandoffOf(startedFor?.metadata);
  const shown = all.filter((message) =>
    !message.recalledAt &&
    !message.deletedAt &&
    message.messageId !== input.startedForId &&
    message.messageId !== summonedTarget?.messageId &&
    !isWorkActivity(message.metadata) &&
    !voiceHandoffOf(message.metadata) && message.messageId !== voice?.voiceBlockId);
  // A new conversation's only message is the one the Run was started for: nothing goes in front of it.
  if (!shown.length) return result;
  const kept: string[] = [];
  let used = 0;
  for (let index = shown.length - 1; index >= 0; index--) {
    const entry = renderHistoryEntry(shown[index]!, input.readAt);
    const length = [...entry].length;
    if (used + length > maxChars && kept.length) break;
    used += length;
    kept.push(entry);
  }
  kept.reverse();
  const cut = kept.length < shown.length || !input.complete;
  const coverage = !cut
    ? `all ${shown.length} block(s), in order`
    : `the latest ${kept.length} block(s); earlier blocks were left out to fit — run ` +
      `\`xmatrix channel doc read ${input.channelId}\` (or \`xmatrix channel history ${input.channelId}\`) to read them`;
  const clock = input.readAt ? ` Read at ${input.readAt}.` : "";
  const transcript = `Channel document for ${input.channelId} — ${coverage}.\n` +
    "Every timestamp below is UTC (RFC-3339, trailing `Z`), and each line carries how long before the " +
    `read it was written.${clock} Quote those ages rather than recomputing them: your own clock may be in ` +
    "another zone, and an elapsed time measured against it is wrong by exactly that zone's UTC offset.\n\n" +
    `${kept.join("")}\nEnd of channel document.`;
  result.cut = cut;
  result.text = cut && input.about !== undefined ? `${renderAbout(input.about ?? undefined)}\n${transcript}` : transcript;
  return result;
}

/** Maximum peer Instances named in a launch context or refusal hint. */
const LAUNCH_PEERS_MAX = 20;

export interface ChannelPeerInstance {
  instanceId: string;
  name: string;
  address: string;
  harness: string;
  state: string;
}

/**
 * Other addressable Instances already in the Channel (live, waking/starting,
 * sleeping, or interrupted), derived from the authoritative Channel read.
 * Excludes the caller itself, `wake_failed`, and stopped Instances (which
 * ordinary messages cannot wake), and orders by numeric Channel ordinal.
 */
export function channelPeerInstances(
  records: readonly InstanceRecord[] | undefined,
  excludeInstanceId?: string,
  maxPeers = LAUNCH_PEERS_MAX,
): ChannelPeerInstance[] {
  if (!Array.isArray(records) || !records.length) return [];
  return records
    .filter((record) => record.id !== excludeInstanceId && isAddressableAgentInstance(record))
    .sort((left, right) => {
      const diff = Number(left.channelInstanceId) - Number(right.channelInstanceId);
      if (Number.isFinite(diff) && diff !== 0) return diff;
      return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
    })
    .slice(0, maxPeers)
    .map((record) => {
      const name = (record.registrationPresentation?.displayName || record.agentName).trim();
      return {
        instanceId: record.id,
        name,
        address: `@${name}:${record.channelInstanceId}`,
        harness: record.registration.harness,
        state: record.rest ?? record.status,
      };
    });
}

/**
 * Peer roster placed in a launch context so a newly started Agent knows which
 * sibling Instances are already live, waking, or sleeping in this Channel
 * before any of them has posted a message.
 */
export function renderPeerInstances(peers: readonly ChannelPeerInstance[]): string | undefined {
  if (!peers.length) return undefined;
  const lines = peers.map((peer) => `- \`${peer.address}\` (${peer.harness}, ${peer.state})`);
  return "## Other Agents in this Channel (read at launch)\n\n" +
    "Address an existing Instance with `@<name>:<instance>`; pass `--launch` only when you intentionally need another Instance.\n" +
    `${lines.join("\n")}\n`;
}

/**
 * Error copy when a send carries an unaddressed `@<agent>` without `--launch`.
 * Names only matching addressable Instances already in the Channel so an Agent
 * addresses the right peer instead of reflexively adding `--launch` (or being
 * pointed at an unrelated Agent).
 */
export function agentInstanceRequiredMessage(
  unaddressed: ReadonlyArray<{ text: string }>,
  peers: readonly ChannelPeerInstance[],
): string {
  const names = [...new Set(unaddressed.map((mention) => {
    const token = mention.text.trim().replace(/^@/u, "").split(/\s+/u)[0] ?? "";
    return token.split(":")[0]?.toLowerCase() ?? "";
  }).filter(Boolean))];
  const nameSet = new Set(names);
  const matched = nameSet.has("auto")
    ? peers
    : peers.filter((peer) => nameSet.has(peer.name.toLowerCase()) || nameSet.has(peer.harness.toLowerCase()));
  const shown = matched.slice(0, 6).map((peer) => peer.address);
  if (!shown.length) {
    const requested = names.filter((name) => name !== "auto");
    if (requested.length === 1) {
      return `Agent mentions require an Instance number (use @<agent>:<instance>), or --launch to start an Agent. No @${requested[0]} Instance is in this Channel. Nothing was sent.`;
    }
    if (requested.length > 1) {
      return "Agent mentions require an Instance number (use @<agent>:<instance>), or --launch to start an Agent. No matching Instance is in this Channel. Nothing was sent.";
    }
    return "Agent mentions require an Instance number (use @<agent>:<instance>), or --launch to start an Agent. Nothing was sent.";
  }
  return `Agent mentions require an Instance number (use @<agent>:<instance>), or --launch to start a new Agent. Already in this Channel: ${shown.join(", ")}. Nothing was sent.`;
}

/**
 * Reads the newest part of the Channel that fits the transcript budget, as `principal`, and renders
 * it. Pages run newest first and stop once the budget is spent, so a long conversation is no longer
 * read whole to keep only its end; the About is read only when the transcript was cut.
 */
export async function readLaunchContext(input: {
  channelId: string;
  startedForId?: string;
  reader?: AgentTurnReader;
  readAt: string;
  documentWindow?: (id: string) => Promise<readonly ChannelMessage[] | undefined>;
  history: (page: { beforeSequence?: number; limit: number }) => Promise<{
    messages: ChannelMessage[];
    hasMore: boolean;
    contentRevision?: number;
  }>;
  about: () => Promise<{ summary?: string; summarySource?: ChannelSummarySource } | null>;
  /** The conversation's linked pages as the reader may open them; a failed read leaves them out. */
  pages?: () => Promise<{ pages: PageDocument[]; readOnlyPageIds?: readonly string[] }>;
  /** Other live/starting/resting Instances already in the Channel; a failed read leaves them out. */
  peers?: () => Promise<ChannelPeerInstance[]>;
}): Promise<LaunchContext> {
  const pages = input.pages?.().catch(() => undefined);
  const peers = input.peers?.().catch(() => [] as ChannelPeerInstance[]);
  const messages: ChannelMessage[] = [];
  let beforeSequence: number | undefined;
  let complete = false;
  let estimated = 0;
  let snapshotContentRevision: number | undefined;
  const snapshotAt = new Date().toISOString();
  for (;;) {
    const page = await input.history({ beforeSequence, limit: LAUNCH_HISTORY_PAGE });
    if (snapshotContentRevision === undefined &&
        typeof page.contentRevision === "number" &&
        Number.isSafeInteger(page.contentRevision) &&
        page.contentRevision >= 0) {
      snapshotContentRevision = page.contentRevision;
    }
    messages.push(...page.messages);
    for (const message of page.messages) estimated += message.body.length + 160;
    const oldest = page.messages.reduce<number | undefined>((min, message) =>
      message.sequence === undefined ? min : Math.min(min ?? message.sequence, message.sequence), undefined);
    if (!page.hasMore || oldest === undefined || oldest <= 0 || oldest === beforeSequence) {
      complete = !page.hasMore;
      break;
    }
    if (estimated > LAUNCH_HISTORY_MAX_CHARS) break;
    beforeSequence = oldest;
  }
  const source = messages.find(message => message.messageId === input.startedForId);
  const document = input.startedForId && ((!complete && !source) || (source && needsDocumentWindow(source)))
    ? await input.documentWindow?.(input.startedForId).catch(() => undefined) : undefined;
  const render = (about?: { summary?: string; summarySource?: ChannelSummarySource } | null) => {
    const { cut, ...context } = renderLaunchContext({ channelId: input.channelId, messages, complete,
      startedForId: input.startedForId, reader: { ...input.reader, document }, readAt: input.readAt, about });
    return { cut, context };
  };
  const rendered = render();
  // The About is derived from the transcript; it is worth its read only when part of it was left out.
  const context = rendered.cut ? render(await input.about().catch(() => null)).context : rendered.context;
  if (snapshotContentRevision !== undefined) context.contentRevision = snapshotContentRevision;
  context.snapshotAt = snapshotAt;
  const linked = await pages;
  const sections = [
    renderPeerInstances(await peers ?? []),
    renderLinkedPages(linked?.pages ?? [], undefined, new Set(linked?.readOnlyPageIds ?? [])),
    context.text,
  ].filter((part): part is string => Boolean(part));
  if (sections.length) context.text = sections.join("\n");
  return context;
}

const LAUNCH_HISTORY_PAGE = 60;
