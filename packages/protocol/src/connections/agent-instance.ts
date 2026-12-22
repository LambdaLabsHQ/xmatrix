import { agentInstanceContractConstants } from "#mbt/runtime_contracts";
import type {
  AgentGoalStatus,
  AgentLifecycleLayer,
  AgentLifecycleReason,
  AgentLifecycleSnapshot,
  AgentLifecycleStatus,
  AgentPresentationSnapshot,
  AgentRuntimeState,
  ChannelAppMention,
  ChannelMessage,
  ClientNetworkSample,
  LiveAgentStatus,
  ObservabilityEvent,
  SerializedAgent,
  TraceInstanceHistoryAvailability,
} from "../authority.js";
import type { ChannelActivity } from "../channel-activity.js";
import type { LlmUsage } from "../authority-runtime.js";
import type { WorkingPresenceInput } from "../working-presence.js";
import type { ClientPlatform, ClientReleaseChannel } from "./client-metadata.js";
import { WIRE_CONTRACTS } from "../wire-contracts.js";
import type {
  AgentInstanceBlockStreamAbortMessage,
  AgentInstanceBlockStreamCloseMessage,
  AgentInstanceBlockStreamDeltaMessage,
  AgentInstanceBlockStreamOpenMessage,
  AgentInstanceBlockStreamResultMessage,
} from "../block-stream.js";

const AGENT_INSTANCE_CONTRACTS = agentInstanceContractConstants();

/**
 * Advertised in `agent_instance_connected.hubCapabilities` when the Hub honors
 * `agent_instance_connect.joinChannel` in the same round trip as connect.
 */
export const AGENT_CONNECT_JOIN_CHANNEL_CAPABILITY = AGENT_INSTANCE_CONTRACTS.connect_join_channel_capability;

/**
 * Advertised in `agent_instance_connected.hubCapabilities` when the Hub catches
 * up edited blocks (`sequence <= afterSequence`) on `join_channel` and
 * `replay_channel_history` using snapshot revision/timestamp/version watermarks.
 */
export const AGENT_JOIN_EDIT_CATCHUP_CAPABILITY = AGENT_INSTANCE_CONTRACTS.join_edit_catchup_capability;

export interface AgentEditCatchupCursor {
  editedAt: string;
  sequence: number;
}

export interface AgentInstanceJoinEditWatermark {
  /** Monotonic Channel content revision at snapshot/disconnect; lets Hub skip edit reads when unchanged. */
  afterContentRevision?: number;
  /** RFC-3339 timestamp of the client's last snapshot or live observation for edit catch-up. */
  editedAfter?: string;
  /** Oldest sequence covered by `editedVersions` (blocks in `[snapshotFromSequence, afterSequence]` absent from `editedVersions` were at v1). */
  snapshotFromSequence?: number;
  /** Map of `messageId -> entityVersion` for blocks in the snapshot window whose version exceeded 1. */
  editedVersions?: Record<string, number>;
  /** Keyset continuation cursor returned by a truncated `channel_joined`; tells Hub to resume from the next page. */
  editCatchupCursor?: AgentEditCatchupCursor;
}

export interface AgentInstanceInlineJoinChannel extends AgentInstanceJoinEditWatermark {
  requestId?: string;
  channelId: string;
  historyLimit: number;
  /** Reconnect waterline; Hub replays messages with a greater sequence. */
  afterSequence?: number;
}

/**
 * First message accepted by the Agent Instance connection endpoint.
 *
 * This describes one running process. It never creates or mutates an Agent
 * registration and carries no Space, Role-assignment, or machine-control authority.
 */
export interface AgentInstanceConnectMessage {
  type: "agent_instance_connect";
  requestId?: string;
  token: string;
  identityId?: string;
  name: string;
  runtime: {
    kind: string;
    clientVersion?: string;
    /** Coarse release track (`stable | beta | dev`), derived from `clientVersion` if omitted. */
    releaseChannel?: ClientReleaseChannel;
    /** Coarse OS family (`macos | windows | linux | ios | android`), zero host/hardware identifiers. */
    platform?: ClientPlatform | string;
    protocolVersion?: number;
    capabilities?: string[];
  };
  runContext?: Record<string, unknown>;
  /** Optional initial channel join folded into the connect round trip. */
  joinChannel?: AgentInstanceInlineJoinChannel;
}

