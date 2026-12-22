import { arr, asRecord, bool, decodeRecord, nonNegInt, oneOf, opt, str } from "./codec.js";
import { hasControlCharacter } from "./field-validation.js";

/**
 * The owner manages the git worktrees on one of their Machines. The daemon is
 * the only source: it lists what git has registered at that moment and
 * reclaims only trees it lists itself, so a path named here is a request,
 * never authority to delete it. Hub keeps no inventory beyond the action's
 * own result.
 */
export const WORKTREE_ACTIONS = ["list", "reclaim", "auto_reclaim_on", "auto_reclaim_off"] as const;
export type WorktreeAction = typeof WORKTREE_ACTIONS[number];
export const MACHINE_WORKTREE_ACTION_CAPABILITY = "machine_worktree_action_v1";
/** Who created a tree. `repo-pool` and `run-worktree` are xMatrix's own, which it reclaims itself. */
export const WORKTREE_ORIGINS = ["repo-pool", "run-worktree", "claude-code", "codex", "cursor", "manual"] as const;
export type WorktreeOrigin = typeof WORKTREE_ORIGINS[number];
export const XMATRIX_WORKTREE_ORIGINS: readonly WorktreeOrigin[] = ["repo-pool", "run-worktree"];
/** Unclaimed this long, a request expires instead of running late. */
export const WORKTREE_ACTION_CLAIM_TTL_MS = 10 * 60_000;
/** Longest the daemon spends on one action; sizing and snapshots of many trees take a while. */
export const WORKTREE_ACTION_TIMEOUT_MS = 10 * 60_000;
export const WORKTREE_ACTION_SETTLE_MS = WORKTREE_ACTION_CLAIM_TTL_MS + WORKTREE_ACTION_TIMEOUT_MS + 2 * 60_000;
export const WORKTREE_RECLAIM_PATHS_MAX = 500;
export const WORKTREE_INVENTORY_TREES_MAX = 1_000;
const PATH_MAX = 4_096;
const TEXT_MAX = 256;
const RESULT_JSON_MAX = 768 * 1024;
const REQUEST_ID = /^worktree:[0-9a-f-]{36}$/u;
const TIMESTAMP = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/u;

export interface WorktreeActionRequest {
  requestId: string;
  action: WorktreeAction;
  /** Only on `reclaim`: the trees the owner chose from a listing. */
  paths?: string[];
}

export interface MachineWorktreeEntry {
  path: string;
  origin: WorktreeOrigin;
  branch?: string;
  /** Locked by someone other than xMatrix; never reclaimed. */
  locked: boolean;
  /** Registered with git but its directory is gone. */
  missing: boolean;
  idleSecs?: number;
  /** Absent when sizing ran out of time. */
  sizeBytes?: number;
  /** Uncommitted changes or commits no remote has; snapshotted before reclaim. */
  unlanded?: boolean;
  /** A process on the machine works inside it; never reclaimed. */
  inUse: boolean;
}

export interface WorktreeInventory {
  capturedAt: string;
  /** The owner's switch for reclaiming trees xMatrix did not create. */
  foreignAutoReclaim: boolean;
  trees: MachineWorktreeEntry[];
  /** More trees exist than one listing carries. */
  truncated?: boolean;
}

export interface WorktreeActionResult {
  action: WorktreeAction;
  status: "succeeded" | "failed";
  /** On `list`. */
  inventory?: WorktreeInventory;
  /** On `reclaim`. */
  reclaimed?: Array<{ path: string; snapshotted: boolean; sizeBytes?: number }>;
  kept?: Array<{ path: string; reason: string }>;
  /** On the switches: the setting now in force. */
  foreignAutoReclaim?: boolean;
  error?: string;
}

export interface WorktreeActionStatus {
  controlId: string;
  action: WorktreeAction;
  status: "queued" | "running" | "succeeded" | "failed" | "expired";
  result?: WorktreeActionResult;
  error?: string;
  requestedAt?: string;
  completedAt?: string;
}

