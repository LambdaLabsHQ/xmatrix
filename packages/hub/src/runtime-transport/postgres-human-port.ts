import type { HumanServerMessage } from "@xmatrix/protocol/connections/human";
import { MAX_FOLD_EXPANDED_HISTORY_LIMIT, type ChannelMessage } from "@xmatrix/protocol";
import { InvalidAuthTokenError, verifyAuthToken, type AuthUser } from "../auth";
import type { Env } from "../types";
import {
  type HumanSocketBackend,
  type HumanRuntimeSession,
} from "./human-port";
import { channelHistoryAs } from "./runtime-messages";
import { finishChannelOpenBundle, startChannelOpenParallelReads } from "../channel-open-bundle";
import { RuntimeClientOperationError } from "./runtime-operation-failure";
import { admitRequest } from "../request-rate-limit";
import {
  HUMAN_HUB_CAPABILITIES,
  resolveHubHandshakeIdentity,
  type HubHandshakeIdentity,
} from "./hub-handshake-metadata";

export interface PostgresHumanPortDependencies {
  authenticate(token: string): Promise<AuthUser>;
  /** Whether this user may sign in one more socket now; absent admits every sign-in. */
  admitConnect?(userId: string): Promise<boolean>;
  /** A Channel's history as the signed-in Human reads it. */
  readHistory(input: Parameters<typeof channelHistoryAs>[1]): Promise<Record<string, unknown>>;
  /** Optional hook to read Channel open sidecar data alongside focusChannel. */
  readOpenBundle?(input: {
    channelId: string;
    actorUserId: string;
    includeOutline?: boolean;
    historyPromise: Promise<ChannelMessage[] | null>;
  }): Promise<import("@xmatrix/protocol/connections/human").ChannelOpenBundle | null>;
  /** Max wait (ms) to embed `openBundle` atomically into `channel_history` before streaming out-of-band. */
  openBundleAtomicTimeoutMs?: number;
  /** Optional Hub version/channel identity returned on `human_connected`. */
  hubIdentity?: HubHandshakeIdentity;
}

const DEFAULT_OPEN_BUNDLE_ATOMIC_TIMEOUT_MS = 2_000;

/** Concrete Human composition using only typed auth, private Authority commands, and live projection fanout. */
export class PostgresHumanPort implements HumanSocketBackend {
  static fromEnv(input: { env: Env }): PostgresHumanPort {
    return new PostgresHumanPort({
      authenticate: (token) => verifyAuthToken(token, input.env),
      admitConnect: (userId) => admitRequest(input.env, "human_connect", userId),
      readHistory: (read) => channelHistoryAs(input.env, read),
      readOpenBundle: async ({ channelId, actorUserId, includeOutline, historyPromise }) => {
        const parallelReads = startChannelOpenParallelReads(input.env, {
          channelId,
          actorUserId,
          includeOutline,
        });
        const historyMessages = await historyPromise;
        if (historyMessages === null) return null;
        return finishChannelOpenBundle(input.env, {
          channelId,
          actorUserId,
          historyMessages,
          parallelReads,
        });
      },
      hubIdentity: resolveHubHandshakeIdentity(input.env),
    });
  }

  constructor(private readonly dependencies: PostgresHumanPortDependencies) {}

  async authenticate(message: { token: string; requestId?: string }, admit?: (ownerUserId: string) => void) {
    // Only a refused token asks the client to sign in again; an outage while
    // checking it stays an outage.
    const user = await this.dependencies.authenticate(message.token).catch((error: unknown) => {
      throw error instanceof InvalidAuthTokenError ? new RuntimeClientOperationError("human_auth_invalid") : error;
    });
    if (user.agentRun) throw new RuntimeClientOperationError("human_auth_invalid");
    // A socket in a cell not its account's is refused before it is counted.
    admit?.(user.id);
    // Refused after the token check, which is local, and before the session's
    // presence fanout, which is what a redialling client would otherwise cost.
    if (this.dependencies.admitConnect && !await this.dependencies.admitConnect(user.id)) {
      throw new RuntimeClientOperationError("human_rate_limited");
    }
    const hubIdentity = this.dependencies.hubIdentity ?? resolveHubHandshakeIdentity();
    return {
      user,
      connected: {
        type: "human_connected" as const,
        requestId: message.requestId,
        user,
        ...(hubIdentity.hubVersion ? { hubVersion: hubIdentity.hubVersion } : {}),
        hubReleaseChannel: hubIdentity.hubReleaseChannel,
        hubCapabilities: [...HUMAN_HUB_CAPABILITIES],
      },
    };
  }

