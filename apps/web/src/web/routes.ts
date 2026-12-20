import { isAppShellPath } from "@/lib/app-shell-route";
import type { Metadata } from "./metadata";

const NOINDEX = { index: false, follow: false } as const;

export const documents = {
  "/login": { title: "Sign in — xMatrix", robots: NOINDEX },
  "/login/password": { title: "Sign in with password", referrer: "no-referrer", robots: NOINDEX },
  "/reset-password": { title: "Choose a password", referrer: "no-referrer", robots: NOINDEX },
  "/upgrade-required": {
    title: "Update required — xMatrix",
    robots: NOINDEX,
  },
  "/billing": { title: "Billing — xMatrix", robots: NOINDEX },
  "/console": { title: "Console — xMatrix", robots: NOINDEX },
  "/account/delete": { title: "Delete account — xMatrix", robots: NOINDEX },
  "/oauth/authorize": { title: "Sign in · xMatrix", referrer: "no-referrer", robots: NOINDEX },
  "/oauth/consent": { title: "Allow access · xMatrix", referrer: "no-referrer", robots: NOINDEX },
  "/connect/github": { title: "Connect GitHub · xMatrix", referrer: "no-referrer", robots: NOINDEX },
  "/connect/wecom": { title: "Connect WeCom · xMatrix", referrer: "no-referrer", robots: NOINDEX },
  "/connect/dingtalk": { title: "Connect DingTalk · xMatrix", referrer: "no-referrer", robots: NOINDEX },
  "/connect/sentry": { title: "Connect Sentry · xMatrix", referrer: "no-referrer", robots: NOINDEX },
  "/connect/slack": { title: "Connect Slack · xMatrix", referrer: "no-referrer", robots: NOINDEX },
  "/connect/oauth": { title: "Connect an app · xMatrix", referrer: "no-referrer", robots: NOINDEX },
} satisfies Record<string, Metadata>;

const publishedRedirects = new Map([
  ["/agents", "/app?view=agents"], ["/analytics", "/app"], ["/channels", "/app?view=messages"],
  ["/dashboard", "/app"], ["/logs", "/app?view=activity"], ["/security", "/app"],
  ["/settings", "/app?view=settings"], ["/team", "/app?view=team"], ["/import", "/app?view=import"],
]);

/** Older native clients and bookmarks still open these addresses. */
export function applicationRedirect({ pathname, search }: URL) {
  const published = publishedRedirects.get(pathname);
  if (published) return published;
  const short = /^\/channels\/([^/]+)$/u.exec(pathname);
  if (short) return `/app?channel=${encodeURIComponent(decodeURIComponent(short[1]))}`;
  if (isAppShellPath(pathname)) return;
  const legacy = /^\/app\/([^/]+)\/([^/]+)$/u.exec(pathname);
  if (!legacy) return;
  const base = `/app/${encodeURIComponent(decodeURIComponent(legacy[1]))}`;
  const view = decodeURIComponent(legacy[2]);
  if (view === "roles") return `${base}/agents${search}`;
  if (view === "direct") return `${base}/channels`;
  if (view === "analytics") return `${base}/more`;
  return `${base}/channels/${encodeURIComponent(view)}`;
}

export function appDocument(pathname: string): Metadata | undefined {
  if (Object.hasOwn(documents, pathname)) return documents[pathname as keyof typeof documents];
  if (isAppShellPath(pathname) || pathname === "/workspace" ||
    /^\/spaces\/(?:join|invite)\/[^/]+$/u.test(pathname)) return { robots: NOINDEX };
  return undefined;
}
