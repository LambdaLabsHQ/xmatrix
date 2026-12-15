import { isAppShellPath } from "@/lib/app-shell-route";
import type { Metadata } from "./metadata";

export const documents = {
  "/login": {},
  "/login/password": { title: "Sign in with password", referrer: "no-referrer", robots: { index: false, follow: false } },
  "/reset-password": { title: "Choose a password", referrer: "no-referrer", robots: { index: false, follow: false } },
  "/upgrade-required": {
    title: "Update required — xMatrix",
    robots: { index: false, follow: false },
  },
  "/billing": {},
  "/console": {},
  "/account/delete": {},
  "/oauth/authorize": { title: "Sign in · xMatrix", referrer: "no-referrer" },
  "/oauth/consent": { title: "Allow access · xMatrix", referrer: "no-referrer" },
  "/connect/github": { title: "Connect GitHub · xMatrix", referrer: "no-referrer" },
  "/connect/wecom": { title: "Connect WeCom · xMatrix", referrer: "no-referrer" },
  "/connect/dingtalk": { title: "Connect DingTalk · xMatrix", referrer: "no-referrer" },
  "/connect/sentry": { title: "Connect Sentry · xMatrix", referrer: "no-referrer" },
  "/connect/slack": { title: "Connect Slack · xMatrix", referrer: "no-referrer" },
  "/connect/oauth": { title: "Connect an app · xMatrix", referrer: "no-referrer" },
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
    /^\/spaces\/(?:join|invite)\/[^/]+$/u.test(pathname)) return {};
  return undefined;
}
