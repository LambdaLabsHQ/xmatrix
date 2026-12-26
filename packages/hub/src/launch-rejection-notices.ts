import * as mbt from "#mbt/connectors_and_product_core";
import { ControlError } from "@xmatrix/db";
import {
  AGENT_QUOTA_RETRY_NOTICE_KIND,
  isMentionOnlyRejection,
  LAUNCH_REJECTION_NOTICE_KIND,
  MACHINE_OFFLINE_NOTICE_KIND,
  PREPARATION_REJECTION_MESSAGES,
  preparationRejectionMessage,
  REGISTRATION_PREPARATION_REJECTION_CODES,
} from "@xmatrix/protocol";
import { AgentLaunchHandoverUnavailable } from "./agent-launch-coordinator-wake";
import { guideAgentlessMessage } from "./index-routes-welcome";
import { shieldJson, unshieldValue } from "./mbt-json";
import {
  dispatchProductAgentSystemNotice,
  type ProductAgentMentionAuthorityEnv,
} from "./product-agent-mention-authority-adapter";
import type { MessageLaunchRejection } from "./registration-launch-dispatch";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import type { Env } from "./types";

export type LaunchNoticeEnv = ProductAgentMentionAuthorityEnv & Env;
export interface LaunchDatabaseFailure { attempts: number; definite: boolean }

export function unconfirmedLaunchNoticeBody(error: unknown, diagnosticId: string, database?: LaunchDatabaseFailure): string {
  const rawCode = error && typeof error === "object" && typeof (error as { code?: unknown }).code === "string"
    ? (error as { code: string }).code : "";
  const code = mbt.postCommitPublicErrorCode(rawCode);
  const refusal = error instanceof ControlError && error.status < 500 && code && REGISTRATION_PREPARATION_REJECTION_CODES.includes(code)
    ? PREPARATION_REJECTION_MESSAGES[code] : undefined;
  return mbt.postCommitUnconfirmedLaunchNotice(
    diagnosticId, Boolean(database), database?.attempts ?? 0, Boolean(database?.definite), Boolean(refusal), refusal ?? "", rawCode,
  );
}

export async function publishLaunchRejectionNotices(
  input: {
    env: LaunchNoticeEnv;
    channelId: string;
    messageId: string;
    body: string;
    actorUserId: string;
    senderKind: "user" | "agent" | "system";
  },
  rejected: readonly MessageLaunchRejection[] | undefined,
  agentlessGuide: typeof guideAgentlessMessage = guideAgentlessMessage,
  notice = dispatchProductAgentSystemNotice,
): Promise<void> {
  if (!rejected?.length) return;
  const agentless = input.senderKind === "user" && rejected.some((i) => i.code === "registration_not_found")
    && await agentlessGuide(input.env, {
      channelId: input.channelId, messageId: input.messageId, body: input.body, actorUserId: input.actorUserId, summon: true,
    });
  const normalized = rejected.map((item) => {
    const known = REGISTRATION_PREPARATION_REJECTION_CODES.includes(item.code);
    const code = known ? item.code : "registration_launch_rejected";
    const offline = code === "registration_daemon_offline" && item.offline?.length ? item.offline : undefined;
    const detail = offline
      ?? (code === "registration_machine_unavailable" ? item.machineAgents : undefined)
      ?? (code === "registration_quota_exhausted" ? item.quotaExhausted : undefined)
      ?? item.tooOld;
    const reason = known
      ? (preparationRejectionMessage(code, detail) ?? PREPARATION_REJECTION_MESSAGES[code])
      : PREPARATION_REJECTION_MESSAGES.registration_launch_rejected;
    return {
      mentionOnly: isMentionOnlyRejection(item.code),
      origCode: item.code,
      resolvedCode: code,
      reason: reason ?? "",
      sourceMention: item.sourceMention ?? "",
      quotaRetryId: item.quotaRetryId ?? "",
      selectionIndex: item.selectionIndex ?? 0,
      ...(offline ? { offline } : {}),
    };
  });
  const sNorm = shieldJson(normalized);
  const planned = unshieldValue(JSON.parse(mbt.postCommitPlanRejectionNoticesJson(
    sNorm.json, Boolean(agentless), input.senderKind, input.messageId,
    AGENT_QUOTA_RETRY_NOTICE_KIND, MACHINE_OFFLINE_NOTICE_KIND, LAUNCH_REJECTION_NOTICE_KIND,
  )) as Array<{ sourceMessageId: string; body: string; receiptTarget?: string; replyToMessageId?: string; metadata?: Record<string, unknown> }>, sNorm.shielded);
  for (const item of planned) {
    await notice({ ...input, ...item }).catch((error) => {
      captureServerErrorDiagnostic("post_commit.launch_rejection_notice", error, { channelId: input.channelId, messageId: input.messageId });
      throw new AgentLaunchHandoverUnavailable();
    });
  }
}
