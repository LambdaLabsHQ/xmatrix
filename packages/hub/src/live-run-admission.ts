import {
  formatLiveRunAdmissionMismatch as mbtFormatLiveRunAdmissionMismatch,
  isRecoverableLaunchFailure as mbtIsRecoverableLaunchFailure,
  liveRunAdmissionMismatches as mbtLiveRunAdmissionMismatches,
  type MbtLiveRunFieldEntry,
} from "#mbt/runtime_policies";
import { plainRecord } from "@xmatrix/protocol";
/**
 * One admission gate for "is this proof still the live Authority Run?".
 */

export type LiveRunAdmissionField =
  | "agentId"
  | "channelId"
  | "executionKey"
  | "machineId"
  | "hostId"
  | "instanceId"
  | "status";

/** Identity a spawn command must keep proving until OS launch succeeds. */
export const LIVE_RUN_LAUNCH_FIELDS = [
  "agentId",
  "channelId",
  "executionKey",
  "status",
] as const satisfies readonly LiveRunAdmissionField[];

/** JWT / Agent HTTP revalidation also binds the exact machine route. */
export const LIVE_RUN_ROUTED_FIELDS = [
  ...LIVE_RUN_LAUNCH_FIELDS,
  "machineId",
] as const satisfies readonly LiveRunAdmissionField[];

/** Routed identity plus optional instance binding when the proof names one. */
export const LIVE_RUN_PRINCIPAL_FIELDS = [
  ...LIVE_RUN_ROUTED_FIELDS,
  "instanceId",
] as const satisfies readonly LiveRunAdmissionField[];

export type LiveRunSnapshot = {
  agentId: unknown;
  channelId: unknown;
  executionKey: unknown;
  status: unknown;
  machineId?: unknown;
  hostId?: unknown;
  instanceId?: unknown;
};

export type LiveRunProof = {
  agentId?: unknown;
  channelId?: unknown;
  executionKey?: unknown;
  machineId?: unknown;
  hostId?: unknown;
  instanceId?: unknown;
};

export const AGENT_RUN_TOKEN_CONTEXT_MISMATCH =
  "Agent run token context does not match the live Authority run";

function toFieldEntries(
  snapshot: LiveRunSnapshot,
  proof: LiveRunProof,
  fields: readonly LiveRunAdmissionField[],
): MbtLiveRunFieldEntry[] {
  return fields.map((field) => {
    if (field === "status") {
      return {
        field,
        snapshotPresent: snapshot.status !== undefined && snapshot.status !== null,
        proofPresent: false,
        equal: false,
        statusValue: String(snapshot.status ?? ""),
      };
    }
    return {
      field,
      snapshotPresent: snapshot[field] !== undefined,
      proofPresent: proof[field] !== undefined,
      equal: snapshot[field] === proof[field],
      statusValue: "",
    };
  });
}

/** Snapshot a `get-run` / productGatewayRun payload. */
export function snapshotLiveRunFromProductGateway(run: Record<string, unknown>): LiveRunSnapshot {
  const metadata = plainRecord(run.metadata) ?? {};
  const instanceId = run.instanceId;
  return {
    agentId: instanceId,
    channelId: run.channelId,
    executionKey: metadata.executionKey,
    status: run.status,
    machineId: metadata.machineId,
    hostId: metadata.hostId,
    instanceId,
  };
}

export function liveRunAdmissionMismatches(
  snapshot: LiveRunSnapshot,
  proof: LiveRunProof,
  fields: readonly LiveRunAdmissionField[],
): string[] {
  return mbtLiveRunAdmissionMismatches(toFieldEntries(snapshot, proof, fields));
}

export function liveRunIsAdmitted(
  snapshot: LiveRunSnapshot,
  proof: LiveRunProof,
  fields: readonly LiveRunAdmissionField[],
): boolean {
  return liveRunAdmissionMismatches(snapshot, proof, fields).length === 0;
}

export function formatLiveRunAdmissionMismatch(
  prefix: string,
  snapshot: LiveRunSnapshot,
  proof: LiveRunProof,
  fields: readonly LiveRunAdmissionField[],
): string | undefined {
  return mbtFormatLiveRunAdmissionMismatch(prefix, toFieldEntries(snapshot, proof, fields));
}

export function isRecoverableLaunchFailure(detail: unknown): boolean {
  return mbtIsRecoverableLaunchFailure(String(detail ?? ""));
}

export function agentRunTokenContextMismatch(input: {
  run: Record<string, unknown>;
  body: {
    executionKey?: string;
    agentId?: string;
    channelId?: string;
  };
}): string | undefined {
  return formatLiveRunAdmissionMismatch(
    AGENT_RUN_TOKEN_CONTEXT_MISMATCH,
    snapshotLiveRunFromProductGateway(input.run),
    {
      agentId: input.body.agentId,
      channelId: input.body.channelId,
      executionKey: input.body.executionKey,
    },
    LIVE_RUN_LAUNCH_FIELDS,
  );
}
