"use client";
import {
  AGENT_PRESETS,
  accountQuotaUsageFromCandidates,
  agentModelEntry,
  compactMessageBodyPreview,
  formatQuotaBalance,
  mergeUsageAttributes,
  quotaAccountBalance,
  routingQuotaScopeConstrains,
  usageWithoutQuota,
  type AgentModelInfo,
  type AgentPreset,
  type ChannelMemberPresence,
  type ChannelMessage,
  type ChannelSnapshot,
  type ObservabilityEvent,
  type SerializedAgentInstance,
  type SerializedSpace,
} from "@xmatrix/protocol";
import type { AgentTraceTimelineBlock, AgentTraceTimelineField } from "@/components/dashboard/agent-trace-stream";
import type { DesktopUpdateStatus } from "@/lib/desktop/bridge";
import { isSafeMessageImageSrc, isSafeRichTextHref } from "./attachment-media-type";
import { resolveQuotaUsage } from "./registration-quota-patch";
import { textEditAt } from "./flow-preview";
import { formatInstant, formatZonedDateTime } from "./time-display";
import {
  COLLAPSED_MESSAGE_PREVIEW_LENGTH,
  COLLAPSED_MESSAGE_PREVIEW_LINES,
  COLLAPSIBLE_MESSAGE_LENGTH,
  COLLAPSIBLE_MESSAGE_LINES,
} from "./workspace-shell-constants";
import type { LlmQuotaUsage, LlmUsage, UsageLimitSummary } from "./workspace-shell-domain-types";
import { messageRichMetadata } from "./workspace-shell-message-model";
import { isOnlinePresence } from "./workspace-shell-presence";

export { accountQuotaUsageFromCandidates, mergeAccountLevelLlmUsage, mergeUsageAttributes } from "@xmatrix/protocol";
export { exchangeDesktopCliSession } from "@/lib/desktop/session-exchange";
export { channelAgentInstanceWorkspaceTag } from "./workspace-labels";
export { isSafeMessageImageSrc, isSafeRichTextHref };
export type { LlmQuotaUsage, LlmUsage, LocalManagedAgent, UsageLimitSummary } from "./workspace-shell-domain-types";

export function collapsedMessagePreview(body: string): string {
  const normalized = body.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  const lineLimited = lines.length > COLLAPSED_MESSAGE_PREVIEW_LINES
    ? lines.slice(0, COLLAPSED_MESSAGE_PREVIEW_LINES).join("\n")
    : normalized;
  if (lineLimited.length <= COLLAPSED_MESSAGE_PREVIEW_LENGTH) {
    return lines.length > COLLAPSED_MESSAGE_PREVIEW_LINES ? lineLimited : body;
  }
  return lineLimited.slice(0, COLLAPSED_MESSAGE_PREVIEW_LENGTH);
}

/** Pure clipboard helper (no shell reverse deps). */
export async function copyTextToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

const compactNumberFormatter = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

/** Compact number display for quota meters. */
export function formatCompactNumber(value: number): string {
  return compactNumberFormatter.format(value);
}

export function busiestAgentInstance(
  instances: SerializedAgentInstance[] | undefined,
): SerializedAgentInstance | undefined {
  if (!instances?.length) return undefined;
  return (
    instances.find((instance) => instance.status === "busy") ||
    instances.find((instance) => isOnlinePresence(instance.status)) ||
    instances[0]
  );
}

export function spacePreferredLanguage(space: SerializedSpace | null): "zh" | "en" | undefined {
  const locale = space?.metadata?.locale;
  if (locale && typeof locale === "object" && !Array.isArray(locale)) {
    const defaultLocale = (locale as { defaultLocale?: unknown }).defaultLocale;
    if (typeof defaultLocale === "string") {
      const lower = defaultLocale.toLowerCase();
      if (lower.startsWith("zh")) return "zh";
      if (lower.startsWith("en")) return "en";
    }
  }
  // Read the earlier setting while existing Spaces migrate to `metadata.locale`.
  const value = space?.metadata?.preferredLanguage;
  return value === "zh" || value === "en" ? value : undefined;
}

