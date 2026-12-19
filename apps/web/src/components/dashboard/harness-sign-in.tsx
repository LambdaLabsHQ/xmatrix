"use client";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Loader2, LogIn, LogOut } from "lucide-react";
import {
  MACHINE_HARNESS_CHECK_CAPABILITY, MACHINE_HARNESS_LOGIN_ACCOUNT_CAPABILITY, MACHINE_HARNESS_LOGIN_CAPABILITY,
  MACHINE_HARNESS_LOGIN_START_CANCEL_CAPABILITY, MACHINE_HARNESS_LOGOUT_CAPABILITY,
  agentPresetById, harnessTooOld, parseHarnessInventory,
  type AgentRegistrationSummary, type HarnessAction, type HarnessActionStatus,
} from "@xmatrix/protocol";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { noticeClass } from "@/components/ui/status-tone";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";

import type { OnboardingCopy } from "@/lib/onboarding-copy";
import { AgentTurnOffButton, AgentTurnedOff, useAgentTurnOff } from "./agent-turn-off";
import { queueHarnessAction, readHarnessAction, refreshHarnessInventory } from "./machine-harness-api";
import { ToolDetailSection } from "./tool-split";
import { fetchMachineDaemons } from "./workspace-admin-views";
import { UserFacingProblem, userErrorMessage } from "@/lib/user-facing-error";

type Step = "start" | "finish" | "cancel" | "logout";
type Operation = { controlId: string; step: Step; startedAt: number };
type Run = { start?: Operation; finish?: Operation; cancel?: Operation; logout?: Operation };

const SETTLED = (status?: HarnessActionStatus["status"]) => Boolean(status && !["queued", "running"].includes(status));
const OBSERVATION_TIMEOUT = 20 * 60_000;
const LOGIN_STATE_LABEL = { signed_in: "Signed in", signed_out: "Not signed in", unknown: "Could not check" } as const;

/** Pure derivation of the sign-in UI from the queued operations and their Hub action statuses. */
export function deriveHarnessSignIn(
  run: Run,
  startData: HarnessActionStatus | undefined,
  finishData: HarnessActionStatus | undefined,
  cancelData: HarnessActionStatus | undefined,
  queueError: unknown,
  logoutData?: HarnessActionStatus,
  queueStep?: Step,
) {
  const doneStart = run.start && SETTLED(startData?.status) ? startData : undefined;
  const doneFinish = run.finish && SETTLED(finishData?.status) ? finishData : undefined;
  const doneCancel = run.cancel && SETTLED(cancelData?.status) ? cancelData : undefined;
  const doneLogout = run.logout && SETTLED(logoutData?.status) ? logoutData : undefined;
  const activeOp = doneCancel ? null
    : run.cancel ? run.cancel
    : run.logout && !doneLogout ? run.logout
    : run.finish && !doneFinish ? run.finish
    : run.start && !doneStart ? run.start
    : null;
  const startLogin = doneStart?.result?.login;
  const finishLogin = doneFinish?.result?.login;
  const startPrompt = doneStart?.status === "succeeded" && startLogin?.state === "awaiting_user" ? startLogin : null;
  const prompt = doneCancel || run.logout ? null : doneFinish ? (finishLogin?.state === "awaiting_user" ? finishLogin : null) : startPrompt;
  const signedIn = Boolean(!doneCancel && !run.logout && doneFinish?.status === "succeeded" && finishLogin?.state === "signed_in");
  const terminalControlId = doneCancel?.controlId
    ?? doneLogout?.controlId
    ?? (doneFinish && finishLogin?.state !== "awaiting_user" ? doneFinish.controlId : null)
    ?? (doneStart && !startPrompt ? doneStart.controlId : null);
  const queueNotice: { text: string; error: boolean; outputTail?: string } | null = queueError
    ? { text: userErrorMessage(queueError, queueStep === "logout" ? "Couldn't request the sign-out" : "Couldn't request the sign-in") ?? "", error: true } : null;
  const notice: { text: string; error: boolean; outputTail?: string } | null = queueNotice ?? (doneCancel ? null
    : doneLogout ? (doneLogout.status === "succeeded"
      ? (doneLogout.result?.item?.login === "signed_in"
        ? { text: "Sign-out finished, but it still reports signed in. An environment variable or external token may still be active on the machine.", error: true, outputTail: doneLogout.result?.outputTail }
        : { text: "Signed out.", error: false })
      : { text: doneLogout.error ?? "The sign-out did not finish.", error: true, outputTail: doneLogout.result?.outputTail })
    : doneFinish ? (finishLogin?.state === "awaiting_user"
      ? { text: doneFinish.error ?? "The code was not accepted. Paste it again.", error: true }
      : signedIn ? { text: "Signed in.", error: false }
      : finishLogin?.state === "cancelled" ? null
      : { text: doneFinish.error ?? "The sign-in did not finish.", error: true, outputTail: doneFinish.result?.outputTail })
    : doneStart && !startPrompt
      ? { text: doneStart.error ?? "The harness did not start its sign-in.", error: true, outputTail: doneStart.result?.outputTail }
    : null);
  return { activeOp, prompt, notice, terminalControlId, signedIn };
}