export interface AgentInstanceJoinChannelMessage extends AgentInstanceJoinEditWatermark {
  type: "join_channel";
  requestId?: string;
  channelId: string;
  historyLimit: number;
  /** Reconnect waterline; Hub replays messages with a greater sequence. */
  afterSequence?: number;
}

export interface AgentInstanceReplayChannelHistoryMessage extends AgentInstanceJoinEditWatermark {
  type: "replay_channel_history";
  requestId?: string;
  channelId: string;
  historyLimit: number;
  /** Reconnect waterline; Hub replays messages with a greater sequence. */
  afterSequence?: number;
}

export interface AgentInstanceLeaveChannelMessage {
  type: "leave_channel";
  requestId?: string;
  channelId: string;
}

export interface AgentInstanceChannelMessage {
  type: "channel_message";
  requestId?: string;
  channelId: string;
  body: string;
  replyToMessageId?: string;
  appMentions?: ChannelAppMention[];
  metadata?: Record<string, unknown>;
}

/**
 * A fact the Run's runtime observed about its own work (docs/design/
 * conversation-activity.md §3.2). The Hub validates it, writes the entry's body
 * and metadata itself, and delivers it as context only.
 */
export interface AgentInstanceChannelActivityMessage {
  type: "channel_activity";
  requestId?: string;
  channelId: string;
  /** Pre-allocated message id (e.g. `workMessageId` from live frames) so the stored entry replaces the live row in place. */
  messageId?: string;
  /** Optional anchor block to place this activity entry immediately after in document order. */
  afterMessageId?: string;
  /** Optional parent block to place this activity entry directly under in document order. */
  underMessageId?: string;
  activity: ChannelActivity;
}

export interface AgentInstanceChannelMessageAck {
  type: "channel_message_ack";
  messageId: string;
  channelId: string;
  sequence?: number;
}

/** Runtime capability: consumes durable Agent Inbox wakes delivered as frames. */
export const AGENT_INBOX_FRAME_CAPABILITY = AGENT_INSTANCE_CONTRACTS.inbox_frame_capability;

/** Runtime capability: consumes native `document-comment` Agent Inbox wake frames. */
export const AGENT_INBOX_DOCUMENT_COMMENT_CAPABILITY = AGENT_INSTANCE_CONTRACTS.inbox_document_comment_capability;

/** Hub capability / client message type acknowledging a delivered Agent Inbox wake. */
export const AGENT_INBOX_ACK_CAPABILITY = AGENT_INSTANCE_CONTRACTS.inbox_ack_capability;

/** Acknowledges one durable Agent Inbox wake this Instance consumed; not a Channel message ack. */
export interface AgentInstanceInboxAckMessage {
  type: "agent_inbox_ack";
  requestId?: string;
  channelId: string;
  inboxId: string;
}

export interface AgentInstanceGetChannelHistoryMessage {
  type: "get_channel_history";
  requestId?: string;
  channelId: string;
  limit?: number;
  before?: string;
  beforeSequence?: number;
  afterSequence?: number;
  /** Read order: `"sequence"` (default) or `"position"` (document order). */
  order?: "sequence" | "position";
  beforePosition?: string;
  beforeMessageId?: string;
  afterPosition?: string;
  afterMessageId?: string;
}

export interface AgentInstancePresenceUpdateMessage extends Omit<AgentPresentationSnapshot, "pendingModel" | "pendingEffort"> {
  type: "presence_update";
  requestId?: string;
  status?: LiveAgentStatus;
  activity?: string;
  files?: string[];
  intent?: string;
  gitBranch?: string;
  capabilities?: string[];
  runtimeState?: AgentRuntimeState;
  /** `null` authoritatively clears a previously reported goal. */
  goal?: AgentGoalStatus | null;
  /** `null` authoritatively clears a queued model switch once applied or cancelled. */
  pendingModel?: string | null;
  /** `null` authoritatively clears a queued effort switch once applied or cancelled. */
  pendingEffort?: string | null;
}

