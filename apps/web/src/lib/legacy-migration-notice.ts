import {
  compareClientVersions,
  type ClientCompatibilityAdvisory,
  type DesktopUpdateStatus,
} from "@xmatrix/protocol";
import { APP_STORE_URL, CHROME_WEB_STORE_URL, GOOGLE_PLAY_URL } from "@/lib/app-stores";
import type { DesktopContext } from "@/lib/desktop/bridge";
import {
  DESKTOP_BROKEN_UPDATER_DESCRIPTION,
  desktopUpdaterNeedsManualReinstall,
} from "@/lib/desktop/updater-recovery";
import { readScopedStorage, writeScopedStorage } from "@/lib/user-space-local-state";

const LEGACY_HOST_QUERY_PARAM = "xmatrix_legacy_host";
const LEGACY_HOST_VISIT_STORAGE_KEY = "xmatrix:legacy-host-visit:v1";
const LEGACY_NOTICE_DISMISSED_PREFIX = "xmatrix:legacy-notice-dismissed:v1:";
const LEGACY_HOST_VISIT_TTL_MS = 15 * 60_000;
const LEGACY_NOTICE_DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60_000;

const LEGACY_CANONICAL_HOSTS: Readonly<Record<string, string>> = Object.freeze({
  "xmatrix.sh": "xmatrix.page",
  "www.xmatrix.sh": "xmatrix.page",
  "beta.xmatrix.sh": "beta.xmatrix.page",
});

type WorkspaceMigrationNotice =
  | {
      kind: "desktop-update";
      id: string;
      message: string;
      targetVersion?: string;
      legacyHost: string | null;
      requiresManualReinstall?: boolean;
    }
  | {
      kind: "ios-update";
      id: string;
      message: string;
      actionLabel: string;
      actionUrl: string;
    }
  | {
      kind: "android-update";
      id: string;
      message: string;
      actionLabel: string;
      actionUrl: string;
    }
  | {
      kind: "extension-update";
      id: string;
      message: string;
      actionLabel: string;
      actionUrl: string;
    }
  | {
      kind: "browser-bookmark";
      id: string;
      legacyHost: string;
      canonicalHost: string;
      message: string;
    };

function normalizeLegacyHost(host: string | null | undefined): string | null {
  if (!host) return null;
  const normalized = host.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(LEGACY_CANONICAL_HOSTS, normalized)
    ? normalized
    : null;
}

function canonicalHostForLegacyHost(host: string | null | undefined): string | null {
  const normalized = normalizeLegacyHost(host);
  return normalized ? LEGACY_CANONICAL_HOSTS[normalized] ?? null : null;
}

function legacyHostFromUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return normalizeLegacyHost(new URL(value).hostname);
  } catch {
    return null;
  }
}

export function canonicalUrlForLegacyLocation(href: string): {
  legacyHost: string;
  canonicalHost: string;
  canonicalHref: string;
} | null {
  try {
    const parsed = new URL(href);
    const legacyHost = normalizeLegacyHost(parsed.hostname);
    const canonicalHost = canonicalHostForLegacyHost(legacyHost);
    if (!legacyHost || !canonicalHost) return null;
    parsed.protocol = "https:";
    parsed.hostname = canonicalHost;
    parsed.port = "";
    parsed.searchParams.delete(LEGACY_HOST_QUERY_PARAM);
    return { legacyHost, canonicalHost, canonicalHref: parsed.href };
  } catch {
    return null;
  }
}

export function stripLegacyHostQueryParam(href: string): {
  legacyHost: string | null;
  cleanedPath: string | null;
} {
  try {
    const parsed = new URL(href);
    if (!parsed.searchParams.has(LEGACY_HOST_QUERY_PARAM)) {
      return { legacyHost: null, cleanedPath: null };
    }
    const legacyHost = normalizeLegacyHost(parsed.searchParams.get(LEGACY_HOST_QUERY_PARAM));
    parsed.searchParams.delete(LEGACY_HOST_QUERY_PARAM);
    const search = parsed.searchParams.toString();
    const cleanedPath = `${parsed.pathname}${search ? `?${search}` : ""}${parsed.hash}`;
    return { legacyHost, cleanedPath };
  } catch {
    return { legacyHost: null, cleanedPath: null };
  }
}

function readStoredLegacyHostVisit(now: number): string | null {
  const raw = readScopedStorage(LEGACY_HOST_VISIT_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { host?: unknown; seenAt?: unknown } | null;
    const host = typeof parsed?.host === "string" ? normalizeLegacyHost(parsed.host) : null;
    const seenAt = typeof parsed?.seenAt === "number" ? parsed.seenAt : NaN;
    if (!host || !Number.isFinite(seenAt)) return null;
    if (now - seenAt < 0 || now - seenAt > LEGACY_HOST_VISIT_TTL_MS) return null;
    return host;
  } catch {
    return null;
  }
}

function recordLegacyHostVisit(host: string, now: number): void {
  writeScopedStorage(LEGACY_HOST_VISIT_STORAGE_KEY, JSON.stringify({ host, seenAt: now }));
}

/**
 * Captures a one-shot legacy `.sh` entry signal (from the 302 query param or
 * cross-origin referrer), strips the internal query param from the address bar,
 * and returns the remembered legacy host while within the short session window.
 */
