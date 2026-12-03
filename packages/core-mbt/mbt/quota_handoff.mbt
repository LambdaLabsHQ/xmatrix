///|
/// Verified quota cache invalidation & handoff precheck refusal consistency algebra.
///
/// Replaces the standalone drifting `docs/formal/quota-handoff-consistency.tla`
/// specification with directly proved executable code (Z3 via `moon prove`).
///
/// Proved invariants (I1-I7):
///   I1. NoStaleAccountCacheHit
///   I2. NoOldAccountInFlightOverwrite
///   I3. FreshProbeSurvivesMidFlightSwitch (bounded single retry)
///   I4. InventoryAccountChangeClearsHubStaleState (probeHarnesses <= accountChangedHarnesses)
///   I5. SourcePreservedOnHandoffRefusal
///   I6. RefusalCausePreservation (quota exhaustion never collapses to generic placement)
///   I7. StaleExhaustionAutoRecovery (verifyQuota=true + fenced retry reconciliation)

///|
/// Refusal code integers:
///   0 = none (proceed_stop_then_offer)
///   1 = handoff_kept_quota_exhausted
///   2 = handoff_kept_placement_quota_exhausted
///   3 = handoff_kept_placement
///   4 = handoff_kept_unavailable
pub(all) struct HandoffPrecheckDecision {
  keep_source : Bool
  refusal_code : Int
  verify_quota : Bool
}

///|
#export_name("quota_classify_handoff_precheck")
pub fn quota_classify_handoff_precheck(
  is_usage_limit : Bool,
  is_quota_exhausted : Bool,
  has_explicit_placement : Bool,
) -> HandoffPrecheckDecision where {
  proof_ensure: res => res.refusal_code >= 0 && res.refusal_code <= 4,
  // I5: Source is ALWAYS preserved on any non-usage-limit precheck refusal.
  proof_ensure: res => res.keep_source == !is_usage_limit,
  // I6 & I7: Quota exhaustion ALWAYS sets verify_quota=true and preserves exact cause.
  proof_ensure: res => if is_usage_limit {
    res.refusal_code == 0 && !res.verify_quota
  } else if is_quota_exhausted {
    res.verify_quota &&
    res.refusal_code == (if has_explicit_placement { 2 } else { 1 })
  } else {
    !res.verify_quota &&
    res.refusal_code == (if has_explicit_placement { 3 } else { 4 })
  },
} {
  if is_usage_limit {
    { keep_source: false, refusal_code: 0, verify_quota: false }
  } else if is_quota_exhausted {
    let code = if has_explicit_placement { 2 } else { 1 }
    { keep_source: true, refusal_code: code, verify_quota: true }
  } else {
    let code = if has_explicit_placement { 3 } else { 4 }
    { keep_source: true, refusal_code: code, verify_quota: false }
  }
}

///|
/// Login state integers:
///   0 = unknown / other
///   1 = signed_in
///   2 = signed_out
pub(all) struct HarnessAccountDelta {
  changed : Bool
  should_probe : Bool
}

///|
#export_name("quota_detect_harness_account_delta")
pub fn quota_detect_harness_account_delta(
  prev_has_acct : Bool,
  next_has_acct : Bool,
  accts_differ : Bool,
  prev_login : Int,
  next_login : Int,
  next_installed : Bool,
  next_quota_permitted : Bool,
) -> HarnessAccountDelta where {
  // I4: probeHarnesses is ALWAYS a subset of accountChangedHarnesses.
  proof_ensure: res => if res.should_probe { res.changed } else { true },
  // Initial discovery without a prior account and without signed_in<->signed_out transition never invalidates.
  proof_ensure: res => if !prev_has_acct &&
    !(prev_login == 1 && next_login == 2) &&
    !(prev_login == 2 && next_login == 1) {
    !res.changed && !res.should_probe
  } else {
    true
  },
  // Signed-out, uninstalled, or quota-denied harnesses never trigger a probe.
  proof_ensure: res => if !next_installed ||
    next_login == 2 ||
    !next_quota_permitted {
    !res.should_probe
  } else {
    true
  },
} {
  let switched_account = prev_has_acct && next_has_acct && accts_differ
  let signed_out = prev_login == 1 && next_login == 2
  let signed_back_in = prev_login == 2 && next_login == 1
  let changed = switched_account || signed_out || signed_back_in
  let should_probe = changed &&
    next_installed &&
    next_login != 2 &&
    next_quota_permitted
  { changed, should_probe }
}

///|
/// I1: Daemon quota cache hit decision.
/// A forced probe, stale entry, missing entry, or key mismatch NEVER hits cache.
#export_name("quota_daemon_cache_hit")
pub fn quota_daemon_cache_hit(
  force : Bool,
  has_cached : Bool,
  keys_match : Bool,
  fresh : Bool,
) -> Bool where {
  proof_ensure: res => if force || !has_cached || !keys_match || !fresh {
    !res
  } else {
    res
  },
} {
  !force && has_cached && keys_match && fresh
}

///|
/// I2 + I3: In-flight daemon quota probe commit fence.
///   0 = discard
///   1 = commit
///   2 = retry_once (bounded single retry when local key changes mid-flight on a forced probe)
#export_name("quota_daemon_probe_commit")
pub fn quota_daemon_probe_commit(
  keys_match : Bool,
  gens_match : Bool,
  force : Bool,
  attempt : Int,
) -> Int where {
  proof_require: attempt >= 0,
  proof_ensure: res => res >= 0 && res <= 2,
  // I2: Never commits unless BOTH credential key and daemon generation match.
  proof_ensure: res => (res == 1) == (keys_match && gens_match),
  // I3: Bounded single retry on mid-flight local switch for forced probes.
  proof_ensure: res => (res == 2) ==
    (gens_match && !keys_match && force && attempt == 0),
  // Guaranteed termination: retry never repeats past attempt 0.
  proof_ensure: res => if attempt > 0 && !keys_match { res == 0 } else { true },
} {
  if keys_match && gens_match {
    1
  } else if gens_match && !keys_match && force && attempt == 0 {
    2
  } else {
    0
  }
}

///|
/// I7: Fenced handoff quota retry reconciliation guard.
#export_name("quota_can_reconcile_handoff_retry")
pub fn quota_can_reconcile_handoff_retry(
  is_verifying : Bool,
  now : Int64,
  verify_until : Int64,
  has_obs : Bool,
  obs_at : Int64,
  fence_at : Int64,
  remaining : Int,
) -> Bool where {
  proof_ensure: res => res ==
    (
      is_verifying &&
      now <= verify_until &&
      has_obs &&
      obs_at > fence_at &&
      remaining > 0
    ),
} {
  is_verifying &&
  now <= verify_until &&
  has_obs &&
  obs_at > fence_at &&
  remaining > 0
}
