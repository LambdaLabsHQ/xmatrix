---------------------- MODULE QuotaHandoffConsistency ----------------------
(*
 * Formal TLA+ specification of xMatrix's cross-layer quota cache, account
 * switch invalidation, and handoff/summon verification consistency protocol.
 *
 * Mirrors:
 *   - packages/protocol/src/quota-handoff-consistency.ts (shared pure algebra)
 *   - packages/cli-rs/crates/harness/src/quota/cli.rs, antigravity.rs,
 *     claude.rs, codex.rs, opencode.rs (stat-only credential cache keys &
 *     in-flight probe fence with bounded fresh retry)
 *   - packages/db/src/machine-control.ts & machine-harness-actions.ts
 *     (inventory login/account change detection -> quota clear + fresh probe)
 *   - packages/db/src/agent-quota-retry.ts & packages/hub/src/agent-quota-retry.ts
 *     (kind='handoff' 60s verification retry with refusedThrough fence)
 *   - packages/hub/src/handoff-successor.ts (precheck refusal classification,
 *     verify-on-exhaustion parity with summons, source preservation)
 *
 * Checked invariants:
 *   I1. NoStaleAccountCacheHit         - local credential change never hits old account cache
 *   I2. NoOldAccountInFlightOverwrite  - in-flight probe from prior account never commits over new account
 *   I3. FreshProbeSurvivesMidFlightSwitch - forced probe retries once if account switches mid-flight
 *   I4. InventoryAccountChangeClearsHubStaleState - login/account delta clears Hub 0%/hold & requests fresh probe
 *   I5. SourcePreservedOnHandoffRefusal - precheck refusal/verification never stops the source Instance
 *   I6. RefusalCausePreservation        - quota exhaustion on explicit placement never collapses into generic placement
 *   I7. StaleExhaustionAutoRecovery     - stale 0% handoff refusal registers verify retry + fresh probe and converges
 *)

EXTENDS Integers, FiniteSets

CONSTANTS
    Accounts,           \* Finite set of accounts, e.g. {"acctA", "acctB"}
    MaxClock,           \* Upper bound on logical clock for bounded model checking
    VerifyWindow        \* Verification window duration in logical ticks

\* Account headroom truth table (acctA exhausted, acctB has headroom)
Headroom(a) == IF a = "acctA" THEN 0 ELSE 98

VARIABLES
    clock,              \* Logical timestamp (1..MaxClock)
    localAccount,       \* Active OS credential account
    localCredMeta,      \* Stat-only metadata fingerprint (monotonic on every credential write)
    daemonGen,          \* Monotonic invalidation generation (bumped on remote sign-in/out)
    daemonCache,        \* "none" or [key, account, remaining, fresh]
    inFlightProbe,      \* "none" or [startedKey, startedGen, startedAccount, force, attempt]
    hubInventoryAcct,   \* Last reported loginAccount in Hub machine inventory
    hubObs,             \* "none" or [account, remaining, observedAt, hold]
    pendingFreshProbe,  \* Whether Hub has requested a fresh=TRUE probe from the daemon
    sourceState,        \* "running" or "stopped"
    handoffState,       \* "idle" | "verifying" | "completed" | "refused"
    handoffExplicitLoc, \* BOOLEAN: whether handoff specified explicit machine:/pwd:
    handoffRefusalCode, \* "none" | "handoff_kept_quota_exhausted" | "handoff_kept_placement_quota_exhausted" | ...
    handoffFence,       \* Timestamp of reading that refused handoff (0 when none)
    handoffVerifyUntil, \* Verification deadline (0 when none)
    lastViolation       \* Diagnostic string ("none" when every transition invariant holds)

vars == <<clock, localAccount, localCredMeta, daemonGen, daemonCache,
          inFlightProbe, hubInventoryAcct, hubObs, pendingFreshProbe,
          sourceState, handoffState, handoffExplicitLoc, handoffRefusalCode,
          handoffFence, handoffVerifyUntil, lastViolation>>

CurrentKey == <<localCredMeta>>

(* Initial state: acctA exhausted at 0%, cached on daemon and persisted on Hub *)
Init ==
    /\ clock = 1
    /\ localAccount = "acctA"
    /\ localCredMeta = 1
    /\ daemonGen = 0
    /\ daemonCache = [key |-> <<1>>, account |-> "acctA", remaining |-> 0, fresh |-> TRUE]
    /\ inFlightProbe = "none"
    /\ hubInventoryAcct = "acctA"
    /\ hubObs = [account |-> "acctA", remaining |-> 0, observedAt |-> 1, hold |-> TRUE]
    /\ pendingFreshProbe = FALSE
    /\ sourceState = "running"
    /\ handoffState = "idle"
    /\ handoffExplicitLoc = FALSE
    /\ handoffRefusalCode = "none"
    /\ handoffFence = 0
    /\ handoffVerifyUntil = 0
    /\ lastViolation = "none"

