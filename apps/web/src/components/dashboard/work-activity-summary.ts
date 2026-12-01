/**
 * Cumulative summaries for an Agent's work stretch — shared between the live
 * pill (`LiveWorkFold`) and the finished fold (`WorkActivityFold`).
 */

export const WORK_FOLD_SUMMARY_CLASS = "ml-[7px] mt-1.5 text-[11px] text-muted-foreground/85";

/**
 * Steady cumulative progress prefix shown on a live work pill, matching the
 * finished pill's `worked for 2m 12s · 20 actions`: e.g. `working 1m 12s · 8 actions`
 * or `working 5s` before the first tool runs.
 */
export function workTallyLine(elapsed: string, actions: number): string {
  const count = actions > 0 ? `${actions} ${actions === 1 ? "action" : "actions"}` : "";
  return count ? `working ${elapsed} · ${count}` : `working ${elapsed}`;
}

/**
 * Grouped count of tools run so far, highest count first (ties broken by first
 * appearance): e.g. `Read ×4 · Bash ×3 · Edit`. Caps distinct groups so a wide
 * stretch stays on one scannable line.
 */
export function summarizeWorkSteps(steps: readonly { tool: string }[], maxGroups = 4): string {
  if (steps.length === 0) return "";
  const counts = new Map<string, number>();
  for (const step of steps) {
    const name = step.tool.trim() || "tool";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const ordered = [...counts.entries()].sort((left, right) => right[1] - left[1]);
  const limit = Math.max(1, maxGroups);
  const shown = ordered.slice(0, limit).map(([tool, count]) => (count > 1 ? `${tool} ×${count}` : tool));
  const rest = ordered.length - shown.length;
  if (rest > 0) shown.push(`+${rest} more`);
  return shown.join(" · ");
}
