import {
  connectorReceiptFixesOf,
  harnessSignedOutNoticeOf,
  machineOfflineNoticeOf,
  quotaRetryOfferId,
  settingsCardOf,
} from "@xmatrix/protocol";
import { supportHandoffCardOf } from "@/lib/support-handoff";
import { isGitHubSlipEntrySettled } from "./conversation-activity-rows";
import { crossSpaceReadMetadata } from "./cross-space-read-card";
import { nornRequestMetadata } from "./norn-request-card";
import { questionnaireMetadata } from "./questionnaire-card";
import { parseReductionRequestBlock } from "./reduction-request";
import { secretAccessRequestMetadata, secretRequestMetadata } from "./secret-request-card";
import { turnFailureEvidenceOf } from "./turn-failure";
import type { TimelineItem } from "./workspace-shell-message-model";

export type OpenRedexKind =
  | "norn_request"
  | "reduction_request"
  | "settings"
  | "secret"
  | "cross_space_read"
  | "questionnaire"
  | "support_handoff"
  | "github_live"
  | "runtime_alert";

export interface OpenRedexEntry {
  readonly blockId: string;
  readonly rowIndex: number;
  readonly kind: OpenRedexKind;
  readonly label: string;
}

/**
 * Pure functional Redex index over a rendered live document: unifies all
 * open human/agent pending items (Norn cards, embedded Reduction Requests,
 * Settings/Secret/Cross-Space/Support/Questionnaire cards, live PR/CI facts,
 * and unrecovered runtime alerts) into one ordered index without side-channel
 * state machines.
 */
export function collectOpenRedexes(rows: readonly TimelineItem[]): OpenRedexEntry[] {
  const redexes: OpenRedexEntry[] = [];
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex]!;
    if (row.recalledAt) continue;
    const blockId = row.messageId ?? row.id;
    const hubMetadata = row.provenance === "system_fact" ? row.metadata : undefined;

    // 1. Embedded Reduction Requests (` ```comment ` blocks with status === "open")
    const reduction = parseReductionRequestBlock(row.body);
    if (reduction && reduction.status === "open") {
      redexes.push({ blockId, rowIndex, kind: "reduction_request", label: "待定批注" });
      continue;
    }

    // 2. Norn Request cards (open until a nornResolution / commandNotice settles it)
    const norn = nornRequestMetadata(
      hubMetadata
      ?? (row.senderKind === "system" ? row.metadata : undefined)
      ?? (row.metadata?.kind === "xmatrix.questionnaire.v1" ? row.metadata : undefined),
    );
    if (norn) {
      const settled = Boolean(row.commandNotices?.[0]?.nornResolution || row.commandNotices?.[0]?.body);
      if (!settled) {
        redexes.push({ blockId, rowIndex, kind: "norn_request", label: norn.header || "待定决策" });
      }
      continue;
    }

    // 3. Questionnaire cards (`questionnaireState` is set once settled as answered or withdrawn)
    if (questionnaireMetadata(row.metadata)) {
      if (!row.questionnaireState) {
        redexes.push({ blockId, rowIndex, kind: "questionnaire", label: "待答问卷" });
      }
      continue;
    }

    // 4. Settings / Connector fix / Secret / Cross-space / Support cards
    if (settingsCardOf(hubMetadata) || connectorReceiptFixesOf(row.metadata).length > 0) {
      redexes.push({ blockId, rowIndex, kind: "settings", label: "待配置" });
      continue;
    }
    if (crossSpaceReadMetadata(hubMetadata)) {
      redexes.push({ blockId, rowIndex, kind: "cross_space_read", label: "跨空间授权" });
      continue;
    }
    if (secretRequestMetadata(hubMetadata) || secretAccessRequestMetadata(hubMetadata)) {
      redexes.push({ blockId, rowIndex, kind: "secret", label: "密钥请求" });
      continue;
    }
    if (supportHandoffCardOf(hubMetadata)) {
      redexes.push({ blockId, rowIndex, kind: "support_handoff", label: "支持移交" });
      continue;
    }

    // 5. Live external GitHub facts (open PR, CI running/failed, pending review, active workflow)
    if (row.githubSlip && row.githubSlip.some((entry) => !isGitHubSlipEntrySettled(entry))) {
      redexes.push({ blockId, rowIndex, kind: "github_live", label: "进行中 PR/CI" });
      continue;
    }
    if (row.autoFold?.kind === "pr_lifecycle" && (row.autoFold.needsAttention || row.autoFold.pendingReview)) {
      redexes.push({ blockId, rowIndex, kind: "github_live", label: `PR #${row.autoFold.ref.number}` });
      continue;
    }

    // 6. Unrecovered runtime alerts
    if (
      harnessSignedOutNoticeOf(hubMetadata)
      || machineOfflineNoticeOf(hubMetadata)
      || turnFailureEvidenceOf(row.metadata)
      || quotaRetryOfferId(row.metadata)
    ) {
      redexes.push({ blockId, rowIndex, kind: "runtime_alert", label: "运行告警" });
    }
  }
  return redexes;
}

export interface DocumentOpeningAnchor {
  readonly index: number | "LAST";
  readonly align: "start" | "center" | "end";
  readonly useTailOpening: boolean;
}

/**
 * Pure declarative document opening anchor: replaces blind chat-room bottom-snapping
 * with attention-driven placement:
 *   1. Open Redex (first pending card / Reduction Request / live PR / alert) -> focus it directly.
 *   2. Active working Agent cursor on an earlier block -> focus that active block.
 *   3. Fully loaded settled document (0 open Redexes, 0 active cursors, no unloaded older history)
 *      -> open at the document top like a Page.
 *   4. Otherwise (unloaded older history or active tail item) -> open at the tail.
 */
export function resolveDocumentOpeningAnchor(params: {
  readonly rows: readonly TimelineItem[];
  readonly openRedexes: readonly OpenRedexEntry[];
  readonly activeCursorBlockIds?: ReadonlySet<string>;
  readonly hasOlderMessages?: boolean;
}): DocumentOpeningAnchor {
  const { rows, openRedexes, activeCursorBlockIds, hasOlderMessages = false } = params;
  if (rows.length === 0) {
    return { index: "LAST", align: "end", useTailOpening: true };
  }
  const lastIndex = rows.length - 1;

  // 1. Focus first open Redex (unless it is already the tail block, which gets instant tail paint).
  const firstRedex = openRedexes[0];
  if (firstRedex) {
    if (firstRedex.rowIndex >= lastIndex) {
      return { index: "LAST", align: "end", useTailOpening: true };
    }
    return { index: firstRedex.rowIndex, align: "center", useTailOpening: false };
  }

  // 2. Focus an active working cursor on a non-tail block.
  if (activeCursorBlockIds && activeCursorBlockIds.size > 0) {
    const activeIndex = rows.findIndex((row) => {
      const key = row.messageId ?? row.id;
      return activeCursorBlockIds.has(key) || activeCursorBlockIds.has(row.id);
    });
    if (activeIndex >= 0 && activeIndex < lastIndex) {
      return { index: activeIndex, align: "center", useTailOpening: false };
    }
    if (activeIndex === lastIndex) {
      return { index: "LAST", align: "end", useTailOpening: true };
    }
  }

  // 3. Settled document with full history loaded opens cleanly at the top.
  if (!hasOlderMessages) {
    return { index: 0, align: "start", useTailOpening: false };
  }

  return { index: "LAST", align: "end", useTailOpening: true };
}
