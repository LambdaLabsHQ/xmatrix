///|
/// Pure App Store Connect OpenAPI operations, Google Play release/monetization,
/// and Google Play Discovery operations logic
/// (`app-store-connect-operations.ts`, `google-play.ts`, `google-play-operations.ts`).

///|
fn is_safe_obj_keys(m : Map[String, Json]) -> Bool {
  !m.contains("__proto__") && !m.contains("constructor") && !m.contains("prototype")
}

///|
fn is_identifier_word(s : String, min_len : Int, max_len : Int, allow_dot : Bool) -> Bool {
  let len = s.length()
  if len < min_len || len > max_len { return false }
  if !is_alpha(s.code_unit_at(0).to_int()) { return false }
  for i = 1; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x5F && !(allow_dot && cu == 0x2E) { return false }
  }
  true
}

///|
fn is_selector_path(s : String) -> Bool {
  if s.length() > 200 { return false }
  for i = 0; i < s.length(); i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x5F && cu != 0x2E { return false }
  }
  true
}

///|
pub fn asc_ops_validate_envelope_json(
  known_op : Bool,
  text : String,
  max_input : Int,
) -> String {
  if !known_op || text.length() > max_input {
    return err_json("name an operation from api_operations and a JSON request (at most 16000 characters)")
  }
  let trimmed = trim_js(text)
  let raw = if trimmed.length() > 0 { trimmed } else { "{}" }
  let fields = match parse_json_obj(raw) {
    Some(o) => o
    None => return err_json("use only path, query, body, snapshot, select, intent and (for a write) digest")
  }
  let allowed = ["path", "query", "body", "digest", "snapshot", "select", "intent"]
  let mut bad_key = false
  fields.each(fn(k, _) { if !str_arr_contains(allowed, k) { bad_key = true } })
  if bad_key {
    return err_json("use only path, query, body, snapshot, select, intent and (for a write) digest")
  }
  let path_ok = match fields.get("path") { None => true; Some(Json::Object(o)) => is_safe_obj_keys(o); _ => false }
  let query_ok = match fields.get("query") { None => true; Some(Json::Object(o)) => is_safe_obj_keys(o); _ => false }
  let digest_ok = match fields.get("digest") { None => true; Some(Json::String(s)) => is_hex_lower_len(s, 64); _ => false }
  let select_ok = match fields.get("select") { None => true; Some(Json::String(s)) => trim_js(s).length() > 0; _ => false }
  let intent_ok = match fields.get("intent") { None => true; Some(Json::String(s)) => trim_js(s).length() > 0 && s.length() <= 240; _ => false }
  if !path_ok || !query_ok || !digest_ok || !select_ok || !intent_ok {
    return err_json("path/query must be objects, select/intent text, and digest a SHA-256 from api_plan")
  }
  let out : Map[String, Json] = Map([])
  out["fields"] = j_obj(fields)
  ok_json(out)
}

///|
pub fn asc_ops_stable_snapshot_json(before_json : String) -> String {
  match parse_json_obj(before_json) {
    Some(res) if is_safe_obj_keys(res) =>
      match json_obj_opt(res, "attributes") {
        Some(attrs) if is_safe_obj_keys(attrs) && attrs.contains("assetToken") => {
          let stable_attrs : Map[String, Json] = Map([])
          attrs.each(fn(k, v) { if k != "assetToken" { stable_attrs[k] = v } })
          let copy : Map[String, Json] = Map([])
          res.each(fn(k, v) { copy[k] = v })
          copy["attributes"] = j_obj(stable_attrs)
          to_json_str(j_obj(copy))
        }
        _ => before_json
      }
    _ => before_json
  }
}

