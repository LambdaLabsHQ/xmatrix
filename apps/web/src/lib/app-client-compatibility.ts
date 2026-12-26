"use client";

import {
  CLIENT_COMPATIBILITY_POLICY,
  CLIENT_UPGRADE_REQUIRED_CLOSE_CODE,
  compareClientVersions,
  deriveHumanConnectionUrl,
  evaluateClientCompatibility,
  minimumClientVersionFor,
  parseClientCompatibilityIdentity,
  withClientCompatibilityQuery,
  type ClientCompatibilityDecision,
  type ClientCompatibilityIdentity,
} from "@xmatrix/protocol";
import canonicalVersion from "../../../../version.json" with { type: "json" };
import { getDesktopBridge } from "./desktop/bridge";
import { EXTENSION_CLIENT_PLATFORM, extensionEmbedParent } from "./extension-embed";
import { xmatrixHubOrigin, xmatrixRawResponse } from "./query/api-client";
import {
  acceptedAppCompatibilityAdvisory, appAdmission, requireAcceptedAppCompatibilityIdentity, type CompatibilityResult,
} from "./app-admission";
import { currentWebVersion } from "./web-release-meta";

export { acceptedAppCompatibilityAdvisory, requireAcceptedAppCompatibilityIdentity };

function admissionKey(identity: ClientCompatibilityIdentity): string {
  return JSON.stringify([xmatrixHubOrigin(), identity.component, identity.version,
    identity.protocolVersion, identity.platform ?? null]);
}

/**
 * What a remembered admission vouches for. A release changes only the version,
 * and the build's own policy (`evaluateClientCompatibility`) still has to pass,
 * so the first load after a release starts at once like every other load
 * instead of waiting for the Hub.
 */
function rememberedAdmissionKey(identity: ClientCompatibilityIdentity): string {
  return JSON.stringify([xmatrixHubOrigin(), identity.component,
    identity.protocolVersion, identity.platform ?? null]);
}

/** The client this device's Hub last admitted; never user data. */
const ADMITTED_STORAGE_KEY = "xmatrix.app-admitted";

function readAdmitted(): string | null {
  try { return window.localStorage.getItem(ADMITTED_STORAGE_KEY); } catch { return null; }
}

function writeAdmitted(key: string | null): void {
  try {
    if (key) window.localStorage.setItem(ADMITTED_STORAGE_KEY, key);
    else window.localStorage.removeItem(ADMITTED_STORAGE_KEY);
  } catch { /* storage unavailable: every start asks the Hub first */ }
}

/** Only app startup reuses admission. Socket recovery must ask the server again. */
export async function admitAppCompatibility(identity: ClientCompatibilityIdentity): Promise<CompatibilityResult> {
  const key = admissionKey(identity);
  const { cache } = appAdmission();
  return cache.read(key, async () => {
    const result = await requestAppCompatibility(identity);
    if (!result.decision.compatible) cache.clear();
    writeAdmitted(result.decision.compatible ? rememberedAdmissionKey(identity) : null);
    return result;
  });
}

/**
 * Ensures this window has completed the server compatibility check
 * (`POST /api/client-compatibility`, which sets `APP_COMPATIBILITY_COOKIE`).
 * Single-flight cached per window via `admitAppCompatibility`, so callers on
 * `/login`, `AuthProvider`, and `AppPreparationGate` share one request.
 */
export async function ensureAppCompatibilityAdmitted(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const identity = await detectAppCompatibilityIdentity();
    const { decision } = await admitAppCompatibility(identity);
    return decision.compatible;
  } catch {
    return false;
  }
}

/**
 * A client the Hub admitted before starts at once on the next load, while the
 * Hub is asked again; a refusal still opens the upgrade wall. Asking first made
 * every load, a notification's included, wait behind the preparation bar.
 */
export function admitRememberedAppCompatibility(identity: ClientCompatibilityIdentity): boolean {
  if (readAdmitted() !== rememberedAdmissionKey(identity) || !evaluateClientCompatibility(identity).compatible) return false;
  appAdmission().accepted = { identity, advisory: acceptedAppCompatibilityAdvisory() };
  return true;
}

export const APP_COMPATIBILITY_ADVISORY_EVENT = "xmatrix:app-compatibility-advisory";

/**
 * Resolves the client compatibility identity synchronously when no native IPC
 * round trip is needed (browser, extension embed, or a native shell whose
 * preload/document-start script injected `version` alongside `platform`).
 */
