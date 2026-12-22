import {
  MACHINE_CODEX_VOICE_CAPABILITY,
  MACHINE_HARNESS_ACTION_CAPABILITY,
  MACHINE_LOG_EXCERPT_CAPABILITY,
  MACHINE_SLEEP_CAPABILITY,
  MACHINE_TEXT_TASK_CAPABILITY,
  MACHINE_WORKTREE_ACTION_CAPABILITY,
} from "@xmatrix/protocol";
import { InvalidAuthTokenError } from "../auth";
import { resolveHubHandshakeIdentity, type HubHandshakeIdentity } from "./hub-handshake-metadata";
import { RuntimeClientOperationError } from "./runtime-operation-failure";

export async function verifyTokenOrClientError<T>(
  authenticate: (token: string) => Promise<T>,
  token: string,
  errorCode: "human_auth_invalid" | "agent_run_credential_invalid",
): Promise<T> {
  try {
    return await authenticate(token);
  } catch (error) {
    if (error instanceof InvalidAuthTokenError) throw new RuntimeClientOperationError(errorCode);
    throw error;
  }
}

export function buildHubHandshakeFields(
  hubIdentity: HubHandshakeIdentity | undefined,
  capabilities: readonly string[],
) {
  const identity = hubIdentity ?? resolveHubHandshakeIdentity();
  return {
    ...(identity.hubVersion ? { hubVersion: identity.hubVersion } : {}),
    hubReleaseChannel: identity.hubReleaseChannel,
    hubCapabilities: [...capabilities],
  };
}

export async function observeLaunchStage<T>(
  observer: ((stage: string, outcome: "ok" | "error", durationMs: number) => void) | undefined,
  stage: string,
  work: () => Promise<T>,
): Promise<T> {
  const started = performance.now();
  try {
    const result = await work();
    observer?.(stage, "ok", performance.now() - started);
    return result;
  } catch (error) {
    observer?.(stage, "error", performance.now() - started);
    throw error;
  }
}

const MACHINE_CAPABILITY_ROWS = [
  ["quota_probe", "machine_quota_probe", "machine_quota_probe_result", "machine_quota_probe_v2", "Quota probe"],
  ["harness_action", "machine_harness_action", "machine_harness_action_result", MACHINE_HARNESS_ACTION_CAPABILITY, "Harness action"],
  ["worktree_action", "machine_worktree_action", "machine_worktree_action_result", MACHINE_WORKTREE_ACTION_CAPABILITY, "Worktree action"],
  ["text_task", "machine_text_task", "machine_text_task_result", MACHINE_TEXT_TASK_CAPABILITY, "Text task"],
  ["sleep", "machine_sleep_agent", "machine_sleep_result", MACHINE_SLEEP_CAPABILITY, "Sleep"],
  ["log_excerpt", "machine_log_excerpt", "machine_log_excerpt_result", MACHINE_LOG_EXCERPT_CAPABILITY, "Log excerpt"],
  ["codex_voice", "machine_codex_voice", "machine_codex_voice_result", MACHINE_CODEX_VOICE_CAPABILITY, "Codex voice"],
] as const;

export const MACHINE_CAPABILITY_SPECS = MACHINE_CAPABILITY_ROWS.map(([claimType, commandType, resultType, capability, label]) => ({
  claimType, commandType, resultType, capability, label,
}));

export const MACHINE_RESULT_CAPABILITY = new Map<string, string>(
  MACHINE_CAPABILITY_SPECS.map((spec) => [spec.resultType, spec.capability]),
);

export const MACHINE_COMMAND_SPEC = new Map<string, (typeof MACHINE_CAPABILITY_SPECS)[number]>(
  MACHINE_CAPABILITY_SPECS.map((spec) => [spec.commandType, spec]),
);
