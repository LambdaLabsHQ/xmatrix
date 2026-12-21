import {
  block_session_alarm_action,
  block_session_crdt_reconnect_action,
  block_session_disconnect_plan,
  block_session_dormant_reload_action,
  block_session_external_edit_plan,
  block_session_external_submit_prefer,
  block_session_flush_action,
  block_session_idle_settle_action,
  block_session_pg_merge_mode,
  block_session_post_commit_dirty,
  block_session_post_commit_reconcile_action,
  block_session_should_refill_after_wait,
  block_session_write_route,
} from "#mbt";
import { i64, nat } from "./primitives.js";

// --- 14. Channel Block Yjs CRDT session flush & external-edit merge ---

const FLUSH_ACTIONS = ["skip_keep_dirty", "skip_clear_dirty", "reject_empty", "commit", "tombstone_empty"] as const;
const POST_COMMIT_RECONCILE_ACTIONS = ["noop", "adopt_persisted", "word_merge_prefer_live"] as const;
const EXTERNAL_EDIT_PLANS = ["ignore_inactive", "ignore_stale", "direct_apply", "crdt_word_merge"] as const;
const DISCONNECT_ACTIONS = ["keep_active", "persist_and_hibernate", "flush_persist_and_hibernate", "destroy_and_clear"] as const;
const WRITE_ROUTES = ["direct_pg", "route_through_do", "tombstone_close_do"] as const;
const PG_MERGE_MODES = ["direct_incoming", "same_actor_word_merge_or_incoming", "cross_actor_converge_prefer_incoming"] as const;
const CRDT_RECONNECT_ACTIONS = ["sync", "reset_epoch"] as const;

export const blockSessionCrdtReconnectAction = (
  hasSyncedOnce: boolean,
  hasServerEpoch: boolean,
  epochMatches: boolean,
): (typeof CRDT_RECONNECT_ACTIONS)[number] =>
  CRDT_RECONNECT_ACTIONS[block_session_crdt_reconnect_action(hasSyncedOnce, hasServerEpoch, epochMatches)] ?? "reset_epoch";

export const blockSessionShouldRefillAfterWait = (
  dirty: boolean, unnotifiedCommit: boolean, hasSelections: boolean,
): boolean => block_session_should_refill_after_wait(dirty, unnotifiedCommit, hasSelections);

export const blockSessionFlushAction = (i: {
  readonly bodyEqCommitted: boolean;
  readonly unnotifiedCommit: boolean;
  readonly hasSelections: boolean;
  readonly hasEditor: boolean;
  readonly bodyBlank: boolean;
  readonly epochUnchanged: boolean;
  readonly allowTombstoneEmpty?: boolean;
  readonly deferEmptyWhileEditing?: boolean;
}): (typeof FLUSH_ACTIONS)[number] =>
  FLUSH_ACTIONS[block_session_flush_action(
    i.bodyEqCommitted,
    i.unnotifiedCommit,
    i.hasSelections,
    i.hasEditor,
    i.bodyBlank,
    i.epochUnchanged,
    i.allowTombstoneEmpty === true,
    i.deferEmptyWhileEditing === true,
  )] ?? "skip_keep_dirty";

export const blockSessionPostCommitDirty = (
  persistedEqBody: boolean, reconciledEqPersisted: boolean, epochUnchanged: boolean, priorDirty: boolean,
): boolean => block_session_post_commit_dirty(persistedEqBody, reconciledEqPersisted, epochUnchanged, priorDirty);

export const blockSessionPostCommitReconcileAction = (i: {
  readonly persistedEqBody: boolean;
  readonly epochUnchanged: boolean;
  readonly latestEqBody: boolean;
  readonly latestEqPersisted: boolean;
}): (typeof POST_COMMIT_RECONCILE_ACTIONS)[number] =>
  POST_COMMIT_RECONCILE_ACTIONS[block_session_post_commit_reconcile_action(
    i.persistedEqBody, i.epochUnchanged, i.latestEqBody, i.latestEqPersisted,
  )] ?? "noop";

export const blockSessionExternalEditPlan = (i: {
  readonly sessionActive: boolean;
  readonly incomingVersion: number;
  readonly currentVersion: number;
  readonly dirty: boolean;
  readonly localEqCommitted: boolean;
  readonly localEqIncoming: boolean;
}): (typeof EXTERNAL_EDIT_PLANS)[number] =>
  EXTERNAL_EDIT_PLANS[block_session_external_edit_plan(
    i.sessionActive, i64(i.incomingVersion), i64(i.currentVersion), i.dirty, i.localEqCommitted, i.localEqIncoming,
  )] ?? "ignore_inactive";

