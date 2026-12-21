import { document_flush_plan } from "#mbt";

const DOCUMENT_FLUSH_PLANS = ["reject", "covered", "edit", "append", "both"] as const;
export function documentFlushPlan(input: {
  readonly stale: boolean;
  readonly sameTail: boolean;
  readonly coveredEdit: boolean;
  readonly mode?: "edit" | "append";
  readonly edits: boolean;
  readonly tail: boolean;
}) {
  return DOCUMENT_FLUSH_PLANS[document_flush_plan(
    input.stale, input.coveredEdit, input.mode === "edit", input.mode === "append", input.edits, input.tail, input.sameTail,
  )] ?? "reject";
}
