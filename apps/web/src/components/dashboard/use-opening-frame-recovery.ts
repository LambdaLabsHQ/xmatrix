import { useCallback, useEffect, useRef, useState } from "react";
import type { ChannelFrameDecision, ChannelFrameDependency } from "@xmatrix/core-mbt";

type Repair = "edits" | "history";

export function openingFrameRepair(
  decision: ChannelFrameDecision,
  dependency: ChannelFrameDependency,
  failed: boolean,
): Repair | null {
  if (decision === "publish" || decision === "keep") return null;
  if (failed) return "edits";
  if (decision !== "refresh") return null;
  const { requiredRevision, revision, covered } = dependency;
  // Re-read only the lagging side. A newer card cannot be rendered over
  // older prose, and asking for the same cards again cannot fix the prose.
  return covered && requiredRevision !== null && (revision === null || revision < requiredRevision)
    ? "edits"
    : "history";
}

/** One automatic recovery per opening, regardless of render count. A late
 * completion can neither unblock another visit nor start a retry loop. */
export function useOpeningFrameRecovery(input: {
  visit: string;
  active: boolean;
  decision: ChannelFrameDecision;
  dependency: ChannelFrameDependency;
  failed: boolean;
  refetchEdits: () => Promise<unknown>;
  refreshHistory?: () => Promise<void>;
}) {
  const { visit, active, decision, dependency, failed, refetchEdits, refreshHistory } = input;
  const target = active ? openingFrameRepair(decision, dependency, failed) : null;
  const repair = target === "edits" ? refetchEdits : target === "history" ? refreshHistory : null;
  const attempted = useRef<string | null>(null);
  const [finished, setFinished] = useState<string | null>(null);
  const run = useCallback(() => {
    if (!repair) return;
    attempted.current = visit;
    setFinished(null);
    const done = () => { if (attempted.current === visit) setFinished(visit); };
    void repair().then(done, done);
  }, [repair, visit]);
  useEffect(() => {
    if (repair && !failed && attempted.current !== visit) run();
  }, [failed, repair, run, visit]);
  return repair && (failed || finished === visit) ? run : null;
}
