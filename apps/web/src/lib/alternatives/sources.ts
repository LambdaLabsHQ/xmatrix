import type { AlternativeSlug, AlternativeSource } from "./types";

export const ALTERNATIVE_VERIFIED_DATE_ISO = "2026-11-22";

/** All competitor comparison pages linked from the site-wide footer so every comparison sits at click depth 1. */
export const FOOTER_ALTERNATIVE_SLUGS: readonly AlternativeSlug[] = [
  "raft",
  "lody",
  "multica",
  "paradev",
  "conductor",
  "orca",
  "lobehub",
  "cumora",
  "t3-code",
  "herdr",
  "seedmux",
  "jules",
  "notion",
  "linear",
  "slack-code",
  "nowledge-mem",
  "everos",
  "youmind",
];

const same = (label: string, href: string): readonly (readonly AlternativeSource[])[] => {
  const source = [{ label, href }] as const;
  return [source, source, source];
};

const gh = (repo: string, label = `GitHub · ${repo}`): AlternativeSource => ({
  label,
  href: `https://github.com/${repo}`,
});

const t3Discussion = (id: number, full = false): AlternativeSource => ({
  label: full ? `GitHub Discussion · t3code#${id}` : `t3code#${id}`,
  href: `https://github.com/pingdotgg/t3code/discussions/${id}`,
});

/**
 * Verified official docs, pricing pages, changelogs, GitHub issues, and GitHub
 * Discussions backing each competitor's three pain points (checked 2026-11-22).
 */
export const alternativePainPointSources: Readonly<
  Record<AlternativeSlug, readonly (readonly AlternativeSource[])[]>
> = {
  raft: [
    [{ label: "Raft Docs", href: "https://docs.raft.build/welcome/" }],
    [{ label: "Raft Docs", href: "https://docs.raft.build/welcome/" }],
    [{ label: "Raft Pricing", href: "https://raft.build/pricing/" }],
  ],
  lody: [
    [{ label: "Lody Docs", href: "https://lody.ai/docs/" }],
    [gh("LodyAI/Lody/issues/507", "GitHub · LodyAI/Lody#507")],
    [{ label: "Lody Docs", href: "https://lody.ai/docs/" }],
  ],
  multica: [
    [gh("multica-ai/multica/issues/9559", "GitHub · multica-ai/multica#9559")],
    [gh("multica-ai/multica")],
    [gh("multica-ai/multica/issues/838", "GitHub · multica-ai/multica#838")],
  ],
  paradev: [
    [{ label: "Paradev Pricing", href: "https://paradev.com/pricing" }],
    [gh("ParadevAI/Paradev")],
    [{ label: "Paradev Pricing", href: "https://paradev.com/pricing" }],
  ],
  conductor: same("Conductor", "https://www.conductor.build/"),
  orca: [
    [
      { label: "Orca v1.4.271 release notes", href: "https://github.com/stablyai/orca/releases/tag/v1.4.271" },
      gh("stablyai/orca/pull/48256", "GitHub · stablyai/orca#48256"),
    ],
    [gh("stablyai/orca/issues/26498", "GitHub · stablyai/orca#26498")],
    [{ label: "Orca v1.4.271 release notes", href: "https://github.com/stablyai/orca/releases/tag/v1.4.271" }],
  ],
  lobehub: same("GitHub · lobehub/lobehub", "https://github.com/lobehub/lobehub"),
  cumora: [
    [gh("yetone/cumora/issues/350", "GitHub · yetone/cumora#350")],
    [gh("yetone/cumora")],
    [gh("yetone/cumora")],
  ],
  "t3-code": [
    [t3Discussion(27974, true), t3Discussion(12283), t3Discussion(27708)],
    [t3Discussion(15846, true), t3Discussion(24453), t3Discussion(18949)],
    [t3Discussion(15858, true)],
  ],
  herdr: [
    [gh("herdrdev/herdr")],
    [{ label: "Herdr", href: "https://herdr.dev/" }],
    [gh("herdrdev/herdr")],
  ],
  seedmux: same("Seedmux", "https://seedmux.com/"),
  linear: same("Linear Agents Docs", "https://linear.app/docs/agents-in-linear"),
  notion: same("Notion Releases", "https://www.notion.com/releases"),
  "slack-code": same("Slack Code API", "https://slack.com/blog/developers/slack-code-api"),
  "nowledge-mem": same("Nowledge Mem Docs", "https://mem.nowledge.co/docs"),
  everos: same("GitHub · EverMind-AI/EverOS", "https://github.com/EverMind-AI/EverOS"),
  youmind: same("YouMind Pricing", "https://youmind.com/pricing"),
  jules: same("Google Jules Changelog", "https://jules.google/docs/changelog/#jules-turndown"),
};
