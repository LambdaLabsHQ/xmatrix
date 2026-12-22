import { hmacBytes, timingSafeEqual } from "@xmatrix/protocol";
import { base64UrlDecodeBytes, base64UrlEncodeValue } from "../relay-v2-primitives";

const COMPACT_VERSION = "z";
const MAX_STATE_LENGTH = 4_096;
const MAX_INFLATED_BYTES = 16 * 1_024;
const CLAIM_ORDER = [
  "providerId", "spaceId", "userId", "nonce", "expiresAt", "clientId", "redirectUri", "authorizationStartedAt", "accountId",
] as const;
const SNAPSHOT_ORDER = ["connectionVersion", "credentialVersion", "connectionGeneration"] as const;
const KNOWN_CLAIMS = new Set<string>([...CLAIM_ORDER, "connectionSnapshot"]);
const KNOWN_SNAPSHOT = new Set<string>(SNAPSHOT_ORDER);
const ARRAY_LENGTH = CLAIM_ORDER.length + 6;

const extraFields = (value: Record<string, unknown>, known: Set<string>): Record<string, unknown> | null => {
  const rest = Object.fromEntries(Object.entries(value).filter(([k]) => !known.has(k)));
  return Object.keys(rest).length ? rest : null;
};

function claimsToArray(claims: Record<string, unknown>): unknown[] {
  const snapshot = typeof claims.connectionSnapshot === "object" && claims.connectionSnapshot !== null
    ? claims.connectionSnapshot as Record<string, unknown> : undefined;
  return [
    COMPACT_VERSION,
    ...CLAIM_ORDER.map(k => claims[k] ?? null),
    ...(snapshot ? SNAPSHOT_ORDER.map(k => snapshot[k] ?? null) : [null, null, null]),
    snapshot ? extraFields(snapshot, KNOWN_SNAPSHOT) : null,
    extraFields(claims, KNOWN_CLAIMS),
  ];
}

function arrayToClaims(value: unknown): Record<string, unknown> | undefined {
  if (!Array.isArray(value) || value.length !== ARRAY_LENGTH || value[0] !== COMPACT_VERSION) return undefined;
  const claims: Record<string, unknown> = {}, snapshot: Record<string, unknown> = {};
  if (typeof value.at(-1) === "object" && value.at(-1) !== null) Object.assign(claims, value.at(-1));
  CLAIM_ORDER.forEach((k, i) => { if (value[i + 1] !== null) claims[k] = value[i + 1]; });
  if (typeof value.at(-2) === "object" && value.at(-2) !== null) Object.assign(snapshot, value.at(-2));
  SNAPSHOT_ORDER.forEach((k, i) => { if (value[CLAIM_ORDER.length + 1 + i] !== null) snapshot[k] = value[CLAIM_ORDER.length + 1 + i]; });
  if (Object.keys(snapshot).length) claims.connectionSnapshot = snapshot;
  return claims;
}

const blobOf = (bytes: Uint8Array): Blob => {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new Blob([buffer]);
};

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array | undefined> {
  const reader = blobOf(bytes).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const chunk = await reader.read().catch(() => undefined);
    if (!chunk || chunk.done) break;
    total += chunk.value.byteLength;
    if (total > MAX_INFLATED_BYTES) {
      await reader.cancel().catch(() => undefined);
      return undefined;
    }
    chunks.push(chunk.value);
  }
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return joined;
}

async function decodePayload(payload: string): Promise<Record<string, unknown> | undefined> {
  try {
    if (payload.startsWith(COMPACT_VERSION)) {
      const inflated = await inflateRaw(base64UrlDecodeBytes(payload.slice(COMPACT_VERSION.length)));
      return inflated && arrayToClaims(JSON.parse(new TextDecoder().decode(inflated)));
    }
    const claims = JSON.parse(new TextDecoder().decode(base64UrlDecodeBytes(payload))) as unknown;
    return typeof claims === "object" && claims !== null && !Array.isArray(claims) ? claims as Record<string, unknown> : undefined;
  } catch { return undefined; }
}

export async function signOAuthState(claims: Record<string, unknown>, secret: string): Promise<string> {
  const stream = blobOf(new TextEncoder().encode(JSON.stringify(claimsToArray(claims)))).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const payload = COMPACT_VERSION + base64UrlEncodeValue(new Uint8Array(await new Response(stream).arrayBuffer()));
  return `${payload}.${base64UrlEncodeValue(await hmacBytes("SHA-256", secret, payload))}`;
}

export async function oauthStateProviderId(state: string): Promise<string> {
  const claims = await decodePayload(state.split(".")[0] ?? "");
  return typeof claims?.providerId === "string" ? claims.providerId : "";
}

export async function verifyOAuthStateClaims(state: string, secret: string): Promise<Record<string, unknown> | undefined> {
  if (!state || state.length > MAX_STATE_LENGTH) return undefined;
  const [payload, signature] = state.split(".");
  if (!payload || !signature) return undefined;
  const expected = `${payload}.${base64UrlEncodeValue(await hmacBytes("SHA-256", secret, payload))}`;
  if (!timingSafeEqual(expected, state)) return undefined;
  const claims = await decodePayload(payload);
  return claims && typeof claims.expiresAt === "number" && claims.expiresAt >= Date.now() ? claims : undefined;
}
