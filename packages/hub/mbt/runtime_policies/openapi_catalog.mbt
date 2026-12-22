///|
const OPENAPI_MAX_OUTPUT_MBT : Int = 12000

///|
const OPENAPI_MAX_DEPTH_MBT : Int = 24

///|
#export_name("isOpenApiSecretKey")
pub fn is_openapi_secret_key(key : String) -> Bool {
  let lower = ascii_to_lower(key)
  str_contains(lower, "password") ||
  str_contains(lower, "privatekey") ||
  str_contains(lower, "authorization") ||
  str_contains(lower, "cookie") ||
  str_contains(lower, "secret") ||
  str_contains(lower, "apikey") ||
  str_contains(lower, "accesstoken") ||
  str_contains(lower, "refreshtoken")
}

///|
fn is_openapi_extra_secret_key(key : String) -> Bool {
  key == "demoAccountName" || key == "demoAccountPassword" || key == "reviewNote"
}

///|
fn validate_openapi_secrets_val(
  j : Json,
  message : String,
  depth : Int,
) -> String? {
  if depth > OPENAPI_MAX_DEPTH_MBT {
    return Some("The request is too deeply nested")
  }
  match j {
    Array(arr) => {
      for i = 0; i < arr.length(); i = i + 1 {
        match validate_openapi_secrets_val(arr[i], message, depth + 1) {
          Some(err) => return Some(err)
          None => ()
        }
      }
      None
    }
    Object(m) => {
      for key, child in m {
        if is_forbidden_object_key(key) {
          return Some("Invalid object field")
        }
        if is_openapi_secret_key(key) ||
           key == "demoAccountName" ||
           key == "demoAccountPassword" {
          return Some(message)
        }
        match validate_openapi_secrets_val(child, message, depth + 1) {
          Some(err) => return Some(err)
          None => ()
        }
      }
      None
    }
    _ => None
  }
}

///|
#export_name("validateOpenApiNoSecretsJson")
pub fn validate_openapi_no_secrets_json(
  valueJson : String,
  message : String,
  depth : Int,
) -> String? {
  if depth > OPENAPI_MAX_DEPTH_MBT {
    return Some("The request is too deeply nested")
  }
  match parse_json_opt(valueJson) {
    Some(j) => validate_openapi_secrets_val(j, message, depth)
    None => None
  }
}

///|
fn json_text_value(j : Json?) -> String {
  match j {
    Some(String(s)) => trim_js(s)
    Some(Number(n, ..)) => if is_finite_double(n) { Json::number(n).stringify() } else { "" }
    _ => ""
  }
}

///|
fn strip_openapi_secrets_val(
  j : Json,
  strip_review_details : Bool,
  depth : Int,
) -> Json {
  if depth > OPENAPI_MAX_DEPTH_MBT {
    return Json::string("[depth limit]")
  }
  match j {
    Array(arr) => {
      let out : Array[Json] = []
      for i = 0; i < arr.length(); i = i + 1 {
        out.push(strip_openapi_secrets_val(arr[i], strip_review_details, depth + 1))
      }
      Json::array(out)
    }
    Object(m) => {
      let row_type = json_text_value(m.get("type"))
      let review = strip_review_details &&
        (row_type == "appStoreReviewDetails" || row_type == "betaAppReviewDetails")
      let out : Map[String, Json] = Map([])
      for key, child in m {
        if is_openapi_secret_key(key) || is_openapi_extra_secret_key(key) {
          continue
        }
        if review && key == "attributes" {
          let filtered : Map[String, Json] = Map([])
          match child {
            Object(cm) =>
              for name, cv in cm {
                if name != "notes" && !str_starts_with(name, "contact") {
                  filtered[name] = cv
                }
              }
            _ => ()
          }
          out[key] = strip_openapi_secrets_val(
            Json::object(filtered),
            strip_review_details,
            depth + 1,
          )
        } else {
          out[key] = strip_openapi_secrets_val(child, strip_review_details, depth + 1)
        }
      }
      Json::object(out)
    }
    _ => j
  }
}

///|
#export_name("stripOpenApiSecretsJson")
pub fn strip_openapi_secrets_json(
  valueJson : String,
  stripReviewDetails : Bool,
  depth : Int,
) -> String {
  if depth > OPENAPI_MAX_DEPTH_MBT {
    return json_string_literal("[depth limit]")
  }
  match parse_json_opt(valueJson) {
    Some(j) => compact_json_stringify(strip_openapi_secrets_val(j, stripReviewDetails, depth))
    None => "null"
  }
}

///|
#export_name("formatOpenApiOutputText")
pub fn format_openapi_output_text(
  hasValue : Bool,
  cleanedJson : String,
  emptyFallback : String,
) -> String {
  let formatted = if !hasValue {
    emptyFallback
  } else {
    match parse_json_opt(cleanedJson) {
      Some(j) => pretty_json_stringify(j)
      None => emptyFallback
    }
  }
  let bounded = if formatted.length() <= OPENAPI_MAX_OUTPUT_MBT {
    formatted
  } else {
    slice_str(formatted, 0, OPENAPI_MAX_OUTPUT_MBT) +
    "\n[output truncated; narrow with select or a smaller page]"
  }
  quote_retrieved_text_mbt(bounded)
}

///|
#export_name("splitOpenApiSchemaSelector")
pub fn split_openapi_schema_selector(selector : String?) -> FixedArray[String] {
  match selector {
    None => []
    Some(s) => {
      let raw = split_char(s, 0x2E)
      let out : Array[String] = []
      for i = 0; i < raw.length(); i = i + 1 {
        if raw[i].length() > 0 {
          out.push(raw[i])
        }
      }
      FixedArray::from_array(out)
    }
  }
}

///|
#export_name("formatOpenApiOperationList")
pub fn format_openapi_operation_list(
  header : String,
  lines : FixedArray[String],
  narrowHint : String,
  limit : Int,
) -> String {
  let take = if lines.length() < limit { lines.length() } else { limit }
  let kept : Array[String] = []
  for i = 0; i < take; i = i + 1 {
    kept.push(lines[i])
  }
  let suffix = if lines.length() > limit {
    "\n[showing " + limit.to_string() + "; " + narrowHint + "]"
  } else {
    ""
  }
  let body = join_strs(kept, "\n") + suffix
  header + "\n" + quote_retrieved_text_mbt(body)
}
