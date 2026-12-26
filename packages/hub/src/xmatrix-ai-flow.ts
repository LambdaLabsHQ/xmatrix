/**
 * Flow-native xMatrix AI front-desk coordinator.
 *
 * Hard billing boundary (by tool permission, never prompt convention):
 *   - `setup_guide`: zero AI Credits, strict per-account rate limit (`doc_ai_setup`),
 *     hard-locked to `space_inspect_status` + `settings_request_card` only, and
 *     never reads prior business Channel history.
 *   - `business`: full Pages / Channel / Connector / GitHub API tools, fail-closed
 *     dual-pool `DocAiLedger.reserve` BEFORE any gateway call.
 */
import { ControlError } from "@xmatrix/db";
import {
  DOC_AI_SETUP_TOOL_NAMES,
  DOC_AI_TOOL_NAMES,
  XMATRIX_AI_REPLY_MESSAGE_KIND,
  classifyXMatrixAiFlowMode,
  onboardingLocale,
  type DocAiLedger,
  type DocAiTurnHistoryMessage,
} from "@xmatrix/protocol";
import type { AuthUser } from "./auth";
import { aiCreditLedger } from "./billing-credit-packs";
import { readDocumentExcerpt } from "./channel-document-window";
import { createDocAiGateway, type DocAiGateway } from "./doc-ai-gateway";
import { createDefaultDocAiLedger } from "./doc-ai-ledger";
import { prepareDocAiTurn } from "./doc-ai-orchestrator";
import type { DocAiToolContext, DocAiToolExecutor } from "./doc-ai-tools";
import { postgresMessageExists, withPostgresMessageRequestScope } from "./postgres-message-authority";
import { productAgentSystemNoticeSenderSnapshot } from "./product-agent-mention-authority-adapter";
import { dispatchProductMessageAppend } from "./product-message-append";
import { admitRequest, claimRequestOnce, releaseRequestClaim } from "./request-rate-limit";
import { channelSpaceId, getSpace } from "./space-reads";
import type { Env } from "./types";
import { recordDocAiUsage } from "./usage-cost-metering";
import { readLocalePreference } from "./user-preference-postgres-authority";

type ToolExecutorFactory = (ctx: DocAiToolContext) => DocAiToolExecutor;

let registeredToolExecutorFactory: ToolExecutorFactory | null = null;

/**
 * Registers the Hub tool executor from the top-level Worker entrypoint (`index.ts`)
 * so `xmatrix-ai-flow.ts` stays strictly acyclic with connector/page route modules.
 */
export function registerXMatrixAiToolExecutorFactory(factory: ToolExecutorFactory): void {
  registeredToolExecutorFactory = factory;
}

export function isXMatrixAiFlowEnabled(env: Env): boolean {
  return createDocAiGateway(env).enabled;
}

const CREDIT_ERROR_CODES = new Set([
  "ai_trial_exhausted",
  "ai_business_required",
  "ai_credits_exhausted",
]);

interface XMatrixAiFlowInput {
  readonly env: Env;
  readonly channelId: string;
  readonly messageId: string;
  readonly body: string;
  readonly actorUserId: string;
  /** Optional explicit override; defaults to `classifyXMatrixAiFlowMode(body)`. */
  readonly mode?: "setup_guide" | "business";
  /** True when the user explicitly mentioned `@xmatrix` so unavailability/rate limits post inline feedback. */
  readonly explicitMention?: boolean;
}

interface XMatrixAiFlowDeps {
  readonly createGateway?: (env: Env) => DocAiGateway;
  readonly createLedger?: (env: Env) => DocAiLedger;
  readonly resolveSpace?: (env: Env, channelId: string, actorUserId: string) => Promise<{
    spaceId: string;
    ownerUserId: string;
  }>;
  readonly admit?: typeof admitRequest;
  readonly readHistory?: (env: Env, channelId: string, actorUserId: string) => Promise<DocAiTurnHistoryMessage[]>;
  readonly createToolExecutor?: (input: {
    env: Env;
    spaceId: string;
    authUser: AuthUser;
    activeChannelId: string;
    sourceMessageId?: string;
    allowedToolNames: ReadonlySet<string>;
  }) => DocAiToolExecutor;
  readonly append?: typeof dispatchProductMessageAppend;
  readonly replyExists?: (env: Env, channelId: string, replyMessageId: string, actorUserId: string) => Promise<boolean>;
  readonly claimTurn?: (env: Env, channelId: string, messageId: string) => Promise<boolean>;
  readonly releaseTurn?: (env: Env, channelId: string, messageId: string) => Promise<void>;
  readonly resolveLocale?: (env: Env, spaceId: string, actorUserId: string, body: string) => Promise<"en" | "zh">;
}

