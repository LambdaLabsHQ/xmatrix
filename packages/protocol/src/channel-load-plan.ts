import {
  compileChannelLoadPlanDagJson,
  normalizeHubOpenTimingsUsJson,
} from "#mbt/page_presence_contracts";
import {
  loadComposeAsymmetricRace,
  loadComposeParallelAll,
  loadComposeParallelRace,
  loadComposeSerial,
  loadDecideQuantileBudget,
  loadStageFrame0CommitBound,
  loadStageFrame0RowMountBound,
  loadStageLinearBound,
  loadStageVsyncPaintBound,
  loadVerifyBatchRowCap,
  type LoadBudgetDecision,
  type LoadStageBound,
} from "@xmatrix/core-mbt";
import rawPlanSpec from "./channel-load-plan.json" with { type: "json" };
import { encodeMbtSentinelJson } from "./plain-record.js";

export type { LoadBudgetDecision, LoadStageBound };

export type ChannelLoadPlanName =
  | "switch_hit"
  | "switch_join_preload"
  | "switch_preload_or_network_race"
  | "switch_ws_vs_preload_bundle_race"
  | "switch_miss_network"
  | "startup_warm_list"
  | "startup_warm_visible"
  | "hub_channel_open";

export type ChannelLoadTargetName =
  | "switchP50"
  | "switchP95"
  | "startupListP95"
  | "startupVisibleP95";

export interface ChannelLoadWorkload {
  readonly startupSnapshot?: "complete" | "catalog_only" | "stale";
  readonly preload?:
    | { readonly state: "ready" }
    | { readonly state: "pending"; readonly remaining?: LoadStageBound }
    | { readonly state: "invalid" };
  readonly openingRows?: number;
  readonly catalogRows?: number;
  readonly historyRows?: number;
  readonly linkedPages?: number;
  readonly uniquePageBlocks?: number;
  readonly launchMessages?: number;
  readonly openWireKib?: number;
  readonly historyWireKib?: number;
  readonly pagesWireKib?: number;
}

export interface ChannelLoadStageOverride {
  readonly minFixedUs?: number;
  readonly baseUpperUs?: number;
  readonly queueWaitUs?: number;
  readonly perItemUs?: number;
  readonly perKibUs?: number;
  readonly tailViolBps?: number;
}

export type ChannelLoadDagNode =
  | { readonly op: "startup_snapshot" }
  | { readonly op: "preload_completion" }
  | { readonly op: "stage"; readonly stage: string }
  | { readonly op: "frame0_commit"; readonly stage: string }
  | { readonly op: "ref"; readonly plan: ChannelLoadPlanName }
  | { readonly op: "serial"; readonly nodes: readonly ChannelLoadDagNode[] }
  | { readonly op: "parallel_all"; readonly nodes: readonly ChannelLoadDagNode[] }
  | {
    readonly op: "parallel_race";
    readonly left: ChannelLoadDagNode;
    readonly right: ChannelLoadDagNode;
  }
  | {
    readonly op: "vsync_paint";
    readonly prePaint: ChannelLoadDagNode;
    readonly paint: ChannelLoadDagNode;
  }
  | {
    readonly op: "asymmetric_race";
    readonly incomplete: ChannelLoadDagNode;
    readonly fallback: ChannelLoadDagNode;
    readonly complete: ChannelLoadDagNode;
    readonly preservesCompleteBranch: boolean;
  };

export const CHANNEL_LOAD_PLAN_SPEC = rawPlanSpec;

export interface ChannelFrame0CommitOverride {
  readonly commitPasses?: number;
  readonly unpooledPortalRowUs?: number;
  readonly syncEditorTeardownUs?: number;
  readonly deferredPreemptUs?: number;
  readonly vsyncPeriodUs?: number;
  readonly defersPassiveLiveEditor?: boolean;
  readonly prewarmedRestingAst?: boolean;
  readonly passiveLiveEditorRowUs?: number;
  readonly coldMarkdownRowUs?: number;
}

const RAW_PLAN_SPEC_JSON = JSON.stringify(rawPlanSpec);

