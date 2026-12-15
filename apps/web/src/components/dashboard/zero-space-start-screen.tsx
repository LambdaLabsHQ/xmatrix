"use client";

import { useState } from "react";
import { Download, Loader2, PlusCircle } from "lucide-react";
import { WORKSPACE_IMPORT_SOURCES, type SerializedSpace } from "@xmatrix/protocol";
import { actionClass } from "@/components/ui/action-tone";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { ErrorSlip } from "@/components/ui/error-notice";
import { Input } from "@/components/ui/input";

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
}: {
  readonly creatingSpace: boolean;
  readonly error: string | null;
  readonly onClearError?: () => void;
  readonly onCreateBlankSpace: (name?: string) => Promise<SerializedSpace | undefined>;
  readonly onOpenImport: () => void;
}) {
  const [workspaceName, setWorkspaceName] = useState("");
  const sourceNames = WORKSPACE_IMPORT_SOURCES.map((source) => source.label).join(", ");

  async function handleCreateSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (creatingSpace) return;
    await onCreateBlankSpace(workspaceName.trim() || undefined);
  }

  return (
    <div
      className="app-tool-paper app-tool-detail app-below-band flex min-h-0 flex-1 items-start justify-center overflow-y-auto px-5 md:px-6"
      data-testid="zero-space-start"
    >
      <div className="w-full max-w-2xl space-y-6 pt-[calc(var(--mobile-topbar-space,3.75rem)+1rem)] pb-24 md:py-12">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Choose how to start
          </h1>
          <p className="text-sm text-muted-foreground">
            Create a fresh workspace or bring in your existing pages, threads, and docs.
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
                Start from scratch
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Create a new empty Space for your team, flows, and Memory pages.
              </p>
              <Input
                value={workspaceName}
                onChange={(event) => {
                  setWorkspaceName(event.target.value);
                  if (error) onClearError?.();
                }}
                disabled={creatingSpace}
                placeholder="My workspace"
                aria-label="Workspace name"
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
              {creatingSpace ? "Creating…" : "Create workspace"}
            </button>
          </form>

          <div
            className="flex flex-col justify-between gap-4 rounded-xl border border-border/80 bg-background/70 p-5"
            data-testid="zero-space-start-import"
          >
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-base font-semibold text-foreground">
                <Download className="size-4 text-muted-foreground" />
                Import existing content
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Preview your content first, then create a new Space or merge into an existing one.
              </p>
              <p className="text-[11px] leading-relaxed text-muted-foreground/80">
                Supports {sourceNames}.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenImport}
              className={actionClass({ variant: "secondary" })}
              data-testid="zero-space-import-btn"
            >
              <Download className="size-4" />
              Import content
            </button>
          </div>
        </div>

        {error ? (
          <ErrorSlip testId="zero-space-error" message={error} onDismiss={onClearError} />
        ) : null}
      </div>
    </div>
  );
}