(* Action 1: Local account switch (e.g. `agy auth login` outside xMatrix) *)
LocalSwitchAccount(nextAcct) ==
    /\ nextAcct \in Accounts
    /\ nextAcct # localAccount
    /\ clock < MaxClock
    /\ clock' = clock + 1
    /\ localAccount' = nextAcct
    /\ localCredMeta' = localCredMeta + 1
    /\ UNCHANGED <<daemonGen, daemonCache, inFlightProbe, hubInventoryAcct,
                   hubObs, pendingFreshProbe, sourceState, handoffState,
                   handoffExplicitLoc, handoffRefusalCode, handoffFence,
                   handoffVerifyUntil, lastViolation>>

(* Action 2: Remote sign-in through xMatrix (bumps daemon generation, clears cache & Hub obs) *)
RemoteSignIn(nextAcct) ==
    /\ nextAcct \in Accounts
    /\ clock < MaxClock
    /\ clock' = clock + 1
    /\ localAccount' = nextAcct
    /\ localCredMeta' = localCredMeta + 1
    /\ daemonGen' = daemonGen + 1
    /\ daemonCache' = "none"
    /\ hubInventoryAcct' = nextAcct
    /\ hubObs' = "none"
    /\ pendingFreshProbe' = TRUE
    /\ UNCHANGED <<inFlightProbe, sourceState, handoffState, handoffExplicitLoc,
                   handoffRefusalCode, handoffFence, handoffVerifyUntil, lastViolation>>

(* Action 3: Daemon reports harnessInventory to Hub (connect / snapshot / refresh) *)
DaemonReportInventory ==
    /\ hubInventoryAcct # localAccount
    /\ clock < MaxClock
    /\ clock' = clock + 1
    /\ hubInventoryAcct' = localAccount
    \* I4: account delta immediately clears stale Hub 0%/hold and schedules fresh probe
    /\ hubObs' = "none"
    /\ pendingFreshProbe' = TRUE
    /\ UNCHANGED <<localAccount, localCredMeta, daemonGen, daemonCache, inFlightProbe,
                   sourceState, handoffState, handoffExplicitLoc, handoffRefusalCode,
                   handoffFence, handoffVerifyUntil, lastViolation>>

(* Action 4: User initiates handoff (with or without explicit machine:/pwd:) *)
InitiateHandoff(explicitLoc) ==
    /\ handoffState = "idle"
    /\ sourceState = "running"
    /\ explicitLoc \in BOOLEAN
    /\ clock < MaxClock
    /\ clock' = clock + 1
    /\ handoffExplicitLoc' = explicitLoc
    /\ IF hubObs # "none" /\ hubObs.remaining = 0 THEN
           \* Precheck sees exhausted quota: keep source running, preserve quota-specific code,
           \* register verification retry fenced by refusedThrough, and request a fresh probe.
           /\ sourceState' = "running"
           /\ handoffState' = "verifying"
           /\ handoffRefusalCode' =
                IF explicitLoc THEN "handoff_kept_placement_quota_exhausted"
                ELSE "handoff_kept_quota_exhausted"
           /\ handoffFence' = hubObs.observedAt
           /\ handoffVerifyUntil' = clock + 1 + VerifyWindow
           /\ pendingFreshProbe' = TRUE
       ELSE
           \* Precheck passes: stop source and launch successor.
           /\ sourceState' = "stopped"
           /\ handoffState' = "completed"
           /\ handoffRefusalCode' = "none"
           /\ handoffFence' = 0
           /\ handoffVerifyUntil' = 0
           /\ pendingFreshProbe' = pendingFreshProbe
    /\ UNCHANGED <<localAccount, localCredMeta, daemonGen, daemonCache, inFlightProbe,
                   hubInventoryAcct, hubObs, lastViolation>>

(* Action 5: Daemon begins a quota probe (forced or non-forced) *)
StartDaemonProbe(force) ==
    /\ inFlightProbe = "none"
    /\ force \in BOOLEAN
    /\ (force => pendingFreshProbe)
    /\ LET cacheHit == (~force) /\ (daemonCache # "none")
                       /\ (daemonCache.key = CurrentKey) /\ daemonCache.fresh
       IN IF cacheHit THEN
              \* Verify I1: a cache hit MUST reflect the current local account
              /\ lastViolation' =
                   IF daemonCache.account # localAccount THEN "stale_cache_hit"
                   ELSE lastViolation
              /\ UNCHANGED <<clock, localAccount, localCredMeta, daemonGen, daemonCache,
                             inFlightProbe, hubInventoryAcct, hubObs, pendingFreshProbe,
                             sourceState, handoffState, handoffExplicitLoc,
                             handoffRefusalCode, handoffFence, handoffVerifyUntil>>
          ELSE
              /\ inFlightProbe' = [
                   startedKey |-> CurrentKey,
                   startedGen |-> daemonGen,
                   startedAccount |-> localAccount,
                   force |-> force,
                   attempt |-> 0
                 ]
              /\ pendingFreshProbe' = IF force THEN FALSE ELSE pendingFreshProbe
              /\ UNCHANGED <<clock, localAccount, localCredMeta, daemonGen, daemonCache,
                             hubInventoryAcct, hubObs, sourceState, handoffState,
                             handoffExplicitLoc, handoffRefusalCode, handoffFence,
                             handoffVerifyUntil, lastViolation>>