export interface AgentInstanceModelSwitchResultMessage {
  type: "agent_model_switch_result";
  requestId: string;
  model?: string;
  error?: string;
  /** The switch cancelled a turn that was running; Hub decides its continuation. */
  interruptedTurn?: boolean;
  /** The Instance was busy: selection was queued for the next turn boundary. */
  queued?: boolean;
}

export interface AgentInstanceEffortSwitchResultMessage {
  type: "agent_effort_switch_result";
  requestId: string;
  effort?: string;
  error?: string;
  /** The switch cancelled a turn that was running; Hub decides its continuation. */
  interruptedTurn?: boolean;
  /** The Instance was busy: selection was queued for the next turn boundary. */
  queued?: boolean;
}

export type AgentTurnInterruptOutcome = "interrupted" | "idle" | "unsupported" | "error";

export interface AgentInstanceTurnInterruptResultMessage {
  type: "agent_turn_interrupt_result";
  requestId: string;
  outcome: AgentTurnInterruptOutcome;
  executionId?: string;
  error?: string;
}

/**
 * Emitted when a busy-queued model or effort switch actually settles at the
 * turn boundary, so Hub updates the original command receipt in place and
 * clears persisted wake/pending fields without posting a new Channel message.
 */
export interface AgentInstanceControlSwitchAppliedMessage {
  type: "agent_control_switch_applied";
  requestId?: string;
  switchRequestId: string;
  kind: "model" | "effort";
  selected: string;
  current?: string;
  error?: string;
}

export interface AgentInstanceLifecycleMessage {
  type: "agent_lifecycle";
  requestId?: string;
  channelId?: string;
  agentId?: string;
  /** Globally unique live instance id. */
  instanceId?: string;
  /** Per-channel ordinal used only for channel-visible addressing/display. */
  channelInstanceId?: string;
  agentName?: string;
  layer: AgentLifecycleLayer;
  status: AgentLifecycleStatus;
  reason?: AgentLifecycleReason;
  detail?: string;
  snapshot?: AgentLifecycleSnapshot;
  /** RFC 3339 time a `usage_limited` provider account resets, when known. */
  resetsAt?: string;
  /** What a `usage_limited` turn used up: `account`, the `scope` of one
   * scoped window (`Fable`), or `unresolved`. Older daemons send this; current
   * daemons send raw `resetsAt` + `usage` and let the Hub attribute it. Absent
   * without `usage` or `quotaScopeReason` means a pre-scope daemon (account). */
  quotaScope?: string;
  /** Why no reading or reset time could be supplied for Hub attribution. */
  quotaScopeReason?: string;
  /** The complete provider reading taken after the refusal. */
  usage?: LlmUsage;
  /** Tasks still pending when `background_tasks_interrupted` was observed. */
  pendingTasks?: number;
  ts?: string;
}

/** Observed outcome only. Hub owns retry timing, permits and the attempt budget. */
export interface AgentInstanceTurnRetryMessage {
  type: "agent_turn_retry";
  requestId?: string;
  operationId: string;
  action: "failed" | "completed" | "cancelled";
  threadId?: string;
  turnId?: string;
  safeToContinue?: boolean;
  errorMessage?: string;
  attemptToken?: string;
}

/**
 * The Instance's harness withdrew a question it had asked on a card: the
 * person answered in the Channel instead, or the turn it parked ended. A fact
 * only; the Hub settles the card, ends its wait and says so in the Channel.
 */
export interface AgentInstanceQuestionClosedMessage {
  type: "harness_question_closed";
  requestId?: string;
  channelId: string;
  /** The requestId the card was posted with, which names its message. */
  cardRequestId: string;
  /** When `"interrupted"`, the card was cancelled because the active turn was interrupted. */
  reason?: "interrupted";
}

/**
 * What a `/config` or `/fast` control did, reported as facts by the Instance
 * that applied it; the Hub words the Channel notice.
 */
