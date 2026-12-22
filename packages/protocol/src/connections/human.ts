import {
  anyStr,
  asRecord,
  decodeRecord,
  isoTimestamp,
  lit,
  oneOf,
  opt,
  posInt,
  str,
} from "../codec.js";
import { BROWSER_PAGE_METADATA_KEY, browserPageOf, type BrowserPage } from "../browser-page.js";
import type { AgentRegistrationKey } from "../agent-registration.js";
import type { WorkingPresenceInput, WorkingPresenceRecord } from "../working-presence.js";
import type { LiveBlockDraftInput, LiveBlockDraftRecord } from "../live-block-draft.js";
import type { ClientPlatform, ClientReleaseChannel } from "./client-metadata.js";
import type {
  AgentLifecycleLayer,
  AgentLifecycleReason,
  AgentLifecycleSnapshot,
  AgentLifecycleStatus,
  AuthUser,
  ChannelMessage,
  LlmUsage,
  MessageSender,
  ObservabilityEvent,
  SerializedAgent,
  SerializedChannel,
  SerializedSpace,
  TraceAccessGrant,
} from "../authority.js";
import { rfc3339TimestampEpochNanoseconds } from "../timestamp.js";

/**
 * The Hub refused a `human_connect` credential (expired, invalid, or not a
 * Human's). It answers with this failure code and closes the socket with
 * `HUMAN_AUTH_REQUIRED_CLOSE_CODE`; dialling again with the same token is
 * refused again, so a client renews its session first.
 */
export const HUMAN_AUTH_INVALID_FAILURE_CODE = "human_auth_invalid";
export const HUMAN_AUTH_REQUIRED_CLOSE_CODE = 4401;

/** First message accepted by the Human connection endpoint. */
export interface HumanConnectMessage {
  type: "human_connect";
  requestId?: string;
  token: string;
  device?: {
    client?: string;
    label?: string;
    /** Coarse platform hint (normalized by Hub to `macos | windows | linux | ios | android`). */
    platform?: ClientPlatform | string;
    version?: string;
    /** Coarse release track (`stable | beta | dev`), derived from `version` if omitted. */
    releaseChannel?: ClientReleaseChannel;
    protocolVersion?: number;
    /**
     * Optional behaviours this client handles. `presence_digest`: Agent
     * presence for conversations it is not showing may arrive batched in one
     * `presence_digest` frame per second instead of one frame per change.
     * `presence_coverage_v1`: it reads a Channel's `presenceCoverage`, so it
     * may be sent `channel_updated` frames that speak only for Agents.
     */
    capabilities?: string[];
  };
}

export const HUMAN_CLIENT_PRESENCE_DIGEST = "presence_digest";

/**
 * The client keeps the people it knows when a Channel snapshot says it speaks
 * only for Agents. A client without it reads every snapshot as complete, so
 * it is never sent one that is not: it learns Agent changes from their cards.
 */
export const HUMAN_CLIENT_PRESENCE_COVERAGE = "presence_coverage_v1";

/** Flat Instance records are independent of Channel metadata and Human presence. */
export const HUMAN_CLIENT_INSTANCE_RECORDS = "instance_records_v1";

/**
 * The client reads pages for its person's Agents (the Chrome extension's side
 * panel): only such a client is sent `browser_read_requested`, so with none
 * connected the Agent hears at once that the browser is not there.
 */
export const HUMAN_CLIENT_BROWSER_READ = "browser_read_v1";

/**
 * Agent presence for conversations this socket is not showing, batched: the
 * latest card per Agent and Instance set since the previous digest. Each card
 * means exactly what an `enhanced_presence` frame with it would.
 */
export type HumanPresenceDigestMessage = {
  type: "presence_digest";
  agents: SerializedAgent[];
};

export interface HumanFocusChannelMessage {
  type: "user_focus_channel";
  requestId?: string;
  /** The channel currently shown by this Human client, or null when none is shown. */
  channelId: string | null;
  /** Optional bounded online tail returned on the already-authenticated socket. */
  historyLimit?: number;
  /** Read order for the initial history window: `"sequence"` (default) or `"position"`. */
  order?: "sequence" | "position";
  /** When true, Hub streams a `channel_open_bundle` frame with traces/launches/page-edits/approvals right after `channel_history`. */
  includeOpenBundle?: boolean;
  /** Optional: include channel document outline entries inside `channel_open_bundle`. */
  includeOutline?: boolean;
  /** Optional: caller's cached contentRevision for zero-body unchanged/delta focus replies. */
  knownContentRevision?: number;
  /** Optional: caller's cached authoritative head sequence paired with `knownContentRevision`. */
  knownHeadSequence?: number;
}

