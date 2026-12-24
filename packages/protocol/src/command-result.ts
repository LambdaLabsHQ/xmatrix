import type { ConnectorReceiptEntry, ConnectorReceiptFix } from "./connector-receipt.js";
import type { NornRequestResolution } from "./norn-request-resolution.js";

export type TurnInterruptReceiptStatus = "interrupted" | "idle" | "unsupported" | "error" | "no_instance";

export interface CommandResultTurnInterruptOutcome {
  status: TurnInterruptReceiptStatus;
  instanceId?: string;
  mentionTarget?: string;
}

/** One thing the Hub said about a command, in its own words. */
export interface CommandResultNote {
  /** The annotation that holds it: one note per fact, written once. */
  id: string;
  text: string;
  at: string;
  /** A stop that fenced no Run: this note is its whole answer. */
  stopOutcome?: "stopped" | "not_stopped";
  /** Structured per-instance outcomes for a `:interrupt` / `/interrupt` command receipt. */
  outcomes?: CommandResultTurnInterruptOutcome[];
  /** The Run the note is about, so the chip of the summon that started it shows it. */
  runId?: string;
  /** The stable reason code of a refusal, so a client words it in the reader's language
   * and keeps the code in Details instead of reading it out of `text`. */
  code?: string;
  /** Structured Norn request resolution (selected options + Human/AI attribution). */
  nornResolution?: NornRequestResolution;
  /** True when a newer update cleared a previously recorded diagnostic note (e.g. fixed `norn-start` refusal). */
  cleared?: boolean;
}

/** One connector execution receipt owned directly by its source invocation message. */
export interface CommandResultConnectorReceipt {
  /** Stable receipt id (`connectorReceiptMessageId(executionMessageId, appId)`), also the private-result lookup key. */
  id: string;
  /** App connector provider id (`sentry`, `googlesearchconsole`, `stripe`, ...). */
  appId: string;
  /** Human-readable provider display name (`Sentry`, `Google Search Console`, ...). */
  appName: string;
  /** Structured receipt body (`App connector command status:\n- ...`) parsed by `parseConnectorReceipt`. */
  body: string;
  /** Structured statement outcomes persisted at source; readers prefer this over regex-parsing `body`. */
  entries?: ConnectorReceiptEntry[];
  /** ISO timestamp when recorded. */
  at: string;
  /** Present when private visibility masked `body`; authorizes the Human owner to reveal via `/connector-results/query`. */
  privateOwnerUserId?: string;
  /** Structured remedy fixes when a human can reconnect or supply credentials directly from the invocation cell. */
  fixes?: ConnectorReceiptFix[];
}

/** One live Instance whose running turn this message's `@` interrupted. */
export interface CommandResultInterrupt {
  instanceId: string;
  agentName: string;
  channelInstanceId?: string;
  at: string;
}

/** One existing Agent Instance reused by a `reuse:` / `@target?` summon instead of launching a new one. */
export interface CommandResultReusedInstance {
  sourceMention: string;
  instanceId: string;
  agentName: string;
  harness?: string;
  channelInstanceId?: string;
  mode: "live" | "resting";
  at: string;
}

export type CommandResultProblemHandoffStatus = "handing_off" | "handed_off" | "failed";

/** Live handoff progress recorded on a runtime problem notice (e.g. quota reached). */
export interface CommandResultProblemHandoff {
  status: CommandResultProblemHandoffStatus;
  /** Whether Hub started the handoff automatically on quota limit or a person triggered it. */
  mode?: "auto" | "manual";
  /** Addressable source instance (`@antigravity:1`). */
  source?: string;
  /** Successor Agent display name once launched (`Codex`, `Claude`, etc.). */
  successorName?: string;
  /** Successor canonical harness id (`codex`, `claude`, etc.) for avatar rendering. */
  successorHarness?: string;
  /** Successor runtime instanceId for live presence matching, Trace jump, and reply settlement. */
  successorInstanceId?: string;
  /** Successor machine display name / hostname when known. */
  successorMachine?: string;
  /** Stable refusal code when handoff could not start; clients translate it and keep raw codes in Details. */
  reasonCode?: string;
  /** RFC 3339 timestamp of the latest handoff transition. */
  at: string;
}

/**
 * What a command came to, recorded on the message that wrote it rather than
 * posted as another message: the answer belongs to the command, and a reader
 * finds it there (docs/design/message-interaction-protocol.md).
 */
export interface CommandResult {
  /** Live updates to a runtime failure. Preserve its immutable action source. */
  problem?: {
    count: number;
    references?: string[];
    retryId?: string;
    handoff?: CommandResultProblemHandoff;
  };
  /** `/model` and `/effort`: one outcome per statement, in statement order. */
  controls?: import("./agent-control-command.js").AgentControlOutcomeRecord[];
  notes?: CommandResultNote[];
  /** Live Instances whose running turn this message's `@` interrupted. */
  interrupts?: CommandResultInterrupt[];
  /** App connector command receipts owned by this invocation message. */
  connectorReceipts?: CommandResultConnectorReceipt[];
  /** Existing Instances reused by a `reuse:idle` / `reuse:any` / `@target?` summon. */
  reusedInstances?: CommandResultReusedInstance[];
}