export interface AgentInstanceParameterControlResultMessage {
  type: "agent_parameter_control_result";
  requestId?: string;
  channelId: string;
  /** The control message this answers. */
  sourceMessageId: string;
  parameter?: string;
  action: "query" | "select" | "toggle";
  /** The parameter's value as the session holds it after the control. */
  current?: string;
  /** A retained selection the provider has not confirmed yet; never an observed value. */
  pending?: string;
  choices?: string[];
  /** The provider's own note on the parameter (cooldown, disabled). */
  notice?: string;
  /** The original error when the control failed. */
  error?: string;
}

export type AgentInstanceNetworkSampleMessage = ClientNetworkSample & {
  type: "client_network_sample";
  requestId?: string;
};

export interface AgentInstanceEventPublishMessage {
  type: "event_publish";
  requestId?: string;
  channelId: string;
  eventType: string;
  payload: Record<string, unknown>;
  /** Host-generated identity used to correlate live and on-demand trace views. */
  eventId?: string;
  /** Host clock for the locally retained trace event. */
  timestamp?: string;
}

export type AgentInstanceTraceAvailability = TraceInstanceHistoryAvailability;

/**
 * Response to one Hub-originated, exact-session trace history request.
 *
 * The Agent host is the only payload source. Hub binds this response to the
 * authenticated socket and never accepts a caller-selected host or instance.
 */
export interface AgentInstanceTraceHistoryResultMessage {
  type: "trace_history_result";
  requestId: string;
  instanceId: string;
  availability: AgentInstanceTraceAvailability;
  /** No older retained event remains and nothing was evicted. */
  complete: boolean;
  /** Newest first in the negotiated order. */
  events: ObservabilityEvent[];
  /**
   * Cursor for the next older page, null on the oldest page. A host that pages
   * always sends the key; its absence marks a host that ignores `before`.
   */
  nextCursor?: string | null;
}

/**
 * The runtime declares it can report what its Instance is writing as it writes.
 * Only such a runtime is sent `live_output_wanted`.
 */
export const AGENT_RUNTIME_LIVE_OUTPUT = WIRE_CONTRACTS.liveOutput.capability;
/** The runtime supports interrupting the active turn without stopping the Instance. */
export const AGENT_RUNTIME_TURN_INTERRUPT = WIRE_CONTRACTS.liveOutput.turnInterruptCapability;
/** The runtime queues model/effort switches while busy until the next turn boundary. */
export const AGENT_RUNTIME_QUEUED_CONTROL_SWITCH = WIRE_CONTRACTS.liveOutput.queuedControlSwitchCapability;

/** What an Instance is doing at this moment of its turn. */
export const LIVE_OUTPUT_STATES = AGENT_INSTANCE_CONTRACTS.live_output_states as unknown as readonly ["thinking", "writing", "tool", "idle"];
export type LiveOutputState = typeof LIVE_OUTPUT_STATES[number];

/** A frame carries at most this much appended text; a runtime splits what is longer. */
export const LIVE_OUTPUT_APPEND_MAX_CHARS = WIRE_CONTRACTS.liveOutput.appendMaxChars;

/** A tool detail carries at most this many sanitized single-line characters. */
export const LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS = WIRE_CONTRACTS.liveOutput.toolDetailMaxChars;

/** A tool file diff carries at most this many sanitized characters. */
export const LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS = WIRE_CONTRACTS.liveOutput.toolDiffMaxChars;

/**
 * What one Instance is writing now, as it writes it. Never stored, never a
 * Channel message and never a trace: it reaches only the people the Hub
 * holds a current watch for, and a frame that reaches no one is dropped.
 */
