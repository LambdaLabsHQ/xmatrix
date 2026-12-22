///|
#export_name("validateCommandText")
pub fn validate_command_text(value : String, maximum : Int) -> String? {
  let trimmed = trim_js(value)
  if trimmed.length() == 0 || utf8_byte_length(trimmed) > maximum {
    None
  } else {
    Some(trimmed)
  }
}

///|
#export_name("validateCommandInteger")
pub fn validate_command_integer(
  value : Double,
  minimum : Double,
  maximum : Double,
) -> Bool {
  is_safe_int_double(value) && value >= minimum && value <= maximum
}

///|
#export_name("validateCommandPositive")
pub fn validate_command_positive(value : Double, maximum : Double) -> Bool {
  is_safe_int_double(value) && value >= 1.0 && value <= maximum
}

///|
#export_name("validateCommandNonnegative")
pub fn validate_command_nonnegative(value : Double) -> Bool {
  is_safe_int_double(value) && value >= 0.0
}

///|
#export_name("validateCommandHexDigest")
pub fn validate_command_hex_digest(value : String) -> String? {
  let trimmed = match validate_command_text(value, 64) {
    Some(t) => t
    None => return None
  }
  if trimmed.length() != 64 {
    return None
  }
  for i = 0; i < 64; i = i + 1 {
    if !is_ascii_hex_lower(trimmed.code_unit_at(i).to_int()) {
      return None
    }
  }
  Some(trimmed)
}

///|
#export_name("isValidCommandPrincipalKind")
pub fn is_valid_command_principal_kind(kind : String) -> Bool {
  kind == "user" || kind == "agent"
}

///|
#export_name("stripRepoPrefix")
pub fn strip_repo_prefix(reference : String) -> String {
  if str_starts_with(reference, "repo:") {
    slice_str(reference, 5, reference.length())
  } else {
    reference
  }
}

///|
let registration_repository_choice_limit : Int = 100

///|
pub(all) struct TrimmedRepositoryCatalog {
  repositories : FixedArray[String]
  has_descriptions : Bool
  desc_keys : FixedArray[String]
  desc_values : FixedArray[String]
}

///|
#export_name("trimRepositoryCatalog")
pub fn trim_repository_catalog(
  repositories : FixedArray[String],
  has_descriptions : Bool,
  desc_keys : FixedArray[String],
  desc_values : FixedArray[String],
) -> TrimmedRepositoryCatalog {
  let cap = if repositories.length() < registration_repository_choice_limit {
    repositories.length()
  } else {
    registration_repository_choice_limit
  }
  let kept : Array[String] = []
  for i = 0; i < cap; i = i + 1 {
    kept.push(repositories[i])
  }
  if !has_descriptions {
    return {
      repositories: FixedArray::from_array(kept),
      has_descriptions: false,
      desc_keys: FixedArray::from_array([]),
      desc_values: FixedArray::from_array([]),
    }
  }
  let desc_map : Map[String, String] = Map([])
  let pair_len = if desc_keys.length() < desc_values.length() {
    desc_keys.length()
  } else {
    desc_values.length()
  }
  for i = 0; i < pair_len; i = i + 1 {
    desc_map[desc_keys[i]] = desc_values[i]
  }
  let out_keys : Array[String] = []
  let out_vals : Array[String] = []
  for i = 0; i < kept.length(); i = i + 1 {
    let repo = kept[i]
    match desc_map.get(repo) {
      Some(desc) if desc.length() > 0 => {
        out_keys.push(repo)
        out_vals.push(desc)
      }
      _ => ()
    }
  }
  {
    repositories: FixedArray::from_array(kept),
    has_descriptions: true,
    desc_keys: FixedArray::from_array(out_keys),
    desc_values: FixedArray::from_array(out_vals),
  }
}

///|
#export_name("normalizeRegistrationSpaceState")
pub fn normalize_registration_space_state(stored : String?) -> String? {
  match stored {
    Some("enabled") => Some("enabled")
    Some("paused") | Some("disabled") => Some("disabled")
    _ => None
  }
}

///|
#export_name("effectiveExecutionRevision")
pub fn effective_execution_revision(
  revision : Double,
  has_execution_revision : Bool,
  execution_revision : Double,
) -> Double {
  if has_execution_revision {
    execution_revision
  } else {
    revision
  }
}

///|
#export_name("registrationKeyValuesArray")
pub fn registration_key_values_array(
  space_id : String,
  owner_user_id : String,
  machine_id : String,
  harness : String,
) -> FixedArray[String] {
  [space_id, owner_user_id, machine_id, harness]
}

///|
#export_name("checkDirectoryPlacementMatch")
pub fn check_directory_placement_match(
  row_shard_id : String,
  row_placement_epoch : Double,
  expected_shard_id : String,
  expected_placement_epoch : Double,
  stale_message : String,
) -> String? {
  if row_shard_id != expected_shard_id ||
    row_placement_epoch != expected_placement_epoch {
    Some(stale_message)
  } else {
    None
  }
}

///|
#export_name("checkDirectoryCacheMode")
pub fn check_directory_cache_mode(
  cache_mode : String,
  directory_name : String,
) -> String? {
  if cache_mode != "disabled" {
    Some(directory_name + " directory requires a cache-disabled database")
  } else {
    None
  }
}

///|
#export_name("isBeforeOpenCodeSignIn")
pub fn is_before_opencode_sign_in(
  harness : String,
  has_observed : Bool,
  observed_ms : Double,
  has_signed_in : Bool,
  signed_in_ms : Double,
) -> Bool {
  harness == "opencode" &&
  has_observed &&
  has_signed_in &&
  observed_ms < signed_in_ms
}

///|
#export_name("isInventoryModelCatalogEligible")
pub fn is_inventory_model_catalog_eligible(
  harness : String,
  env_enabled : Bool,
  has_inventory : Bool,
  item_installed : Bool,
  has_model_ids : Bool,
  has_launch : Bool,
  launch_runtime : String,
  item_path : String,
  launch_backend : String,
  runtime_args_len : Int,
  acp_args_len : Int,
  acp_arg0 : String,
) -> Bool {
  if harness != "opencode" ||
    !env_enabled ||
    !has_inventory ||
    !item_installed ||
    !has_model_ids {
    return false
  }
  if has_launch {
    if launch_runtime != harness && launch_runtime != item_path {
      return false
    }
    if launch_backend.length() > 0 && launch_backend != "acp" {
      return false
    }
    if runtime_args_len > 0 {
      return false
    }
    if acp_args_len > 0 && (acp_args_len != 1 || acp_arg0 != "acp") {
      return false
    }
  }
  true
}
