import { DatabaseCircuitOpenError } from "@xmatrix/db";
import {
  durableObjectResetForCodeUpdate,
  isPlatformInternalError,
  isTransientSocketFetchInternalFailure,
} from "./durable-object-request-failure";

export { durableObjectResetForCodeUpdate };

/**
 * A Durable Object call that failed because the object was moving, not
 * because the request was wrong: the Hub deployed and reset it, its
 * connection dropped (or its instance was replaced under the stub), its
 * storage had a transient platform reset (HUB-EF), or it was briefly
 * overloaded. The runtime marks the first two `retryable`; the messages are
 * matched too because an error that crossed another object loses its
 * properties. Cloudflare's unflagged `internal error; reference = …` is the
 * same platform blip on HTTP DO stubs (HUB-FH) as on socket upgrades (HUB-FC).
 */
const TRANSIENT_DURABLE_OBJECT_MESSAGE =
  /Network connection lost|Durable Object is overloaded|this Durable Object instance is no longer active|Internal error in Durable Object storage caused object to be reset/u;

export function transientDurableObjectFailure(error: unknown): boolean {
  // A shard refusal has its own retryable flag and cooldown (HUB-GJ).
  if (!error || typeof error !== "object" || error instanceof DatabaseCircuitOpenError) return false;
  const flags = error as { retryable?: unknown; overloaded?: unknown; message?: unknown };
  if (flags.retryable === true || flags.overloaded === true) return true;
  return durableObjectResetForCodeUpdate(error) ||
    isTransientSocketFetchInternalFailure(error) ||
    isPlatformInternalError(error) ||
    (typeof flags.message === "string" && TRANSIENT_DURABLE_OBJECT_MESSAGE.test(flags.message));
}

/** Seconds a client waits before replaying a request a Durable Object refused in passing. */
export const DURABLE_OBJECT_RETRY_AFTER_SECONDS = 1;
