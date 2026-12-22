import {
  MACHINE_HARNESS_CHECK_CAPABILITY,
  MACHINE_HARNESS_LOGIN_ACCOUNT_CAPABILITY,
  MACHINE_HARNESS_LOGIN_CAPABILITY,
  MACHINE_HARNESS_LOGIN_START_CANCEL_CAPABILITY,
  MACHINE_HARNESS_LOGOUT_CAPABILITY,
  agentPresetById,
  harnessTooOld,
  parseHarnessInventory,
  type AgentRegistrationSummary,
} from "@xmatrix/protocol";

export { MACHINE_HARNESS_CHECK_CAPABILITY };

/** Which program on whose Machine a sign-in is for: an Agent registration, or
 * just the owner's Machine, since a harness signs in on its Machine, not in a Space. */
export type HarnessSignInTarget = Pick<AgentRegistrationSummary, "machineName"> & {
  key: Pick<AgentRegistrationSummary["key"], "ownerUserId" | "machineId" | "harness">;
};

/** What the owner sees of a harness's own sign-in on one Machine, and the
 * steps that sign it in from here: the daemon runs the harness's official
 * sign-in, this shows its link and code, and hands back a pasted code. */
export function harnessSignInView(input: {
  registration: HarnessSignInTarget; userId?: string;
  daemons?: readonly { userId: string; machineId?: string; hostId?: string; status: string; metadata: Record<string, unknown> }[];
}) {
  const { registration, userId } = input;
  const preset = agentPresetById(registration.key.harness);
  const login = preset?.management?.login;
  const accountLogin = preset?.management?.accountLogin;
  const owner = Boolean(userId && registration.key.ownerUserId === userId);
  const daemon = input.daemons?.find((item) => item.machineId === registration.key.machineId && item.status === "online");
  const capabilities = daemon?.metadata.capabilities;
  const capable = Array.isArray(capabilities) && capabilities.includes(MACHINE_HARNESS_LOGIN_CAPABILITY);
  const logoutCapable = Array.isArray(capabilities) && capabilities.includes(MACHINE_HARNESS_LOGOUT_CAPABILITY);
  const item = parseHarnessInventory(daemon?.metadata.harnesses)?.items.find((entry) => entry.id === registration.key.harness);
  const accountVersion = harnessTooOld(accountLogin, item?.version);
  const accountBlocker = !accountLogin || !capable ? undefined
    : !capabilities.includes(MACHINE_HARNESS_LOGIN_ACCOUNT_CAPABILITY)
      ? `Update this machine's xMatrix daemon to connect your ${preset?.displayName} account.`
      : accountVersion ? `Update ${accountVersion.program} to ${accountVersion.minimumVersion} or later to connect your account.`
        : undefined;
  const account = item?.installed && item.login !== "signed_out" ? item.loginAccount : undefined;
  return {
    visible: owner && (Boolean(login) || Boolean(account)),
    canSignIn: Boolean(login),
    accountBlocker,
    signInOptions: accountLogin ? [
      { account: true, label: preset?.displayName },
      { account: false, label: login?.label },
    ] : [{ account: false, label: undefined }],
    canSignOut: owner && Boolean(login?.logout),
    canCancelStart: Array.isArray(capabilities) && capabilities.includes(MACHINE_HARNESS_LOGIN_START_CANCEL_CAPABILITY),
    program: preset?.displayName ?? registration.key.harness,
    flow: login?.flow,
    state: item?.login,
    account,
    /** Its own words, when started like a launch, for why it cannot take work. */
    detail: item?.login === "signed_out" ? item.loginDetail : undefined,
    /** Signed out with no sign-in xMatrix can run: it is set up on its machine. */
    setUpThere: owner && !login && item?.login === "signed_out",
    installed: item?.installed,
    daemon,
    blocker: !daemon ? "Connect this machine to sign in from here."
      : !capable ? "Update this machine's xMatrix daemon to sign in from here."
        : item && !item.installed ? "Install it on the machine first." : undefined,
    signOutBlocker: !daemon ? "Connect this machine to sign out from here."
      : !logoutCapable ? "Update this machine's xMatrix daemon to sign out from here."
        : item && !item.installed ? "Install it on the machine first." : undefined,
  };
}

/** The person's own enabled agents whose harness their machine reports as
 * signed out: nothing sent to one gets an answer until it is signed in. */
export function signedOutRegistrations(registrations: readonly AgentRegistrationSummary[], userId: string | undefined,
  daemons: Parameters<typeof harnessSignInView>[0]["daemons"]): AgentRegistrationSummary[] {
  return registrations.filter((registration) => registration.state === "enabled" &&
    harnessSignInView({ registration, userId, daemons }).state === "signed_out");
}

/** The person's own enabled agents whose online machine explicitly reports the
 * program as not installed: nothing sent to one gets an answer until it is
 * installed there. */
export function uninstalledRegistrations(registrations: readonly AgentRegistrationSummary[], userId: string | undefined,
  daemons: Parameters<typeof harnessSignInView>[0]["daemons"]): Map<AgentRegistrationSummary, "unsupported" | "missing"> {
  const result = new Map<AgentRegistrationSummary, "unsupported" | "missing">();
  if (!userId || !daemons?.length) return result;
  for (const registration of registrations) {
    if (registration.state !== "enabled" || registration.key.ownerUserId !== userId) continue;
    const daemon = daemons.find((item) => item.userId === userId
      && item.machineId === registration.key.machineId && item.status === "online");
    const item = parseHarnessInventory(daemon?.metadata.harnesses)?.items
      .find((entry) => entry.id === registration.key.harness);
    if (item && !item.installed) {
      result.set(registration, item.probeStatus === "unsupported" ? "unsupported" : "missing");
    }
  }
  return result;
}
