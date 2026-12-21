import {
  load_compose_asymmetric_race,
  load_compose_parallel_all,
  load_compose_parallel_race,
  load_compose_serial,
  load_decide_quantile_budget,
  load_stage_frame0_commit_bound,
  load_stage_frame0_row_mount_bound,
  load_stage_linear_bound,
  load_stage_vsync_paint_bound,
  load_verify_batch_row_cap,
} from "#mbt";
import { i64, num } from "./primitives.js";

// --- Channel Load & Switch Critical-Path Cost Algebra ---

export type LoadBudgetVerdict = "verified" | "unverified_gap" | "infeasible";
const LOAD_BUDGET_VERDICTS: readonly LoadBudgetVerdict[] = ["verified", "unverified_gap", "infeasible"];

export interface LoadStageBound {
  readonly lowerUs: number;
  readonly upperUs: number;
  readonly tailViolBps: number;
}

export interface LoadBudgetDecision {
  readonly verdict: LoadBudgetVerdict;
  readonly lowerUs: number;
  readonly upperUs: number;
  readonly totalViolBps: number;
  readonly unaccountedUs: number;
}

const clampStageNum = (us: number): number =>
  Math.max(0, Math.min(600_000_000, Math.round(Number.isFinite(us) ? us : 0)));
const clampUnitNum = (us: number): number =>
  Math.max(0, Math.min(1_000_000, Math.round(Number.isFinite(us) ? us : 0)));
const clampBps = (bps: number): number =>
  Math.max(0, Math.min(10_000, Math.round(Number.isFinite(bps) ? bps : 0)));

function mapLoadStageBound(raw: { lower_us: unknown; upper_us: unknown; tail_viol_bps: number }): LoadStageBound {
  return {
    lowerUs: num(raw.lower_us as Parameters<typeof num>[0]),
    upperUs: num(raw.upper_us as Parameters<typeof num>[0]),
    tailViolBps: raw.tail_viol_bps,
  };
}

export function loadStageLinearBound(input: {
  readonly minFixedUs: number;
  readonly baseUpperUs: number;
  readonly queueWaitUs: number;
  readonly perItemUs: number;
  readonly itemCount: number;
  readonly perKibUs: number;
  readonly wireKib: number;
  readonly tailViolBps: number;
}): LoadStageBound {
  const minFixed = clampStageNum(input.minFixedUs);
  const baseUpper = Math.max(minFixed, clampStageNum(input.baseUpperUs));
  const raw = load_stage_linear_bound(
    i64(minFixed),
    i64(baseUpper),
    i64(clampStageNum(input.queueWaitUs)),
    i64(clampUnitNum(input.perItemUs)),
    i64(clampUnitNum(input.itemCount)),
    i64(clampUnitNum(input.perKibUs)),
    i64(clampUnitNum(input.wireKib)),
    clampBps(input.tailViolBps),
  );
  return mapLoadStageBound(raw);
}

export function loadStageFrame0CommitBound(input: {
  readonly singlePass: LoadStageBound;
  readonly commitPasses: number;
  readonly unpooledPortalRowUs: number;
  readonly openingRows: number;
  readonly syncTeardownUs: number;
  readonly deferredPreemptUs?: number;
}): LoadStageBound {
  const low = Math.min(30_000_000, clampStageNum(input.singlePass.lowerUs));
  const up = Math.max(low, Math.min(30_000_000, clampStageNum(input.singlePass.upperUs)));
  const passes = Math.max(1, Math.min(4, Math.trunc(Number.isFinite(input.commitPasses) ? input.commitPasses : 1)));
  const portalRowUs = Math.max(0, Math.min(100_000, Math.round(Number.isFinite(input.unpooledPortalRowUs) ? input.unpooledPortalRowUs : 0)));
  const rows = Math.max(0, Math.min(1_000, Math.round(Number.isFinite(input.openingRows) ? input.openingRows : 0)));
  const teardownUs = Math.max(0, Math.min(30_000_000, Math.round(Number.isFinite(input.syncTeardownUs) ? input.syncTeardownUs : 0)));
  const preemptUs = Math.max(0, Math.min(30_000_000, Math.round(Number.isFinite(input.deferredPreemptUs) ? (input.deferredPreemptUs ?? 0) : 0)));
  return mapLoadStageBound(
    load_stage_frame0_commit_bound(
      i64(low),
      i64(up),
      passes,
      i64(portalRowUs),
      i64(rows),
      i64(teardownUs),
      i64(preemptUs),
      clampBps(input.singlePass.tailViolBps),
    ),
  );
}

