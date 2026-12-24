"use client";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import Link from "@/web/link";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { RedeemProCode } from "./pro-codes";
import { AppleSpaceBillingSection } from "./settings-apple-billing";
import { GooglePlaySpaceBillingSection } from "./settings-google-play-billing";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { actionClass } from "@/components/ui/action-tone";
import { ErrorSlip } from "@/components/ui/error-notice";
import { noticeClass, statusChipClass } from "@/components/ui/status-tone";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { LiquidGlassCard, WoodPanel } from "@/components/ui/material-surfaces";
import { BUSINESS_PLAN_FEATURES, BUSINESS_SEAT_PRICE_USD, PRO_PLAN_FEATURES, PRO_SEAT_PRICE_USD } from "@/lib/space-plans";
import { prorateSeatCreditChange, utcMonthRemainingPermille } from "@xmatrix/core-mbt";
import { billingCheckoutReturn } from "@/lib/billing-checkout-return";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { cn } from "@/lib/utils";
import { spacePlanMark } from "./space-plan-mark";
import { SkeletonBar } from "./content-skeleton";
import { allowanceUsed, SpaceUsage } from "./space-usage";
import { replaceBrowserPath } from "./workspace-shell-navigation";
import { spaceBillingKey, useSpaceBilling, type SpaceAiCredits, type SpaceBilling, type SpaceCredits } from "./space-billing";

/** The return parameters `/billing` forwards; removed once they have been acted on. */
const CHECKOUT_RETURN_PARAMS = ["checkout", "checkout_session_id", "ai_checkout", "ai_checkout_session_id", "credit_pack_checkout", "credit_pack_session_id"] as const;
type BillingCommand =
  | "checkout"
  | "plan"
  | "portal"
  | "reconcile"
  | "seats"
  | "apple-reconcile"
  | "credits/checkout"
  | "credits/reconcile"
  | "ai-credits/checkout"
  | "ai-credits/reconcile";

function capitalized(value: string): string {
  return value ? value[0].toUpperCase() + value.slice(1).replace(/_/g, " ") : value;
}

/** The return parameters in the address when this section opened. Read once. */
function useCheckoutReturn() {
  const [returned] = useState(() => billingCheckoutReturn(
    new URLSearchParams(typeof window === "undefined" ? "" : window.location.search),
  ));
  const clear = useCallback(() => {
    const url = new URL(window.location.href);
    if (!CHECKOUT_RETURN_PARAMS.some((name) => url.searchParams.has(name))) return;
    for (const name of CHECKOUT_RETURN_PARAMS) url.searchParams.delete(name);
    replaceBrowserPath(`${url.pathname}${url.search}${url.hash}`);
  }, []);
  return useMemo(() => ({ ...returned, clear }), [returned, clear]);
}

/** The list row's summary: the plan, and what is wrong with it if anything is. */
export function spaceBillingSummary(billing: SpaceBilling | undefined): string {
  if (!billing) return "Space plan and seats";
  const mark = spacePlanMark(billing);
  const seats = `${billing.seats.used} / ${billing.seats.limit} seats`;
  if (!mark || mark.state === "active") return `${mark?.label ?? capitalized(billing.plan)} · ${seats}`;
  return mark.title;
}

/** A billing date. Plans renew and end on a day, so the day is all it says. */
function formatPlanDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function SectionError({ error }: { error: string }) {
  return error ? <ErrorSlip className="mt-3" message={error} /> : null;
}

