import { sha256Hex } from "@xmatrix/protocol";
import { relayRuntimeLocationHint } from "../relay-authority-locator";
import { relayContentRepository } from "../relay-r2-upload-private-api";
import { retryRestrictedRecordStep, writeRestrictedRecord } from "../restricted-record-content";
import { ProviderRequestError } from "./http";
import type { Env } from "../types";

export const MAX_PRIVATE_CONNECTOR_RECORD_BYTES = 272 * 1024;

/** The Human owner is frozen from the authenticated Run, never Channel metadata. */
export async function writeConnectorPrivateResult(env: Env, input: {
  channelId: string; spaceId: string; ownerUserId: string; messageId: string; detail: string;
}): Promise<void> {
  if (!env.RELAY_PAYLOAD_BUCKET || !env.RELAY_SUMMON_DECISION_CLOCK) {
    throw new ProviderRequestError(503, "Private result storage is unavailable");
  }
  const id = env.RELAY_SUMMON_DECISION_CLOCK.idFromName(input.spaceId);
  const locationHint = relayRuntimeLocationHint(env.XMATRIX_RUNTIME_LOCATION_HINT);
  const clock = (locationHint
    ? env.RELAY_SUMMON_DECISION_CLOCK.get(id, { locationHint })
    : env.RELAY_SUMMON_DECISION_CLOCK.get(id)) as unknown as {
    arm(spaceId: string): Promise<void>;
  };
  try {
    await retryRestrictedRecordStep(() => clock.arm(input.spaceId));
    await writeRestrictedRecord({ content: relayContentRepository(env), bucket: env.RELAY_PAYLOAD_BUCKET,
      actorUserId: input.ownerUserId, channelId: input.channelId, refId: `connector-result:${input.messageId}`,
      ownerId: input.messageId, kind: "connector_result", payload: { version: 1, detail: input.detail },
      maximumBytes: MAX_PRIVATE_CONNECTOR_RECORD_BYTES });
    await retryRestrictedRecordStep(() => clock.arm(input.spaceId));
  } catch {
    // Neither stored values nor storage exceptions may become public failure details.
    throw new ProviderRequestError(503, "The private result could not be saved");
  }
}

async function decodeConnectorPrivateResult(
  bucket: NonNullable<Env["RELAY_PAYLOAD_BUCKET"]>,
  ref: Record<string, unknown>,
): Promise<string> {
  if (!Number.isSafeInteger(ref.encodedBytes) || Number(ref.encodedBytes) > MAX_PRIVATE_CONNECTOR_RECORD_BYTES) {
    throw new ProviderRequestError(502, "Private result is invalid");
  }
  const object = await bucket.get(String(ref.objectKey));
  if (!object || object.size !== ref.encodedBytes) throw new ProviderRequestError(503, "Private result is unavailable");
  const bytes = await object.arrayBuffer();
  if (await sha256Hex(new Uint8Array(bytes)) !== ref.checksum) throw new ProviderRequestError(502, "Private result verification failed");
  let record: unknown;
  try { record = JSON.parse(new TextDecoder().decode(bytes)); } catch { /* Fail without parser snippets. */ }
  if (!record || typeof record !== "object" || (record as { version?: unknown }).version !== 1 ||
      typeof (record as { detail?: unknown }).detail !== "string") throw new ProviderRequestError(502, "Private result is invalid");
  return (record as { detail: string }).detail;
}

/** A dedicated Human read, reauthorized after immutable bytes arrive from R2. */
export async function readConnectorPrivateResult(env: Env, input: {
  channelId: string; messageId: string; ownerUserId: string;
}): Promise<{ detail: string }> {
  if (!env.RELAY_PAYLOAD_BUCKET) throw new ProviderRequestError(503, "Private result storage is unavailable");
  const content = relayContentRepository(env);
  const read = () => content.connectorResultRef({ requestId: crypto.randomUUID(), channelId: input.channelId,
    messageId: input.messageId, principal: { kind: "user", id: input.ownerUserId } });
  const ref = await read();
  const detail = await decodeConnectorPrivateResult(env.RELAY_PAYLOAD_BUCKET, ref);
  await read();
  return { detail };
}

export interface PrivateConnectorResultsTimings {
  firstRefsWallMs: number;
  objectsWallMs: number;
  reauthRefsWallMs: number;
}

/** Batch Human read for a Channel window, with the same owner-only auth and post-R2 reauthorization. */
export async function readConnectorPrivateResults(
  env: Env,
  input: {
    channelId: string;
    messageIds: readonly string[];
    ownerUserId: string;
  },
  options?: {
    readonly timings?: PrivateConnectorResultsTimings;
    readonly content?: Pick<ReturnType<typeof relayContentRepository>, "connectorResultRefs">;
    readonly now?: () => number;
  },
): Promise<{ results: Record<string, string> }> {
  if (!env.RELAY_PAYLOAD_BUCKET) throw new ProviderRequestError(503, "Private result storage is unavailable");
  const bucket = env.RELAY_PAYLOAD_BUCKET;
  const content = options?.content ?? relayContentRepository(env);
  const timings = options?.timings;
  const now = options?.now ?? (() => performance.now());
  const readRefs = (ids: readonly string[]) => content.connectorResultRefs({
    requestId: crypto.randomUUID(), channelId: input.channelId, messageIds: ids,
    principal: { kind: "user", id: input.ownerUserId },
  });
  const firstRefsStartedAt = now();
  let refs: Record<string, Record<string, unknown>>;
  try {
    refs = await readRefs(input.messageIds);
  } finally {
    if (timings) timings.firstRefsWallMs = Math.max(0, now() - firstRefsStartedAt);
  }
  const entries = Object.entries(refs);
  if (entries.length === 0) return { results: {} };
  const objectsStartedAt = now();
  const decoded = await Promise.all(entries.map(async ([messageId, ref]) => {
    try {
      const detail = await decodeConnectorPrivateResult(bucket, ref);
      return [messageId, ref.checksum, detail] as const;
    } catch {
      return null;
    }
  }));
  if (timings) timings.objectsWallMs = Math.max(0, now() - objectsStartedAt);
  const valid = decoded.filter((item): item is readonly [string, unknown, string] => item !== null);
  if (valid.length === 0) return { results: {} };
  const reauthStartedAt = now();
  let confirmed: Record<string, Record<string, unknown>>;
  try {
    confirmed = await readRefs(valid.map(([messageId]) => messageId));
  } finally {
    if (timings) timings.reauthRefsWallMs = Math.max(0, now() - reauthStartedAt);
  }
  const results: Record<string, string> = {};
  for (const [messageId, checksum, detail] of valid) {
    if (confirmed[messageId] && confirmed[messageId].checksum === checksum) {
      results[messageId] = detail;
    }
  }
  return { results };
}