function useHarnessActionStatus(userId: string, token: string, op: Operation | undefined, expired: boolean) {
  return useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId }, "harness-actions", [op?.controlId ?? null]),
    queryFn: ({ signal }) => readHarnessAction(token, op!.controlId, signal),
    enabled: Boolean(op) && !expired, retry: false,
    refetchInterval: (query) => op && Date.now() - op.startedAt < OBSERVATION_TIMEOUT && !SETTLED(query.state.data?.status) ? 2_000 : false,
    refetchIntervalInBackground: true,
  });
}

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

export function HarnessSignInSection({ registration, token, userId, bare = false, signInLabel = "Sign in", onSignedIn, onSignedOut, otherChoice }: {
  registration: HarnessSignInTarget; token: string; userId: string;
  /** Called once a sign-in started here finishes signed in. */
  onSignedIn?: () => void;
  /** Called once a sign-out started here finishes signed out. */
  onSignedOut?: () => void;
  /** Only the sign-in itself, under a sentence the caller already wrote. */
  bare?: boolean;
  /** The button's word in the caller's language. */
  signInLabel?: string;
  /** What its owner may do instead of signing in, beside the button until a sign-in starts. */
  otherChoice?: ReactNode;
}) {
  const queryClient = useQueryClient();
  const daemonKey = useMemo(() => xmatrixQueryKeys.domain({ userId }, "machine-daemons", []), [userId]);
  const daemons = useQuery({ queryKey: daemonKey, queryFn: ({ signal }) => fetchMachineDaemons(token, signal),
    staleTime: 15_000, refetchInterval: 15_000, refetchIntervalInBackground: false });
  const view = harnessSignInView({ registration, userId, daemons: daemons.data });
  const [run, setRun] = useState<Run>({});
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [signOutArmed, setSignOutArmed] = useState(false);

  // Determine whether the current operation has expired before polling; refreshed by timer below.
  const [waitState, setWaitState] = useState<"normal" | "slow" | "expired">("normal");
  const startStatus = useHarnessActionStatus(userId, token, run.start, Boolean(run.cancel) || (waitState === "expired" && !run.finish));
  const finishStatus = useHarnessActionStatus(userId, token, run.finish, Boolean(run.cancel) || waitState === "expired");
  const cancelStatus = useHarnessActionStatus(userId, token, run.cancel, waitState === "expired");
  const logoutStatus = useHarnessActionStatus(userId, token, run.logout, waitState === "expired");

  const queue = useMutation({
    mutationFn: async (input: { step: Step; code?: string; account?: boolean }) => {
      const daemon = view.daemon;
      if (!daemon?.machineId) throw new UserFacingProblem("This machine is offline.", true);
      const action: HarnessAction = input.step === "start" && input.account ? "login_start_account"
        : input.step === "logout" ? "logout" : `login_${input.step}`;
      const result = await queueHarnessAction(token, daemon.machineId, daemon.hostId, registration.key.harness,
        action, AbortSignal.timeout(30_000), input.code);
      return { ...input, controlId: result.controlId };
    },
    onSuccess: ({ step, controlId }) => {
      const next: Operation = { controlId, step, startedAt: Date.now() };
      if (step === "start") setRun({ start: next });
      else if (step === "logout") { setRun({ logout: next }); setCode(""); }
      else if (step === "finish") { setRun((cur) => ({ ...cur, finish: next, cancel: undefined })); setCode(""); }
      else { setRun((cur) => ({ ...cur, cancel: next })); setCode(""); }
    },
  });

  const { activeOp: operation, prompt, notice, terminalControlId, signedIn } = deriveHarnessSignIn(
    run, startStatus.data, finishStatus.data, cancelStatus.data, queue.error, logoutStatus.data, queue.variables?.step,
  );
  const status = operation === run.cancel ? cancelStatus
    : operation === run.logout ? logoutStatus
    : operation === run.finish ? finishStatus
    : startStatus;

  useEffect(() => {
    setWaitState("normal");
    if (!operation) return;
    const slow = setTimeout(() => setWaitState("slow"), Math.max(0, operation.startedAt + 60_000 - Date.now()));
    const expired = setTimeout(() => setWaitState("expired"),
      Math.max(0, operation.startedAt + OBSERVATION_TIMEOUT - Date.now()));
    return () => { clearTimeout(slow); clearTimeout(expired); };
  }, [operation]);

  const settledRefs = useRef({ autoFinished: null as string | null, reported: null as string | null, onSignedIn, onSignedOut });
  settledRefs.current.onSignedIn = onSignedIn;
  settledRefs.current.onSignedOut = onSignedOut;
  const deviceStartId = prompt?.flow === "device_code" && !run.finish && !run.cancel ? run.start?.controlId ?? null : null;
  const signedOut = Boolean(run.logout && logoutStatus.data?.status === "succeeded" && logoutStatus.data.result?.item?.login !== "signed_in");
  useEffect(() => {
    if (deviceStartId && settledRefs.current.autoFinished !== deviceStartId) {
      settledRefs.current.autoFinished = deviceStartId;
      queue.mutate({ step: "finish" });
    }
    if (terminalControlId && settledRefs.current.reported !== terminalControlId) {
      settledRefs.current.reported = terminalControlId;
      if (signedIn) settledRefs.current.onSignedIn?.();
      if (signedOut) settledRefs.current.onSignedOut?.();
      void queryClient.invalidateQueries({ queryKey: daemonKey });
      void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain({ userId }, "agent-registration-catalog") });
    }
  }, [deviceStartId, terminalControlId, signedIn, signedOut, queryClient, daemonKey, userId, queue]);

  if (!view.visible || (bare && !view.canSignIn)) return null;
  const busy = queue.isPending || Boolean(operation);
  const isLogoutOp = (queue.isPending && queue.variables?.step === "logout") || operation?.step === "logout";
  const opKind = isLogoutOp ? "sign-out" : "sign-in";
  const starting = busy && !isLogoutOp && !prompt && !status.isError && waitState === "normal";
  const signingOut = busy && isLogoutOp && !status.isError && waitState === "normal";
  const waitingForDevice = Boolean(prompt && prompt.flow === "device_code");
  const showSignOut = !bare && view.canSignOut && view.state !== "signed_out";

  const body = (
      <div className="space-y-3 text-sm" data-testid="harness-sign-in">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!bare && <p>
            {view.state ? LOGIN_STATE_LABEL[view.state] : view.account ? "Signed in" : "Not checked yet"}
            {view.account && <span className="font-medium text-foreground" data-testid="harness-sign-in-account"> · {view.account}</span>}
            <span className="text-muted-foreground"> · {view.account ? `on ${registration.machineName}` : `its own account on ${registration.machineName}`}</span>
          </p>}
          {view.canSignIn && !prompt && <div className="flex flex-wrap items-center gap-2">
            {view.signInOptions.map(({ account, label }) => {
              const selected = Boolean(queue.variables?.account) === account;
              return <Button key={label ?? "default"} size="sm" variant="outline"
                disabled={busy || Boolean(view.blocker || (account && view.accountBlocker))}
                onClick={() => { setSignOutArmed(false); queue.mutate({ step: "start", account }); }}>
                {selected && starting ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : <LogIn />}
                {selected && starting ? "Starting sign-in…" : selected && operation && !isLogoutOp ? "Sign-in pending"
                  : label ? `Sign in with ${label}` : view.state === "signed_in" ? "Sign in again" : signInLabel}
              </Button>;
            })}
            {showSignOut && <Button size="sm" variant={signOutArmed ? "destructive" : "ghost"}
              disabled={busy || Boolean(view.signOutBlocker)}
              title={view.signOutBlocker}
              onBlur={() => setSignOutArmed(false)}
              onClick={() => {
                if (!signOutArmed) { setSignOutArmed(true); return; }
                setSignOutArmed(false);
                queue.mutate({ step: "logout" });
              }}>
              {signingOut ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : <LogOut />}
              {signingOut ? "Signing out…" : operation && isLogoutOp ? "Sign-out pending" : signOutArmed ? "Confirm sign out" : "Sign out"}
            </Button>}
            {!busy && otherChoice}
          </div>}
        </div>
        {signOutArmed && <p className="text-xs text-muted-foreground">
          Clears {view.program}&apos;s stored sign-in on {registration.machineName}. Running work may stop until it signs in again.
        </p>}
        {operation && !prompt && !isLogoutOp && view.canCancelStart && <Button size="sm" variant="ghost"
          disabled={queue.isPending || operation.step === "cancel"}
          onClick={() => queue.mutate({ step: "cancel" })}>Cancel sign-in</Button>}
        {operation && !prompt && !isLogoutOp && !view.canCancelStart && <p className="text-xs text-muted-foreground">
          Update this machine&apos;s xMatrix daemon to cancel before its sign-in link arrives.
        </p>}
        {operation && waitState !== "normal" && !status.isError && <p role="status" className="text-xs text-muted-foreground">
          {waitState === "expired"
            ? `Stopped checking after 20 minutes. The ${opKind} may still be running on the machine.${isLogoutOp ? "" : " Resolve this sign-in before starting again."}`
            : status.data?.status === "queued"
              ? `The machine has not picked up this ${opKind} request yet.`
              : `The machine has not returned a ${opKind} result yet.`}
        </p>}
        {view.blocker && <p className="text-xs text-muted-foreground">{view.blocker}</p>}
        {!view.blocker && view.accountBlocker && !prompt && <p className="text-xs text-muted-foreground">{view.accountBlocker}</p>}
        {showSignOut && !view.blocker && view.signOutBlocker && <p className="text-xs text-muted-foreground">{view.signOutBlocker}</p>}
        {prompt?.verificationUri && (
          <div className="space-y-2">
            <p>
              Open this link{prompt.userCode ? " and enter the code" : ""}
              {prompt.flow === "url_paste_code" ? ", then paste below the code the page shows, or the full address your browser ends on." : "."}
            </p>
            <a href={prompt.verificationUri} target="_blank" rel="noopener noreferrer"
              className="inline-flex max-w-full items-center gap-1 break-all font-semibold underline">
              <ExternalLink className="size-3.5 shrink-0" />{prompt.verificationUri}
            </a>
            {prompt.userCode && (
              <div className="flex items-center gap-2">
                <code className="rounded bg-muted px-2 py-1 text-base font-semibold tracking-widest" data-testid="harness-sign-in-code">
                  {prompt.userCode}
                </code>
                <Button size="sm" variant="ghost" aria-label="Copy code" onClick={() => {
                  void navigator.clipboard?.writeText(prompt.userCode!).then(() => setCopied(true));
                }}>
                  <Copy />{copied ? "Copied" : "Copy"}
                </Button>
              </div>
            )}
            {prompt.flow === "url_paste_code" && (
              <form className="flex gap-2" onSubmit={(event) => {
                event.preventDefault();
                if (code.trim()) queue.mutate({ step: "finish", code: code.trim() });
              }}>
                <Input value={code} onChange={(event) => setCode(event.target.value)} placeholder="Paste the code"
                  aria-label="Sign-in code" autoComplete="off" spellCheck={false} disabled={busy} />
                <Button size="sm" type="submit" disabled={busy || !code.trim()}>
                  {busy ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : null}Finish
                </Button>
              </form>
            )}
            <div className="flex items-center justify-between gap-2">
              {waitingForDevice && !status.isError && waitState !== "expired" && <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <AnimatedIcon icon={Loader2} className="size-3 animate-spin" />Waiting for you to finish in the browser…
              </p>}
              <Button size="sm" variant="ghost" className="ml-auto"
                disabled={queue.isPending || operation?.step === "cancel"}
                onClick={() => queue.mutate({ step: "cancel" })}>Cancel</Button>
            </div>
          </div>
        )}
        {notice && <div role="status" className={noticeClass(notice.error ? "alert" : "settled", "rounded-lg p-3")}>
          <p>{notice.text}</p>
          {notice.error && notice.outputTail && notice.outputTail.trim() !== notice.text && (
            <details className="mt-2 text-xs text-muted-foreground">
              <summary className="cursor-pointer select-none">Command output</summary>
              <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-all font-mono">{notice.outputTail}</pre>
            </details>
          )}
        </div>}
        {status.isError && operation && <div className="space-y-2">
          <p role="status" className="text-xs text-destructive">Status could not be checked. The {opKind} may still be running on the machine.</p>
          {waitState !== "expired" && <Button size="sm" variant="outline" disabled={status.isFetching}
            onClick={() => { void status.refetch(); }}>Check status again</Button>}
        </div>}
      </div>
  );
  return bare ? body : <ToolDetailSection title="Sign-in">{body}</ToolDetailSection>;
}

