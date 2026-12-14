const DEFAULT_HUB_ORIGIN = "https://xmatrix-hub.xmatrix.sh";

function parseOrigin(rawValue) {
  let parsed;
  try {
    parsed = new URL(rawValue);
  } catch {
    throw new Error("The configured Hub URL must be an absolute HTTP(S) origin");
  }
  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    parsed.username || parsed.password || parsed.pathname !== "/" ||
    parsed.search || parsed.hash
  ) {
    throw new Error("The configured Hub URL must be an absolute HTTP(S) origin");
  }
  return parsed.origin;
}

export function configuredHubOrigin(environment = process.env) {
  const rawHubUrl =
    environment.NEXT_PUBLIC_AUTH_BASE_URL ||
    environment.NEXT_PUBLIC_XMATRIX_HUB_URL ||
    DEFAULT_HUB_ORIGIN;
  return parseOrigin(rawHubUrl);
}

// Uploaded profile photos stay on the API Hub (and any transition Hub origins)
// when sign-in or client traffic moves to a separate origin.
export function configuredHubImageSources(environment = process.env) {
  const primary = configuredHubOrigin(environment);
  const api = parseOrigin(environment.NEXT_PUBLIC_XMATRIX_HUB_URL || primary);
  const sources = [primary];
  const seen = new Set([primary]);
  const extraOrigins = [
    api,
    ...(environment.NEXT_PUBLIC_LEGACY_HUB_ORIGINS || "")
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => parseOrigin(entry)),
  ];
  for (const origin of extraOrigins) {
    if (seen.has(origin)) continue;
    seen.add(origin);
    sources.push(`${origin}/api/avatars/`);
  }
  return sources;
}

/**
 * Every Hub/Auth origin the Web's CSP must permit in `connect-src`: when
 * browser auth uses a dedicated origin (`NEXT_PUBLIC_AUTH_BASE_URL`, e.g.
 * `https://auth.xmatrix.page`) alongside the API Hub (`NEXT_PUBLIC_XMATRIX_HUB_URL`),
 * both origins are included.
 */
export function configuredHubConnectSources(hubOrigin, environment) {
  const origins = new Set([parseOrigin(hubOrigin)]);
  if (environment?.NEXT_PUBLIC_AUTH_BASE_URL) origins.add(parseOrigin(environment.NEXT_PUBLIC_AUTH_BASE_URL));
  if (environment?.NEXT_PUBLIC_XMATRIX_HUB_URL) origins.add(parseOrigin(environment.NEXT_PUBLIC_XMATRIX_HUB_URL));
  const sources = [];
  for (const origin of origins) {
    const url = new URL(origin);
    sources.push(url.origin, `${url.protocol === "http:" ? "ws" : "wss"}://${url.host}`);
  }
  return sources;
}