function StripeSpaceBillingSection({ userId, space }: {
  userId: string;
  space: { id: string; name: string } | null;
}) {
  const queryClient = useQueryClient();
  const spaceId = space?.id ?? null;
  const billingQuery = useSpaceBilling(userId, spaceId);
  const billing = billingQuery.data ?? null;
  const [interval, setInterval] = useState<"month" | "year">("month");
  const [selectedPlan, setSelectedPlan] = useState<"pro" | "business">("pro");
  const [seats, setSeats] = useState(1);
  const [proSeats, setProSeats] = useState(1);
  const [seatsUpdated, setSeatsUpdated] = useState(false);
  const [planUpdated, setPlanUpdated] = useState(false);
  const returned = useCheckoutReturn();
  const [packSession] = useState(() => typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("credit_pack_session_id"));
  const [aiPackSession] = useState(() => typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("ai_checkout_session_id"));
  const [packConfirmed, setPackConfirmed] = useState(false);
  const [aiPackConfirmed, setAiPackConfirmed] = useState(false);
  const reconciled = useRef<string | null>(null);
  const command = useMutation({
    mutationKey: [...spaceBillingKey(userId, spaceId ?? ""), "command"],
    mutationFn: (input: { kind: BillingCommand; body?: unknown }) =>
      xmatrixApiRequest<{ checkoutUrl?: string; portalUrl?: string; billing?: SpaceBilling }>({
        url: `/api/xmatrix/spaces/${encodeURIComponent(spaceId!)}/billing/${input.kind === "apple-reconcile" ? "apple/reconcile" : input.kind}`,
        method: "POST",
        body: input.body,
      }),
    onSuccess: (payload) => {
      if (payload.billing) queryClient.setQueryData(spaceBillingKey(userId, spaceId ?? ""), payload.billing);
    },
  });
  const busy = command.isPending ? command.variables?.kind ?? null : null;
  const error = (command.error ?? billingQuery.error)?.message ?? "";

  useEffect(() => {
    if (billing) {
      setSeats(Math.max(1, billing.seats.used));
      setProSeats(Math.max(1, billing.seats.used, billing.seats.limit));
    }
  }, [billing]);

  const run = useCallback(async (kind: BillingCommand, body?: unknown) => {
    try {
      const payload = await command.mutateAsync({ kind, body });
      const destination = payload.checkoutUrl ?? payload.portalUrl;
      if (destination) window.location.assign(destination);
      return payload;
    } catch {}
  }, [command]);

  useEffect(() => {
    if (!spaceId || !billing?.canManage || !packSession) return;
    const key = `${spaceId}:pack:${packSession}`;
    if (reconciled.current === key) return;
    reconciled.current = key;
    void run("credits/reconcile", { sessionId: packSession }).then(payload => {
      if (payload?.billing) { setPackConfirmed(true); returned.clear(); }
    });
  }, [spaceId, billing?.canManage, packSession, run, returned]);

  useEffect(() => {
    if (!spaceId || !billing?.canManage || !aiPackSession) return;
    const key = `${spaceId}:ai-pack:${aiPackSession}`;
    if (reconciled.current === key) return;
    reconciled.current = key;
    void run("ai-credits/reconcile", { sessionId: aiPackSession }).then(payload => {
      if (payload?.billing) { setAiPackConfirmed(true); returned.clear(); }
    });
  }, [spaceId, billing?.canManage, aiPackSession, run, returned]);

  // A return from Checkout is confirmed by asking the Hub to reconcile that
  // session with Stripe; the webhook may not have arrived yet.
  useEffect(() => {
    if (!spaceId || !billing?.canManage) return;
    if (returned.spaceNotice !== "success" && !returned.spaceSessionId) return;
    const key = `${spaceId}:${returned.spaceSessionId || "return"}`;
    if (reconciled.current === key) return;
    reconciled.current = key;
    returned.clear();
    if (returned.spaceSessionId) void run("reconcile", { checkoutSessionId: returned.spaceSessionId });
    else if (billing.plan === "free") void run("reconcile");
  }, [billing?.canManage, billing?.plan, returned, run, spaceId]);

  if (!space) return <p className="text-sm text-muted-foreground">Open a Space to see its plan.</p>;

  const mark = spacePlanMark(billing);
  const subscription = billing?.subscription ?? null;
  const periodEnd = subscription?.currentPeriodEnd ? formatPlanDate(subscription.currentPeriodEnd) : null;
  const complimentary = subscription?.billingProvider === "grant";
  const businessAvailable = billing?.availablePlans?.business === true;
  const offerPlan: "pro" | "business" = businessAvailable ? selectedPlan : "pro";
  const price = offerPlan === "business" ? BUSINESS_SEAT_PRICE_USD[interval] : PRO_SEAT_PRICE_USD[interval];
  const isPaid = billing?.plan === "pro" || billing?.plan === "business";
  const isBusiness = billing?.plan === "business";
  const upgradeCard = billing ? (
    <StripeUpgradePlanCard
      billing={billing}
      busy={busy}
      plan={offerPlan}
      businessAvailable={businessAvailable}
      interval={interval}
      price={price}
      seats={seats}
      onPlanChange={setSelectedPlan}
      onIntervalChange={setInterval}
      onSeatsChange={setSeats}
      onCheckout={() => void run("checkout", { plan: offerPlan, interval, seatQuantity: seats })}
    />
  ) : null;
  return (
    <div className="app-settings-section min-w-0 space-y-4" data-testid="space-billing">
      {seatsUpdated && <p role="status" className={noticeClass("settled")}>Seats updated. Your Space&apos;s seat limit and prorated Agent credits are live.</p>}
      {planUpdated && <p role="status" className={noticeClass("settled")}>Plan updated. Your Space&apos;s new tier and AI Credits allowance are live.</p>}
      {packConfirmed && <p role="status" className={noticeClass("settled")}>Credit pack payment confirmed. Its credits were added to the Space.</p>}
      {aiPackConfirmed && <p role="status" className={noticeClass("settled")}>AI credit pack payment confirmed. Its credits were added to the Space&apos;s shared pool.</p>}
      {returned.spaceNotice === "success" && (
        <p className={noticeClass("settled")}>
          {isPaid ? `Payment received. ${space.name} is on ${isBusiness ? "Business" : "Pro"}.` : "Payment received. Confirming the checkout with Stripe…"}
        </p>
      )}
      {returned.spaceNotice === "cancelled" && <p className={noticeClass("settled")}>Checkout was cancelled; nothing was changed.</p>}
      {!billing ? (
        !error && <PlanCardSkeleton />
      ) : isPaid ? (
        <>
          <PlanCard
            plan="pro"
            name={isBusiness ? "Business" : complimentary ? "Pro · complimentary" : "Pro"}
            aside={periodEnd ? `${subscription?.cancelAtPeriodEnd ? "Ends" : "Renews"} ${periodEnd}` : undefined}
            title={space.name}
            state={mark && mark.state !== "active" ? { label: mark.state === "blocked" ? "Blocked" : capitalized(subscription?.status ?? "Ending"), title: mark.title, alert: mark.state === "blocked" } : null}
          >
            <SeatPips used={billing.seats.used} limit={billing.seats.limit} />
            {billing.credits && <CreditUsage billing={billing} credits={billing.credits} />}
            {billing.aiCredits && <AiCreditUsage aiCredits={billing.aiCredits} />}
            <SpaceUsage billing={billing} userId={userId} />
            <PlanFeatures features={isBusiness ? BUSINESS_PLAN_FEATURES : PRO_PLAN_FEATURES} />
          </PlanCard>
          <BillingWarnings billing={billing} spaceName={space.name} />
          {complimentary && <p className="text-sm text-muted-foreground">Complimentary Pro is active. This Space returns to Free at the end of the period with no charge.</p>}
          {!billing.canManage ? (
            <p className="text-sm text-muted-foreground">Only the Space owner can change its plan.</p>
          ) : complimentary ? (
            <div className="space-y-4">
              {billing.credits && <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button type="button" className={actionClass({ variant: "secondary", size: "md" })}
                  disabled={busy !== null} onClick={() => void run("credits/checkout")}>
                  {busy === "credits/checkout" && <AnimatedIcon icon={Loader2} className="size-4 animate-spin" />}
                  Buy {billing.credits.packCredits.toLocaleString("en-US")} credits · $10
                </button>
              </div>}
              {upgradeCard}
            </div>
          ) : (
            <div className="space-y-3">
              {subscription?.billingProvider === "stripe" && subscription.access !== "read_only" && (
                <StripeSeatAdjustment
                  billing={billing}
                  proSeats={proSeats}
                  busy={busy}
                  onSeatsChange={(next) => { setSeatsUpdated(false); setProSeats(next); }}
                  onSubmit={() => void run("seats", { seatQuantity: proSeats }).then((payload) => {
                    if (payload?.billing) setSeatsUpdated(true);
                  })}
                />
              )}
              {!isBusiness && businessAvailable && subscription?.billingProvider === "stripe" && subscription.access !== "read_only" && (
                <div className="rounded-xl border border-border bg-card/60 p-3.5 space-y-2" data-testid="business-plan-upgrade">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium">Upgrade to Business</p>
                      <p className="text-xs text-muted-foreground">Unlocks 1,500 Standard (Auto) + 500 Select AI Credits per seat each month and Space AI packs ($20/seat/mo annual or $24 monthly).</p>
                    </div>
                    <button
                      type="button"
                      className={actionClass({ variant: "primary", size: "sm" })}
                      disabled={busy !== null}
                      onClick={() => void run("plan", { plan: "business", interval }).then((payload) => {
                        if (payload?.billing) setPlanUpdated(true);
                      })}
                    >
                      {busy === "plan" && <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" />}
                      Upgrade to Business
                    </button>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {subscription?.billingProvider === "apple" ? <a className={actionClass({ variant: "secondary", size: "md" })} href="https://apps.apple.com/account/subscriptions">Manage in App Store</a>
                  : subscription?.billingProvider === "google" ? <a className={actionClass({ variant: "secondary", size: "md" })} href="https://play.google.com/store/account/subscriptions">Manage in Google Play</a> : <button type="button" className={actionClass({ variant: "secondary", size: "md" })} disabled={busy !== null} onClick={() => void run("portal")}>
                  {busy === "portal" ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : <ExternalLink className="size-4" />}
                  Manage subscription
                </button>}
                {subscription?.billingProvider !== "google" && <button type="button" className={actionClass({ variant: "secondary", size: "md" })} disabled={busy !== null} onClick={() => void run(subscription?.billingProvider === "apple" ? "apple-reconcile" : "reconcile")}>
                  <AnimatedIcon icon={RefreshCw} className={cn("size-4", busy === "reconcile" && "animate-spin")} />
                  Refresh from {subscription?.billingProvider === "apple" ? "App Store" : "Stripe"}
                </button>}
                {billing.credits && <button type="button" className={actionClass({ variant: "secondary", size: "md" })}
                  disabled={busy !== null || subscription?.access === "read_only"} onClick={() => void run("credits/checkout")}>
                  {busy === "credits/checkout" && <AnimatedIcon icon={Loader2} className="size-4 animate-spin" />}
                  Buy {billing.credits.packCredits.toLocaleString("en-US")} credits · $10
                </button>}
                {isBusiness && billing.aiCredits && (
                  <>
                    <button type="button" className={actionClass({ variant: "secondary", size: "md" })}
                      disabled={busy !== null || subscription?.access === "read_only"}
                      onClick={() => void run("ai-credits/checkout", { packKind: "monthly" })}>
                      {busy === "ai-credits/checkout" && <AnimatedIcon icon={Loader2} className="size-4 animate-spin" />}
                      Buy {billing.aiCredits.sharedPacks.monthlyPackCredits.toLocaleString("en-US")} AI credits · $10 (monthly)
                    </button>
                    <button type="button" className={actionClass({ variant: "secondary", size: "md" })}
                      disabled={busy !== null || subscription?.access === "read_only"}
                      onClick={() => void run("ai-credits/checkout", { packKind: "permanent" })}>
                      {busy === "ai-credits/checkout" && <AnimatedIcon icon={Loader2} className="size-4 animate-spin" />}
                      Buy {billing.aiCredits.sharedPacks.permanentPackCredits.toLocaleString("en-US")} AI credits · $13 (never expires)
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <PlanCard
            plan="free"
            name="Free"
            aside={billing.freeUsage.resetsOn ? `Resets ${formatPlanDate(billing.freeUsage.resetsOn)}` : undefined}
            title={space.name}
          >
            <div className="space-y-1">
              <PlanMeter label="Collaboration Credits" used={billing.freeUsage.used ?? billing.freeUsage.acceptedMessages} limit={billing.freeUsage.limit} />
              <p className="text-xs text-muted-foreground">
                {billing.canManage ? "Shared across your Free Spaces" : "Shared across the owner's Free Spaces"}
                {billing.freeUsage.resetsOn ? ` · resets ${formatPlanDate(billing.freeUsage.resetsOn)}` : ""}
              </p>
            </div>
            {billing.aiCredits && <AiCreditUsage aiCredits={billing.aiCredits} />}
            <SpaceUsage billing={billing} userId={userId} />
            <SeatPips used={billing.seats.used} limit={billing.seats.limit} />
          </PlanCard>
          <BillingWarnings billing={billing} spaceName={space.name} />
          {billing.canManage && <RedeemProCode key={JSON.stringify([userId, space.id])}
            userId={userId} space={space} disabled={busy !== null} />}
          {upgradeCard}
        </>
      )}
      <SectionError error={error} />
    </div>
  );
}

function BillingWarnings({ billing, spaceName }: { billing: SpaceBilling; spaceName: string }) {
  return (
    <>
      {billing.subscription?.access === "read_only" && (
        <p className={noticeClass("alert")}>{spaceName} is read-only until the past-due payment is resolved.</p>
      )}
      {billing.credits?.paused && (
        <p className={noticeClass("alert")}>
          {spaceName} has used this month&apos;s Agent credits. Agents and apps can write again on{" "}
          {formatPlanDate(billing.credits.resetsOn)}, or sooner with a credit pack. People can still write.
        </p>
      )}
      {billing.seatAdjustmentRequired && (
        <p className={noticeClass("alert")}>
          More members than purchased seats. {billing.canManage && billing.subscription?.billingProvider === "stripe"
            ? "Add seats below or remove extra billable members before sending new messages."
            : "Remove extra billable members before sending new messages."}
        </p>
      )}
    </>
  );
}


/*
 * A paid plan is a pane of liquid glass set into the app's wood plank, its
 * name and marks in brass and its text in black; Free is the paper it sits
 * on, outlined in ink. The difference is the material, not a louder colour. An offer for Pro is the same
 * plank with a paper stub below it, where the choices and the button live.
 */
function PlanCard({ plan, name, aside, title, state, stub, children }: {
  plan: "pro" | "free";
  name: string;
  aside?: string;
  title: string;
  state?: { label: string; title: string; alert: boolean } | null;
  stub?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const face = (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="app-plan-name">{name}</h3>
        <span className="app-plan-aside flex items-center gap-2">
          {state && <span className={statusChipClass(state.alert ? "alert" : "secondary")} title={state.title}>{state.label}</span>}
          {aside}
        </span>
      </div>
      <p className="app-plan-title mt-1 [overflow-wrap:anywhere]">{title}</p>
      {children && <div className="app-plan-body mt-5 space-y-5">{children}</div>}
    </>
  );
  return (
    plan === "pro" ? (
      <WoodPanel as="section" className="app-plan-card" data-plan="pro">
        <LiquidGlassCard className="app-plan-card-face">{face}</LiquidGlassCard>
        {stub && <div className="app-plan-stub">{stub}</div>}
      </WoodPanel>
    ) : (
      <section className="app-plan-card" data-plan="free">
        <div className="app-plan-card-face">{face}</div>
        {stub && <div className="app-plan-stub">{stub}</div>}
      </section>
    )
  );
}

/** Seats are people, so each one is a mark of its own while there are few enough to count. */
function SeatPips({ used, limit }: { used: number; limit: number }) {
  if (limit > 24) return <PlanMeter label="Seats" used={used} limit={limit} />;
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="app-plan-meter-label">{used} of {limit} seats used</span>
      <span className="flex gap-1" role="meter" aria-label="Seats" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used}>
        {Array.from({ length: limit }, (_, index) => (
          <span key={index} className="app-plan-pip" data-used={index < used ? "true" : undefined} />
        ))}
      </span>
    </div>
  );
}

/** The month's Agent credits: included first, then packs, then the grace. */
function CreditUsage({ billing, credits }: { billing: SpaceBilling; credits: SpaceCredits }) {
  const waived = billing.usage?.waived === true;
  const extra = waived ? `not charged · resets ${formatPlanDate(credits.resetsOn)}` : [
    credits.baseIncluded && credits.baseIncluded > credits.included
      ? `prorated this month (${credits.baseIncluded.toLocaleString()} next month)` : null,
    credits.packBalance > 0 || credits.packUsed > 0
      ? `${credits.packBalance.toLocaleString()} pack credits left` : null,
    credits.graceUsed > 0 ? `${credits.graceUsed.toLocaleString()} of ${credits.grace.toLocaleString()} grace used` : null,
    `resets ${formatPlanDate(credits.resetsOn)}`,
  ].filter(Boolean).join(" · ");
  return (
    <div className="space-y-1">
      <PlanMeter label="Agent credits" used={waived ? allowanceUsed(billing) : credits.includedUsed} limit={credits.included}
        charged={!waived} />
      <p className="text-xs text-muted-foreground">{extra}</p>
    </div>
  );
}

function AiCreditUsage({ aiCredits }: { aiCredits: SpaceAiCredits }) {
  if (aiCredits.plan !== "business") {
    return (
      <div className="space-y-1" data-testid="ai-credits-trial">
        <PlanMeter label="Built-in AI trial (one-time)" used={aiCredits.trial.used} limit={aiCredits.trial.limit} />
        <p className="text-xs text-muted-foreground">
          {aiCredits.trial.remaining > 0
            ? `${aiCredits.trial.remaining.toLocaleString()} one-time Auto credits left across your account. Upgrade to Business for monthly AI pools.`
            : "One-time Built-in AI trial used up. Upgrade to Business for 1,500 Standard + 500 Select credits per seat each month."}
        </p>
      </div>
    );
  }
  const sharedSummary = [
    aiCredits.sharedPacks.monthlyBalance > 0 || aiCredits.sharedPacks.monthlyUsed > 0
      ? `${aiCredits.sharedPacks.monthlyBalance.toLocaleString()} monthly shared pack left` : null,
    aiCredits.sharedPacks.permanentBalance > 0 || aiCredits.sharedPacks.permanentUsed > 0
      ? `${aiCredits.sharedPacks.permanentBalance.toLocaleString()} non-expiring pack left` : null,
    `resets ${formatPlanDate(aiCredits.resetsOn)}`,
  ].filter(Boolean).join(" · ");
  return (
    <div className="space-y-3" data-testid="ai-credits-business">
      <PlanMeter label="AI Credits · Standard (Auto)" used={aiCredits.standard.used} limit={aiCredits.standard.included} />
      <PlanMeter label="AI Credits · Select & Managed" used={aiCredits.select.used} limit={aiCredits.select.included} />
      <p className="text-xs text-muted-foreground">{sharedSummary}</p>
    </div>
  );
}

/** `charged` false: an allowance counted but never enforced, so reaching it is no alarm. */
function PlanMeter({ label, used, limit, charged = true }: { label: string; used: number; limit: number; charged?: boolean }) {
  const ratio = limit > 0 ? Math.min(1, used / limit) : 0;
  return (
    <div className="app-plan-meter" data-full={charged && ratio >= 1 ? "true" : undefined}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="app-plan-meter-label">{label}</span>
        <span className="app-plan-meter-label tabular-nums">{used.toLocaleString()} of {limit.toLocaleString()}</span>
      </div>
      <div className="app-plan-meter-track mt-2" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used}>
        <span className="app-plan-meter-fill" style={{ width: `${Math.max(ratio * 100, used > 0 ? 1 : 0)}%` }} />
      </div>
    </div>
  );
}

function PlanFeatures({ features }: { features: readonly string[] }) {
  return (
    <ul className="app-plan-features grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
      {features.map((feature) => (
        <li key={feature} className="flex items-start gap-2">
          <Check className="app-plan-check mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {feature}
        </li>
      ))}
    </ul>
  );
}


/** Placeholder plan card inside PlanCard's own classes while billing state loads. */
function PlanCardSkeleton() {
  return (
    <section className="app-plan-card app-skeleton-inert" data-plan="free" role="status" aria-label="Loading plan">
      <div className="app-plan-card-face" aria-hidden="true">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="app-plan-name"><SkeletonBar width="4.5rem" /></h3>
          <span className="app-plan-aside"><SkeletonBar width="6.5rem" /></span>
        </div>
        <p className="app-plan-title mt-1"><SkeletonBar width="11rem" /></p>
        <div className="app-plan-body mt-5 space-y-5">
          <div className="app-plan-meter">
            <div className="flex items-baseline justify-between gap-3">
              <span className="app-plan-meter-label"><SkeletonBar width="8rem" /></span>
              <span className="app-plan-meter-label"><SkeletonBar width="4.5rem" /></span>
            </div>
            <div className="app-plan-meter-track mt-2" />
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="app-plan-meter-label"><SkeletonBar width="7rem" /></span>
            <SkeletonBar width="4rem" />
          </div>
        </div>
      </div>
    </section>
  );
}

function StripeSeatAdjustment({ billing, proSeats, busy, onSeatsChange, onSubmit }: {
  billing: SpaceBilling;
  proSeats: number;
  busy: string | null;
  onSeatsChange: (next: number) => void;
  onSubmit: () => void;
}) {
  const minSeats = Math.max(1, billing.seats.used);
  const currentSeats = billing.seats.limit;
  const unchanged = proSeats === currentSeats;
  const increasing = proSeats > currentSeats;
  const preview = useMemo(() => {
    if (!increasing || !billing.credits) return null;
    const cancelEnd = billing.subscription?.cancelAtPeriodEnd && billing.subscription.currentPeriodEnd
      ? Date.parse(billing.subscription.currentPeriodEnd) : null;
    return prorateSeatCreditChange({
      oldSeats: currentSeats,
      newSeats: proSeats,
      remainingPermille: utcMonthRemainingPermille(Date.now(), cancelEnd),
      priorIncludedWithheld: billing.credits.includedProrationWithheld ?? 0,
      priorGraceWithheld: 0,
      creditsPerSeat: billing.credits.packCredits,
      gracePerSeat: Math.floor(billing.credits.packCredits / 2),
    });
  }, [billing.credits, billing.subscription?.cancelAtPeriodEnd, billing.subscription?.currentPeriodEnd, currentSeats, increasing, proSeats]);
  return (
    <div className="rounded-xl border border-border bg-card/60 p-3.5 space-y-2" data-testid="pro-seat-adjustment">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-3 text-sm font-medium">
          Seats
          <input
            className="w-16 rounded-md border border-border bg-background px-2 py-1 text-right tabular-nums"
            type="number"
            min={minSeats}
            max={99}
            value={proSeats}
            onChange={(event) => onSeatsChange(Math.min(99, Math.max(minSeats, Number(event.target.value) || minSeats)))}
          />
        </label>
        <button
          type="button"
          className={actionClass({ variant: "primary", size: "sm" })}
          disabled={busy !== null || unchanged}
          onClick={onSubmit}
        >
          {busy === "seats" && <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" />}
          {increasing ? `Add ${proSeats - currentSeats} seat${proSeats - currentSeats === 1 ? "" : "s"}` : "Update seats"}
        </button>
      </div>
      <p className="text-xs text-muted-foreground">
        {increasing
          ? `Adds ~${(preview?.addedIncluded ?? 0).toLocaleString()} prorated Agent credits for the rest of this UTC month (${(proSeats * (billing.credits?.packCredits ?? 5000)).toLocaleString()} next month). Stripe charges the prorated seat difference now.`
          : "Adjust seats for your team (1–99). Decreases apply proration credit to your next Stripe invoice."}
      </p>
    </div>
  );
}

function StripeUpgradePlanCard({
  billing,
  busy,
  plan,
  businessAvailable,
  interval,
  price,
  seats,
  onPlanChange,
  onIntervalChange,
  onSeatsChange,
  onCheckout,
}: {
  billing: SpaceBilling;
  busy: string | null;
  plan: "pro" | "business";
  businessAvailable: boolean;
  interval: "month" | "year";
  price: number;
  seats: number;
  onPlanChange: (next: "pro" | "business") => void;
  onIntervalChange: (next: "month" | "year") => void;
  onSeatsChange: (next: number) => void;
  onCheckout: () => void;
}) {
  const isBusiness = plan === "business";
  return (
    <PlanCard
      plan="pro"
      name={isBusiness ? "Business" : "Pro"}
      aside={interval === "year" ? `$${price} a seat, yearly` : `$${price} a seat, monthly`}
      title={isBusiness
        ? "Built-in Document AI, xMatrix Managed credits, and full team collaboration."
        : "Room for your whole team, with Collaboration Credits for every seat."}
      stub={billing.canManage ? (
        <div className="space-y-3">
          {businessAvailable && (
            <SegmentedTabs
              label="Plan tier"
              value={plan}
              onChange={onPlanChange}
              items={[
                { key: "pro", label: "Pro · $10" },
                { key: "business", label: "Business · $20/yr" },
              ]}
            />
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedTabs
              label="Billing interval"
              value={interval}
              onChange={onIntervalChange}
              items={[{ key: "month", label: "Monthly" }, { key: "year", label: isBusiness ? "Yearly, $20/mo" : "Yearly, save 20%" }]}
            />
            <label className="flex w-full items-center justify-between gap-3 text-sm font-medium sm:w-auto">
              People
              <input
                className="w-16 rounded-md border border-border bg-background px-2 py-1.5 text-right tabular-nums"
                type="number"
                min={Math.max(1, billing.seats.used)}
                max={99}
                value={seats}
                onChange={(event) => onSeatsChange(Math.min(99, Math.max(Math.max(1, billing.seats.used), Number(event.target.value) || 1)))}
              />
            </label>
          </div>
          <button type="button" className={actionClass({ variant: "primary", size: "lg" }, "w-full")} disabled={busy !== null}
            onClick={onCheckout}>
            {busy === "checkout" && <AnimatedIcon icon={Loader2} className="size-4 animate-spin" />}
            Upgrade to {isBusiness ? "Business" : "Pro"} for ${price * seats} a {interval === "year" ? "year" : "month"}
          </button>
          <p className="text-xs text-muted-foreground">
            Renews until you cancel in the billing portal; cancelling takes effect at the end of the paid period.
            Tax is added at checkout. See <Link className="underline underline-offset-4" href="/terms#billing">Terms §11</Link>.
          </p>
        </div>
      ) : <p className="text-sm">Ask the Space owner to upgrade.</p>}
    >
      <PlanFeatures features={isBusiness ? BUSINESS_PLAN_FEATURES : PRO_PLAN_FEATURES} />
    </PlanCard>
  );
}

/**
 * The store app a Space is bought through decides who charges: the iPhone and
 * Android apps sell through their own store, never Stripe checkout.
 */
export function SpaceBillingSection(props: { userId: string; space: { id: string; name: string } | null }) {
  const [store, setStore] = useState<"apple" | "google" | "web" | null>(null);
  useEffect(() => {
    const platform = getDesktopBridge()?.platform;
    setStore(platform === "ios" ? "apple" : platform === "android" ? "google" : "web");
  }, []);
  if (store === null) {
    return (
      <div className="app-settings-section min-w-0 space-y-4">
        <PlanCardSkeleton />
      </div>
    );
  }
  return store === "apple" ? <AppleSpaceBillingSection {...props} />
    : store === "google" ? <GooglePlaySpaceBillingSection {...props} /> : <StripeSpaceBillingSection {...props} />;
}
