/**
 * Exact request allowances. Each counted key (one bearer credential, one
 * client IP, one Human's socket sign-ins, ...) has its own Durable Object
 * holding a token bucket in memory, so every request for that key is decided
 * by the one object that saw all of them.
 *
 * This replaces the Workers Rate Limiting binding, whose counts are cached per
 * machine: on 2026-11-19 one Agent Run read 2,795 Channels at up to ~400
 * requests/s on a single 1,200-per-minute credential, the binding refused none
 * of them, and the shared PostgreSQL pool queued 886 clients until every
 * user's query timed out. A probe of 5,000 requests in 24 s on one credential
 * was likewise refused zero times.
 */

import { getLocatedDurableObjectStub, type DurableNamespaceLike } from "./relay-authority-locator";

/** Which allowance a request is counted against; see request-rate-limit.ts. */
export type AllowanceClass = "credential" | "anonymous" | "human_connect" | "jev_evaluate"
  | "search_rerank" | "doc_ai" | "doc_ai_setup";

/** A durable rolling window quota persisted in Durable Object storage. */
export interface AllowanceWindowQuota {
  readonly max: number;
  readonly windowMs: number;
}

/** A sustained rate per minute, how many requests may arrive at once, and optional durable quotas. */
export interface AllowanceRule {
  perMinute: number;
  burst: number;
  readonly durableQuotas?: readonly AllowanceWindowQuota[];
}

const DOC_AI_SETUP_DAILY_LIMIT = 30;
const DOC_AI_SETUP_WEEKLY_LIMIT = 100;
const DAY_MS = 24 * 60 * 60_000;
const WEEK_MS = 7 * DAY_MS;

/**
 * Credential: a client may keep 20 requests/s; a burst of 240 covers a page
 * load or an Agent's ordinary command run (the busiest single address in a
 * week of production sent at most ~430 per minute, through the shared Web
 * proxy). Each request costs one to three PostgreSQL sessions, so one
 * credential's ceiling stays well below what the pool serves.
 */
export const ALLOWANCE_RULES: Readonly<Record<AllowanceClass, AllowanceRule>> = {
  credential: { perMinute: 1200, burst: 240 },
  anonymous: { perMinute: 600, burst: 120 },
  human_connect: { perMinute: 30, burst: 30 },
  jev_evaluate: { perMinute: 10, burst: 10 },
  search_rerank: { perMinute: 30, burst: 30 },
  doc_ai: { perMinute: 20, burst: 10 },
  doc_ai_setup: {
    perMinute: 6,
    burst: 4,
    durableQuotas: [
      { max: DOC_AI_SETUP_DAILY_LIMIT, windowMs: DAY_MS },
      { max: DOC_AI_SETUP_WEEKLY_LIMIT, windowMs: WEEK_MS },
    ],
  },
};

/**
 * Pure durable rolling-window quota evaluator (e.g. daily + weekly account caps).
 * Returns `waitSeconds: 0` and the updated timestamp list when admitted; otherwise
 * returns the seconds until the tightest exhausted window frees one slot without
 * recording the refused request.
 */
export function consumeDurableWindowQuotas(
  recent: readonly number[],
  quotas: readonly AllowanceWindowQuota[],
  now: number,
): { readonly waitSeconds: number; readonly next: number[] } {
  if (quotas.length === 0) return { waitSeconds: 0, next: [] };
  const maxWindowMs = quotas.reduce((max, q) => Math.max(max, q.windowMs), 0);
  const pruned = recent.filter((ts) => Number.isFinite(ts) && ts > now - maxWindowMs && ts <= now + 60_000);
  let waitSeconds = 0;
  for (const quota of quotas) {
    const live = pruned.filter((ts) => ts > now - quota.windowMs);
    if (live.length >= quota.max) {
      const oldest = live[0] ?? now;
      const wait = Math.max(1, Math.ceil((oldest + quota.windowMs - now) / 1000));
      if (wait > waitSeconds) waitSeconds = wait;
    }
  }
  if (waitSeconds > 0) return { waitSeconds, next: pruned };
  return { waitSeconds: 0, next: [...pruned, now] };
}

/** A token bucket: `take` answers 0 when admitted, else the seconds until a request fits. */
export class TokenBucket {
  private tokens: number;
  private updatedAt: number;

  constructor(private readonly rule: AllowanceRule, now: number) {
    this.tokens = rule.burst;
    this.updatedAt = now;
  }

