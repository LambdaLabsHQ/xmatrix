///|
/// Verified client SemVer precedence and fail-closed compatibility admission algebra.

///|
/// Compares two SemVer (major, minor, patch) triples, returning -1, 0, or 1.
#export_name("compat_compare_core")
pub fn compat_compare_core(
  a_maj : Int64,
  a_min : Int64,
  a_pat : Int64,
  b_maj : Int64,
  b_min : Int64,
  b_pat : Int64,
) -> Int where {
  proof_ensure: res => res >= -1 && res <= 1,
  proof_ensure: res => (res == 0) ==
    (a_maj == b_maj && a_min == b_min && a_pat == b_pat),
  proof_ensure: res => if a_maj < b_maj {
    res == -1
  } else if a_maj > b_maj {
    res == 1
  } else {
    true
  },
} {
  if a_maj < b_maj {
    -1
  } else if a_maj > b_maj {
    1
  } else if a_min < b_min {
    -1
  } else if a_min > b_min {
    1
  } else if a_pat < b_pat {
    -1
  } else if a_pat > b_pat {
    1
  } else {
    0
  }
}

///|
/// SemVer prerelease presence precedence: a stable release (`has_pre == false`)
/// strictly outranks a prerelease (`has_pre == true`) with the same core tuple.
#export_name("compat_compare_prerelease_presence")
pub fn compat_compare_prerelease_presence(
  a_has_pre : Bool,
  b_has_pre : Bool,
) -> Int where {
  proof_ensure: res => res >= -1 && res <= 1,
  proof_ensure: res => if !a_has_pre && !b_has_pre {
    res == 0
  } else if !a_has_pre && b_has_pre {
    res == 1
  } else if a_has_pre && !b_has_pre {
    res == -1
  } else {
    res == 0
  },
} {
  if !a_has_pre && b_has_pre {
    1
  } else if a_has_pre && !b_has_pre {
    -1
  } else {
    0
  }
}

///|
/// Fail-closed client compatibility admission:
///   0 = compatible
///   1 = identity_invalid
///   2 = protocol_unsupported
///   3 = version_too_old
#export_name("compat_admit_client")
pub fn compat_admit_client(
  identity_valid : Bool,
  protocol_matches : Bool,
  version_cmp_valid : Bool,
  version_cmp : Int,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => (res == 0) ==
    (identity_valid && protocol_matches && version_cmp_valid && version_cmp >= 0),
  proof_ensure: res => if !identity_valid {
    res == 1
  } else if !protocol_matches {
    res == 2
  } else if !version_cmp_valid || version_cmp < 0 {
    res == 3
  } else {
    res == 0
  },
} {
  if !identity_valid {
    1
  } else if !protocol_matches {
    2
  } else if !version_cmp_valid || version_cmp < 0 {
    3
  } else {
    0
  }
}
