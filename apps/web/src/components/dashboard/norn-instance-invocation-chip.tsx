"use client";

import { isTerminalRunStatus, type NornRequestView, type SerializedAgentMessageExecution,
  type SerializedAgentInvocationRejection, type SerializedAgentMessageTarget } from "@xmatrix/protocol";
import { useNow } from "./agent-work-intent";
import { InvocationChip, MentionInvocationRejectionChip } from "./mention-invocation-chip";
import { addressedAgentFace, instanceCallView, invocationChipStatus, type InvocationView } from "./mention-invocation-state";
import { useNornRequest } from "./page-reference-chip";

export type NornInstanceDelivery = {
  address: string;
  ref: string;
  messageId: string;
  target?: SerializedAgentMessageTarget;
};

const STATUS_FRESH_MS = 90_000;

function deliveryView(name: string, now: number, target: SerializedAgentMessageTarget | undefined,
  execution: SerializedAgentMessageExecution | undefined, request: NornRequestView | undefined): InvocationView {
  const steps: InvocationView["steps"] = [
    { label: "Request published", state: "done", at: target?.createdAt },
    { label: "Target resolved", state: target?.resolution === "resolved" ? "done" : "unknown" },
    { label: "Execution recorded", state: execution ? "done" : "unknown", at: execution?.startedAt },
  ];
  const status = (label: InvocationView["label"], detail: string, terminal = true) =>
    ({ ...invocationChipStatus(label, detail), terminal, steps });

  switch (request?.state) {
    case "no_reply": return status("Failed", "The request closed without a reply.");
    case "broke": return status("Failed", request.reply ?? "The Agent could not complete the request.");
    case "refused": return status("Denied", request.reply ?? "The Agent declined the request.");
    case "cancelled":
    case "revoked": return status("Cancelled", "The request was withdrawn.");
    case "answered": return status("Replied", "The Agent answered the request.");
    case "open":
    case undefined:
      break;
  }
  if (execution) {
    const running = execution.state === "accepted" || execution.state === "running";
    if (execution.state === "unknown" || (running && now - Date.parse(execution.observedAt) >= STATUS_FRESH_MS)) {
      return status("Unconfirmed", "There is no recent execution evidence for this request.", false);
    }
    return instanceCallView({ name, now, sent: true, busy: false, execution, failure: null });
  }
  if (target?.resolution === "unavailable") {
    return status("Unconfirmed", "The addressed Instance could not be resolved when the request was published.", false);
  }
  if (isTerminalRunStatus(target?.runStatus)) {
    return status("Unconfirmed", "The original Run has ended. No execution was recorded for this request.", false);
  }
  if (target && now - Date.parse(target.createdAt) < STATUS_FRESH_MS) {
    return status("Saved", "The request was published and is waiting for execution evidence.", false);
  }
  return status("Unconfirmed", "No execution was recorded for this request.", false);
}

export function NornInstanceInvocationChip({ delivery, executions, rejection }: {
  delivery: NornInstanceDelivery;
  executions?: readonly SerializedAgentMessageExecution[];
  rejection?: SerializedAgentInvocationRejection;
}) {
  const { address, messageId, ref, target } = delivery;
  const { found } = useNornRequest(ref);
  // The same request may be handed on. Only its current delivery owns the ledger outcome.
  const request = found?.deliveryMessageId === messageId ? found : undefined;
  const execution = target?.instanceId ? executions?.filter(entry => entry.instanceId === target.instanceId
    && entry.sourceBodyHash === target.sourceBodyHash
    && (entry.sourceInputVersion ?? entry.sourceEntityVersion) === (target.sourceInputVersion ?? target.sourceEntityVersion))
    .sort((left, right) => right.startedAt.localeCompare(left.startedAt))[0] : undefined;
  const working = execution?.state === "accepted" || execution?.state === "running";
  const pending = request === undefined || request.state === "open";
  const now = useNow(working ? 1_000 : 15_000, pending && (working || Boolean(target?.resolution === "resolved"
    && !isTerminalRunStatus(target.runStatus))));
  if (!execution && rejection && (pending || request?.state === "no_reply" || request?.state === "broke")) {
    return <MentionInvocationRejectionChip rejection={rejection} labelContent={address} />;
  }
  const name = address.slice(1);
  const view = deliveryView(name, now, target, execution, request);
  return <InvocationChip label={name} name={name} labelContent={address} sourceAddress={address}
    face={addressedAgentFace({ name, address })} subtitle="Program request" view={view} />;
}
