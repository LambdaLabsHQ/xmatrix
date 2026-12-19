/**
 * Where a new account came from: the referring domain, `?ref=` / `utm_*`
 * campaign tags, and the ad network inferred from click parameters (`twclid` ->
 * `x`, `gclid`/`gbraid`/`wbraid` -> `google`). Never keeps a full URL, a path,
 * or a raw per-click identifier.
 *
 * Nothing is written to the person's device for this. The Web holds the
 * values in page memory and carries them across its own hops in the URL
 * (`xm_src`, `ref`, `utm_*`, `xm_paid`): across marketing pages, into `/login`,
 * and through sign-in to the new account's signed-in landing page, which sends
 * them to the Hub once.
 */

/** The query parameter that carries the referring domain between our own hops. */
export const SIGNUP_SOURCE_HOST_PARAM = "xm_src";
/** The link tag a post or page adds, such as `?ref=x`. */
export const SIGNUP_SOURCE_REF_PARAM = "ref";
/** Campaign query parameters kept alongside `xm_src` and `ref`. */
export const SIGNUP_SOURCE_UTM_SOURCE_PARAM = "utm_source";
export const SIGNUP_SOURCE_UTM_MEDIUM_PARAM = "utm_medium";
export const SIGNUP_SOURCE_UTM_CAMPAIGN_PARAM = "utm_campaign";
export const SIGNUP_SOURCE_UTM_CONTENT_PARAM = "utm_content";
/** Carried ad-network marker derived from paid click params (never the raw click ID). */
export const SIGNUP_SOURCE_PAID_CLICK_PARAM = "xm_paid";
/** What `host` says when the person arrived with no outside referrer. */
export const SIGNUP_SOURCE_DIRECT = "direct";

/** Ad networks recognized from paid click query parameters. */
export const SIGNUP_PAID_CLICK_NETWORKS = ["x", "google"] as const;
export type SignupPaidClick = (typeof SIGNUP_PAID_CLICK_NETWORKS)[number];

/** Our own sites: a hop between them is not where a person came from. */
const OWN_HOSTS = ["xmatrix.sh", "xmatrix.page"];

/** `POST /api/me/signup-source`: recorded once, on a new account, if still empty. */
export interface SignupSource {
  /** The referring site's domain without `www.`, or `direct`. */
  host: string;
  /** The link's `ref` tag, or null. */
  ref: string | null;
  /** Campaign `utm_source` tag, or null. */
  utmSource?: string | null;
  /** Campaign `utm_medium` tag, or null. */
  utmMedium?: string | null;
  /** Campaign `utm_campaign` tag, or null. */
  utmCampaign?: string | null;
  /** Campaign `utm_content` tag, or null. */
  utmContent?: string | null;
  /** Ad network inferred from paid click params (`twclid` -> `x`, `gclid`/`gbraid`/`wbraid` -> `google`), or null. */
  paidClick?: SignupPaidClick | null;
}

const HOST_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/u;
const REF_PATTERN = /^[a-z0-9_-]{1,32}$/u;
const UTM_PATTERN = /^[a-z0-9._-]{1,64}$/u;

/** A referring domain as stored, or null when it is not one. */
export function normalizeSignupSourceHost(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const host = value.trim().toLowerCase().replace(/^www\./u, "");
  if (host === SIGNUP_SOURCE_DIRECT) return host;
  return host.length <= 64 && HOST_PATTERN.test(host) ? host : null;
}

/** A link tag as stored, or null when it is not one. */
export function normalizeSignupSourceRef(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const ref = value.trim().toLowerCase();
  return REF_PATTERN.test(ref) ? ref : null;
}

/** A UTM campaign tag as stored, or null when it is not one. */
export function normalizeSignupSourceUtm(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const tag = value.trim().toLowerCase();
  return UTM_PATTERN.test(tag) ? tag : null;
}

/** An ad-network paid-click marker as stored, or null when it is not recognized. */
export function normalizeSignupPaidClick(value: unknown): SignupPaidClick | null {
  if (typeof value !== "string") return null;
  const network = value.trim().toLowerCase();
  return (SIGNUP_PAID_CLICK_NETWORKS as readonly string[]).includes(network)
    ? (network as SignupPaidClick)
    : null;
}

/** Whether a host is one of our own sites (or a subdomain of one). */
export function isOwnSignupSourceHost(host: string): boolean {
  return OWN_HOSTS.some((own) => host === own || host.endsWith(`.${own}`));
}

/** Whether a visit carries any non-direct attribution signal. */
export function hasExplicitSignupSource(source: SignupSource): boolean {
  return source.host !== SIGNUP_SOURCE_DIRECT || Boolean(
    source.ref || source.utmSource || source.utmMedium || source.utmCampaign || source.utmContent || source.paidClick,
  );
}

/**
 * Own-origin post-sign-in destinations where carrying signup source in the URL
 * is safe (never an outside app's signed OAuth callback or device-code login).
 */
