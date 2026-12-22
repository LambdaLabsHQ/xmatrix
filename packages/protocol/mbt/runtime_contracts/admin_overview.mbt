///|
#export_name("adminHandleBackfillLimit")
pub fn admin_handle_backfill_limit(is_finite : Bool, value : Double) -> Int {
  if !is_finite || value < 1.0 {
    return 100
  }
  let floored = value.floor()
  if floored > 500.0 {
    500
  } else {
    floored.to_int()
  }
}

///|
fn bounded_admin_number_internal(
  is_finite : Bool,
  parsed : Double,
  fallback : Int,
  min_val : Int,
  max_val : Int,
) -> Int {
  if !is_finite {
    return fallback
  }
  let floored = parsed.floor()
  let min_d = min_val.to_double()
  let max_d = max_val.to_double()
  if floored < min_d {
    min_val
  } else if floored > max_d {
    max_val
  } else {
    floored.to_int()
  }
}

///|
#export_name("adminOverviewRowLimit")
pub fn admin_overview_row_limit(is_finite : Bool, parsed : Double) -> Int {
  bounded_admin_number_internal(is_finite, parsed, 50, 1, 200)
}

///|
#export_name("adminOverviewUserLimit")
pub fn admin_overview_user_limit(is_finite : Bool, parsed : Double) -> Int {
  bounded_admin_number_internal(is_finite, parsed, 50, 1, 10000)
}

///|
#export_name("adminOverviewActivityDays")
pub fn admin_overview_activity_days(is_finite : Bool, parsed : Double) -> Int {
  bounded_admin_number_internal(is_finite, parsed, 14, 1, 365)
}

///|
#export_name("adminAuditLimit")
pub fn admin_audit_limit(is_finite : Bool, parsed : Double) -> Int {
  bounded_admin_number_internal(is_finite, parsed, 100, 1, 500)
}

///|
#export_name("adminUserDetailHubRoute")
pub fn admin_user_detail_hub_route(user_id : String) -> String {
  "/api/admin/users/" + encode_uri_component_utf8(user_id)
}

///|
#export_name("adminUserDetailWebRoute")
pub fn admin_user_detail_web_route(user_id : String) -> String {
  "/api/xmatrix/admin/users/" + encode_uri_component_utf8(user_id)
}

///|
#export_name("adminUserDeletionHubRoute")
pub fn admin_user_deletion_hub_route(user_id : String) -> String {
  "/api/admin/users/" + encode_uri_component_utf8(user_id) + "/deletion"
}

///|
#export_name("adminUserDeletionWebRoute")
pub fn admin_user_deletion_web_route(user_id : String) -> String {
  "/api/xmatrix/admin/users/" + encode_uri_component_utf8(user_id) + "/deletion"
}

///|
#export_name("adminUserDeleteHubRoute")
pub fn admin_user_delete_hub_route(user_id : String) -> String {
  "/api/admin/users/" + encode_uri_component_utf8(user_id) + "/delete"
}

///|
#export_name("adminUserDeleteWebRoute")
pub fn admin_user_delete_web_route(user_id : String) -> String {
  "/api/xmatrix/admin/users/" + encode_uri_component_utf8(user_id) + "/delete"
}