export function detectSyncAppCompatibilityIdentity(): ClientCompatibilityIdentity | null {
  if (typeof window === "undefined") return null;
  const bridge = getDesktopBridge();
  if (!bridge) {
    // Un-stamped `main` checkouts keep `version.json` at `1.0.0` (the release train
    // stamps real versions into `<meta name="xmatrix-release-version">` / builds).
    // Floor only the un-stamped fallback at this checkout's own minimum app policy.
    const platform = extensionEmbedParent() ? EXTENSION_CLIENT_PLATFORM : browserPlatform();
    const minAppVersion = minimumClientVersionFor({
      component: "app",
      version: canonicalVersion.version,
      platform,
    });
    const fallbackVersion =
      compareClientVersions(canonicalVersion.version, minAppVersion) === -1
        ? minAppVersion
        : canonicalVersion.version;
    return {
      component: "app",
      version: currentWebVersion(fallbackVersion),
      protocolVersion: CLIENT_COMPATIBILITY_POLICY.protocolVersion,
      // The app packaged in the Chrome extension is that client everywhere it names itself (extension-embed.ts).
      platform,
    };
  }
  if (!bridge.version) return null;
  return parseClientCompatibilityIdentity({
    component: "app",
    version: bridge.version,
    protocolVersion: CLIENT_COMPATIBILITY_POLICY.protocolVersion,
    platform: bridge.platform,
  }) ?? null;
}

export async function detectAppCompatibilityIdentity(): Promise<ClientCompatibilityIdentity> {
  const syncIdentity = detectSyncAppCompatibilityIdentity();
  if (syncIdentity) return syncIdentity;
  const bridge = getDesktopBridge();
  const context = await bridge!.getContext();
  const identity = parseClientCompatibilityIdentity({
    component: "app",
    version: context.version,
    protocolVersion: CLIENT_COMPATIBILITY_POLICY.protocolVersion,
    platform: context.platform,
  });
  if (!identity) {
    throw new Error("The native xMatrix shell did not provide a valid version.");
  }
  return identity;
}

export async function checkAppCompatibility(): Promise<CompatibilityResult> {
  appAdmission().cache.clear();
  return requestAppCompatibility(await detectAppCompatibilityIdentity());
}

async function requestAppCompatibility(identity: ClientCompatibilityIdentity): Promise<CompatibilityResult> {
  const response = await xmatrixRawResponse("/api/client-compatibility", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(identity),
    cache: "no-store",
  });
  const payload = await response.json().catch(() => null);
  const decision = compatibilityDecision(payload);
  if (
    !decision ||
    response.ok !== decision.compatible ||
    (!response.ok && response.status !== 426)
  ) {
    throw new Error("The compatibility service returned an invalid response.");
  }
  const admission = appAdmission();
  if (decision.compatible) {
    admission.accepted = { identity, advisory: decision.advisory };
    admission.serverAdmitted = true;
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof Event === "function") {
      window.dispatchEvent(new Event(APP_COMPATIBILITY_ADVISORY_EVENT));
    }
  } else {
    admission.accepted = undefined;
    admission.serverAdmitted = false;
  }
  return { identity, decision };
}

/** Same charset the Hub accepts before it routes a socket to `user-<id>`. */
const RUNTIME_OWNER_ID = /^[A-Za-z0-9_-]{1,128}$/u;

export function admittedHumanSocketUrl(hubUrl: string, ownerUserId: string): string {
  const url = new URL(withClientCompatibilityQuery(
    deriveHumanConnectionUrl(hubUrl),
    requireAcceptedAppCompatibilityIdentity(),
  ));
  if (RUNTIME_OWNER_ID.test(ownerUserId)) url.searchParams.set("owner", ownerUserId);
  return url.toString();
}

export async function humanSocketRequiresUpgrade(
  closeCode: number,
  check: typeof checkAppCompatibility = checkAppCompatibility,
): Promise<boolean> {
  if (closeCode === CLIENT_UPGRADE_REQUIRED_CLOSE_CODE) return true;
  if (closeCode !== 1006) return false;
  try {
    return !(await check()).decision.compatible;
  } catch {
    return false;
  }
}

export function openAppUpgradeWall(): void {
  window.location.replace("/upgrade-required");
}

/**
 * What a closed Human socket does next. A close that may mean this app is too
 * old asks the Hub first, and opens the upgrade wall instead of redialling.
 */
const UPGRADE_CHECK_TIMEOUT_MS = 10_000;

export async function humanSocketCloseDecision(closeCode: number): Promise<"reconnect" | "stop"> {
  if (closeCode !== CLIENT_UPGRADE_REQUIRED_CLOSE_CODE && closeCode !== 1006) return "reconnect";
  // A check stuck on a half-dead network must not hold the redial forever.
  const upgradeRequired = await Promise.race([
    humanSocketRequiresUpgrade(closeCode),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), UPGRADE_CHECK_TIMEOUT_MS)),
  ]);
  if (!upgradeRequired) return "reconnect";
  openAppUpgradeWall();
  return "stop";
}

function compatibilityDecision(value: unknown): ClientCompatibilityDecision | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const input = value as Partial<ClientCompatibilityDecision>;
  if (
    typeof input.compatible !== "boolean" ||
    (input.code !== "compatible" && input.code !== "client_upgrade_required") ||
    typeof input.protocolVersion !== "number" ||
    typeof input.upgradeUrl !== "string"
  ) return undefined;
  return input as ClientCompatibilityDecision;
}

function browserPlatform(): string | undefined {
  if (typeof navigator === "undefined") return undefined;
  const data = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
  return data?.platform || navigator.platform || undefined;
}
