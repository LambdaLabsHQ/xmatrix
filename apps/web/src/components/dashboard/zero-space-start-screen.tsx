"use client";

import { useState } from "react";
import { Check, Download, Loader2, PlusCircle } from "lucide-react";
import { WORKSPACE_IMPORT_SOURCES, type SerializedMachineDaemon, type SerializedSpace } from "@xmatrix/protocol";
import { actionClass } from "@/components/ui/action-tone";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { ErrorSlip } from "@/components/ui/error-notice";
import { Input } from "@/components/ui/input";
import { ONBOARDING_COPY } from "@/lib/onboarding-copy";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { isLiveMachineDaemon } from "./machine-daemon-presence";

export type ZeroSpaceDesktopMachine =
  | { readonly connected: false }
  | { readonly connected: true; readonly label: string };

export function resolveZeroSpaceDesktopMachine(input: {
  readonly client?: string;
  readonly daemonState?: string;
  readonly machineId?: string;
  readonly userId?: string;
  readonly daemons: readonly SerializedMachineDaemon[];
}): ZeroSpaceDesktopMachine | null {
  if (input.client !== "desktop") return null;
  // A local service can be running before it connects or for a previous account.
  const online = input.daemonState === "running" && input.machineId && input.userId
    && input.daemons.find((daemon) => daemon.userId === input.userId
      && daemon.machineId === input.machineId && isLiveMachineDaemon(daemon));
  return online
    ? { connected: true, label: online.machineName || online.name }
    : { connected: false };
}

/**
 * First-time landing choice for a brand-new account with 0 Spaces.
 * No Space is auto-created on load: the user explicitly chooses either
 * "Start from scratch" or "Import existing content".
 */
export function ZeroSpaceStartScreen({
  creatingSpace,
  error,
  onClearError,
  onCreateBlankSpace,
  onOpenImport,
  desktopMachine,
}: {
  readonly creatingSpace: boolean;
  readonly error: string | null;
  readonly onClearError?: () => void;
  readonly onCreateBlankSpace: (name?: string) => Promise<SerializedSpace | undefined>;
  readonly onOpenImport: () => void;
  readonly desktopMachine?: ZeroSpaceDesktopMachine | null;
}) {
  const [workspaceName, setWorkspaceName] = useState("");
  const copy = ONBOARDING_COPY[useReaderLocale()].zeroSpace;
  const sourceNames = WORKSPACE_IMPORT_SOURCES.map((source) => source.label).join(", ");

  async function handleCreateSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (creatingSpace) return;
    await onCreateBlankSpace(workspaceName.trim() || undefined);
  }

  return (
    <div
      className="app-tool-paper app-tool-detail flex min-h-0 flex-1 items-start justify-center overflow-y-auto px-5 md:px-6"
      data-testid="zero-space-start"
    >
      <div className="w-full max-w-2xl space-y-6 pt-[calc(var(--mobile-topbar-space,3.75rem)+1rem)] pb-24 md:py-12">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {copy.title}
          </h1>
          <p className="text-sm text-muted-foreground">
            {copy.subtitle}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <form
            onSubmit={(event) => void handleCreateSubmit(event)}
            className="flex flex-col justify-between gap-4 rounded-xl border border-border/80 bg-background/70 p-5"
            data-testid="zero-space-start-scratch"
          >
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-base font-semibold text-foreground">
                <PlusCircle className="size-4 text-muted-foreground" />
                {copy.scratchTitle}
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {copy.scratchBody}
              </p>
              <Input
                value={workspaceName}
                onChange={(event) => {
                  setWorkspaceName(event.target.value);
                  if (error) onClearError?.();
                }}
                disabled={creatingSpace}
                placeholder={copy.namePlaceholder}
                aria-label={copy.nameAriaLabel}
                data-testid="zero-space-name-input"
              />
            </div>
            <button
              type="submit"
              disabled={creatingSpace}
              className={actionClass({ variant: "primary" })}
              data-testid="zero-space-create-btn"
            >
              {creatingSpace ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : <PlusCircle className="size-4" />}
              {creatingSpace ? copy.creating : copy.createAction}
            </button>
          </form>

          <div
            className="flex flex-col justify-between gap-4 rounded-xl border border-border/80 bg-background/70 p-5"
            data-testid="zero-space-start-import"
          >
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-base font-semibold text-foreground">
                <Download className="size-4 text-muted-foreground" />
                {copy.importTitle}
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {copy.importBody}
              </p>
              <p className="text-[11px] leading-relaxed text-muted-foreground/80">
                {copy.supports(sourceNames)}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenImport}
              className={actionClass({ variant: "secondary" })}
              data-testid="zero-space-import-btn"
            >
              <Download className="size-4" />
              {copy.importAction}
            </button>
          </div>
        </div>

        {desktopMachine && (
          <p
            role="status"
            data-testid="zero-space-desktop-status"
            className="flex items-center gap-2 text-xs text-muted-foreground"
          >
            {desktopMachine.connected
              ? <Check className="size-3.5 shrink-0 text-foreground" aria-hidden="true" />
              : <AnimatedIcon icon={Loader2} className="size-3.5 shrink-0 animate-spin" />}
            <span>
              {desktopMachine.connected
                ? copy.desktopConnected(desktopMachine.label)
                : copy.desktopConnecting}
            </span>
          </p>
        )}

        {error ? (
          <ErrorSlip testId="zero-space-error" message={error} onDismiss={onClearError} />
        ) : null}
      </div>
    </div>
  );
}
