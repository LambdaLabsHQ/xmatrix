import {
  evaluateClientCompatibility,
  type ClientCompatibilityIdentity,
  type ClientCompatibilityDecision,
  type ClientCompatibilityAdvisory,
} from "@xmatrix/protocol";
import { ClientAdmissionCache } from "./client-admission-cache";

export type CompatibilityResult = { identity: ClientCompatibilityIdentity; decision: ClientCompatibilityDecision };
type PageAdmission = {
  cache: ClientAdmissionCache<CompatibilityResult>;
  accepted?: { identity: ClientCompatibilityIdentity; advisory?: ClientCompatibilityAdvisory };
  /** True only once `POST /api/client-compatibility` succeeded in this window (setting the HttpOnly compatibility cookie). */
  serverAdmitted?: boolean;
  ensureCompatibility?: () => Promise<boolean>;
};

// Both the in-flight check and its decision belong to this page. A server
// render never retains an admission for another request.
const pages = new WeakMap<Window, PageAdmission>();

export function appAdmission(): PageAdmission {
  if (typeof window === "undefined") return { cache: new ClientAdmissionCache() };
  const existing = pages.get(window);
  if (existing) return existing;
  const page = { cache: new ClientAdmissionCache<CompatibilityResult>() };
  pages.set(window, page);
  return page;
}

export function hasServerAdmittedAppCompatibility(): boolean {
  return appAdmission().serverAdmitted === true;
}

export function registerAppCompatibilityEnsurer(ensure: () => Promise<boolean>): () => void {
  if (typeof window === "undefined") return () => {};
  const admission = appAdmission();
  admission.ensureCompatibility = ensure;
  return () => {
    if (admission.ensureCompatibility === ensure) admission.ensureCompatibility = undefined;
  };
}

export function ensureRegisteredAppCompatibility(): Promise<boolean> {
  const ensure = appAdmission().ensureCompatibility;
  return ensure ? ensure() : Promise.resolve(false);
}

export function acceptedAppCompatibilityAdvisory(): ClientCompatibilityAdvisory | undefined {
  return appAdmission().accepted?.advisory;
}

export function admittedAppIdentity(): ClientCompatibilityIdentity | undefined {
  const identity = appAdmission().accepted?.identity;
  return identity && evaluateClientCompatibility(identity).compatible ? identity : undefined;
}

export function requireAcceptedAppCompatibilityIdentity(): ClientCompatibilityIdentity {
  const identity = admittedAppIdentity();
  if (!identity) {
    throw new Error("The app compatibility gate has not admitted this client.");
  }
  return identity;
}