const inFlightFlowMessages = new Set<string>();
const XMATRIX_AI_TURN_CLAIM_SCOPE = "xmatrix_ai_turn";
/** Short in-flight + retry grace window; completed replies remain deduplicated forever via PostgreSQL. */
const XMATRIX_AI_TURN_CLAIM_TTL_MS = 15 * 60_000;

function defaultClaimTurn(env: Env, channelId: string, messageId: string): Promise<boolean> {
  return claimRequestOnce(env, XMATRIX_AI_TURN_CLAIM_SCOPE, channelId, messageId, XMATRIX_AI_TURN_CLAIM_TTL_MS);
}

function defaultReleaseTurn(env: Env, channelId: string, messageId: string): Promise<void> {
  return releaseRequestClaim(env, XMATRIX_AI_TURN_CLAIM_SCOPE, channelId, messageId);
}

async function defaultReplyExists(
  env: Env,
  channelId: string,
  replyMessageId: string,
  actorUserId: string,
): Promise<boolean> {
  return withPostgresMessageRequestScope(env, (scope) =>
    postgresMessageExists(
      env,
      { channelId, messageId: replyMessageId, principal: { kind: "user", id: actorUserId } },
      scope,
    ),
  ).catch(() => false);
}

interface XMatrixAiFlowResult {
  readonly handled: boolean;
  readonly blockedByCredits?: boolean;
  readonly reason?: "disabled" | "rate_limited" | "error";
}

async function defaultResolveSpace(
  env: Env,
  channelId: string,
  actorUserId: string,
): Promise<{ spaceId: string; ownerUserId: string }> {
  const spaceId = await channelSpaceId(env, channelId);
  const space = await getSpace(env, { spaceId, principal: { kind: "user", id: actorUserId } }).catch(() => null);
  const ownerUserId = typeof space?.ownerUserId === "string" && space.ownerUserId.trim()
    ? space.ownerUserId.trim()
    : typeof space?.owner_user_id === "string" && space.owner_user_id.trim()
      ? space.owner_user_id.trim()
      : actorUserId;
  return { spaceId, ownerUserId };
}

async function defaultResolveLocale(
  env: Env,
  spaceId: string,
  actorUserId: string,
  body: string,
): Promise<"en" | "zh"> {
  const saved = await readLocalePreference(env, { spaceId, userId: actorUserId })
    .then((pref) => pref.displayLocale, () => null);
  return saved ? onboardingLocale(saved) : /\p{Script=Han}/u.test(body) ? "zh" : "en";
}

async function defaultReadHistory(
  env: Env,
  channelId: string,
  actorUserId: string,
): Promise<DocAiTurnHistoryMessage[]> {
  const excerpt = await readDocumentExcerpt(env, {
    channelId,
    principal: { kind: "user", id: actorUserId },
    limit: 8,
  }).catch(() => null);
  if (!excerpt?.blocks?.length) return [];
  const history: DocAiTurnHistoryMessage[] = [];
  for (const block of excerpt.blocks.slice(0, -1)) {
    const trimmed = block.body.trim();
    if (!trimmed) continue;
    history.push({
      role: block.authorKind === "agent" || block.authorKind === "system" ? "assistant" : "user",
      content: trimmed.slice(0, 2_000),
    });
  }
  return history.slice(-6);
}

function creditBlockedMessage(locale: "en" | "zh", code: string): string {
  if (locale === "zh") {
    const headline = code === "ai_business_required"
      ? "当前套餐不支持该档位的内置 AI 执行。"
      : "当前 Space 的内置 AI Credits 余额不足，无法执行业务文档或仓库读取。";
    return `${headline}\n\n- **设置与配置引导免费（0 Credits）**：你仍可在欢迎对话或无 Agent 的 Flow 中完成连接 GitHub、密钥或本机配置。\n- **继续执行业务任务**：可升级套餐/补充 AI Credits，或在本地电脑接入你自己的 Agent（BYO 路径 0 AI Credits）。`;
  }
  const headline = code === "ai_business_required"
    ? "This Built-in AI tier requires a Business plan."
    : "Your Space has insufficient Built-in AI Credits for business document or repository queries.";
  return `${headline}\n\n- **Setup & onboarding stay free (0 Credits)**: you can still configure connectors, secrets, or machines without AI Credits.\n- **Continue business tasks**: add AI Credits in Space Billing, or connect your own local agent (0 AI Credits via BYO).`;
}

