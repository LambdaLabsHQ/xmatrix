import { isHumanReadOnlyBlockKind } from "@xmatrix/protocol";
import type { AgentTraceTargetLike } from "./agent-trace-target";
import type { ThreadReplyPreview } from "./thread-reply-preview";
import type { MessageLinkOrigin } from "./message-link-origin";
/**
 * Pure message/timeline model types and equality helpers.
 * No imports of workspace UI view modules (sidebar/composer/timeline/chrome).
 */
import type { LlmUsage, UsageLimitSummary } from "./workspace-shell-domain-types";
import type {
  MessageAttachmentBinding,
  PreparedMessageAttachmentUpload,
} from "@/lib/relay-v2/message-attachment-upload-client";
import type {
  AgentGoalStatus,
  AgentInvocationSelections,
  AgentRuntimeState,
  FaceOf,
  ChannelAttachment,
  ChannelMessage,
  ChannelReaction,
  MessageSender,
  ObservabilityEvent,
  QuestionnaireState,
  SerializedAgentInstance,
  ChannelSnapshot,
} from "@xmatrix/protocol";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
} from "react";
import { UserFacingProblem } from "../../lib/user-facing-error";
import type { CommandNotice } from "./command-notices";
import type { SentUpload } from "./sent-upload";

export type ComposerSendSnapshot = {
  body: string;
  /** Pre-transform composer draft text (before inline picture / quote wrapping) for send conservation. */
  rawText?: string;
  /** Target channel captured when Send began, so async pre-send work commits only against that channel. */
  channelId?: string;
  /** Draft identity key when sent from an inline block composer rather than the channel tail draft. */
  draftIdentity?: string;
  invocationSelections?: AgentInvocationSelections;
  /** False when the draft defers automatic Agent launch while still mid-typing. */
  launch?: boolean;
  attachments: ChannelAttachment[];
  /** Files still uploading when Send was pressed; the message is appended once they land. */
  uploads?: SentUpload[];
  /** Explicit block target when sent from an inline document block REPL buffer. */
  replyTarget?: TimelineItem | null;
  /** Insert directly after this block (`after:<messageId>`). */
  afterMessageId?: string;
  /** Structural parent block id when written under a specific block (`under:<messageId>`). */
  underMessageId?: string;
  /** Pre-allocated client message id for single-owner live insert visual suppression across WS/HTTP arrival. */
  clientMessageId?: string;
  /** Suppresses rendering a duplicate optimistic `pending` row while the live insert editor stays visible until promotion. */
  silentPending?: boolean;
};

/** Channel attachment with optional in-flight Relay V2 upload binding. */
export type ComposerChannelAttachment = ChannelAttachment & {
  relayV2Upload?: PreparedMessageAttachmentUpload;
  /** Bytes behind the local object URL; CSP disallows fetching that URL. */
  localMediaBlob?: Blob;
  /** Browser-local source retained while this draft can switch upload quality. */
  sourceMedia?: { file: File; original: boolean };
};

export type ChannelAgentAvatarItem = {
  key: string;
  member: string;
  instance: SerializedAgentInstance;
  connectedAt?: string;
  instanceIndex: number;
};

export type AgentWorkItem = {
  key: string;
  agentId: string;
  instance: SerializedAgentInstance;
  sortIndex: number;
  label: string;
  agentLabel: string;
  status: string;
  /** Whose face the dock draws for it (protocol faces.ts). */
  face: FaceOf;
  activity?: string;
  intent?: string;
  files?: string[];
  usage?: LlmUsage;
  /**
   * Decided once by `agentInstanceUsageLimit`, not re-derived per surface: the
   * avatar renders this verdict rather than computing its own from `usage`.
   */
  usageLimit?: UsageLimitSummary;
  lastSeenAt?: string;
  latestEvent?: ObservabilityEvent;
  target: AgentTraceTarget;
  canStop?: boolean;
};

export type SystemNoticeTone = "fact" | "warning" | "error";

/**
 * Hub start/run notices are still `system_fact` provenance. The body is what
 * tells a human whether the fact is an ordinary narration, a queued wait, or a
 * hard failure — the timeline badge must follow that, or a silent queue looks
 * like a successful system fact.
 */
