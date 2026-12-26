// First, so that error reporting is open before anything else loads.
import "./error-reporting";
import { drainAppleCommerce } from "./connectors/app-store-connect-commerce";
import { registerAccountDeletionRoutes } from "./index-routes-account-deletion";
import { sendErrorReports, setErrorReportingRelease } from "@xmatrix/protocol/error-reporting";
import { ackRetiredExportQueue } from "./retired-export-queue";
import { registerMachineNameRoutes } from "./index-routes-machine-name";
import { registerMachineRetirementRoutes } from "./index-routes-machine-retirement";
import { registerHarnessActionRoutes } from "./index-routes-harness-actions";
import { registerHarnessSignInRequestRoutes } from "./index-routes-harness-sign-in-requests";
import { registerSettingsRequestRoutes } from "./index-routes-settings-requests";
import { registerWorktreeActionRoutes } from "./index-routes-worktree-actions";
import { registerLogExcerptRoutes } from "./index-routes-log-excerpts";
import { registerCodexVoiceRoutes } from "./index-routes-codex-voice";
import { registerCliUpdateCheckRoutes } from "./index-routes-cli-update-check";
import { registerHandoffP2pRoutes } from "./handoff-p2p-pipe";
import { registerMachineResourceRoutes } from "./index-routes-machine-resources";
import { registerSetupIntentRoutes } from "./index-routes-setup-intents";
import { registerWelcomeRoutes } from "./index-routes-welcome";
import { registerStandbyCollaboratorRoutes } from "./index-routes-standby-collaborator";
import { registerOnboardingFunnelRoutes } from "./index-routes-onboarding-funnel";
import { registerChannelTransferRoutes } from "./index-routes-channel-transfer";
import { registerPageRoutes } from "./index-routes-pages";
import { registerBlockPlacementRoutes } from "./index-routes-block-placements";
import { registerChannelSharingRoutes } from "./index-routes-channel-sharing";
import { registerPublicEngagementRoutes } from "./index-routes-public-engagement";
import { registerBlockRevisionRoutes } from "./index-routes-block-revisions";
import { registerPageProgramRoutes } from "./index-routes-page-programs";
import { registerPageMigrationRoutes } from "./index-routes-page-migration";
import { registerNotionMigrationRoutes } from "./index-routes-notion-migration";
import { registerGovernanceRoutes } from "./index-routes-governance";
import { registerPageGitRoutes } from "./index-routes-page-git";
import { registerMcpRoutes } from "./index-routes-mcp";
import { registerCrossSpaceReadRoutes } from "./cross-space-read";
import { registerSupportHandoffRoutes } from "./support-handoff";
import { registerSecretRoutes } from "./index-routes-secrets";
import { registerConnectorRoutes } from "./index-routes-connectors";
import { registerConnectorOAuthRoutes } from "./index-routes-connector-oauth";
import { registerMailSnapshotRoutes } from "./index-routes-mail-snapshot";
import { registerSentryInstallationRoutes } from "./index-routes-sentry-installation";
import { registerGooglePickerRoutes } from "./index-routes-google-picker";
import { registerConnectorAccountRoutes } from "./index-routes-connector-accounts";
import { redirectInsecureRequest } from "./https-redirect";
import { scheduledTaskFailed } from "./scheduled-task-failure";
import { runMinutePassesBesidePostgres } from "./scheduled-minute";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { requestErrorResponse } from "./index-shared";
import { registerDefaultInlineCommandPreparer } from "./machines";
import { prepareInlineClaimedCommandsForEnv } from "./runtime-transport/machine-daemon-claimed-commands";
import type { Env } from "./types";
registerDefaultInlineCommandPreparer((env, args) => prepareInlineClaimedCommandsForEnv(env as Env, args));
export { RelaySummonDecisionClock } from "./summon-decision-clock-do";
export { RelaySpaceDeletionClock } from "./space-deletion-clock-do";
export { RelayPageSession } from "./page-session-do";
export { RelayPostgresChannelCoordinator } from "./relay-postgres-channel-coordinator-do";
export { RelayPostgresAgentLaunchChannel } from "./postgres-agent-launch-channel-do";
export { GitHubSubscriptionIndex } from "./github-subscription-index";
export { RelayXUploadExecutor } from "./connectors/x-upload-executor-do";
export { RelayPostgresBackgroundAdmission } from "./postgres-background-admission-do";
export { RelayRequestAllowance } from "./request-allowance-do";
export { RelayChannelSwitchAlertMonitor } from "./channel-switch-alert-do";
export {
  RelayAgentAppPolicyAuthority,
  RelayAgentAppPolicyLocator,
  RelayChannelCatalogAuthority,
  RelayChannelFamilyData,
  RelayChannelFamilyDirectory,
  RelayControlPlaneDirectory,
  RelayGlobalDirectoryAuthority,
  RelayProjectionAuthorizationAuthority,
  RelayRankAuthorityDirectory,
  RelayRuntimeChannelFanout,
  RelayRuntimeRouteDirectory,
  RelaySchedulerAuthority,
  RelayScopedControlAuthority,
  RelaySpaceCapacityAuthority,
  RelaySpaceMembershipAuthority,
  RelaySpaceProjection,
  RelaySpaceRootAuthority,
  RelayTraceAccessAuthority,
  RelayTraceAccessLocator,
  RelayTraceAccessUserIndex,
  RelayUserPreferenceAuthority,
} from "./retained-fact-namespaces";
export { RelayRuntimeLive } from "./relay-runtime";
import { runAsDeliveryInvocation } from "./runtime-transport/runtime-principal-delivery";
export { DeviceAuthBroker } from "./device-auth";
import { registerIndexRoutesAdmin } from "./index-routes-admin";
import { registerIndexRoutesBillingGrants } from "./index-routes-billing-grants";
import { registerIndexRoutesEmailCampaigns } from "./index-routes-email-campaigns";
import { registerIndexRoutesAuthSpace } from "./index-routes-auth-space";
import { registerIndexRoutesAutomation } from "./index-routes-automation";
import { registerIndexRoutesSpaceJoinRequests } from "./index-routes-space-join-requests";
import { registerIndexRoutesChannelAgent } from "./index-routes-channel-agent";
import { registerIndexRoutesHumanProfile } from "./index-routes-human-profile";
import { registerAppSignInRoutes } from "./index-routes-app-sign-in";
import { countAuthMetricsIn } from "./auth-observability";
import { registerAuthSessionRoutes } from "./index-routes-auth-sessions";
import { registerIndexRoutesHumanAvatar } from "./index-routes-human-avatar";
import { registerFaceRoutes } from "./index-routes-faces";
import { registerIndexRoutesMachineDaemonAdmission } from "./index-routes-machine-daemon-admission";
import { registerIndexRoutesAppleBilling } from "./index-routes-apple-billing";
import { registerIndexRoutesGooglePlayBilling } from "./index-routes-google-play-billing";
import { registerIndexRoutesPush } from "./index-routes-push";
import { registerIndexRoutesBilling } from "./index-routes-billing";
import { registerIndexRoutesJev } from "./index-routes-jev";
import { aiCreditLedger } from "./billing-credit-packs";
import { createDefaultDocAiLedger } from "./doc-ai-ledger";
import { createHubDocAiToolExecutor } from "./doc-ai-tools";
import { registerDocAiRoutes } from "./index-routes-doc-ai";
import { isXMatrixAiFlowEnabled, registerXMatrixAiToolExecutorFactory, runXMatrixAiInFlow } from "./xmatrix-ai-flow";
import { registerXMatrixAiFlowRuntime } from "./xmatrix-ai-flow-runtime";
import { registerSearchRerankRoutes } from "./index-routes-search-rerank";
import { registerClientCompatibilityGate } from "./client-compatibility-gate";
import { registerDirectReadCors } from "./direct-read-cors";
import { registerRequestBodyLimit } from "./request-body-limit";
import { registerRequestRateLimit } from "./request-rate-limit";
import { registerIndexRoutesPostgresReadiness } from "./postgres-readiness";
import { registerCliCommandRoutes } from "./index-routes-cli-commands";
import { registerNornRequestRoutes } from "./index-routes-norn-requests";

