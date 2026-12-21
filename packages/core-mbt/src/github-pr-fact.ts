import {
  gh_pr_ci_is_terminal,
  gh_pr_ci_should_alert,
  gh_pr_effective_pending_count,
  gh_pr_effective_review_state,
  gh_pr_is_settled,
  gh_pr_next_state_ci_running,
  gh_pr_next_state_ci_settled,
  gh_pr_next_state_closed,
  gh_workflow_group_state,
  gh_workflow_is_terminal,
  gh_workflow_should_alert,
  pr_is_terminal_status,
  pr_review_badge_kind,
  pr_review_next_state,
  pr_slip_collapsed_prefix_count,
  pr_slip_tail_visible_row_count,
  pr_status_rank,
} from "#mbt";
import { nat } from "./primitives.js";

// --- 11. PR lifecycle status & review-state algebra ---

const PR_REVIEW_STATES = [undefined, "pending_review", "changes_requested", "approved", "settled"] as const;
const PR_REVIEW_CODE: Record<string, number> = { pending_review: 1, changes_requested: 2, approved: 3, settled: 4 };
const PR_VERDICT_CODE: Record<string, number> = { approved: 1, changes_requested: 2, dismissed: 3 };
const PR_STATUS_CODE: Record<string, number> = { opened: 0, ci_failed: 1, ci_passed: 2, merged: 3, closed: 4, released: 5 };
const PR_BADGE_KINDS = ["none", "changes_with_count", "pending_review", "changes_requested", "approved"] as const;

export const prReviewNextState = (
  prev: "pending_review" | "changes_requested" | "approved" | "settled" | undefined,
  verdict: string,
): "pending_review" | "changes_requested" | "approved" | "settled" | undefined =>
  PR_REVIEW_STATES[pr_review_next_state(prev ? (PR_REVIEW_CODE[prev] ?? 0) : 0, PR_VERDICT_CODE[verdict] ?? 0)];

export const prReviewBadgeKind = (
  state: "pending_review" | "changes_requested" | "approved" | "settled",
  pendingCount: number,
): (typeof PR_BADGE_KINDS)[number] =>
  PR_BADGE_KINDS[pr_review_badge_kind(PR_REVIEW_CODE[state] ?? 4, nat(pendingCount))] ?? "none";

export const prIsTerminalStatus = (status: string): boolean => pr_is_terminal_status(PR_STATUS_CODE[status] ?? 0);
export const prStatusRank = (status: string): number => pr_status_rank(PR_STATUS_CODE[status] ?? 0);
export const PR_SLIP_DEFAULT_VISIBLE_TAIL = 2;

export const prSlipCollapsedPrefixCount = (
  totalCount: number,
  visibleTail = PR_SLIP_DEFAULT_VISIBLE_TAIL,
): number =>
  pr_slip_collapsed_prefix_count(
    Math.min(1_000_000, nat(totalCount)),
    Math.min(1_000_000, Math.max(1, nat(visibleTail))),
  );

export const prSlipTailVisibleRowCount = (
  totalCount: number,
  visibleTail = PR_SLIP_DEFAULT_VISIBLE_TAIL,
  expanded = false,
): number =>
  pr_slip_tail_visible_row_count(
    Math.min(1_000_000, nat(totalCount)),
    Math.min(1_000_000, Math.max(1, nat(visibleTail))),
    expanded,
  );

// --- 13. GitHub PR & Workflow Run fact state machine ---

const GH_PR_STATES = ["open", "ci_running", "ci_failed", "ci_passed", "merged", "closed", "released"] as const;
type GhPrState = (typeof GH_PR_STATES)[number];
const GH_PR_STATE_CODE: Record<GhPrState, number> = {
  open: 0, ci_running: 1, ci_failed: 2, ci_passed: 3, merged: 4, closed: 5, released: 6,
};
const GH_REVIEW_STATES = [undefined, "pending_review", "approved", "changes_requested"] as const;
type GhReviewState = "pending_review" | "approved" | "changes_requested";
const GH_REVIEW_CODE: Record<GhReviewState, number> = { pending_review: 1, approved: 2, changes_requested: 3 };
const GH_WF_GROUP_STATES = ["running", "passed", "failed", "cancelled"] as const;
const GH_WF_ENTRY_CODE: Record<string, number> = { running: 0, passed: 1, failed: 2, cancelled: 3, handed_off: 4 };

export const ghPrIsSettled = (state: GhPrState): boolean => gh_pr_is_settled(GH_PR_STATE_CODE[state]);
export const ghPrNextStateCiRunning = (prior: GhPrState): GhPrState =>
  GH_PR_STATES[gh_pr_next_state_ci_running(GH_PR_STATE_CODE[prior])] ?? prior;
export const ghPrNextStateCiSettled = (prior: GhPrState, failed: boolean): GhPrState =>
  GH_PR_STATES[gh_pr_next_state_ci_settled(GH_PR_STATE_CODE[prior], failed)] ?? prior;
export const ghPrNextStateClosed = (prior: GhPrState, merged: boolean): GhPrState =>
  GH_PR_STATES[gh_pr_next_state_closed(GH_PR_STATE_CODE[prior], merged)] ?? prior;
export const ghPrCiShouldAlert = (failed: boolean, sameSha: boolean): boolean => gh_pr_ci_should_alert(failed, sameSha);
export const ghPrCiIsTerminal = (failed: boolean, sameSha: boolean): boolean => gh_pr_ci_is_terminal(failed, sameSha);
export const ghPrEffectivePendingCount = (state: GhPrState, rawPending: number): number =>
  gh_pr_effective_pending_count(GH_PR_STATE_CODE[state], nat(rawPending));
export const ghPrEffectiveReviewState = (
  state: GhPrState, prior: GhReviewState | undefined, pendingCount: number, explicit: GhReviewState | undefined,
): GhReviewState | undefined =>
  GH_REVIEW_STATES[gh_pr_effective_review_state(
    GH_PR_STATE_CODE[state], prior ? GH_REVIEW_CODE[prior] : 0, nat(pendingCount), explicit ? GH_REVIEW_CODE[explicit] : 0,
  )];
export const ghWorkflowGroupState = (active: number, running: number, failed: number, passed: number): (typeof GH_WF_GROUP_STATES)[number] =>
  GH_WF_GROUP_STATES[gh_workflow_group_state(nat(active), nat(running), nat(failed), nat(passed))] ?? "cancelled";
export const ghWorkflowShouldAlert = (isFailed: boolean, sameKey: boolean): boolean => gh_workflow_should_alert(isFailed, sameKey);
export const ghWorkflowIsTerminal = (status: string, sameKey: boolean): boolean =>
  gh_workflow_is_terminal(GH_WF_ENTRY_CODE[status] ?? 0, sameKey);