  async focusChannel(
    session: Readonly<HumanRuntimeSession>,
    message: {
      channelId: string | null;
      historyLimit?: number;
      order?: "sequence" | "position";
      includeOpenBundle?: boolean;
      includeOutline?: boolean;
      knownContentRevision?: number;
      knownHeadSequence?: number;
      requestId?: string;
    },
    sendExtra?: (frame: HumanServerMessage) => void,
  ): Promise<HumanServerMessage | undefined> {
    if (message.channelId === null || message.historyLimit === undefined) return undefined;
    if (!Number.isSafeInteger(message.historyLimit) ||
        message.historyLimit < 1 || message.historyLimit > 50) {
      throw new Error("historyLimit must be an integer between 1 and 50");
    }
    if (message.order !== undefined && message.order !== "sequence" && message.order !== "position") {
      throw new Error("order must be sequence or position");
    }
    if (message.knownContentRevision !== undefined &&
        (!Number.isSafeInteger(message.knownContentRevision) || message.knownContentRevision < 0)) {
      throw new Error("knownContentRevision must be a non-negative safe integer");
    }
    if (message.knownHeadSequence !== undefined &&
        (!Number.isSafeInteger(message.knownHeadSequence) || message.knownHeadSequence < 0)) {
      throw new Error("knownHeadSequence must be a non-negative safe integer");
    }
    let resolveHistoryMessages: ((messages: ChannelMessage[] | null) => void) | undefined;
    const shouldBundle = message.includeOpenBundle === true && Boolean(this.dependencies.readOpenBundle);
    const historyPromise = shouldBundle
      ? new Promise<ChannelMessage[] | null>((resolve) => { resolveHistoryMessages = resolve; })
      : null;
    const bundlePromise = shouldBundle && historyPromise && this.dependencies.readOpenBundle
      ? this.dependencies.readOpenBundle({
        channelId: message.channelId,
        actorUserId: session.user.id,
        includeOutline: message.includeOutline === true,
        historyPromise,
      }).catch(() => null)
      : null;
    let rawResult: Record<string, unknown>;
    let unchanged = false;
    try {
      if (message.knownContentRevision !== undefined && message.knownHeadSequence !== undefined) {
        const delta = await this.dependencies.readHistory({
          channelId: message.channelId,
          limit: message.historyLimit,
          order: "sequence",
          afterSequence: message.knownHeadSequence,
          principal: { kind: "user", id: session.user.id },
        });
        const deltaRev = (delta.contentAuthority as { contentRevision?: unknown } | undefined)?.contentRevision;
        if (deltaRev === message.knownContentRevision && delta.hasMore === false) {
          rawResult = delta;
          unchanged = true;
        } else {
          rawResult = await this.dependencies.readHistory({
            channelId: message.channelId,
            limit: message.historyLimit,
            ...(message.order ? { order: message.order } : {}),
            ...(message.order === "position" ? { expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT } : {}),
            principal: { kind: "user", id: session.user.id },
          });
        }
      } else {
        rawResult = await this.dependencies.readHistory({
          channelId: message.channelId,
          limit: message.historyLimit,
          ...(message.order ? { order: message.order } : {}),
          ...(message.order === "position" ? { expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT } : {}),
          principal: { kind: "user", id: session.user.id },
        });
      }
    } catch (error) {
      resolveHistoryMessages?.(null);
      throw error;
    }
    const result = rawResult;
    const messages = exactHotChannelHistory(result.messages, message.channelId);
    resolveHistoryMessages?.(messages);
    const streamOpenBundleExtra = (pending: typeof bundlePromise): void => {
      if (!pending || !sendExtra) return;
      void pending.then((bundle) => {
        if (!bundle) return;
        sendExtra({
          type: "channel_open_bundle",
          ...(message.requestId ? { requestId: message.requestId } : {}),
          ...bundle,
        });
      });
    };
    let atomicOpenBundle: import("@xmatrix/protocol/connections/human").ChannelOpenBundle | null | undefined;
    if (bundlePromise) {
      if (unchanged && messages.length === 0) {
        // Cached window is already on screen unchanged; stream any refreshed sidecars out-of-band.
        streamOpenBundleExtra(bundlePromise);
      } else {
        const timeoutMs = this.dependencies.openBundleAtomicTimeoutMs ?? DEFAULT_OPEN_BUNDLE_ATOMIC_TIMEOUT_MS;
        let timedOut = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const settled = await Promise.race([
          bundlePromise.then((bundle) => ({ kind: "ready" as const, bundle })),
          new Promise<{ kind: "timeout" }>((resolve) => {
            timer = setTimeout(() => {
              timedOut = true;
              resolve({ kind: "timeout" });
            }, timeoutMs);
          }),
        ]);
        if (timer !== undefined) clearTimeout(timer);
        if (settled.kind === "ready") {
          atomicOpenBundle = settled.bundle;
        } else if (timedOut) {
          streamOpenBundleExtra(bundlePromise);
        }
      }
    }
    if (typeof result.hasMore !== "boolean") {
      throw new Error("PostgreSQL returned invalid channel history coverage");
    }
    const rawContentAuthority = result.contentAuthority;
    const contentAuthority =
      rawContentAuthority &&
      typeof rawContentAuthority === "object" &&
      !Array.isArray(rawContentAuthority) &&
      (rawContentAuthority as { protocolVersion?: unknown }).protocolVersion === 1 &&
      typeof (rawContentAuthority as { contentRevision?: unknown }).contentRevision === "number" &&
      Number.isSafeInteger((rawContentAuthority as { contentRevision: number }).contentRevision) &&
      (rawContentAuthority as { contentRevision: number }).contentRevision >= 0
        ? {
            protocolVersion: 1,
            contentRevision: (rawContentAuthority as { contentRevision: number }).contentRevision,
          }
        : undefined;
    const historyHeadSequence =
      typeof result.historyHeadSequence === "number" &&
      Number.isSafeInteger(result.historyHeadSequence) &&
      result.historyHeadSequence >= 0
        ? result.historyHeadSequence
        : undefined;
    return {
      type: "channel_history",
      requestId: message.requestId,
      channelId: message.channelId,
      messages,
      hasMore: result.hasMore,
      ...(unchanged ? { unchanged: true } : {}),
      ...(contentAuthority ? { contentAuthority } : {}),
      ...(historyHeadSequence !== undefined ? { historyHeadSequence } : {}),
      ...(atomicOpenBundle ? { openBundle: atomicOpenBundle } : {}),
    };
  }

  disconnected(): void {}
}

function exactHotChannelHistory(value: unknown, channelId: string): ChannelMessage[] {
  if (!Array.isArray(value) || value.length > MAX_FOLD_EXPANDED_HISTORY_LIMIT) {
    throw new Error("PostgreSQL returned an invalid channel history window");
  }
  return value.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error("PostgreSQL returned an invalid channel history entry");
    }
    const row = entry as Record<string, unknown>;
    if (row.channelId !== channelId ||
        typeof row.messageId !== "string" ||
        typeof row.body !== "string" ||
        typeof row.sentAt !== "string" ||
        !row.from || typeof row.from !== "object" || Array.isArray(row.from)) {
      throw new Error("PostgreSQL returned a channel history entry without its message fields");
    }
    return row as unknown as ChannelMessage;
  });
}