const app = new Hono<{ Bindings: Env }>();
// A failure no route answered still gets the one error contract: a transient
// outage as a retryable 503, anything else as a reported JSON 500. Hono's
// default is a plain-text 500 that no client can tell from a defect.
app.onError((error, c) => error instanceof HTTPException ? error.getResponse() : requestErrorResponse(c, error));
// Direct-read CORS runs before rate limiting and the compatibility gate so
// CORS OPTIONS preflights answer immediately with zero Durable Object RPCs,
// while actual GET/POST/PUT direct reads still pass through every gate below.
registerDirectReadCors(app);
registerRequestRateLimit(app);
registerRequestBodyLimit(app);
registerClientCompatibilityGate(app);
registerIndexRoutesPostgresReadiness(app);
registerIndexRoutesAdmin(app);
registerIndexRoutesBillingGrants(app);
registerIndexRoutesEmailCampaigns(app);
// Before the sign-in library's own /api/auth/* routes.
registerAppSignInRoutes(app);
registerIndexRoutesAuthSpace(app);
registerIndexRoutesMachineDaemonAdmission(app);
registerIndexRoutesBilling(app);
registerIndexRoutesAppleBilling(app);
registerIndexRoutesGooglePlayBilling(app);
registerIndexRoutesPush(app);
registerIndexRoutesJev(app);
registerXMatrixAiToolExecutorFactory(createHubDocAiToolExecutor);
registerXMatrixAiFlowRuntime({
  isEnabled: isXMatrixAiFlowEnabled,
  runInFlow: runXMatrixAiInFlow,
});
registerDocAiRoutes(app, {
  createLedger: (env) => createDefaultDocAiLedger(env, aiCreditLedger),
});
registerSearchRerankRoutes(app);
registerIndexRoutesAutomation(app);
registerCliCommandRoutes(app);
registerNornRequestRoutes(app);
registerIndexRoutesSpaceJoinRequests(app);
registerIndexRoutesChannelAgent(app);
registerPageRoutes(app);
registerBlockPlacementRoutes(app);
registerBlockRevisionRoutes(app);
registerChannelSharingRoutes(app);
registerPublicEngagementRoutes(app);
registerPageProgramRoutes(app);
registerPageMigrationRoutes(app);
registerNotionMigrationRoutes(app);
registerGovernanceRoutes(app);
registerPageGitRoutes(app);
registerMcpRoutes(app);
registerCrossSpaceReadRoutes(app);
registerSupportHandoffRoutes(app);
registerSecretRoutes(app);
registerConnectorRoutes(app);
registerConnectorOAuthRoutes(app);
registerMailSnapshotRoutes(app);
registerGooglePickerRoutes(app);
registerConnectorAccountRoutes(app);
registerSentryInstallationRoutes(app);
registerChannelTransferRoutes(app);
registerMachineNameRoutes(app);
registerMachineResourceRoutes(app);
registerMachineRetirementRoutes(app);
registerHarnessActionRoutes(app);
registerHarnessSignInRequestRoutes(app);
registerSettingsRequestRoutes(app);
registerWorktreeActionRoutes(app);
registerLogExcerptRoutes(app);
registerCodexVoiceRoutes(app);
registerCliUpdateCheckRoutes(app);
registerHandoffP2pRoutes(app);
registerSetupIntentRoutes(app);
registerWelcomeRoutes(app);
registerStandbyCollaboratorRoutes(app);
registerOnboardingFunnelRoutes(app);
registerIndexRoutesHumanProfile(app);
registerAuthSessionRoutes(app);
registerIndexRoutesHumanAvatar(app);
registerFaceRoutes(app);
registerAccountDeletionRoutes(app);

