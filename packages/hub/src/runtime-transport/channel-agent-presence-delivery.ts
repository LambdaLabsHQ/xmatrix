import {
  isPlainRecord,
  parseInstanceActivity,
  parseInstanceRecord,
  utf8ByteLength,
  type InstanceActivity,
  type InstanceRecord,
  type SerializedAgent,
  type SerializedChannel,
} from "@xmatrix/protocol";
import type { HumanServerMessage } from "@xmatrix/protocol/connections/human";
import { readBoundedRequestBody } from "../request-body";
import { omitUndefined, trimNonEmpty } from "./relay-socket-port-shared";

export const RELAY_RUNTIME_CHANNEL_AGENT_PRESENCE_PATH = "/internal/product/channel-agent-presence";
const MAX_PRESENCE_RECIPIENTS = 1_000;
const MAX_PRESENCE_BODY_BYTES = 256_000;

export interface ChannelAgentPresenceRecipient {
  userId: string;
  digest: boolean;
  card: boolean;
  channel: boolean;
  immediate: Array<"lifecycle" | "observable">;
}

export interface ChannelAgentPresenceDelivery {
  channelId: string;
  reason: "connect" | "update" | "disconnect";
  card?: SerializedAgent;
  channel?: SerializedChannel;
  lifecycle?: HumanServerMessage;
  observable?: HumanServerMessage;
  records?: InstanceRecord[];
  activities?: InstanceActivity[];
  recipients: ChannelAgentPresenceRecipient[];
}

export function channelAgentPresenceDeliveryBody(delivery: ChannelAgentPresenceDelivery): string | undefined {
  const recipients = delivery.recipients.slice(0, MAX_PRESENCE_RECIPIENTS);
  if (recipients.length === 0) return undefined;
  const payload: ChannelAgentPresenceDelivery = omitUndefined({
    channelId: delivery.channelId,
    reason: delivery.reason,
    card: delivery.card,
    channel: delivery.channel,
    lifecycle: delivery.lifecycle,
    observable: delivery.observable,
    records: delivery.records?.length ? delivery.records : undefined,
    activities: delivery.activities?.length ? delivery.activities : undefined,
    recipients,
  });
  let body = JSON.stringify(payload);
  if (utf8ByteLength(body) > MAX_PRESENCE_BODY_BYTES && payload.channel) {
    const { channel: _channel, ...withoutChannel } = payload;
    body = JSON.stringify({
      ...withoutChannel,
      recipients: withoutChannel.recipients.map((recipient) => ({ ...recipient, channel: false })),
    });
  }
  return utf8ByteLength(body) <= MAX_PRESENCE_BODY_BYTES ? body : undefined;
}

export function channelInstanceRecordBatches(
  records: readonly InstanceRecord[],
  envelope: Pick<ChannelAgentPresenceDelivery, "channelId" | "reason" | "recipients">,
): InstanceRecord[][] {
  const budget = MAX_PRESENCE_BODY_BYTES - utf8ByteLength(JSON.stringify({ ...envelope, records: [] }));
  const batches: InstanceRecord[][] = [];
  let batch: InstanceRecord[] = [];
  let bytes = 0;
  for (const record of records) {
    const size = utf8ByteLength(JSON.stringify(record));
    if (size > budget) throw new RangeError("Instance record exceeds delivery budget");
    if (batch.length && bytes + size + 1 > budget) {
      batches.push(batch);
      batch = [];
      bytes = 0;
    }
    bytes += size + (batch.length ? 1 : 0);
    batch.push(record);
  }
  if (batch.length) batches.push(batch);
  return batches;
}

export async function readChannelAgentPresenceDelivery(request: Request): Promise<ChannelAgentPresenceDelivery | undefined> {
  const body = await readBoundedRequestBody(request, MAX_PRESENCE_BODY_BYTES);
  if (!body) return undefined;
  try { return parseChannelAgentPresenceDelivery(JSON.parse(new TextDecoder().decode(body))); }
  catch { return undefined; }
}

function optionalField<T>(raw: unknown, parse: (v: unknown) => T | undefined): { ok: true; value?: T } | { ok: false } {
  if (raw === undefined) return { ok: true };
  const value = parse(raw);
  return value !== undefined ? { ok: true, value } : { ok: false };
}

export function parseChannelAgentPresenceDelivery(value: unknown): ChannelAgentPresenceDelivery | undefined {
  if (!isPlainRecord(value)) return undefined;
  const channelId = trimNonEmpty(value.channelId, 180);
  const reason = value.reason === "connect" || value.reason === "update" || value.reason === "disconnect" ? value.reason : undefined;
  if (!channelId || !reason || !Array.isArray(value.recipients) ||
      value.recipients.length === 0 || value.recipients.length > MAX_PRESENCE_RECIPIENTS) return undefined;
  const card = optionalField(value.card, (v) => isPlainRecord(v) && trimNonEmpty(v.id) ? (v as unknown as SerializedAgent) : undefined);
  const channel = optionalField(value.channel, (v) => isPlainRecord(v) && v.id === channelId ? (v as unknown as SerializedChannel) : undefined);
  const lifecycle = optionalField(value.lifecycle, (v) =>
    isPlainRecord(v) && v.type === "agent_lifecycle" ? (v as unknown as HumanServerMessage) : undefined);
  const observable = optionalField(value.observable, (v) =>
    isPlainRecord(v) && v.type === "observable_event" ? (v as unknown as HumanServerMessage) : undefined);
  const records = optionalField(value.records, (v) => parsedList(v, parseInstanceRecord));
  const activities = optionalField(value.activities, (v) => parsedList(v, parseInstanceActivity));
  if (!card.ok || !channel.ok || !lifecycle.ok || !observable.ok || !records.ok || !activities.ok ||
      [...(records.value ?? []), ...(activities.value ?? [])].some((entry) => entry.channelId !== channelId)) {
    return undefined;
  }
  const recipients: ChannelAgentPresenceRecipient[] = [];
  for (const item of value.recipients) {
    const recipient = parseRecipient(item);
    if (!recipient) return undefined;
    recipients.push(recipient);
  }
  return omitUndefined<ChannelAgentPresenceDelivery>({
    channelId, reason,
    card: card.value, channel: channel.value, lifecycle: lifecycle.value, observable: observable.value,
    records: records.value, activities: activities.value,
    recipients,
  });
}

function parsedList<T>(value: unknown, parse: (entry: unknown) => T): T[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  try { return value.map(parse); } catch { return undefined; }
}

function parseRecipient(value: unknown): ChannelAgentPresenceRecipient | undefined {
  if (!isPlainRecord(value)) return undefined;
  const userId = trimNonEmpty(value.userId, 200);
  if (!userId || typeof value.digest !== "boolean" || typeof value.card !== "boolean" ||
      typeof value.channel !== "boolean" || !Array.isArray(value.immediate) || value.immediate.length > 2) return undefined;
  const immediate: Array<"lifecycle" | "observable"> = [];
  for (const flag of value.immediate) {
    if (flag !== "lifecycle" && flag !== "observable") return undefined;
    if (!immediate.includes(flag)) immediate.push(flag);
  }
  return { userId, digest: value.digest, card: value.card, channel: value.channel, immediate };
}
