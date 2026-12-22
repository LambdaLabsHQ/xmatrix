import { parseConnectorActionCommand, type AppConnectorProviderManifest } from "@xmatrix/protocol";

export const SUBSCRIPTION_STATEMENT_LIMIT = 8;

export type ConnectorSubscriptionStatement =
  | { ok: true; action: "subscribe" | "unsubscribe"; source: string; sourceRef: string; features: string[] }
  | { ok: false; action: "subscribe" | "unsubscribe"; reason: string };

export function isConnectorSubscriptionCommand(providerId: string, body: string): boolean {
  const parsed = parseConnectorActionCommand(providerId, body);
  return parsed?.actionId === "subscribe" || parsed?.actionId === "unsubscribe";
}

export function parseConnectorSubscription(manifest: AppConnectorProviderManifest, line: string): ConnectorSubscriptionStatement | undefined {
  const parsed = parseConnectorActionCommand(manifest.id, line);
  if (!parsed || !manifest.events || (parsed.actionId !== "subscribe" && parsed.actionId !== "unsubscribe")) return undefined;
  const action = parsed.actionId, target = parsed.statement.target.trim().toLowerCase();
  const source = target === "*" ? manifest.events.singleSource ?? target : target;
  if (!source || (source !== "*" && !new RegExp(manifest.events.source.pattern, "u").test(source))) {
    return { ok: false, action, reason: `missing_or_invalid_${manifest.events.source.label.toLowerCase().replace(/\s+/gu, "_")}` };
  }
  const known = manifest.events.features.map(f => f.id);
  const named = parsed.statement.text.split(/[\s,]+/u).map(t => t.trim().toLowerCase()).filter(Boolean);
  const unknown = named.filter(t => t !== "all" && !known.includes(t));
  if (unknown.length) return { ok: false, action, reason: `unknown_features:${unknown.slice(0, 8).join(",")}` };
  const features = named.includes("all") ? known
    : named.length ? known.filter(f => named.includes(f))
      : action === "unsubscribe" ? known : manifest.events.defaultFeatures;
  return { ok: true, action, source, sourceRef: `${manifest.id}:${source}`, features };
}

export function connectorSubscriptionStatements(manifest: AppConnectorProviderManifest, body: string): string[] {
  const lines = body.split(/\r?\n/u).map(l => l.trim()).filter(Boolean);
  if (!lines[0] || !parseConnectorSubscription(manifest, lines[0])) return [];
  return lines.filter(l => parseConnectorSubscription(manifest, l) !== undefined).slice(0, SUBSCRIPTION_STATEMENT_LIMIT);
}

export function nextSubscriptionFeatures(
  manifest: AppConnectorProviderManifest, current: readonly string[],
  statement: Extract<ConnectorSubscriptionStatement, { ok: true }>,
): string[] {
  const set = new Set(current);
  for (const f of statement.features) {
    if (statement.action === "subscribe") set.add(f);
    else set.delete(f);
  }
  return (manifest.events?.features.map(f => f.id) ?? []).filter(f => set.has(f));
}
