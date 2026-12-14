import {
  evaluateClientCompatibility,
  type ClientCompatibilityIdentity,
  type ClientCompatibilityAdvisory,
} from "@xmatrix/protocol";

/** The gate writes this once per admission. Both sockets and HTTP read it. */
let acceptedAdmission: { identity: ClientCompatibilityIdentity; advisory?: ClientCompatibilityAdvisory } | undefined;

export function acceptedAppCompatibilityAdvisory(): ClientCompatibilityAdvisory | undefined {
  return acceptedAdmission?.advisory;
}

export function recordAppAdmission(admission: typeof acceptedAdmission): void {
  acceptedAdmission = admission;
}

export function admittedAppIdentity(): ClientCompatibilityIdentity | undefined {
  const identity = acceptedAdmission?.identity;
  return identity && evaluateClientCompatibility(identity).compatible ? identity : undefined;
}

export function requireAcceptedAppCompatibilityIdentity(): ClientCompatibilityIdentity {
  const identity = admittedAppIdentity();
  if (!identity) {
    throw new Error("The app compatibility gate has not admitted this client.");
  }
  return identity;
}
