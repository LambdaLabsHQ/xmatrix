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
  /** Only an admitted, revision-matched tail with all layout dependencies can paint locally. */
  readonly startupSnapshot?: "complete" | "catalog_only" | "stale";
  /** Evidence at press time, independent of how many messages are cached. */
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

function resolveDimCount(workload: ChannelLoadWorkload, dim: string): number {
  switch (dim) {
    case "openingRows":
      return workload.openingRows ?? rawPlanSpec.envelope.maxVisibleOpeningRows;
    case "catalogRows":
      return workload.catalogRows ?? rawPlanSpec.envelope.maxStartupCatalogRows;
    case "historyRows":
      return workload.historyRows ?? rawPlanSpec.envelope.maxFoldedHistoryScan;
    case "linkedPages":
      return workload.linkedPages ?? rawPlanSpec.envelope.maxDocuments;
    case "uniquePageBlocks":
      return workload.uniquePageBlocks ?? 200;
    case "launchMessages":
      return workload.launchMessages ?? 12;
    case "openWireKib":
      return workload.openWireKib ?? 64;
    case "historyWireKib":
      return workload.historyWireKib ?? 48;
    case "pagesWireKib":
      return workload.pagesWireKib ?? 40;
    default:
      return 0;
  }
}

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
  const workload = options?.workload ?? {};
  const maxViolBps = options?.maxViolBps ?? rawPlanSpec.targets.switchP95.maxViolBps;
  const overrides = options?.stageOverrides;
  const stages = rawPlanSpec.stages as Record<string, {
    minFixedUs: number;
    baseUpperUs: number;
    queueWaitUs: number;
    perItemUs: number;
    itemDim: string;
    perKibUs: number;
    wireDim: string;
    tailViolBps: number;
  }>;
  const plans = rawPlanSpec.plans as Record<ChannelLoadPlanName, ChannelLoadDagNode>;

  const evalNode = (node: ChannelLoadDagNode, seenRefs: ReadonlySet<string>): LoadStageBound => {
    if (node.op === "stage" || node.op === "frame0_commit") {
      const base = stages[node.stage];
      if (!base) throw new Error(`Unknown channel load stage: ${node.stage}`);
      const ov = overrides?.[node.stage];
      const minFixedUs = ov?.minFixedUs ?? base.minFixedUs;
      const baseUpperUs = Math.max(minFixedUs, ov?.baseUpperUs ?? base.baseUpperUs);
      const singlePass = loadStageLinearBound({
        minFixedUs,
        baseUpperUs,
        queueWaitUs: ov?.queueWaitUs ?? base.queueWaitUs,
        perItemUs: ov?.perItemUs ?? base.perItemUs,
        itemCount: resolveDimCount(workload, base.itemDim),
        perKibUs: ov?.perKibUs ?? base.perKibUs,
        wireKib: resolveDimCount(workload, base.wireDim),
        tailViolBps: ov?.tailViolBps ?? base.tailViolBps,
      });
      if (node.op === "frame0_commit") {
        const f0 = options?.frame0CommitOverride;
        const openingRows = resolveDimCount(workload, "openingRows");
        const rowMounted = loadStageFrame0RowMountBound({
          base: singlePass,
          openingRows,
          passiveLiveEditorRowUs: f0?.passiveLiveEditorRowUs ?? rawPlanSpec.envelope.passiveLiveEditorRowUs,
          coldMarkdownRowUs: f0?.coldMarkdownRowUs ?? rawPlanSpec.envelope.coldMarkdownRowUs,
          defersPassiveLiveEditor:
            f0?.defersPassiveLiveEditor ?? rawPlanSpec.envelope.defersPassiveLiveEditorOnFrame0,
          prewarmedRestingAst:
            f0?.prewarmedRestingAst ?? rawPlanSpec.envelope.prewarmsRestingRichAst,
        });
        return loadStageFrame0CommitBound({
          singlePass: rowMounted,
          commitPasses: f0?.commitPasses ?? rawPlanSpec.envelope.maxPrePaintCommitPasses,
          unpooledPortalRowUs: f0?.unpooledPortalRowUs ?? rawPlanSpec.envelope.unpooledPortalRowUs,
          openingRows,
          syncTeardownUs: f0?.syncEditorTeardownUs ?? rawPlanSpec.envelope.syncEditorTeardownUs,
          deferredPreemptUs: f0?.deferredPreemptUs ?? rawPlanSpec.envelope.deferredPreemptUs,
        });
      }
      return singlePass;
    }
    if (node.op === "ref") {
      if (seenRefs.has(node.plan)) throw new Error(`Cyclic channel load plan ref: ${node.plan}`);
      const sub = plans[node.plan];
      if (!sub) throw new Error(`Unknown referenced channel load plan: ${node.plan}`);
      const nextSeen = new Set(seenRefs);
      nextSeen.add(node.plan);
      return evalNode(sub, nextSeen);
    }
    if (node.op === "serial" || node.op === "parallel_all") {
      if (node.nodes.length === 0) {
        return { lowerUs: 0, upperUs: 0, tailViolBps: 0 };
      }
      const combine = node.op === "serial" ? loadComposeSerial : loadComposeParallelAll;
      let acc = evalNode(node.nodes[0]!, seenRefs);
      for (let i = 1; i < node.nodes.length; i += 1) {
        acc = combine(acc, evalNode(node.nodes[i]!, seenRefs));
      }
      return acc;
    }
    if (node.op === "vsync_paint") {
      return loadStageVsyncPaintBound({
        prePaint: evalNode(node.prePaint, seenRefs),
        vsyncPeriodUs: options?.frame0CommitOverride?.vsyncPeriodUs ?? rawPlanSpec.envelope.vsyncPeriodUs,
        paint: evalNode(node.paint, seenRefs),
        maxViolBps,
      });
    }
    if (node.op === "asymmetric_race") {
      return loadComposeAsymmetricRace({
        incompleteBranch: evalNode(node.incomplete, seenRefs),
        fallbackWaterfall: evalNode(node.fallback, seenRefs),
        completeBranch: evalNode(node.complete, seenRefs),
        preservesCompleteBranch:
          options?.preservesCompleteBranchOverride ?? node.preservesCompleteBranch,
        maxViolBps,
      });
    }
    if (node.op === "startup_snapshot") {
      return evalNode({ op: "stage", stage: "startup_idb_tail_hydrate" }, seenRefs);
    }
    if (node.op === "preload_completion") {
      const lookup = evalNode({ op: "stage", stage: "client_cache_lookup" }, seenRefs);
      if (workload.preload?.state === "ready") return lookup;
      // Unknown work has no certified tail. It may still finish immediately.
      const remaining = workload.preload?.state === "pending" ? workload.preload.remaining : undefined;
      // Reject malformed evidence before the numeric adapter can clamp it to zero.
      if (remaining && Number.isSafeInteger(remaining.lowerUs) && remaining.lowerUs >= 0
        && Number.isSafeInteger(remaining.upperUs) && remaining.upperUs >= remaining.lowerUs
        && Number.isSafeInteger(remaining.tailViolBps) && remaining.tailViolBps >= 0 && remaining.tailViolBps <= 10_000) {
        return loadComposeSerial(lookup, remaining);
      }
      return loadComposeSerial(lookup, { lowerUs: 0, upperUs: 0, tailViolBps: 10_000 });
    }
    const right = evalNode(node.right, seenRefs);
    // A catalog hit says nothing about the presence or usability of the
    // local document. Only the network branch can then supply the frame.
    if (node.left.op === "startup_snapshot" && workload.startupSnapshot !== "complete") return right;
    if (node.left.op === "preload_completion" && workload.preload?.state === "invalid") return right;
    return loadComposeParallelRace(evalNode(node.left, seenRefs), right, maxViolBps);
  };

  const root = plans[planName];
  if (!root) throw new Error(`Unknown channel load plan: ${planName}`);
  return evalNode(root, new Set([planName]));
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
 * Z3-proved max-plus DAG algebra so any unmodeled gap (such as auth/revocation
 * stalls outside `openChannelBootstrap`) surfaces explicitly as `unaccountedMs`.
 */