type CompiledLoadOp =
  | { op: "const"; lowerUs: number; upperUs: number; tailViolBps: number }
  | {
    op: "linear";
    minFixedUs: number;
    baseUpperUs: number;
    queueWaitUs: number;
    perItemUs: number;
    itemCount: number;
    perKibUs: number;
    wireKib: number;
    tailViolBps: number;
  }
  | {
    op: "frame0_row_mount";
    base: number;
    openingRows: number;
    passiveLiveEditorRowUs: number;
    coldMarkdownRowUs: number;
    defersPassiveLiveEditor: boolean;
    prewarmedRestingAst: boolean;
  }
  | {
    op: "frame0_commit";
    singlePass: number;
    commitPasses: number;
    unpooledPortalRowUs: number;
    openingRows: number;
    syncTeardownUs: number;
    deferredPreemptUs: number;
  }
  | { op: "serial" | "parallel_all"; a: number; b: number }
  | { op: "parallel_race"; left: number; right: number; maxViolBps: number }
  | { op: "vsync_paint"; prePaint: number; vsyncPeriodUs: number; paint: number; maxViolBps: number }
  | {
    op: "asymmetric_race";
    incomplete: number;
    fallback: number;
    complete: number;
    preservesCompleteBranch: boolean;
    maxViolBps: number;
  };

/**
 * Evaluates a declarative Critical-Path Load-Plan DAG using the Z3-proved
 * `@xmatrix/core-mbt` correlation-free Union-Bound cost algebra.
 */
export function evaluateChannelLoadPlanDag(
  planName: ChannelLoadPlanName,
  options?: {
    readonly workload?: ChannelLoadWorkload;
    readonly maxViolBps?: number;
    readonly stageOverrides?: Readonly<Record<string, ChannelLoadStageOverride>>;
    readonly preservesCompleteBranchOverride?: boolean;
    readonly frame0CommitOverride?: ChannelFrame0CommitOverride;
  },
): LoadStageBound {
  const compiled = compileChannelLoadPlanDagJson(
    planName,
    RAW_PLAN_SPEC_JSON,
    encodeMbtSentinelJson(options),
  );
  if (!compiled.ok) throw new Error(compiled.error_msg);
  const ops = JSON.parse(compiled.ops_json) as CompiledLoadOp[];
  const regs: LoadStageBound[] = [];
  for (const op of ops) {
    switch (op.op) {
      case "const":
        regs.push({ lowerUs: op.lowerUs, upperUs: op.upperUs, tailViolBps: op.tailViolBps });
        break;
      case "linear":
        regs.push(loadStageLinearBound(op));
        break;
      case "frame0_row_mount":
        regs.push(loadStageFrame0RowMountBound({ ...op, base: regs[op.base]! }));
        break;
      case "frame0_commit":
        regs.push(loadStageFrame0CommitBound({ ...op, singlePass: regs[op.singlePass]! }));
        break;
      case "serial":
        regs.push(loadComposeSerial(regs[op.a]!, regs[op.b]!));
        break;
      case "parallel_all":
        regs.push(loadComposeParallelAll(regs[op.a]!, regs[op.b]!));
        break;
      case "parallel_race":
        regs.push(loadComposeParallelRace(regs[op.left]!, regs[op.right]!, op.maxViolBps));
        break;
      case "vsync_paint":
        regs.push(loadStageVsyncPaintBound({
          prePaint: regs[op.prePaint]!,
          vsyncPeriodUs: op.vsyncPeriodUs,
          paint: regs[op.paint]!,
          maxViolBps: op.maxViolBps,
        }));
        break;
      case "asymmetric_race":
        regs.push(loadComposeAsymmetricRace({
          incompleteBranch: regs[op.incomplete]!,
          fallbackWaterfall: regs[op.fallback]!,
          completeBranch: regs[op.complete]!,
          preservesCompleteBranch: op.preservesCompleteBranch,
          maxViolBps: op.maxViolBps,
        }));
        break;
    }
  }
  return regs[compiled.result_reg]!;
}

export function verifyChannelLoadPlanBudget(
  planName: ChannelLoadPlanName,
  targetName: ChannelLoadTargetName,
  options?: {
    readonly workload?: ChannelLoadWorkload;
    readonly stageOverrides?: Readonly<Record<string, ChannelLoadStageOverride>>;
    readonly preservesCompleteBranchOverride?: boolean;
    readonly frame0CommitOverride?: ChannelFrame0CommitOverride;
    readonly missingSampleBps?: number;
    readonly observedTotalUs?: number;
    readonly modeledTotalUs?: number;
  },
): LoadBudgetDecision {
  const target = rawPlanSpec.targets[targetName];
  const dag = evaluateChannelLoadPlanDag(planName, {
    workload: options?.workload,
    maxViolBps: target.maxViolBps,
    stageOverrides: options?.stageOverrides,
    preservesCompleteBranchOverride: options?.preservesCompleteBranchOverride,
    frame0CommitOverride: options?.frame0CommitOverride,
  });
  return loadDecideQuantileBudget({
    dag,
    missingSampleBps: options?.missingSampleBps ?? 0,
    observedTotalUs: options?.observedTotalUs ?? dag.upperUs,
    modeledTotalUs: options?.modeledTotalUs ?? dag.upperUs,
    targetUs: target.targetUs,
    maxViolBps: target.maxViolBps,
  });
}