///|
pub fn asc_ops_parse_schema_json(target : String, text : String) -> String {
  let sel = trim_js(text)
  if is_identifier_word(target, 1, 200, false) && is_selector_path(sel) {
    let v : Map[String, Json] = Map([])
    v["name"] = j_str(target)
    v["selector"] = j_str(sel)
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  err_json("name an operation ID or a referenced schema name, optionally followed by a dotted field path")
}

///|
pub fn asc_ops_filter_rows_json(search : String, entries_json : String) -> String {
  let words = split_ws_nonempty(ascii_lower(search))
  let entries = parse_json_arr(entries_json).unwrap_or([])
  let out : Array[Json] = []
  for item in entries {
    let o = json_obj_or_empty(Some(item))
    let id = json_str_opt(o, "id").unwrap_or("")
    let method_str = json_str_opt(o, "method").unwrap_or("")
    let path = json_str_opt(o, "path").unwrap_or("")
    let hay = ascii_lower(json_str_opt(o, "haystack").unwrap_or(id + " " + path))
    let mut matched = true
    for w in words {
      if !str_contains(hay, w) {
        matched = false
        break
      }
    }
    if matched {
      let dep = json_bool_or(o, "deprecated", false)
      out.push(j_str(id + "\t" + method_str + "\t" + path + (if dep { "\tdeprecated" } else { "" })))
    }
  }
  to_json_str(j_arr(out))
}

///|
// --- Google Play ---

fn gplay_is_package_name(s : String) -> Bool {
  if s.length() > 150 { return false }
  let parts = split_char(s, 0x2E)
  if parts.length() < 2 { return false }
  for seg in parts {
    if seg.length() == 0 || !is_alpha(seg.code_unit_at(0).to_int()) { return false }
    for i = 1; i < seg.length(); i = i + 1 {
      let cu = seg.code_unit_at(i).to_int()
      if !is_alnum(cu) && cu != 0x5F { return false }
    }
  }
  true
}

///|
fn gplay_is_edit_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 100 { return false }
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x5F && cu != 0x2D { return false }
  }
  true
}

///|
fn gplay_is_track(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 100 || !is_alnum(s.code_unit_at(0).to_int()) { return false }
  for i = 1; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x3A && cu != 0x5F && cu != 0x2E && cu != 0x2D { return false }
  }
  true
}

///|
fn gplay_is_product_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 40 { return false }
  let c0 = s.code_unit_at(0).to_int()
  if !is_lower(c0) && !is_digit(c0) { return false }
  for i = 1; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_lower(cu) && !is_digit(cu) && cu != 0x5F && cu != 0x2E { return false }
  }
  true
}

///|
fn gplay_is_plan_or_option_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 63 { return false }
  let c0 = s.code_unit_at(0).to_int()
  if !is_lower(c0) && !is_digit(c0) { return false }
  for i = 1; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_lower(cu) && !is_digit(cu) && cu != 0x2D { return false }
  }
  true
}

///|
fn gplay_is_region(s : String) -> Bool {
  s.length() == 2 && is_upper(s.code_unit_at(0).to_int()) && is_upper(s.code_unit_at(1).to_int())
}

///|
fn gplay_is_currency(s : String) -> Bool {
  s.length() == 3 && is_upper(s.code_unit_at(0).to_int()) && is_upper(s.code_unit_at(1).to_int()) && is_upper(s.code_unit_at(2).to_int())
}

///|
fn gplay_is_period(s : String) -> Bool {
  if s == "P1W" || s == "P1Y" { return true }
  if str_starts_with(s, "P") && str_ends_with(s, "M") && (s.length() == 3 || s.length() == 4) {
    let mid = slice_str(s, 1, s.length() - 1)
    let c0 = mid.code_unit_at(0).to_int()
    c0 >= 0x31 && c0 <= 0x39 && is_digits_bounded(mid, 1, 2)
  } else {
    false
  }
}

///|
fn gplay_is_language(s : String) -> Bool {
  let parts = split_char(s, 0x2D)
  let p0 = parts[0]
  if p0.length() < 2 || p0.length() > 3 { return false }
  for i = 0; i < p0.length(); i = i + 1 { if !is_lower(p0.code_unit_at(i).to_int()) { return false } }
  for k = 1; k < parts.length(); k = k + 1 {
    let seg = parts[k]
    if seg.length() < 2 || seg.length() > 8 { return false }
    for i = 0; i < seg.length(); i = i + 1 { if !is_alnum(seg.code_unit_at(i).to_int()) { return false } }
  }
  true
}

///|
fn gplay_is_pos_int_str(s : String) -> Bool {
  if s.length() < 1 || s.length() > 10 { return false }
  let c0 = s.code_unit_at(0).to_int()
  c0 >= 0x31 && c0 <= 0x39 && is_digits_bounded(s, 1, 10)
}

