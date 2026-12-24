"use client";

import { freeUsageAttributionSplit } from "@xmatrix/core-mbt";
import { Face, type FaceOf } from "./face";
import type { SpaceBilling, SpaceUsageItem } from "./space-billing";

/*
 * Who used a Space's allowance this UTC month, read from the ledger the Hub
 * advances in the same statement that counts each write
 * (docs/design/agent-credits.md#who-used-it). A paid Space shows this month's
 * Agent credits; a Free Space shows this month's Collaboration Credits spent
 * here plus a privacy-preserving aggregate for the owner's other Free Spaces.
 */

/** What the allowance meter shows as used: the counters, or the ledger when credits are not charged. */
export function allowanceUsed(billing: SpaceBilling): number {
  const usage = billing.usage;
  if ((billing.plan === "pro" || billing.plan === "business") && billing.credits) {
    const counted = billing.credits.includedUsed + billing.credits.packUsed + billing.credits.graceUsed;
    return usage?.waived ? itemizedTotal(usage.items) : counted;
  }
  return billing.freeUsage.used ?? billing.freeUsage.acceptedMessages;
}

function itemizedTotal(items: readonly SpaceUsageItem[]): number {
  return items.reduce((sum, item) => sum + item.units, 0);
}

function count(value: number, one: string, many: string): string {
  return `${value.toLocaleString()} ${value === 1 ? one : many}`;
}

function itemTitle(item: SpaceUsageItem, userId: string): string {
  const owner = item.ownerUserId === userId ? "you" : item.ownerName || "a former member";
  if (item.kind === "agent") return `${item.name} · ${owner === "you" ? "your Agent" : `${owner}'s Agent`}`;
  if (item.kind === "app") return `${item.name} · app`;
  if (item.kind === "x") return `Paid X actions · ${owner === "you" ? "You" : owner}`;
  return owner === "you" ? "You" : owner;
}

function itemDetail(item: SpaceUsageItem): string {
  if (item.kind === "x") return "X API calls";
  return [
    item.messages ? count(item.messages, "message", "messages") : null,
    item.pageRevisions ? count(item.pageRevisions, "page edit", "page edits") : null,
  ].filter(Boolean).join(" · ");
}

function itemFace(item: SpaceUsageItem, userId: string): FaceOf {
  if (item.kind === "agent") {
    return { kind: "agent", name: item.name || "Agent", harness: item.harness ?? item.name };
  }
  if (item.kind === "app") {
    const id = item.name.replace(/^app:/u, "");
    return { kind: "app", id, name: id || "App" };
  }
  if (item.kind === "x") return { kind: "app", id: "x", name: "X" };
  const owner = item.ownerName || (item.ownerUserId === userId ? "You" : "a former member");
  return item.ownerUserId ? { kind: "user", id: item.ownerUserId, name: owner } : { kind: "external", name: owner };
}

export function SpaceUsage({ billing, userId }: { billing: SpaceBilling; userId: string }) {
  const usage = billing.usage;
  if (!usage) return null;
  const credit = usage.meter === "credit";
  const accountFree = !credit && billing.freeUsage.scope !== "space";
  const itemized = itemizedTotal(usage.items);
  const split = freeUsageAttributionSplit({
    accountUsed: allowanceUsed(billing),
    spaceItemizedUsed: itemized,
  });
  const remainder = usage.waived ? 0
    : accountFree && typeof usage.otherSpacesUsed === "number" ? usage.otherSpacesUsed : split.otherSpacesUsed;
  const yours = usage.items.filter((item) => item.ownerUserId === userId).reduce((sum, item) => sum + item.units, 0);
  const unit = "credits";
  return (
    <div className="space-y-3" data-testid="space-usage">
      <div className="flex items-baseline justify-between gap-3">
        <span className="app-plan-meter-label">Used this month</span>
        <span className="app-plan-meter-label tabular-nums">You and your Agents: {yours.toLocaleString()} {unit}</span>
      </div>
      {usage.items.length === 0 && remainder === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing yet.</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {usage.items.map((item) => (
            <li key={`${item.kind}:${item.ownerUserId}:${item.name}`} className="flex items-start justify-between gap-3">
              <span className="flex min-w-0 items-start gap-2">
                <Face of={itemFace(item, userId)} size="xs" shape="circle" glass={false}
                  className="app-usage-face shrink-0" />
                <span className="min-w-0">
                  <span className="font-medium [overflow-wrap:anywhere]">{itemTitle(item, userId)}</span>
                  <span className="text-muted-foreground"> · {itemDetail(item)}</span>
                </span>
              </span>
              <span className="shrink-0 tabular-nums">{item.units.toLocaleString()}</span>
            </li>
          ))}
          {remainder > 0 && (
            <li className="flex items-baseline justify-between gap-3 text-muted-foreground">
              <span>{accountFree ? "Used in other Free Spaces" : "Counted before itemizing began"}</span>
              <span className="shrink-0 tabular-nums">{remainder.toLocaleString()}</span>
            </li>
          )}
        </ul>
      )}
      {usage.waived && (
        <p className="text-xs text-muted-foreground">
          This is the deployment&apos;s own Space: its credits are counted here but never charged, and its Agents never pause.
        </p>
      )}
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer select-none">How credits are counted</summary>
        {credit ? (
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>Each message or page edit by an Agent, and each message from an app (connector results), uses 1 credit.</li>
            <li>What people write is free, and so are xMatrix&apos;s own notices. Reading never costs anything.</li>
            <li>Paid X actions use the same balance at their own rates. <a className="underline" href="/docs/connectors#x-credits" target="_blank" rel="noreferrer">See X credit rates</a>.</li>
            <li>Each seat includes {billing.credits ? count(billing.credits.included / Math.max(1, billing.seats.limit), "credit", "credits") : "its credits"} a month, shared across the Space and reset on the 1st (UTC). Then credit packs are used, then a grace of half the included credits; after that Agents and apps pause until the 1st or a new pack.</li>
          </ul>
        ) : (
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>Each message by a person, Agent, or app uses 1 Collaboration Credit. Page edits by the same author on the same page within 10 minutes count as 1 credit. xMatrix&apos;s own notices and reading are free.</li>
            <li>Every account includes {billing.freeUsage.limit.toLocaleString()} Collaboration Credits per UTC calendar month, shared across all Free Spaces it owns and reset on the 1st. Deleting or creating a Space does not add credits.</li>
            <li>On Pro, what people write is free and only Agent and app writes use credits.</li>
          </ul>
        )}
      </details>
    </div>
  );
}
