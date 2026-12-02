import { matchInteractionGrammar } from "./message-interaction-grammar.js";
import { isOperationalMentionStart, nonOperationalMentionRanges } from "./operational-mention-context.js";

export interface AgentStopCommand {
  target: string;
  all: boolean;
  reason?: string;
}

/** The stop command as it was written, so a client can hang the receipt on
 * that span instead of posting another message. */
export interface AgentStopInvocation extends AgentStopCommand {
  start: number;
  end: number;
  text: string;
}

/** Non-destructive turn interrupt command (same target grammar as stop, never kills the Run). */
export type AgentInterruptCommand = AgentStopCommand;
export type AgentInterruptInvocation = AgentStopInvocation;

function parseTargetedLifecycleInvocation(
  body: string,
  rules: readonly [string, string, string],
): AgentStopInvocation | undefined {
  for (const rule of rules) {
    const match = matchInteractionGrammar(rule, body)[0];
    if (!match || !isOperationalMentionStart(match.start, nonOperationalMentionRanges(body))) continue;
    const target = match.arguments.target!.replace(/^[@＠]/u, "");
    const reason = match.arguments.reason?.trim().slice(0, 500);
    // The span is the command alone; a reason after it stays prose.
    const end = match.start + body.slice(match.start, match.end - (match.arguments.reason?.length ?? 0)).trimEnd().length;
    return { start: match.start, end, text: body.slice(match.start, end),
      target, all: rule !== rules[0] && target.toLowerCase() === "all",
      ...(reason ? { reason } : {}) };
  }
  return undefined;
}

function toLifecycleCommand(invocation: AgentStopInvocation | undefined): AgentStopCommand | undefined {
  if (!invocation) return undefined;
  return { target: invocation.target, all: invocation.all, ...(invocation.reason ? { reason: invocation.reason } : {}) };
}

/** The one stop-command grammar. The message authority reads it to fence a
 * Channel's Runs in the append transaction; the Hub reads it to deliver the
 * host stops afterwards. Offsets are UTF-16 positions in `body`. */
export function parseAgentStopInvocation(body: string): AgentStopInvocation | undefined {
  return parseTargetedLifecycleInvocation(body, ["lifecycle.stop.v1", "channel.stop.v1", "channel.named-stop.v1"]);
}

export function parseAgentStopCommand(body: string): AgentStopCommand | undefined {
  return toLifecycleCommand(parseAgentStopInvocation(body));
}

/** Parse `@target:interrupt`, `/interrupt <target>`, or `xmatrix interrupt <target>`. */
export function parseAgentInterruptInvocation(body: string): AgentInterruptInvocation | undefined {
  return parseTargetedLifecycleInvocation(body, ["lifecycle.interrupt.v1", "channel.interrupt.v1", "channel.named-interrupt.v1"]);
}

export function parseAgentInterruptCommand(body: string): AgentInterruptCommand | undefined {
  return toLifecycleCommand(parseAgentInterruptInvocation(body));
}

/** What the stop chip can say. Accepting the request is not confirmation that
 * the process is gone; only the Machine's stop receipt is. */
export type AgentStopPhase = "accepted" | "confirmed" | "failed" | "unconfirmed";

/** One Run a stop command fenced, projected for the mention it was written on. */
export interface SerializedAgentStop {
  stopId: string;
  channelId: string;
  sourceMessageId: string;
  runId: string;
  targetName: string;
  /** The harness of the Agent it starts, which gives its face (faces.ts). */
  targetHarness?: string;
  instanceOrdinal?: string;
  /** The Machine as its owner named it. A hostname is not a Machine name. */
  machineName?: string;
  phase: AgentStopPhase;
  requestedAt: string;
  confirmedAt?: string;
}

export interface StopReceiptSummary {
  phase: AgentStopPhase;
  accepted: number;
  confirmed: number;
  failed: number;
  unconfirmed: number;
  /** Set when every receipt names the same Machine. */
  machineName?: string;
}

/** One chip for the whole command. Anything still accepted keeps the chip in
 * progress; otherwise a failure wins over an unconfirmed end. */
export function summarizeStopReceipts(stops: readonly SerializedAgentStop[]): StopReceiptSummary {
  const count = { accepted: 0, confirmed: 0, failed: 0, unconfirmed: 0 };
  for (const stop of stops) count[stop.phase] += 1;
  const names = [...new Set(stops.map(stop => stop.machineName).filter((name): name is string => Boolean(name)))];
  const phase: AgentStopPhase = count.accepted > 0 ? "accepted"
    : count.failed > 0 ? "failed"
    : count.unconfirmed > 0 || stops.length === 0 ? "unconfirmed"
    : "confirmed";
  return { phase, ...count, ...(names.length === 1 ? { machineName: names[0] } : {}) };
}