export default {
  // An invocation's live deliveries share one subrequest budget (runtime-principal-delivery.ts).
  fetch: (request: Request, env: Env, executionCtx: ExecutionContext) => runAsDeliveryInvocation(async () => {
    setErrorReportingRelease(env.XMATRIX_SENTRY_RELEASE);
    countAuthMetricsIn(env.DIAGNOSTICS_AE);
    try {
      return await (redirectInsecureRequest(request) ?? app.fetch(request, env, executionCtx));
    } finally {
      executionCtx.waitUntil(sendErrorReports());
    }
  }),
  scheduled: (event: ScheduledController, env: Env, executionCtx: ExecutionContext) => runAsDeliveryInvocation(async () => {
    setErrorReportingRelease(env.XMATRIX_SENTRY_RELEASE);
    if (event.cron === "*/5 * * * *") {
      executionCtx.waitUntil(drainAppleCommerce(env).catch(error => scheduledTaskFailed("Apple commerce recovery",error)).finally(sendErrorReports));
      return;
    }
    // The passes run beside PostgreSQL, in the Runtime cell (scheduled-minute.ts).
    executionCtx.waitUntil(runMinutePassesBesidePostgres(env, event.scheduledTime)
      .catch(error => scheduledTaskFailed("Scheduled minute", error)).finally(sendErrorReports));
  }),
  queue: (batch: MessageBatch<unknown>) => ackRetiredExportQueue(batch),
} satisfies ExportedHandler<Env>;
