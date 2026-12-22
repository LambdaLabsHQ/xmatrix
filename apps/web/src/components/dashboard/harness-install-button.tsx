"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { agentPresetForLauncher, type SerializedMachineDaemon } from "@xmatrix/protocol";
import { Download, Loader2 } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { actionClass } from "@/components/ui/action-tone";
import { ONBOARDING_COPY } from "@/lib/onboarding-copy";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { UserFacingProblem, userErrorMessage } from "@/lib/user-facing-error";
import { queueHarnessAction, readHarnessAction } from "./machine-harness-api";
import { machineHarnessState } from "./machine-harness-state";
import { fetchMachineDaemons } from "./workspace-admin-views";

const POLL_MS = 2_000;
/** An install the daemon has not settled in this long is reported, not waited on. */
const GIVE_UP_MS = 5 * 60_000;

export type HarnessInstallTarget = {
  readonly machineId: string;
  readonly hostId?: string;
  readonly presetId: string;
  readonly program: string;
};

/**
 * Resolves whether the current user owns an online manageable machine with an
 * install recipe for the missing harness so a `harness_missing` card can offer
 * an in-place install button.
 */
export function resolveHarnessInstallTarget(
  daemons: readonly SerializedMachineDaemon[] | undefined,
  userId: string | undefined,
  machineId: string | undefined,
  harness: string | undefined,
): HarnessInstallTarget | null {
  if (!userId || !machineId || !harness || !daemons?.length) return null;
  const preset = agentPresetForLauncher(harness);
  if (!preset || preset.id === "custom") return null;
  const daemon = daemons.find((item) => item.userId === userId && item.machineId === machineId);
  if (!daemon) return null;
  const state = machineHarnessState(daemon, userId);
  if (!state.canManage || !state.recipePlatform) return null;
  if (!preset.management?.install[state.recipePlatform]) return null;
  return {
    machineId: daemon.machineId!,
    hostId: daemon.hostId,
    presetId: preset.id,
    program: preset.displayName,
  };
}

/**
 * Installs a missing harness on the owner's online machine using its built-in
 * daemon recipe, refreshes machine inventory, and optionally retries the failed
 * Agent launch immediately afterward.
 */
export function HarnessInstallButton({
  token,
  userId,
  machineId,
  harness,
  onInstalled,
}: {
  readonly token: string | null | undefined;
  readonly userId: string | undefined;
  readonly machineId: string | undefined;
  readonly harness: string | undefined;
  readonly onInstalled?: () => Promise<void> | void;
}) {
  const queryClient = useQueryClient();
  const locale = useReaderLocale();
  const copy = ONBOARDING_COPY[locale].harnessInstall;
  const [settled, setSettled] = useState<"retrying" | "ready" | null>(null);
  const daemons = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "machine-daemons", []),
    queryFn: ({ signal }) => fetchMachineDaemons(token!, signal),
    enabled: Boolean(token && userId && machineId && harness),
    staleTime: 15_000,
  });
  const target = resolveHarnessInstallTarget(daemons.data, userId, machineId, harness);

  const install = useMutation({
    mutationFn: async (input: { session: string; target: HarnessInstallTarget }) => {
      const { controlId } = await queueHarnessAction(
        input.session,
        input.target.machineId,
        input.target.hostId,
        input.target.presetId,
        "install",
      );
      const startedAt = Date.now();
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        const status = await readHarnessAction(input.session, controlId);
        if (status.status === "queued" || status.status === "running") {
          if (Date.now() - startedAt > GIVE_UP_MS) {
            throw new UserFacingProblem(copy.stillRunning(input.target.program));
          }
          continue;
        }
        if (status.status !== "succeeded") {
          throw new UserFacingProblem(status.error || copy.failed(input.target.program));
        }
        if (status.result?.item?.installed === false) {
          throw new UserFacingProblem(copy.notFoundAfterInstall(input.target.program));
        }
        return;
      }
    },
    onSuccess: async () => {
      if (userId) {
        await queryClient.invalidateQueries({
          queryKey: xmatrixQueryKeys.domain({ userId }, "machine-daemons", []),
        });
      }
      if (onInstalled) {
        setSettled("retrying");
        await onInstalled();
      } else {
        setSettled("ready");
      }
    },
  });

  if (!token || !target) return null;
  const running = install.isPending;
  const error = install.error ? userErrorMessage(install.error, "Couldn't send that to the machine") : null;

  return (
    <span className="inline-flex flex-wrap items-center gap-2" data-testid="harness-missing-install">
      <button
        type="button"
        disabled={running || settled === "retrying"}
        onClick={() => {
          setSettled(null);
          install.mutate({ session: token, target });
        }}
        data-testid="harness-missing-install-btn"
        className={actionClass({ variant: "primary", size: "sm" })}
      >
        {running ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
        {running
          ? copy.installing(target.program)
          : onInstalled
            ? copy.installAndRetry(target.program)
            : copy.install(target.program)}
      </button>
      {settled && (
        <span role="status" className="text-[12px] leading-5 text-muted-foreground">
          {settled === "retrying" ? copy.installedRetrying(target.program) : copy.installedReady(target.program)}
        </span>
      )}
      {error && (
        <span role="alert" className="text-[12px] leading-5 text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
