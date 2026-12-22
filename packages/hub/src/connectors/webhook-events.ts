import { sha256Hex, utf8ByteLength } from "@xmatrix/protocol";
import { deliveryProven, type DeliveryProof } from "./delivery-proof";
import type { ConnectorDelivery, ConnectorDeliveryResult } from "./provider";
import { connectorEvent, fenced, okEvents, oneLine, record, safeUrl } from "./event-format";

const WEBHOOK_SIGNATURE: DeliveryProof = { header: "x-xmatrix-signature", prefix: "sha256=" };
const SOURCE_NAME = /^[a-z0-9][a-z0-9_.-]{0,63}$/u;
const TITLE_FIELDS = ["title", "summary", "subject", "message", "text", "event", "action", "status"];
const URL_FIELDS = ["url", "html_url", "link", "target_url", "web_url"];
const EVENT_ID_HEADERS = ["x-xmatrix-event-id", "idempotency-key", "x-request-id", "x-event-id", "x-delivery-id"];

function firstText(obj: Record<string, unknown>, fields: readonly string[]): string | undefined {
  for (const f of fields) {
    const v = obj[f];
    if (typeof v === "string" && v.trim()) return v;
    if (typeof v === "number" || typeof v === "boolean") return String(v);
  }
  return undefined;
}

export async function receiveWebhookDelivery(delivery: ConnectorDelivery): Promise<ConnectorDeliveryResult> {
  if (utf8ByteLength(delivery.rawBody) > 64 * 1024) return { ok: false, status: 400, error: "Webhook body is too large" };
  if (delivery.headers.get("x-xmatrix-signature")?.trim()) {
    const secret = delivery.credentials.signingSecret;
    if (!secret) return { ok: false, status: 401, error: "Webhook signing secret is not configured" };
    if (!await deliveryProven(WEBHOOK_SIGNATURE, delivery.headers, delivery.rawBody, secret)) {
      return { ok: false, status: 401, error: "Invalid webhook signature" };
    }
  }
  const sourceName = (delivery.url.searchParams.get("source") || "default").trim().toLowerCase();
  if (!SOURCE_NAME.test(sourceName)) return { ok: false, status: 400, error: "Invalid webhook source" };
  let parsed: unknown;
  try { parsed = delivery.rawBody.trim() ? JSON.parse(delivery.rawBody) : {}; }
  catch { return { ok: false, status: 400, error: "Webhook body must be JSON" }; }
  const obj = record(parsed);
  const title = oneLine(firstText(obj, TITLE_FIELDS) ?? `Delivery to ${sourceName}`, 200);
  const headerId = EVENT_ID_HEADERS.map(n => delivery.headers.get(n)?.trim()).find(Boolean);
  const eventId = headerId && /^[A-Za-z0-9._:-]{1,120}$/u.test(headerId)
    ? headerId : `sha256:${(await sha256Hex(`${sourceName}\0${delivery.rawBody}`)).slice(0, 40)}`;
  const pretty = JSON.stringify(parsed, null, 2) ?? "";
  const preview = pretty.length > 1_500 ? `${pretty.slice(0, 1_500)}\n…` : pretty;
  return okEvents(connectorEvent({
    eventId, sourceRef: `webhook:${sourceName}`, feature: "delivery",
    summary: `${sourceName}: ${title}`, provider: `Webhook · ${sourceName}`, title,
    url: safeUrl(firstText(obj, URL_FIELDS)), details: [fenced(preview, "json")],
  }));
}