const validText = (max = TEXT_MAX) => (value: unknown): string | undefined => {
  const s = str(max)(value);
  return s && !hasControlCharacter(s) ? s : undefined;
};
const validPath = validText(PATH_MAX);
const validTimestamp = (value: unknown): string | undefined =>
  typeof value === "string" && TIMESTAMP.test(value) && Number.isFinite(Date.parse(value)) ? value : undefined;

export function parseWorktreeActionRequest(value: unknown): WorktreeActionRequest {
  const base = decodeRecord(value, {
    requestId: (v) => (typeof v === "string" && REQUEST_ID.test(v) ? v : undefined),
    action: oneOf(WORKTREE_ACTIONS),
  });
  if (!base) throw new Error("Invalid worktree action request");
  const rawPaths = (value as Record<string, unknown>).paths;
  if (base.action !== "reclaim") {
    if (rawPaths !== undefined) throw new Error("Invalid worktree action request");
    return base;
  }
  const paths = arr(validPath, { min: 1, max: WORKTREE_RECLAIM_PATHS_MAX })(rawPaths);
  if (!paths || new Set(paths).size !== paths.length) throw new Error("Invalid worktree action request");
  return { ...base, paths };
}

function parseEntry(value: unknown): MachineWorktreeEntry {
  const entry = decodeRecord(value, {
    path: validPath,
    origin: oneOf(WORKTREE_ORIGINS),
    locked: bool,
    missing: bool,
    inUse: bool,
    branch: opt(validText()),
    idleSecs: opt(nonNegInt),
    sizeBytes: opt(nonNegInt),
    unlanded: opt(bool),
  });
  if (!entry) throw new Error("Worktree inventory entry is invalid");
  return entry;
}

function parseInventory(value: unknown): WorktreeInventory {
  const inv = decodeRecord(value, {
    capturedAt: validTimestamp,
    foreignAutoReclaim: bool,
    trees: (v) => (Array.isArray(v) && v.length <= WORKTREE_INVENTORY_TREES_MAX ? v : undefined),
    truncated: opt(bool),
  });
  if (!inv) throw new Error("Worktree inventory is invalid");
  return {
    capturedAt: inv.capturedAt,
    foreignAutoReclaim: inv.foreignAutoReclaim,
    trees: inv.trees.map(parseEntry),
    ...(inv.truncated ? { truncated: true } : {}),
  };
}

/** Fail closed: a result answers exactly the issued action, and reclaim reports only paths it was asked for. */
export function parseWorktreeActionResult(value: unknown, issued: WorktreeActionRequest): WorktreeActionResult {
  const input = asRecord(value);
  const head = decodeRecord(value, {
    action: (v) => (v === issued.action ? issued.action : undefined),
    status: oneOf(["succeeded", "failed"] as const),
    error: opt(validText(1_024)),
  });
  if (!input || !head) throw new Error("Worktree action result differs from the issued request");
  const asked = new Set(issued.paths ?? []);
  const askedPath = (v: unknown) => {
    const p = validPath(v);
    return p && asked.has(p) ? p : undefined;
  };
  const result: WorktreeActionResult = { ...head };
  if (input.inventory !== undefined) {
    if (issued.action !== "list") throw new Error("Worktree action result inventory is unexpected");
    result.inventory = parseInventory(input.inventory);
  }
  if (input.reclaimed !== undefined || input.kept !== undefined) {
    if (issued.action !== "reclaim") throw new Error("Worktree reclaim outcome is unexpected");
    const reclaimed = arr((v) => decodeRecord(v, { path: askedPath, snapshotted: bool, sizeBytes: opt(nonNegInt) }))(input.reclaimed ?? []);
    const kept = arr((v) => decodeRecord(v, { path: askedPath, reason: validText(1_024) }))(input.kept ?? []);
    if (!reclaimed || !kept) throw new Error("Worktree reclaim outcome is invalid");
    result.reclaimed = reclaimed;
    result.kept = kept;
  }
  if (input.foreignAutoReclaim !== undefined) {
    if (typeof input.foreignAutoReclaim !== "boolean") throw new Error("Worktree setting is invalid");
    result.foreignAutoReclaim = input.foreignAutoReclaim;
  }
  if (JSON.stringify(result).length > RESULT_JSON_MAX) throw new Error("Worktree action result is too large");
  return result;
}