/** Lightweight layout-only page summary for inline `page:<id>` chips (title + section headings + headRevision, no body). */
export interface ChannelOpenBundlePageSummary {
  pageId: string;
  title: string;
  headRevision: number;
  sections?: Record<string, string>;
}

export type ChannelOpenBundlePrivateConnectorResult =
  | { status: "ok"; detail: string }
  | { status: "unavailable" };

/** Sidecar datasets bundled for a newly focused/opened Channel or adjacent spatial region to paint final layout in one pass. */
export interface ChannelOpenBundle {
  channelId: string;
  spaceId: string;
  evaluationTraces?: import("../block-evaluation-trace.js").BlockEvaluationTraceRecord[];
  pendingCrossSpaceReads?: unknown[];
  connectorActionRequests?: unknown[];
  agentLaunches?: {
    sourceMessageIds: string[];
    page: import("../agent-launch.js").AgentInvocationQueryPage;
  };
  pageEdits?: {
    messageIds: string[];
    spaceId: string;
    edits: unknown[];
  };
  memoryCursorTrail?: unknown[];
  linkedPages?: unknown[];
  /** Layout-only page metadata keyed by `pageId` for inline `page:` chips. */
  pageSummaries?: Record<string, ChannelOpenBundlePageSummary>;
  /** Full current `PageDocument` records keyed by `pageId` for inline Memory windows & PageEditCards in this region. */
  pageDocuments?: Record<string, unknown>;
  /** Historical `PageDocument` revisions keyed by `${pageId}:${revision}` for PageEditCard diffs & Memory auto-diff baselines. */
  pageRevisions?: Record<string, unknown>;
  /** Retained private connector results owned by the requesting Human keyed by `messageId`. */
  privateConnectorResults?: Record<string, ChannelOpenBundlePrivateConnectorResult>;
  outline?: {
    entries: unknown[];
  };
}

export type HumanChannelOpenBundleMessage = {
  type: "channel_open_bundle";
  /** Authority of the history window that requested this delayed bundle. */
  contentAuthority?: { protocolVersion: number; contentRevision: number };
  requestId?: string;
} & ChannelOpenBundle;

/**
 * The web client's heartbeat. The Hub answers this exact frame with
 * `HUMAN_HEARTBEAT_PONG` itself (a WebSocket auto-response) without waking the
 * Durable Object that holds the socket, so the web can probe often for free.
 * The CLI's Agent Instance heartbeat sends the same frame: a Relay Runtime has
 * one auto-response for all its sockets.
 * Both are compared byte for byte: never build them any other way.
 */
export const HUMAN_HEARTBEAT_PING = '{"type":"ping","requestId":"web-heartbeat"}';
export const HUMAN_HEARTBEAT_PONG = '{"type":"pong","requestId":"web-heartbeat"}';

/**
 * The client shows what a Channel's Agents are writing as they write it. Only
 * such a client is sent `instance_live`.
 */
export const HUMAN_CLIENT_INSTANCE_LIVE = "instance_live_v1";

/**
 * The client consumes unified `working_presence` frames (Agents and Humans)
 * on Channels it watches.
 */
export const HUMAN_CLIENT_WORKING_PRESENCE = "working_presence_v1";

/**
 * The client consumes real-time transient `channel_live_block_draft` frames
 * for collaborative in-place Channel block editing.
 */
export const HUMAN_CLIENT_LIVE_BLOCK_DRAFT = "live_block_draft_v1";

/** A watch lasts this long; a client still showing the Channel asks again before it ends. */
export const CHANNEL_LIVE_WATCH_MS = 60_000;

/**
 * "I am looking at this Channel: show me what its Agents write as they write
 * it." The Hub decides whether this person may read the Channel when it gets
 * the frame, and the watch it grants ends by itself after
 * `CHANNEL_LIVE_WATCH_MS`.
 */
export interface HumanWatchChannelLiveMessage {
  type: "user_watch_channel_live";
  requestId?: string;
  channelId: string;
}

/**
 * A Human's live working cursor in a Channel (focused/editing/speaking block).
 * Hub stamps `actor` from the authenticated Human session and relays a
 * `HumanWorkingPresenceMessage` to watchers holding `HUMAN_CLIENT_WORKING_PRESENCE`.
 */
export interface HumanUpdateWorkingPresenceMessage {
  type: "user_working_presence";
  requestId?: string;
  channelId: string;
  presence: WorkingPresenceInput;
}

