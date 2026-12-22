import { parseLaunchParameterEvidenceJson } from "#mbt/authority_mentions";
import type { MachineNetworkObservation } from "./machine-network.js";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";

/** One Jev answer: the exact input it read and the distribution it returned. */
export interface LaunchDecisionStage { inputDigest: string; selected: string; probabilities: Record<string, number> }

/** Jev's reading of how well one harness suits the work: a score from 0
 * (unsuitable) to 3 (asked for), and its distribution over those levels. */
export interface LaunchHarnessFit { score: number; probabilities: Record<string, number> }

/** One environment as the joint selection weighed it. `fit` and `headroom`
 * are on 0..1 (headroom below 0 when overloaded, absent when unmeasured);
 * `quotaPace` is its account's spend rate against the provider's pace, 1 on
 * pace (absent from decisions made before it was weighed). */
export interface LaunchPlacementCandidate {
  harness: string; machineId: string; machineName?: string;
  fit: number; headroom?: number; quotaPace?: number; frontier: boolean; utility: number;
  network?: MachineNetworkObservation;
  networkQuality?: number;
  /** Its machine's measured median time to start this harness, and the
   * fastest machine offering the harness over it (0..1). Absent without enough launches. */
  startupLatencyMs?: number;
  startupQuality?: number;
  /** Decisions made before startup was weighed compared harnesses instead, on
   * the median time to a first reply. Read from those records only. */
  responseLatencyMs?: number;
  responseQuality?: number;
  /** Whether the Space had described the harness when its fit was read; false
   * means it was judged without one. Absent from decisions made before it was recorded. */
  described?: boolean;
  /** When it last failed to start within the breaker window: it was ranked
   * after every environment that had not. */
  startupFailedAt?: string;
  /** When it last ended a summon without a reply, its latest summons
   * all having gone that way: it was ranked after every environment that had not. */
  unansweredAt?: string;
  /** When its machine last left a command the Hub sent it unanswered, having
   * answered none since: every environment on it was ranked after the rest. */
  machineUnansweredAt?: string;
  /** When an earlier attempt at this same Norn request broke off on this
   * environment: it was ranked after every environment that had not failed it. */
  priorAttemptFailedAt?: string;
}

/** Public decision evidence contains opaque workspace handles, never private directory catalogs. */
export interface LaunchParameterEvidence {
  rubricVersion: string;
  evaluatedAt: string;
  inputDigest: string;
  /** Which harness Jev read as suited to the work, keyed by harness. The
   * machine is then chosen by measured headroom, not by Jev. */
  harness?: LaunchDecisionStage;
  /** From `registration-parameters-v10`: each harness's fit, asked one
   * harness per question, keyed by harness. */
  fit?: { inputDigest: string; scores: Record<string, LaunchHarnessFit> };
  /** From `registration-parameters-v10`: the best-ranked environments of the
   * joint choice over fit and headroom, the selected one first. */
  placement?: { profile: "balanced"; ranking: LaunchPlacementCandidate[] };
  /** Before `registration-parameters-v6`: Jev's choice among whole environments. */
  environment?: LaunchDecisionStage;
  /** How the launch mention was read as a request: Jev's answer, or the author's own summon. */
  intent?: { source: "jev"; selected: "summon"; probabilities: Record<string, number> } | { source: "author" }
    /** Jev read it as a request while the author typed, and the author sent it. */
    | { source: "draft" };
  /** `repo` names the chosen repository; a directory is never named. */
  selections: { model?: string; effort?: string; workspaceKind: "repo" | "local-path" | "managed"; repo?: string };
  /** `placement` is a `registration-parameters-v7` choice about the work.
   * `registration-parameters-v8` does not ask it: a laptop is the machine's own
   * reported form, not a Jev option. Older records may still carry the choice.
   * `registration-parameters-v9` omits modelEffort and selections.model when
   * no models are declared, leaving the runtime's default model untouched;
   * selections.effort is then the effort the author asked for on that model.
   * From `registration-parameters-v11`, a choice with one option is `only`: that
   * option is its answer, and Jev is not asked it; when every choice is, Jev
   * is not called at all. */
  choices: Array<{ key: "modelEffort" | "workspace" | "placement";
    selected: string; probabilities: Record<string, number>; only?: true }>;
}

/** Every recorded decision must be present and internally consistent to be displayed. */
export function parseLaunchParameterEvidence(value: unknown): LaunchParameterEvidence | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const encoded = encodeMbtSentinelJson(value);
  if (!encoded) return undefined;
  const parsed = parseLaunchParameterEvidenceJson(encoded);
  return parsed === undefined
    ? undefined
    : unshieldLoneSurrogatesInValue(JSON.parse(parsed) as LaunchParameterEvidence);
}