export function loadStageFrame0RowMountBound(input: {
  readonly base: LoadStageBound;
  readonly openingRows: number;
  readonly passiveLiveEditorRowUs: number;
  readonly coldMarkdownRowUs: number;
  readonly defersPassiveLiveEditor: boolean;
  readonly prewarmedRestingAst: boolean;
}): LoadStageBound {
  const low = Math.min(30_000_000, clampStageNum(input.base.lowerUs));
  const up = Math.max(low, Math.min(30_000_000, clampStageNum(input.base.upperUs)));
  const rows = Math.max(0, Math.min(1_000, Math.round(Number.isFinite(input.openingRows) ? input.openingRows : 0)));
  const editorRowUs = Math.max(0, Math.min(100_000, Math.round(Number.isFinite(input.passiveLiveEditorRowUs) ? input.passiveLiveEditorRowUs : 0)));
  const astRowUs = Math.max(0, Math.min(100_000, Math.round(Number.isFinite(input.coldMarkdownRowUs) ? input.coldMarkdownRowUs : 0)));
  return mapLoadStageBound(
    load_stage_frame0_row_mount_bound(
      i64(low),
      i64(up),
      i64(rows),
      i64(editorRowUs),
      i64(astRowUs),
      Boolean(input.defersPassiveLiveEditor),
      Boolean(input.prewarmedRestingAst),
      clampBps(input.base.tailViolBps),
    ),
  );
}

export function loadStageVsyncPaintBound(input: {
  readonly prePaint: LoadStageBound;
  readonly vsyncPeriodUs: number;
  readonly paint: LoadStageBound;
  readonly maxViolBps: number;
}): LoadStageBound {
  const preLow = clampStageNum(input.prePaint.lowerUs);
  const preUp = Math.max(preLow, clampStageNum(input.prePaint.upperUs));
  const paintLow = clampStageNum(input.paint.lowerUs);
  const paintUp = Math.max(paintLow, clampStageNum(input.paint.upperUs));
  const vsync = Math.max(0, Math.min(100_000, Math.round(Number.isFinite(input.vsyncPeriodUs) ? input.vsyncPeriodUs : 16_667)));
  return mapLoadStageBound(
    load_stage_vsync_paint_bound(
      i64(preLow),
      i64(preUp),
      clampBps(input.prePaint.tailViolBps),
      i64(vsync),
      i64(paintLow),
      i64(paintUp),
      clampBps(input.paint.tailViolBps),
      clampBps(input.maxViolBps),
    ),
  );
}

function clampPairArgs(a: LoadStageBound, b: LoadStageBound) {
  const aLow = clampStageNum(a.lowerUs);
  const aUp = Math.max(aLow, clampStageNum(a.upperUs));
  const bLow = clampStageNum(b.lowerUs);
  const bUp = Math.max(bLow, clampStageNum(b.upperUs));
  return [i64(aLow), i64(aUp), clampBps(a.tailViolBps), i64(bLow), i64(bUp), clampBps(b.tailViolBps)] as const;
}

export function loadComposeSerial(a: LoadStageBound, b: LoadStageBound): LoadStageBound {
  return mapLoadStageBound(load_compose_serial(...clampPairArgs(a, b)));
}

