"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, RotateCcw } from "lucide-react";
import {
  MACHINE_HARNESS_QUOTA_RESET_CAPABILITY,
  agentPresetById,
  type HarnessActionStatus,
  type LlmQuotaResetCredits,
  type SerializedMachineDaemon,
} from "@xmatrix/protocol";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import { Button } from "@/components/ui/button";
import { noticeClass } from "@/components/ui/status-tone";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { UserFacingProblem, userErrorMessage } from "@/lib/user-facing-error";

import { formatExpiresIn, formatResetCreditsCount } from "./agent-quota-usage";
import { useOwnerDaemons } from "./harness-sign-in";
import { queueHarnessAction, readHarnessAction } from "./machine-harness-api";
import { formatQuotaResetAt } from "./workspace-shell-formatters";

export type QuotaResetTarget = {
  machineName?: string;
  key: { ownerUserId: string; machineId: string; harness: string };
};

type DaemonView = Pick<SerializedMachineDaemon, "status" | "metadata"> & { machineId?: string; hostId?: string };

/** What the viewer sees for a harness's earned quota-reset credits and whether
 * they can redeem one on this machine. */
export function harnessQuotaResetView(input: {
  target?: QuotaResetTarget;
  userId?: string;
  daemons?: readonly DaemonView[];
  resetCredits?: LlmQuotaResetCredits;
}) {
  const { target, userId, resetCredits } = input;
  const availableCount = resetCredits?.availableCount ?? 0;
  const preset = target ? agentPresetById(target.key.harness) : undefined;
  const offered = Boolean(preset?.management?.quotaReset);
  const owner = Boolean(target && userId && target.key.ownerUserId === userId);
  const daemon = target
    ? input.daemons?.find((item) => item.machineId === target.key.machineId && item.status === "online")
    : undefined;
  const capabilities = daemon?.metadata.capabilities;
  const capable = Array.isArray(capabilities) && capabilities.includes(MACHINE_HARNESS_QUOTA_RESET_CAPABILITY);
  return {
    visible: availableCount > 0,
    availableCount,
    nextExpiresAt: resetCredits?.nextExpiresAt,
    offered,
    canReset: offered && owner && availableCount > 0,
    daemon,
    blocker: !daemon
      ? "Connect this machine to reset quota."
      : !capable
        ? "Update this machine's xMatrix daemon to reset quota."
        : undefined,
  };
}

/** Queue `quota_reset` on the owner's machine and wait for its answer. */
async function redeemQuotaReset(token: string, daemon: DaemonView | undefined, harness: string): Promise<string> {
  if (!daemon?.machineId) throw new UserFacingProblem("This machine is offline.", true);
  const { controlId } = await queueHarnessAction(
    token,
    daemon.machineId,
    daemon.hostId,
    harness,
    "quota_reset",
    AbortSignal.timeout(30_000),
  );
  for (const started = Date.now(); Date.now() - started < 60_000;) {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    const status: HarnessActionStatus = await readHarnessAction(token, controlId);
    if (status.status === "queued" || status.status === "running") continue;
    if (status.status !== "succeeded") {
      throw new UserFacingProblem(status.error ?? "Could not reset quota on this machine.", true);
    }
    return status.result?.outputTail?.trim() || "Quota reset applied.";
  }
  throw new UserFacingProblem("The machine has not answered yet. Check again in a moment.", true);
}

function useQuotaResetMutation(token: string, userId: string, onReset?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { daemon: DaemonView | undefined; harness: string }) =>
      redeemQuotaReset(token, input.daemon, input.harness),
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: xmatrixQueryKeys.domain({ userId }, "agent-registration-catalog"),
      });
      onReset?.();
    },
  });
}

const COMPACT_ACTION_BUTTON_CLASS =
  "inline-flex h-6 shrink-0 items-center gap-1 rounded-[6px] bg-foreground/[0.06] px-2 text-[11px] font-medium text-foreground/85 transition-colors hover:bg-foreground/[0.11] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 data-[armed]:bg-destructive/12 data-[armed]:text-destructive";

