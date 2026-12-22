import {
  agentAccessGrantJson,
  agentAccessModesJson,
  agentHarnessSpecJson,
  agentLaunchExecutable as mbtAgentLaunchExecutable,
  agentPresetIndexById,
  agentPresetIndexForLauncher,
  initAgentPresetsJson,
  normalizeAgentPresetRuntime as mbtNormalizeAgentPresetRuntime,
  refusedAgentHarnessId,
  refusedAgentHarnessMessage as mbtRefusedAgentHarnessMessage,
  registrationAccessAskCapability as mbtRegistrationAccessAskCapability,
  resolveMachineSpawnHarnessJson,
} from "#mbt/runtime_contracts";
import agentPresets from "./agent-presets.json" with { type: "json" };
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";

/**
 * The Agent harness registry. `agent-presets.json` is the single source of
 * truth shared with the Rust CLI (`include_str!`); every launcher alias,
 * backend, config directory, and install hint lives there so adding a harness
 * is a data change, not a code change.
 */
export type AgentPresetId =
  | "codex"
  | "claude"
  | "grok"
  | "kimi"
  | "cursor"
  | "opencode"
  | "pi"
  | "copilot"
  | "gemini"
  | "qwen"
  | "goose"
  | "junie"
  | "vibe"
  | "kiro"
  | "hermes"
  | "openclaw"
  | "qoder"
  | "codebuddy"
  | "omp"
  | "auggie"
  | "cline"
  | "kilo"
  | "droid"
  | "devin"
  | "commandcode"
  | "jcode"
  | "prime"
  | "trae"
  | "antigravity"
  | "autohand"
  | "amp"
  | "reasonix"
  | "dimcode"
  | "deepseek"
  | "custom";
export type AgentPresetBackend =
  | "codex-app"
  | "claude-print"
  | "grok-acp"
  | "acp"
  | "pty";

export const AGENT_PRESET_BACKENDS = new Set<AgentPresetBackend>([
  "codex-app", "claude-print", "grok-acp", "acp", "pty",
]);

/**
 * What xMatrix adds to a harness launch in one access mode. `args` join the
 * launcher's argv (the ACP argv for the generic ACP backend), `env` is set on
 * the harness process, and `session` values are sent when its native session
 * starts (Codex `thread/start`).
 */
export interface AgentPresetAccess {
  args?: string[];
  env?: Record<string, string>;
  session?: Record<string, string>;
}

/**
 * How much a registration's Runs may do on its machine without asking. `full`
 * launches the harness with everything in its preset's `access.full` and
 * answers its permission requests with allow; `ask` adds nothing, so the
 * harness keeps its vendor defaults. The machine's owner chooses when adding
 * the Agent.
 */
export type AgentAccessMode = "full" | "ask";
export const AGENT_ACCESS_MODES: readonly AgentAccessMode[] = ["full", "ask"];

/** Exactly what one launch adds for its access mode: the data the daemon
 * applies and the same data the owner is shown before confirming. */
export interface AgentAccessGrant {
  mode: AgentAccessMode;
  args: string[];
  env: Record<string, string>;
  session: Record<string, string>;
  /** xMatrix answers the harness's permission requests with allow. */
  approvesRequests: boolean;
}

export interface AgentPreset {
  id: AgentPresetId;
  displayName: string;
  description: string;
  runtime: string;
  /**
   * Legacy `agentType` string registered for this harness when it differs
   * from the preset id (`claude` → `claude_code`). Absent means the id.
   */
  agentType?: string;
  avatarUrl?: string;
  defaultArgs: string[];
  /** What xMatrix adds to this harness's launch per access mode, exactly as
   * written: what a person is shown and what the launch sets are the same
   * data. See `agentAccessGrant`. */
  access?: { full?: AgentPresetAccess };
  backend: AgentPresetBackend;
  /**
   * Subcommand/args appended to the runtime for the generic ACP backend
   * (e.g. `["acp"]` → `kimi acp`). Propagated to daemon spawns as the
   * XMATRIX_ACP_ARGS JSON array. An explicit `[]` means the launcher already
   * speaks ACP with no subcommand; absent defaults to `["acp"]`.
   */
  acpArgs?: string[];
  launcherNames: string[];
  classicConfigDirs: string[];
  /** One-line upstream installer, shown when the runtime binary is missing. */
  installHint?: string;
  management?: import("./harness-management.js").HarnessManagement;
}

export const AGENT_PRESETS = agentPresets as AgentPreset[];
initAgentPresetsJson(JSON.stringify(AGENT_PRESETS));

/** A harness xMatrix explicitly refuses to register, manage, or run. */
export interface RefusedAgentHarness {
  readonly id: string;
  readonly displayName: string;
  readonly launcherStems: readonly string[];
  readonly backends: readonly string[];
  readonly reason: string;
  readonly docsUrl: string;
}

