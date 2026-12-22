import { createSignedJsonReceiver } from "./delivery-proof";
import { connectorEvent, excerpt, okEvents, oneLine, record, sourceToken, text } from "./event-format";

export const CLOUDFLARE_ACCOUNT_ID = /^[a-f0-9]{32}$/u;

export function cloudflareSource(credentials: Readonly<Record<string, string>>, account: string, alertType: string): string {
  const fallback = credentials.accountId?.trim().toLowerCase();
  const qualified = CLOUDFLARE_ACCOUNT_ID.test(account) && (fallback ? account !== fallback : Boolean(credentials.logins));
  return qualified ? `${account}/${alertType}` : alertType;
}

function dataSummary(data: unknown): string | undefined {
  const fields = Object.entries(record(data))
    .filter(([k, v]) => /^[A-Za-z0-9_.-]{1,40}$/u.test(k) && text(v))
    .slice(0, 6)
    .map(([k, v]) => `${k}: ${oneLine(text(v), 120)}`);
  return fields.length ? fields.join(" · ") : undefined;
}

export const receiveCloudflareDelivery = createSignedJsonReceiver(
  { name: "Cloudflare", secretField: "webhookSecret", proof: { header: "cf-webhook-auth", token: true } },
  (delivery, payload) => {
    const alertType = sourceToken(payload.alert_type), resolved = text(payload.alert_event) === "ALERT_STATE_EVENT_END";
    const name = text(payload.name) || text(payload.policy_name) || alertType || "Cloudflare notification";
    const correlation = text(payload.alert_correlation_id), account = text(payload.account_id);
    const occurrence = correlation
      ? `${correlation}:${resolved ? "end" : "start"}`
      : `${alertType || "test"}:${text(payload.ts)}:${text(payload.policy_id)}`;
    return okEvents(connectorEvent({
      eventId: `cloudflare:${occurrence}`.slice(0, 160),
      ...(correlation ? { factKey: `alert:${correlation}`, factRank: resolved ? 20 : 10 } : {}),
      sourceRef: `cloudflare:${alertType ? cloudflareSource(delivery.credentials, account, alertType) : "test"}`,
      feature: resolved ? "resolved" : "fired",
      summary: `${resolved ? "Resolved" : "Fired"}: ${name}`,
      provider: "Cloudflare",
      title: `${resolved ? "✅ Resolved" : "🔴 Fired"} · ${name}`,
      url: CLOUDFLARE_ACCOUNT_ID.test(account) ? `https://dash.cloudflare.com/${account}/notifications` : undefined,
      details: [dataSummary(payload.data), excerpt(payload.text, 1_000)],
    }));
  },
);
