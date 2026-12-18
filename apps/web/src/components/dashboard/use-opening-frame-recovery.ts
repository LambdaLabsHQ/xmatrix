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

export type OpeningRecoveryTracker = {
  readonly visit: string;
  readonly attempted: ReadonlySet<string>;
  readonly finished: ReadonlySet<string>;
};

export function openingRecoverySlot(visit: string, target: Repair | null): string | null {
  return target ? `${visit}:${target}` : null;
}

export function resetRecoveryTrackerForVisit(
  tracker: OpeningRecoveryTracker,
  visit: string,
): OpeningRecoveryTracker {
  return tracker.visit === visit
    ? tracker
    : { visit, attempted: new Set<string>(), finished: new Set<string>() };
}

export function markRecoverySlotStarted(
  tracker: OpeningRecoveryTracker,
  visit: string,
  slot: string,
): OpeningRecoveryTracker {
  const base = resetRecoveryTrackerForVisit(tracker, visit);
  const attempted = new Set(base.attempted);
  attempted.add(slot);
  const finished = new Set(base.finished);
  finished.delete(slot);
  return { visit, attempted, finished };
}

export function markRecoverySlotFinished(
  tracker: OpeningRecoveryTracker,
  visit: string,
  slot: string,
): OpeningRecoveryTracker {
  if (tracker.visit !== visit) return tracker;
  if (tracker.finished.has(slot)) return tracker;
  const finished = new Set(tracker.finished);
  finished.add(slot);
  return { ...tracker, finished };
}

/** One automatic recovery per `(visit, target)` slot so `history` and `edits`
 * each get one automatic pass without crowding each other out or starting a loop. */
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
  const slot = openingRecoverySlot(visit, target);
  const trackerRef = useRef<OpeningRecoveryTracker>({
    visit: "",
    attempted: new Set<string>(),
    finished: new Set<string>(),
  });
  trackerRef.current = resetRecoveryTrackerForVisit(trackerRef.current, visit);
  const [, setVersion] = useState(0);
  const alreadyAttempted = Boolean(slot && trackerRef.current.attempted.has(slot));
  const slotFinished = Boolean(slot && trackerRef.current.finished.has(slot));
  const run = useCallback(() => {
    if (!repair || !slot) return;
    trackerRef.current = markRecoverySlotStarted(trackerRef.current, visit, slot);
    setVersion((n) => n + 1);
    const done = () => {
      const next = markRecoverySlotFinished(trackerRef.current, visit, slot);
      if (next !== trackerRef.current) {
        trackerRef.current = next;
        setVersion((n) => n + 1);
      }
    };
    void repair().then(done, done);
  }, [repair, slot, visit]);
  useEffect(() => {
    if (repair && slot && !failed && !alreadyAttempted) run();
  }, [alreadyAttempted, failed, repair, run, slot]);
  return repair && slot && (failed || slotFinished) ? run : null;
}
