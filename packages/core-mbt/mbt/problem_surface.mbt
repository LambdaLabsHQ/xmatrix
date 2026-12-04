///|
/// Verified problem-surface presentation algebra.
///
/// A stored failure reason (wake rest_reason, launch preview code, Jev
/// failureCode, reborn errorCode) must never become the person's primary
/// reading by itself. Catalog membership decides the family; the raw code
/// always belongs in Details when the reason is code-shaped.
///
/// Family integers:
///   0 = launch / preparation cause words
///   1 = reborn / recovery cause words
///   2 = generic wake-or-start sentence (unknown code)
///
/// Proved invariants:
///   I1. Family is exhaustive and mutually exclusive by catalog membership.
///   I2. `use_catalog` is true exactly when a catalog family is chosen.
///   I3. A code-shaped reason always lands in Details (never the primary).
///   I4. Catalog membership alone is enough to put the code in Details.

///|
pub(all) struct ProblemSurface {
  use_catalog : Bool
  family : Int
  details_hold_code : Bool
}

///|
#export_name("problem_surface_decide")
pub fn problem_surface_decide(
  has_launch_words : Bool,
  has_reborn_words : Bool,
  reason_is_code_shaped : Bool,
) -> ProblemSurface where {
  proof_ensure: res => res.family >= 0 && res.family <= 2,
  // I1 & I2: launch wins, then reborn, else generic; use_catalog iff not generic.
  proof_ensure: res => if has_launch_words {
    res.family == 0 && res.use_catalog
  } else if has_reborn_words {
    res.family == 1 && res.use_catalog
  } else {
    res.family == 2 && !res.use_catalog
  },
  // I3 & I4: codes never become the primary surface; Details holds them.
  proof_ensure: res => res.details_hold_code ==
    (reason_is_code_shaped || has_launch_words || has_reborn_words),
  proof_ensure: res => if reason_is_code_shaped { res.details_hold_code } else { true },
} {
  if has_launch_words {
    {
      use_catalog: true,
      family: 0,
      details_hold_code: true,
    }
  } else if has_reborn_words {
    {
      use_catalog: true,
      family: 1,
      details_hold_code: true,
    }
  } else {
    {
      use_catalog: false,
      family: 2,
      details_hold_code: reason_is_code_shaped,
    }
  }
}
