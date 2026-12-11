import { trimEnd } from "@xmatrix/protocol";
import type { Env } from "./types";

/**
 * The Web and Hub origins of this deployment. They come from the deployment
 * profile (`APP_URL`, `HUB_URL`); a Hub without them fails closed instead of
 * sending people to another deployment's origins.
 */
export function deploymentOrigin(value: string | undefined, label: string): URL {
  const raw = trimEnd(value?.trim() ?? "", "/");
  if (!raw) throw new Error(`${label} is not configured`);
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`${label} must be an absolute HTTP(S) origin`);
  }
  if (
    (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
    parsed.username || parsed.password || parsed.pathname !== "/" ||
    parsed.search || parsed.hash || parsed.origin !== raw
  ) {
    throw new Error(`${label} must be an absolute HTTP(S) origin without credentials, path, query, or fragment`);
  }
  return parsed;
}

/** The Web app origin, e.g. for links in mail and redirects after OAuth. */
export function appOrigin(env: Pick<Env, "APP_URL">): string {
  return deploymentOrigin(env.APP_URL, "APP_URL").origin;
}

/** Canonical share/public site origin (e.g. `https://xmatrix.page`), falling back to `APP_URL`. */
export function shareSiteOrigin(env: Pick<Env, "APP_URL" | "SHARE_SITE_URL">): string {
  return env.SHARE_SITE_URL?.trim()
    ? deploymentOrigin(env.SHARE_SITE_URL, "SHARE_SITE_URL").origin
    : appOrigin(env);
}

/**
 * Every Web and share-site origin trusted to identify this deployment's `/p/<seg>` and `/f/<seg>`
 * short links in messages, push notifications, and GitHub pull request descriptions.
 */
export function shareLinkOrigins(env: Pick<Env, "APP_URL" | "APP_BETA_URL" | "SHARE_SITE_URL">): string[] {
  const origins = new Set<string>();
  const tryAdd = (raw: string | undefined, label: string) => {
    if (!raw?.trim()) return;
    try {
      origins.add(deploymentOrigin(raw, label).origin);
    } catch {
      // Ignore unconfigured origins in partial test envs.
    }
  };
  tryAdd(env.APP_URL, "APP_URL");
  tryAdd(env.APP_BETA_URL, "APP_BETA_URL");
  tryAdd(env.SHARE_SITE_URL, "SHARE_SITE_URL");
  if (origins.has("https://xmatrix.sh") || origins.has("https://xmatrix.page")) {
    origins.add("https://xmatrix.sh");
    origins.add("https://www.xmatrix.sh");
    origins.add("https://xmatrix.page");
    origins.add("https://www.xmatrix.page");
  }
  if (origins.has("https://beta.xmatrix.sh") || origins.has("https://beta.xmatrix.page")) {
    origins.add("https://beta.xmatrix.sh");
    origins.add("https://beta.xmatrix.page");
  }
  return [...origins];
}

/**
 * Every Web origin this Hub serves: the stable app and, when the deployment
 * has one, the beta app every beta release deploys. Trust checks accept
 * exactly these; links and redirects still go to `appOrigin`.
 */
export function appOrigins(env: Pick<Env, "APP_URL" | "APP_BETA_URL">): string[] {
  const origins = [appOrigin(env)];
  if (env.APP_BETA_URL?.trim()) origins.push(deploymentOrigin(env.APP_BETA_URL, "APP_BETA_URL").origin);
  return origins;
}

/** The Hub origin: API, webhooks, MCP, connectors, and JWT issuer/audience. */
export function hubAuthBaseUrl(env: Pick<Env, "HUB_URL">): string {
  return deploymentOrigin(env.HUB_URL, "HUB_URL").origin;
}

/**
 * Browser authentication origin for Better Auth cookies and social sign-in
 * callbacks. Uses `AUTH_URL` when the Web app lives on a separate root domain
 * from `HUB_URL` (e.g. `https://auth.xmatrix.page`), falling back to `HUB_URL`.
 */
export function browserAuthBaseUrl(env: Pick<Env, "AUTH_URL" | "HUB_URL">): string {
  return env.AUTH_URL?.trim()
    ? deploymentOrigin(env.AUTH_URL, "AUTH_URL").origin
    : hubAuthBaseUrl(env);
}
