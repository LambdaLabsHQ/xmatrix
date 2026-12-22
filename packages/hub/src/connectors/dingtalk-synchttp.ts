import { dingtalkStructuredJsonMbt, parseDingTalkSyncHttpJson } from "#mbt/doc_connectors";
import type { DingTalkVisibleScope } from "@xmatrix/db";
import { ProviderRequestError } from "./http";
import { verifyDingTalkSuiteCallback, type dingtalkNativeSuite } from "./dingtalk-suite";

function toNullPrototype(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toNullPrototype);
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = Object.create(null);
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = toNullPrototype(v);
    }
    return out;
  }
  return value;
}

/** Bounded structural JSON, including duplicate escaped-key and unsafe-number rejection before interpreting any authority. */
export function dingtalkStructuredJson(source: string): unknown {
  const parsed = JSON.parse(dingtalkStructuredJsonMbt(source)) as
    | { ok: true; value: unknown }
    | { ok: false; status: number; message: string };
  if (!parsed.ok) throw new ProviderRequestError(parsed.status, parsed.message);
  return toNullPrototype(parsed.value);
}

export interface DingTalkSyncBinding {
  suiteId: string;
  developerCorpId: string;
}

export type DingTalkSyncEvent =
  | { kind: "ticket"; ticket: string; eventTime: string; providerId: string }
  | {
      kind: "visibility";
      scope: DingTalkVisibleScope;
      eventTime: string;
      providerId: string;
    }
  | {
      kind: "retirement";
      corpId: string;
      appId?: number;
      eventTime: string;
      providerId: string;
    };

/** Called only after ciphertext authentication. IDs come from real console metadata, never suiteKey-derived or caller-selected subscription aliases. */
export function parseDingTalkSyncHTTP(
  source: string,
  binding: DingTalkSyncBinding,
  now = Date.now(),
): DingTalkSyncEvent[] {
  const parsed = JSON.parse(
    parseDingTalkSyncHttpJson(source, binding.suiteId, binding.developerCorpId, now),
  ) as
    | { ok: true; events: DingTalkSyncEvent[] }
    | { ok: false; status: number; message: string };
  if (!parsed.ok) throw new ProviderRequestError(parsed.status, parsed.message);
  return parsed.events;
}

/** @dormant Reached only by tests until the DingTalk SyncHTTP ingress verifies with it. */
export function verifyDingTalkSyncHTTP(
  native: NonNullable<Awaited<ReturnType<typeof dingtalkNativeSuite>>>,
  url: string,
  encrypted: string,
  binding: DingTalkSyncBinding,
  now = Date.now(),
) {
  return parseDingTalkSyncHTTP(verifyDingTalkSuiteCallback(native, url, encrypted, now), binding, now);
}
