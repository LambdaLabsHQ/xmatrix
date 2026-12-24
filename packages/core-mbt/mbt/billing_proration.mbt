/// Formally verified Pro seat-change credit proration and effective allowance algebra.
///
/// When an active Pro Space adds seats mid-month, it receives extra included and
/// grace credits proportional to the remaining fraction of the UTC calendar month
/// (`remaining_permille / 1000`), while the unearned remainder is stored as a
/// per-month withholding that resets to zero on the next UTC month rollover.

///|
pub struct SeatCreditAllowance {
  included : Int
  grace : Int
}

///|
pub struct SeatProrationResult {
  next_included_withheld : Int
  next_grace_withheld : Int
  added_included : Int
  added_grace : Int
}

///|
#export_name("billing_effective_seat_allowance")
pub fn billing_effective_seat_allowance(
  seats : Int,
  credits_per_seat : Int,
  grace_per_seat : Int,
  included_withheld : Int,
  grace_withheld : Int,
) -> SeatCreditAllowance where {
  proof_require: seats >= 1 &&
  seats <= 99 &&
  credits_per_seat >= 1 &&
  credits_per_seat <= 20000 &&
  grace_per_seat >= 0 &&
  grace_per_seat <= 20000 &&
  included_withheld >= 0 &&
  included_withheld <= 2000000 &&
  grace_withheld >= 0 &&
  grace_withheld <= 2000000,
  proof_ensure: result => {
    result.included >= 0 &&
    result.included <= seats * credits_per_seat &&
    result.grace >= 0 &&
    result.grace <= seats * grace_per_seat &&
    result.included == (if included_withheld >= seats * credits_per_seat {
      0
    } else {
      seats * credits_per_seat - included_withheld
    }) &&
    result.grace == (if grace_withheld >= seats * grace_per_seat {
      0
    } else {
      seats * grace_per_seat - grace_withheld
    })
  },
} {
  let raw_included = seats * credits_per_seat
  let raw_grace = seats * grace_per_seat
  let included = if included_withheld >= raw_included {
    0
  } else {
    raw_included - included_withheld
  }
  let grace = if grace_withheld >= raw_grace {
    0
  } else {
    raw_grace - grace_withheld
  }
  { included, grace }
}

///|
#export_name("billing_prorate_seat_change")
pub fn billing_prorate_seat_change(
  old_seats : Int,
  new_seats : Int,
  remaining_permille : Int,
  prior_included_withheld : Int,
  prior_grace_withheld : Int,
  credits_per_seat : Int,
  grace_per_seat : Int,
) -> SeatProrationResult where {
  proof_require: old_seats >= 1 &&
  old_seats <= 99 &&
  new_seats >= 1 &&
  new_seats <= 99 &&
  remaining_permille >= 0 &&
  remaining_permille <= 1000 &&
  prior_included_withheld >= 0 &&
  prior_included_withheld <= 2000000 &&
  prior_grace_withheld >= 0 &&
  prior_grace_withheld <= 2000000 &&
  credits_per_seat >= 1 &&
  credits_per_seat <= 20000 &&
  grace_per_seat >= 0 &&
  grace_per_seat <= 20000,
  proof_ensure: result => {
    result.next_included_withheld >= 0 &&
    result.next_included_withheld <= new_seats * credits_per_seat &&
    result.next_grace_withheld >= 0 &&
    result.next_grace_withheld <= new_seats * grace_per_seat &&
    result.added_included >= 0 &&
    result.added_grace >= 0 &&
    (if new_seats > old_seats {
      result.added_included ==
      (new_seats - old_seats) * credits_per_seat * remaining_permille / 1000 &&
      result.added_grace ==
      (new_seats - old_seats) * grace_per_seat * remaining_permille / 1000 &&
      result.next_included_withheld ==
      (if prior_included_withheld > old_seats * credits_per_seat {
        old_seats * credits_per_seat
      } else {
        prior_included_withheld
      }) +
      ((new_seats - old_seats) * credits_per_seat - result.added_included) &&
      result.next_grace_withheld ==
      (if prior_grace_withheld > old_seats * grace_per_seat {
        old_seats * grace_per_seat
      } else {
        prior_grace_withheld
      }) +
      ((new_seats - old_seats) * grace_per_seat - result.added_grace)
    } else {
      result.added_included == 0 &&
      result.added_grace == 0 &&
      result.next_included_withheld ==
      (if prior_included_withheld > new_seats * credits_per_seat {
        new_seats * credits_per_seat
      } else {
        prior_included_withheld
      }) &&
      result.next_grace_withheld ==
      (if prior_grace_withheld > new_seats * grace_per_seat {
        new_seats * grace_per_seat
      } else {
        prior_grace_withheld
      })
    })
  },
} {
  if new_seats > old_seats {
    let delta = new_seats - old_seats
    let delta_inc = delta * credits_per_seat
    let delta_grc = delta * grace_per_seat
    let old_raw_inc = old_seats * credits_per_seat
    let old_raw_grc = old_seats * grace_per_seat
    let prior_inc = if prior_included_withheld > old_raw_inc {
      old_raw_inc
    } else {
      prior_included_withheld
    }
    let prior_grc = if prior_grace_withheld > old_raw_grc {
      old_raw_grc
    } else {
      prior_grace_withheld
    }
    let added_included = delta_inc * remaining_permille / 1000
    let added_grace = delta_grc * remaining_permille / 1000
    {
      next_included_withheld: prior_inc + (delta_inc - added_included),
      next_grace_withheld: prior_grc + (delta_grc - added_grace),
      added_included,
      added_grace,
    }
  } else {
    let new_raw_inc = new_seats * credits_per_seat
    let new_raw_grc = new_seats * grace_per_seat
    let next_included_withheld = if prior_included_withheld > new_raw_inc {
      new_raw_inc
    } else {
      prior_included_withheld
    }
    let next_grace_withheld = if prior_grace_withheld > new_raw_grc {
      new_raw_grc
    } else {
      prior_grace_withheld
    }
    {
      next_included_withheld,
      next_grace_withheld,
      added_included: 0,
      added_grace: 0,
    }
  }
}