export function latestChannelConnectorStateMessageId(history: ChannelMessage[]): string | undefined {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const message = history[index];
    if (
      message.from.kind === "agent" &&
      message.from.email === "system@xmatrix.local" &&
      messageRichMetadata(message)?.xmatrixProvenance === "system_fact" &&
      /\b(?:subscribe|unsubscribe): completed(?:;|\.|$)/i.test(message.body)
    ) {
      return message.messageId;
    }
  }
  return undefined;
}

export function isLongMessageBody(body: string): boolean {
  return body.length > COLLAPSIBLE_MESSAGE_LENGTH ||
    body.replace(/\r\n?/g, "\n").split("\n").length > COLLAPSIBLE_MESSAGE_LINES;
}

export function traceFieldValue(fields: AgentTraceTimelineField[], label: string): string {
  return fields.find((field) => field.label === label)?.value || "";
}

export function traceBlockText(blocks: AgentTraceTimelineBlock[], label: string): string {
  return blocks.find((block) => block.label === label)?.text || "";
}

export function traceToolPreviewText(value: string): string {
  const parsed = parseTracePreviewJson(value);
  return tracePreviewText(parsed !== null ? formatTracePreviewValue(parsed) : value);
}

export function tracePreviewText(value: string): string {
  const text = value.trim();
  if (!text) return "";
  const allLines = text.split("\n");
  const lines = allLines.slice(0, 4);
  const preview = lines.join("\n").trim();
  return text.length > preview.length || allLines.length > lines.length ? `${preview}\n...` : preview;
}

export function parseTracePreviewJson(value: string): unknown | null {
  const text = value.trim();
  if (!text || (text[0] !== "{" && text[0] !== "[")) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function formatTracePreviewValue(value: unknown): string {
  if (Array.isArray(value)) {
    const items = value.slice(0, 4).map(formatTracePreviewArrayItem);
    return value.length > items.length ? [...items, `... ${value.length - items.length} more`].join("\n") : items.join("\n");
  }
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .filter(([, itemValue]) => itemValue !== undefined && itemValue !== null && itemValue !== "")
      .slice(0, 4)
      .map(([key, itemValue]) => `${key}: ${formatTracePreviewScalar(itemValue)}`)
      .join("\n");
  }
  return formatTracePreviewScalar(value);
}

export function formatTracePreviewArrayItem(value: unknown): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return formatTracePreviewScalar(value);
  const record = value as Record<string, unknown>;
  const label = formatTracePreviewScalar(record.tool_name || record.name || record.type || record.id || "item");
  const detail = Object.entries(record)
    .filter(([key, itemValue]) => !["tool_name", "name", "id"].includes(key) && itemValue !== undefined && itemValue !== null && itemValue !== "")
    .slice(0, 2)
    .map(([key, itemValue]) => `${key}: ${formatTracePreviewScalar(itemValue)}`)
    .join(" · ");
  return detail ? `${label} · ${detail}` : label;
}

export function formatTracePreviewScalar(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return `${value.length} item${value.length === 1 ? "" : "s"}`;
  return value && typeof value === "object" ? JSON.stringify(value) : "";
}

/** One tag. `percent` turns it into a meter; `resetLabel` is the window it resets at. */
export type Tag = {
  key: string;
  label: string;
  title: string;
  percent?: number;
  resetLabel?: string;
  /** The limit verdict's word on this window: when it resets, or the credits paying past it. */
  note?: string;
  /** Overrides the percentage's tone: a used-up window paid by credits reads as a warning. */
  noteTone?: "yellow" | "red";
};

/**
 * Read the wire usage payload into tags — one per attribute it actually
 * reports. An attribute the payload omits produces no tag; no tag ever stands
 * in for a missing one. When `model` is given, scoped windows are narrowed to
 * the pools that constrain that model (the same rule `usageLimitSummary` uses).
 */
