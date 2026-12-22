import {
  sentryEventMetadataJson,
  sentryExceptionMechanismStr,
  sentryIssueMetadataJson,
} from "#mbt/doc_connectors";
import { parseDatabaseFailureExtras } from "@xmatrix/db";
import {
  clientDefectAction,
  encodeMbtSentinelJson,
  redactAppShellLocation,
  unshieldLoneSurrogatesInValue,
} from "@xmatrix/protocol";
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
import {
  durableObjectFailureMetadata,
  platformFailureMetadata,
  safeHttpRouteOperation,
} from "../../durable-object-request-failure";
import { gmailReadFailureMetadata } from "../gmail-read-failure";
import { connectorOAuthFailureMetadata } from "../oauth-grant-failure";
import { oauthStateMetadata } from "../../oauth-state-diagnostic";
import { agentBindingFailureMetadata } from "../../runtime-transport/agent-binding-failure";
import { runtimeSessionOriginMetadata } from "../../runtime-transport/runtime-operation-failure";

function resolveHttpBrowserScript(value: unknown): string | undefined {
  if (typeof value !== "string" || !value || value.startsWith("/") || value.length > 400) return undefined;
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

function tryParseJsonBounded(value: unknown, maxLen: number): unknown {
  if (typeof value !== "string" || value.length > maxLen) return undefined;
  try { return JSON.parse(value); } catch { return undefined; }
}

export function sentryEventMetadata(event: Record<string, unknown>): string[] {
  const safeHttpOps: string[] = [];
  const defectActions: Record<string, string> = {};
  if (Array.isArray(event.tags)) {
    for (const tag of event.tags.slice(0, 100)) {
      if (!tag || typeof tag !== "object" || tag.key !== "operation" || typeof tag.value !== "string") continue;
      if (safeHttpRouteOperation(tag.value)) safeHttpOps.push(tag.value);
      if (tag.value.startsWith("browser: ")) {
        const suffix = tag.value.slice("browser: ".length);
        const action = clientDefectAction(suffix);
        if (action) defectActions[suffix] = action;
      }
    }
  }

  const rawExtra = event.context;
  const extra = rawExtra && typeof rawExtra === "object" ? (rawExtra as Record<string, unknown>) : undefined;
  const preExtraLines = extra ? [
    ...oauthStateMetadata(extra),
    ...connectorOAuthFailureMetadata(extra),
    ...agentBindingFailureMetadata(extra),
    ...gmailReadFailureMetadata(extra),
  ] : [];
  const postExtraLines = extra ? [
    ...postgresConflictMetadata(extra),
    ...messageSearchFailureMetadata(extra.message_search_failure),
    ...runtimeDatabaseFailureMetadata(extra.runtime_database_reason),
    ...machineDaemonCredentialFailureMetadata(extra.machine_credential_reason, extra.machine_credential_expired_for_s),
    ...machineRegistryCausalityMetadata(extra),
    ...runtimeSessionOriginMetadata(extra),
    ...durableObjectFailureMetadata(extra.durable_object_failure),
    ...platformFailureMetadata(extra.platform_failure),
    ...(safeServerDiagnosticId(extra.diagnosticId) ? [`Diagnostic reference: ${safeServerDiagnosticId(extra.diagnosticId)}`] : []),
  ] : [];

  const commerceParsed = extra ? tryParseJsonBounded(extra.apple_commerce_watch_failure, 8192) : undefined;
  const cliParsed = extra ? tryParseJsonBounded(extra.cli_release_notice_failure, 8192) : undefined;
  const harnessParsed = extra ? tryParseJsonBounded(extra.harness_release_watch_failure, 512) : undefined;
  const scheduledParsed = extra ? tryParseJsonBounded(extra.scheduled_minute_failure, 512) : undefined;

  const aux = {
    safeHttpOps,
    defectActions,
    preExtraLines,
    postExtraLines,
    ...(extra ? { resolvedHttpScript: resolveHttpBrowserScript(extra.script) } : {}),
    appleCommerce: commerceParsed !== undefined ? parseAppleCommerceWatchEvidence(commerceParsed) : [],
    cliRelease: cliParsed !== undefined ? parseCliReleaseNoticeEvidence(cliParsed) : [],
    harnessWatch: harnessParsed !== undefined ? parseHarnessReleaseWatchEvidence(harnessParsed) : undefined,
    scheduledMinute: scheduledParsed !== undefined ? parseScheduledMinuteEvidence(scheduledParsed) : undefined,
    dbFailures: extra ? parseDatabaseFailureExtras(extra) : [],
  };

  const raw = sentryEventMetadataJson(encodeMbtSentinelJson(event), JSON.stringify(aux));
  return unshieldLoneSurrogatesInValue(JSON.parse(raw) as string[]);
}

export function sentryIssueMetadata(issue: Record<string, unknown>): string[] {
  return JSON.parse(sentryIssueMetadataJson(encodeMbtSentinelJson(issue))) as string[];
}

export function sentryExceptionMechanism(value: Record<string, unknown>): string | undefined {
  const res = sentryExceptionMechanismStr(encodeMbtSentinelJson(value));
  return res.length > 0 ? res : undefined;
}
