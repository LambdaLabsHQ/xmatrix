import { genericConnectorEventCard, type EventCard } from "@xmatrix/protocol";
import type { ConnectorDeliveryResult, ConnectorEvent } from "./provider";

export type JsonRecord = Record<string, unknown>;

export const record = (value: unknown): JsonRecord =>
  value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};

export function text(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

export function parseJsonObject(rawBody: string): JsonRecord | undefined {
  try {
    const parsed = rawBody.trim() ? JSON.parse(rawBody) as unknown : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as JsonRecord : undefined;
  } catch {
    return undefined;
  }
}

export const shieldDeliveryText = (value: string): string => value.replace(/[@＠](?=[\p{L}\p{N}_])/gu, "@​");

export function oneLine(value: string, maximum = 200): string {
  const flat = shieldDeliveryText(value.replace(/`/gu, "'").replace(/\s+/gu, " ").trim());
  return flat.length > maximum ? `${flat.slice(0, maximum - 1)}…` : flat;
}

export function safeUrl(value: unknown): string | undefined {
  const candidate = text(value);
  if (!candidate) return undefined;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}

export const fenced = (content: string, language = ""): string =>
  `\`\`\`${language}\n${shieldDeliveryText(content.replace(/`{3,}/gu, "``"))}\n\`\`\``;

export function excerpt(value: unknown, maximum = 600): string | undefined {
  const content = text(value);
  return content ? fenced(content.length > maximum ? `${content.slice(0, maximum)}\n…` : content) : undefined;
}

export const sourceToken = (value: unknown): string => text(value).toLowerCase().slice(0, 200);

export const eventMessage = (input: { provider: string; title: string; url?: string; details?: (string | undefined)[] }): string =>
  [
    `**${input.provider}**${input.title ? ` — ${oneLine(input.title)}` : ""}`,
    ...(input.url ? [input.url] : []),
    ...(input.details ?? []).filter((line): line is string => Boolean(line)),
  ].join("\n");

export function connectorEvent(input: {
  eventId: string; factKey?: string; factRank?: number; sourceRef: string; feature: string; summary: string;
  provider: string; title: string; url?: string; details?: (string | undefined)[];
  subject?: ConnectorEvent["subject"]; data?: Record<string, unknown>; card?: EventCard;
}): ConnectorEvent {
  const { eventId, factKey, factRank, sourceRef, feature, summary, url, subject, data } = input;
  const providerId = sourceRef.split(":")[0] || undefined;
  const card = input.card ?? genericConnectorEventCard({
    ...(providerId ? { providerId } : {}),
    providerLabel: input.provider,
    feature,
    title: input.title,
    ...(url ? { url } : {}),
    ...(input.details ? { details: input.details } : {}),
  });
  return {
    eventId,
    ...(factKey ? { factKey } : {}),
    ...(factRank !== undefined ? { factRank } : {}),
    sourceRef,
    feature,
    summary: summary.slice(0, 200),
    body: eventMessage(input),
    ...(url ? { url } : {}),
    ...(subject?.id ? { subject } : {}),
    ...(data ? { data } : {}),
    card,
  };
}

export const okEvents = (...events: ConnectorEvent[]): ConnectorDeliveryResult => ({ ok: true, events });

export const lowerHeader = (headers: Headers, name: string): string => headers.get(name)?.trim() ?? "";

export const hasDisallowedControlChars = (value: string): boolean =>
  [...value].some((ch) => {
    const code = ch.charCodeAt(0);
    return code === 127 || (code < 32 && code !== 9 && code !== 10 && code !== 13);
  });

export function isStrictIsoUtc(value: unknown): value is string {
  return typeof value === "string"
    && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/u.test(value)
    && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0, 19) === value.slice(0, 19);
}