export function canCarrySignupSourceOnReturn(pathname: string): boolean {
  return pathname === "/app"
    || pathname.startsWith("/app/")
    || pathname === "/billing"
    || pathname === "/console"
    || pathname.startsWith("/spaces/");
}

function paidClickOfParams(params: URLSearchParams): SignupPaidClick | null {
  const carried = normalizeSignupPaidClick(params.get(SIGNUP_SOURCE_PAID_CLICK_PARAM));
  if (carried) return carried;
  if (params.get("twclid")?.trim()) return "x";
  if (params.get("gclid")?.trim() || params.get("gbraid")?.trim() || params.get("wbraid")?.trim()) return "google";
  return null;
}

/**
 * The source of a visit that starts on `location` having come from `referrer`.
 * A value our own hop carried in the URL wins; then an outside referrer's
 * domain; otherwise the visit is direct. A referrer that is one of our sites,
 * or localhost, names no source of its own.
 */
export function signupSourceOfVisit(location: string, referrer: string): SignupSource {
  let params: URLSearchParams;
  try { params = new URL(location).searchParams; } catch { params = new URLSearchParams(); }
  const ref = normalizeSignupSourceRef(params.get(SIGNUP_SOURCE_REF_PARAM));
  const utmSource = normalizeSignupSourceUtm(params.get(SIGNUP_SOURCE_UTM_SOURCE_PARAM));
  const utmMedium = normalizeSignupSourceUtm(params.get(SIGNUP_SOURCE_UTM_MEDIUM_PARAM));
  const utmCampaign = normalizeSignupSourceUtm(params.get(SIGNUP_SOURCE_UTM_CAMPAIGN_PARAM));
  const utmContent = normalizeSignupSourceUtm(params.get(SIGNUP_SOURCE_UTM_CONTENT_PARAM));
  const paidClick = paidClickOfParams(params);
  const extras = { ref, utmSource, utmMedium, utmCampaign, utmContent, paidClick };
  const carried = normalizeSignupSourceHost(params.get(SIGNUP_SOURCE_HOST_PARAM));
  if (carried) return { host: carried, ...extras };
  let referrerHost: string | null = null;
  try { referrerHost = referrer ? normalizeSignupSourceHost(new URL(referrer).hostname) : null; } catch { /* none */ }
  if (referrerHost && referrerHost !== SIGNUP_SOURCE_DIRECT && !isOwnSignupSourceHost(referrerHost)) {
    return { host: referrerHost, ...extras };
  }
  return { host: SIGNUP_SOURCE_DIRECT, ...extras };
}

/** The request body, validated; null when it names no source. */
export function parseSignupSource(value: unknown): SignupSource | null {
  if (!value || typeof value !== "object") return null;
  const record = value as {
    host?: unknown;
    ref?: unknown;
    utmSource?: unknown;
    utmMedium?: unknown;
    utmCampaign?: unknown;
    utmContent?: unknown;
    paidClick?: unknown;
  };
  const host = normalizeSignupSourceHost(record.host);
  if (!host) return null;
  return {
    host,
    ref: record.ref === null || record.ref === undefined ? null : normalizeSignupSourceRef(record.ref),
    utmSource: record.utmSource === null || record.utmSource === undefined ? null : normalizeSignupSourceUtm(record.utmSource),
    utmMedium: record.utmMedium === null || record.utmMedium === undefined ? null : normalizeSignupSourceUtm(record.utmMedium),
    utmCampaign: record.utmCampaign === null || record.utmCampaign === undefined ? null : normalizeSignupSourceUtm(record.utmCampaign),
    utmContent: record.utmContent === null || record.utmContent === undefined ? null : normalizeSignupSourceUtm(record.utmContent),
    paidClick: record.paidClick === null || record.paidClick === undefined ? null : normalizeSignupPaidClick(record.paidClick),
  };
}

/** `url` with the source added, so it survives a hop to another of our pages. */
export function withSignupSource(url: string, source: SignupSource): string {
  let target: URL;
  try { target = new URL(url); } catch { return url; }
  target.searchParams.set(SIGNUP_SOURCE_HOST_PARAM, source.host);
  if (source.ref) target.searchParams.set(SIGNUP_SOURCE_REF_PARAM, source.ref);
  if (source.utmSource) target.searchParams.set(SIGNUP_SOURCE_UTM_SOURCE_PARAM, source.utmSource);
  if (source.utmMedium) target.searchParams.set(SIGNUP_SOURCE_UTM_MEDIUM_PARAM, source.utmMedium);
  if (source.utmCampaign) target.searchParams.set(SIGNUP_SOURCE_UTM_CAMPAIGN_PARAM, source.utmCampaign);
  if (source.utmContent) target.searchParams.set(SIGNUP_SOURCE_UTM_CONTENT_PARAM, source.utmContent);
  if (source.paidClick) target.searchParams.set(SIGNUP_SOURCE_PAID_CLICK_PARAM, source.paidClick);
  return target.toString();
}