/** The owner's Machine daemons, shared with the sign-in's own reading. */
export function useOwnerDaemons(token: string, userId: string) {
  return useQuery({ queryKey: xmatrixQueryKeys.domain({ userId }, "machine-daemons", []),
    queryFn: ({ signal }) => fetchMachineDaemons(token, signal), staleTime: 15_000 });
}

/** Checks this one harness on demand (falling back to a full refresh only on
 * older daemons that predate `machine_harness_check_v1`) and answers whether
 * it can take work now. */
async function checkHarnessAgain(
  token: string,
  daemon: { machineId?: string; hostId?: string; metadata?: Record<string, unknown> },
  harness: string,
) {
  if (!daemon.machineId) throw new UserFacingProblem("This machine is offline.", true);
  const capabilities = daemon.metadata?.capabilities;
  const canCheckOne = Array.isArray(capabilities) && capabilities.includes(MACHINE_HARNESS_CHECK_CAPABILITY);
  const { controlId } = canCheckOne
    ? await queueHarnessAction(token, daemon.machineId, daemon.hostId, harness, "check", AbortSignal.timeout(30_000))
    : await refreshHarnessInventory(token, daemon.machineId, daemon.hostId, AbortSignal.timeout(30_000));
  for (const started = Date.now(); Date.now() - started < 2 * 60_000;) {
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    const status = await readHarnessAction(token, controlId);
    if (!SETTLED(status.status)) continue;
    if (status.status !== "succeeded") return "unknown";
    const item = status.result?.item ?? status.result?.inventory?.items.find((entry) => entry.id === harness);
    return item?.login ?? "unknown";
  }
  return "unknown";
}

