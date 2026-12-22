import {
  buildApprovalPreviewJson,
  describeResourceDiffJson,
  hasSecretKeyNameJson,
  isConnectorSecretKey,
  isForbiddenObjectKey,
  scrubConnectorSecretsJson,
} from "#mbt/runtime_policies";
import { shieldJson, unshieldValue } from "../mbt-json";

const MAX_SCRUB_DEPTH = 24;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function hasSecretKeyName(value: unknown, depth = 0): boolean {
  if (depth > MAX_SCRUB_DEPTH || !value || typeof value !== "object") return false;
  const { json } = shieldJson(value);
  return hasSecretKeyNameJson(json, depth);
}

export function scrubConnectorSecrets(
  value: unknown,
  extraOmitKey?: (key: string, parent: Record<string, unknown>) => boolean,
  depth = 0,
): unknown {
  if (depth > MAX_SCRUB_DEPTH) return "[depth limit]";
  if (!extraOmitKey) {
    if (value === undefined) return undefined;
    const { json, shielded } = shieldJson(value);
    return unshieldValue(JSON.parse(scrubConnectorSecretsJson(json, depth)) as unknown, shielded);
  }
  if (Array.isArray(value)) return value.map((item) => scrubConnectorSecrets(item, extraOmitKey, depth + 1));
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (isForbiddenObjectKey(key) || isConnectorSecretKey(key) || extraOmitKey(key, value)) continue;
    out[key] = scrubConnectorSecrets(child, extraOmitKey, depth + 1);
  }
  return out;
}

function shieldBeforeAndBody(before: unknown, body: unknown) {
  const hasBefore = before !== undefined;
  const hasBody = body !== undefined;
  const beforeShield = hasBefore ? shieldJson(before) : { json: "", shielded: false };
  const bodyShield = hasBody ? shieldJson(body) : { json: "", shielded: false };
  return {
    hasBefore,
    beforeJson: beforeShield.json,
    hasBody,
    bodyJson: bodyShield.json,
    shielded: beforeShield.shielded || bodyShield.shielded,
  };
}

/** @testonly */
export function describeResourceDiff(input: { method: string; before?: unknown; body?: unknown }): string {
  const p = shieldBeforeAndBody(input.before, input.body);
  return unshieldValue(
    describeResourceDiffJson(input.method, p.hasBefore, p.beforeJson, p.hasBody, p.bodyJson),
    p.shielded,
  );
}

export function buildApprovalPreview(input: {
  intent?: string;
  method: string;
  path: string;
  account?: string;
  digest?: string;
  before?: unknown;
  body?: unknown;
}): Record<string, string> {
  const p = shieldBeforeAndBody(input.before, input.body);
  const raw = buildApprovalPreviewJson(
    input.intent,
    input.method,
    input.path,
    input.account,
    input.digest,
    p.hasBefore,
    p.beforeJson,
    p.hasBody,
    p.bodyJson,
  );
  return unshieldValue(JSON.parse(raw) as Record<string, string>, p.shielded);
}