export function tagsFromUsage(usage: LlmUsage, model?: Pick<AgentModelInfo, "quotaScopes">): Tag[] {
  const quotaUsages = model
    ? providerQuotaUsages(usage).filter((quota) => !quota.scope || routingQuotaScopeConstrains(quota.scope, model))
    : providerQuotaUsages(usage);
  const tags: Tag[] = quotaUsages.map((quota) => ({
    key: quotaTagKey(quota),
    label: quotaLabel(quota),
    title: quotaTitle(quota),
    percent: quotaPercent(quota),
    resetLabel: quotaResetLabel(quota),
  }));
  const balance = providerAccountBalance(usage);
  if (balance) {
    const left = formatQuotaBalance(balance);
    tags.push({ key: BALANCE_TAG_KEY, label: left, title: `Provider balance: ${left} left` });
  }
  if (usage.quotaState === "exhausted") {
    tags.push({ key: "quota:exhausted", label: "Quota exhausted", title: "Provider quota exhausted", percent: 100 });
  }
  const contextPercent = usageContextPercent(usage);
  if (contextPercent !== undefined) {
    tags.push({ key: "ctx", label: "ctx", title: "Context usage", percent: contextPercent });
  }
  const countMetric = (key: string, prefix: string, value: number | undefined): [string, string | undefined] => [
    key,
    value !== undefined ? `${prefix} ${formatCompactNumber(value)}` : undefined,
  ];
  const metrics: Array<[string, string | undefined]> = [
    countMetric("input", "in", usage.inputTokens),
    countMetric("output", "out", usage.outputTokens),
    countMetric("total", "total", usage.totalTokens),
    [
      "context-tokens",
      usage.contextUsedTokens !== undefined && usage.contextWindowTokens !== undefined
        ? `${formatCompactNumber(usage.contextUsedTokens)}/${formatCompactNumber(usage.contextWindowTokens)}`
        : undefined,
    ],
    countMetric("cached", "cached", usage.cachedInputTokens),
    countMetric("cache-write", "cache write", usage.cacheCreationInputTokens),
    countMetric("cache-read", "cache read", usage.cacheReadInputTokens),
    countMetric("reasoning", "reasoning", usage.reasoningTokens),
    countMetric("tools", "tools", usage.toolCallCount),
    ["cost", usage.costUsd !== undefined ? `$${usage.costUsd.toFixed(4)}` : undefined],
  ];
  for (const [key, label] of metrics) {
    if (label !== undefined) tags.push({ key, label, title: label });
  }
  return tags;
}

/** The tag of a prepaid account's balance: an amount, so it has no meter. */
export const BALANCE_TAG_KEY = "quota:balance";

/** Money left on a prepaid account, shown only from a provider API read. */
function providerAccountBalance(usage?: LlmUsage) {
  return usage?.quotaSource === "provider_api" ? quotaAccountBalance(usage.quotaAccount) : undefined;
}

/** React identity follows the quota window, not its rolling reset clock. */
export function quotaTagKey(quota: LlmQuotaUsage): string {
  return `quota:${quotaLabel(quota).toLowerCase()}`;
}

/** 0-100, on the same terms as {@link quotaPercent}: `used / window * 100`. */
export function usageContextPercent(usage: LlmUsage): number | undefined {
  if (usage.contextUsedTokens !== undefined && usage.contextWindowTokens !== undefined && usage.contextWindowTokens > 0) {
    return (usage.contextUsedTokens / usage.contextWindowTokens) * 100;
  }
  return usage.contextUsagePercent;
}

export function normalizeQuotaUsageList(value: LlmQuotaUsage[] | undefined): LlmQuotaUsage[] {
  if (!value) return [];
  const quotaUsages = value
    .map((quota) => ({
      ...quota,
      percent: quotaPercent(quota),
      ...(quota.resetAt && !parseQuotaResetAt(quota.resetAt) ? { resetAt: undefined } : {}),
    }))
    .filter((quota) => !quotaResetHasPassed(quota) && (quota.label || quota.window));
  const exactCodexQuotas = quotaUsages.filter((quota) => quota.window?.toLowerCase() === "codex");
  const codexQuotas = quotaUsages.filter((quota) => isCodexQuotaUsage(quota));
  const base = exactCodexQuotas.length > 0 ? exactCodexQuotas : codexQuotas.length > 0 ? codexQuotas : quotaUsages;
  const selected = base.filter((quota) => {
    const label = quotaWindowLabel(quota).toLowerCase();
    return label === "5h" || label === "1w" || label === "2h" || label === "1mo";
  });
  return dedupeQuotaUsagesByLabel(selected.sort(compareQuotaUsageForDisplay));
}