export function systemNoticeTone(body: string | undefined): SystemNoticeTone {
  const text = body?.trim() || "";
  if (/^xMatrix could not start/i.test(text) || /^Couldn't start @/i.test(text)) {
    return /queued|live control session|no live daemon/i.test(text)
      ? "warning"
      : "error";
  }
  // Launch refusals (machine offline, harness too old or signed out) start
  // nothing and queue nothing.
  if (/^Agent launch failed:/i.test(text)) return "error";
  // A turn that did not finish draws its own problem card; its Agent did
  // start, so it is never "couldn't start", whatever its detail says.
  if (/^xMatrix could not complete this /iu.test(text)) return "fact";
  if (/management overlay unavailable/i.test(text) || /usage limit/i.test(text)) {
    return "error";
  }
  return "fact";
}

export function messageProvenance(
  metadata: Record<string, unknown> | undefined
): TimelineItem["provenance"] {
  const value = metadata?.xmatrixProvenance;
  return value === "system_fact" ||
    value === "management_judgment" ||
    value === "approved_action_result"
    ? value
    : undefined;
}

/**
 * Rich metadata for one message. Live socket frames and channel history reads
 * both deliver it as `metadata`; they disagreed once, which silently dropped
 * provenance badges, request-broker cards, and system-notice identity on reload.
 */
export function messageRichMetadata(
  message: ChannelMessage
): Record<string, unknown> | undefined {
  return message.metadata;
}

/**
 * Hub system notices (stop results, machine requests, run failures) are written
 * under the owning user's principal so the relay can authorize the append, but
 * they are deterministic xMatrix facts, not something that user said. The hub
 * marks them with `xmatrixSystemNotice` and stamps the reserved xMatrix label on
 * the sender snapshot; without this check the timeline would treat them as human
 * messages and paint them with the owner's presence avatar.
 */
export function isXMatrixSystemNoticeMessage(message: ChannelMessage): boolean {
  if (messageRichMetadata(message)?.xmatrixSystemNotice !== true) return false;
  const label = message.from.label.trim().toLowerCase();
  return label === "xmatrix" || label.startsWith("xmatrix ");
}

export function isHumanReadOnlyBlock(item: TimelineItem): boolean {
  return item.provenance === "system_fact" && isHumanReadOnlyBlockKind(item.metadata?.kind);
}

export function timelineItemId(
  clientMessageId: string | undefined,
  messageId: string | undefined
): string {
  if (clientMessageId) return `client:${clientMessageId}`;
  if (messageId) return `message:${messageId}`;
  return `message:unknown`;
}

export function shortId(id: string): string {
  return id.slice(0, 8);
}

export function agentInstanceDisplayName(instance: SerializedAgentInstance): string {
  return instance.label || shortId(instance.id);
}

export function messageAttachmentBindings(
  attachments: readonly ChannelAttachment[],
): MessageAttachmentBinding[] {
  return attachments.map((attachment) => {
    const upload = (attachment as ComposerChannelAttachment).relayV2Upload;
    if (!upload) {
      throw new UserFacingProblem("This draft contains an outdated attachment. Remove it and attach the file again.");
    }
    const presentationResidual = {
      ...(attachment.durationMs === undefined ? {} : { durationMs: attachment.durationMs }),
      ...(attachment.width === undefined ? {} : { width: attachment.width }),
      ...(attachment.height === undefined ? {} : { height: attachment.height }),
      ...(attachment.transcodingStatus === undefined
        ? {}
        : { transcodingStatus: attachment.transcodingStatus }),
    };
    return {
      ...upload,
      ...(Object.keys(presentationResidual).length > 0 ? { presentationResidual } : {}),
    } satisfies MessageAttachmentBinding;
  });
}

export type AgentTraceTarget = AgentTraceTargetLike & {
  connectedAt?: string;
  name: string;
  status?: string;
  activity?: string;
  gitBranch?: string;
  goal?: AgentGoalStatus;
  /** Whose face heads its trace; an Agent known only by its Instance is drawn from that. */
  face?: FaceOf;
  runtimeState?: AgentRuntimeState;
  usage?: LlmUsage;
};

export type ThreadReplyParticipant = {
  id: string;
  author: string;
  face: FaceOf;
};

export type GitHubSlipEntry =
  | { kind: "pull_request"; ref: { repository: string; number: number; url: string }; items: TimelineItem[]; title?: string }
  | { kind: "workflow_run"; item: TimelineItem };

