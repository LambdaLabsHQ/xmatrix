import { parseDatabaseFailureExtras } from "@xmatrix/db";
import { clientDefectAction, isDiagnosticId, parseChannelSwitchTimingReport, redactAppShellLocation } from "@xmatrix/protocol";
import { machineDaemonCredentialFailureMetadata } from "../../connections/machine-daemon/credential-failure";
import { parseHarnessReleaseWatchEvidence } from "../../harness-release-watch-failure";
import { parseScheduledMinuteEvidence } from "../../scheduled-minute-failure";
import { parseCliReleaseNoticeEvidence } from "../../cli-release-notice-failure";
import { parseAppleCommerceWatchEvidence } from "../apple-commerce-watch-failure";
import { postgresConflictMetadata } from "../../postgres-conflict-diagnostic";
import { messageSearchFailureMetadata } from "../../postgres-request-failure";
import { safeServerDiagnosticId } from "../../server-error-diagnostic";
import { runtimeDatabaseFailureMetadata } from "../../runtime-transport/runtime-database-failure";
import { machineRegistryCausalityMetadata } from "../../runtime-transport/machine-registry-causality";
import { durableObjectFailureMetadata, platformFailureMetadata, safeHttpRouteOperation } from "../../durable-object-request-failure";
import { gmailReadFailureMetadata } from "../gmail-read-failure";
import { oauthStateMetadata } from "../../oauth-state-diagnostic";
import { agentBindingFailureMetadata } from "../../runtime-transport/agent-binding-failure";
import { runtimeSessionOriginMetadata } from "../../runtime-transport/runtime-operation-failure";

/** Diagnostic provenance only; never copy arbitrary tags, contexts or mechanism data. */
function token(value: unknown): string | undefined {
  return typeof value === "string" && /^[A-Za-z0-9_.@+-]{1,160}$/u.test(value) ? value : undefined;
}

const BROWSER_ERROR_CLASS = /^(?:[A-Za-z_$][\w$.]{0,79}|string|null)$/u;
const BROWSER_RESOURCE_TAG = /^[A-Z][A-Z0-9]{0,15}$/u;