export interface LiveOutputFrame {
  channelId: string;
  /** Increases by one per frame on a connection; a reader that sees a gap drops the text it holds. */
  seq: number;
  /** One run of text; a new id starts a new text and discards the previous one. */
  segmentId: string;
  state: LiveOutputState;
  /** Text added to the segment since the previous frame. Never tool input or output. */
  append?: string;
  /** With `tool`: the tool's name only. */
  toolName?: string;
  /** With `tool`: sanitized short target (file path, command summary, search query), at most `LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS` chars. Never raw tool output or secrets. */
  toolDetail?: string;
  /** With `tool`: sanitized unified diff for a file modification, at most `LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS` chars. Never raw secrets. */
  toolDiff?: string;
  /** Pre-allocated message id for the current work span; committed as a `work` activity entry under this id when the span finishes. */
  workMessageId?: string;
  /** Channel block/message id this live work anchors to (e.g. a block being edited in place or trigger message), for right-rail jump-to-block navigation. */
  anchorMessageId?: string;
  /** Epoch milliseconds when the current live phase (`thinking`, `writing`, or current `tool`) began. Hub stamps the authoritative phase clock on relayed `instance_live` frames. */
  phaseSince?: number;
  /** Unified working-cursor presence for this Run (`{ blockId, verb, object, since }`); Hub/Web bind `actor` from `instanceId`. */
  workingPresence?: WorkingPresenceInput;
  /**
   * The segment is a reply the Instance is writing: when it finishes, the
   * runtime sends it as a Channel message with this message id, and a reader
   * showing the text replaces it with that message. Absent for text that
   * stays local to the Run.
   */
  replyMessageId?: string;
  /** With `replyMessageId`: the message the reply answers. */
  replyToMessageId?: string;
  /**
   * Explicit document placement for a streaming reply (`after:<id>`), matching
   * `POST /messages` `afterMessageId`. Strictly orthogonal to `anchorMessageId`
   * (working-cursor attention). Mutually exclusive with `replyUnderMessageId`.
   */
  replyAfterMessageId?: string;
  /**
   * Explicit document placement for a streaming reply (`under:<id>`), matching
   * `POST /messages` `underMessageId`. Strictly orthogonal to `anchorMessageId`
   * (working-cursor attention). Mutually exclusive with `replyAfterMessageId`.
   */
  replyUnderMessageId?: string;
  /**
   * Target committed block id when this live stream is updating an existing block
   * in place (`⟦say edit:<id>⟧` or coalesced progress append) instead of creating
   * a new reply row.
   */
  editMessageId?: string;
  /** With `editMessageId`: `"replace"` replaces the block body; `"append"` appends a paragraph. */
  editMode?: "replace" | "append";
  /** With `replyMessageId`: the reply was given up and no message will come. */
  replyAbandoned?: boolean;
}

export interface AgentInstanceLiveOutputMessage extends LiveOutputFrame {
  type: "live_output";
}

/**
 * Someone is watching this Channel for the next `forMs` milliseconds, counted
 * by the runtime from when it gets this frame (a duration, so the two clocks
 * need not agree). The runtime reports `live_output` only while a watch
 * lasts, and nothing when none was ever announced.
 */
export interface AgentInstanceLiveOutputWantedMessage {
  type: "live_output_wanted";
  channelId: string;
  forMs: number;
}

/** Channel-local reports and acknowledgements emitted by one running Instance. */
export type AgentInstanceClientMessage =
  | AgentInstanceConnectMessage
  | { type: "ping"; requestId?: string }
  | { type: "refresh_auth"; requestId?: string; token: string }
  | { type: "unregister"; requestId?: string }
  | AgentInstanceJoinChannelMessage
  | AgentInstanceReplayChannelHistoryMessage
  | AgentInstanceLeaveChannelMessage
  | AgentInstanceChannelMessage
  | AgentInstanceChannelActivityMessage
  | AgentInstanceChannelMessageAck
  | AgentInstanceInboxAckMessage
  | AgentInstanceGetChannelHistoryMessage
  | AgentInstancePresenceUpdateMessage
  | AgentInstanceModelSwitchResultMessage
  | AgentInstanceEffortSwitchResultMessage
  | AgentInstanceTurnInterruptResultMessage
  | AgentInstanceControlSwitchAppliedMessage
  | AgentInstanceLifecycleMessage
  | AgentInstanceTurnRetryMessage
  | AgentInstanceQuestionClosedMessage
  | AgentInstanceParameterControlResultMessage
  | AgentInstanceNetworkSampleMessage
  | AgentInstanceEventPublishMessage
  | AgentInstanceLiveOutputMessage
  | AgentInstanceBlockStreamOpenMessage
  | AgentInstanceBlockStreamDeltaMessage
  | AgentInstanceBlockStreamCloseMessage
  | AgentInstanceBlockStreamAbortMessage
  | AgentInstanceTraceHistoryResultMessage;