export function evaluateHubOpenObservedDag(timings: HubOpenObservedPhaseTimingsMs): {
  readonly modeledWallMs: number;
  readonly unaccountedWallMs: number;
  readonly p95Decision: LoadBudgetDecision;
} {
  const point = (ms: number | undefined): LoadStageBound => {
    const us = Math.max(0, Math.round((Number.isFinite(ms) && (ms ?? 0) > 0 ? (ms ?? 0) : 0) * 1_000));
    return loadStageLinearBound({
      minFixedUs: us,
      baseUpperUs: us,
      queueWaitUs: 0,
      perItemUs: 0,
      itemCount: 0,
      perKibUs: 0,
      wireKib: 0,
      tailViolBps: 0,
    });
  };
  const auth = point(timings.authParseWallMs);
  const hist = point(timings.historyWallMs);
  const mem = point(timings.memoryContextWallMs);
  const edits = point(timings.editsAndPagesWallMs);
  const launches = point(timings.launchesWallMs);
  const priv = point(timings.privateResultsWallMs);
  const sidecars = point(timings.sidecarsWallMs);
  const revoc = point(timings.revocationWallMs);

  const histAndMem = loadComposeParallelAll(hist, mem);
  const editsBranch = loadComposeSerial(histAndMem, edits);
  const launchesBranch = loadComposeSerial(hist, launches);
  const privBranch = loadComposeSerial(hist, priv);
  const coreWaves = loadComposeParallelAll(
    loadComposeParallelAll(editsBranch, launchesBranch),
    loadComposeParallelAll(privBranch, sidecars),
  );
  const fullDag = loadComposeSerial(loadComposeSerial(auth, coreWaves), revoc);
  const observedTotalUs = Math.max(0, Math.round((Number.isFinite(timings.totalWallMs) ? timings.totalWallMs : 0) * 1_000));
  const p95Decision = loadDecideQuantileBudget({
    dag: fullDag,
    missingSampleBps: 0,
    observedTotalUs,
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