export type TimelineItem = {
  localFailure?: import("./flow-edit-memory").FlowFailure;
  conflictingBody?: string;
  localSave?: "saving" | "flushing" | "failed";
  id: string;
  messageId?: string;
  channelId?: string;
  sequence?: number;
  author: string;
  body: string;
  replyToMessageId?: string;
  replyTo?: {
    messageId: string;
    author: string;
    body: string;
    /** Quoted message's own sequence, so a jump can seek instead of paging. */
    sequence?: number;
  };
  attachments?: ChannelAttachment[];
  metadata?: Record<string, unknown>;
  annotations?: readonly Record<string, unknown>[];
  mentionReadStatuses?: ChannelMessage["mentionReadStatuses"];
  reactions?: ChannelReaction[];
  threadChannelId?: string;
  /** The child channel that owns replies to this message, when it exists. */
  threadChannel?: ChannelSnapshot;
  threadReplyCount?: number;
  threadUpdatedAt?: string;
  threadReplyParticipants?: ThreadReplyParticipant[];
  threadReplies?: ThreadReplyPreview[];
  editedAt?: string;
  editedBy?: MessageSender;
  previousBody?: string;
  entityVersion?: number;
  recalledAt?: string;
  sentAt: string;
  /** Whose face the row is drawn with: its sender's, built once from the message (protocol faces.ts). */
  face: FaceOf;
  own?: boolean;
  isEvent?: boolean;
  eventType?: ObservabilityEvent["type"];
  senderKind?: "agent" | "app" | "user" | "system";
  senderId?: string;
  senderOwnerLabel?: string;
  senderMachineLabel?: string;
  senderMachineId?: string;
  senderMachineOwnerUserId?: string;
  senderInstanceId?: string;
  senderMention?: string;
  /** Set when the message arrived over a cross-Channel link. */
  linkOrigin?: MessageLinkOrigin;
  senderGoal?: AgentGoalStatus;
  senderGitBranch?: string;
  /** Raw runtime model id when stamped, distinct from the model chip's display label. */
  senderModelId?: string;
  senderStatusChips?: MessageStatusChip[];
  provenance?: "system_fact" | "management_judgment" | "approved_action_result";
  reservedSystemAgent?: boolean;
  /** A questionnaire card's state as the Hub settled it: answered or withdrawn. */
  questionnaireState?: QuestionnaireState;
  /** Live Instances whose running turn this message's `@` interrupted. */
  interruptedInstances?: readonly import("@xmatrix/protocol").CommandResultInterrupt[];
  /** Existing Instances reused by a `reuse:` / `@target?` summon in this message. */
  reusedInstances?: readonly import("@xmatrix/protocol").CommandResultReusedInstance[];
  /** App connector receipts owned directly by this invocation message via `commandResult`. */
  ownedConnectorReceipts?: readonly import("@xmatrix/protocol").CommandResultConnectorReceipt[];
  /**
   * Connector receipts answering the connector command this message wrote, oldest first: the
   * command draws them after its `@` instead of each taking a row (conversation-activity-rows.ts).
   */
  connectorResults?: TimelineItem[];
  /** Same-channel Norn request cards (`norn:<ref>:0`) owned by this message's `norn run` blocks and rendered inline at their waiting/traced line. */
  ownedNornCards?: TimelineItem[];
  /**
   * Bare GitHub PR/workflow-run fact entries explicitly referenced by this prose message's URLs
   * and absorbed into the message so they render in place at the referencing paragraph instead of
   * trailing at the bottom (conversation-activity-rows.ts).
   */
  ownedGitHubSlips?: GitHubSlipEntry[];
  /**
   * Connector call groups explicitly embedded (`xmatrix:connector/<provider>` / `connector:<provider>`)
   * or receipt-URL-matched by this prose message and absorbed so they render in place at the
   * referencing paragraph instead of trailing below (conversation-activity-rows.ts).
   */
  ownedConnectorGroups?: TimelineItem[];
  /**
   * Two or more consecutive connector calls by the same sender in one turn, collapsed into a
   * single expandable row (conversation-activity-rows.ts).
   */
  connectorCalls?: TimelineItem[];
  /**
   * Execution traces (`kind: "work"`) attributed as block-level proof terms to this host block
   * instead of taking standalone main-stream rows (conversation-activity-rows.ts).
   */
  attachedWorkTraces?: TimelineItem[];
  /**
   * Authoritative block-level evaluation traces from `data.block_evaluation_traces`
   * explicitly bound to this host block via `subjectBlockId` (outside `channel_messages`).
   */
  ledgerEvaluationTraces?: readonly import("@xmatrix/protocol").BlockEvaluationTraceRecord[];
  /**
   * Unanchored legacy execution traces folded by actor into a single collapsed row when
   * no causal host block exists (prevents multi-row `worked for` stacks).
   */
  foldedWorkTraces?: TimelineItem[];
  /**
   * Consecutive `turn_stalled` notices for the same instance (or legacy stretch) folded
   * into one compact status slip, ordered oldest first (conversation-activity-rows.ts).
   */
  foldedStalledNotices?: TimelineItem[];
  /** The original sender scope survives system-notice face normalization. */
  problemIdentity?: import("@xmatrix/protocol").AgentProblem;
  problemUpdate?: import("@xmatrix/protocol").CommandResult["problem"];
  problem?: { count: number; latest: TimelineItem; retry?: TimelineItem };
  /**
   * Read-only connector calls (`xmatrixConnectorResultVisibility`) attributed as block-level
   * proof terms to this host block instead of polluting the prose stream.
   */
  attachedConnectorTraces?: TimelineItem[];
  /** Hub receipts for the command this message wrote, drawn on that command (command-notices.ts). */
  commandNotices?: CommandNotice[];
  /**
   * A folded row: the activity entries and superseded reports of one run of the
   * same sender, oldest first (conversation-activity-rows.ts). Never a message.
   */
  folded?: TimelineItem[];
  /**
   * Set on a folded row that is one stretch of bare GitHub facts (pull request
   * openings/verdicts/merges and followed workflow run verdicts), ordered oldest
   * to newest by each entry's latest event so timestamps down the slip read
   * chronologically (conversation-activity-rows.ts).
   */
  githubSlip?: GitHubSlipEntry[];
  /**
   * Collapsed PR lifecycle group produced by `applyAutoFoldToTimelineRows` (timeline-auto-fold.ts).
   */
  autoFold?: Extract<import("./timeline-auto-fold").AutoFoldEntry, { kind: "pr_lifecycle" }>;
  /** Same sender as the row above, moments later, with the same tags: no header. */
  continuation?: boolean;
  /** Fractional document-order sort key when positioned via `after:` or `under:`. */
  position?: string;
  /** Structural parent block id when positioned `under:<messageId>`. */
  parentMessageId?: string;
  /** Write-time anchor block id when positioned `after:<messageId>`. */
  afterMessageId?: string;
  /**
   * A block its Agent is still streaming (`channel-block-stream-store.ts`). The row is
   * the coming message's own row, by its id; its words are read live and it
   * cannot be answered, reacted to or copied until the message stands there.
   */
  writing?: true;
  /** Client-only outbound status while the POST is in flight or failed. */
  sendStatus?: "pending" | "unconfirmed" | "failed";
  sendError?: string;
  /** Files of a pending row still uploading, drawn with their progress. */
  uploads?: SentUpload[];
  clientMessageId?: string;
};

