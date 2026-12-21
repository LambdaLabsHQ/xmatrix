import {
  default_model_backfill_source,
  default_model_catalog_index,
  eval_trace_attach_slot,
  eval_trace_monoid_fold,
  eval_trace_surface_mode,
} from "#mbt";
import { i64, int, nat, num } from "./primitives.js";

// --- 27. Registration default-model & launch backfill boundary algebra ---

const DEFAULT_MODEL_BACKFILL_SOURCES = [
  "none",
  "written",
  "authoritative_default",
  "single_model_param",
] as const;

export type DefaultModelBackfillSource = (typeof DEFAULT_MODEL_BACKFILL_SOURCES)[number];

export function defaultModelCatalogIndex(i: {
  readonly explicitDefaultIndex: number;
  readonly paramModelIndex: number;
  readonly catalogLength: number;
  readonly allowParamFallback: boolean;
}): number {
  const len = nat(i.catalogLength);
  const explicitIdx = i.explicitDefaultIndex >= 0 && i.explicitDefaultIndex < len
    ? Math.trunc(i.explicitDefaultIndex) : -1;
  const paramIdx = i.paramModelIndex >= 0 && i.paramModelIndex < len
    ? Math.trunc(i.paramModelIndex) : -1;
  return default_model_catalog_index(explicitIdx, paramIdx, len, i.allowParamFallback);
}

export function defaultModelBackfillSource(i: {
  readonly hasExplicitTag: boolean;
  readonly useRuntimeDefault: boolean;
  readonly hasWrittenModel: boolean;
  readonly supportsNativeModel: boolean;
  readonly hasAuthoritativeDefault: boolean;
  readonly catalogLength: number;
  readonly hasParamModel: boolean;
}): DefaultModelBackfillSource {
  const code = default_model_backfill_source(
    i.hasExplicitTag,
    i.useRuntimeDefault,
    i.hasWrittenModel,
    i.supportsNativeModel,
    i.hasAuthoritativeDefault,
    nat(i.catalogLength),
    i.hasParamModel,
  );
  return DEFAULT_MODEL_BACKFILL_SOURCES[code] ?? "none";
}

// --- 28. Block-level evaluation trace (Proof Term) algebra ---

export interface EvalTraceMetrics {
  readonly durationMs: number;
  readonly actionCount: number;
  readonly turnCount: number;
  readonly addedLines: number;
  readonly removedLines: number;
}

export function evalTraceMonoidFold(a: EvalTraceMetrics, b: EvalTraceMetrics): EvalTraceMetrics {
  const raw = eval_trace_monoid_fold(
    i64(a.durationMs),
    int(a.actionCount),
    int(a.turnCount),
    int(a.addedLines),
    int(a.removedLines),
    i64(b.durationMs),
    int(b.actionCount),
    int(b.turnCount),
    int(b.addedLines),
    int(b.removedLines),
  ) as {
    duration_ms: bigint;
    action_count: number;
    turn_count: number;
    added_lines: number;
    removed_lines: number;
  };
  return {
    durationMs: num(raw.duration_ms),
    actionCount: raw.action_count,
    turnCount: raw.turn_count,
    addedLines: raw.added_lines,
    removedLines: raw.removed_lines,
  };
}

const EVAL_TRACE_ATTACH_SLOTS = [
  "unanchored",
  "attach_explicit_subject",
  "attach_next_same_actor",
  "attach_next_fact",
  "attach_prev_same_actor",
  "attach_prev_fact",
] as const;

export type EvalTraceAttachSlot = (typeof EVAL_TRACE_ATTACH_SLOTS)[number];

export function evalTraceAttachSlot(i: {
  readonly hasExplicitSubject: boolean;
  readonly hasNextSameActor: boolean;
  readonly hasNextFact: boolean;
  readonly hasPrevSameActor: boolean;
  readonly hasPrevFact: boolean;
}): EvalTraceAttachSlot {
  const code = eval_trace_attach_slot(
    i.hasExplicitSubject,
    i.hasNextSameActor,
    i.hasNextFact,
    i.hasPrevSameActor,
    i.hasPrevFact,
  );
  return EVAL_TRACE_ATTACH_SLOTS[code] ?? "unanchored";
}

const EVAL_TRACE_SURFACE_MODES = [
  "cursor_only",
  "block_provenance_badge",
  "instance_popover_only",
] as const;

export type EvalTraceSurfaceMode = (typeof EVAL_TRACE_SURFACE_MODES)[number];

export function evalTraceSurfaceMode(i: {
  readonly isRunning: boolean;
  readonly hasActiveCursorForActor: boolean;
  readonly hasSubjectBlock: boolean;
}): EvalTraceSurfaceMode {
  const code = eval_trace_surface_mode(
    i.isRunning,
    i.hasActiveCursorForActor,
    i.hasSubjectBlock,
  );
  return EVAL_TRACE_SURFACE_MODES[code] ?? "instance_popover_only";
}