/** Redacted browser script/resource location without query, hash, credentials or app-shell IDs. */
function safeBrowserScript(value: unknown): string | undefined {
  if (typeof value !== "string" || !value || value.length > 400 || /[\s\p{Cc}"'<>?#]/u.test(value)) return undefined;
  if (value.startsWith("/")) {
    return value.startsWith("//") ? undefined : redactAppShellLocation(value);
  }
  try {
    const parsed = new URL(value);
    if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || parsed.username || parsed.password || parsed.search || parsed.hash) {
      return undefined;
    }
    return redactAppShellLocation(`${parsed.origin}${parsed.pathname}`);
  } catch {
    return undefined;
  }
}

/** Bounded browser diagnostic extras emitted by `apps/web/src/lib/browser-error-reporting.ts` and `error-noise.ts`. */
function browserErrorDiagnostics(extra: Record<string, unknown>): string[] {
  const lines: string[] = [];
  const script = safeBrowserScript(extra.script);
  const line = Number.isSafeInteger(extra.line) && (extra.line as number) > 0 && (extra.line as number) <= 10_000_000
    ? (extra.line as number) : undefined;
  const column = Number.isSafeInteger(extra.column) && (extra.column as number) > 0 && (extra.column as number) <= 10_000_000
    ? (extra.column as number) : undefined;
  if (script) {
    lines.push(`Browser script: ${script}${line !== undefined ? `:${line}${column !== undefined ? `:${column}` : ""}` : ""}`);
  }
  const facts: string[] = [];
  if (typeof extra.resourceTag === "string" && BROWSER_RESOURCE_TAG.test(extra.resourceTag)) facts.push(`resourceTag=${extra.resourceTag}`);
  if (extra.boundary === "route" || extra.boundary === "global") facts.push(`boundary=${extra.boundary}`);
  if (extra.buildCheck === "current" || extra.buildCheck === "stale" || extra.buildCheck === "http_error") {
    facts.push(`buildCheck=${extra.buildCheck}`);
  }
  if (Number.isSafeInteger(extra.buildCheckStatus) && (extra.buildCheckStatus as number) >= 100 && (extra.buildCheckStatus as number) <= 599) {
    facts.push(`buildCheckStatus=${extra.buildCheckStatus}`);
  }
  if (extra.assetCheck === "http_error" || extra.assetCheck === "bad_mime") {
    facts.push(`assetCheck=${extra.assetCheck}`);
  }
  if (Number.isSafeInteger(extra.assetCheckStatus) && (extra.assetCheckStatus as number) >= 100 && (extra.assetCheckStatus as number) <= 599) {
    facts.push(`assetCheckStatus=${extra.assetCheckStatus}`);
  }
  for (const key of ["errorName", "causeName"] as const) {
    const value = extra[key];
    if (typeof value === "string" && BROWSER_ERROR_CLASS.test(value)) facts.push(`${key}=${value}`);
  }
  for (const key of ["hasError", "emptyMessage", "emptyStack", "routeFrame", "rejection", "domException", "hasCause", "hasDigest"] as const) {
    if (typeof extra[key] === "boolean") facts.push(`${key}=${extra[key]}`);
  }
  if (Number.isSafeInteger(extra.messageLen) && (extra.messageLen as number) >= 0 && (extra.messageLen as number) <= 500) {
    facts.push(`messageLen=${extra.messageLen}`);
  }
  if (Number.isSafeInteger(extra.stackFrames) && (extra.stackFrames as number) >= 0 && (extra.stackFrames as number) <= 50) {
    facts.push(`stackFrames=${extra.stackFrames}`);
  }
  if (isDiagnosticId(extra.digest)) facts.push(`digest=${extra.digest}`);
  if (facts.length) lines.push(`Browser error facts: ${facts.join(" · ")}`);
  return lines;
}

/** Fixed shell flags captured by reportPushDeclined; never export arbitrary extra values. */
function conversationPushConditions(extra: Record<string, unknown>): string[] {
  const fields: string[] = [];
  for (const key of ["isMobileViewport", "mobileDockPager", "composingConversation", "mobileChannelDetailsOpen",
    "agentConfigDialog", "workspaceSearchOpen", "selectedChannel"]) {
    if (typeof extra[key] === "boolean") fields.push(`${key}=${extra[key]}`);
  }
  for (const [key, allowed] of [
    ["view", ["pages", "messages", "local", "machines", "automation", "status", "agents", "apps", "activity",
      "team", "profile", "settings", "admin", "more"]],
    ["client", ["web", "ios", "android", "desktop"]],
  ] as const) {
    const value = extra[key];
    if (typeof value === "string" && (allowed as readonly string[]).includes(value)) fields.push(`${key}=${value}`);
  }
  return fields.length ? [`Conversation push conditions: ${fields.join(" · ")}`] : [];
}

export function sentryEventMetadata(event: Record<string, unknown>): string[] {
  const lines: string[] = [];
  const time = timestamp("Event time", event.dateCreated);
  if (time) lines.push(time);
  const releaseValue = event.release;
  const release = token(releaseValue && typeof releaseValue === "object"
    ? (releaseValue as { version?: unknown }).version : releaseValue);
  if (release) lines.push(`Release: ${release}`);
  let channelSwitch = false;
  if (Array.isArray(event.tags)) {
    for (const tag of event.tags.slice(0, 100)) {
      if (!tag || typeof tag !== "object") continue;
      if (tag.key === "operation" && tag.value === "channel_switch_timing") channelSwitch = true;
      if (tag.key === "component" && ["hub", "web"].includes(tag.value)) lines.push(`Component: ${tag.value}`);
      if (tag.key === "environment" && token(tag.value)) lines.push(`Environment: ${tag.value}`);
      if (tag.key === "operation" && (["launch.dispatch.registration", "postgres.transaction-conflict", "postgres.unavailable", "runtime.database", "runtime.machine-credential", "runtime.machine-registry", "runtime.agent-binding", "runtime.ordered_socket_budget",
        "machine.text-task.apply-budget", "resource.load", "sw.fetch", "screen.route_error", "screen.global_error"].includes(tag.value) || safeHttpRouteOperation(tag.value))) {
        lines.push(`Capture operation: ${tag.value}`);
      }
      if (tag.key === "operation" && typeof tag.value === "string" &&
          /^scheduled: (?:Scheduled minute|Account deletion maintenance|Channel deletion maintenance|Admin activity rollup|Quota wait redelivery|App result retention sweep|Sentry event recovery|Gmail notification recovery and renewal|Gmail snapshot cleanup|Harness release watch|CLI release notice|Page briefings due|Machine load history maintenance|Apple commerce recovery|Space Memory dreams due|Completed page Norn retirement|(?:Teams|Google Chat|Feishu|Telegram) lifecycle maintenance)$/u.test(tag.value)) {
        lines.push(`Scheduled task: ${tag.value.slice("scheduled: ".length)}`);
      }
      // The browser defect endpoint sets this prefix. Only fixed application copy is readable.
      if (tag.key === "operation" && typeof tag.value === "string" && tag.value.startsWith("browser: ")) {
        lines.push("Capture boundary: browser defect endpoint");
        const action = clientDefectAction(tag.value.slice("browser: ".length));
        if (action) lines.push("Browser action: " + action);
      }
    }
  }
  // Sentry serializes SDK `extra` as `context` in its issue-event API.
  const extra = event.context;
  if (extra && typeof extra === "object") {
    if (channelSwitch) {
      const { device, cache, visibleMs, messagesMs, scale, appVersion } = extra as Record<string, unknown>;
      const timing = parseChannelSwitchTimingReport({ device, cache, visibleMs, messagesMs, scale, appVersion });
      if (timing) lines.push(`Channel switch: visibleMs=${timing.visibleMs} messagesMs=${timing.messagesMs ?? "unknown"}`
        + ` cache=${timing.cache} device=${timing.device} scale=${timing.scale ?? "unknown"} appVersion=${timing.appVersion ?? "unknown"}`);
    }
    lines.push(...oauthStateMetadata(extra as Record<string, unknown>));
    lines.push(...agentBindingFailureMetadata(extra as Record<string, unknown>));
    lines.push(...gmailReadFailureMetadata(extra as Record<string, unknown>));
    lines.push(...conversationPushConditions(extra as Record<string, unknown>));
    lines.push(...browserErrorDiagnostics(extra as Record<string, unknown>));
    lines.push(...postgresConflictMetadata(extra as Record<string, unknown>));
    lines.push(...messageSearchFailureMetadata((extra as Record<string, unknown>).message_search_failure));
    lines.push(...runtimeDatabaseFailureMetadata((extra as Record<string, unknown>).runtime_database_reason));
    lines.push(...machineDaemonCredentialFailureMetadata((extra as Record<string, unknown>).machine_credential_reason,
      (extra as Record<string, unknown>).machine_credential_expired_for_s));
    lines.push(...machineRegistryCausalityMetadata(extra as Record<string, unknown>));
    lines.push(...runtimeSessionOriginMetadata(extra as Record<string, unknown>));
    lines.push(...durableObjectFailureMetadata((extra as Record<string, unknown>).durable_object_failure));
    lines.push(...platformFailureMetadata((extra as Record<string, unknown>).platform_failure));
    const diagnosticId = safeServerDiagnosticId((extra as Record<string, unknown>).diagnosticId);
    if (diagnosticId) lines.push(`Diagnostic reference: ${diagnosticId}`);
  }
  const commerce = extra && typeof extra === "object" ? (extra as Record<string, unknown>).apple_commerce_watch_failure : undefined;
  if (typeof commerce === "string" && commerce.length <= 8192) {
    try {
      for (const evidence of parseAppleCommerceWatchEvidence(JSON.parse(commerce))) {
        lines.push(`Apple commerce watch failure: ${evidence.phase} · ${evidence.kind} · ` +
          `${evidence.status ? `HTTP ${evidence.status}` : "no status"} · ${evidence.code} · ` +
          `retry ${evidence.retryRecorded ? "recorded" : "not recorded"}`);
      }
    } catch { /* Malformed optional diagnostics do not fail the issue read. */ }
  }
  const harness = extra && typeof extra === "object" ? (extra as Record<string, unknown>).harness_release_watch_failure : undefined;
  const cliRelease = extra && typeof extra === "object" ? (extra as Record<string, unknown>).cli_release_notice_failure : undefined;
  if (typeof cliRelease === "string" && cliRelease.length <= 8192) {
    try {
      for (const evidence of parseCliReleaseNoticeEvidence(JSON.parse(cliRelease))) {
        lines.push(`CLI release notice failure: ${evidence.channel} · ${evidence.phase} · attempt ${evidence.attempt} · ` +
          `${evidence.durationMs} ms · HTTP ${evidence.responseStatus || "unavailable"}`);
      }
    } catch { /* Malformed optional diagnostics do not fail the issue read. */ }
  }
  if (typeof harness === "string" && harness.length <= 512) {
    try {
      const evidence = parseHarnessReleaseWatchEvidence(JSON.parse(harness));
      if (evidence) lines.push(`Harness release watch failure: ${evidence.phase} · ${evidence.durationMs} ms · ` +
        `HTTP ${evidence.responseStatus || "unavailable"} · retryable=${evidence.retryable} · overloaded=${evidence.overloaded}`);
    } catch { /* Malformed optional diagnostics do not fail the issue read. */ }
  }
  const scheduledMinute = extra && typeof extra === "object" ? (extra as Record<string, unknown>).scheduled_minute_failure : undefined;
  if (typeof scheduledMinute === "string" && scheduledMinute.length <= 512) {
    try {
      const evidence = parseScheduledMinuteEvidence(JSON.parse(scheduledMinute));
      if (evidence) lines.push(`Scheduled minute failure: ${evidence.phase} · ${evidence.durationMs} ms · ` +
        `HTTP ${evidence.responseStatus || "unavailable"} · retryable=${evidence.retryable} · overloaded=${evidence.overloaded} · remote=${evidence.remote}`);
    } catch { /* Malformed optional diagnostics do not fail the issue read. */ }
  }
  if (extra && typeof extra === "object") {
    for (const [index, failure] of parseDatabaseFailureExtras(extra as Record<string, unknown>).entries()) {
      lines.push(`Database failure ${index + 1}: ${failure.operation} · ${failure.shardId} · ${failure.statement} · ` +
        `${failure.phase} · ${failure.queryName} · ${failure.code} · ${failure.durationMs} ms` +
        (failure.retryAfterMs ? ` · retryAfterMs=${failure.retryAfterMs}` : ""));
      if (failure.driverReason) lines.push(`Database driver reason ${index + 1}: ${failure.driverReason}`);
      const session = failure.session;
      if (session) lines.push(`Database session ${index + 1}: wall=${session.wallMs} ms · queue=${session.queueMs} ms · ` +
        `checkout=${session.checkoutMs} ms · begin=${session.beginMs} ms · sql=${session.sqlMs} ms · ` +
        `max_sql=${session.sqlMaxMs} ms · commit=${session.commitMs} ms · round_trips=${session.roundTrips} · queries=${session.queries}`);
      for (const [label, wait] of [["lock wait", failure.lockWait], ["read wait", failure.queryWait]] as const) {
        if (!wait) continue;
        const backend = (value: NonNullable<typeof wait.waiter>) =>
          `${value.owner}/${value.state}/${value.wait}/age=${value.ageMs} ms` +
          (value.queryName ? `/query=${value.queryName}` : "") +
          (value.queryAgeMs !== undefined ? `/query_age=${value.queryAgeMs} ms` : "") +
          (value.stateAgeMs !== undefined ? `/state_age=${value.stateAgeMs} ms` : "");
        lines.push(`Database ${label} ${index + 1}: ${wait.status}` +
          (wait.waiter ? ` · waiter=${backend(wait.waiter)} · blockers=${wait.blockers.map(backend).join(";") || "none"}` : ""));
      }
    }
  }
  const sdk = event.sdk;
  if (sdk && typeof sdk === "object") {
    const { name, version } = sdk as { name?: unknown; version?: unknown };
    if (token(name)) lines.push(`SDK: ${name}${token(version) ? ` ${version}` : ""}`);
  }
  const contexts = event.contexts;
  if (contexts && typeof contexts === "object") {
    for (const key of ["browser", "runtime"] as const) {
      const context = (contexts as Record<string, unknown>)[key];
      if (!context || typeof context !== "object") continue;
      const { name, version } = context as { name?: unknown; version?: unknown };
      if (typeof name === "string" && /^[A-Za-z0-9_. +()-]{1,80}$/u.test(name)) {
        lines.push(`${key}: ${name}${token(version) ? ` ${version}` : ""}`);
      }
    }
  }
  return [...new Set(lines)];
}

function timestamp(label: string, value: unknown): string | undefined {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/u.test(value) &&
      Number.isFinite(Date.parse(value))) return `${label}: ${value}`;
}