///|
fn gplay_is_units_str(s : String) -> Bool {
  s == "0" || (s.length() >= 1 && s.length() <= 9 && s.code_unit_at(0).to_int() >= 0x31 && s.code_unit_at(0).to_int() <= 0x39 && is_digits_bounded(s, 1, 9))
}

///|
fn gplay_is_page_token(s : String) -> Bool {
  if s.length() > 2000 { return false }
  for i = 0; i < s.length(); i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x5F && cu != 0x3D && cu != 0x2D { return false }
  }
  true
}

///|
fn gplay_parse_app_target(target : String) -> (String, String)? {
  let parts = split_char(target, 0x2F)
  if parts.length() == 1 && gplay_is_package_name(parts[0]) {
    Some((parts[0], ""))
  } else if parts.length() == 2 && gplay_is_package_name(parts[0]) && gplay_is_edit_id(parts[1]) {
    Some((parts[0], parts[1]))
  } else {
    None
  }
}

///|
fn gplay_validate_priced_fields(fields : Map[String, Json]) -> Result[(String, Json, Bool), String] {
  let region = match json_str_opt(fields, "region") {
    Some(r) if gplay_is_region(r) => r
    _ => return Err("region is the two-letter region the price is for, such as US; it keeps exactly that price")
  }
  let activate = match fields.get("activate") {
    None => false
    Some(Json::True) => true
    Some(Json::False) => false
    _ => return Err("activate must be true or false")
  }
  let price_val = fields.get("price").unwrap_or(Json::null())
  let price_obj = json_obj_or_empty(Some(price_val))
  if !gplay_is_currency(json_text(price_obj, "currencyCode")) || !gplay_is_units_str(json_text(price_obj, "units")) {
    return Err("price needs currencyCode and units (whole currency units as text), with optional nanos")
  }
  Ok((region, price_val, activate))
}

///|
pub fn gplay_is_valid_edit_id(s : String) -> Bool {
  gplay_is_edit_id(s)
}

