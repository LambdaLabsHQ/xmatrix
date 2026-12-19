export type NornRequestResolutionStatus =
  | "answered"
  | "refused"
  | "broke"
  | "no_reply"
  | "cancelled"
  | "revoked"
  | "delegated"
  | "given_back";

export interface NornRequestResolution {
  status: NornRequestResolutionStatus;
  /** Clearly distinguishes Human vs AI vs System timeout/program settlement. */
  actorKind: "person" | "agent" | "system";
  actorLabel: string;
  actorId?: string;
  /** Canonical option values selected (single or multi-select). */
  selectedValues?: string[];
  /** Freeform text, custom "Other" text, or rationale summary. */
  text?: string;
  /** Who originally delegated this request before it was answered. */
  delegatedBy?: string;
  /** When status === "delegated", who now holds the request. */
  delegatedTo?: string;
  /** For Agent answers, the channel messageId carrying the full reply (proof term). */
  answerMessageId?: string;
  /** Timeout default applied when status === "no_reply". */
  otherwise?: string;
  /** True when a person revised an already-settled decision in place. */
  revised?: boolean;
  /** Previous answer text recorded when `revised === true`. */
  previousText?: string;
  /** Structured per-question answers for multi-question forms. */
  formAnswers?: Record<string, string[]>;
  at?: string;
}