/**
 * One committed message plus the transport facts an Instance needs. The message
 * travels verbatim under `message` — the frame owns no message field of its
 * own, so a delivery can never describe a different message than history does.
 */
interface AgentChannelDelivery {
  message: ChannelMessage;
  clientMessageId?: string;
  ackRequired?: boolean;
  /**
   * What the receiving Instance is being asked to do with this delivery.
   *
   * Absent is work: the Instance acts on it. `context` is orientation the Hub
   * is serving — the bounded window a fresh join receives so the Instance
   * starts where a Human UI would, and system facts the Hub narrates about the
   * channel. Context is still acknowledged, so the cursor advances and it is
   * not served again; it just never starts a turn.
   *
   * A reader that predates this field must keep treating
   * every delivery as work rather than silently dropping any of it, so the
   * field can only ever remove spurious turns, never real ones.
   */
  deliveryIntent?: "context";
  /**
   * The message as this Instance reads it in a turn, rendered by the Hub for this recipient
   * (hub/src/agent-turn-message.ts). A runtime that predates it renders `message` itself.
   */
  prompt?: string;
}

type AgentLiveChannelDelivery = AgentChannelDelivery & {
  type: "channel_message_received";
  /** Fresh live delivery may cancel the provider's active turn. */
  interruptRequested?: boolean;
  /**
   * With `interruptRequested`: a runtime that can steer joins this delivery to
   * the active turn instead of cancelling it. A runtime that cannot, or that
   * predates the field, interrupts as before.
   */
  steerAllowed?: boolean;
  /**
   * For edit catch-up wakes: the highest `entityVersion` whose edit actually
   * requested Agent notification, when newer silent edits have since bumped
   * `message.entityVersion`. Used by Hub and CLI dedup so a silent save after
   * an already-handled wake never triggers a duplicate turn.
   */
  wakeEntityVersion?: number;
};

type AgentReplayChannelDelivery = AgentChannelDelivery & {
  type: "channel_history_replay";
  /**
   * Hub's verdict on whether catch-up cancels the active turn, decided exactly
   * as for live delivery. Always present on catch-up from a Hub that decides
   * it; a runtime keeps its own older rule only when it is absent.
   */
  interruptRequested?: boolean;
  /** As for live delivery: the interrupt may steer the active turn instead. */
  steerAllowed?: boolean;
};

