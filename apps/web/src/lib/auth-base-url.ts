import { DEFAULT_HUB_URL, trimEnd } from "@xmatrix/protocol";

/** Shared by the app shell and the browser session client. */
export function authBaseUrl(): string {
  return (
    trimEnd(process.env.NEXT_PUBLIC_AUTH_BASE_URL?.trim() ?? "", "/") ||
    trimEnd(process.env.NEXT_PUBLIC_XMATRIX_HUB_URL?.trim() ?? "", "/") ||
    DEFAULT_HUB_URL
  );
}