export interface HubOpenObservedPhaseTimingsMs {
  readonly totalWallMs: number;
  readonly authParseWallMs?: number;
  readonly historyWallMs: number;
  readonly memoryContextWallMs: number;
  readonly editsAndPagesWallMs: number;
  readonly launchesWallMs: number;
  readonly privateResultsWallMs: number;
  readonly sidecarsWallMs?: number;
  readonly revocationWallMs?: number;
}

/**
 * Evaluates a single observed `POST /api/channels/open` execution through the
 * Z3-proved max-plus DAG algebra so any unmodeled gap surfaces explicitly as `unaccountedMs`.
 */
export function evaluateHubOpenObservedDag(timings: HubOpenObservedPhaseTimingsMs): {
  readonly modeledWallMs: number;
  readonly unaccountedWallMs: number;
  readonly p95Decision: LoadBudgetDecision;
} {
  const us = normalizeHubOpenTimingsUsJson(encodeMbtSentinelJson(timings));
  const point = (v: number): LoadStageBound =>
    loadStageLinearBound({
      minFixedUs: v,
      baseUpperUs: v,
      queueWaitUs: 0,
      perItemUs: 0,
      itemCount: 0,
      perKibUs: 0,
      wireKib: 0,
      tailViolBps: 0,
    });
  const auth = point(us[1]!);
  const hist = point(us[2]!);
  const mem = point(us[3]!);
  const edits = point(us[4]!);
  const launches = point(us[5]!);
  const priv = point(us[6]!);
  const sidecars = point(us[7]!);
  const revoc = point(us[8]!);

  const histAndMem = loadComposeParallelAll(hist, mem);
  const editsBranch = loadComposeSerial(histAndMem, edits);
  const launchesBranch = loadComposeSerial(hist, launches);
  const privBranch = loadComposeSerial(hist, priv);
  const coreWaves = loadComposeParallelAll(
    loadComposeParallelAll(editsBranch, launchesBranch),
    loadComposeParallelAll(privBranch, sidecars),
  );
  const fullDag = loadComposeSerial(loadComposeSerial(auth, coreWaves), revoc);
  const p95Decision = loadDecideQuantileBudget({
    dag: fullDag,
    missingSampleBps: 0,
    observedTotalUs: us[0]!,
    modeledTotalUs: fullDag.upperUs,
    targetUs: rawPlanSpec.targets.switchP95.targetUs,
    maxViolBps: rawPlanSpec.targets.switchP95.maxViolBps,
  });
  return {
    modeledWallMs: fullDag.upperUs / 1_000,
    unaccountedWallMs: p95Decision.unaccountedUs / 1_000,
    p95Decision,
  };
}

/**
 * Verifies the declared protocol openBundle page/block row-cap envelope via Z3-proved
 * `loadVerifyBatchRowCap`, preventing cross-page shared row-limit truncation.
 */
export function verifyOpenBundleBatchRowCap(overrides?: {
  readonly maxDocuments?: number;
  readonly maxBlocksPerPage?: number;
  readonly perPageActiveBlockLimit?: number;
  readonly sharedActiveBlockRowCap?: number | null;
}): boolean {
  const env = rawPlanSpec.envelope;
  return loadVerifyBatchRowCap({
    pageCount: overrides?.maxDocuments ?? env.maxDocuments,
    maxBlocksPerPage: overrides?.maxBlocksPerPage ?? env.maxBlocksPerPage,
    perPageLimit: overrides?.perPageActiveBlockLimit ?? env.perPageActiveBlockLimit,
    sharedRowCap: overrides?.sharedActiveBlockRowCap !== undefined
      ? overrides.sharedActiveBlockRowCap
      : env.sharedActiveBlockRowCap,
  });
}
