import * as mbt from "#mbt";
import type * as MoonBit from "../generated/moonbit.d.ts";

/** Independent history watermarks. An append need not change the revision. */
export type ChannelFrameVersion = Readonly<{
  headSequence: number | null;
  contentRevision: number | null;
}>;

/** One visible dependency. Compare revisions within the owning domain:
 * edits against the snapshot they describe, references against their Page.
 * Covered also requires the correct scope and every requested ID. An
 * authoritative empty answer is covered, a missing answer is not. */
export type ChannelFrameDependency = Readonly<{
  requiredRevision: number | null;
  revision: number | null;
  covered: boolean;
}>;

export type ChannelFrameInput = Readonly<{
  required: ChannelFrameVersion;
  history: ChannelFrameVersion | null;
  dependencies: readonly ChannelFrameDependency[];
  /** Includes the visit identity, even when revisiting the same channel. */
  sameOpening: boolean;
  /** The measured window covers the viewport or hit its bounded fill limit. */
  viewportReady: boolean;
  layoutPending: boolean;
  /** Scoped to the current visit. Subsequent live changes use normal updates. */
  alreadyRevealed: boolean;
}>;

const frameActions = ["wait", "refresh", "publish", "keep"] as const;
export type ChannelFrameDecision = (typeof frameActions)[number];

// A null requirement means no lower bound is known. Never coerce malformed
// values into that case, or truncate sequence numbers to 32 bits.
function version(value: number | null): MoonBit.Int64 {
  if (value === null) return -1n as MoonBit.Int64;
  return (Number.isSafeInteger(value) && value >= 0 ? BigInt(value) : -2n) as MoonBit.Int64;
}

/** Only "publish" permits the first visible frame. "refresh" rejects stale
 * evidence, "wait" defers to pending work, and "keep" leaves a revealed visit
 * alone. Data fetching, cancellation and rendering stay with the caller. */
export function decideChannelFrame(input: ChannelFrameInput): ChannelFrameDecision {
  let evidence = 0;
  for (const dependency of input.dependencies) {
    evidence = mbt.channel_frame_dependency_step(
      evidence, dependency.covered, version(dependency.requiredRevision), version(dependency.revision),
    );
  }
  const { history, required } = input;
  const decision = mbt.decide_channel_frame(
    version(required.headSequence), version(required.contentRevision),
    history !== null,
    version(history === null ? null : history.headSequence),
    version(history === null ? null : history.contentRevision),
    evidence, input.sameOpening, input.viewportReady, input.layoutPending, input.alreadyRevealed,
  );
  return frameActions[decision] ?? "wait";
}
