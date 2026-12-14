import { AsyncLocalStorage } from "node:async_hooks";
import {
  applyQueuedWorkerSetCookies,
  createContextCookieWriter,
  createHeadersCookieWriter,
  createWorkerRequestStore,
  getRuntimeEnvVar,
  getWorkerEnv,
  getWorkerExecutionContext,
  getWorkerRequestContext,
  getWorkerRequestContextStorage,
  getWorkerRequestCookies,
  getWorkerRequestHeaders,
  parseCookieHeader,
  queueWorkerSetCookie,
  registerWorkerRequestContextStorage,
  serializeCookie,
} from "./request-context-store.mjs";

const storage = getWorkerRequestContextStorage() ?? new AsyncLocalStorage();
registerWorkerRequestContextStorage(storage);

/**
 * Runs `fn` inside a `WorkerRequestContext` bound to the current async execution tree.
 */
export function runWithWorkerRequestContext(context, fn) {
  return storage.run(createWorkerRequestStore(context), fn);
}

export {
  applyQueuedWorkerSetCookies,
  createContextCookieWriter,
  createHeadersCookieWriter,
  getRuntimeEnvVar,
  getWorkerEnv,
  getWorkerExecutionContext,
  getWorkerRequestContext,
  getWorkerRequestCookies,
  getWorkerRequestHeaders,
  parseCookieHeader,
  queueWorkerSetCookie,
  serializeCookie,
};
