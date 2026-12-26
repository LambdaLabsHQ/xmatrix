import type { Env } from "./types";

export interface XMatrixAiFlowDispatchInput {
  readonly env: Env;
  readonly channelId: string;
  readonly messageId: string;
  readonly body: string;
  readonly actorUserId: string;
  readonly mode?: "setup_guide" | "business";
  readonly explicitMention?: boolean;
}

export interface XMatrixAiFlowDispatchResult {
  readonly handled: boolean;
  readonly mode?: "setup_guide" | "business";
  readonly replyMessageId?: string;
  readonly reason?: string;
}

export interface XMatrixAiFlowRuntime {
  readonly isEnabled: (env: Env) => boolean;
  readonly runInFlow: (input: XMatrixAiFlowDispatchInput) => Promise<XMatrixAiFlowDispatchResult>;
}

let registeredRuntime: XMatrixAiFlowRuntime | null = null;

/**
 * Registers the Flow-native xMatrix AI runner from the top-level Worker
 * entrypoint (`index.ts`) so core message post-commit and welcome guidance
 * stay decoupled from the full AI gateway/orchestrator/tool dependency graph.
 */
export function registerXMatrixAiFlowRuntime(runtime: XMatrixAiFlowRuntime): void {
  registeredRuntime = runtime;
}

export function isRegisteredXMatrixAiEnabled(env: Env): boolean {
  return registeredRuntime ? registeredRuntime.isEnabled(env) : false;
}

export function runRegisteredXMatrixAiInFlow(
  input: XMatrixAiFlowDispatchInput,
): Promise<XMatrixAiFlowDispatchResult> {
  return registeredRuntime
    ? registeredRuntime.runInFlow(input)
    : Promise.resolve({ handled: false, reason: "disabled" });
}