///|
pub fn gplay_parse_action_json(action : String, target : String, text : String) -> String {
  let trimmed = trim_js(text)
  if action == "list_apps" {
    if target == "*" && gplay_is_page_token(trimmed) {
      let v : Map[String, Json] = Map([])
      v["pageToken"] = j_str(trimmed)
      let out : Map[String, Json] = Map([])
      out["value"] = j_obj(v)
      return ok_json(out)
    }
    return err_json("use @googleplay:list_apps:* [pageToken]")
  }
  if action == "tracks" {
    let (pkg, edit_id) = match gplay_parse_app_target(target) {
      Some(p) => p
      None => return err_json("use @googleplay:tracks:<package name> [custom track…], or <package name>/<editId> to read inside your own edit")
    }
    let named = split_ws_nonempty(trimmed)
    if named.length() > 10 || (edit_id.length() > 0 && named.length() > 0) {
      return err_json("use @googleplay:tracks:<package name> [custom track…], or <package name>/<editId> to read inside your own edit")
    }
    for tr in named {
      if !gplay_is_track(tr) {
        return err_json("use @googleplay:tracks:<package name> [custom track…], or <package name>/<editId> to read inside your own edit")
      }
    }
    let tracks : Array[Json] = [j_str("production"), j_str("beta"), j_str("alpha"), j_str("internal")]
    let seen : Map[String, Bool] = Map([])
    for t in ["production", "beta", "alpha", "internal"] { seen[t] = true }
    for t in named {
      if !seen.contains(t) {
        seen[t] = true
        tracks.push(j_str(t))
      }
    }
    let v : Map[String, Json] = Map([])
    v["packageName"] = j_str(pkg)
    if edit_id.length() > 0 { v["editId"] = j_str(edit_id) }
    v["tracks"] = j_str(to_json_str(j_arr(tracks)))
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  if action == "base_plans" {
    let parts = split_char(target, 0x2F)
    let region = if trimmed.length() > 0 { trimmed } else { "US" }
    if parts.length() == 2 && gplay_is_package_name(parts[0]) && gplay_is_product_id(parts[1]) && gplay_is_region(region) {
      let v : Map[String, Json] = Map([])
      v["packageName"] = j_str(parts[0])
      v["productId"] = j_str(parts[1])
      v["region"] = j_str(region)
      let out : Map[String, Json] = Map([])
      out["value"] = j_obj(v)
      return ok_json(out)
    }
    return err_json("use <package>/<subscription id> [two-letter region, default US]")
  }
  if action == "release" {
    let (pkg, edit_id) = match gplay_parse_app_target(target) {
      Some(p) => p
      None => return err_json("use <package>[/<editId>] {\"track\":\"internal\",\"versionCodes\":[\"42\"],\"status\":\"completed\"}")
    }
    let fields = match parse_json_obj(trimmed) {
      Some(o) => o
      None => return err_json("use <package>[/<editId>] {\"track\":\"internal\",\"versionCodes\":[\"42\"],\"status\":\"completed\"}")
    }
    let allowed = ["track", "versionCodes", "status", "userFraction", "name", "releaseNotes", "inAppUpdatePriority", "changesNotSentForReview"]
    let mut bad_key = false
    fields.each(fn(k, _) { if !str_arr_contains(allowed, k) { bad_key = true } })
    if bad_key { return err_json("options are " + join_strings(allowed, ", ")) }
    let track = match json_str_opt(fields, "track") {
      Some(t) => t
      None => return err_json("track and versionCodes (positive integers) are required")
    }
    let vcs_raw = match json_arr_opt(fields, "versionCodes") {
      Some(a) => a
      None => return err_json("track and versionCodes (positive integers) are required")
    }
    let vcs : Array[Json] = []
    for c in vcs_raw {
      let cs = cell_text(Some(c))
      if !gplay_is_pos_int_str(cs) {
        return err_json("track and versionCodes (positive integers) are required")
      }
      vcs.push(j_str(cs))
    }
    let not_sent = match fields.get("changesNotSentForReview") {
      None => false
      Some(Json::True) => true
      Some(Json::False) => false
      _ => return err_json("changesNotSentForReview must be true or false")
    }
    let rel_obj : Map[String, Json] = Map([])
    rel_obj["status"] = j_str("completed")
    fields.each(fn(k, v) {
      if k != "track" && k != "changesNotSentForReview" && k != "versionCodes" {
        rel_obj[k] = v
      }
    })
    rel_obj["versionCodes"] = j_arr(vcs)
    let body : Map[String, Json] = Map([])
    body["track"] = j_str(track)
    body["releases"] = j_arr([j_obj(rel_obj)])
    let v : Map[String, Json] = Map([])
    v["packageName"] = j_str(pkg)
    if edit_id.length() > 0 { v["editId"] = j_str(edit_id) }
    v["track"] = j_str(track)
    v["body"] = j_str(to_json_str(j_obj(body)))
    if not_sent { v["changesNotSentForReview"] = j_str("true") }
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    out["bodyObj"] = j_obj(body)
    return ok_json(out)
  }
  if action == "base_plan" {
    let parts = split_char(target, 0x2F)
    let fields = parse_json_obj(trimmed)
    if parts.length() != 3 || !gplay_is_package_name(parts[0]) || !gplay_is_product_id(parts[1]) || !gplay_is_plan_or_option_id(parts[2]) || fields is None {
      return err_json("use <package>/<subscription id>/<base plan id> {\"period\":\"P1M\",\"region\":\"US\",\"price\":{\"currencyCode\":\"USD\",\"units\":\"10\"}}")
    }
    let f = fields.unwrap()
    let allowed = ["period", "region", "price", "activate"]
    let mut bad = false
    f.each(fn(k, _) { if !str_arr_contains(allowed, k) { bad = true } })
    if bad { return err_json("options are period, region, price, activate") }
    match json_str_opt(f, "region") {
      Some(r) if gplay_is_region(r) => ()
      _ => return err_json("region is the two-letter region the price is for, such as US; it keeps exactly that price")
    }
    let period = match json_str_opt(f, "period") {
      Some(p) if gplay_is_period(p) => p
      _ => return err_json("period is an ISO 8601 billing period such as P1W, P1M, P3M or P1Y")
    }
    let (region, price_val, activate) = match gplay_validate_priced_fields(f) {
      Ok(r) => r
      Err(e) => return err_json(e)
    }
    let v : Map[String, Json] = Map([])
    v["packageName"] = j_str(parts[0])
    v["productId"] = j_str(parts[1])
    v["basePlanId"] = j_str(parts[2])
    v["period"] = j_str(period)
    v["region"] = j_str(region)
    v["price"] = j_str(to_json_str(price_val))
    if activate { v["activate"] = j_str("true") }
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    out["priceObj"] = price_val
    return ok_json(out)
  }
  // one_time_product
  let usage = "use <package>/<product id> {\"title\":\"Remove Ads\",\"description\":\"…\",\"region\":\"US\",\"price\":{\"currencyCode\":\"USD\",\"units\":\"2\",\"nanos\":990000000},\"activate\":true}"
  let parts = split_char(target, 0x2F)
  let fields = parse_json_obj(trimmed)
  if parts.length() != 2 || !gplay_is_package_name(parts[0]) || !gplay_is_product_id(parts[1]) || fields is None {
    return err_json(usage)
  }
  let f = fields.unwrap()
  let allowed = ["title", "description", "language", "region", "price", "activate", "purchaseOptionId"]
  let mut bad = false
  f.each(fn(k, _) { if !str_arr_contains(allowed, k) { bad = true } })
  if bad { return err_json("options are " + join_strings(allowed, ", ")) }
  let title = match json_str_opt(f, "title") {
    Some(s) if trim_js(s).length() > 0 && s.length() <= 55 => s
    _ => return err_json("title is the name buyers see, at most 55 characters")
  }
  let desc = match json_str_opt(f, "description") {
    Some(s) if trim_js(s).length() > 0 && s.length() <= 200 => s
    _ => return err_json("description is what buyers see, at most 200 characters")
  }
  let lang = match f.get("language") {
    None => "en-US"
    Some(Json::String(s)) if gplay_is_language(s) => s
    _ => return err_json("language is a BCP 47 code such as en-US")
  }
  let opt_id = match f.get("purchaseOptionId") {
    None => "buy"
    Some(Json::String(s)) if gplay_is_plan_or_option_id(s) => s
    _ => return err_json("purchaseOptionId is lowercase letters, digits and hyphens")
  }
  let (region, price_val, activate) = match gplay_validate_priced_fields(f) {
    Ok(r) => r
    Err(e) => return err_json(e)
  }
  let v : Map[String, Json] = Map([])
  v["packageName"] = j_str(parts[0])
  v["productId"] = j_str(parts[1])
  v["title"] = j_str(title)
  v["description"] = j_str(desc)
  v["language"] = j_str(lang)
  v["purchaseOptionId"] = j_str(opt_id)
  v["region"] = j_str(region)
  v["price"] = j_str(to_json_str(price_val))
  if activate { v["activate"] = j_str("true") }
  let out : Map[String, Json] = Map([])
  out["value"] = j_obj(v)
  out["priceObj"] = price_val
  ok_json(out)
}

///|
pub fn gplay_process_region_prices_json(region : String, price_json : String, converted_json : String) -> String {
  let price = parse_json_obj(price_json).unwrap_or(Map([]))
  let converted = parse_json_obj(converted_json).unwrap_or(Map([]))
  let converted_map = json_obj_or_empty(converted.get("convertedRegionPrices"))
  let regions : Array[Json] = []
  let mut home : Map[String, Json]? = None
  converted_map.each(fn(_, v) {
    let item = json_obj_or_empty(Some(v))
    let rc = json_text(item, "regionCode")
    if gplay_is_region(rc) {
      let entry : Map[String, Json] = Map([])
      item.each(fn(k, val) { entry[k] = val })
      if rc == region {
        entry["price"] = j_obj(price)
        home = Some(entry)
      }
      regions.push(j_obj(entry))
    }
  })
  let orig_home_curr = json_text(json_obj_or_empty(json_obj_or_empty(converted_map.get(region)).get("price")), "currencyCode")
  let wanted_curr = json_text(price, "currencyCode")
  if home is None || orig_home_curr != wanted_curr {
    return err_status_json(400, region + " is not a region Google Play sells in with " + wanted_curr + "; name the region the price is for")
  }
  let version = json_text(json_obj_or_empty(converted.get("regionVersion")), "version")
  let other = json_obj_or_empty(converted.get("convertedOtherRegionsPrice"))
  if regions.length() == 0 || version.length() == 0 || other.get("usdPrice") is None || other.get("eurPrice") is None {
    return err_status_json(502, "Google Play did not return converted region prices")
  }
  let out : Map[String, Json] = Map([])
  out["regions"] = j_arr(regions)
  out["home"] = j_obj(home.unwrap())
  out["version"] = j_str(version)
  out["other"] = j_obj(other)
  ok_json(out)
}

///|
pub fn gplay_project_tracks_json(is_edit : Bool, data_json : String) -> String {
  let out : Array[Json] = []
  if is_edit {
    let listed = parse_json_obj(data_json).unwrap_or(Map([]))
    for item in json_arr_opt(listed, "tracks").unwrap_or([]) {
      let tr = json_obj_or_empty(Some(item))
      let rels : Array[Json] = []
      for r in json_arr_opt(tr, "releases").unwrap_or([]) {
        let ro = json_obj_or_empty(Some(r))
        let proj : Map[String, Json] = Map([])
        match ro.get("name") { Some(v) => proj["name"] = v; None => () }
        match ro.get("status") { Some(v) => proj["status"] = v; None => () }
        match ro.get("versionCodes") { Some(v) => proj["versionCodes"] = v; None => () }
        match ro.get("userFraction") { Some(v) => proj["userFraction"] = v; None => () }
        rels.push(j_obj(proj))
      }
      let row : Map[String, Json] = Map([])
      match tr.get("track") { Some(v) => row["track"] = v; None => () }
      row["releases"] = j_arr(rels)
      out.push(j_obj(row))
    }
  } else {
    for item in parse_json_arr(data_json).unwrap_or([]) {
      let entry = json_obj_or_empty(Some(item))
      let listed = json_obj_or_empty(entry.get("listed"))
      let rels : Array[Json] = []
      for r in json_arr_opt(listed, "releases").unwrap_or([]) {
        let ro = json_obj_or_empty(Some(r))
        let state_raw = json_text(ro, "releaseLifecycleState")
        let state = str_replace_once(state_raw, "RELEASE_LIFECYCLE_STATE_", "")
        let vcs : Array[Json] = []
        for a in json_arr_opt(ro, "activeArtifacts").unwrap_or([]) {
          match json_obj_or_empty(Some(a)).get("versionCode") { Some(v) => vcs.push(v); None => () }
        }
        let proj : Map[String, Json] = Map([])
        match ro.get("releaseName") { Some(v) => proj["name"] = v; None => () }
        proj["state"] = j_str(state)
        proj["versionCodes"] = j_arr(vcs)
        rels.push(j_obj(proj))
      }
      let row : Map[String, Json] = Map([])
      row["track"] = entry.get("track").unwrap_or(j_str(""))
      row["releases"] = j_arr(rels)
      out.push(j_obj(row))
    }
  }
  to_json_str(j_arr(out))
}

///|
pub fn gplay_project_base_plans_json(region : String, subscription_json : String) -> String {
  let sub = parse_json_obj(subscription_json).unwrap_or(Map([]))
  let out : Array[Json] = []
  for item in json_arr_opt(sub, "basePlans").unwrap_or([]) {
    let plan = json_obj_or_empty(Some(item))
    let regions = json_arr_opt(plan, "regionalConfigs").unwrap_or([])
    let entry : Map[String, Json] = Map([])
    match plan.get("basePlanId") { Some(v) => entry["basePlanId"] = v; None => () }
    match plan.get("state") { Some(v) => entry["state"] = v; None => () }
    for kind in ["autoRenewingBasePlanType", "prepaidBasePlanType", "installmentsBasePlanType"] {
      match plan.get(kind) {
        Some(kv) => {
          entry["type"] = j_str(str_replace_once(kind, "BasePlanType", ""))
          match json_obj_or_empty(Some(kv)).get("billingPeriodDuration") {
            Some(p) => entry["period"] = p
            None => ()
          }
          break
        }
        None => ()
      }
    }
    entry["regions"] = j_int(regions.length())
    let mut region_price : Json = j_str("not sold in this region")
    for r in regions {
      let ro = json_obj_or_empty(Some(r))
      if json_str_opt(ro, "regionCode") == Some(region) {
        match ro.get("price") { Some(p) => region_price = p; None => () }
        break
      }
    }
    entry[region] = region_price
    out.push(j_obj(entry))
  }
  to_json_str(j_arr(out))
}

///|
// --- Google Play Operations ---

fn gplay_is_operation_name(s : String) -> Bool {
  let parts = split_char(s, 0x2E)
  if parts.length() < 2 || parts.length() > 7 { return false }
  if parts[0].length() == 0 || !is_lower(parts[0].code_unit_at(0).to_int()) { return false }
  for i = 1; i < parts[0].length(); i = i + 1 {
    if !is_alnum(parts[0].code_unit_at(i).to_int()) { return false }
  }
  for k = 1; k < parts.length(); k = k + 1 {
    let seg = parts[k]
    if seg.length() == 0 || !is_alpha(seg.code_unit_at(0).to_int()) { return false }
    for i = 1; i < seg.length(); i = i + 1 {
      if !is_alnum(seg.code_unit_at(i).to_int()) { return false }
    }
  }
  true
}

///|
pub fn gplay_ops_validate_envelope_json(
  target : String,
  known_op : Bool,
  text : String,
  max_input : Int,
  extra_keys_json : String,
) -> String {
  if !gplay_is_operation_name(target) || !known_op || text.length() > max_input {
    return err_json("name an operation from api_operations, then its JSON request (at most 16000 characters)")
  }
  let trimmed = trim_js(text)
  let raw = if trimmed.length() > 0 { trimmed } else { "{}" }
  let allowed : Array[String] = ["path", "query", "body", "select", "intent"]
  for item in parse_json_arr(extra_keys_json).unwrap_or([]) {
    match item { Json::String(s) => allowed.push(s); _ => () }
  }
  let fields = match parse_json_obj(raw) {
    Some(o) => o
    None => return err_json("use only " + join_strings(allowed, ", "))
  }
  let mut bad_key = false
  fields.each(fn(k, _) { if !str_arr_contains(allowed, k) { bad_key = true } })
  if bad_key { return err_json("use only " + join_strings(allowed, ", ")) }
  match fields.get("path") { None => (); Some(Json::Object(o)) if is_safe_obj_keys(o) => (); _ => return err_json("path and query must be JSON objects") }
  match fields.get("query") { None => (); Some(Json::Object(o)) if is_safe_obj_keys(o) => (); _ => return err_json("path and query must be JSON objects") }
  match fields.get("digest") { None => (); Some(Json::String(s)) if is_hex_lower_len(s, 64) => (); _ => return err_json("digest must be the SHA-256 from api_plan") }
  match fields.get("select") { None => (); Some(Json::String(s)) if trim_js(s).length() > 0 => (); _ => return err_json("select must be a projection string") }
  match fields.get("intent") { None => (); Some(Json::String(s)) if trim_js(s).length() > 0 && s.length() <= 240 => (); _ => return err_json("intent must be 1-240 characters") }
  let out : Map[String, Json] = Map([])
  out["fields"] = j_obj(fields)
  ok_json(out)
}

///|
pub fn gplay_ops_parse_schema_json(target : String, text : String) -> String {
  let sel = trim_js(text)
  if is_identifier_word(target, 1, 200, true) && is_selector_path(sel) {
    let v : Map[String, Json] = Map([])
    v["name"] = j_str(target)
    v["selector"] = j_str(sel)
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  err_json("name an operation or a schema, optionally followed by a dotted field path")
}

///|
pub fn gplay_ops_allows_missing_snapshot(method_str : String, query_json : String) -> Bool {
  if method_str == "PUT" { return true }
  if method_str != "PATCH" { return false }
  for item in parse_json_arr(query_json).unwrap_or([]) {
    match item {
      Json::Array(pair) if pair.length() >= 2 =>
        if pair[0] == Json::string("allowMissing") && pair[1] == Json::string("true") {
          return true
        }
      _ => ()
    }
  }
  false
}

///|
fn gplay_is_mime_type(s : String) -> Bool {
  let slash = str_index_of(s, "/", 0)
  if slash <= 0 || slash >= s.length() - 1 { return false }
  let left = slice_str(s, 0, slash)
  let right = slice_str(s, slash + 1, s.length())
  for i = 0; i < left.length(); i = i + 1 { if !is_lower(left.code_unit_at(i).to_int()) { return false } }
  for i = 0; i < right.length(); i = i + 1 {
    let cu = right.code_unit_at(i).to_int()
    if !is_lower(cu) && !is_digit(cu) && cu != 0x2E && cu != 0x2B && cu != 0x2D { return false }
  }
  true
}

///|
pub fn gplay_ops_validate_upload_json(
  has_size : Bool,
  size : Double,
  max_size : Double,
  content_type : String,
  accept_json : String,
) -> String {
  if !has_size || !is_safe_integer_d(size) || size <= 0.0 || size > max_size {
    return err_json("size must be the file's byte count, at most " + format_num_smart(max_size))
  }
  let accepts : Array[String] = []
  for item in parse_json_arr(accept_json).unwrap_or([]) {
    match item { Json::String(s) => accepts.push(s); _ => () }
  }
  let mut matched = false
  for acc in accepts {
    if acc == content_type {
      matched = true
      break
    }
    if str_ends_with(acc, "/*") &&
      str_starts_with(content_type, slice_str(acc, 0, acc.length() - 1)) &&
      gplay_is_mime_type(content_type) {
      matched = true
      break
    }
  }
  if !matched {
    return err_json("contentType must be one of " + join_strings(accepts, ", "))
  }
  ok_json(Map([]))
}

///|
pub fn gplay_ops_filter_rows_json(search : String, entries_json : String) -> String {
  let words = split_ws_nonempty(ascii_lower(search))
  let entries = parse_json_arr(entries_json).unwrap_or([])
  let out : Array[Json] = []
  for item in entries {
    let o = json_obj_or_empty(Some(item))
    let id = json_str_opt(o, "id").unwrap_or("")
    let method_str = json_str_opt(o, "method").unwrap_or("")
    let path = json_str_opt(o, "path").unwrap_or("")
    let hay = ascii_lower(id + " " + path)
    let mut matched = true
    for w in words {
      if !str_contains(hay, w) {
        matched = false
        break
      }
    }
    if matched {
      let cols : Array[String] = [id, method_str, str_replace_once(path, "/androidpublisher/v3/", "")]
      if json_bool_or(o, "upload", false) { cols.push("upload") }
      if json_bool_or(o, "deprecated", false) { cols.push("deprecated") }
      out.push(j_str(join_strings(cols, "\t")))
    }
  }
  to_json_str(j_arr(out))
}

///|
pub fn gplay_ops_plan_binding_message(
  has_snapshot : Bool,
  snapshot_id : String,
  before_is_null : Bool,
) -> String {
  if !has_snapshot {
    "There is no resource to snapshot; a repeated create may duplicate it."
  } else if before_is_null {
    "Target does not exist yet (" + snapshot_id + " returned 404); the digest binds its absence."
  } else {
    "The digest also binds the current " + snapshot_id + " state."
  }
}

///|
pub fn gplay_ops_parse_upload_error(status : Int, body : String) -> String {
  let msg = match parse_json_obj(body) {
    Some(o) => json_text(json_obj_or_empty(o.get("error")), "message")
    None => ""
  }
  let clipped = if msg.length() > 600 { slice_str(msg, 0, 600) } else { msg }
  "Google Play returned " + status.to_string() + (if clipped.length() > 0 { ": " + clipped } else { "" })
}

///|
pub fn asc_ops_validate_catalog_snapshot_json(snapshot_json : String) -> Bool {
  let source = match parse_json_obj(snapshot_json) {
    Some(o) => o
    None => return false
  }
  let allowed = ["operation", "path", "query"]
  let mut ok = true
  source.each(fn(k, _) { if !str_arr_contains(allowed, k) { ok = false } })
  if !ok { return false }
  let q = json_obj_or_empty(source.get("query"))
  q.each(fn(k, _) { if str_starts_with(k, "fields[") { ok = false } })
  ok
}
