"use client";

import { createContext } from "react";

/**
 * Stops an Instance from its cursor popover or details surface. Provided by the
 * workspace shell, which owns lifecycle requests; absent elsewhere, and then
 * no Stop button is offered.
 */
export type LiveWorkControls = Readonly<{
  stop: (instanceId: string) => void;
  stopping: ReadonlySet<string>;
  openTrace?: (instanceId: string) => void;
}>;

export const LiveWorkControlsContext = createContext<LiveWorkControls | null>(null);

/**
 * The words saying what an Agent is doing: a band of light crosses them, as
 * over "Thinking" in ChatGPT and Claude Desktop. The words are in the text
 * colour and a mask dims them outside the band, so they are legible at every
 * point of the sweep. A mask, not a clipped background: the app's surfaces
 * flatten `background-image` on what they hold, and the words went invisible.
 * Still and undimmed for anyone who asked for less motion.
 */
export const LIVE_DOING = [
  "app-live-doing text-foreground [mask-size:250%_100%] [-webkit-mask-size:250%_100%]",
  "[mask-image:linear-gradient(100deg,rgb(0_0_0/0.62)_0%,rgb(0_0_0/0.62)_38%,#000_50%,rgb(0_0_0/0.62)_62%,rgb(0_0_0/0.62)_100%)]",
  "[-webkit-mask-image:linear-gradient(100deg,rgb(0_0_0/0.62)_0%,rgb(0_0_0/0.62)_38%,#000_50%,rgb(0_0_0/0.62)_62%,rgb(0_0_0/0.62)_100%)]",
  "animate-[app-live-doing-sweep_2.2s_linear_infinite]",
  "motion-reduce:animate-none motion-reduce:[mask-image:none] motion-reduce:[-webkit-mask-image:none]",
].join(" ");

/** `12s`, `3m 05s`, `1h 02m`: how long a stretch of work has run. */
export function workElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}