/** Channel-local deliveries and typed controls accepted by one running Instance. */
export type AgentInstanceServerMessage =
  | { type: "error"; requestId?: string; message: string;
      failure?: import("../runtime-operation-failure.js").RuntimeOperationFailure }
  | {
      type: "agent_instance_connected";
      agent: SerializedAgent;
      peers: SerializedAgent[];
      /** Canonical xMatrix Hub release semver when known (e.g. `4.16.1-beta.343`). */
      hubVersion?: string;
      /** Hub release track (`stable | beta | dev`) for runtime-to-Hub alignment. */
      hubReleaseChannel?: ClientReleaseChannel;
      /**
       * Client message types and features this Hub accepts beyond the original
       * set. A Hub closes the socket on a type it does not know, so a runtime
       * sends a newer type only when it is listed here.
       */
      hubCapabilities?: string[];
    }
  | { type: "presence"; online: boolean; agent: SerializedAgent }
  | {
      type: "agent_lifecycle";
      channelId?: string;
      agentId: string;
      instanceId?: string;
      channelInstanceId?: string;
      agentName: string;
      layer: AgentLifecycleLayer;
      status: AgentLifecycleStatus;
      reason?: AgentLifecycleReason;
      detail?: string;
      snapshot?: AgentLifecycleSnapshot;
      ts: string;
    }
  | { type: "pong"; requestId?: string; ts: string }
  | { type: "auth_refreshed"; requestId?: string; ts: string }
  | { type: "unregistered"; requestId?: string }
  | { type: "shutdown_requested"; reason?: string }
  | AgentInstanceLiveOutputWantedMessage
  | {
      type: "trace_history_requested";
      /** Ask a supporting host to preserve receipt order and return positions. */
      receivedOrder?: boolean;
      requestId: string;
      instanceId: string;
      maxEvents: number;
      since?: string;
      /** Exclusive cursor from a previous page's `nextCursor`. */
      before?: string;
      /** Host-encoded byte budget for this page. */
      maxBytes?: number;
      /** With `since` only: the host may wait this long for a newer event. */
      waitMs?: number;
    }
  | { type: "agent_turn_retry_decision"; requestId: string; operationId: string;
      action: "retry" | "stop"; threadId: string; turnId: string;
      attemptToken: string; input?: string; reason?: string }
  | { type: "agent_model_switch_requested"; requestId: string; model: string }
  | { type: "agent_effort_switch_requested"; requestId: string; effort: string }
  | { type: "agent_turn_interrupt_requested"; requestId: string; channelId: string; reason?: string }
  /** The Hub's instruction that this Instance continue the turn its switches
   * cancelled, sent to the Instance alone: it is not a Channel message. Sent
   * only to a runtime that lists `switch_continuation_frame`. */
  | { type: "agent_switch_continuation"; channelId: string; instanceId: string; requestIds: string[]; prompt: string }
  /** A durable Agent Inbox wake (for example a questionnaire card answer) sent
   * to the targeted Instance instead of becoming a Channel message. Sent only
   * to a runtime that lists `agent_inbox_frame`; acknowledged with
   * `agent_inbox_ack`. */
  | {
      type: "agent_inbox_wake";
      channelId: string;
      inboxId: string;
      wakeKind: string;
      sourceBlockId?: string;
      payload: Record<string, unknown>;
    }
  | {
      type: "channel_joined";
      requestId?: string;
      channelId: string;
      agent: SerializedAgent;
      serverTime?: string;
      /** Exact number of edit catch-up frames immediately following this `channel_joined` frame; CLI holds advancing its reconnect cursor to `serverTime` until all are delivered. */
      pendingEditCatchupCount?: number;
      /** Present when edit catch-up hit its per-batch page cap with more edited blocks remaining; CLI resumes from this cursor over the same socket before confirming batch completion. */
      editCatchupCursor?: AgentEditCatchupCursor;
    }
  | { type: "channel_left"; requestId?: string; channelId: string; agent: SerializedAgent }
  | AgentLiveChannelDelivery
  | AgentReplayChannelDelivery
  | { type: "channel_message_updated"; channelId: string; message: ChannelMessage }
  | import("../blocks.js").UnifiedBlockDiffFrame
  | {
      type: "channel_message_undelivered";
      requestId?: string;
      messageId: string;
      channelId: string;
      recipientId: string;
      recipientName?: string;
    }
  | {
      type: "channel_message_dispatched";
      requestId?: string;
      messageId: string;
      channelId: string;
      recipients: Array<{ id: string; name: string; online: boolean }>;
    }
  | {
      type: "channel_history";
      requestId?: string;
      channelId: string;
      messages: ChannelMessage[];
    }
  | { type: "enhanced_presence"; agent: SerializedAgent }
  | AgentInstanceBlockStreamResultMessage
  | { type: "rate_limited"; requestId?: string; retryAfterMs: number; message: string }
  | { type: "observable_event"; event: ObservabilityEvent };

/** Hub-authored Channel message binding, stored under reserved xmatrixTurnRetry metadata.
 * The instruction is exclusively the canonical message body, never a private input field. */
/**
 * The Hub's instruction that one Instance continue the turn a live switch
 * cancelled, committed in the Channel for a runtime that predates the
 * `agent_switch_continuation` frame. Only the named Instance, still waiting
 * on one of the named switches, runs it.
 */
export interface ChannelSwitchContinuation {
  version: 1;
  instanceId: string;
  /** The switch requests that cancelled the turn and landed. */
  requestIds: string[];
}

export interface ChannelTurnRetry {
  version: 1;
  state: "issued";
  runId: string;
  instanceId: string;
  ownerUserId: string;
  operationId: string;
  requestId: string;
  attemptToken: string;
  attempt: number;
  expiresAt: number;
}
