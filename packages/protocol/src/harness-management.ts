import {
  compareHarnessVersions as mbtCompareHarnessVersions,
  harnessActionAvailableCore,
  harnessCommandLabelCore,
  harnessCommandLineCore,
  harnessDisplayVersion as mbtHarnessDisplayVersion,
  harnessItemObservedAtCore,
  harnessOutputTail as mbtHarnessOutputTail,
  harnessTooOldCore,
  harnessTooOldSentenceCore,
  parseHarnessActionRequestJson,
  parseHarnessActionResultJson,
  parseHarnessInventoryJson,
  validHarnessLoginCode as mbtValidHarnessLoginCode,
} from "#mbt/voice_harness";
import { encodeMbtSentinelJson, encodeTrackedMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";

/** Upstream recipes are documentation data. Executing one requires owner approval. */
export interface HarnessCommand {
  command: string;
  args: string[];
}

export interface HarnessAutoUpdate {
  behavior: "automatic" | "notify" | "manual" | "unknown" | "unsupported";
  defaultEnabled?: boolean;
  controls: Array<
    | { kind: "env"; key: string; enabled: string | null; disabled: string }
    | { kind: "json" | "toml"; path: string; key: string; enabled: boolean; disabled: boolean }
    | { kind: "command"; enable: HarnessCommand; disable: HarnessCommand }
    | { kind: "flag"; disabled: string }
  >;
  /** Upstream conditions that turn the built-in updater off; read only to observe its state. */
  disabledBy?: Array<
    | { kind: "env"; key: string; values?: string[] }
    | { kind: "json"; path: string; key: string; value: unknown; unless?: Record<string, unknown> }
  >;
  /** JSON settings files whose `env` object the harness applies to its own environment. */
  envFiles?: string[];
  /**
   * The built-in updater runs only in interactive sessions and its `update`
   * installs beside running sessions, so the daemon's automatic update runs at
   * once instead of waiting for this harness's live Runs to end.
   */
  interactiveOnly?: boolean;
  notes?: string;
}

/**
 * The harness's own official sign-in, run by the daemon without a terminal.
 * `device_code` prints a URL and a one-time code to enter there; `url_paste_code`
 * prints a URL and reads the code the sign-in page shows back on stdin.
 * Capture group 1 of `urlRegex`/`codeRegex` over the output, controls removed.
 */
export interface HarnessLogin {
  /** Distinguish a third-party connection from the harness's own account. */
  label?: string;
  flow: "device_code" | "url_paste_code";
  start: HarnessCommand & { env?: Record<string, string> };
  urlRegex: string;
  codeRegex?: string;
  /** Output after a pasted code meaning the harness refused it and waits for another. */
  rejectedRegex?: string;
  /** Run the sign-in in a pseudo-terminal: its prompt refuses to read from a pipe. */
  terminal?: boolean;
  /** Exit status 0 means signed in, unless `signedInRegex` must also match its output.
   * Capture group 1 of `accountRegex` extracts the signed-in account label (e.g. email). */
  status?: HarnessCommand & { signedInRegex?: string; accountRegex?: string; storedIntegration?: string };
  /** Official non-interactive sign-out command. Absent means no verified CLI sign-out. */
  logout?: HarnessCommand;
  notes?: string;
}

export interface HarnessManagement {
  /** null means no verified CLI version command. Capture group 1 is the version. */
  version: (HarnessCommand & { regex: string }) | null;
  /**
   * The oldest version of `program` that speaks the protocol xMatrix launches
   * it with, from the vendor's own changelog (`sources`). `program` is the
   * vendor's name for what `version` reports on (Cursor's is the Cursor CLI,
   * not the editor): what a person is told is too old. An older install is
   * never routed to and is offered an update instead; absent means none is known.
   */
  minimumVersion?: { program: string; version: string };
  /** null means no verified native recipe for that platform. */
  install: { unix: HarnessCommand | null; windows: HarnessCommand | null };
  update: { unix: HarnessCommand | null; windows: HarnessCommand | null };
  /** Removes the program and keeps the user's settings and sessions. */
  uninstall: { unix: HarnessCommand | null; windows: HarnessCommand | null };
  autoUpdate: HarnessAutoUpdate;
  /** Read-only status command independent of remote sign-in support. */
  inventoryStatus?: HarnessCommand;
  /** Absent means no official sign-in the daemon can drive remotely. */
  login?: HarnessLogin;
  /** A separate first-party sign-in where the original login connects a provider. */
  accountLogin?: HarnessLogin & Pick<HarnessManagement, "minimumVersion">;
  /**
   * How xMatrix may learn this harness's quota without an official interface.
   * `sign_in_grant`: by reading the harness's own local sign-in, only after
   * the machine's owner allows it there (`quota_access_on`), per machine.
   */
  quotaRead?: "sign_in_grant";
  /** The first release with an official quota interface, when only earlier
   * releases need `quotaRead` (OpenCode before 2.2.0). The daemon reports
   * `quotaAccess` only for a release that needs the grant. */
  quotaReadBefore?: string;
  /** Whether this harness supports redeeming earned quota reset credits via its official protocol. */
  quotaReset?: boolean;
  /** Official registry that publishes this harness; absent means its latest version is not knowable. */
  latest?: { kind: "npm" | "pypi"; package: string };
  sources: string[];
  checkedAt: string;
  notes?: string;
}

export interface HarnessInventoryItem {
  id: string;
  installed: boolean;
  path?: string;
  version?: string;
  probeStatus: "ok" | "missing" | "unsupported" | "timeout" | "failed" | "unrecognized";
  /** Native selectors listed by the installed CLI without opening a session. */
  modelIds?: string[];
  /** Newest version on the harness's official registry, when it publishes to one. */
  latestVersion?: string;
  /** Effective automatic updating on this machine: native control or the daemon's own update. */
  autoUpdate?: "enabled" | "disabled" | "unknown";
  /** Status command or local sign-in observation. Older daemons may omit it.
   * No observation proves that an upstream service will accept a future request. */
  login?: HarnessLoginState;
  /** The harness's signed-in account label (e.g. email), visible only to this machine's owner. */
  loginAccount?: string;
  /** A refusal from a legacy daemon that checked by opening an ACP session. */
  loginDetail?: string;
  /** For a harness whose quota is read only under its owner's grant: whether
   * this machine has one (`probes_off`: every quota probe is off there). */
  quotaAccess?: HarnessQuotaAccess;
  /** `expired`: the last read under that grant found the harness's sign-in
   * expired, so its quota is unknown until it signs in again. */
  quotaSignIn?: "expired";
  /** When this item alone was probed again after the inventory's `capturedAt`, by an action on it
   * such as a sign-in. Absent, the item is as old as the inventory. */
  observedAt?: string;
}

/** When this item was last observed: its own re-probe, else the whole inventory's capture. */
export function harnessItemObservedAt(inventory: HarnessInventory, item: HarnessInventoryItem): number {
  return harnessItemObservedAtCore(inventory.capturedAt, item.observedAt);
}

export const HARNESS_LOGIN_STATES = ["signed_in", "signed_out", "unknown"] as const;
export type HarnessLoginState = typeof HARNESS_LOGIN_STATES[number];
export const HARNESS_QUOTA_ACCESS_STATES = ["granted", "not_granted", "probes_off"] as const;
export type HarnessQuotaAccess = typeof HARNESS_QUOTA_ACCESS_STATES[number];

/** Observations only: never registration, admission, or update authorization. */
export interface HarnessInventory {
  schemaVersion: 1;
  capturedAt: string;
  items: HarnessInventoryItem[];
}

export function parseHarnessInventory(value: unknown): HarnessInventory | undefined {
  const { raw, shielded } = encodeTrackedMbtSentinelJson(value);
  const out = parseHarnessInventoryJson(raw, shielded);
  if (out === undefined) return undefined;
  const parsed = JSON.parse(out) as HarnessInventory;
  return shielded ? unshieldLoneSurrogatesInValue(parsed) : parsed;
}

/**
 * Owner-requested work on one harness. A command names only the preset and the
 * action; the daemon runs the recipe compiled into it, never one sent to it.
 */
export const HARNESS_ACTIONS = ["install", "update", "uninstall", "auto_update_on", "auto_update_off", "refresh", "release",
  "login_start", "login_start_account", "login_finish", "login_cancel", "logout", "check", "quota_access_on", "quota_access_off", "quota_reset"] as const;
export type HarnessAction = typeof HARNESS_ACTIONS[number];
export const MACHINE_HARNESS_ACTION_CAPABILITY = "machine_harness_action_v1";
/** Cursor updates must bind the vendor launcher, never an unrelated `agent` on PATH. */
export const MACHINE_HARNESS_CURSOR_LAUNCHER_CAPABILITY = "machine_harness_cursor_launcher_v1";
/** A daemon without it cannot parse an `uninstall` command, so none is issued or leased to it. */
export const MACHINE_HARNESS_UNINSTALL_CAPABILITY = "machine_harness_uninstall_v1";
/** A daemon without it cannot parse a `release` command, so none is issued or leased to it. */
export const MACHINE_HARNESS_RELEASE_CAPABILITY = "machine_harness_release_v1";
/** A daemon without it cannot parse a `login_*` command, so none is issued or leased to it. */
export const MACHINE_HARNESS_LOGIN_CAPABILITY = "machine_harness_login_v1";
/** Older daemons only know the original provider. Never silently change the selected account. */
export const MACHINE_HARNESS_LOGIN_ACCOUNT_CAPABILITY = "machine_harness_login_account_v1";
/** The daemon registers a starting login before its prompt can be cancelled. */
export const MACHINE_HARNESS_LOGIN_START_CANCEL_CAPABILITY = "machine_harness_login_start_cancel_v1";
/** A daemon without it cannot parse a `logout` command, so none is issued or leased to it. */
export const MACHINE_HARNESS_LOGOUT_CAPABILITY = "machine_harness_logout_v1";
/** A daemon without it cannot parse a `check` command, so none is issued or leased to it. */
export const MACHINE_HARNESS_CHECK_CAPABILITY = "machine_harness_check_v1";
/** A daemon without it cannot parse a `quota_access_*` command, so none is issued or leased to it. */
export const MACHINE_HARNESS_QUOTA_ACCESS_CAPABILITY = "machine_harness_quota_access_v1";
/** A daemon without it cannot parse a `quota_reset` command, so none is issued or leased to it. */
export const MACHINE_HARNESS_QUOTA_RESET_CAPABILITY = "machine_harness_quota_reset_v1";
export const HARNESS_QUOTA_ACCESS_ACTIONS: readonly HarnessAction[] = ["quota_access_on", "quota_access_off"];
export const HARNESS_LOGIN_ACTIONS: readonly HarnessAction[] = ["login_start", "login_start_account", "login_finish", "login_cancel"];
/** A harness action no daemon claimed within this long expires and never runs later. */
export const HARNESS_ACTION_CLAIM_TTL_MS = 10 * 60_000;
/** The daemon ends an install or update process tree after this long. */
export const HARNESS_ACTION_TIMEOUT_MS = 15 * 60_000;
/**
 * After this long from issue, a claimed action whose lease lapsed can no longer
 * be running: it was claimed before the claim TTL, ran for at most the action
 * timeout, and its lease (renewed every 15 s, 60 s at most) has since lapsed.
 */
export const HARNESS_ACTION_SETTLE_MS = HARNESS_ACTION_CLAIM_TTL_MS + HARNESS_ACTION_TIMEOUT_MS + 2 * 60_000;

export interface HarnessActionRequest {
  requestId: string;
  presetId: string;
  action: HarnessAction;
  /** Only on `login_finish`: the code the sign-in page showed the owner. */
  code?: string;
}

/** Where a sign-in stands after a `login_*` action. */
export interface HarnessLoginProgress {
  state: "awaiting_user" | "signed_in" | "failed" | "cancelled";
  flow?: HarnessLogin["flow"];
  /** Open this to sign in. Only for `awaiting_user`. */
  verificationUri?: string;
  /** Enter this there, for `device_code`. */
  userCode?: string;
}

export interface HarnessActionResult {
  presetId: string;
  action: HarnessAction;
  status: "succeeded" | "failed" | "unsupported";
  exitCode?: number;
  /** Last bytes of combined output, control characters removed. */
  outputTail?: string;
  /** The preset re-probed after the action. */
  item?: HarnessInventoryItem;
  /** Every preset re-probed, for `refresh`. */
  inventory?: HarnessInventory;
  login?: HarnessLoginProgress;
}

/** What the owner's status read returns; `error` is a bounded, user-facing message. */
export interface HarnessActionStatus {
  controlId: string;
  presetId: string;
  action: HarnessAction;
  status: "queued" | "running" | "succeeded" | "failed" | "unsupported" | "expired";
  result?: HarnessActionResult;
  error?: string;
  /** When the owner asked; absent from Hubs that predate it. */
  requestedAt?: string;
  completedAt?: string;
}

/** A pasted sign-in code: one printable line. */
export function validHarnessLoginCode(value: unknown): value is string {
  return typeof value === "string" && mbtValidHarnessLoginCode(value);
}

export function parseHarnessActionRequest(value: unknown): HarnessActionRequest {
  const res = parseHarnessActionRequestJson(encodeMbtSentinelJson(value));
  if (!res.ok) throw new Error(res.value);
  return JSON.parse(res.value) as HarnessActionRequest;
}

/** Bounded tail of process output with control characters (except newline and tab) removed. */
/** @testonly */
export function harnessOutputTail(value: string): string {
  return mbtHarnessOutputTail(value);
}

/** Fail closed: a result must answer exactly the issued request. */
export function parseHarnessActionResult(value: unknown, issued: HarnessActionRequest): HarnessActionResult {
  const { raw, shielded } = encodeTrackedMbtSentinelJson(value);
  const res = parseHarnessActionResultJson(raw, issued.presetId, issued.action, shielded);
  if (!res.ok) throw new Error(res.value);
  const parsed = JSON.parse(res.value) as HarnessActionResult;
  return shielded ? unshieldLoneSurrogatesInValue(parsed) : parsed;
}

/**
 * Whether a preset has any official recipe for the action on some platform.
 * Automatic updating is available through a native control, or through xMatrix
 * running the update recipe on a schedule when the harness has no updater.
 */
export function harnessActionAvailable(management: HarnessManagement | undefined, action: HarnessAction): boolean {
  if (!management) return false;
  return harnessActionAvailableCore(
    management.install?.unix !== null && management.install?.unix !== undefined
      || management.install?.windows !== null && management.install?.windows !== undefined,
    management.update?.unix !== null && management.update?.unix !== undefined
      || management.update?.windows !== null && management.update?.windows !== undefined,
    management.uninstall?.unix !== null && management.uninstall?.unix !== undefined
      || management.uninstall?.windows !== null && management.uninstall?.windows !== undefined,
    management.login !== undefined,
    management.accountLogin !== undefined,
    management.login?.logout !== undefined,
    management.quotaRead ?? "",
    management.quotaReset === true,
    management.autoUpdate?.behavior ?? "",
    (management.autoUpdate?.controls?.length ?? 0) > 0,
    action,
  );
}

/** Numeric dot segments in order; a build suffix such as `-4852336` carries no order. */
/** @testonly */
export function compareHarnessVersions(left: string, right: string): number | undefined {
  return mbtCompareHarnessVersions(left, right);
}

/** What is too old, wherever xMatrix says so: the program, the version its
 * machine reports and the oldest one xMatrix can talk to. */
export interface HarnessTooOld {
  program: string;
  version: string;
  minimumVersion: string;
  /** The machine's name as its owner gave it. */
  machineName?: string;
  /** The program's own update, as typed in that machine's terminal. */
  update?: string;
}

/** An installed version older than the one xMatrix needs; an unknown version is not judged. */
export function harnessTooOld(
  management: Pick<HarnessManagement, "minimumVersion"> | undefined,
  version: string | undefined,
): HarnessTooOld | undefined {
  const minimum = management?.minimumVersion;
  if (!minimum || !version) return undefined;
  const res = harnessTooOldCore(minimum.program, minimum.version, version);
  return res === undefined
    ? undefined
    : { program: res.program, version: res.version, minimumVersion: res.minimumVersion };
}

/** A dated build without its hash: `2025.09.12-4852336` reads as `2025.09.12`. */
export function harnessDisplayVersion(version: string): string {
  return mbtHarnessDisplayVersion(version);
}

/** "Cursor CLI on Laptop is 2025.09.12, too old for xMatrix, which needs 2026.01.01 or later." */
export function harnessTooOldSentence(tooOld: HarnessTooOld): string {
  return harnessTooOldSentenceCore(tooOld.program, tooOld.version, tooOld.minimumVersion, tooOld.machineName);
}

/** Display argv as documentation; this text is never sent for execution. */
export function harnessCommandLabel(recipe: HarnessCommand | null | undefined): string | undefined {
  return recipe ? harnessCommandLabelCore(recipe.command, recipe.args) : undefined;
}

/** A recipe as a person types it in a terminal: the script, not the shell
 * wrapping it (`bash -c`, `powershell -Command`). */
export function harnessCommandLine(recipe: HarnessCommand): string {
  return harnessCommandLineCore(recipe.command, recipe.args);
}