/** What an owner reads about an agent whose program cannot take work on its
 * machine, and what to do: sign it in from here, or, for a program set up
 * only on its machine, its own words and a check after setting it up. With
 * `agent`, the owner may instead turn that Agent off (agent-turn-off.tsx),
 * and one already off says so and nothing else. */
export function HarnessSignedOutBody({ registration, token, userId, copy, program, machine, onSignedIn, agent, compact = false }: {
  registration: HarnessSignInTarget; token: string; userId: string; copy: OnboardingCopy;
  program: string; machine: string; onSignedIn?: () => void;
  /** The viewer's own Agent for this program in this Space, where its switch is not already beside this. */
  agent?: AgentRegistrationSummary;
  /** Compact inline controls without repeating the full prose sentence (used inside lists). */
  compact?: boolean;
}) {
  const queryClient = useQueryClient();
  const turn = useAgentTurnOff(agent, token, userId);
  // Once it takes work from here, there is no second choice left to make.
  const [takesWork, setTakesWork] = useState(false);
  const signedIn = () => { setTakesWork(true); onSignedIn?.(); };
  const view = harnessSignInView({ registration, userId, daemons: useOwnerDaemons(token, userId).data });
  const check = useMutation({
    mutationFn: () => checkHarnessAgain(token, view.daemon ?? {}, registration.key.harness),
    onSuccess: (login) => {
      void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain({ userId }, "machine-daemons", []) });
      if (login === "signed_in") signedIn();
    },
  });
  if (agent && turn.off) return <AgentTurnedOff agent={agent} copy={copy} program={program} machine={machine} />;
  const mayTurnOff = turn.offered && !takesWork;
  const turnOff = mayTurnOff ? <AgentTurnOffButton turn={turn} copy={copy} program={program} machine={machine} compact={compact} /> : null;
  const turnOffFailed = turn.error && <p role="status" className="mt-2 text-[13px] text-destructive">{turn.error}</p>;
  if (!view.setUpThere) {
    return <>
      {!compact && <p>{copy.signedOut(program, machine)}</p>}
      <div className={compact ? undefined : "mt-2"}><HarnessSignInSection registration={registration} token={token} userId={userId} bare
        signInLabel={copy.signIn} onSignedIn={signedIn} otherChoice={turnOff} /></div>
      {turnOffFailed}
    </>;
  }
  const command = agentPresetById(registration.key.harness)?.runtime ?? registration.key.harness;
  return <>
    {!compact && <p>{copy.cannotTakeWork(program, machine)}</p>}
    {view.detail && <p className={compact ? "text-[12px] text-muted-foreground" : "mt-1 text-muted-foreground"}>{copy.itSays} <q>{view.detail}</q></p>}
    <p className={compact ? "mt-1 text-[12px] text-muted-foreground" : "mt-1"}>{copy.setUpThere(command)}</p>
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" disabled={check.isPending || !view.daemon} onClick={() => check.mutate()}>
        {check.isPending ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : null}{copy.checkAgain}
      </Button>
      {turnOff}
      {check.data && check.data !== "signed_in" && <p role="status" className="text-[13px] text-muted-foreground">
        {check.data === "signed_out" ? copy.stillCannot : copy.unknownLoginBadge}
      </p>}
      {check.isError && <p role="status" className="text-[13px] text-destructive">
        {userErrorMessage(check.error, "Couldn't send that to the machine")}</p>}
    </div>
    {turnOffFailed}
  </>;
}

/** The Agents page's place for a program set up only on its machine that
 * cannot take work: nothing when it can, or when xMatrix can sign it in. */
export function HarnessSetUpSection({ registration, token, userId, copy }: {
  registration: AgentRegistrationSummary; token: string; userId: string; copy: OnboardingCopy;
}) {
  const daemons = useOwnerDaemons(token, userId);
  if (!harnessSignInView({ registration, userId, daemons: daemons.data }).setUpThere) return null;
  return <ToolDetailSection title="Set-up">
    <div className="text-sm"><HarnessSignedOutBody registration={registration} token={token} userId={userId} copy={copy}
      program={agentPresetById(registration.key.harness)?.displayName ?? registration.displayName}
      machine={registration.machineName} /></div>
  </ToolDetailSection>;
}