function unavailableFeedbackMessage(
  locale: "en" | "zh",
  reason: "disabled" | "rate_limited" | "error",
): string {
  if (locale === "zh") {
    if (reason === "rate_limited") {
      return "当前账号的 xMatrix AI 调用频次已达上限（分钟/日/周限额），请稍后再试，或使用本机接入的 Agent。";
    }
    if (reason === "disabled") {
      return "当前部署暂未启用 xMatrix AI 商业网关，请先使用本机接入的 Agent 或稍后再试。";
    }
    return "xMatrix AI 暂时无法完成本次回复，请稍后重试。";
  }
  if (reason === "rate_limited") {
    return "You have reached the current xMatrix AI rate limit (minute/daily/weekly cap). Please try again later or use a connected local agent.";
  }
  if (reason === "disabled") {
    return "xMatrix AI is not enabled on this deployment right now. Please use a connected local agent or try again later.";
  }
  return "xMatrix AI could not complete this request right now. Please try again shortly.";
}

async function appendFlowReply(input: {
  env: Env;
  channelId: string;
  messageId: string;
  actorUserId: string;
  body: string;
  mode: "setup_guide" | "business";
  blockedByCredits?: boolean;
  append: typeof dispatchProductMessageAppend;
}): Promise<void> {
  const replyMessageId = `xmatrix-ai:${input.messageId}`.slice(0, 200);
  const response = await input.append(input.env, input.channelId, {
    commandId: `product:xmatrix-ai:${input.messageId}`.slice(0, 200),
    messageId: replyMessageId,
    channelId: input.channelId,
    body: input.body,
    messageKind: XMATRIX_AI_REPLY_MESSAGE_KIND,
    underMessageId: input.messageId,
    principal: { kind: "user", id: input.actorUserId },
    senderSnapshot: productAgentSystemNoticeSenderSnapshot(input.actorUserId),
    residual: {
      appMetadata: {
        xmatrixDocAi: true,
        xmatrixAiMode: input.mode,
        ...(input.blockedByCredits ? { xmatrixAiCreditsBlocked: true } : {}),
        xmatrixProvenance: "system_fact",
        xmatrixSystemNotice: true,
        sourceMessageId: input.messageId,
      },
      replyToMessageId: input.messageId,
    },
  });
  if (!response.ok && response.status !== 409) {
    throw new Error(`xMatrix AI Flow reply append failed (${response.status})`);
  }
}