export const blockSessionWriteRoute = (i: {
  readonly hasLiveEditors: boolean;
  readonly skipYjsSync: boolean;
  readonly isTombstone: boolean;
  readonly hasExpectedVersion?: boolean;
}): (typeof WRITE_ROUTES)[number] =>
  WRITE_ROUTES[block_session_write_route(
    i.hasLiveEditors, i.skipYjsSync, i.isTombstone, i.hasExpectedVersion === true,
  )] ?? "direct_pg";

export const blockSessionExternalSubmitPrefer = (
  dirty: boolean,
  localEqCommitted: boolean,
): "ours" | "theirs" =>
  block_session_external_submit_prefer(dirty, localEqCommitted) === 0 ? "ours" : "theirs";

export const blockSessionPgMergeMode = (
  baseEqCurrent: boolean,
  incomingEqCurrent: boolean,
  sameLastWriter: boolean,
): (typeof PG_MERGE_MODES)[number] =>
  PG_MERGE_MODES[block_session_pg_merge_mode(baseEqCurrent, incomingEqCurrent, sameLastWriter)] ?? "direct_incoming";

const BLOCK_SESSION_ALARM_ACTIONS = [
  "keep_active_no_flush",
  "flush_dirty_keep_active",
  "flush_dirty_and_hibernate",
  "flush_unnotified_keep_active",
  "flush_unnotified_and_hibernate",
  "hibernate_clean",
] as const;
const BLOCK_SESSION_IDLE_SETTLE_ACTIONS = [
  "schedule_dirty_alarm",
  "schedule_unnotified_alarm",
  "clear_alarm_keep_active",
  "clear_alarm_and_hibernate",
] as const;
const BLOCK_SESSION_DORMANT_RELOAD_ACTIONS = [
  "use_persisted_only",
  "apply_newer_head_preserve_epoch",
  "load_fresh_from_pg",
] as const;

export const blockSessionDisconnectPlan = (i: {
  readonly remainingClients: number;
  readonly dirty: boolean;
  readonly tombstoned: boolean;
  readonly hasActiveAgentStream: boolean;
}): (typeof DISCONNECT_ACTIONS)[number] =>
  DISCONNECT_ACTIONS[block_session_disconnect_plan(
    nat(i.remainingClients), i.dirty, i.tombstoned, i.hasActiveAgentStream,
  )] ?? "keep_active";

export const blockSessionAlarmAction = (i: {
  readonly hasActiveAgentStream: boolean;
  readonly activeClients: number;
  readonly hasPendingEdits: boolean;
  readonly deferEmpty: boolean;
  readonly hasUnnotifiedCommit: boolean;
  readonly hasIncompleteDecl: boolean;
}): (typeof BLOCK_SESSION_ALARM_ACTIONS)[number] =>
  BLOCK_SESSION_ALARM_ACTIONS[block_session_alarm_action(
    i.hasActiveAgentStream,
    nat(i.activeClients),
    i.hasPendingEdits,
    i.deferEmpty,
    i.hasUnnotifiedCommit,
    i.hasIncompleteDecl,
  )] ?? "keep_active_no_flush";

export const blockSessionIdleSettleAction = (i: {
  readonly hasActiveAgentStream: boolean;
  readonly activeClients: number;
  readonly hasPendingEdits: boolean;
  readonly hasUnnotifiedCommit: boolean;
  readonly hibernateIfIdle: boolean;
}): (typeof BLOCK_SESSION_IDLE_SETTLE_ACTIONS)[number] =>
  BLOCK_SESSION_IDLE_SETTLE_ACTIONS[block_session_idle_settle_action(
    i.hasActiveAgentStream,
    nat(i.activeClients),
    i.hasPendingEdits,
    i.hasUnnotifiedCommit,
    i.hibernateIfIdle,
  )] ?? "clear_alarm_keep_active";

export const blockSessionDormantReloadAction = (i: {
  readonly hasPersisted: boolean;
  readonly isStaleVersion: boolean;
  readonly isCleanBodyDrift: boolean;
}): (typeof BLOCK_SESSION_DORMANT_RELOAD_ACTIONS)[number] =>
  BLOCK_SESSION_DORMANT_RELOAD_ACTIONS[block_session_dormant_reload_action(
    i.hasPersisted, i.isStaleVersion, i.isCleanBodyDrift,
  )] ?? "use_persisted_only";
