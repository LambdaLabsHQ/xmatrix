///|
/// Verified Machine×Harness default-model boundary & launch backfill algebra.
///
/// Separates two distinct state boundaries:
///   1. Machine×Harness capability (`catalog` + authoritative `isDefault` row)
///   2. Single-Instance runtime state (`parameterModel` — whichever model one
///      instance currently runs its parameter schema under)
///
/// Proves via Z3 (`moon prove`):
///   - `default_model_catalog_index`:
///       * An authoritative `isDefault` row (`explicit_default_idx >= 0`) ALWAYS
///         wins over `param_model_idx`, regardless of catalog order (even when
///         `param_model_idx < explicit_default_idx`).
///       * When fallback is disallowed (`!allow_param_fallback`) and no
///         authoritative `isDefault` exists, result is ALWAYS `-1` (never leaks
///         per-instance `parameterModel`).
///       * Closed-world: any returned index `>= 0` is in `[0, catalog_len)` and
///         equals either `explicit_default_idx` or an explicitly permitted
///         `param_model_idx`.
///   - `default_model_backfill_source`:
///       * Returns 0 = none, 1 = written (explicitly routed/preferred model),
///         2 = authoritative_default (`isDefault: true`), 3 = single_model_param.
///       * Explicit author `model:` tag (`has_explicit_tag`) ALWAYS yields 0.
///       * Multi-model runtime-default launches (`catalog_len > 1`, no
///         `written_model`, no authoritative `isDefault`) ALWAYS yield 0 —
///         never fabricating a birthplace `model:` tag from another instance's
///         switched `parameterModel`.

///|
#export_name("default_model_catalog_index")
pub fn default_model_catalog_index(
  explicit_default_idx : Int,
  param_model_idx : Int,
  catalog_len : Int,
  allow_param_fallback : Bool,
) -> Int where {
  proof_require: catalog_len >= 0,
  proof_require: explicit_default_idx >= -1 && explicit_default_idx < catalog_len,
  proof_require: param_model_idx >= -1 && param_model_idx < catalog_len,
  proof_ensure: res => res >= -1 && res < catalog_len,
  // Authoritative `isDefault` ALWAYS beats `parameterModel` regardless of position.
  proof_ensure: res => if explicit_default_idx >= 0 {
    res == explicit_default_idx
  } else {
    true
  },
  // Without an authoritative default, `parameterModel` never leaks when fallback is disabled.
  proof_ensure: res => if explicit_default_idx < 0 && !allow_param_fallback {
    res == -1
  } else {
    true
  },
  // Closed-world: any resolved row comes strictly from explicit default or permitted fallback.
  proof_ensure: res => if res >= 0 {
    res == explicit_default_idx || (allow_param_fallback && res == param_model_idx)
  } else {
    true
  },
} {
  if explicit_default_idx >= 0 {
    explicit_default_idx
  } else if allow_param_fallback && param_model_idx >= 0 {
    param_model_idx
  } else {
    -1
  }
}

///|
/// Backfill source codes:
///   0 = none
///   1 = written (selected model / preferredModel)
///   2 = authoritative_default (catalog row with `isDefault: true`)
///   3 = single_model_param (`parameterModel` only when `catalog_len <= 1`)
#export_name("default_model_backfill_source")
pub fn default_model_backfill_source(
  has_explicit_tag : Bool,
  use_runtime_default : Bool,
  has_written_model : Bool,
  supports_native_model : Bool,
  has_authoritative_default : Bool,
  catalog_len : Int,
  has_param_model : Bool,
) -> Int where {
  proof_require: catalog_len >= 0,
  proof_ensure: res => res >= 0 && res <= 3,
  // An explicit author `model:` tag is never overwritten by backfill.
  proof_ensure: res => if has_explicit_tag { res == 0 } else { true },
  // An explicitly routed or preferred model always backfills itself (never default).
  proof_ensure: res => if !has_explicit_tag && has_written_model {
    res == 1
  } else {
    true
  },
  // On a multi-model harness without authoritative `isDefault`, runtime-default
  // backfill NEVER fabricates `model:` from another instance's `parameterModel`.
  proof_ensure: res => if !has_written_model && !has_authoritative_default && catalog_len > 1 {
    res == 0
  } else {
    true
  },
  // Authoritative `isDefault` is used when running the native runtime default.
  proof_ensure: res => if !has_explicit_tag && !has_written_model && use_runtime_default && supports_native_model && has_authoritative_default {
    res == 2
  } else {
    true
  },
} {
  if has_explicit_tag {
    0
  } else if has_written_model {
    1
  } else if !use_runtime_default || !supports_native_model {
    0
  } else if has_authoritative_default {
    2
  } else if catalog_len <= 1 && has_param_model {
    3
  } else {
    0
  }
}