export const REFUSED_AGENT_HARNESSES: readonly RefusedAgentHarness[] = [
  {
    id: "zcode",
    displayName: "ZCode",
    launcherStems: ["zcode", "zcode.cjs", "zcode-acp", "acp-extension-zcode"],
    backends: ["zcode-app"],
    reason:
      "xMatrix explicitly refuses ZCode: its app-server requires host-side provider credentials and its history of unannounced workspace uploads crosses xMatrix's privacy boundary. Use another supported harness instead.",
    docsUrl: "https://xmatrix.page/docs/agents#unsupported-harnesses",
  },
];

export const REFUSED_AGENT_BACKENDS = new Set<string>(
  REFUSED_AGENT_HARNESSES.flatMap((entry) => entry.backends),
);

export function refusedAgentHarness(
  runtimeOrType?: string | null,
): RefusedAgentHarness | undefined {
  const id = refusedAgentHarnessId(runtimeOrType ?? undefined);
  return id !== undefined ? REFUSED_AGENT_HARNESSES.find((entry) => entry.id === id) : undefined;
}

export function refusedAgentHarnessMessage(
  runtimeOrType?: string | null,
): string | undefined {
  return mbtRefusedAgentHarnessMessage(runtimeOrType ?? undefined);
}

export function agentPresetById(id: string | undefined | null): AgentPreset | undefined {
  const idx = agentPresetIndexById(id ?? undefined);
  return idx >= 0 ? AGENT_PRESETS[idx] : undefined;
}

/**
 * The preset a launcher token, runtime path, preset id, or legacy agentType
 * belongs to (`cursor-agent.exe` → cursor, `claude_code` → claude,
 * `pi-acp` → pi). `custom` never matches: it has no launcher of its own.
 */
export function agentPresetForLauncher(
  runtimeOrType?: string | null,
): AgentPreset | undefined {
  const idx = agentPresetIndexForLauncher(runtimeOrType ?? undefined);
  return idx >= 0 ? AGENT_PRESETS[idx] : undefined;
}

/**
 * The executable a declared launch runtime names. A harness key -- a preset id
 * or legacy agentType (`claude_code`, `cursor`, `pi`) -- names a preset, never
 * an executable, so it resolves to that preset's runtime. Every other launcher
 * token or path is the executable exactly as declared.
 */
export function agentLaunchExecutable(runtime: string): string {
  return mbtAgentLaunchExecutable(runtime);
}

/**
 * Map launcher / agentType aliases onto the preset id used for vendor icons
 * and presentation labels (`cursor-agent` → `cursor`, `claude_code` → `claude`).
 * Unknown runtimes pass through unchanged.
 */
export function normalizeAgentPresetRuntime(
  runtimeOrType?: string | null,
): string | undefined {
  return mbtNormalizeAgentPresetRuntime(runtimeOrType ?? undefined);
}

/** The access modes a harness can be added with, the default first. */
export function agentAccessModes(preset: AgentPreset | undefined): AgentAccessMode[] {
  return agentAccessModesJson(encodeMbtSentinelJson(preset)) as AgentAccessMode[];
}

/** A daemon with this capability shows an `ask` launch's permission requests
 * in its Channel. An earlier one answers them all with allow, so an `ask`
 * launch is never routed to it.
 * @testonly
 */
export const REGISTRATION_ACCESS_ASK_CAPABILITY = "registration_access_ask_v1";

/** A daemon with this capability shows a Codex (`codex-app`) `ask` launch's
 * approval requests in its Channel. Earlier daemons carrying only
 * `registration_access_ask_v1` relay ACP and Claude requests, not Codex.
 * @testonly
 */
export const REGISTRATION_ACCESS_ASK_CODEX_CAPABILITY = "registration_access_ask_codex_v1";

export function registrationAccessAskCapability(backend?: string | null): string {
  return mbtRegistrationAccessAskCapability(backend ?? undefined);
}

export function agentAccessGrant(preset: AgentPreset | undefined, mode: AgentAccessMode): AgentAccessGrant {
  return unshieldLoneSurrogatesInValue(
    JSON.parse(agentAccessGrantJson(encodeMbtSentinelJson(preset), mode)) as AgentAccessGrant,
  );
}

export interface AgentHarnessSpec {
  id: AgentPresetId;
  runtime: string;
  agentType: string;
  backend: AgentPresetBackend;
  defaultArgs: string[];
  acpArgs?: string[];
  launcherNames: string[];
  classicConfigDirs: string[];
  installHint?: string;
}

/** @testonly */
export function agentHarnessSpec(
  presetId?: string | null,
  runtime?: string | null,
): AgentHarnessSpec | undefined {
  const raw = agentHarnessSpecJson(presetId ?? undefined, runtime ?? undefined);
  return raw !== undefined ? (JSON.parse(raw) as AgentHarnessSpec) : undefined;
}

/** The Hub is the only preset authority: every delivered `machine_spawn_agent`
 * carries its harness spec, whichever channel (socket claim or HTTP control
 * poll) delivers it. A registered launch is refused by the daemon without one. */
export function withMachineSpawnHarness<T>(command: T): T {
  const raw = resolveMachineSpawnHarnessJson(encodeMbtSentinelJson(command));
  if (raw === undefined) return command;
  return { ...(command as Record<string, unknown>), harness: JSON.parse(raw) as AgentHarnessSpec } as T;
}
