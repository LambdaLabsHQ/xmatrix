/**
 * Built-in Document AI bounded orchestration engine (zero local CLI/daemon).
 *
 * Lifecycle invariant:
 *   1. Reserve up to `maxTaskCapCredits` via `DocAiLedger.reserve` BEFORE any
 *      gateway call (fail-closed 402 on exhaustion or missing Business tier).
 *   2. Execute a bounded tool loop (`<= DOC_AI_MAX_TOOL_STEPS`), forwarding
 *      whitelisted `delta` / `tool_start` / `tool_result` events to the caller.
 *   3. Always settle the reservation via `DocAiLedger.finalize`:
 *        - `completed` -> clamp `actualCreditsCharged <= reservedCredits`, refund remainder
 *        - `failed_refundable` -> refund full reservation (e.g. pre-inference 4xx)
 *        - `aborted_ambiguous` -> retain reservation (network drop / 5xx / client abort mid-step)
 */
import { ControlError } from "@xmatrix/db";
import {
  DOC_AI_DEFAULT_MAX_TASK_CREDITS,
  DOC_AI_HARD_MAX_TASK_CREDITS,
  DOC_AI_MAX_TOOL_STEPS,
  DOC_AI_TOOL_DEFINITIONS,
  type DocAiFinalizeResult,
  type DocAiGatewayMessage,
  type DocAiLedger,
  type DocAiPageEditReceipt,
  type DocAiReservationOutcome,
  type DocAiReserveResult,
  type DocAiStopReason,
  type DocAiTurnEvent,
  type DocAiTurnRequest,
} from "@xmatrix/protocol";
import { DocAiGatewayError, type DocAiGateway } from "./doc-ai-gateway";
import type { DocAiToolExecutor } from "./doc-ai-tools";

export interface DocAiTurnExecutionInput {
  readonly requestId: string;
  readonly commandId: string;
  readonly spaceId: string;
  readonly ownerUserId: string;
  readonly actorUserId: string;
  readonly request: DocAiTurnRequest;
  readonly gateway: DocAiGateway;
  readonly ledger: DocAiLedger;
  readonly executeTool: DocAiToolExecutor;
  readonly signal?: AbortSignal;
  readonly maxToolSteps?: number;
  readonly onTelemetry?: (point: {
    readonly outcome: "ok" | "error" | "timeout";
    readonly code: string;
    readonly creditsCharged: number;
    readonly toolSteps: number;
    readonly latencyMs: number;
  }) => void;
}

export interface PreparedDocAiTurn {
  readonly reservation: DocAiReserveResult;
  readonly maxTaskCapCredits: number;
  stream(): AsyncGenerator<DocAiTurnEvent>;
}

function buildInitialMessages(spaceId: string, req: DocAiTurnRequest): DocAiGatewayMessage[] {
  const contextBits = [
    `Space ID: ${spaceId}`,
    req.containerKind ? `Active surface: ${req.containerKind}` : null,
    req.pageId ? `Active Page ID: ${req.pageId}` : null,
    req.channelId ? `Active Channel ID: ${req.channelId}` : null,
    req.locale ? `User locale: ${req.locale}` : null,
  ].filter((line): line is string => Boolean(line));

  const systemPrompt = [
    "You are xMatrix Built-in Document AI operating directly inside the user's live workspace.",
    "Use the provided whitelisted tools to read or patch Pages, summarize Channels, or read connected apps when helpful.",
    "Before patching a Page section, read the Page first to obtain its exact baseRevision and sectionId.",
    "Keep responses concise, grounded in workspace facts, and clearly report any edits made.",
    contextBits.join("\n"),
  ].join("\n\n");

  return [
    { role: "system", content: systemPrompt },
    ...req.history.map((msg): DocAiGatewayMessage => ({ role: msg.role, content: msg.content })),
    { role: "user", content: req.prompt },
  ];
}

export function resolveDocAiTaskBudget(request: DocAiTurnRequest): {
  readonly reserveCredits: number;
  readonly maxTaskCapCredits: number;
} {
  const defaultCap = DOC_AI_DEFAULT_MAX_TASK_CREDITS[request.tier];
  const requested = request.maxCredits ?? defaultCap;
  const maxTaskCapCredits = Math.max(1, Math.min(DOC_AI_HARD_MAX_TASK_CREDITS, requested));
  return { reserveCredits: maxTaskCapCredits, maxTaskCapCredits };
}

