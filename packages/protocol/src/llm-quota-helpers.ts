import type { LlmQuotaAccount, LlmUsage } from "./authority-runtime.js";

/** Instance counters without any shared-account projection or observation. */
export function localLlmUsage(usage: LlmUsage | undefined): LlmUsage | undefined {
  const { quotaSource: _source, quotaState: _state, quotaObservedAt: _at, quotaUsages: _windows,
    scopedQuotaUsages: _scoped, quotaAccount: _account, ...local } = usage ?? {};
  return Object.keys(local).length ? local : undefined;
}

/** Keep per-Instance accounting; replace all account fields from the authoritative pool. */
export function withRegistrationQuota(local: LlmUsage | undefined, quota: LlmUsage | undefined): LlmUsage {
  return { ...localLlmUsage(local), quotaState: quota?.quotaState ?? (quota?.quotaSource === "provider_api" ? "observed" : "unknown"),
    ...(quota?.quotaObservedAt ? { quotaObservedAt: quota.quotaObservedAt } : {}),
    ...(quota?.quotaSource === "provider_api" && quota.quotaState !== "unknown" ? {
      quotaSource: quota.quotaSource, quotaUsages: quota.quotaUsages,
      ...(quota.scopedQuotaUsages ? { scopedQuotaUsages: quota.scopedQuotaUsages } : {}),
      ...(quota.quotaAccount ? { quotaAccount: quota.quotaAccount } : {}),
    } : {}) };
}

/** A provider read time small enough to store and parse. Anything else is not a reading. */
export function parseQuotaObservedAt(value: unknown): string | undefined {
  return typeof value === "string" && value.length <= 40 && Number.isFinite(Date.parse(value))
    ? value
    : undefined;
}

/** The money a prepaid account has left, when the provider stated an amount and its currency. */
export function quotaAccountBalance(account: LlmQuotaAccount | undefined): { amount: number; currency: string } | undefined {
  const credits = account?.credits;
  return credits?.balance !== undefined && credits.currency
    ? { amount: credits.balance, currency: credits.currency } : undefined;
}

/**
 * Single cross-package exhaustion predicate for prepaid accounts: the provider's
 * explicit `allowed` verdict wins when present; otherwise any positive monetary
 * balance keeps the account open.
 */
export function isQuotaBalanceExhausted(balance: { readonly amount: number; readonly allowed?: boolean }): boolean {
  return !(balance.allowed ?? balance.amount > 0);
}

const BALANCE_CURRENCY_SIGN: Record<string, string> = { CNY: "¥", USD: "$" };

/** `¥12.34`, `$3.50`; a currency without a sign here is written after the amount. */
export function formatQuotaBalance(balance: { amount: number; currency: string }): string {
  const sign = BALANCE_CURRENCY_SIGN[balance.currency];
  const amount = balance.amount.toFixed(2);
  return sign ? `${sign}${amount}` : `${amount} ${balance.currency}`;
}

/** Whether an account explicitly reports unit-less credit exhaustion (`allowed: false, balance: 0`). */
export function isExhaustedUnitlessCreditAccount(account: LlmQuotaAccount | undefined): boolean {
  return account?.allowed === false
    && account.credits?.unlimited !== true
    && account.credits?.balance === 0;
}

/** Whether a usage carries a provider's account reading: windows, or a prepaid/verdict reading. */
export function hasProviderQuotaReading(usage: LlmUsage | undefined): boolean {
  return usage?.quotaSource === "provider_api" && (Boolean(usage.quotaUsages?.length) ||
    Boolean(usage.scopedQuotaUsages?.length) || usage.quotaAccount?.allowed === true ||
    isExhaustedUnitlessCreditAccount(usage.quotaAccount) || quotaAccountBalance(usage.quotaAccount) !== undefined);
}

/** The account state a provider read carried, or none. Unknown keys are dropped. */
export function parseLlmQuotaAccount(value: unknown): LlmQuotaAccount | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const row = value as Record<string, unknown>;
  const credits = row.credits && typeof row.credits === "object" && !Array.isArray(row.credits)
    ? row.credits as Record<string, unknown> : undefined;
  const balance = typeof credits?.balance === "number" && Number.isFinite(credits.balance) && credits.balance >= 0
    ? credits.balance : undefined;
  const currency = typeof credits?.currency === "string" && /^[A-Z]{3}$/u.test(credits.currency)
    ? credits.currency : undefined;
  const rawReset = row.resetCredits && typeof row.resetCredits === "object" && !Array.isArray(row.resetCredits)
    ? row.resetCredits as Record<string, unknown> : undefined;
  const availableCount = typeof rawReset?.availableCount === "number" && Number.isSafeInteger(rawReset.availableCount)
    && rawReset.availableCount >= 0 ? rawReset.availableCount : undefined;
  const rawNextExpiresAt = typeof rawReset?.nextExpiresAt === "string" ? rawReset.nextExpiresAt.trim() : "";
  const nextExpiresAt = rawNextExpiresAt && rawNextExpiresAt.length <= 40 && Number.isFinite(Date.parse(rawNextExpiresAt))
    ? rawNextExpiresAt : undefined;
  const resetCredits = availableCount !== undefined
    ? { availableCount, ...(nextExpiresAt ? { nextExpiresAt } : {}) } : undefined;
  const account: LlmQuotaAccount = {
    ...(typeof row.allowed === "boolean" ? { allowed: row.allowed } : {}),
    ...(row.windowless === true && row.allowed === true ? { windowless: true as const } : {}),
    ...(credits ? { credits: { ...(balance !== undefined ? { balance } : {}),
      ...(currency ? { currency } : {}),
      ...(credits.unlimited === true ? { unlimited: true } : {}) } } : {}),
    ...(resetCredits ? { resetCredits } : {}),
  };
  return Object.keys(account).length ? account : undefined;
}
