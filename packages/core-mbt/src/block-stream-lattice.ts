import type * as MoonBit from "../generated/moonbit.d.ts";
import {
  block_stream_commit_version,
  block_stream_do_op_plan,
  block_stream_merge_action,
  block_stream_next_live_rev,
  block_stream_version_cmp,
} from "#mbt";
import { bi64, i64, num } from "./primitives.js";

// --- Unified Block Stream Monotonic Semilattice (`block_stream_v1`) ---

const BLOCK_STREAM_MERGE_ACTIONS = [
  "ignore_stale",
  "apply_full",
  "apply_delta",
  "gap_need_full",
] as const;
export type BlockStreamMergeAction = (typeof BLOCK_STREAM_MERGE_ACTIONS)[number];

const BLOCK_STREAM_DO_OP_PLANS = [
  "reject_conflict",
  "reject_not_open",
  "ignore_duplicate_seq",
  "apply",
] as const;
export type BlockStreamDoOpPlan = (typeof BLOCK_STREAM_DO_OP_PLANS)[number];

const BLOCK_STREAM_DO_OP_CODES = {
  open: 0,
  delta: 1,
  close: 2,
  abort: 3,
} as const;
export type BlockStreamDoOpKind = keyof typeof BLOCK_STREAM_DO_OP_CODES;

const clampLatticeNat = (v: number): MoonBit.Int64 => {
  if (!Number.isFinite(v) || v <= 0) return bi64(0n);
  return i64(Math.min(9007199254740989, Math.trunc(v)));
};

export function blockStreamVersionCmp(
  aEntity: number,
  aLive: number,
  bEntity: number,
  bLive: number,
): -1 | 0 | 1 {
  const res = block_stream_version_cmp(
    clampLatticeNat(aEntity),
    clampLatticeNat(aLive),
    clampLatticeNat(bEntity),
    clampLatticeNat(bLive),
  );
  return res > 0 ? 1 : res < 0 ? -1 : 0;
}

export function blockStreamMergeAction(i: {
  readonly hasLocal: boolean;
  readonly localEntity: number;
  readonly localLive: number;
  readonly incomingEntity: number;
  readonly incomingLive: number;
  readonly incomingIsDelta: boolean;
  readonly incomingBaseLive: number;
}): BlockStreamMergeAction {
  const cmp = blockStreamVersionCmp(i.incomingEntity, i.incomingLive, i.localEntity, i.localLive);
  const code = block_stream_merge_action(
    i.hasLocal,
    cmp,
    Math.trunc(i.incomingEntity) === Math.trunc(i.localEntity),
    i.incomingIsDelta,
    Math.trunc(i.incomingBaseLive) === Math.trunc(i.localLive),
  );
  return BLOCK_STREAM_MERGE_ACTIONS[code] ?? "ignore_stale";
}

export function blockStreamNextLiveRev(currentLiveRev: number): number {
  return num(block_stream_next_live_rev(clampLatticeNat(currentLiveRev)));
}

export function blockStreamCommitVersion(currentEntity: number, committedEntity: number): number {
  return num(block_stream_commit_version(clampLatticeNat(currentEntity), clampLatticeNat(committedEntity)));
}

export function blockStreamDoOpPlan(i: {
  readonly hasActiveStream: boolean;
  readonly sameOwner: boolean;
  readonly op: BlockStreamDoOpKind;
  readonly incomingSeq?: number;
  readonly lastSeq?: number;
}): BlockStreamDoOpPlan {
  const code = block_stream_do_op_plan(
    i.hasActiveStream,
    i.sameOwner,
    BLOCK_STREAM_DO_OP_CODES[i.op],
    Math.trunc(i.incomingSeq ?? 0) > Math.trunc(i.lastSeq ?? 0),
  );
  return BLOCK_STREAM_DO_OP_PLANS[code] ?? "reject_not_open";
}
