import { createSignedJsonReceiver } from "./delivery-proof";
import { connectorEvent, excerpt, oneLine, record, sourceToken, text } from "./event-format";

/*
 * Cloudflare Notifications webhook deliveries
 * (https://developers.cloudflare.com/notifications/reference/webhook-payload-schema/).
 * `cf-webhook-auth` echoes the destination secret the Hub registered. The
 * source is the notification's alert type; the feature is whether the alert
 * fired or resolved, so a Channel or program can follow either edge. The
 * destination's test message carries neither and reaches `*` subscriptions only.
 * An alert from an account other than the connection's default carries the
 * account in its source, so each account's subscriptions stay apart.
 */

export const CLOUDFLARE_ACCOUNT_ID = /^[a-f0-9]{32}$/u;
const DATA_FIELDS = 6;

/**
 * The source a delivery from `account` routes to: the bare alert type for the
 * default account (Account ID), `<account id>/<alert type>` for any other. A
 * connection with no default account and no logins predates several accounts
 * and keeps bare types. Subscribing refuses a source this never produces.
 */
export function cloudflareSource(credentials: Readonly<Record<string, string>>, account: string, alertType: string): string {
  const fallback = credentials.accountId?.trim().toLowerCase();
  const qualified = CLOUDFLARE_ACCOUNT_ID.test(account) && (fallback ? account !== fallback : Boolean(credentials.logins));
  return qualified ? `${account}/${alertType}` : alertType;
}

/* A few scalar fields of the alert's `data` (worker, zone, threshold), never nested payloads. */
function dataSummary(data: unknown): string | undefined {
  const fields = Object.entries(record(data))
    .filter(([key, value]) => /^[A-Za-z0-9_.-]{1,40}$/u.test(key) && text(value))
    .slice(0, DATA_FIELDS)
    .map(([key, value]) => `${key}: ${oneLine(text(value), 120)}`);
  return fields.length ? fields.join(" · ") : undefined;
}

export const receiveCloudflareDelivery = createSignedJsonReceiver({
  name: "Cloudflare", secretField: "webhookSecret", proof: { header: "cf-webhook-auth", token: true },
}, (delivery, payload) => {
  const alertType = sourceToken(payload.alert_type);
  const resolved = text(payload.alert_event) === "ALERT_STATE_EVENT_END";
  const name = text(payload.name) || text(payload.policy_name) || alertType || "Cloudflare notification";
  const correlation = text(payload.alert_correlation_id);
  const account = text(payload.account_id);
  const occurrence = correlation
    ? `${correlation}:${resolved ? "end" : "start"}`
    : `${alertType || "test"}:${text(payload.ts)}:${text(payload.policy_id)}`;
  return { ok: true, events: [connectorEvent({
    eventId: `cloudflare:${occurrence}`.slice(0, 160),
    ...(correlation ? { factKey: `alert:${correlation}`, factRank: resolved ? 20 : 10 } : {}),
    sourceRef: `cloudflare:${alertType ? cloudflareSource(delivery.credentials, account, alertType) : "test"}`,
    feature: resolved ? "resolved" : "fired",
    summary: `${resolved ? "Resolved" : "Fired"}: ${name}`,
    provider: "Cloudflare", title: `${resolved ? "✅ Resolved" : "🔴 Fired"} · ${name}`,
    url: CLOUDFLARE_ACCOUNT_ID.test(account) ? `https://dash.cloudflare.com/${account}/notifications` : undefined,
    details: [dataSummary(payload.data), excerpt(payload.text, 1_000)],
  })] };
});