  take(now: number): number {
    const perMs = this.rule.perMinute / 60_000;
    this.tokens = Math.min(this.rule.burst, this.tokens + Math.max(0, now - this.updatedAt) * perMs);
    this.updatedAt = now;
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return 0;
    }
    // A refused request takes nothing, so being refused does not extend the wait.
    return Math.max(1, Math.ceil((1 - this.tokens) / perMs / 1000));
  }
}

export interface RequestAllowanceStub {
  take(rateClass: AllowanceClass): Promise<number>;
  claimOnce?(claimKey: string, ttlMs?: number): Promise<boolean>;
  releaseClaim?(claimKey: string): Promise<void>;
}

export interface RequestAllowanceNamespace {
  idFromName(name: string): unknown;
  get(id: never, options?: { locationHint?: DurableObjectLocationHint }): unknown;
}

/** The longest an allowance answer is awaited before the request is admitted unanswered. */
export const ALLOWANCE_ANSWER_TIMEOUT_MS = 1_000;

/**
 * Seconds until `key` may send another `rateClass` request; 0 when admitted.
 *
 * When a `locationHint` is given (e.g. `apac` beside a Smart-Placed Hub), the
 * hint is folded into the object name and passed to `namespace.get` so fresh
 * objects sit beside the Hub instead of incurring a cross-ocean RPC per call.
 *
 * An unreachable or slow allowance object admits the request: the allowance
 * protects the Hub, it must not become a way for the Hub to refuse everyone.
 * An object that says it is overloaded is the one key flooding it, so that
 * request is refused.
 */
export async function takeAllowance(
  namespace: RequestAllowanceNamespace,
  rateClass: AllowanceClass,
  key: string,
  options?: { locationHint?: DurableObjectLocationHint },
): Promise<number> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const stub = getLocatedDurableObjectStub(
      namespace as unknown as DurableNamespaceLike<unknown, RequestAllowanceStub>,
      `${rateClass}:${key}`,
      options?.locationHint,
      { includeHintInName: true },
    );
    const unanswered = new Promise<number>((resolve) => {
      timer = setTimeout(() => resolve(0), ALLOWANCE_ANSWER_TIMEOUT_MS);
    });
    return await Promise.race([stub.take(rateClass), unanswered]);
  } catch (error) {
    if ((error as { overloaded?: unknown } | null)?.overloaded === true) {
      return Math.ceil(60 / ALLOWANCE_RULES[rateClass].perMinute) || 1;
    }
    console.warn("xMatrix request allowance unavailable", { rateClass, error: String(error) });
    return 0;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function getClaimStub(
  namespace: RequestAllowanceNamespace,
  scope: string,
  shardKey: string,
  options?: { locationHint?: DurableObjectLocationHint },
): RequestAllowanceStub {
  return getLocatedDurableObjectStub(
    namespace as unknown as DurableNamespaceLike<unknown, RequestAllowanceStub>,
    `claim:${scope}:${shardKey}`,
    options?.locationHint,
    { includeHintInName: false },
  );
}

/**
 * Atomically claims `claimKey` once within `(scope, shardKey)` across Worker
 * isolates using the single-threaded `RelayRequestAllowance` Durable Object.
 * Sharding by container (e.g. `channelId`) prevents unbounded per-message DO
 * creation while the DO `alarm()` reclaims expired claim storage.
 */
export async function claimAllowanceOnce(
  namespace: RequestAllowanceNamespace,
  scope: string,
  shardKey: string,
  claimKey: string,
  ttlMs = 15 * 60_000,
  options?: { locationHint?: DurableObjectLocationHint },
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const stub = getClaimStub(namespace, scope, shardKey, options);
    if (typeof stub.claimOnce !== "function") return true;
    const unanswered = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(true), ALLOWANCE_ANSWER_TIMEOUT_MS);
    });
    return await Promise.race([stub.claimOnce(claimKey, ttlMs), unanswered]);
  } catch (error) {
    console.warn("xMatrix request claim unavailable", { scope, error: String(error) });
    return true;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function releaseAllowanceClaim(
  namespace: RequestAllowanceNamespace,
  scope: string,
  shardKey: string,
  claimKey: string,
  options?: { locationHint?: DurableObjectLocationHint },
): Promise<void> {
  try {
    const stub = getClaimStub(namespace, scope, shardKey, options);
    if (typeof stub.releaseClaim === "function") {
      await stub.releaseClaim(claimKey);
    }
  } catch {
    // Best-effort release; DO alarm TTL reclaims any remaining claim.
  }
}
