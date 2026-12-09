import { Bot, FileText, Hash, Layers2, Pin, PlugZap, SlashSquare, SlidersHorizontal, Sparkles, UsersRound, Wrench } from "lucide-react";
import { ListSectionLabel, type ListSectionMark } from "./list-section-heading";
import type { MentionCandidateSection, MentionCompletionStage } from "./mention-complete";

const CATEGORY_MARKS: Record<MentionCandidateSection["kind"], ListSectionMark> = {
  instance: { icon: Layers2, tone: "primary" },
  agent: { icon: Bot, tone: "agent" },
  user: { icon: UsersRound, tone: "human" },
  app: { icon: PlugZap, tone: "app" },
  launch: { icon: SlidersHorizontal, tone: "plain" },
  service: { icon: Sparkles, tone: "plain" },
};

const MENTION_STAGE_MARKS: Record<Exclude<MentionCompletionStage, "target">, ListSectionMark> = {
  "agent-reference": { icon: Layers2, tone: "primary" },
  "handoff-successor": { icon: Bot, tone: "agent" },
  "agent-command": { icon: Wrench, tone: "agent" },
  "agent-model": { icon: SlidersHorizontal, tone: "agent" },
  "agent-effort": { icon: SlidersHorizontal, tone: "agent" },
  "agent-goal": { icon: Pin, tone: "agent" },
  "app-action": { icon: PlugZap, tone: "app" },
  "app-argument": { icon: PlugZap, tone: "app" },
  argument: { icon: SlidersHorizontal, tone: "plain" },
};

export const REFERENCE_MARKS: Record<"channel" | "page", ListSectionMark> = {
  channel: { icon: Hash, tone: "primary" },
  page: { icon: FileText, tone: "primary" },
};

export const SLASH_STAGE_MARKS: Record<"command" | "target", ListSectionMark> = {
  command: { icon: SlashSquare, tone: "plain" },
  target: { icon: Layers2, tone: "primary" },
};

/** A category is named by the lists' coloured paper section label, so it never reads as a choice. */
export function MentionCategoryLabel({ section }: { section: MentionCandidateSection }) {
  return <ListSectionLabel label={section.label} count={section.totalCount} mark={CATEGORY_MARKS[section.kind]} />;
}

/** Sub-stage headers (`model`, `effort`, `@codex:` instances, app actions) wear the same paper label. */
export function MentionStageLabel({
  stage,
  label,
  count,
}: {
  stage: Exclude<MentionCompletionStage, "target">;
  label: string;
  count?: number;
}) {
  return <ListSectionLabel label={label} count={count} mark={MENTION_STAGE_MARKS[stage]} />;
}
