import { plainRecord as record } from "./plain-record.js";
import { hasControlCharacter, postgresJsonText, replaceControlCharacters, sliceCodeUnitsSafe } from "./field-validation.js";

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
  const captured = Date.parse(inventory.capturedAt);
  const observed = item.observedAt === undefined ? Number.NaN : Date.parse(item.observedAt);
  return Number.isFinite(observed) && observed > captured ? observed : captured;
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

const AUTO_UPDATE_STATES = new Set(["enabled", "disabled", "unknown"]);
const STATUSES = new Set(["ok", "missing", "unsupported", "timeout", "failed", "unrecognized"]);
const ID = /^[a-z][a-z0-9-]{0,63}$/u;
const LOGIN_DETAIL_MAX = 300;
const LOGIN_DETAIL_RAW_MAX = 2048;

function parseLoginDetail(value: unknown): { ok: true; detail?: string } | { ok: false } {
  if (value === undefined) return { ok: true };
  if (typeof value !== "string" || value.length > LOGIN_DETAIL_RAW_MAX) return { ok: false };
  const line = replaceControlCharacters(value, " ").replace(/\s+/gu, " ").trim();
  const detail = sliceCodeUnitsSafe(postgresJsonText(line), LOGIN_DETAIL_MAX);
  return { ok: true, ...(detail ? { detail } : {}) };
}

// No stderr, free text, partial catalogs or extra fields cross this boundary.
function openCodeModelIds(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length > 4096 ||
      !value.every(id => typeof id === "string" && id.length <= 160 && /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_./:+-]+$/u.test(id)) ||
      JSON.stringify(value).length > 16 * 1024) return undefined;
  return [...value];
}

/** Fail closed, strip unknown keys, and keep daemon output out of persisted metadata. */
const TIMESTAMP = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/u;

export function parseHarnessInventory(value: unknown): HarnessInventory | undefined {
  const input = record(value);
  if (!input || input.schemaVersion !== 1 || typeof input.capturedAt !== "string" ||
      !TIMESTAMP.test(input.capturedAt) ||
      !Number.isFinite(Date.parse(input.capturedAt)) ||
      !Array.isArray(input.items) || input.items.length > 64) return undefined;
  const ids = new Set<string>();
  const items: HarnessInventoryItem[] = [];
  for (const value of input.items) {
    const item = record(value);
    if (!item || typeof item.id !== "string" || !ID.test(item.id) || ids.has(item.id) ||
        typeof item.installed !== "boolean" || typeof item.probeStatus !== "string" ||
        !STATUSES.has(item.probeStatus)) return undefined;
    if (item.autoUpdate !== undefined && !AUTO_UPDATE_STATES.has(item.autoUpdate as string)) return undefined;
    if (item.login !== undefined && !(HARNESS_LOGIN_STATES as readonly unknown[]).includes(item.login)) return undefined;
    if (item.quotaAccess !== undefined && !(HARNESS_QUOTA_ACCESS_STATES as readonly unknown[]).includes(item.quotaAccess)) return undefined;
    for (const [key, max] of [["path", 4096], ["version", 128], ["latestVersion", 128], ["loginAccount", 160]] as const) {
      if (item[key] !== undefined && (typeof item[key] !== "string" ||
          item[key].length === 0 || item[key].length > max || hasControlCharacter(item[key]))) return undefined;
    }
    const loginDetail = parseLoginDetail(item.loginDetail);
    if (!loginDetail.ok) return undefined;
    if (!item.installed && (item.path !== undefined || item.version !== undefined) ||
        item.probeStatus === "ok" && (!item.installed || item.version === undefined) ||
        item.probeStatus === "missing" && item.installed) return undefined;
    const modelIds = item.installed && item.id === "opencode" ? openCodeModelIds(item.modelIds) : undefined;
    ids.add(item.id);
    items.push({ id: item.id, installed: item.installed,
      probeStatus: item.probeStatus as HarnessInventoryItem["probeStatus"],
      ...(modelIds ? { modelIds } : {}),
      ...(item.path === undefined ? {} : { path: item.path as string }),
      ...(item.version === undefined ? {} : { version: item.version as string }),
      ...(item.latestVersion === undefined ? {} : { latestVersion: item.latestVersion as string }),
      ...(item.autoUpdate === undefined ? {} : { autoUpdate: item.autoUpdate as HarnessInventoryItem["autoUpdate"] }),
      ...(item.login === undefined ? {} : { login: item.login as HarnessLoginState }),
      ...(item.loginAccount === undefined || !item.installed || item.login === "signed_out"
        ? {} : { loginAccount: item.loginAccount as string }),
      ...(loginDetail.detail === undefined || item.login !== "signed_out" ? {} : { loginDetail: loginDetail.detail }),
      ...(item.quotaAccess === undefined ? {} : { quotaAccess: item.quotaAccess as HarnessQuotaAccess }),
      ...(item.quotaAccess === "granted" && item.quotaSignIn === "expired" ? { quotaSignIn: "expired" as const } : {}),
      ...(typeof item.observedAt === "string" && TIMESTAMP.test(item.observedAt) && Number.isFinite(Date.parse(item.observedAt))
        ? { observedAt: item.observedAt } : {}),
    });
  }
  const inventory: HarnessInventory = { schemaVersion: 1, capturedAt: input.capturedAt, items };
  return JSON.stringify(inventory).length <= 24 * 1024 ? inventory : undefined;
}

