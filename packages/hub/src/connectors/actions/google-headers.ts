import { describeGoogleError } from "../google-provider-error";
import { providerJson, ProviderRequestError } from "../http";

export function googleHeaders(credentials: Readonly<Record<string, string>>, product = "Google Docs & Drive"): Record<string, string> {
  const token = credentials.oauthToken;
  if (!token || token.length > 16_384 || /\s/u.test(token)) {
    throw new ProviderRequestError(401, `Connect ${product} with OAuth first`);
  }
  return { authorization: `Bearer ${token}` };
}

export function googleJson(
  credentials: Readonly<Record<string, string>>,
  product: string,
  url: string | URL,
  init: { method?: string; json?: unknown; headers?: Record<string, string>; googleError?: boolean } = {},
): Promise<Record<string, unknown>> {
  return providerJson(url, {
    ...(init.method ? { method: init.method } : {}),
    ...(init.json !== undefined ? { json: init.json } : {}),
    ...(init.googleError ? { describeError: describeGoogleError } : {}),
    headers: { ...googleHeaders(credentials, product), ...init.headers },
  });
}