/**
 * Reserves credits upfront (so 402/503 errors can be returned as JSON before
 * opening an SSE stream) and returns a lazy `stream()` generator that always
 * finalizes the reservation.
 */
export async function prepareDocAiTurn(input: DocAiTurnExecutionInput): Promise<PreparedDocAiTurn> {
  if (!input.gateway.enabled) {
    throw new DocAiGatewayError(
      "doc_ai_not_configured",
      "Built-in Document AI is not configured on this deployment",
      false,
      true,
      503,
    );
  }

  const { reserveCredits, maxTaskCapCredits } = resolveDocAiTaskBudget(input.request);
  const reservation = await input.ledger.reserve({
    requestId: input.requestId,
    commandId: input.commandId,
    spaceId: input.spaceId,
    ownerUserId: input.ownerUserId,
    actorUserId: input.actorUserId,
    tier: input.request.tier,
    reserveCredits,
    maxTaskCapCredits,
    allowPartial: input.request.maxCredits === undefined,
  });
  if (reservation.replayed) {
    throw new ControlError("idempotency_conflict", 409, "This Document AI turn was already submitted");
  }

  const maxSteps = Math.max(1, Math.min(DOC_AI_MAX_TOOL_STEPS, input.maxToolSteps ?? DOC_AI_MAX_TOOL_STEPS));

  async function* stream(): AsyncGenerator<DocAiTurnEvent> {
    const startedAt = Date.now();
    const messages = buildInitialMessages(input.spaceId, input.request);
    const pageEdits: DocAiPageEditReceipt[] = [];
    let totalCreditsCharged = 0;
    let totalToolCalls = 0;
    let completedSteps = 0;
    let stopReason: DocAiStopReason = "end_turn";
    let outcome: DocAiReservationOutcome = "failed_refundable";
    let settled: DocAiFinalizeResult;
    let terminalError: { code: string; message: string; retryable: boolean } | null = null;
    let gatewayStarted = false;

    // Returning the iterator at a yield skips catch, but still runs finally.
    try {
      yield {
        type: "start",
        requestId: input.requestId,
        tier: reservation.tier,
        plan: reservation.plan,
        pool: reservation.pool,
        reservedCredits: reservation.reservedCredits,
      };

      for (let step = 0; step < maxSteps; step += 1) {
        if (input.signal?.aborted) {
          outcome = gatewayStarted ? "completed" : "failed_refundable";
          terminalError = { code: "doc_ai_aborted", message: "Request was cancelled", retryable: false };
          break;
        }

        const remainingBudget = Math.max(0, reservation.reservedCredits - totalCreditsCharged);
        if (remainingBudget <= 0) {
          stopReason = "budget_cap";
          break;
        }

        const stepRequestId = `${input.requestId}:s${step}`;
        const cacheKey = `${input.spaceId}:${input.request.pageId ?? input.request.channelId ?? "space"}`;
        const pendingToolCalls: Array<{ id: string; name: string; arguments: Record<string, unknown> }> = [];
        let assistantText = "";
        let stepDone = false;
        let stepStopReason: DocAiStopReason = "end_turn";

        gatewayStarted = true;
        outcome = totalCreditsCharged > 0 ? "completed" : "aborted_ambiguous";
        for await (const event of input.gateway.streamTurn(
          {
            requestId: stepRequestId,
            idempotencyKey: `${input.commandId}:s${step}`,
            runRef: input.requestId,
            spaceId: input.spaceId,
            spaceRef: input.spaceId,
            actorUserId: input.actorUserId,
            accountRef: input.ownerUserId,
            plan: reservation.plan,
            tier: reservation.tier,
            ...(input.request.modelId ? { modelId: input.request.modelId, modelHint: input.request.modelId } : {}),
            taskKind: input.request.taskKind,
            maxCreditsBudget: remainingBudget,
            budget: {
              reservedCredits: remainingBudget,
              maxCredits: reservation.reservedCredits,
              pool: reservation.pool,
            },
            messages,
            tools: DOC_AI_TOOL_DEFINITIONS,
            cacheKey,
            contextHints: {
              cacheKey,
              ...(input.request.locale ? { locale: input.request.locale } : {}),
              stepIndex: step,
            },
          },
          input.signal,
        )) {
          if (event.type === "delta") {
            assistantText += event.text;
            yield { type: "delta", text: event.text };
          } else if (event.type === "tool_call") {
            pendingToolCalls.push({ id: event.id, name: event.name, arguments: event.arguments });
          } else if (event.type === "done") {
            stepDone = true;
            stepStopReason = event.stopReason;
            totalCreditsCharged = Math.min(
              reservation.reservedCredits,
              totalCreditsCharged + Math.max(0, event.creditsCharged),
            );
            outcome = "completed";
            break;
          } else if (event.type === "error") {
            if (event.creditsCharged > 0) {
              totalCreditsCharged = Math.min(
                reservation.reservedCredits,
                totalCreditsCharged + event.creditsCharged,
              );
            }
            outcome = totalCreditsCharged > 0
              ? "completed"
              : event.outcomeHint === "aborted_ambiguous"
                ? "aborted_ambiguous"
                : "failed_refundable";
            terminalError = { code: event.code, message: event.message, retryable: event.retryable };
            break;
          }
        }

        if (terminalError) break;
        if (!stepDone) {
          outcome = totalCreditsCharged > 0 ? "completed" : "aborted_ambiguous";
          terminalError = {
            code: "gateway_incomplete_stream",
            message: "AI gateway stream ended before completion",
            retryable: true,
          };
          break;
        }

        completedSteps += 1;
        stopReason = stepStopReason;

        if (pendingToolCalls.length === 0) {
          break;
        }

        messages.push({
          role: "assistant",
          content: assistantText,
          toolCalls: pendingToolCalls,
        });

        for (const call of pendingToolCalls) {
          if (input.signal?.aborted) {
            outcome = "completed";
            terminalError = { code: "doc_ai_aborted", message: "Request was cancelled", retryable: false };
            break;
          }
          totalToolCalls += 1;
          yield { type: "tool_start", callId: call.id, name: call.name };
          const toolResult = await input.executeTool(call.name, call.arguments);
          if (toolResult.pageEdit) pageEdits.push(toolResult.pageEdit);
          yield {
            type: "tool_result",
            callId: call.id,
            name: call.name,
            ok: toolResult.ok,
            summary: toolResult.summary,
          };
          messages.push({
            role: "tool",
            toolCallId: call.id,
            name: call.name,
            content: toolResult.content,
            ...(!toolResult.ok ? { isError: true } : {}),
          });
        }

        if (terminalError) break;
        if (step === maxSteps - 1) {
          stopReason = "budget_cap";
        }
      }
    } catch (error) {
      if (error instanceof DocAiGatewayError) {
        outcome = totalCreditsCharged > 0
          ? "completed"
          : error.refundable
            ? "failed_refundable"
            : "aborted_ambiguous";
        terminalError = { code: error.code, message: error.message, retryable: error.retryable };
      } else {
        const aborted = input.signal?.aborted || (error instanceof Error && error.name === "AbortError");
        outcome = totalCreditsCharged > 0
          ? "completed"
          : aborted && !gatewayStarted
            ? "failed_refundable"
            : "aborted_ambiguous";
        terminalError = {
          code: aborted ? "doc_ai_aborted" : "doc_ai_failed",
          message: aborted ? "Request was cancelled" : "Built-in Document AI encountered an error",
          retryable: !aborted,
        };
      }
    } finally {
      const settlement = {
        requestId: `${input.requestId}:finalize`,
        spaceId: input.spaceId,
        reservationId: reservation.reservationId,
        actualCreditsCharged: totalCreditsCharged,
        outcome,
      };
      // The ledger replays an existing settlement if the commit acknowledgement
      // was lost. Never report an inferred charge or refund as a confirmed one.
      settled = await input.ledger.finalize(settlement).catch(() => input.ledger.finalize(settlement));
    }

    input.onTelemetry?.({
      outcome: terminalError
        ? terminalError.code === "doc_ai_aborted" ? "timeout" : "error"
        : "ok",
      code: terminalError?.code ?? "none",
      creditsCharged: settled.settledCredits,
      toolSteps: completedSteps,
      latencyMs: Date.now() - startedAt,
    });

    if (terminalError) {
      yield {
        type: "error",
        code: terminalError.code,
        message: terminalError.message,
        retryable: terminalError.retryable,
        settledCredits: settled.settledCredits,
        refundedCredits: settled.refundedCredits,
        remainingCredits: settled.remainingCredits,
      };
      return;
    }

    yield {
      type: "done",
      requestId: input.requestId,
      stopReason,
      settledCredits: settled.settledCredits,
      refundedCredits: settled.refundedCredits,
      remainingCredits: settled.remainingCredits,
      toolCallsCount: totalToolCalls,
      pageEdits,
    };
  }

  const events = stream();
  return { reservation, maxTaskCapCredits, stream: () => events };
}
