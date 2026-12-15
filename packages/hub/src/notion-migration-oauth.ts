import { appViewSelectionQuery, type NotionImportOAuthCompleteResponse } from "@xmatrix/protocol";
import type { AuthUser } from "./auth";
import { providerJson, ProviderRequestError } from "./connectors/http";
import { oauthClient, oauthRedirectUri, type OAuthClient } from "./connectors/oauth";
import { signOAuthState, verifyOAuthStateClaims } from "./connectors/oauth-state";
import { appOrigin, appOrigins } from "./deployment-origins";
import { connectorHubOrigin } from "./index-shared";
import { NotionMigrationError } from "./notion-migration-media";
import { base64UrlDecodeBytes, base64UrlEncodeValue } from "./relay-v2-primitives";
import type { Env } from "./types";

/** Distinct OAuth state purpose so Notion import states never cross into Space connector flows. */
export const NOTION_IMPORT_STATE_PURPOSE = "notion_import";

const STATE_TTL_MS = 10 * 60_000;
const SESSION_TTL_MS = 2 * 60 * 60_000;
const SESSION_PREFIX = "nis1.";
const SESSION_IV_BYTES = 12;
const DEFAULT_RETURN_PATH = `/app?view=team&${appViewSelectionQuery("team", "new").toString()}`;

export interface VerifiedNotionImportOAuthState {
  readonly client: OAuthClient;
  readonly userId: string;
  readonly returnPath: string;
  readonly beta?: boolean;
  readonly desktop?: boolean;
}

export interface NotionImportSessionPayload {
  readonly v: 1;
  readonly userId: string;
  readonly accessToken: string;
  readonly workspaceId: string | null;
  readonly workspaceName: string | null;
  readonly expiresAt: number;
}

export interface NotionOAuthTokenExchangeResult {
  readonly accessToken: string;
  readonly workspaceId: string | null;
  readonly workspaceName: string | null;
}

function notionOAuthClientOrThrow(env: Env): OAuthClient {
  const client = oauthClient(env, "notion");
  if (!client) {
    throw new NotionMigrationError(
      "notion_oauth_not_configured",
      404,
      "One-click Notion import is not configured on this server",
    );
  }
  return client;
}

/** Keeps the OAuth return target strictly inside `/app` on xMatrix (blocks open redirects). */
export function sanitizeNotionImportReturnPath(raw: unknown): string {
  if (typeof raw !== "string") return DEFAULT_RETURN_PATH;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512 || !trimmed.startsWith("/app") || trimmed.startsWith("//")) {
    return DEFAULT_RETURN_PATH;
  }
  try {
    const parsed = new URL(trimmed, "https://xmatrix.invalid");
    if (parsed.origin !== "https://xmatrix.invalid" || !parsed.pathname.startsWith("/app")) {
      return DEFAULT_RETURN_PATH;
    }
    // Strip transient import query flags so repeated attempts never accumulate duplicates.
    parsed.searchParams.delete("notionImport");
    const search = parsed.searchParams.toString();
    return search ? `${parsed.pathname}?${search}` : parsed.pathname;
  } catch {
    return DEFAULT_RETURN_PATH;
  }
}

export function notionImportReturnOrigin(env: Env, flags: { readonly beta?: boolean }): string {
  return flags.beta && env.APP_BETA_URL?.trim() ? appOrigins(env)[1]! : appOrigin(env);
}

export function notionImportReturnUrl(
  env: Env,
  flags: { readonly beta?: boolean; readonly returnPath: string },
  outcome: "ready" | "cancelled",
): string {
  const url = new URL(sanitizeNotionImportReturnPath(flags.returnPath), notionImportReturnOrigin(env, flags));
  url.searchParams.set("notionImport", outcome);
  return url.toString();
}

/**
 * Starts a Space-independent Notion OAuth flow for any signed-in human (including
 * accounts with zero Spaces), reusing the Hub's registered `/api/connectors/oauth/callback`.
 */