/** Personal presentation of a parent's direct child Channels. */

export type ChannelNavItemProps = {
  channel: ChannelSnapshot;
  /** This Channel's events only (`channelEventViews`), so other Channels' events do not re-render the row. */
  events: readonly ObservabilityEvent[];
  active: boolean;
  /** Compact unified desktop Flow + Memory sidebar presentation (3-step Swiss indent, no `#` hash, brass dot for waiting). */
  unifiedDesktop?: boolean;
  /** True when the currently open Memory document links to this Flow (ink cue only, never a competing row fill). */
  linkedPeer?: boolean;
  unreadCount?: number;
  /* The reader's cursor for this Channel, and whether cursors are loaded. A
     message reaches the row's own Channel before the list hears of it; with
     these the row counts it then, so the badge moves with the preview. */
  readCount?: number;
  readCountsBaselineReady?: boolean;
  hasUnreadMention?: boolean;
  isPinnedRoot: boolean;
  /** True on the last pinned row in unified desktop when unpinned Flows follow it. */
  pinnedSectionEnd?: boolean;
  /* The row passes its own Channel, so one stable handler serves every row. */
  onSelect: (channel: ChannelSnapshot) => void;
  onTogglePinned: (channel: ChannelSnapshot) => void;
  /** Present while the conversation waits on the reader: they are done with it. */
  onMarkDone?: (channel: ChannelSnapshot) => void;
  onOpenContextMenu: (
    channel: ChannelSnapshot,
    event: ReactMouseEvent<HTMLElement> | ReactKeyboardEvent<HTMLElement>,
  ) => void;
};

type MessageStatusChip = {
  id: string;
  label: string;
  value?: string;
  percent?: number;
  resetAt?: string;
};

/** Reply previews only carry a sequence when the quoted message actually has a usable one. */
export function replyPreviewSequence(sequence: number | undefined): { sequence?: number } {
  return typeof sequence === "number" && Number.isFinite(sequence) && sequence > 0
    ? { sequence }
    : {};
}