export function captureLegacyHostVisit(now = Date.now()): string | null {
  if (typeof window === "undefined") return null;
  const { legacyHost: fromQuery, cleanedPath } = stripLegacyHostQueryParam(window.location.href);
  if (cleanedPath !== null && typeof window.history?.replaceState === "function") {
    try {
      window.history.replaceState(window.history.state, "", cleanedPath);
    } catch { /* ignore history restrictions */ }
  }
  if (fromQuery) {
    recordLegacyHostVisit(fromQuery, now);
    return fromQuery;
  }
  const onLegacyNow = normalizeLegacyHost(window.location.hostname);
  if (!onLegacyNow && typeof document !== "undefined") {
    const fromReferrer = legacyHostFromUrl(document.referrer);
    if (fromReferrer) {
      recordLegacyHostVisit(fromReferrer, now);
      return fromReferrer;
    }
  }
  return readStoredLegacyHostVisit(now);
}

export function isLegacyNoticeDismissed(noticeId: string, now = Date.now()): boolean {
  const raw = readScopedStorage(`${LEGACY_NOTICE_DISMISSED_PREFIX}${noticeId}`);
  if (!raw) return false;
  const dismissedAt = Number(raw);
  if (!Number.isFinite(dismissedAt)) return false;
  return now >= dismissedAt && now - dismissedAt < LEGACY_NOTICE_DISMISS_COOLDOWN_MS;
}

export function dismissLegacyNotice(noticeId: string, now = Date.now()): void {
  writeScopedStorage(`${LEGACY_NOTICE_DISMISSED_PREFIX}${noticeId}`, String(now));
}

interface WorkspaceMigrationNoticeInput {
  hasNativeBridge: boolean;
  bridgeClient?: string;
  bridgePlatform?: string;
  desktopContext: Pick<DesktopContext, "client" | "platform" | "version" | "startUrl"> | null;
  desktopUpdateStatus: DesktopUpdateStatus | null;
  latestDesktopVersion?: string;
  advisory?: ClientCompatibilityAdvisory;
  isExtension: boolean;
  legacyHostVisit: string | null;
}

export function resolveWorkspaceMigrationNotice(
  input: WorkspaceMigrationNoticeInput,
): WorkspaceMigrationNotice | null {
  if (input.isExtension) {
    if (!input.advisory) return null;
    return {
      kind: "extension-update",
      id: `extension-update:${input.advisory.recommendedVersion}`,
      message: input.advisory.message,
      actionLabel: "Update extension",
      actionUrl: CHROME_WEB_STORE_URL,
    };
  }

  if (input.hasNativeBridge) {
    const clientKind = (input.desktopContext?.client || input.bridgeClient || input.desktopContext?.platform || input.bridgePlatform || "").toLowerCase();
    const legacyStartHost = legacyHostFromUrl(input.desktopContext?.startUrl);
    if (clientKind === "ios") {
      if (!input.advisory) return null;
      return {
        kind: "ios-update",
        id: `ios-update:${input.advisory.recommendedVersion}`,
        message: legacyStartHost
          ? `This iOS app still opens via ${legacyStartHost}. Update on the App Store to connect directly to ${canonicalHostForLegacyHost(legacyStartHost) ?? "xmatrix.page"}.`
          : input.advisory.message,
        actionLabel: "Update on App Store",
        actionUrl: APP_STORE_URL,
      };
    }
    if (clientKind === "android") {
      if (!input.advisory) return null;
      return {
        kind: "android-update",
        id: `android-update:${input.advisory.recommendedVersion}`,
        message: legacyStartHost
          ? `This Android app still opens via ${legacyStartHost}. Update on Google Play to connect directly to ${canonicalHostForLegacyHost(legacyStartHost) ?? "xmatrix.page"}.`
          : input.advisory.message,
        actionLabel: "Update on Google Play",
        actionUrl: GOOGLE_PLAY_URL,
      };
    }
    const updaterHasUpdate = input.desktopUpdateStatus?.state === "available"
      || input.desktopUpdateStatus?.state === "downloading"
      || input.desktopUpdateStatus?.state === "downloaded";
    const hasNewerChannelRelease = Boolean(
      input.desktopContext?.version
      && input.latestDesktopVersion
      && compareClientVersions(input.desktopContext.version, input.latestDesktopVersion) === -1,
    );
    const needsManualReinstall = desktopUpdaterNeedsManualReinstall({
      version: input.desktopContext?.version,
      status: input.desktopUpdateStatus,
      latestVersion: input.latestDesktopVersion,
    });
    if (needsManualReinstall || input.advisory || (legacyStartHost && (updaterHasUpdate || hasNewerChannelRelease))) {
      const targetVersion = input.desktopUpdateStatus?.version
        || input.latestDesktopVersion
        || input.advisory?.recommendedVersion;
      const canonical = canonicalHostForLegacyHost(legacyStartHost) ?? "xmatrix.page";
      return {
        kind: "desktop-update",
        id: needsManualReinstall
          ? `desktop-reinstall:${targetVersion ?? "latest"}`
          : `desktop-update:${targetVersion ?? "latest"}`,
        targetVersion,
        legacyHost: legacyStartHost,
        requiresManualReinstall: needsManualReinstall || undefined,
        message: needsManualReinstall
          ? DESKTOP_BROKEN_UPDATER_DESCRIPTION
          : legacyStartHost
            ? `This desktop app still opens via ${legacyStartHost}. Update to connect directly to ${canonical}.`
            : input.advisory!.message,
      };
    }
    return null;
  }

  const canonicalHost = canonicalHostForLegacyHost(input.legacyHostVisit);
  if (input.legacyHostVisit && canonicalHost) {
    return {
      kind: "browser-bookmark",
      id: `browser-bookmark:${input.legacyHostVisit}`,
      legacyHost: input.legacyHostVisit,
      canonicalHost,
      message: `xMatrix has moved from ${input.legacyHostVisit} to ${canonicalHost}. Update your bookmark to open it directly.`,
    };
  }
  return null;
}