export async function startNotionImportOAuth(
  env: Env,
  request: Request,
  user: AuthUser,
  input: {
    readonly returnOrigin?: string;
    readonly returnPath?: string;
    readonly desktop?: boolean;
    readonly now?: number;
  } = {},
): Promise<{ readonly url: string }> {
  const client = notionOAuthClientOrThrow(env);
  const redirectUri = oauthRedirectUri(connectorHubOrigin(env, request));
  const beta = typeof input.returnOrigin === "string" && appOrigins(env).slice(1).includes(input.returnOrigin);
  const returnPath = sanitizeNotionImportReturnPath(input.returnPath);
  const claims: Record<string, unknown> = {
    providerId: "notion",
    purpose: NOTION_IMPORT_STATE_PURPOSE,
    spaceId: "",
    userId: user.id,
    nonce: crypto.randomUUID(),
    expiresAt: (input.now ?? Date.now()) + STATE_TTL_MS,
    rp: returnPath,
    ...(beta ? { b: 1 } : {}),
    ...(input.desktop ? { d: 1 } : {}),
  };
  const state = await signOAuthState(claims, client.clientSecret);
  const url = new URL(client.manifest.oauth.authorizeUrl);
  url.searchParams.set("client_id", client.clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  for (const [key, value] of Object.entries(client.manifest.oauth.extraAuthorizeParams ?? {})) {
    url.searchParams.set(key, value);
  }
  return { url: url.toString() };
}

/**
 * Verifies a signed state minted by `startNotionImportOAuth`. Returns undefined for
 * regular Space-connector states, forged states, or expired states.
 */
export async function verifyNotionImportOAuthState(
  env: Env,
  state: string,
): Promise<VerifiedNotionImportOAuthState | undefined> {
  if (!state || state.length > 4_096) return undefined;
  const client = oauthClient(env, "notion");
  if (!client) return undefined;
  const claims = await verifyOAuthStateClaims(state, client.clientSecret);
  if (
    !claims
    || claims.providerId !== "notion"
    || claims.purpose !== NOTION_IMPORT_STATE_PURPOSE
    || typeof claims.userId !== "string"
    || !claims.userId.trim()
  ) {
    return undefined;
  }
  return {
    client,
    userId: claims.userId,
    returnPath: sanitizeNotionImportReturnPath(claims.rp),
    ...(claims.b === 1 ? { beta: true } : {}),
    ...(claims.d === 1 ? { desktop: true } : {}),
  };
}

async function importSessionKey(secret: string): Promise<CryptoKey> {
  const material = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`xmatrix-notion-import-session:v1:${secret}`),
  );
  return crypto.subtle.importKey("raw", material, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

/**
 * Encrypts a short-lived Notion access token into an authenticated opaque session token
 * bound to `userId`, so the browser never holds plaintext Notion credentials and no Space
 * is required prior to choosing the migration destination.
 */
export async function sealNotionImportSession(
  env: Env,
  input: {
    readonly userId: string;
    readonly accessToken: string;
    readonly workspaceId: string | null;
    readonly workspaceName: string | null;
    readonly now?: number;
  },
): Promise<string> {
  const client = notionOAuthClientOrThrow(env);
  const payload: NotionImportSessionPayload = {
    v: 1,
    userId: input.userId,
    accessToken: input.accessToken,
    workspaceId: input.workspaceId,
    workspaceName: input.workspaceName,
    expiresAt: (input.now ?? Date.now()) + SESSION_TTL_MS,
  };
  const key = await importSessionKey(client.clientSecret);
  const iv = crypto.getRandomValues(new Uint8Array(SESSION_IV_BYTES));
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext));
  const packed = new Uint8Array(iv.byteLength + ciphertext.byteLength);
  packed.set(iv, 0);
  packed.set(ciphertext, iv.byteLength);
  return `${SESSION_PREFIX}${base64UrlEncodeValue(packed)}`;
}

