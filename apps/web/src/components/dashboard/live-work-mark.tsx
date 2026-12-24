"use client";

import { createContext } from "react";
import type { AgentRegistrationSummary } from "@xmatrix/protocol";
import type { HandoffActionResult } from "./handoff-candidates";

/**
 * Stops or hands off an Instance from its cursor popover, problem card, or
 * details surface. Provided by the workspace shell, which owns lifecycle
 * requests; absent elsewhere, and then those controls are omitted.
 */
export type LiveWorkControls = Readonly<{
  stop: (instanceId: string) => void;
  stopping: ReadonlySet<string>;
  openTrace?: (instanceId: string) => void;
  handoff?: (
    instanceId: string,
    name: string,
    channelId?: string,
    successorAgent?: string,
  ) => Promise<HandoffActionResult> | HandoffActionResult | void;
  registrations?: readonly AgentRegistrationSummary[];
}>;

export const LiveWorkControlsContext = createContext<LiveWorkControls | null>(null);

/**
 * The words saying what an Agent is doing: a gentle composited opacity pulse
 * keeps live work visibly breathing without per-frame mask re-rasterization
 * (120Hz ProMotion thermal burn on iOS WebKit). Still for reduced motion.
 */
export const LIVE_DOING = [
  "app-live-doing text-foreground",
  "animate-[app-live-doing-sweep_2.2s_ease-in-out_infinite]",
  "motion-reduce:animate-none",
].join(" ");

/** `12s`, `3m 05s`, `1h 02m`: how long a stretch of work has run. */
export function workElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}
