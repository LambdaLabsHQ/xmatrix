/**
 * Typed bridge to the native Cloudflare Worker request context (`apps/web/worker/request-context.mjs`).
 *
 * Available to Worker API handlers, Astro/Vite dynamic pages, and shared server helpers
 * without importing `@opennextjs/cloudflare` or `next/headers`.
 */
import {
  applyQueuedWorkerSetCookies as applyQueuedWorkerSetCookiesImpl,
  createContextCookieWriter as createContextCookieWriterImpl,
  createHeadersCookieWriter as createHeadersCookieWriterImpl,
  getRuntimeEnvVar as getRuntimeEnvVarImpl,
  getWorkerEnv as getWorkerEnvImpl,
  getWorkerExecutionContext as getWorkerExecutionContextImpl,
  getWorkerRequestContext as getWorkerRequestContextImpl,
  getWorkerRequestCookies as getWorkerRequestCookiesImpl,
  getWorkerRequestHeaders as getWorkerRequestHeadersImpl,
  parseCookieHeader as parseCookieHeaderImpl,
  queueWorkerSetCookie as queueWorkerSetCookieImpl,
  runInRegisteredWorkerRequestContext as runWithWorkerRequestContextImpl,
  serializeCookie as serializeCookieImpl,
} from "../../worker/request-context-store.mjs";

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException?(): void;
}

export interface WorkerRequestContext {
  request: Request;
  url: URL;
  headers: Headers;
  env: Record<string, unknown>;
  ctx: WorkerExecutionContext;
}

export interface WorkerCookieOptions {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "lax" | "strict" | "none" | "Lax" | "Strict" | "None";
  path?: string;
  maxAge?: number;
  domain?: string;
}

export interface WorkerCookieWriter {
  set(name: string, value: string, options?: WorkerCookieOptions): unknown;
}

/** @public */
export function runWithWorkerRequestContext<T>(
  context: {
    request: Request;
    url?: URL;
    headers?: Headers;
    env?: Record<string, unknown>;
    ctx?: WorkerExecutionContext;
  },
  fn: () => T,
): T {
  return runWithWorkerRequestContextImpl(context, fn) as T;
}

/** @public */
export function getWorkerRequestContext(): WorkerRequestContext | undefined {
  return getWorkerRequestContextImpl() as WorkerRequestContext | undefined;
}

/** @public */
export function getWorkerEnv(): Record<string, unknown> | undefined {
  return getWorkerEnvImpl() as Record<string, unknown> | undefined;
}

/** @public */
export function getWorkerExecutionContext(): WorkerExecutionContext | undefined {
  return getWorkerExecutionContextImpl() as WorkerExecutionContext | undefined;
}

/** @public */
export function getWorkerRequestHeaders(): Headers | undefined {
  return getWorkerRequestHeadersImpl() as Headers | undefined;
}

/** @public */
export function getWorkerRequestCookies(): Map<string, string> {
  return getWorkerRequestCookiesImpl() as Map<string, string>;
}

/** @public */
export function getRuntimeEnvVar(name: string, fallbackProcessEnv = true): string | undefined {
  return getRuntimeEnvVarImpl(name, fallbackProcessEnv) as string | undefined;
}

/** @public */
export function parseCookieHeader(header: string | null | undefined): Map<string, string> {
  return parseCookieHeaderImpl(header) as Map<string, string>;
}

/** @public */
export function serializeCookie(name: string, value: string, options?: WorkerCookieOptions): string {
  return serializeCookieImpl(name, value, options) as string;
}

/** @public */
export function createHeadersCookieWriter(headers: Headers): WorkerCookieWriter {
  return createHeadersCookieWriterImpl(headers) as WorkerCookieWriter;
}

/** @public */
export function queueWorkerSetCookie(name: string, value: string, options?: WorkerCookieOptions): boolean {
  return queueWorkerSetCookieImpl(name, value, options) as boolean;
}

/** @public */
export function createContextCookieWriter(): WorkerCookieWriter {
  return createContextCookieWriterImpl() as WorkerCookieWriter;
}

/** @public */
export function applyQueuedWorkerSetCookies(response: Response): Response {
  return applyQueuedWorkerSetCookiesImpl(response) as Response;
}