/** Unified live working-cursor record for one Agent or Human in a watched Channel. */
export interface HumanWorkingPresenceMessage {
  type: "working_presence";
  channelId: string;
  record: WorkingPresenceRecord;
}

/**
 * A Human's real-time transient block edit/insert draft in a Channel (`live_block_draft_v1`).
 * Hub stamps `actor` from the authenticated session, relays to watching Human clients with
 * `HUMAN_CLIENT_LIVE_BLOCK_DRAFT`, writes nothing to PostgreSQL, and wakes zero Agents.
 */
export interface HumanUpdateLiveBlockDraftMessage {
  type: "user_live_block_draft";
  requestId?: string;
  channelId: string;
  draft: LiveBlockDraftInput;
}

/** Transient live block draft broadcast to Human watchers in a Channel. */
export interface HumanLiveBlockDraftMessage {
  type: "channel_live_block_draft";
  channelId: string;
  draft: LiveBlockDraftRecord;
}

/** One Instance's live output, for a person holding a current watch of its Channel. */
export type HumanInstanceLiveMessage =
  { type: "instance_live"; instanceId: string; actorName?: string } & import("./agent-instance.js").LiveOutputFrame;

export type HumanClientMessage =
  | HumanConnectMessage
  | HumanFocusChannelMessage
  | HumanWatchChannelLiveMessage
  | HumanUpdateWorkingPresenceMessage
  | HumanUpdateLiveBlockDraftMessage
  | { type: "ping"; requestId?: string };

/**
 * "This Space's Channel catalog changed — re-read stale indexes."
 *
 * The frame intentionally carries no Channel facts. Catalog reads remain the
 * only ACL-enforcing source of rows; this monotonic watermark merely makes
 * inactive indexes (notably Flat and collapsed child pages) converge promptly.
 */
export type HumanChannelCatalogChangedMessage = {
  type: "space_channel_catalog_changed";
  spaceId: string;
  revision: number;
};

/**
 * The workspace lists whose changes the Human socket announces. A list a
 * client must keep current is named here once: the Hub announces a committed
 * change of it, and the client re-reads it on that frame instead of on a timer.
 */
export const WORKSPACE_RESOURCE_KINDS = [
  "channel_transfers", "cross_space_reads", "connector_action_requests", "launch_targets", "page_comments",
] as const;

export type WorkspaceResourceKind = (typeof WORKSPACE_RESOURCE_KINDS)[number];

/**
 * "Re-read this workspace list." The frame carries no row facts. While the
 * Human socket is up, the web client stops polling these lists and invalidates
 * the named one. `revision` is only the committed-event watermark.
 */
export type HumanWorkspaceResourceChangedMessage = {
  type: "workspace_resource_changed";
  spaceId: string;
  resource: WorkspaceResourceKind;
  channelId?: string;
  revision: number;
};

/**
 * A registration's account quota was read again and changed. Every Agent this
 * client shows under the registration takes it the way a Channel read would
 * have projected it (`withRegistrationQuota`): the account fields are
 * replaced and each Instance keeps its own counters. It is sent to the user
 * whose machine was probed or whose Agent reported; others see the reading on
 * the presence cards of the Agents they watch.
 */
type HumanRegistrationQuotaMessage = {
  type: "registration_quota";
  registration: AgentRegistrationKey;
  usage: LlmUsage;
};

export type HumanTraceAccessServerMessage =
  | { type: "trace_access_requested"; grant: TraceAccessGrant }
  | { type: "trace_access_updated"; grant: TraceAccessGrant };

/**
 * An Agent asks to read a page through its owner's browser: the extension's
 * side panel answers (`browser_read_answer`). `target` is `conversation` (the
 * page the conversation was started from) or the address of a tab the person
 * has open; another tab is read only after the person allows it.
 */
export interface HumanBrowserReadRequestedMessage {
  type: "browser_read_requested";
  requestId: string;
  channelId: string;
  target: string;
  agentName: string;
}

/**
 * The side panel's answer: the page's text, or why it was not read. `pages` names the other tabs the person
 * joined to the same conversation (title and address only), each readable by its address.
 */
export type BrowserReadAnswer =
  | { title: string; href: string; text: string; pages?: BrowserPage[] }
  | { refusal: string };

const MAX_BROWSER_READ_PAGES = 8;

