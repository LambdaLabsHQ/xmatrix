import {
  APP_CONNECTOR_PROVIDER_MANIFESTS,
  parseConnectorInvocation,
  parseConnectorReceipt,
  type ConnectorReceiptEntry,
} from "@xmatrix/protocol";
import type { TimelineItem } from "./workspace-shell-message-model";

const PROVIDER_NAMES = new Map<string, string>(
  APP_CONNECTOR_PROVIDER_MANIFESTS.map((manifest) => [manifest.id, manifest.name]),
);

const MAX_SHOWN_LABELS = 3;
const connectorCallsSummaryCache = new WeakMap<readonly TimelineItem[], ConnectorCallsSummary>();

export interface ConnectorCallsProviderSummary {
  readonly id: string;
  readonly name: string;
  readonly count: number;
}

export interface ConnectorCallsSummary {
  readonly total: number;
  readonly providers: readonly ConnectorCallsProviderSummary[];
  readonly actions: readonly string[];
  readonly completed: number;
  readonly failed: number;
  readonly blocked: number;
  readonly pending: number;
  readonly ignored: number;
  readonly unconfirmed: number;
  readonly privateCount: number;
  readonly statusKind: "alert" | "attention" | "settled" | "neutral";
  readonly statusLabel: string;
  readonly detailLabel: string;
}

function latestReceiptEntry(results: readonly TimelineItem[] | undefined): ConnectorReceiptEntry | undefined {
  if (!results?.length) return undefined;
  for (let i = results.length - 1; i >= 0; i -= 1) {
    const entries = parseConnectorReceipt(results[i]!.body);
    if (entries?.length) return entries[0];
  }
  return undefined;
}

function formatTruncatedList(values: readonly string[]): string {
  if (values.length <= MAX_SHOWN_LABELS) return values.join(", ");
  return `${values.slice(0, MAX_SHOWN_LABELS).join(", ")}, +${values.length - MAX_SHOWN_LABELS}`;
}

/**
 * Pure summary of a consecutive stretch of connector calls for its collapsed
 * single-line header: ordered unique providers, actions, outcome counts, and
 * whether any result is private.
 */
export function summarizeConnectorCalls(items: readonly TimelineItem[]): ConnectorCallsSummary {
  const cached = connectorCallsSummaryCache.get(items);
  if (cached) return cached;
  const providerCounts = new Map<string, { id: string; name: string; count: number }>();
  const actions: string[] = [];
  const seenActions = new Set<string>();

  let completed = 0;
  let failed = 0;
  let blocked = 0;
  let pending = 0;
  let ignored = 0;
  let unconfirmed = 0;
  let privateCount = 0;

  for (const item of items) {
    const invocation = parseConnectorInvocation(item.body);
    const providerId = invocation?.provider ?? "connector";
    const existing = providerCounts.get(providerId);
    if (existing) {
      existing.count += 1;
    } else {
      providerCounts.set(providerId, {
        id: providerId,
        name: PROVIDER_NAMES.get(providerId) ?? providerId,
        count: 1,
      });
    }
    if (invocation?.action && !seenActions.has(invocation.action)) {
      seenActions.add(invocation.action);
      actions.push(invocation.action);
    }

    const entry = latestReceiptEntry(item.connectorResults);
    if (!entry) {
      if (!item.connectorResults?.length) pending += 1;
      else unconfirmed += 1;
      continue;
    }
    if (entry.private) privateCount += 1;
    switch (entry.status) {
      case "completed":
        completed += 1;
        break;
      case "failed":
        failed += 1;
        break;
      case "blocked":
      case "denied":
        blocked += 1;
        break;
      case "queued":
        pending += 1;
        break;
      case "ignored":
        ignored += 1;
        break;
      default:
        unconfirmed += 1;
        break;
    }
  }

  const providers = [...providerCounts.values()];
  const total = items.length;
  const detailLabel = providers.length === 1
    ? actions.length > 0
      ? `${providers[0]!.name} · ${formatTruncatedList(actions)}`
      : providers[0]!.name
    : formatTruncatedList(providers.map((provider) => provider.name));

  let statusKind: ConnectorCallsSummary["statusKind"];
  let statusLabel: string;
  if (failed > 0 || blocked > 0) {
    statusKind = "alert";
    const parts: string[] = [];
    if (failed > 0) parts.push(`${failed} failed`);
    if (blocked > 0) parts.push(`${blocked} blocked`);
    if (pending > 0) parts.push(`${pending} running`);
    statusLabel = parts.join(" · ");
  } else if (pending > 0) {
    statusKind = "attention";
    statusLabel = pending === total ? "Running…" : `${pending} running`;
  } else if (completed === total) {
    statusKind = "settled";
    statusLabel = "Done";
  } else {
    statusKind = "neutral";
    statusLabel = completed > 0 ? `${completed}/${total} done` : `${total} settled`;
  }

  const summary: ConnectorCallsSummary = {
    total,
    providers,
    actions,
    completed,
    failed,
    blocked,
    pending,
    ignored,
    unconfirmed,
    privateCount,
    statusKind,
    statusLabel,
    detailLabel,
  };
  connectorCallsSummaryCache.set(items, summary);
  return summary;
}