/** Decrypts and validates a sealed Notion import session for `expectedUserId`. */
export async function unsealNotionImportSession(
  env: Env,
  sealed: string,
  expectedUserId: string,
  now = Date.now(),
): Promise<NotionImportSessionPayload> {
  const expired = () => new NotionMigrationError(
    "notion_session_expired",
    401,
    "Your Notion import session expired. Click Import from Notion to authorize again.",
  );
  if (typeof sealed !== "string" || !sealed.startsWith(SESSION_PREFIX) || sealed.length > 8_192) {
    throw expired();
  }
  const client = oauthClient(env, "notion");
  if (!client) throw expired();
  try {
    const packed = base64UrlDecodeBytes(sealed.slice(SESSION_PREFIX.length));
    if (packed.byteLength <= SESSION_IV_BYTES + 16) throw expired();
    const iv = packed.slice(0, SESSION_IV_BYTES);
    const ciphertext = packed.slice(SESSION_IV_BYTES);
    const key = await importSessionKey(client.clientSecret);
    const plainBytes = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext));
    const parsed = JSON.parse(new TextDecoder().decode(plainBytes)) as Partial<NotionImportSessionPayload>;
    if (
      parsed.v !== 1
      || typeof parsed.userId !== "string"
      || parsed.userId !== expectedUserId
      || typeof parsed.accessToken !== "string"
      || !parsed.accessToken.trim()
      || typeof parsed.expiresAt !== "number"
      || parsed.expiresAt < now
    ) {
      throw expired();
    }
    return {
      v: 1,
      userId: parsed.userId,
      accessToken: parsed.accessToken,
      workspaceId: typeof parsed.workspaceId === "string" && parsed.workspaceId.trim() ? parsed.workspaceId.trim() : null,
      workspaceName: typeof parsed.workspaceName === "string" && parsed.workspaceName.trim() ? parsed.workspaceName.trim() : null,
      expiresAt: parsed.expiresAt,
    };
  } catch (error) {
    if (error instanceof NotionMigrationError) throw error;
    throw expired();
  }
}

async function defaultExchangeNotionCode(
  client: OAuthClient,
  code: string,
  redirectUri: string,
): Promise<NotionOAuthTokenExchangeResult> {
  const payload = await providerJson(client.manifest.oauth.tokenUrl, {
    method: "POST",
    headers: {
      authorization: `Basic ${btoa(`${client.clientId}:${client.clientSecret}`)}`,
    },
    json: {
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
    },
  });
  const accessToken = typeof payload.access_token === "string" ? payload.access_token.trim() : "";
  if (!accessToken) {
    throw new ProviderRequestError(400, "Notion did not issue an access token");
  }
  const workspaceId = typeof payload.workspace_id === "string" && payload.workspace_id.trim()
    ? payload.workspace_id.trim()
    : null;
  const workspaceName = typeof payload.workspace_name === "string" && payload.workspace_name.trim()
    ? payload.workspace_name.trim()
    : null;
  return { accessToken, workspaceId, workspaceName };
}

/**
 * Completes the standalone Notion import OAuth flow for the signed-in human who started it.
 * Never creates a Space or writes pages; cancellation returns cleanly with zero side effects.
 */
export async function completeNotionImportOAuth(
  env: Env,
  request: Request,
  user: AuthUser,
  input: {
    readonly state?: string;
    readonly code?: string;
    readonly error?: string;
  },
  deps: {
    readonly exchangeCode?: typeof defaultExchangeNotionCode;
    readonly now?: number;
  } = {},
): Promise<NotionImportOAuthCompleteResponse> {
  const state = typeof input.state === "string" ? input.state.trim() : "";
  const verified = state ? await verifyNotionImportOAuthState(env, state) : undefined;
  if (!verified) {
    throw new NotionMigrationError("invalid_oauth_state", 400, "Invalid or expired Notion import request");
  }
  if (verified.userId !== user.id) {
    throw new NotionMigrationError("oauth_user_mismatch", 403, "This Notion import request was started by someone else");
  }
  const code = typeof input.code === "string" ? input.code.trim() : "";
  const oauthError = typeof input.error === "string" ? input.error.trim() : "";
  if (oauthError || !code) {
    return {
      cancelled: true,
      redirect: notionImportReturnUrl(env, verified, "cancelled"),
    };
  }

  const redirectUri = oauthRedirectUri(connectorHubOrigin(env, request));
  const exchange = deps.exchangeCode ?? defaultExchangeNotionCode;
  const granted = await exchange(verified.client, code, redirectUri);
  const importSession = await sealNotionImportSession(env, {
    userId: user.id,
    accessToken: granted.accessToken,
    workspaceId: granted.workspaceId,
    workspaceName: granted.workspaceName,
    now: deps.now,
  });

  return {
    cancelled: false,
    importSession,
    workspaceId: granted.workspaceId,
    workspaceName: granted.workspaceName,
    redirect: notionImportReturnUrl(env, verified, "ready"),
  };
}
