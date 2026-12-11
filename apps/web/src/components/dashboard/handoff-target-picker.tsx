"use client";

import { memo, useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, Sparkles } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { cn } from "@/lib/utils";
import { Face } from "./face";
import type { HandoffActionResult, HandoffSuccessorOption } from "./handoff-candidates";

export interface HandoffTargetPickerProps {
  readonly sourceLabel: string;
  readonly options: readonly HandoffSuccessorOption[];
  readonly onBack: () => void;
  readonly onHandoff: (agent: string) => Promise<HandoffActionResult> | HandoffActionResult | void;
  readonly onComplete: () => void;
  readonly className?: string;
}

/**
 * Inline declarative Handoff successor picker (`Auto` + eligible registered
 * Space harnesses). Owns its in-flight spinner and inline refusal message so
 * the caller stays mounted until Hub accepts the handoff.
 */
export const HandoffTargetPicker = memo(function HandoffTargetPicker({
  sourceLabel,
  options,
  onBack,
  onHandoff,
  onComplete,
  className,
}: HandoffTargetPickerProps) {
  const firstOptionRef = useRef<HTMLButtonElement | null>(null);
  const [pendingAgent, setPendingAgent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = pendingAgent !== null;

  useEffect(() => {
    firstOptionRef.current?.focus({ preventScroll: true });
  }, []);

  const handleSelect = (agent: string) => {
    if (busy) return;
    setPendingAgent(agent);
    setError(null);
    void Promise.resolve(onHandoff(agent))
      .then((outcome) => {
        if (!outcome || outcome.ok) {
          setPendingAgent(null);
          onComplete();
          return;
        }
        setPendingAgent(null);
        setError(outcome.error || "Couldn't hand off this Agent.");
      })
      .catch(() => {
        setPendingAgent(null);
        setError("Couldn't hand off this Agent.");
      });
  };

  return (
    <div
      data-testid="handoff-target-picker"
      className={cn("space-y-1.5", className)}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          data-action="back"
          aria-label="Back from handoff"
          disabled={busy}
          onClick={onBack}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
        </button>
        <p className="min-w-0 truncate text-[11.5px] font-medium text-foreground">
          Hand off {sourceLabel} to
        </p>
      </div>

      <div
        role="listbox"
        aria-label={`Hand off ${sourceLabel} to`}
        className="max-h-52 space-y-0.5 overflow-y-auto"
      >
        {options.map((option, index) => {
          const isPending = pendingAgent === option.agent;
          return (
            <button
              key={option.agent}
              ref={index === 0 ? firstOptionRef : undefined}
              type="button"
              role="option"
              aria-selected={isPending}
              data-action="handoff-successor"
              data-handoff-agent={option.agent}
              disabled={busy}
              onClick={() => handleSelect(option.agent)}
              className="flex w-full items-center gap-2 rounded-[7px] px-2 py-1.5 text-left text-[12px] text-foreground transition-colors hover:bg-foreground/[0.07] focus-visible:bg-foreground/[0.07] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-55"
            >
              {isPending ? (
                <span className="inline-flex size-5 shrink-0 items-center justify-center text-muted-foreground">
                  <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" aria-hidden="true" />
                </span>
              ) : option.agent === "auto" ? (
                <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-foreground/[0.08] text-foreground">
                  <Sparkles className="size-3" aria-hidden="true" />
                </span>
              ) : (
                <Face
                  of={{
                    kind: "agent",
                    id: option.agent,
                    name: option.label.replace(/^@/, ""),
                    harness: option.harness ?? option.agent,
                  }}
                  size="xs"
                  shape="circle"
                  showKindBadge={false}
                  className="shrink-0"
                />
              )}
              <span className="min-w-0 flex-1 truncate font-medium">
                {option.label}
              </span>
              {isPending ? (
                <span className="shrink-0 text-[10.5px] text-muted-foreground">
                  Handing off…
                </span>
              ) : option.detail ? (
                <span className="max-w-[9rem] shrink-0 truncate text-[10.5px] text-muted-foreground">
                  {option.detail}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {error && (
        <p
          role="alert"
          data-testid="handoff-error"
          className="rounded-[7px] bg-destructive/10 px-2 py-1.5 text-[11px] leading-4 text-destructive"
        >
          {error}
        </p>
      )}
    </div>
  );
});
