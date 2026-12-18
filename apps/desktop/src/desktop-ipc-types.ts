import type { DesktopWorkspaceCandidateFields, DesktopAgentPresetDiscoveryShape } from "@xmatrix/protocol";
export type { DesktopUpdateState, DesktopUpdateStatus, DesktopDaemonFailure, DesktopDaemonFailureStage, DesktopDaemonPhase, DesktopDaemonState, DesktopDaemonStatus, DesktopSetupStatus, DesktopAgentPresetInput, DesktopLauncherProbeAttempt } from "@xmatrix/protocol";
/**
 * Shapes the main process and the preload bridge both carry across IPC; the
 * renderer sees them through `window.xmatrixDesktop`.
 */

export type DesktopWorkspaceCandidate = DesktopWorkspaceCandidateFields & { hostname: string };

export type DesktopAgentPresetDiscovery = DesktopAgentPresetDiscoveryShape<DesktopWorkspaceCandidate>;
