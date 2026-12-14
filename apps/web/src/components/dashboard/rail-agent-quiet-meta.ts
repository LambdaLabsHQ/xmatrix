import { agentModelEntry, agentModelLabel, type SerializedAgentInstance } from "@xmatrix/protocol";
import { meterTone, type MachineGlanceReading } from "./machine-load";
import { BALANCE_TAG_KEY, tagsFromUsage, type UsageLimitSummary } from "./workspace-shell-formatters";
import type { StatusChip } from "./workspace-shell-recovered";

export type QuietMetaKind = "model" | "machine" | "repo" | "workspace";

export interface RailAgentQuietItem {
  readonly kind: QuietMetaKind;
  readonly text: string;
  readonly title: string;
}

export interface RailAgentQuietMeta {
  readonly items: readonly RailAgentQuietItem[];
  readonly exceptionChip: StatusChip | null;
}

function compactWorkspaceText(chip: StatusChip): string {
  const raw = chip.value?.trim() ?? "";
  if (!raw) return "";
  if (chip.id === "repo" && raw.includes("/")) {
    const repoName = raw.split("/").filter(Boolean).pop();
    if (repoName) return repoName;
  }
  return raw;
}

function isUsefulMachineLabel(label?: string): label is string {
  const trimmed = label?.trim();
  return Boolean(trimmed && trimmed !== "Unnamed machine");
}

function normalizeStatusChips(instance: SerializedAgentInstance): StatusChip[] {
  const out: StatusChip[] = [];
  for (const raw of instance.statusChips ?? []) {
    const id = raw.id?.trim();
    const label = raw.label?.trim();
    const value = raw.value?.trim();
    const percent = typeof raw.percent === "number" && Number.isFinite(raw.percent) ? raw.percent : undefined;
    if (!id || !label || (!value && percent === undefined)) continue;
    if (id.toLowerCase() === "model" && value && /^default\[\s*\]$/iu.test(value)) continue;
    out.push({
      id,
      label,
      ...(value ? { value } : {}),
      ...(percent === undefined ? {} : { percent }),
      ...(raw.resetAt?.trim() ? { resetAt: raw.resetAt.trim() } : {}),
    });
  }
  return out;
}

function resolveModelText(instance: SerializedAgentInstance, statusChips: readonly StatusChip[]): string | undefined {
  const existingModelChip = statusChips.find((chip) => chip.id.toLowerCase() === "model")?.value;
  if (instance.model) {
    const label = agentModelLabel(instance.model, instance.models, existingModelChip)?.trim();
    if (label && !/^default\[\s*\]$/iu.test(label)) return label;
  }
  return existingModelChip || undefined;
}