/**
 * Owner-requested work on one harness. A command names only the preset and the
 * action; the daemon runs the recipe compiled into it, never one sent to it.
 * `refresh` re-probes every preset and ignores `presetId`'s recipe.
 * `release` says the preset's official registry published a version this
 * machine has not seen: the daemon reads the registry itself and applies its
 * automatic-update policy.
 * `login_start` or `login_start_account` runs the preset's official sign-in and answers with its URL and
 * code; `login_finish` hands it the code the owner pasted (for `url_paste_code`)
 * and waits for it to finish; `login_cancel` ends it.
 * `logout` runs the preset's official non-interactive sign-out command (`login.logout`)
 * and re-probes its sign-in state.
 * `check` asks the one preset's program, now, whether it is installed and
 * signed in, and answers with what it says (`item`): a page that shows a
 * sign-in asks when it is looked at, since only the program knows.
 * `quota_access_on` / `quota_access_off` allow or stop xMatrix reading the
 * preset's local sign-in on that machine to show its quota, for a preset with
 * no official quota interface (`management.quotaRead`).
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
 * Status reads settle it as `expired` so the owner is not left waiting on a
 * daemon that stopped answering. A late result still replaces that reading.
 */
export const HARNESS_ACTION_SETTLE_MS = HARNESS_ACTION_CLAIM_TTL_MS + HARNESS_ACTION_TIMEOUT_MS + 2 * 60_000;
const LOGIN_CODE_MAX = 2_048;
const LOGIN_URL_MAX = 2_048;
const LOGIN_USER_CODE_MAX = 64;
const OUTPUT_TAIL_MAX = 4 * 1024;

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

function isHarnessAction(value: unknown): value is HarnessAction {
  return typeof value === "string" && (HARNESS_ACTIONS as readonly string[]).includes(value);
}

/** A pasted sign-in code: one printable line. */
export function validHarnessLoginCode(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= LOGIN_CODE_MAX &&
    !hasControlCharacter(value);
}

export function parseHarnessActionRequest(value: unknown): HarnessActionRequest {
  const input = record(value);
  if (!input || typeof input.requestId !== "string" || !/^harness:[0-9a-f-]{36}$/u.test(input.requestId) ||
      typeof input.presetId !== "string" || !ID.test(input.presetId) || !isHarnessAction(input.action) ||
      (input.code !== undefined && (input.action !== "login_finish" || !validHarnessLoginCode(input.code)))) {
    throw new Error("Invalid harness action request");
  }
  return { requestId: input.requestId, presetId: input.presetId, action: input.action,
    ...(input.code === undefined ? {} : { code: input.code as string }) };
}

function parseLoginProgress(value: unknown, action: HarnessAction): HarnessLoginProgress {
  const input = record(value);
  const state = input?.state;
  if (!input || !HARNESS_LOGIN_ACTIONS.includes(action) ||
      !["awaiting_user", "signed_in", "failed", "cancelled"].includes(state as string) ||
      (input.flow !== undefined && input.flow !== "device_code" && input.flow !== "url_paste_code")) {
    throw new Error("Harness login progress is invalid");
  }
  const uri = input.verificationUri;
  if (uri !== undefined && (state !== "awaiting_user" || typeof uri !== "string" || uri.length > LOGIN_URL_MAX ||
      hasControlCharacter(uri) || !/^https:\/\/[^\s]+$/u.test(uri))) throw new Error("Harness login URL is invalid");
  const code = input.userCode;
  if (code !== undefined && (state !== "awaiting_user" || typeof code !== "string" || code.length === 0 ||
      code.length > LOGIN_USER_CODE_MAX || hasControlCharacter(code))) throw new Error("Harness login code is invalid");
  if (state === "awaiting_user" && uri === undefined) throw new Error("Harness login is missing its URL");
  return { state: state as HarnessLoginProgress["state"],
    ...(input.flow === undefined ? {} : { flow: input.flow as HarnessLogin["flow"] }),
    ...(uri === undefined ? {} : { verificationUri: uri }),
    ...(code === undefined ? {} : { userCode: code }) };
}

/** Bounded tail of process output with control characters (except newline and tab) removed. */
export function harnessOutputTail(value: string): string {
  const cleaned = replaceControlCharacters(value, "", "\t\n");
  return cleaned.length > OUTPUT_TAIL_MAX ? cleaned.slice(cleaned.length - OUTPUT_TAIL_MAX) : cleaned;
}

