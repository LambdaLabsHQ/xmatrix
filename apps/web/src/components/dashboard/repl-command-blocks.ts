import {
  parseAgentControlInvocations,
  parseAgentGoalInvocations,
  parseAgentInterruptInvocation,
  parseAgentStopInvocation,
  parseHandoffInstanceMentions,
  parseRebornInstanceMentions,
  type AgentGoalAction,
} from "@xmatrix/protocol";

export type ReplCommandKind = "model" | "effort" | "goal" | "handoff" | "reborn" | "stop" | "interrupt";

export type GoalSubcommand = AgentGoalAction;

export type ReplCommandStatement = Readonly<{
  kind: ReplCommandKind;
  target: string;
  text: string;
  value?: string;
  goalAction?: GoalSubcommand;
}>;

const GOAL_TOKEN_RE = /\/goal(?:\s|$)/iu;
const REPL_COMMAND_KEYWORD_RE =
  /\/(?:model|effort|reasoning|goal|stop|kill|interrupt)(?:\s|$)|:(?:reborn|handoff:|stop|kill|interrupt)|xmatrix\s+(?:stop|kill|interrupt)\s/iu;

function firstNonWhitespaceIndex(text: string): number {
  let i = 0;
  while (i < text.length) {
    const code = text.charCodeAt(i);
    if (code !== 32 && code !== 9 && code !== 10 && code !== 13 && !/\s/u.test(text[i]!)) {
      return i;
    }
    i += 1;
  }
  return -1;
}

function mayContainReplCommandStatement(text: string): boolean {
  const idx = firstNonWhitespaceIndex(text);
  if (idx < 0) return false;
  const code = text.charCodeAt(idx);
  // '@', '＠', '/', or case-insensitive 'xmatrix ' (`channel.named-stop.v1` / `channel.named-interrupt.v1`)
  const validStart =
    code === 64
    || code === 0xff20
    || code === 47
    || ((code === 120 || code === 88) && text.length >= idx + 8 && /^xmatrix\s/iu.test(text.slice(idx, idx + 10)));
  return validStart && REPL_COMMAND_KEYWORD_RE.test(text);
}

export function parseGoalCommandStatement(line: string): ReplCommandStatement | undefined {
  const idx = firstNonWhitespaceIndex(line);
  if (idx < 0) return undefined;
  const code = line.charCodeAt(idx);
  if ((code !== 64 && code !== 0xff20) || !GOAL_TOKEN_RE.test(line)) return undefined;
  const [goal] = parseAgentGoalInvocations(line.trim());
  if (!goal) return undefined;
  return {
    kind: "goal",
    target: goal.target,
    goalAction: goal.action,
    ...(goal.value ? { value: goal.value } : {}),
    text: goal.text,
  };
}

/**
 * Parses historical visible REPL command statements (`/model`, `/effort`,
 * `/goal`, `:handoff:@...`, `:reborn`, `:stop`, `:interrupt`) when every
 * non-empty line in `body` is a statement rather than mixed prose.
 */
export function parseReplCommandStatements(body: string): ReplCommandStatement[] {
  if (!mayContainReplCommandStatement(body)) return [];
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

  const interrupt = parseAgentInterruptInvocation(trimmed);
  if (interrupt && interrupt.text === trimmed) {
    return [{
      kind: "interrupt",
      target: interrupt.all ? "all" : interrupt.target,
      text: interrupt.text,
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

  const goals = parseAgentGoalInvocations(trimmed);
  if (goals.length === lines.length) {
    return goals.map((goal) => ({
      kind: "goal",
      target: goal.target,
      goalAction: goal.action,
      ...(goal.value ? { value: goal.value } : {}),
      text: goal.text,
    }));
  }
  return [];
}

export function isReplCommandBlock(body: string): boolean {
  return parseReplCommandStatements(body).length > 0;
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
