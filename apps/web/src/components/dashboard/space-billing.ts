"use client";

import { useQuery } from "@tanstack/react-query";
import { HUB_ROUTES, WEB_PROXY_ROUTES } from "@xmatrix/protocol";

import { useAuth } from "@/lib/auth-context";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { spacePlansAbsent, type SpacePlanBilling } from "./space-plan-mark";

// A Space's plan as read for its allowance notice, kept apart from the Billing
// section (settings-billing.tsx), which loads only with Settings.

export const SPACE_BILLING_SECTION = "billing";

export type SpaceBilling = SpacePlanBilling & {
  plan: "free" | "pro";
  canManage: boolean;
  seats: { used: number; limit: number };
  freeUsage: {
    acceptedMessages: number;
    used?: number;
    limit: number;
    remaining: number;
    periodStart?: string;
    resetsOn?: string;
    scope?: "account" | "space";
  };
  subscription: {
    billingProvider?: "stripe" | "apple" | "google" | "grant";
    status: string;
    seatQuantity: number;
    currentPeriodEnd?: string | null;
    cancelAtPeriodEnd: boolean;
    graceUntil?: string;
    access?: "full" | "read_only";
  } | null;
  seatAdjustmentRequired?: boolean;
  /** A Pro Space's Agent credits this month (docs/design/agent-credits.md). */
  credits?: SpaceCredits;
  /** Who used the allowance: this month's credits on Pro or monthly Free. */
  usage?: SpaceUsage;
};

export type SpaceUsageItem = {
  kind: "agent" | "app" | "user" | "x";
  /** The person, or the Agent's owner; empty for an app. */
  ownerUserId: string;
  ownerName: string;
  /** An Agent's or app's name; empty for a person. */
  name: string;
  /** The Agent's harness, so a renamed Agent still draws its vendor mark. */
  harness?: string;
  messages: number;
  pageRevisions: number;
  units: number;
};

export type SpaceUsage = {
  meter: "credit" | "free";
  /** The deployment's own Space: credits counted, never charged. */
  waived: boolean;
  since: string | null;
  /** Owner's monthly Free Collaboration Credits used in other Free Spaces (no cross-Space metadata). */
  otherSpacesUsed?: number;
  items: SpaceUsageItem[];
};

export type SpaceCredits = {
  periodStart: string;
  resetsOn: string;
  included: number;
  includedUsed: number;
  packBalance: number;
  packUsed: number;
  grace: number;
  graceUsed: number;
  paused: boolean;
  packCredits: number;
  baseIncluded?: number;
  includedProrationWithheld?: number;
};

export function spaceBillingKey(userId: string, spaceId: string) {
  return xmatrixQueryKeys.domain({ userId }, "billing", [spaceId]);
}

export function useSpaceBilling(userId: string, spaceId: string | null, options?: {
  /** How soon to read again, from what was last read. */
  refetchInterval?: (billing: SpaceBilling | undefined) => number | false;
}) {
  const { session } = useAuth();
  const token = session?.access_token;
  const refetchInterval = options?.refetchInterval;
  return useQuery({
    queryKey: spaceBillingKey(userId, spaceId ?? ""),
    queryFn: ({ signal }) => xmatrixHubRead<{ billing: SpaceBilling }>({
      hubPath: HUB_ROUTES.space_billing(spaceId!),
      webUrl: WEB_PROXY_ROUTES.space_billing(spaceId!),
      token: token ?? "",
      signal,
    }).then((payload) => payload.billing),
    enabled: Boolean(spaceId),
    retry: (failures, error) => !spacePlansAbsent(error) && failures < 3,
    refetchInterval: refetchInterval
      ? (query) => spacePlansAbsent(query.state.error) ? false : refetchInterval(query.state.data)
      : undefined,
  });
}
