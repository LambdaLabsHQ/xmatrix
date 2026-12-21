import {
  device_approve_gate_status,
  device_waiting_request_status,
  page_github_file_read_gate,
  page_publish_gate_status,
  page_section_edit_gate,
  personal_space_create_decision,
  platform_admin_access_allowed,
  read_through_sequence_valid,
  run_attribution_identity_matches,
  setup_intent_attach_status,
  setup_intent_phase_code,
  space_agent_run_channel_create_allowed,
  space_agent_run_channel_move_allowed,
  space_governance_participation_decision,
  space_member_creation_decision,
  workspace_launch_target_allowed,
} from "#mbt";
import { i64, nat } from "./primitives.js";

// --- 29. Space governance participation & Agent Run Space boundary policy (Z3-proved) ---

const GOVERNANCE_PARTICIPATION_DECISIONS = [
  "keep_existing_role",
  "grant_participant",
  "deny_space_not_open",
  "deny_github_required",
] as const;

export type GovernanceParticipationDecision = (typeof GOVERNANCE_PARTICIPATION_DECISIONS)[number];

const SPACE_ROLE_CODES: Record<string, number> = {
  participant: 1,
  member: 2,
  admin: 3,
  owner: 4,
};

export function spaceGovernanceParticipationDecision(i: {
  readonly existingRole: string | null | undefined;
  readonly openParticipation: boolean;
  readonly hasGitHub: boolean;
}): GovernanceParticipationDecision {
  const roleCode = i.existingRole ? (SPACE_ROLE_CODES[i.existingRole] ?? 1) : 0;
  const code = space_governance_participation_decision(roleCode, i.openParticipation, i.hasGitHub);
  return GOVERNANCE_PARTICIPATION_DECISIONS[code] ?? "deny_space_not_open";
}

export function spaceAgentRunChannelCreateAllowed(i: {
  readonly requestedSpaceId: string;
  readonly runSpaceId: string;
}): boolean {
  const requested = i.requestedSpaceId.trim();
  return space_agent_run_channel_create_allowed(requested.length > 0, requested === i.runSpaceId);
}

export function spaceAgentRunChannelMoveAllowed(i: {
  readonly isAgentRun: boolean;
  readonly hasSpacePatch: boolean;
}): boolean {
  return space_agent_run_channel_move_allowed(i.isAgentRun, i.hasSpacePatch);
}

// --- 31. Hub access, member creation, personal Space, run attribution & readThrough validation ---

const SPACE_MEMBER_CREATION_DECISIONS = [
  "allow",
  "deny_owner_required",
  "deny_creation_restricted",
] as const;

const PERSONAL_SPACE_CREATE_DECISIONS = [
  "deny_agent",
  "noop_has_space",
  "create_personal",
] as const;

export function platformAdminAccessAllowed(i: {
  readonly isAgentRun: boolean;
  readonly emailInAllowlist: boolean;
  readonly hasPinnedSpace: boolean;
  readonly isPinnedSpaceMember: boolean;
}): boolean {
  return platform_admin_access_allowed(
    i.isAgentRun,
    i.emailInAllowlist,
    i.hasPinnedSpace,
    i.isPinnedSpaceMember,
  );
}

export function spaceMemberCreationDecision(i: {
  readonly isMachineOwner: boolean;
  readonly role: string | null | undefined;
  readonly byAgent: boolean;
  readonly policyAdminsOnly: boolean;
}): (typeof SPACE_MEMBER_CREATION_DECISIONS)[number] {
  const roleCode = i.role ? (SPACE_ROLE_CODES[i.role] ?? 1) : 0;
  const code = space_member_creation_decision(
    i.isMachineOwner,
    roleCode,
    i.byAgent,
    i.policyAdminsOnly,
  );
  return SPACE_MEMBER_CREATION_DECISIONS[code] ?? "deny_creation_restricted";
}

export function personalSpaceCreateDecision(i: {
  readonly isAgentRun: boolean;
  readonly existingSpaceCount: number;
}): (typeof PERSONAL_SPACE_CREATE_DECISIONS)[number] {
  const code = personal_space_create_decision(i.isAgentRun, nat(i.existingSpaceCount));
  return PERSONAL_SPACE_CREATE_DECISIONS[code] ?? "deny_agent";
}

