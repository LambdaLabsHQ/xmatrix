import { freeAllowanceSnapshot } from "@xmatrix/core-mbt";
import { XMatrixApiError } from "../../lib/query/api-client";

/** The Space plan mark.
 *
 * A Space's plan is not part of its Core record — `SerializedSpace` carries
 * identity and membership only — so the mark is derived from a billing read
 * rather than from the Space the shell already holds. Deriving it here keeps
 * the rule in one place: the billing page and any later surface all
 * answer "what plan is this Space on, and is that plan still spending?" the
 * same way.
 */

export type SpacePlan = "free" | "pro" | "business";

/** `ending` still spends but stops at a known date; `blocked` cannot spend now.
 * The distinction is the whole point of the mark: both are "not healthy", and
 * only one of them explains why the Space has stopped sending. */
export type SpacePlanMarkState = "active" | "ending" | "blocked";

/** The subset of the billing summary the mark depends on. The endpoint returns
 * more (seats, management rights); a narrower type keeps unrelated billing
 * changes from rippling into the shell. */
export interface SpacePlanBilling {
  plan: SpacePlan;
  subscription?: {
    status?: string;
    cancelAtPeriodEnd?: boolean;
    access?: "full" | "read_only";
  } | null;
  /** Present on every summary, including Pro's — reflects the owner's monthly
   * account-shared Free Collaboration Credits, so it only describes a Space on Free. */
  freeUsage?: {
    acceptedMessages?: number;
    used?: number;
    limit?: number;
    remaining?: number;
    periodStart?: string;
    resetsOn?: string;
    scope?: "account" | "space";
  } | null;
  /** A Pro Space's Agent credits this month; `paused` once Agent writes are refused. */
  credits?: { paused?: boolean; resetsOn?: string } | null;
}

export interface SpacePlanMark {
  plan: SpacePlan;
  label: "Business" | "Pro" | "Free";
  state: SpacePlanMarkState;
  /** Hover text: the mark is a status, so it must say *which* status. */
  title: string;
}

/** A deployment that meters nothing serves no Space billing: its reads 404. */
export function spacePlansAbsent(error: unknown): boolean {
  return error instanceof XMatrixApiError && error.status === 404;
}

/** Returns null only when the plan is genuinely unknown — an unread or
 * unreadable billing summary. An unknown plan must not render as Free: the
 * mark would be asserting an entitlement it has not read. */
export function spacePlanMark(
  billing: SpacePlanBilling | null | undefined,
): SpacePlanMark | null {
  if (billing?.plan === "business") return paidMark(billing, "business", "Business");
  if (billing?.plan === "pro") return paidMark(billing, "pro", "Pro");
  if (billing?.plan === "free") return freeMark(billing);
  return null;
}

function paidMark(
  billing: SpacePlanBilling,
  plan: "pro" | "business",
  label: "Pro" | "Business",
): SpacePlanMark {
  const subscription = billing.subscription ?? null;

  // Past due is shown, not hidden: the entitlement is still active, but the Space
  // is read-only until payment resolves, and the mark is where someone looking
  // at "why can I not send" would look first.
  if (subscription?.access === "read_only") {
    return {
      plan,
      label,
      state: "blocked",
      title: `${label} — payment past due, this Space is read-only until it is resolved`,
    };
  }

  if (subscription?.cancelAtPeriodEnd === true) {
    return {
      plan,
      label,
      state: "ending",
      title: `${label} — cancels at the end of the current period`,
    };
  }

  return { plan, label, state: "active", title: `This Space is on ${label}` };
}

function freeMark(billing: SpacePlanBilling): SpacePlanMark {
  const remaining = countOrNull(billing.freeUsage?.remaining);
  const limit = countOrNull(billing.freeUsage?.limit);
  const resetsOn = nonEmptyString(billing.freeUsage?.resetsOn);

  if (remaining === 0) {
    const resetSuffix = resetsOn ? ` (resets ${resetsOn})` : "";
    return {
      plan: "free",
      label: "Free",
      state: "blocked",
      title: limit === null
        ? `Free — monthly Collaboration Credits used up${resetSuffix}; upgrade to continue now`
        : `Free — all ${limit} monthly Collaboration Credits used${resetSuffix}; upgrade to continue now`,
    };
  }

  return {
    plan: "free",
    label: "Free",
    state: "active",
    title: remaining === null || limit === null
      ? "This Space is on Free"
      : `Free — ${remaining} of ${limit} monthly Collaboration Credits left${resetsOn ? ` (resets ${resetsOn})` : ""}`,
  };
}

/** What the composer warns about: a Space close to, or past, the point where
 * its writes are refused. Nothing in the timeline says so — a refused Agent
 * reply leaves no message at all — so the warning stands above the composer
 * (user 2026-10-25: a Space ran out of Free mid-task and its owner kept coming
 * back to Agents that had gone quiet, without ever seeing why). */
export type SpaceAllowanceNotice =
  | { kind: "free-low"; remaining: number; limit: number; resetsOn: string | null }
  | { kind: "free-used"; limit: number | null; resetsOn: string | null }
  | { kind: "credits-paused"; resetsOn: string | null };

export function spaceAllowanceNotice(billing: SpacePlanBilling | null | undefined): SpaceAllowanceNotice | null {
  if (billing?.plan === "pro" || billing?.plan === "business") {
    if (billing.credits?.paused !== true) return null;
    return { kind: "credits-paused", resetsOn: nonEmptyString(billing.credits.resetsOn) };
  }
  if (billing?.plan !== "free") return null;
  const remaining = countOrNull(billing.freeUsage?.remaining);
  const limit = countOrNull(billing.freeUsage?.limit);
  const resetsOn = nonEmptyString(billing.freeUsage?.resetsOn);
  if (remaining === null) return null;
  if (remaining <= 0) return { kind: "free-used", limit, resetsOn };
  if (limit === null || limit <= 0) return null;
  const used = Math.max(0, limit - remaining);
  const period = nonEmptyString(billing.freeUsage?.periodStart) ?? "2026-01-01";
  const snapshot = freeAllowanceSnapshot({
    storedPeriodStart: period,
    currentPeriodStart: period,
    storedUsed: used,
    monthlyLimit: limit,
  });
  if (snapshot.warning === "used") return { kind: "free-used", limit, resetsOn };
  if (snapshot.warning !== "low") return null;
  return { kind: "free-low", remaining: snapshot.remaining, limit, resetsOn };
}

/** The counter arrives over the wire, so a missing or malformed one must read
 * as "not known" rather than as zero remaining, which would blame the Space
 * for a limit it has not hit. */
function countOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
