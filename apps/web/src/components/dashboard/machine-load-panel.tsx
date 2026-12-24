"use client";

import { machineResourceObservation } from "@xmatrix/protocol";

import { statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";

import { machineGlanceReadings, machineLoadReadings, meterTone } from "./machine-load";
import type { MachineSummary } from "./workspace-shell-helpers";

/** One measured share, shown as a labelled value over a bar. */
export type MeterReading = {
  key: string;
  label: string;
  value: string;
  detail?: string;
  /** Share in use, 0..1; absent when there is nothing to compare with. */
  fraction?: number;
  /** A person should look at this. */
  high: boolean;
};

/**
 * A Machine's load at a glance in its list row. A healthy Machine shows
 * nothing: only a reading under strain (the meter's yellow or red) is drawn,
 * so a list of Machines stays quiet until one needs a look. Its page shows
 * every reading.
 */
export function MachineLoadGlance({ machine, now }: { machine: MachineSummary; now: number }) {
  if (machine.status !== "online" || !machine.daemon) return null;
  return <MachineLoadGlanceBars glance={machineGlanceReadings(machineLoadReadings(
    machineResourceObservation(machine.daemon.metadata?.machineResources, now)))
    .filter((reading) => meterTone(reading.percent) !== "green")} />;
}

/** The glance bars themselves; the Machine tag's hover card shows the same ones. */
export function MachineLoadGlanceBars({ glance, label, testId = "machine-load-glance", fullWidth = false, inverted = false, stacked = false }: {
  glance: readonly { key: string; label: string; percent: number; detail?: string }[];
  label?: string; testId?: string; fullWidth?: boolean; inverted?: boolean; stacked?: boolean;
}) {
  if (!glance.length) return null;
  return (
    <span role="img" className={cn("app-machine-load-glance flex shrink-0", stacked ? "w-full flex-col gap-1.5" : "items-end gap-2", fullWidth && "w-full max-w-[7.5rem]")} data-testid={testId}
      aria-label={label ?? glance.map((reading) => `${reading.label} ${reading.percent}%`).join(", ")}>
      {glance.map((reading) => (
        <span key={reading.key} className={cn("app-machine-load-glance-item flex flex-col gap-1", stacked || fullWidth ? "w-full min-w-0" : "min-w-[50px]")} title={reading.detail} aria-hidden="true">
          <span className={cn("app-machine-load-glance-label flex items-baseline justify-between gap-1.5 text-[10px] leading-[1.1] whitespace-nowrap",
            inverted ? "text-[color-mix(in_oklab,var(--background)_65%,transparent)]" : "text-[var(--app-panel-ink-faint,var(--muted-foreground))]")}>
            <span className="min-w-0 truncate">{reading.label}</span>
            <span className={cn("app-machine-load-glance-value shrink-0 font-semibold tabular-nums", inverted ? "text-background" : "text-foreground")}>{reading.percent}%</span>
          </span>
          <span className={cn("app-machine-load-glance-track block h-1 overflow-hidden rounded-full",
            inverted ? "bg-[color-mix(in_oklab,var(--background)_22%,transparent)]" : "bg-[color-mix(in_oklab,var(--foreground)_10%,transparent)]")}>
            <span className="app-usage-meter-fill app-machine-load-glance-fill block h-full rounded-full transition-[width] duration-500 ease-out" data-tone={meterTone(reading.percent)}
              style={{ width: `${Math.max(reading.percent, 4)}%` }} />
          </span>
        </span>
      ))}
    </span>
  );
}

/** Labelled readings, each over its bar; machine load and agent usage share it. */
export function MeterReadingList({ label, readings, empty }: {
  label: string; readings: readonly MeterReading[]; empty?: string;
}) {
  return (
    <div className="space-y-2.5 text-sm" aria-label={label}>
      {readings.length === 0 ? (
        empty ? <p className="text-muted-foreground">{empty}</p> : null
      ) : (
        readings.map((reading) => (
          <div key={reading.key} className="space-y-1">
            <div className="flex min-w-0 items-baseline justify-between gap-3">
              <span className="shrink-0 text-muted-foreground">{reading.label}</span>
              <span className="min-w-0 text-right [overflow-wrap:anywhere]">
                {reading.detail && <span className="mr-2 text-xs text-muted-foreground">{reading.detail}</span>}
                <span className={cn("font-bold tabular-nums", reading.high && statusInkClass("attention"))}>{reading.value}</span>
              </span>
            </div>
            {reading.fraction !== undefined && (
              <div
                role="meter"
                aria-label={reading.label}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(reading.fraction * 100)}
                className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/10"
              >
                <div
                  className={cn("h-full rounded-full transition-[width] duration-500 ease-out",
                    reading.high ? "bg-[var(--m-ink-attention,var(--accent))]" : "bg-foreground/60")}
                  style={{ width: `${reading.fraction * 100}%` }}
                />
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