export async function runXMatrixAiInFlow(
  input: XMatrixAiFlowInput,
  deps: XMatrixAiFlowDeps = {},
): Promise<XMatrixAiFlowResult> {
  const mode = input.mode ?? classifyXMatrixAiFlowMode(input.body);
  const append = deps.append ?? dispatchProductMessageAppend;
  const gateway = (deps.createGateway ?? createDocAiGateway)(input.env);
  if (!gateway.enabled && !input.explicitMention) return { handled: false, reason: "disabled" };

  const claimKey = `${input.channelId}:${input.messageId}`;
  if (inFlightFlowMessages.has(claimKey)) return { handled: true };
  inFlightFlowMessages.add(claimKey);
  let acquiredDurableClaim = false;
  let keepDurableClaim = false;

  try {
    const replyMessageId = `xmatrix-ai:${input.messageId}`.slice(0, 200);
    if (await (deps.replyExists ?? defaultReplyExists)(input.env, input.channelId, replyMessageId, input.actorUserId)) {
      return { handled: true };
    }
    const claimed = await (deps.claimTurn ?? defaultClaimTurn)(input.env, input.channelId, input.messageId);
    if (!claimed) return { handled: true };
    acquiredDurableClaim = true;

    const fallbackLocale: "en" | "zh" = /\p{Script=Han}/u.test(input.body) ? "zh" : "en";
    const replyUnavailable = async (
      reason: "disabled" | "rate_limited" | "error",
      locale: "en" | "zh" = fallbackLocale,
    ): Promise<XMatrixAiFlowResult> => {
      if (!input.explicitMention) return { handled: false, reason };
      await appendFlowReply({
        env: input.env,
        channelId: input.channelId,
        messageId: input.messageId,
        actorUserId: input.actorUserId,
        body: unavailableFeedbackMessage(locale, reason),
        mode,
        append,
      });
      keepDurableClaim = true;
      return { handled: true, reason };
    };

    if (!gateway.enabled) return replyUnavailable("disabled");

    const { spaceId, ownerUserId } = await (deps.resolveSpace ?? defaultResolveSpace)(
      input.env,
      input.channelId,
      input.actorUserId,
    );
    const locale = await (deps.resolveLocale ?? defaultResolveLocale)(
      input.env,
      spaceId,
      input.actorUserId,
      input.body,
    );
    const admit = deps.admit ?? admitRequest;
    const isSetup = mode === "setup_guide";
    const admitted = isSetup
      ? await admit(input.env, "doc_ai_setup", input.actorUserId, { spaceId })
      : (await admit(input.env, "doc_ai", input.actorUserId, { spaceId }))
        && (await admit(input.env, "doc_ai", `space:${spaceId}`, { spaceId }));
    if (!admitted) return replyUnavailable("rate_limited", locale);
    keepDurableClaim = true;

    const ledger = (deps.createLedger ?? ((env) => createDefaultDocAiLedger(env, aiCreditLedger)))(input.env);
    const history = isSetup
      ? []
      : await (deps.readHistory ?? defaultReadHistory)(input.env, input.channelId, input.actorUserId);
    const authUser: AuthUser = {
      id: input.actorUserId,
      email: `${input.actorUserId.replace(/[^a-zA-Z0-9._-]/gu, "_")}@unknown.invalid`,
      name: "Space member",
    };
    const allowedToolNames = isSetup ? DOC_AI_SETUP_TOOL_NAMES : DOC_AI_TOOL_NAMES;
    const toolFactory = deps.createToolExecutor ?? registeredToolExecutorFactory;
    if (!toolFactory) return replyUnavailable("disabled", locale);
    const executeTool = toolFactory({
      env: input.env,
      spaceId,
      authUser,
      activeChannelId: input.channelId,
      sourceMessageId: input.messageId,
      allowedToolNames,
    });

    try {
      const requestId = `flow-ai:${input.messageId}`;
      const prepared = await prepareDocAiTurn({
        requestId,
        commandId: `flow-ai-cmd:${input.messageId}`,
        spaceId,
        ownerUserId,
        actorUserId: input.actorUserId,
        request: {
          prompt: input.body,
          tier: "auto",
          taskKind: isSetup ? "setup_guide" : "doc_chat",
          ...(isSetup ? {} : { containerKind: "channel", channelId: input.channelId }),
          locale,
          history,
        },
        gateway,
        ledger,
        executeTool,
        maxToolSteps: isSetup ? 4 : 6,
        onTelemetry: (point) => {
          recordDocAiUsage(input.env, {
            spaceId,
            tier: "auto",
            taskKind: isSetup ? "setup_guide" : "doc_chat",
            ...point,
          });
        },
      });

      let replyText = "";
      let toolCallsCount = 0;
      let streamError = false;
      for await (const event of prepared.stream()) {
        if (event.type === "delta") replyText += event.text;
        else if (event.type === "tool_result" && event.ok) toolCallsCount += 1;
        else if (event.type === "error") streamError = true;
      }

      if (streamError) {
        return replyUnavailable("error", locale);
      }
      const trimmed = replyText.trim();
      if (trimmed) {
        await appendFlowReply({
          env: input.env,
          channelId: input.channelId,
          messageId: input.messageId,
          actorUserId: input.actorUserId,
          body: trimmed,
          mode,
          append,
        });
        return { handled: true };
      }
      if (toolCallsCount > 0) {
        await appendFlowReply({
          env: input.env,
          channelId: input.channelId,
          messageId: input.messageId,
          actorUserId: input.actorUserId,
          body: locale === "zh" ? "已完成当前配置引导操作。" : "Completed the requested setup action.",
          mode,
          append,
        });
        return { handled: true };
      }
      return replyUnavailable("error", locale);
    } catch (error) {
      if (!isSetup && error instanceof ControlError && (error.status === 402 || CREDIT_ERROR_CODES.has(error.code))) {
        await appendFlowReply({
          env: input.env,
          channelId: input.channelId,
          messageId: input.messageId,
          actorUserId: input.actorUserId,
          body: creditBlockedMessage(locale, error.code),
          mode,
          blockedByCredits: true,
          append,
        });
        return { handled: true, blockedByCredits: true };
      }
      return replyUnavailable("error", locale);
    }
  } finally {
    inFlightFlowMessages.delete(claimKey);
    if (acquiredDurableClaim && !keepDurableClaim) {
      await (deps.releaseTurn ?? defaultReleaseTurn)(input.env, input.channelId, input.messageId).catch(() => undefined);
    }
  }
}