function resolveStrainedQuotaChip(
  instance: SerializedAgentInstance,
  statusChips: readonly StatusChip[],
  usageLimit?: UsageLimitSummary,
): StatusChip | null {
  const limitChipId = usageLimit?.window ? `quota:${usageLimit.window.toLowerCase()}` : undefined;
  const noteTone = usageLimit?.credits
    ? ("yellow" as const)
    : usageLimit?.severity === "limit"
      ? ("red" as const)
      : undefined;
  const verdict = {
    ...(usageLimit?.note ? { note: usageLimit.note } : {}),
    ...(noteTone ? { noteTone } : {}),
  };

  type QuotaCandidate = { chip: StatusChip; severity: number; percent: number };
  const candidates: QuotaCandidate[] = [];
  const seenIds = new Set<string>();

  for (const chip of statusChips) {
    const id = chip.id.toLowerCase();
    if (!id.startsWith("quota:")) continue;
    seenIds.add(id);
    const merged = id === limitChipId ? { ...chip, ...verdict } : chip;
    const pct = merged.percent;
    const strained =
      (pct !== undefined && meterTone(Math.round(pct)) !== "green") ||
      merged.noteTone === "red" ||
      merged.noteTone === "yellow";
    if (!strained) continue;
    const severity = merged.noteTone === "red" || (pct !== undefined && Math.round(pct) >= 90) ? 2 : 1;
    candidates.push({ chip: merged, severity, percent: pct ?? 0 });
  }

  if (instance.usage) {
    const activeModel = agentModelEntry(instance.models, instance.model);
    for (const tag of tagsFromUsage(instance.usage, activeModel)) {
      if (tag.key === BALANCE_TAG_KEY || tag.key === "ctx" || tag.percent === undefined) continue;
      const id = `quota:${tag.label.toLowerCase()}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      const isLimitTarget = id === limitChipId;
      const tone = isLimitTarget ? noteTone : undefined;
      const strained = meterTone(Math.round(tag.percent)) !== "green" || tone === "red" || tone === "yellow";
      if (!strained) continue;
      const severity = tone === "red" || Math.round(tag.percent) >= 90 ? 2 : 1;
      candidates.push({
        chip: {
          id,
          label: tag.label,
          percent: tag.percent,
          ...(isLimitTarget && usageLimit?.note ? { note: usageLimit.note } : {}),
          ...(tone ? { noteTone: tone } : {}),
        },
        severity,
        percent: tag.percent,
      });
    }
  }

  if (usageLimit?.window && limitChipId && !seenIds.has(limitChipId)) {
    const pct = usageLimit.percent;
    const strained =
      (pct !== undefined && meterTone(Math.round(pct)) !== "green") ||
      noteTone === "red" ||
      noteTone === "yellow";
    if (strained) {
      const severity = noteTone === "red" || (pct !== undefined && Math.round(pct) >= 90) ? 2 : 1;
      candidates.push({
        chip: {
          id: limitChipId,
          label: usageLimit.window,
          ...(pct !== undefined ? { percent: pct } : {}),
          ...verdict,
        },
        severity,
        percent: pct ?? 0,
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.severity - a.severity || b.percent - a.percent);
  return candidates[0]!.chip;
}

function resolveStrainedContextChip(
  instance: SerializedAgentInstance,
  statusChips: readonly StatusChip[],
): StatusChip | null {
  const ctxChip = statusChips.find((chip) => chip.id.toLowerCase() === "ctx");
  if (ctxChip && ctxChip.percent !== undefined && meterTone(Math.round(ctxChip.percent)) !== "green") {
    return ctxChip;
  }
  if (!ctxChip && instance.usage) {
    const activeModel = agentModelEntry(instance.models, instance.model);
    const ctxTag = tagsFromUsage(instance.usage, activeModel).find((tag) => tag.key === "ctx");
    if (ctxTag && ctxTag.percent !== undefined && meterTone(Math.round(ctxTag.percent)) !== "green") {
      return { id: "ctx", label: ctxTag.label, percent: ctxTag.percent };
    }
  }
  return null;
}

/**
 * Computes the resting one-line quiet metadata for a Collaborators rail Agent row:
 * - Icon-prefixed quiet gray text (no tag background) for model, machine, and workspace/repo.
 * - At most one promoted paper-tag exception when quota, context, or machine load is strained
 *   (`meterTone(percent) !== "green"` or active usage limit/credits alert).
 */
export function buildRailAgentQuietMeta({
  instance,
  machineLabel,
  machineBusy,
  machineTarget,
  workspaceTag,
  usageLimit,
}: {
  instance: SerializedAgentInstance;
  machineLabel?: string;
  machineBusy?: { percent: number; glance: MachineGlanceReading[] };
  machineTarget?: { machineId: string; ownerUserId?: string };
  workspaceTag?: StatusChip;
  usageLimit?: UsageLimitSummary;
}): RailAgentQuietMeta {
  const statusChips = normalizeStatusChips(instance);

  const strainedQuota = resolveStrainedQuotaChip(instance, statusChips, usageLimit);
  const strainedCtx = strainedQuota ? null : resolveStrainedContextChip(instance, statusChips);
  const strainedMachine: StatusChip | null =
    !strainedQuota &&
    !strainedCtx &&
    machineBusy &&
    isUsefulMachineLabel(machineLabel) &&
    meterTone(Math.round(machineBusy.percent)) !== "green"
      ? {
          id: "machine",
          label: "Machine",
          value: machineLabel.trim(),
          busy: machineBusy,
          ...(machineTarget ? { machine: machineTarget } : {}),
        }
      : null;

  const exceptionChip = strainedQuota ?? strainedCtx ?? strainedMachine;

  const items: RailAgentQuietItem[] = [];
  const modelText = resolveModelText(instance, statusChips);
  if (modelText) {
    items.push({ kind: "model", text: modelText, title: `Model: ${modelText}` });
  }

  // Avoid repeating machine when the machine itself is promoted as the exception tag.
  if (!strainedMachine && isUsefulMachineLabel(machineLabel)) {
    const cleanMachine = machineLabel.trim();
    items.push({ kind: "machine", text: cleanMachine, title: `Machine: ${cleanMachine}` });
  }

  if (workspaceTag?.value?.trim()) {
    const fullWorkspace = workspaceTag.value.trim();
    const compact = compactWorkspaceText(workspaceTag);
    const kind: QuietMetaKind = workspaceTag.id === "repo" ? "repo" : "workspace";
    items.push({
      kind,
      text: compact,
      title: `${workspaceTag.label || (kind === "repo" ? "Repository" : "Workspace")}: ${fullWorkspace}`,
    });
  }

  return { items, exceptionChip };
}