/** A provider may report the same semantic window through label and window forms. */
export function dedupeQuotaUsagesByLabel(value: LlmQuotaUsage[]): LlmQuotaUsage[] {
  const seen = new Set<string>();
  return value.filter((quota) => {
    const key = quotaLabel(quota).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const QUOTA_DISPLAY_ORDER = ["5h", "1w", "2h", "1mo"] as const;

/** Provider array order is transport detail; the visible order is deterministic. */
export function compareQuotaUsageForDisplay(left: LlmQuotaUsage, right: LlmQuotaUsage): number {
  const leftRank = QUOTA_DISPLAY_ORDER.indexOf(quotaWindowLabel(left).toLowerCase() as typeof QUOTA_DISPLAY_ORDER[number]);
  const rightRank = QUOTA_DISPLAY_ORDER.indexOf(quotaWindowLabel(right).toLowerCase() as typeof QUOTA_DISPLAY_ORDER[number]);
  if (leftRank !== rightRank) return leftRank - rightRank;
  if (Boolean(left.scope) !== Boolean(right.scope)) return left.scope ? 1 : -1;
  const labelOrder = quotaLabel(left).toLowerCase().localeCompare(quotaLabel(right).toLowerCase());
  if (labelOrder !== 0) return labelOrder;
  const resetOrder = (right.resetAt || "").localeCompare(left.resetAt || "");
  return resetOrder !== 0 ? resetOrder : (right.percent ?? -1) - (left.percent ?? -1);
}

export function quotaResetHasPassed(quota: LlmQuotaUsage, now = Date.now()): boolean {
  if (!quota.resetAt) return false;
  const resetAt = parseQuotaResetAt(quota.resetAt);
  return resetAt !== null && resetAt.getTime() <= now;
}

/** The single limit verdict for a live agent instance across all surfaces. */
export function agentInstanceUsageLimit(
  presence: ChannelMemberPresence,
  instance: SerializedAgentInstance,
  fallbackUsage?: LlmUsage,
): UsageLimitSummary | undefined {
  const memberQuota = accountQuotaUsage(agentMemberUsage(presence));
  const quota = fallbackUsage ? accountQuotaUsage(resolveQuotaUsage(memberQuota, fallbackUsage)) : memberQuota;
  return usageLimitSummary(
    mergeUsageAttributes(usageWithoutQuota(instance.usage), quota),
    agentModelEntry(instance.models, instance.model),
  );
}

/** `model` is the catalog entry of the model the verdict is about; without one only the account's windows count. */
export function usageLimitSummary(usage?: LlmUsage, model?: Pick<AgentModelInfo, "quotaScopes">): UsageLimitSummary | undefined {
  if (usage?.quotaState === "exhausted") return { label: "limit", severity: "limit", title: "Provider quota exhausted" };
  const allowed = usage?.quotaAccount?.allowed;
  if (allowed === false) return { label: "limit", severity: "limit", title: "Usage limit reached: provider refuses requests" };
  const quota = providerQuotaUsages(usage)
    .filter((candidate) => !candidate.scope || routingQuotaScopeConstrains(candidate.scope, model))
    .map((candidate) => ({ quota: candidate, percent: quotaPercent(candidate) }))
    .filter(({ quota: q, percent }) => !quotaResetHasPassed(q) && (
      (q.remaining !== undefined && q.remaining <= 0) ||
      (q.used !== undefined && q.limit !== undefined && q.limit > 0 && q.used >= q.limit) ||
      (percent !== undefined && percent >= 90)
    ))
    .sort((left, right) => {
      const severityDelta = (quotaAtLimit(left.quota, left.percent) ? 0 : 1) - (quotaAtLimit(right.quota, right.percent) ? 0 : 1);
      return severityDelta !== 0 ? severityDelta : (right.percent || 0) - (left.percent || 0);
    })[0];
  if (!quota) return undefined;

  const atLimit = quotaAtLimit(quota.quota, quota.percent);
  const window = quotaLabel(quota.quota);
  const { percent } = quota;
  if (atLimit && allowed === true && !quota.quota.scope) {
    return {
      label: "credits",
      severity: "warning",
      title: `On credits: ${quotaTitle(quota.quota)}${creditsTitle(usage)}`,
      window,
      percent,
      note: creditsNote(usage),
      credits: true,
    };
  }
  if (atLimit) {
    const resetLabel = quotaResetLabel(quota.quota);
    return {
      label: "limit",
      severity: "limit",
      title: `Usage limit reached: ${quotaTitle(quota.quota)}`,
      window,
      percent,
      ...(resetLabel ? { note: resetLabel } : {}),
    };
  }
  return {
    label: `${formatPercent(percent || 0)}+`,
    severity: "warning",
    title: `Usage near limit: ${quotaTitle(quota.quota)}`,
    window,
    percent,
  };
}

function creditsNote(usage?: LlmUsage): string {
  const balance = usage?.quotaAccount?.credits?.balance;
  return balance !== undefined && !usage?.quotaAccount?.credits?.unlimited
    ? `${formatCompactNumber(balance)} credits`
    : "credits";
}

function creditsTitle(usage?: LlmUsage): string {
  const credits = usage?.quotaAccount?.credits;
  if (credits?.unlimited) return " - unlimited credits";
  return credits?.balance !== undefined ? ` - ${formatCompactNumber(credits.balance)} credits left` : "";
}

export function quotaAtLimit(quota: LlmQuotaUsage, percent?: number): boolean {
  return (
    (quota.remaining !== undefined && quota.remaining <= 0) ||
    (quota.used !== undefined && quota.limit !== undefined && quota.limit > 0 && quota.used >= quota.limit) ||
    (percent !== undefined && percent >= 100)
  );
}

export function isCodexQuotaUsage(quota: LlmQuotaUsage): boolean {
  return `${quota.label || ""} ${quota.window || ""}`.toLowerCase().includes("codex");
}

export function hasQuotaMeterUsage(usage?: LlmUsage): boolean {
  return providerQuotaUsages(usage).length > 0;
}

/** Quota windows are an account-level fact, unlike tokens and context which belong to one instance. */
export function accountQuotaUsage(usage?: LlmUsage): LlmUsage | undefined {
  if (usage?.quotaState === "exhausted") return { quotaState: "exhausted", quotaObservedAt: usage.quotaObservedAt };
  const quotaUsages = providerQuotaUsages(usage);
  if (quotaUsages.length === 0 && !providerAccountBalance(usage)) return undefined;
  return {
    quotaSource: "provider_api",
    quotaUsages,
    ...(usage?.quotaObservedAt ? { quotaObservedAt: usage.quotaObservedAt } : {}),
    ...(usage?.quotaAccount ? { quotaAccount: usage.quotaAccount } : {}),
  };
}

/** Provider API provenance is required before an account meter can render. */
export function providerQuotaUsages(usage?: LlmUsage): LlmQuotaUsage[] {
  return usage?.quotaSource === "provider_api"
    ? normalizeQuotaUsageList([...usage.quotaUsages ?? [], ...usage.scopedQuotaUsages ?? []])
    : [];
}

/** Prefer any usage that still has displayable 5h/1w/2h/1mo meters. */
function preferredQuotaUsage(...candidates: Array<LlmUsage | undefined>): LlmUsage | undefined {
  return candidates.find(hasQuotaMeterUsage) ?? candidates.find(Boolean);
}

export function agentMemberUsage(presence: ChannelMemberPresence): LlmUsage | undefined {
  const instances = presence.instances || [];
  const busy = busiestAgentInstance(instances);
  const instanceUsages = instances.map((instance) => instance.usage);
  const quota = accountQuotaUsageFromCandidates(...instanceUsages, presence.usage);
  return mergeUsageAttributes(
    usageWithoutQuota(busy?.usage),
    quota,
    ...instanceUsages.map(usageWithoutQuota),
    usageWithoutQuota(presence.usage),
    quota ? undefined : preferredQuotaUsage(busy?.usage, ...instanceUsages, presence.usage),
  );
}

/** A window's name, its scope first when it is one model's own: "Fable · 1w". */
export function quotaLabel(quota: LlmQuotaUsage): string {
  const window = quotaWindowLabel(quota);
  return quota.scope ? `${quota.scope} · ${window}` : window;
}

/** The window alone (`5h`, `1w`), whatever it constrains. */
function quotaWindowLabel(quota: LlmQuotaUsage): string {
  const raw = quota.label || quota.window || "";
  const normalized = raw.trim().toLowerCase().replace(/[_\s-]+/g, "");
  const aliases: Record<string, string> = {
    week: "1w", weekly: "1w", "1week": "1w", "7d": "1w", "1w": "1w", sevenday: "1w",
    "5h": "5h", "5hour": "5h", "5hours": "5h", fivehour: "5h", fivehours: "5h",
    "2h": "2h", "2hour": "2h", "2hours": "2h", twohour: "2h", twohours: "2h",
    "1mo": "1mo", mo: "1mo", month: "1mo", monthly: "1mo", "1month": "1mo",
    day: "1d", daily: "1d", "1day": "1d",
    hour: "1h", hourly: "1h", "1hour": "1h",
  };
  return aliases[normalized] ?? raw.replace(/\s+/g, "");
}

/** `percent` arrives as 0-100; `used`/`limit` come first because a ratio needs no convention. */
export function quotaPercent(quota: LlmQuotaUsage): number | undefined {
  if (quota.used !== undefined && quota.limit !== undefined && quota.limit > 0) return (quota.used / quota.limit) * 100;
  if (quota.percent !== undefined) return quota.percent;
  if (quota.remaining !== undefined && quota.limit !== undefined && quota.limit > 0) {
    return ((quota.limit - quota.remaining) / quota.limit) * 100;
  }
  return undefined;
}

export function quotaTitle(quota: LlmQuotaUsage): string {
  const parts = [quota.scope, quota.label || quota.window].filter((part): part is string => Boolean(part));
  const percent = quotaPercent(quota);
  if (percent !== undefined) parts.push(formatPercent(percent));
  if (quota.used !== undefined && quota.limit !== undefined) {
    parts.push(`${formatCompactNumber(quota.used)} / ${formatCompactNumber(quota.limit)}`);
  } else if (quota.remaining !== undefined && quota.limit !== undefined) {
    parts.push(`${formatCompactNumber(quota.remaining)} remaining of ${formatCompactNumber(quota.limit)}`);
  }
  if (quota.resetAt) parts.push(`resets at ${formatQuotaResetAt(quota.resetAt, "long") || quota.resetAt}`);
  return parts.join(" - ");
}

export function quotaResetLabel(quota: LlmQuotaUsage): string | undefined {
  return quota.resetAt ? formatQuotaResetAt(quota.resetAt, "short") : undefined;
}

export function formatQuotaResetAt(value: string, length: "short" | "long"): string | undefined {
  const date = parseQuotaResetAt(value);
  if (!date) return undefined;
  if (length === "long") return formatZonedDateTime(date, undefined, undefined, { month: "short" });
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  return formatInstant(date, undefined, {
    ...(sameDay ? {} : { month: "numeric", day: "numeric" }),
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function parseQuotaResetAt(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const numeric = Number(trimmed);
  if (Number.isFinite(numeric)) {
    if (numeric <= 0) return null;
    const date = new Date(numeric > 1_000_000_000_000 ? numeric : numeric * 1000);
    return Number.isNaN(date.getTime()) || date.getTime() <= 0 ? null : date;
  }
  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) || date.getTime() <= 0 ? null : date;
}

export function formatPercent(value: number): string {
  const clamped = Math.max(0, Math.min(999, value));
  return `${clamped < 10 ? clamped.toFixed(1) : Math.round(clamped).toString()}%`;
}

export function optimisticDesktopUpdateInstallStatus(status: DesktopUpdateStatus | null): DesktopUpdateStatus | null {
  if (!status || (status.state !== "available" && status.state !== "downloaded")) return status;
  return status.state === "available"
    ? { ...status, state: "downloading", message: "Downloading update.", updatedAt: new Date().toISOString() }
    : {
      ...status,
      state: "installing",
      percent: 100,
      message: "Restarting xMatrix to install the downloaded update.",
      updatedAt: new Date().toISOString(),
    };
}

/* Uses the same protocol compactor as the Hub so live local updates match stored previews. */
export function channelLastMessagePreviewFromEntry(entry: ChannelMessage): ChannelSnapshot["lastMessage"] {
  const body = entry.recalledAt ? "Message recalled" : compactMessageBodyPreview(entry.body || "");
  const bodyPreview = body || (entry.attachments?.length ? "Attachment" : "");
  const sequence = typeof entry.sequence === "number" && Number.isSafeInteger(entry.sequence) && entry.sequence > 0
    ? entry.sequence
    : undefined;
  return {
    messageId: entry.messageId,
    ...(sequence !== undefined ? { sequence } : {}),
    from: entry.from,
    bodyPreview,
    sentAt: entry.sentAt,
    ...(textEditAt(entry) ? { editedAt: entry.editedAt } : {}),
    recalledAt: entry.recalledAt,
  };
}

export function parseConfigList(value: string): string[] {
  return value.split(/[\n,]/).map((item) => item.trim()).filter(Boolean);
}

export function agentPresetOrCustom(id: string | undefined | null): AgentPreset {
  return AGENT_PRESETS.find((preset) => preset.id === id) ||
    AGENT_PRESETS.find((preset) => preset.id === "custom") ||
    AGENT_PRESETS[0];
}

export function defaultAgentName(preset: AgentPreset): string {
  return sanitizeAgentNamePart(preset.id === "custom" ? preset.runtime || "agent" : preset.id).slice(0, 64);
}

export function sanitizeAgentNamePart(value: string): string {
  return value.trim().replace(/[^a-zA-Z0-9._:-]+/g, "-").replace(/^[^a-zA-Z0-9]+/, "").replace(/-+/g, "-") || "local";
}

export function metadataString(metadata: Record<string, unknown> | undefined, key: string): string {
  const value = metadata?.[key];
  return typeof value === "string" ? value : "";
}

export function metadataBoolean(metadata: Record<string, unknown> | undefined, key: string): boolean | undefined {
  const value = metadata?.[key];
  return typeof value === "boolean" ? value : undefined;
}

export function attentionSummaryFromEvent(event: ObservabilityEvent): ChannelSnapshot["attention"] | undefined {
  const value = event.metadata?.attention;
  return isChannelAttentionSummary(value) ? value : undefined;
}

export function validChannelReadSequence(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

export function isChannelAttentionSummary(value: unknown): value is NonNullable<ChannelSnapshot["attention"]> {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.channelId === "string" &&
    typeof record.unreadAttentionCount === "number" &&
    Number.isFinite(record.unreadAttentionCount) &&
    typeof record.updatedAt === "string"
  );
}

export function releaseVersionStatus(
  version: string | undefined,
  latestVersion: string | undefined,
): "current" | "outdated" | "unknown" {
  if (!version || !latestVersion) return "unknown";
  const release = compareReleaseVersions(version, latestVersion);
  if (release !== 0) return release < 0 ? "outdated" : "current";
  return (betaNumber(version) ?? Infinity) < (betaNumber(latestVersion) ?? Infinity) ? "outdated" : "current";
}

function betaNumber(version: string): number | undefined {
  const match = /-[0-9A-Za-z-]*?\.?(\d+)$/u.exec(version.trim().split("+", 1)[0] ?? "");
  return match ? Number.parseInt(match[1]!, 10) : undefined;
}

export function formatVersion(version: string): string {
  const trimmed = version.trim();
  return trimmed.startsWith("v") ? trimmed : `v${trimmed}`;
}

export function compareReleaseVersions(left: string, right: string): number {
  const leftParts = parseReleaseVersion(left);
  const rightParts = parseReleaseVersion(right);
  if (!leftParts || !rightParts) return 0;
  for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index += 1) {
    const delta = (leftParts[index] || 0) - (rightParts[index] || 0);
    if (delta !== 0) return delta;
  }
  return 0;
}

export function parseReleaseVersion(version: string): number[] | undefined {
  const parts = version.trim().replace(/^v/i, "").split(/[+-]/, 1)[0].split(".").map((part) => Number.parseInt(part, 10));
  return !parts.length || parts.some(Number.isNaN) ? undefined : parts;
}
