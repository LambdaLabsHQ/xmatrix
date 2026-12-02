import { isTransientSocketFetchInternalFailure } from "./durable-object-request-failure";

/**
 * A Durable Object call that failed because the object was moving, not
 * because the request was wrong: the Hub deployed and reset it, its
 * connection dropped (or its instance was replaced under the stub), or it
 * was briefly overloaded. The runtime marks the
 * first two `retryable`; the messages are matched too because an error that
 * crossed another object loses its properties.
 */
const DURABLE_OBJECT_CODE_UPDATE_RESET = /Durable Object reset because its code was updated/u;

const TRANSIENT_DURABLE_OBJECT_MESSAGE =
  /Network connection lost|Durable Object is overloaded|this Durable Object instance is no longer active/u;

/** True only when a deploy evicted the Durable Object mid-call, never overload or storage failure. */
export function durableObjectResetForCodeUpdate(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const message = (error as { message?: unknown }).message;
  return typeof message === "string" && DURABLE_OBJECT_CODE_UPDATE_RESET.test(message);
}

export function transientDurableObjectFailure(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const flags = error as { retryable?: unknown; overloaded?: unknown; message?: unknown };
  if (flags.retryable === true || flags.overloaded === true) return true;
  return durableObjectResetForCodeUpdate(error) ||
    isTransientSocketFetchInternalFailure(error) ||
    (typeof flags.message === "string" && TRANSIENT_DURABLE_OBJECT_MESSAGE.test(flags.message));
}

/** Seconds a client waits before replaying a request a Durable Object refused in passing. */
export const DURABLE_OBJECT_RETRY_AFTER_SECONDS = 1;
