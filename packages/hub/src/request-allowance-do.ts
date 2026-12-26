import { DurableObject } from "cloudflare:workers";

import {
  ALLOWANCE_RULES,
  consumeDurableWindowQuotas,
  TokenBucket,
  type AllowanceClass,
} from "./request-allowance";
import type { Env } from "./types";

const QUOTA_STORAGE_KEY = "quota:timestamps";

/**
 * One counted key's allowance (request-allowance.ts). Per-minute buckets live in
 * memory; classes with `durableQuotas` (such as `doc_ai_setup` daily/weekly caps)
 * persist their rolling timestamps in Durable Object storage across evictions.
 */
export class RelayRequestAllowance extends DurableObject<Env> {
  private bucket: TokenBucket | undefined;

  async take(rateClass: AllowanceClass): Promise<number> {
    const now = Date.now();
    const rule = ALLOWANCE_RULES[rateClass];
    this.bucket ??= new TokenBucket(rule, now);
    if (rule.durableQuotas?.length) {
      const stored = (await this.ctx.storage.get<number[]>(QUOTA_STORAGE_KEY)) ?? [];
      const quotaCheck = consumeDurableWindowQuotas(stored, rule.durableQuotas, now);
      if (quotaCheck.waitSeconds > 0) return quotaCheck.waitSeconds;
      const burstWait = this.bucket.take(now);
      if (burstWait > 0) return burstWait;
      await this.ctx.storage.put(QUOTA_STORAGE_KEY, quotaCheck.next);
      return 0;
    }
    return this.bucket.take(now);
  }
}