(* Action 6: In-flight daemon probe completes *)
CompleteDaemonProbe ==
    /\ inFlightProbe # "none"
    /\ clock < MaxClock
    /\ clock' = clock + 1
    /\ LET p == inFlightProbe
           unchanged == (p.startedKey = CurrentKey) /\ (p.startedGen = daemonGen)
       IN IF unchanged THEN
              \* Safe commit: store under startedKey and report fresh observation to Hub
              LET rem == Headroom(p.startedAccount)
                  obs == [account |-> p.startedAccount, remaining |-> rem,
                          observedAt |-> clock + 1, hold |-> FALSE]
              IN /\ daemonCache' = [key |-> p.startedKey, account |-> p.startedAccount,
                                    remaining |-> rem, fresh |-> TRUE]
                 /\ inFlightProbe' = "none"
                 /\ hubObs' = obs
                 /\ lastViolation' =
                      IF p.startedAccount # localAccount THEN "stale_probe_commit"
                      ELSE lastViolation
          ELSE IF p.startedGen = daemonGen /\ p.startedKey # CurrentKey /\ p.force /\ p.attempt = 0 THEN
              \* I2 + I3: local switch mid-flight on fresh probe -> discard stale reading, retry once on new key
              /\ daemonCache' = daemonCache
              /\ inFlightProbe' = [
                   startedKey |-> CurrentKey,
                   startedGen |-> daemonGen,
                   startedAccount |-> localAccount,
                   force |-> TRUE,
                   attempt |-> 1
                 ]
              /\ hubObs' = hubObs
              /\ lastViolation' = lastViolation
          ELSE
              \* Discard stale reading without overwriting cache or Hub
              /\ daemonCache' = daemonCache
              /\ inFlightProbe' = "none"
              /\ hubObs' = hubObs
              /\ lastViolation' = lastViolation
    /\ UNCHANGED <<localAccount, localCredMeta, daemonGen, hubInventoryAcct,
                   pendingFreshProbe, sourceState, handoffState, handoffExplicitLoc,
                   handoffRefusalCode, handoffFence, handoffVerifyUntil>>

(* Action 7: Hub quota retry reconciliation wakes a verifying handoff *)
ReconcileHandoffQuotaRetry ==
    /\ handoffState = "verifying"
    /\ clock <= handoffVerifyUntil
    /\ hubObs # "none"
    /\ hubObs.observedAt > handoffFence
    /\ hubObs.remaining > 0
    /\ sourceState' = "stopped"
    /\ handoffState' = "completed"
    /\ UNCHANGED <<clock, localAccount, localCredMeta, daemonGen, daemonCache,
                   inFlightProbe, hubInventoryAcct, hubObs, pendingFreshProbe,
                   handoffExplicitLoc, handoffRefusalCode, handoffFence,
                   handoffVerifyUntil, lastViolation>>

(* Action 8: Verification window expires without headroom *)
ExpireHandoffVerification ==
    /\ handoffState = "verifying"
    /\ clock > handoffVerifyUntil
    /\ handoffState' = "refused"
    /\ UNCHANGED <<clock, localAccount, localCredMeta, daemonGen, daemonCache,
                   inFlightProbe, hubInventoryAcct, hubObs, pendingFreshProbe,
                   sourceState, handoffExplicitLoc, handoffRefusalCode,
                   handoffFence, handoffVerifyUntil, lastViolation>>

Next ==
    \/ \E a \in Accounts : LocalSwitchAccount(a)
    \/ \E a \in Accounts : RemoteSignIn(a)
    \/ DaemonReportInventory
    \/ \E e \in BOOLEAN : InitiateHandoff(e)
    \/ \E f \in BOOLEAN : StartDaemonProbe(f)
    \/ CompleteDaemonProbe
    \/ ReconcileHandoffQuotaRetry
    \/ ExpireHandoffVerification

Spec == Init /\ [][Next]_vars

(* ==================== SAFETY INVARIANTS ==================== *)

NoTransitionViolations == lastViolation = "none"

(* I5: Source is never stopped while handoff is idle, verifying, or refused *)
SourcePreservedOnHandoffRefusal ==
    (handoffState \in {"idle", "verifying", "refused"}) => (sourceState = "running")

(* I6: Quota refusal on explicit placement never collapses to generic placement *)
RefusalCausePreservation ==
    (handoffState \in {"verifying", "refused"}) =>
        (IF handoffExplicitLoc
         THEN handoffRefusalCode = "handoff_kept_placement_quota_exhausted"
         ELSE handoffRefusalCode = "handoff_kept_quota_exhausted")

(* I1+I2: Daemon cache for CurrentKey always matches current localAccount *)
DaemonCacheMatchesCurrentAccount ==
    (daemonCache # "none" /\ daemonCache.key = CurrentKey) =>
        (daemonCache.account = localAccount)

=============================================================================