/** Fail closed: a result must answer exactly the issued request. */
export function parseHarnessActionResult(value: unknown, issued: HarnessActionRequest): HarnessActionResult {
  const input = record(value);
  if (!input || input.presetId !== issued.presetId || input.action !== issued.action ||
      !["succeeded", "failed", "unsupported"].includes(input.status as string) ||
      (input.exitCode !== undefined && !Number.isSafeInteger(input.exitCode)) ||
      (input.outputTail !== undefined && (typeof input.outputTail !== "string" || input.outputTail.length > OUTPUT_TAIL_MAX))) {
    throw new Error("Harness action result differs from the issued request");
  }
  let item: HarnessInventoryItem | undefined;
  if (input.item !== undefined) {
    const parsed = parseHarnessInventory({ schemaVersion: 1, capturedAt: new Date(0).toISOString().replace(".000", ""), items: [input.item] });
    item = parsed?.items[0];
    if (!item || item.id !== issued.presetId) throw new Error("Harness action result item is invalid");
  }
  let inventory: HarnessInventory | undefined;
  if (input.inventory !== undefined) {
    inventory = parseHarnessInventory(input.inventory);
    if (!inventory || issued.action !== "refresh") throw new Error("Harness action result inventory is invalid");
  }
  const login = input.login === undefined ? undefined : parseLoginProgress(input.login, issued.action);
  return { presetId: issued.presetId, action: issued.action, status: input.status as HarnessActionResult["status"],
    ...(input.exitCode === undefined ? {} : { exitCode: input.exitCode as number }),
    ...(input.outputTail === undefined ? {} : { outputTail: harnessOutputTail(input.outputTail as string) }),
    ...(item ? { item } : {}), ...(inventory ? { inventory } : {}), ...(login ? { login } : {}) };
}

/**
 * Whether a preset has any official recipe for the action on some platform.
 * Automatic updating is available through a native control, or through xMatrix
 * running the update recipe on a schedule when the harness has no updater.
 */
export function harnessActionAvailable(management: HarnessManagement | undefined, action: HarnessAction): boolean {
  if (!management) return false;
  const any = (recipe: { unix: HarnessCommand | null; windows: HarnessCommand | null }) =>
    recipe.unix !== null || recipe.windows !== null;
  switch (action) {
    case "refresh":
    case "check":
      return true;
    case "install": return any(management.install);
    case "release":
    case "update": return any(management.update);
    case "uninstall": return any(management.uninstall);
    case "login_start_account":
      return Boolean(management.login && management.accountLogin);
    case "login_start":
    case "login_finish":
    case "login_cancel":
      return management.login !== undefined;
    case "logout":
      return management.login?.logout !== undefined;
    case "quota_access_on":
    case "quota_access_off":
      return management.quotaRead === "sign_in_grant";
    case "quota_reset":
      return management.quotaReset === true;
    case "auto_update_on":
    case "auto_update_off":
      return management.autoUpdate.controls.length > 0 ||
        (["notify", "manual", "unknown"].includes(management.autoUpdate.behavior) && any(management.update));
  }
}

/** Numeric dot segments in order; a build suffix such as `-4852336` carries no order. */
export function compareHarnessVersions(left: string, right: string): number | undefined {
  const segments = (value: string) => value.trim().match(/^v?(\d+(?:\.\d+){0,3})/u)?.[1]?.split(".").map(Number);
  const a = segments(left);
  const b = segments(right);
  if (!a || !b) return undefined;
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference < 0 ? -1 : 1;
  }
  return 0;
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
export function harnessTooOld(management: Pick<HarnessManagement, "minimumVersion"> | undefined,
  version: string | undefined): HarnessTooOld | undefined {
  const minimum = management?.minimumVersion;
  if (!minimum || !version || compareHarnessVersions(version, minimum.version) !== -1) return undefined;
  return { program: minimum.program, version, minimumVersion: minimum.version };
}

/** A dated build without its hash: `2025.09.12-4852336` reads as `2025.09.12`. */
export function harnessDisplayVersion(version: string): string {
  return version.replace(/-[0-9a-f]{6,}$/iu, "");
}

/** "Cursor CLI on Laptop is 2025.09.12, too old for xMatrix, which needs 2026.01.01 or later." */
export function harnessTooOldSentence(tooOld: HarnessTooOld): string {
  return `${tooOld.program}${tooOld.machineName ? ` on ${tooOld.machineName}` : ""} is ${harnessDisplayVersion(tooOld.version)}, ` +
    `too old for xMatrix, which needs ${tooOld.minimumVersion} or later.`;
}

/** Display argv as documentation; this text is never sent for execution. */
export function harnessCommandLabel(recipe: HarnessCommand | null | undefined): string | undefined {
  return recipe ? [recipe.command, ...recipe.args.map((arg) => /\s|["'`]/u.test(arg) ? JSON.stringify(arg) : arg)].join(" ") : undefined;
}

/** A recipe as a person types it in a terminal: the script, not the shell
 * wrapping it (`bash -c`, `powershell -Command`). */
export function harnessCommandLine(recipe: HarnessCommand): string {
  const script = recipe.command === "powershell" && recipe.args.includes("-Command")
    ? recipe.args[recipe.args.indexOf("-Command") + 1]
    : (recipe.command === "bash" || recipe.command === "sh") && recipe.args[0] === "-c" ? recipe.args[1] : undefined;
  return script ?? harnessCommandLabel(recipe)!;
}