/** Bounds an answer from the person's browser: a web page's title, address and at most 200,000 characters of text. */
export function parseBrowserReadAnswer(value: unknown): BrowserReadAnswer | null {
  const record = asRecord(value);
  if (!record) return null;
  if (typeof record.refusal === "string") return record.refusal.length <= 500 ? { refusal: record.refusal } : null;
  const parsed = decodeRecord(record, {
    title: anyStr(300),
    href: str(2_000, { pattern: /^https?:\/\//u }),
    text: anyStr(200_000),
  });
  if (!parsed) return null;
  const pages = Array.isArray(record.pages)
    ? record.pages.slice(0, MAX_BROWSER_READ_PAGES)
      .map((page) => browserPageOf({ [BROWSER_PAGE_METADATA_KEY]: page }))
      .filter((page): page is BrowserPage => page !== null)
    : [];
  return { ...parsed, ...(pages.length > 0 ? { pages } : {}) };
}

export type HumanServerMessage =
  | { type: "error"; requestId?: string; message: string; failure?: import("../runtime-operation-failure.js").RuntimeOperationFailure }
  /** `ts` is absent on the auto-response to `HUMAN_HEARTBEAT_PING`. */
  | { type: "pong"; requestId?: string; ts?: string }
  | { type: "auth_refreshed"; requestId?: string; ts: string }
  | { type: "user_subscribed"; requestId?: string; user: AuthUser }
  | {
      type: "human_connected";
      requestId?: string;
      user: AuthUser;
      /** Canonical xMatrix Hub release semver when known (e.g. `4.16.1-beta.343`). */
      hubVersion?: string;
      /** Hub release track (`stable | beta | dev`) for client-to-Hub alignment. */
      hubReleaseChannel?: ClientReleaseChannel;
      /** Feature capabilities advertised by this Hub for progressive rollout. */
      hubCapabilities?: string[];
    }
  | { type: "unregistered"; requestId?: string }
  | { type: "shutdown_requested"; reason?: string }
  | { type: "agent_list"; requestId?: string; agents: SerializedAgent[] }
  | { type: "presence"; online: boolean; agent: SerializedAgent }
  | { type: "enhanced_presence"; agent: SerializedAgent }
  | HumanPresenceDigestMessage
  | { type: "instance_activity"; activities: import("../instance-record.js").InstanceActivity[] }
  | HumanInstanceLiveMessage
  | HumanWorkingPresenceMessage
  | HumanLiveBlockDraftMessage
  | import("../block-stream.js").HumanChannelBlockStateMessage
  | { type: "instance_records"; records: import("../instance-record.js").InstanceRecord[] }
  | HumanRegistrationQuotaMessage
  | {
      type: "agent_lifecycle";
      ts: string;
      status: AgentLifecycleStatus;
      layer: AgentLifecycleLayer;
      agentName: string;
      agentId: string;
      channelId?: string;
      channelInstanceId?: string;
      instanceId?: string;
      reason?: AgentLifecycleReason;
      snapshot?: AgentLifecycleSnapshot;
      detail?: string;
    }
  | { type: "space_created"; requestId?: string; space: SerializedSpace }
  | { type: "space_updated"; requestId?: string; space: SerializedSpace }
  | { type: "space_deleted"; requestId?: string; spaceId: string }
  | { type: "space_member_upserted"; requestId?: string; space: SerializedSpace }
  | { type: "space_member_removed"; requestId?: string; space: SerializedSpace }
  | HumanChannelCatalogChangedMessage
  | HumanWorkspaceResourceChangedMessage
  | { type: "channel_created"; requestId?: string; channel: SerializedChannel }
  | { type: "channel_updated"; requestId?: string; channel: SerializedChannel }
  | { type: "channel_deleted"; requestId?: string; channelId: string }
  | {
      type: "app_connector_result_channels";
      sourceChannelId: string;
      sourceMessageId: string;
      channels: SerializedChannel[];
    }
  | { type: "channel_list"; requestId?: string; channels: SerializedChannel[] }
  | {
      type: "channel_topic_updated";
      requestId?: string;
      channelId: string;
      topic: string;
      updatedBy: MessageSender;
      updatedAt: string;
    }
  | { type: "observable_event"; event: ObservabilityEvent }
  | HumanBrowserReadRequestedMessage
  | HumanTraceAccessServerMessage
  | {
      type: "channel_message_received";
      message: ChannelMessage;
      /** Correlates the live frame with the sender's optimistic row. */
      clientMessageId?: string;
      /** Present only when this exact Human recipient should raise a native notification. */
      notification?: import("../authority-runtime.js").ChannelMessageNotification;
    }
  | {
      type: "channel_message_updated";
      channelId: string;
      message: ChannelMessage;
      /** Authoritative channel content revision after this mutation, when known. */
      contentAuthority?: { protocolVersion: number; contentRevision: number };
    }
  | import("../blocks.js").UnifiedBlockDiffFrame
  | {
      type: "channel_history";
      requestId?: string;
      channelId: string;
      messages: ChannelMessage[];
      hasMore: boolean;
      /** Authoritative channel content revision for this page, when known. */
      contentAuthority?: { protocolVersion: number; contentRevision: number };
      /** Channel head timeline sequence when this page was read, when known. */
      historyHeadSequence?: number;
      /** True when `knownContentRevision` matched Hub and `messages` is empty (304) or a tail delta after `knownHeadSequence`. */
      unchanged?: boolean;
      /** Atomic window-scoped sidecar bundle hydrated synchronously before committing `messages` for single-pass final layout. */
      openBundle?: ChannelOpenBundle | null;
    }
  | HumanChannelOpenBundleMessage;

const TRACE_EVENT_TYPES = oneOf(["trace_access_requested", "trace_access_updated"] as const);
const TRACE_DURATIONS = oneOf(["permanent", "channel", "once"] as const);
const TRACE_STATUSES = oneOf(["pending", "approved", "denied", "revoked", "expired"] as const);
const WORKSPACE_RESOURCE_DEC = oneOf(WORKSPACE_RESOURCE_KINDS);
const traceBytes = (maxBytes: number) => str(undefined, { maxBytes });

/** Strictly decode Authority-authored trace access invalidations on the Human socket. */
export function parseHumanTraceAccessServerMessage(
  value: unknown,
): HumanTraceAccessServerMessage | undefined {
  const parsed = decodeRecord(value, { type: TRACE_EVENT_TYPES, grant: parseTraceAccessGrant }, { exact: true });
  if (!parsed) return undefined;
  const ok = parsed.type === "trace_access_requested"
    ? parsed.grant.status === "pending"
    : parsed.grant.status !== "pending";
  return ok ? parsed : undefined;
}

export function parseHumanChannelCatalogChangedMessage(
  value: unknown,
): HumanChannelCatalogChangedMessage | undefined {
  return decodeRecord(
    value,
    { type: lit("space_channel_catalog_changed"), spaceId: str(200), revision: posInt },
    { exact: true },
  );
}

export function parseHumanWorkspaceResourceChangedMessage(
  value: unknown,
): HumanWorkspaceResourceChangedMessage | undefined {
  return decodeRecord(
    value,
    {
      type: lit("workspace_resource_changed"),
      spaceId: str(200),
      resource: WORKSPACE_RESOURCE_DEC,
      channelId: opt(str(200)),
      revision: posInt,
    },
    { exact: true },
  );
}

/** Strict decoder shared by Human WebSocket and trace-access REST responses. */
export function parseTraceAccessGrant(value: unknown): TraceAccessGrant | undefined {
  const grant = decodeRecord(value, {
    id: traceBytes(200),
    ownerUserId: traceBytes(200),
    ownerLabel: opt(traceBytes(800)),
    viewerUserId: traceBytes(200),
    viewerLabel: opt(traceBytes(800)),
    agentId: traceBytes(200),
    agentName: opt(traceBytes(800)),
    instanceId: opt(traceBytes(200)),
    channelId: opt(traceBytes(180)),
    duration: TRACE_DURATIONS,
    status: TRACE_STATUSES,
    reason: opt(traceBytes(2_000)),
    requestedAt: isoTimestamp,
    decidedAt: opt(isoTimestamp),
    expiresAt: opt(isoTimestamp),
    version: posInt,
  }, { exact: true });
  if (!grant || grant.ownerUserId === grant.viewerUserId) return undefined;
  if (grant.status === "pending") {
    if (grant.decidedAt !== undefined) return undefined;
  } else if (grant.status !== "expired" && grant.decidedAt === undefined) {
    return undefined;
  }
  const requestedAt = rfc3339TimestampEpochNanoseconds(grant.requestedAt)!;
  const expiresAt = grant.expiresAt !== undefined ? rfc3339TimestampEpochNanoseconds(grant.expiresAt)! : undefined;
  const decidedAt = grant.decidedAt !== undefined ? rfc3339TimestampEpochNanoseconds(grant.decidedAt)! : undefined;
  if (expiresAt !== undefined &&
      (expiresAt < requestedAt || (expiresAt === requestedAt && grant.status !== "expired"))) {
    return undefined;
  }
  if (decidedAt !== undefined && decidedAt < requestedAt) return undefined;
  if (grant.status !== "expired" && expiresAt !== undefined &&
      decidedAt !== undefined && decidedAt >= expiresAt) {
    return undefined;
  }
  return grant;
}
