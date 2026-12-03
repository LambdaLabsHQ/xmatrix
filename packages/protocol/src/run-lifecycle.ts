import { runTransitionValid } from "@xmatrix/core-mbt";
import type { RunStatus } from "./authority-foundation.js";

/** Allowed durable Run state transitions, shared by all owning server authorities (Z3-proved). */
export function validRunTransition(from: RunStatus, to: RunStatus): boolean {
  return runTransitionValid(from, to);
}
