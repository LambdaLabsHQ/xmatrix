import { sha256Hex } from "@xmatrix/protocol";
import { getLocatedDurableObjectStub } from "../relay-authority-locator";
import { relayContentRepository } from "../relay-r2-upload-private-api";
import { retryRestrictedRecordStep, writeRestrictedRecord } from "../restricted-record-content";
import { ProviderRequestError } from "./http";
import type { Env } from "../types";

export const MAX_PRIVATE_CONNECTOR_RECORD_BYTES = 272 * 1024;

export async function writeConnectorPrivateResult(env: Env, input: {
  channelId: string; spaceId: string; ownerUserId: string; messageId: string; detail: string;
}): Promise<void> {
  if (!env.RELAY_PAYLOAD_BUCKET || !env.RELAY_SUMMON_DECISION_CLOCK) {
    throw new ProviderRequestError(503, "Private result storage is unavailable");
  }
  const clock = getLocatedDurableObjectStub(env.RELAY_SUMMON_DECISION_CLOCK, input.spaceId, env) as unknown as { arm(spaceId: string): Promise<void> };
  try {
    await retryRestrictedRecordStep(() => clock.arm(input.spaceId));
    await writeRestrictedRecord({
      content: relayContentRepository(env), bucket: env.RELAY_PAYLOAD_BUCKET,
      actorUserId: input.ownerUserId, channelId: input.channelId, refId: `connector-result:${input.messageId}`,
      ownerId: input.messageId, kind: "connector_result", payload: { version: 1, detail: input.detail },
      maximumBytes: MAX_PRIVATE_CONNECTOR_RECORD_BYTES,
    });
    await retryRestrictedRecordStep(() => clock.arm(input.spaceId));
  } catch {
    throw new ProviderRequestError(503, "The private result could not be saved");
  }
}

async function decodeConnectorPrivateResult(bucket: NonNullable<Env["RELAY_PAYLOAD_BUCKET"]>, ref: Record<string, unknown>): Promise<string> {
  if (!Number.isSafeInteger(ref.encodedBytes) || Number(ref.encodedBytes) > MAX_PRIVATE_CONNECTOR_RECORD_BYTES) {
    throw new ProviderRequestError(502, "Private result is invalid");
  }
  const object = await bucket.get(String(ref.objectKey));
  if (!object || object.size !== ref.encodedBytes) throw new ProviderRequestError(503, "Private result is unavailable");
  const bytes = await object.arrayBuffer();
  if (await sha256Hex(new Uint8Array(bytes)) !== ref.checksum) throw new ProviderRequestError(502, "Private result verification failed");
  let rec: unknown;
  try { rec = JSON.parse(new TextDecoder().decode(bytes)); } catch { /* invalid JSON */ }
  if (!rec || typeof rec !== "object" || (rec as { version?: unknown }).version !== 1 || typeof (rec as { detail?: unknown }).detail !== "string") {
    throw new ProviderRequestError(502, "Private result is invalid");
  }
  return (rec as { detail: string }).detail;
}

export async function readConnectorPrivateResult(env: Env, input: {
  channelId: string; messageId: string; ownerUserId: string;
}): Promise<{ detail: string }> {
  if (!env.RELAY_PAYLOAD_BUCKET) throw new ProviderRequestError(503, "Private result storage is unavailable");
  const content = relayContentRepository(env);
  const read = () => content.connectorResultRef({
    requestId: crypto.randomUUID(), channelId: input.channelId, messageId: input.messageId, principal: { kind: "user", id: input.ownerUserId },
  });
  const detail = await decodeConnectorPrivateResult(env.RELAY_PAYLOAD_BUCKET, await read());
  await read();
  return { detail };
}

export interface PrivateConnectorResultsTimings { firstRefsWallMs: number; objectsWallMs: number; reauthRefsWallMs: number }

export async function readConnectorPrivateResults(
  env: Env,
  input: { channelId: string; messageIds: readonly string[]; ownerUserId: string },
  options?: {
    readonly timings?: PrivateConnectorResultsTimings;
    readonly content?: Pick<ReturnType<typeof relayContentRepository>, "connectorResultRefs">;
    readonly now?: () => number;
  },
): Promise<{ results: Record<string, string> }> {
  if (!env.RELAY_PAYLOAD_BUCKET) throw new ProviderRequestError(503, "Private result storage is unavailable");
  const bucket = env.RELAY_PAYLOAD_BUCKET, content = options?.content ?? relayContentRepository(env);
  const timings = options?.timings, now = options?.now ?? (() => performance.now());
  const timed = async <T>(field: keyof PrivateConnectorResultsTimings, run: () => Promise<T>): Promise<T> => {
    const start = now();
    try { return await run(); } finally { if (timings) timings[field] = Math.max(0, now() - start); }
  };
  const readRefs = (ids: readonly string[]) => content.connectorResultRefs({
    requestId: crypto.randomUUID(), channelId: input.channelId, messageIds: ids, principal: { kind: "user", id: input.ownerUserId },
  });
  const entries = Object.entries(await timed("firstRefsWallMs", () => readRefs(input.messageIds)));
  if (!entries.length) return { results: {} };
  const decoded = await timed("objectsWallMs", () => Promise.all(entries.map(async ([messageId, ref]) => {
    try { return [messageId, ref.checksum, await decodeConnectorPrivateResult(bucket, ref)] as const; }
    catch { return null; }
  })));
  const valid = decoded.filter((item): item is readonly [string, unknown, string] => item !== null);
  if (!valid.length) return { results: {} };
  const confirmed = await timed("reauthRefsWallMs", () => readRefs(valid.map(([messageId]) => messageId)));
  const results: Record<string, string> = {};
  for (const [messageId, checksum, detail] of valid) {
    if (confirmed[messageId]?.checksum === checksum) results[messageId] = detail;
  }
  return { results };
}