export function sentryIssueMetadata(issue: Record<string, unknown>): string[] {
  const count = issue.count;
  return [
    ((typeof count === "string" && /^\d{1,16}$/u.test(count)) || typeof count === "number") &&
      Number.isSafeInteger(Number(count)) && Number(count) >= 0 ? `Occurrences: ${count}` : undefined,
    timestamp("First seen", issue.firstSeen), timestamp("Last seen", issue.lastSeen),
  ].filter((line): line is string => line !== undefined);
}

export function sentryExceptionMechanism(value: Record<string, unknown>): string | undefined {
  const mechanism = value.mechanism;
  if (!mechanism || typeof mechanism !== "object") return undefined;
  const { type, handled, synthetic } = mechanism as { type?: unknown; handled?: unknown; synthetic?: unknown };
  const fields: string[] = [];
  if (token(type)) fields.push(type as string);
  if (typeof handled === "boolean") fields.push(`handled=${handled}`);
  if (typeof synthetic === "boolean") fields.push(`synthetic=${synthetic}`);
  // This one fixed diagnostic label is emitted by our Worker reporter. Never
  // export arbitrary mechanism data or imply these are originating frames.
  const data = (mechanism as { data?: { stack_origin?: unknown } }).data;
  if (data?.stack_origin === "capture_boundary") fields.push("stack=capture boundary (origin unavailable)");
  return fields.length ? `Mechanism: ${fields.join(" · ")}` : undefined;
}
