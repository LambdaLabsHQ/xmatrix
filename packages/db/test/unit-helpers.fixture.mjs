import assert from "node:assert/strict";
import { recordingDatabase } from "./recording-database.fixture.mjs";

/**
 * Builds a `recordingDatabase` from a declarative query-name -> rows/handler table,
 * with an optional fallback function for unmatched queries.
 */
export function makeRoutedDb(routes = {}, fallback = () => [], options = {}) {
  return recordingDatabase((query) => {
    const handler = routes[query.name];
    if (handler !== undefined) {
      return typeof handler === "function" ? handler(query) : handler;
    }
    return fallback(query);
  }, options);
}

/**
 * Asserts that `action` (Promise or async thunk) rejects with an error matching
 * the specified `ErrorClass`, `code`, `status`, `retryable`, or `message` pattern.
 */
export async function assertControlError(action, {
  ErrorClass,
  code,
  status,
  retryable,
  message,
} = {}) {
  const promise = typeof action === "function" ? action() : action;
  await assert.rejects(promise, (error) => {
    if (ErrorClass && !(error instanceof ErrorClass)) return false;
    if (code !== undefined && error?.code !== code) return false;
    if (status !== undefined && error?.status !== status) return false;
    if (retryable !== undefined && error?.retryable !== retryable) return false;
    if (message instanceof RegExp && !message.test(String(error?.message ?? ""))) return false;
    if (typeof message === "string" && error?.message !== message) return false;
    return true;
  });
}

export const expectErrorCode = (expected) => (error) => {
  assert.equal(error.code, expected, error.message);
  return true;
};
