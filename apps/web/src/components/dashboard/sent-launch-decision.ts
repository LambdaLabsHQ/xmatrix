/**
 * An in-flight composer Jev launch decision handed over to a sent message.
 *
 * Mirrors `sent-upload.ts`: pressing Send before Jev's pre-decision settles
 * never aborts the in-flight request or forces a redundant post-send Jev call
 * with a countdown window. The message shows immediately as pending with the
 * same `IntentInk` shimmer bar underneath, the already-in-flight decision
 * finishes in parallel with channel creation / uploads, and the message is
 * appended with the resolved launch summon (or `launch: false`) as soon as it
 * lands — zero artificial waiting.
 */
import type {
  AgentRegistrationSummary,
  SpaceLaunchPreviewResponse,
  SpaceLaunchTargetsResponse,
} from "@xmatrix/protocol";
import {
  reconcileComposerOverrides,
  type ComposerLaunchIntent,
  type ComposerLaunchOverrides,
} from "./composer-launch-preview";

export type SentLaunchDecisionOutcome = {
  preview: SpaceLaunchPreviewResponse | null;
  overrides: ComposerLaunchOverrides;
};

export type SentLaunchDecisionState = {
  status: "deciding" | "ready" | "declined" | "failed";
  preview: SpaceLaunchPreviewResponse | null;
  overrides: ComposerLaunchOverrides;
};

export interface SentLaunchDecision {
  readonly intent: ComposerLaunchIntent;
  readonly registrations: readonly AgentRegistrationSummary[];
  readonly targets: SpaceLaunchTargetsResponse | undefined;
  state(): SentLaunchDecisionState;
  subscribe(listener: () => void): () => void;
  /** Resolves when Jev finishes (or immediately if the user picks/declines). Never rejects. */
  result(): Promise<SentLaunchDecisionOutcome>;
  /** Pauses auto-commit while the user opens the picker menu on the pending message. */
  hold(): void;
  /** Releases a picker hold; if Jev already finished, commits immediately. */
  releaseHold(): void;
  /** Applies an author pick or decline ("Don't start") and settles immediately. */
  override(patch: Partial<ComposerLaunchOverrides>): void;
  /** Aborts the in-flight preview (for example if the pending message is discarded). */
  cancel(): void;
}

export function createSentLaunchDecision(input: {
  intent: ComposerLaunchIntent;
  registrations: readonly AgentRegistrationSummary[];
  targets: SpaceLaunchTargetsResponse | undefined;
  initialOverrides: ComposerLaunchOverrides;
  request: Promise<SpaceLaunchPreviewResponse | null>;
  abort: () => void;
}): SentLaunchDecision {
  const listeners = new Set<() => void>();
  let state: SentLaunchDecisionState = {
    status: "deciding",
    preview: null,
    overrides: { ...input.initialOverrides },
  };
  let held = false;
  let settled = false;
  let jevDone = false;
  let jevPreview: SpaceLaunchPreviewResponse | null = null;
  let resolveOutcome!: (outcome: SentLaunchDecisionOutcome) => void;

  const outcome = new Promise<SentLaunchDecisionOutcome>((resolve) => {
    resolveOutcome = resolve;
  });

  function emit(next: SentLaunchDecisionState) {
    state = next;
    for (const listener of listeners) listener();
  }

  function settle(status: SentLaunchDecisionState["status"], preview: SpaceLaunchPreviewResponse | null, overrides: ComposerLaunchOverrides) {
    if (settled) return;
    settled = true;
    emit({ status, preview, overrides });
    resolveOutcome({ preview, overrides });
  }

  function commitJev(preview: SpaceLaunchPreviewResponse | null) {
    const status: SentLaunchDecisionState["status"] =
      preview?.decision === "summon" ? "ready"
        : preview?.decision === "conversation" ? "declined"
          : "failed";
    settle(status, preview, state.overrides);
  }

  void input.request.then(
    (preview) => {
      if (settled) return;
      jevDone = true;
      jevPreview = preview;
      if (held) {
        emit({ ...state, preview });
        return;
      }
      commitJev(preview);
    },
    () => {
      if (settled) return;
      jevDone = true;
      jevPreview = null;
      if (held) return;
      settle("failed", null, state.overrides);
    },
  );

  return {
    intent: input.intent,
    registrations: input.registrations,
    targets: input.targets,
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    result: () => outcome,
    hold() {
      if (!settled) held = true;
    },
    releaseHold() {
      if (!held) return;
      held = false;
      if (!settled && jevDone) commitJev(jevPreview);
    },
    override(patch) {
      if (settled) return;
      const nextOverrides = reconcileComposerOverrides(state.overrides, patch, input.registrations);
      input.abort();
      held = false;
      settle(nextOverrides.disabled ? "declined" : "ready", jevPreview, nextOverrides);
    },
    cancel() {
      input.abort();
      held = false;
      settle("failed", null, state.overrides);
    },
  };
}