function OwnerResetControl({
  target,
  token,
  userId,
  resetCredits,
  compact,
  onReset,
}: {
  target: QuotaResetTarget;
  token: string;
  userId: string;
  resetCredits: LlmQuotaResetCredits;
  compact: boolean;
  onReset?: () => void;
}) {
  const daemons = useOwnerDaemons(token, userId);
  const view = harnessQuotaResetView({ target, userId, daemons: daemons.data, resetCredits });
  const mutation = useQuotaResetMutation(token, userId, onReset);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    setArmed(false);
  }, [target.key.machineId, target.key.harness, resetCredits.availableCount]);

  if (!view.canReset) return null;

  const trigger = () => {
    if (!armed) {
      setArmed(true);
      return;
    }
    setArmed(false);
    mutation.mutate({ daemon: view.daemon, harness: target.key.harness });
  };

  if (compact) {
    return (
      <div className="flex flex-col items-end gap-1">
        <button
          type="button"
          data-action="quota-reset"
          data-armed={armed || undefined}
          disabled={mutation.isPending || Boolean(view.blocker)}
          title={view.blocker ?? (armed ? "Click again to redeem 1 reset credit" : "Redeem 1 reset credit to reset quota")}
          className={COMPACT_ACTION_BUTTON_CLASS}
          onClick={trigger}
          onBlur={() => setArmed(false)}
        >
          {mutation.isPending
            ? <AnimatedIcon icon={Loader2} className="size-3 animate-spin" aria-hidden="true" />
            : <RotateCcw className="size-3" aria-hidden="true" />}
          <span>{mutation.isPending ? "Resetting…" : armed ? "Confirm" : "Reset"}</span>
        </button>
        {mutation.isError && (
          <p role="status" className="text-right text-[10.5px] leading-3.5 text-destructive">
            {userErrorMessage(mutation.error, "Couldn't send that to the machine")}
          </p>
        )}
        {mutation.isSuccess && (
          <p role="status" className="text-right text-[10.5px] leading-3.5 text-muted-foreground">
            {mutation.data}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2 text-sm" data-testid="harness-quota-reset" aria-busy={mutation.isPending || undefined}>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-muted-foreground">
          Redeem one reset credit on {target.machineName ?? "this machine"} to reset eligible usage windows now.
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          {armed && !mutation.isPending && (
            <Button size="sm" variant="ghost" onClick={() => setArmed(false)}>
              Cancel
            </Button>
          )}
          <Button
            size="sm"
            variant={armed ? "destructive" : "outline"}
            disabled={mutation.isPending || Boolean(view.blocker)}
            title={view.blocker}
            onClick={trigger}
          >
            {mutation.isPending
              ? <AnimatedIcon icon={Loader2} className="animate-spin" />
              : <RotateCcw />}
            {mutation.isPending ? "Resetting…" : armed ? "Confirm reset" : "Reset quota"}
          </Button>
        </div>
      </div>
      {view.blocker && <p className="text-xs text-muted-foreground">{view.blocker}</p>}
      {mutation.isError && (
        <p role="status" className={noticeClass("alert", "rounded-lg p-3")}>
          {userErrorMessage(mutation.error, "Couldn't send that to the machine")}
        </p>
      )}
      {mutation.isSuccess && (
        <p role="status" className={noticeClass("settled", "rounded-lg p-3")}>
          {mutation.data}
        </p>
      )}
    </div>
  );
}

/**
 * Displays earned quota-reset credits (count + earliest expiration) and, for
 * the machine's owner on a supporting harness, an armed action to redeem one.
 */
export function HarnessQuotaReset({
  target,
  resetCredits,
  now,
  token,
  userId,
  compact = false,
  onReset,
}: {
  target?: QuotaResetTarget;
  resetCredits?: LlmQuotaResetCredits;
  now: number;
  token?: string;
  userId?: string;
  /** Compact strip for the Channel agent popover card; otherwise Agents page action row. */
  compact?: boolean;
  onReset?: () => void;
}) {
  const countLabel = formatResetCreditsCount(resetCredits);
  if (!countLabel || !resetCredits) return null;

  const preset = target ? agentPresetById(target.key.harness) : undefined;
  const canRenderOwnerAction = Boolean(
    target && token && userId && target.key.ownerUserId === userId && preset?.management?.quotaReset,
  );

  if (!compact) {
    if (!canRenderOwnerAction || !target || !token || !userId) return null;
    return (
      <OwnerResetControl
        target={target}
        token={token}
        userId={userId}
        resetCredits={resetCredits}
        compact={false}
        onReset={onReset}
      />
    );
  }

  const shortExpiry = resetCredits.nextExpiresAt
    ? formatQuotaResetAt(resetCredits.nextExpiresAt, "short")
    : undefined;
  const longExpiry = resetCredits.nextExpiresAt
    ? formatQuotaResetAt(resetCredits.nextExpiresAt, "long")
    : undefined;
  const relativeExpiry = formatExpiresIn(resetCredits.nextExpiresAt, now);
  const titleParts = [
    countLabel,
    longExpiry ? `expires ${longExpiry}` : undefined,
    relativeExpiry ? `(${relativeExpiry})` : undefined,
  ].filter(Boolean);

  return (
    <div
      data-rail-agent-reset-credits
      className="flex min-w-0 items-center justify-between gap-2 rounded-[8px] bg-foreground/[0.045] px-2.5 py-1.5 text-[11px] leading-4"
      title={titleParts.join(" · ")}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-1 text-muted-foreground">
        <span className="font-medium text-foreground/90 tabular-nums">{countLabel}</span>
        {(shortExpiry || relativeExpiry) && (
          <>
            <span aria-hidden="true">·</span>
            <span className="truncate tabular-nums">
              {shortExpiry ? `exp ${shortExpiry}` : relativeExpiry}
            </span>
          </>
        )}
      </div>
      {canRenderOwnerAction && target && token && userId && (
        <OwnerResetControl
          target={target}
          token={token}
          userId={userId}
          resetCredits={resetCredits}
          compact
          onReset={onReset}
        />
      )}
    </div>
  );
}