export function runAttributionIdentityMatches(i: {
  readonly hasPrincipal: boolean;
  readonly agentMatch: boolean;
  readonly runMatch: boolean;
  readonly execKeyMatch: boolean;
  readonly instanceMatch: boolean;
}): boolean {
  return run_attribution_identity_matches(
    i.hasPrincipal,
    i.agentMatch,
    i.runMatch,
    i.execKeyMatch,
    i.instanceMatch,
  );
}

export function readThroughSequenceValid(value: unknown): boolean {
  if (value === undefined) return read_through_sequence_valid(false, false, i64(0));
  const isSafe = typeof value === "number" && Number.isSafeInteger(value);
  return read_through_sequence_valid(true, isSafe, isSafe ? i64(value) : i64(-1));
}

// --- 32. Device login, setup intent, page publication & workspace target policies ---

const SETUP_INTENT_PHASES = [
  "waiting",
  "approval",
  "connecting",
  "connected",
] as const;

export function deviceWaitingRequestStatus(i: {
  readonly exists: boolean;
  readonly expired: boolean;
  readonly codeMatches: boolean;
  readonly isPending: boolean;
}): 200 | 404 | 409 {
  const status = device_waiting_request_status(i.exists, i.expired, i.codeMatches, i.isPending);
  return status === 200 || status === 409 ? status : 404;
}

export function deviceApproveGateStatus(i: {
  readonly exists: boolean;
  readonly expired: boolean;
  readonly codeMatches: boolean;
  readonly ownerMatches: boolean;
  readonly otherUserApproved: boolean;
}): 200 | 403 | 404 | 409 | 410 {
  const status = device_approve_gate_status(
    i.exists,
    i.expired,
    i.codeMatches,
    i.ownerMatches,
    i.otherUserApproved,
  );
  return status === 200 || status === 403 || status === 409 || status === 410 ? status : 404;
}

export function setupIntentAttachStatus(i: {
  readonly intentExists: boolean;
  readonly hasPendingTerminal: boolean;
}): 200 | 404 | 409 {
  const status = setup_intent_attach_status(i.intentExists, i.hasPendingTerminal);
  return status === 200 || status === 409 ? status : 404;
}

export function setupIntentPhase(i: {
  readonly hasMachine: boolean;
  readonly daemonFound: boolean;
  readonly hasTerminal: boolean;
  readonly terminalApproved: boolean;
}): (typeof SETUP_INTENT_PHASES)[number] {
  const code = setup_intent_phase_code(
    i.hasMachine,
    i.daemonFound,
    i.hasTerminal,
    i.terminalApproved,
  );
  return SETUP_INTENT_PHASES[code] ?? "waiting";
}

export function pagePublishGateStatus(i: {
  readonly isAdminOrOwner: boolean;
  readonly pageExists: boolean;
  readonly requestedPublish: boolean;
  readonly openToEveryMember: boolean;
}): 200 | 403 | 404 | 409 {
  const status = page_publish_gate_status(
    i.isAdminOrOwner,
    i.pageExists,
    i.requestedPublish,
    i.openToEveryMember,
  );
  return status === 200 || status === 403 || status === 409 ? status : 404;
}

export function workspaceLaunchTargetAllowed(isXmatrixOwnedDir: boolean): boolean {
  return workspace_launch_target_allowed(isXmatrixOwnedDir);
}

const PAGE_SECTION_EDIT_GATES = ["allow", "deny_heading_required", "deny_section_not_found"] as const;
const PAGE_GITHUB_FILE_READ_GATES = [
  "allow",
  "deny_invalid_ref",
  "deny_not_referenced",
  "deny_connection_required",
] as const;

export function pageSectionEditGate(i: {
  readonly hasSectionId: boolean;
  readonly hasHeadingLine: boolean;
  readonly sectionFound: boolean;
}): (typeof PAGE_SECTION_EDIT_GATES)[number] {
  const code = page_section_edit_gate(i.hasSectionId, i.hasHeadingLine, i.sectionFound);
  return PAGE_SECTION_EDIT_GATES[code] ?? "deny_section_not_found";
}

export function pageGitHubFileReadGate(i: {
  readonly hasValidRef: boolean;
  readonly isReferenced: boolean;
  readonly hasConfiguredConnection: boolean;
}): (typeof PAGE_GITHUB_FILE_READ_GATES)[number] {
  const code = page_github_file_read_gate(i.hasValidRef, i.isReferenced, i.hasConfiguredConnection);
  return PAGE_GITHUB_FILE_READ_GATES[code] ?? "deny_invalid_ref";
}
