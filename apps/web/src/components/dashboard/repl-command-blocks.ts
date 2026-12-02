import {
  parseAgentControlInvocations,
  parseAgentStopInvocation,
  parseHandoffInstanceMentions,
  parseRebornInstanceMentions,
} from "@xmatrix/protocol";

export type ReplCommandKind = "model" | "effort" | "goal" | "handoff" | "reborn" | "stop";

export type GoalSubcommand = "set" | "replace" | "resume" | "pause" | "status" | "clear";

export type ReplCommandStatement = Readonly<{
  kind: ReplCommandKind;
  target: string;
  text: string;
  value?: string;
  goalAction?: GoalSubcommand;
}>;

const GOAL_LINE_RE =
  /^[@＠]([A-Za-z0-9][A-Za-z0-9._-]*:[1-9]\d*)\s+\/goal(?:\s+(replace|resume|pause|status|clear)(?:\s+(.*))?|\s+(.+))?$/iu;

export function parseGoalCommandStatement(line: string): ReplCommandStatement | undefined {
  const trimmed = line.trim();
  const match = GOAL_LINE_RE.exec(trimmed);
  if (!match) return undefined;
  const target = match[1]!;
  const keyword = match[2]?.toLowerCase() as Exclude<GoalSubcommand, "set"> | undefined;
  const afterKeyword = match[3]?.trim();
  const freeform = match[4]?.trim();

  if (keyword === "resume" || keyword === "pause" || keyword === "status" || keyword === "clear") {
    if (afterKeyword) return undefined;
    return { kind: "goal", target, goalAction: keyword, text: trimmed };
  }
  if (keyword === "replace") {
    if (!afterKeyword) return undefined;
    return { kind: "goal", target, goalAction: "replace", value: afterKeyword, text: trimmed };
  }
  if (freeform) {
    return { kind: "goal", target, goalAction: "set", value: freeform, text: trimmed };
  }
  return { kind: "goal", target, goalAction: "status", text: trimmed };
}

/**
 * Parses visible text-as-code REPL command statements (`/model`, `/effort`,
 * `/goal`, `:handoff:@...`, `:reborn`, `:stop`) when every non-empty line in
 * `body` is an operational command statement rather than mixed prose.
 */
export function parseReplCommandStatements(body: string): ReplCommandStatement[] {
  const trimmed = body.trim();
  if (!trimmed || /^```/m.test(trimmed)) return [];

  const controls = parseAgentControlInvocations(trimmed);
  if (controls.length > 0) {
    return controls.map((control) => ({
      kind: control.kind,
      target: control.target,
      text: control.text,
      ...(control.value ? { value: control.value } : {}),
    }));
  }

  const stop = parseAgentStopInvocation(trimmed);
  if (stop && stop.text === trimmed) {
    return [{
      kind: "stop",
      target: stop.all ? "all" : stop.target,
      text: stop.text,
    }];
  }

  const lines = trimmed.split(/\r?\n/u).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];

  const handoffs = parseHandoffInstanceMentions(trimmed);
  if (
    handoffs.length === lines.length &&
    handoffs.every((item, idx) => trimmed.slice(item.start, item.end) === lines[idx])
  ) {
    return handoffs.map((item) => ({
      kind: "handoff",
      target: `${item.sourceAgentName}:${item.channelInstanceId}`,
      text: trimmed.slice(item.start, item.end),
      value: trimmed.slice(item.successorStart, item.end),
    }));
  }

  const reborns = parseRebornInstanceMentions(trimmed);
  if (
    reborns.length === lines.length &&
    reborns.every((item, idx) => trimmed.slice(item.start, item.end) === lines[idx])
  ) {
    return reborns.map((item) => ({
      kind: "reborn",
      target: `${item.agentName}:${item.channelInstanceId}`,
      text: trimmed.slice(item.start, item.end),
    }));
  }

  const goals: ReplCommandStatement[] = [];
  for (const line of lines) {
    const parsed = parseGoalCommandStatement(line);
    if (!parsed) return [];
    goals.push(parsed);
  }
  return goals;
}

export function isReplCommandBlock(body: string): boolean {
  return parseReplCommandStatements(body).length > 0;
}

/**
 * Single-line conversational drafts evaluate on `Enter` (zero chat friction),
 * whereas multi-line drafts, fenced code / Norn blocks, and command blocks keep
 * `Edit != Eval` (plain `Enter` edits, explicit `Eval` / `Mod+Enter` evaluates).
 */
export function requiresExplicitEval(draftText: string): boolean {
  const trimmed = draftText.trim();
  if (!trimmed) return false;
  if (draftText.includes("\n") || /^```/m.test(trimmed)) return true;
  return isReplCommandBlock(trimmed);
}

export type BlockDraftPlacement =
  | Readonly<{ kind: "tail" }>
  | Readonly<{ kind: "after"; anchorMessageId: string }>
  | Readonly<{ kind: "under"; parentMessageId: string }>;

/**
 * Re-running or modifying an existing command block opens a fresh local draft
 * block right `after:<messageId>` seeded with that statement so evaluating
 * appends a new command event + new receipt without overwriting the old receipt.
 */
export function buildCommandRerunDraft(message: {
  messageId?: string;
  body: string;
}): { placement: BlockDraftPlacement; initialText: string } | null {
  if (!message.messageId || !isReplCommandBlock(message.body)) return null;
  return {
    placement: { kind: "after", anchorMessageId: message.messageId },
    initialText: message.body.trim(),
  };
}
