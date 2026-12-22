import type { ChannelOpenBundle, HumanServerMessage } from "@xmatrix/protocol/connections/human";
import { MAX_FOLD_EXPANDED_HISTORY_LIMIT, type ChannelMessage } from "@xmatrix/protocol";
import { verifyAuthToken, type AuthUser } from "../auth";
import type { Env } from "../types";
import type { HumanRuntimeSession, HumanSocketBackend } from "./human-port";
import { channelHistoryAs } from "./runtime-messages";
import { channelOpenContentAuthority, finishChannelOpenBundle, startChannelOpenParallelReads } from "../channel-open-bundle";
import { RuntimeClientOperationError } from "./runtime-operation-failure";
import { admitRequest } from "../request-rate-limit";
import { HUMAN_HUB_CAPABILITIES, resolveHubHandshakeIdentity, type HubHandshakeIdentity } from "./hub-handshake-metadata";
import { buildHubHandshakeFields, verifyTokenOrClientError } from "./postgres-port-shared";
import { isNonNegativeSafeInt, omitUndefined, validateFocusChannelFields } from "./relay-socket-port-shared";

interface FocusHistoryWindow {
  readonly messages: ChannelMessage[];
  readonly contentRevision: number | null;
}

export interface PostgresHumanPortDependencies {
  authenticate(token: string): Promise<AuthUser>;
  admitConnect?(userId: string): Promise<boolean>;
  readHistory(input: Parameters<typeof channelHistoryAs>[1]): Promise<Record<string, unknown>>;
  readOpenBundle?(input: {
    channelId: string;
    actorUserId: string;
    includeOutline?: boolean;
    historyPromise: Promise<FocusHistoryWindow | null>;
  }): Promise<ChannelOpenBundle | null>;
  openBundleAtomicTimeoutMs?: number;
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
        const parallelReads = startChannelOpenParallelReads(input.env, { channelId, actorUserId, includeOutline });
        const history = await historyPromise;
        if (history === null) return null;
        return finishChannelOpenBundle(input.env, {
          channelId,
          actorUserId,
          historyMessages: history.messages,
          historyContentRevision: history.contentRevision,
          parallelReads,
        });
      },
      hubIdentity: resolveHubHandshakeIdentity(input.env),
    });
  }

  constructor(private readonly dependencies: PostgresHumanPortDependencies) {}

  async authenticate(message: { token: string; requestId?: string }, admit?: (ownerUserId: string) => void) {
    const user = await verifyTokenOrClientError(this.dependencies.authenticate, message.token, "human_auth_invalid");
    if (user.agentRun) throw new RuntimeClientOperationError("human_auth_invalid");
    admit?.(user.id);
    if (this.dependencies.admitConnect && !(await this.dependencies.admitConnect(user.id))) {
      throw new RuntimeClientOperationError("human_rate_limited");
    }
    return {
      user,
      connected: {
        type: "human_connected" as const,
        requestId: message.requestId,
        user,
        ...buildHubHandshakeFields(this.dependencies.hubIdentity, HUMAN_HUB_CAPABILITIES),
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
    const validationError = validateFocusChannelFields(message);
    if (validationError) throw new Error(validationError);

    let resolveHistoryWindow: ((window: FocusHistoryWindow | null) => void) | undefined;
    const bundlePromise = message.includeOpenBundle === true && this.dependencies.readOpenBundle
      ? this.dependencies.readOpenBundle({
        channelId: message.channelId,
        actorUserId: session.user.id,
        includeOutline: message.includeOutline === true,
        historyPromise: new Promise<FocusHistoryWindow | null>((resolve) => { resolveHistoryWindow = resolve; }),
      }).catch(() => null)
      : null;

    const readFullHistory = () => this.dependencies.readHistory({
      channelId: message.channelId!,
      limit: message.historyLimit!,
      ...(message.order ? { order: message.order } : {}),
      ...(message.order === "position" ? { expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT } : {}),
      principal: { kind: "user", id: session.user.id },
    });

    let result: Record<string, unknown>;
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
        const deltaRev = channelOpenContentAuthority(delta.contentAuthority)?.contentRevision;
        if (deltaRev === message.knownContentRevision && delta.hasMore === false) {
          result = delta;
          unchanged = true;
        } else {
          result = await readFullHistory();
        }
      } else {
        result = await readFullHistory();
      }
    } catch (error) {
      resolveHistoryWindow?.(null);
      throw error;
    }

    const messages = exactHotChannelHistory(result.messages, message.channelId);
    const contentAuthority = channelOpenContentAuthority(result.contentAuthority);
    resolveHistoryWindow?.({ messages, contentRevision: contentAuthority?.contentRevision ?? null });

    const streamOpenBundleExtra = (pending: Promise<ChannelOpenBundle | null>) => {
      if (!sendExtra) return;
      void pending.then((bundle) => {
        if (!bundle) return;
        sendExtra({
          type: "channel_open_bundle",
          ...(message.requestId ? { requestId: message.requestId } : {}),
          ...bundle,
          ...(contentAuthority ? { contentAuthority } : {}),
        });
      });
    };

    let atomicOpenBundle: ChannelOpenBundle | null | undefined;
    if (bundlePromise) {
      if (unchanged && messages.length === 0) {
        streamOpenBundleExtra(bundlePromise);
      } else {
        const timeoutMs = this.dependencies.openBundleAtomicTimeoutMs ?? DEFAULT_OPEN_BUNDLE_ATOMIC_TIMEOUT_MS;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const settled = await Promise.race([
          bundlePromise.then((bundle) => ({ kind: "ready" as const, bundle })),
          new Promise<{ kind: "timeout" }>((resolve) => { timer = setTimeout(() => resolve({ kind: "timeout" }), timeoutMs); }),
        ]);
        if (timer !== undefined) clearTimeout(timer);
        if (settled.kind === "ready") atomicOpenBundle = settled.bundle;
        else streamOpenBundleExtra(bundlePromise);
      }
    }

    if (typeof result.hasMore !== "boolean") {
      throw new Error("PostgreSQL returned invalid channel history coverage");
    }
    const historyHeadSequence = isNonNegativeSafeInt(result.historyHeadSequence) ? result.historyHeadSequence : undefined;
    return omitUndefined({
      type: "channel_history" as const,
      requestId: message.requestId,
      channelId: message.channelId,
      messages,
      hasMore: result.hasMore,
      unchanged: unchanged ? true : undefined,
      contentAuthority: contentAuthority ?? undefined,
      historyHeadSequence,
      openBundle: atomicOpenBundle ?? undefined,
    });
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
    if (row.channelId !== channelId || typeof row.messageId !== "string" || typeof row.body !== "string" ||
        typeof row.sentAt !== "string" || !row.from || typeof row.from !== "object" || Array.isArray(row.from)) {
      throw new Error("PostgreSQL returned a channel history entry without its message fields");
    }
    return row as unknown as ChannelMessage;
  });
}
