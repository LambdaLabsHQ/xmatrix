// Formal Launch Ranking tiering, Pareto dominance, and network freshness decay.
// Proved by Z3 via `moon prove`.
//
// Freshness & quality metrics are scaled to micro-units [0, 1_000_000] so Z3
// verifies exact bounds and strict partial-order laws without float ambiguity.

///|
#export_name("launch_network_freshness_ppm")
pub fn launch_network_freshness_ppm(
  age_ms : Int64,
  fresh_ms : Int64,
  decay_span_ms : Int64,
) -> Int64 where {
    proof_require: fresh_ms >= 0L,
    proof_require: decay_span_ms > 0L && decay_span_ms <= 86400000L,
    proof_ensure: result => result >= 500000L && result <= 1000000L,
    proof_ensure: result => !(age_ms <= fresh_ms) || result == 1000000L,
    proof_ensure: result => !(age_ms >= fresh_ms + decay_span_ms) || result == 500000L,
} {
  if age_ms <= fresh_ms {
    1000000L
  } else {
    let overdue = age_ms - fresh_ms
    if overdue >= decay_span_ms {
      500000L
    } else {
      let drop = overdue * 500000L / decay_span_ms
      let res = 1000000L - drop
      if res < 500000L {
        500000L
      } else if res > 1000000L {
        1000000L
      } else {
        res
      }
    }
  }
}

///|
/// Strict 5-dimensional Pareto dominance within the same breaker/quota tier.
#export_name("launch_pareto_dominates")
pub fn launch_pareto_dominates(
  same_tier : Bool,
  a0 : Int,
  a1 : Int,
  a2 : Int,
  a3 : Int,
  a4 : Int,
  b0 : Int,
  b1 : Int,
  b2 : Int,
  b3 : Int,
  b4 : Int,
) -> Bool where {
    proof_ensure: result => same_tier || !result,
    proof_ensure: result => !(a0 == b0 && a1 == b1 && a2 == b2 && a3 == b3 && a4 == b4) || !result,
    proof_ensure: result => !result || (a0 >= b0 && a1 >= b1 && a2 >= b2 && a3 >= b3 && a4 >= b4),
} {
  if !same_tier {
    false
  } else if a0 >= b0 && a1 >= b1 && a2 >= b2 && a3 >= b3 && a4 >= b4 {
    a0 > b0 || a1 > b1 || a2 > b2 || a3 > b3 || a4 > b4
  } else {
    false
  }
}

///|
/// Compares two candidates by strict tier precedence:
///   1. Untripped strictly precedes tripped
///   2. Has-quota strictly precedes quota-exhausted
///   3. Pareto frontier strictly precedes dominated
/// Returns -1 (left ahead), 0 (same tier), or 1 (right ahead).
#export_name("launch_tier_compare")
pub fn launch_tier_compare(
  a_tripped : Bool,
  a_quota_out : Bool,
  a_frontier : Bool,
  b_tripped : Bool,
  b_quota_out : Bool,
  b_frontier : Bool,
) -> Int where {
    proof_ensure: result => result >= -1 && result <= 1,
    proof_ensure: result => !(!a_tripped && b_tripped) || result == -1,
    proof_ensure: result => !(a_tripped && !b_tripped) || result == 1,
    proof_ensure: result => !(!a_tripped && !b_tripped && !a_quota_out && b_quota_out) || result == -1,
    proof_ensure: result => !(!a_tripped && !b_tripped && !a_quota_out && !b_quota_out && a_frontier && !b_frontier) || result == -1,
} {
  if !a_tripped && b_tripped {
    -1
  } else if a_tripped && !b_tripped {
    1
  } else if !a_quota_out && b_quota_out {
    -1
  } else if a_quota_out && !b_quota_out {
    1
  } else if a_frontier && !b_frontier {
    -1
  } else if !a_frontier && b_frontier {
    1
  } else {
    0
  }
}