export function loadComposeParallelAll(a: LoadStageBound, b: LoadStageBound): LoadStageBound {
  return mapLoadStageBound(load_compose_parallel_all(...clampPairArgs(a, b)));
}

export function loadComposeParallelRace(a: LoadStageBound, b: LoadStageBound, maxViolBps: number): LoadStageBound {
  return mapLoadStageBound(load_compose_parallel_race(...clampPairArgs(a, b), clampBps(maxViolBps)));
}

export function loadComposeAsymmetricRace(input: {
  readonly incompleteBranch: LoadStageBound;
  readonly fallbackWaterfall: LoadStageBound;
  readonly completeBranch: LoadStageBound;
  readonly preservesCompleteBranch: boolean;
  readonly maxViolBps: number;
}): LoadStageBound {
  const aLow = clampStageNum(input.incompleteBranch.lowerUs);
  const aUp = Math.max(aLow, clampStageNum(input.incompleteBranch.upperUs));
  const maxFallback = Math.max(0, 600_000_000 - aUp);
  const fLow = Math.min(maxFallback, clampStageNum(input.fallbackWaterfall.lowerUs));
  const fUp = Math.max(fLow, Math.min(maxFallback, clampStageNum(input.fallbackWaterfall.upperUs)));
  const bLow = clampStageNum(input.completeBranch.lowerUs);
  const bUp = Math.max(bLow, clampStageNum(input.completeBranch.upperUs));
  return mapLoadStageBound(
    load_compose_asymmetric_race(
      i64(aLow),
      i64(aUp),
      clampBps(input.incompleteBranch.tailViolBps),
      i64(fLow),
      i64(fUp),
      clampBps(input.fallbackWaterfall.tailViolBps),
      i64(bLow),
      i64(bUp),
      clampBps(input.completeBranch.tailViolBps),
      input.preservesCompleteBranch,
      clampBps(input.maxViolBps),
    ),
  );
}

export function loadDecideQuantileBudget(input: {
  readonly dag: LoadStageBound;
  readonly missingSampleBps: number;
  readonly observedTotalUs: number;
  readonly modeledTotalUs: number;
  readonly targetUs: number;
  readonly maxViolBps: number;
}): LoadBudgetDecision {
  const low = clampStageNum(input.dag.lowerUs);
  const up = Math.max(low, clampStageNum(input.dag.upperUs));
  const raw = load_decide_quantile_budget(
    i64(low),
    i64(up),
    clampBps(input.dag.tailViolBps),
    clampBps(input.missingSampleBps),
    i64(clampStageNum(input.observedTotalUs)),
    i64(clampStageNum(input.modeledTotalUs)),
    i64(clampStageNum(input.targetUs)),
    clampBps(input.maxViolBps),
  );
  return {
    verdict: LOAD_BUDGET_VERDICTS[raw.verdict] ?? "unverified_gap",
    lowerUs: num(raw.lower_us),
    upperUs: num(raw.upper_us),
    totalViolBps: raw.total_viol_bps,
    unaccountedUs: num(raw.unaccounted_us),
  };
}

export function loadVerifyBatchRowCap(input: {
  readonly pageCount: number;
  readonly maxBlocksPerPage: number;
  readonly perPageLimit: number;
  readonly sharedRowCap: number | null;
}): boolean {
  const pages = Math.max(1, Math.min(10_000, Math.trunc(input.pageCount)));
  const maxBlocks = Math.max(1, Math.min(100_000, Math.trunc(input.maxBlocksPerPage)));
  const perPage = Math.max(0, Math.min(1_000_000_000, Math.trunc(input.perPageLimit)));
  const hasShared = input.sharedRowCap !== null;
  const shared = hasShared ? Math.max(0, Math.min(1_000_000_000, Math.trunc(input.sharedRowCap!))) : 0;
  return load_verify_batch_row_cap(pages, maxBlocks, perPage, hasShared, shared);
}
