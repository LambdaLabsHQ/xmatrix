///|
let default_hub_url_const : String = "https://xmatrix-hub.xmatrix.sh"

///|
let app_sign_in_finish_path_const : String = "/api/auth/app/finish"

///|
fn hex_upper_char(nibble : Int) -> Char {
  if nibble < 10 {
    Int::unsafe_to_char(0x30 + nibble)
  } else {
    Int::unsafe_to_char(0x41 + nibble - 10)
  }
}

///|
fn write_percent_byte(buf : StringBuilder, byte : Int) -> Unit {
  buf.write_char('%')
  buf.write_char(hex_upper_char((byte >> 4) & 0xF))
  buf.write_char(hex_upper_char(byte & 0xF))
}

///|
fn write_percent_utf8(buf : StringBuilder, cp : Int) -> Unit {
  if cp <= 0x7F {
    write_percent_byte(buf, cp)
  } else if cp <= 0x7FF {
    write_percent_byte(buf, 0xC0 | (cp >> 6))
    write_percent_byte(buf, 0x80 | (cp & 0x3F))
  } else if cp <= 0xFFFF {
    write_percent_byte(buf, 0xE0 | (cp >> 12))
    write_percent_byte(buf, 0x80 | ((cp >> 6) & 0x3F))
    write_percent_byte(buf, 0x80 | (cp & 0x3F))
  } else {
    write_percent_byte(buf, 0xF0 | (cp >> 18))
    write_percent_byte(buf, 0x80 | ((cp >> 12) & 0x3F))
    write_percent_byte(buf, 0x80 | ((cp >> 6) & 0x3F))
    write_percent_byte(buf, 0x80 | (cp & 0x3F))
  }
}

///|
fn is_uri_component_unreserved(c : Int) -> Bool {
  is_ascii_alnum(c) ||
  c == 0x2D ||
  c == 0x5F ||
  c == 0x2E ||
  c == 0x21 ||
  c == 0x7E ||
  c == 0x2A ||
  c == 0x27 ||
  c == 0x28 ||
  c == 0x29
}

///|
fn is_form_component_unreserved(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x2A || c == 0x2D || c == 0x2E || c == 0x5F
}

///|
fn encode_component_impl(input : String, form_mode : Bool) -> String {
  let len = input.length()
  let buf = StringBuilder()
  let mut i = 0
  while i < len {
    let cu = input.code_unit_at(i).to_int()
    if form_mode && cu == 0x20 {
      buf.write_char('+')
      i = i + 1
    } else if form_mode && is_form_component_unreserved(cu) {
      buf.write_char(Int::unsafe_to_char(cu))
      i = i + 1
    } else if !form_mode && is_uri_component_unreserved(cu) {
      buf.write_char(Int::unsafe_to_char(cu))
      i = i + 1
    } else if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let lo = input.code_unit_at(i + 1).to_int()
      if lo >= 0xDC00 && lo <= 0xDFFF {
        let cp = 0x10000 + ((cu - 0xD800) << 10) + (lo - 0xDC00)
        write_percent_utf8(buf, cp)
        i = i + 2
      } else {
        write_percent_utf8(buf, 0xFFFD)
        i = i + 1
      }
    } else if cu >= 0xD800 && cu <= 0xDFFF {
      write_percent_utf8(buf, 0xFFFD)
      i = i + 1
    } else {
      write_percent_utf8(buf, cu)
      i = i + 1
    }
  }
  buf.to_string()
}

///|
#export_name("encodeUriComponent")
pub fn encode_uri_component(input : String) -> String {
  encode_component_impl(input, false)
}

///|
#export_name("encodeFormComponent")
pub fn encode_form_component(input : String) -> String {
  encode_component_impl(input, true)
}

///|
/// Expand a route template of the form `/spaces/{0}/pages/{1}` with optional
/// raw (`{!0}`), optional encoded slash-segment (`{?1}`), or optional raw
/// slash-segment (`{?!1}`) placeholders.
#export_name("expandRouteTemplate")
pub fn expand_route_template(
  prefix : String,
  template : String,
  args : FixedArray[String],
) -> String {
  let buf = StringBuilder()
  buf.write_string(prefix)
  let len = template.length()
  let mut i = 0
  while i < len {
    let c = template.code_unit_at(i).to_int()
    if c == 0x7B {
      let mut j = i + 1
      while j < len && template.code_unit_at(j).to_int() != 0x7D {
        j = j + 1
      }
      if j < len {
        let mut p = i + 1
        let mut opt_slash = false
        let mut raw_mode = false
        if p < j && template.code_unit_at(p).to_int() == 0x3F {
          opt_slash = true
          p = p + 1
        }
        if p < j && template.code_unit_at(p).to_int() == 0x21 {
          raw_mode = true
          p = p + 1
        }
        let mut idx = 0
        let mut valid_idx = p < j
        while p < j {
          let dc = template.code_unit_at(p).to_int()
          if is_ascii_digit(dc) {
            idx = idx * 10 + (dc - 0x30)
          } else {
            valid_idx = false
          }
          p = p + 1
        }
        if valid_idx && idx < args.length() {
          let val = args[idx]
          if opt_slash {
            if val.length() > 0 {
              buf.write_char('/')
              if raw_mode {
                buf.write_string(val)
              } else {
                buf.write_string(encode_uri_component(val))
              }
            }
          } else if raw_mode {
            buf.write_string(val)
          } else {
            buf.write_string(encode_uri_component(val))
          }
          i = j + 1
          continue
        }
      }
    }
    buf.write_string(slice_str(template, i, i + 1))
    i = i + 1
  }
  buf.to_string()
}

///|
#export_name("buildCompletionRoute")
pub fn build_completion_route(
  api : String,
  space_id : String,
  provider_id : String,
  source : String,
  channel_id : String,
  parent : String,
) -> String {
  let base = api +
    "/spaces/" +
    encode_uri_component(space_id) +
    "/app-connections/" +
    encode_uri_component(provider_id) +
    "/completion?source=" +
    encode_uri_component(source) +
    "&channelId=" +
    encode_uri_component(channel_id)
  if parent.length() > 0 {
    base + "&parent=" + encode_uri_component(parent)
  } else {
    base
  }
}

///|
#export_name("buildGithubAppInstallRoute")
pub fn build_github_app_install_route(
  api : String,
  space_id : String,
  mode : String,
  installation_id : String,
) -> String {
  let buf = StringBuilder()
  buf.write_string(api)
  buf.write_string("/apps/github/install?spaceId=")
  buf.write_string(encode_form_component(space_id))
  if mode.length() > 0 {
    buf.write_string("&mode=")
    buf.write_string(encode_form_component(mode))
  }
  if installation_id.length() > 0 {
    buf.write_string("&installationId=")
    buf.write_string(encode_form_component(installation_id))
  }
  buf.to_string()
}

///|
#export_name("buildSpaceAppConnectionsRoute")
pub fn build_space_app_connections_route(
  api : String,
  space_id : String,
  channel_id : String,
) -> String {
  let base = api + "/spaces/" + encode_uri_component(space_id) + "/app-connections"
  if channel_id.length() > 0 {
    base + "?channelId=" + encode_uri_component(channel_id)
  } else {
    base
  }
}

///|
#export_name("buildWebProxyAgentInstanceRoute")
pub fn build_web_proxy_agent_instance_route(
  space_id : String,
  channel_id : String,
  instance_id : String,
) -> String {
  "/api/xmatrix/agent-instances/" +
  encode_uri_component(instance_id) +
  "?spaceId=" +
  encode_uri_component(space_id) +
  "&channelId=" +
  encode_uri_component(channel_id)
}

///|
#export_name("defaultHubUrl")
pub fn default_hub_url() -> String {
  default_hub_url_const
}

///|
#export_name("appSignInFinishPath")
pub fn app_sign_in_finish_path() -> String {
  app_sign_in_finish_path_const
}

///|
#export_name("normalizeHubUrl")
pub fn normalize_hub_url(input : String) -> String {
  let raw = if input.length() == 0 { default_hub_url_const } else { input }
  let value = trim_end_char(trim_js(raw), 0x2F)
  let converted = if value.has_prefix("ws://") {
    "http://" + slice_str(value, 5, value.length())
  } else if value.has_prefix("wss://") {
    "https://" + slice_str(value, 6, value.length())
  } else {
    value
  }
  if converted.has_suffix("/ws") {
    slice_str(converted, 0, converted.length() - 3)
  } else {
    converted
  }
}

///|
fn parse_ascii_http_origin(normalized : String) -> (String, String)? {
  let (scheme, rest_start) = if starts_with_ascii_ci(normalized, 0, "https://") {
    ("https:", 8)
  } else if starts_with_ascii_ci(normalized, 0, "http://") {
    ("http:", 7)
  } else {
    return None
  }
  let len = normalized.length()
  let mut auth_end = rest_start
  while auth_end < len {
    let c = normalized.code_unit_at(auth_end).to_int()
    if c == 0x2F || c == 0x3F || c == 0x23 || c == 0x5C {
      break
    }
    auth_end = auth_end + 1
  }
  let authority = slice_str(normalized, rest_start, auth_end)
  if authority.length() == 0 {
    return None
  }
  // Fall back to host URL parser for userinfo, IPv6, or non-ASCII (IDNA).
  for i = 0; i < authority.length(); i = i + 1 {
    let c = authority.code_unit_at(i).to_int()
    if c == 0x40 || c == 0x5B || c == 0x5D || c <= 0x20 || c >= 0x7F {
      return None
    }
  }
  let mut colon = -1
  for i = 0; i < authority.length(); i = i + 1 {
    if authority.code_unit_at(i).to_int() == 0x3A {
      if colon != -1 {
        return None
      }
      colon = i
    }
  }
  let raw_host = if colon >= 0 {
    slice_str(authority, 0, colon)
  } else {
    authority
  }
  if raw_host.length() == 0 {
    return None
  }
  for i = 0; i < raw_host.length(); i = i + 1 {
    let c = raw_host.code_unit_at(i).to_int()
    if !(is_ascii_alnum(c) || c == 0x2D || c == 0x2E) {
      return None
    }
  }
  let host = to_ascii_lower(raw_host)
  let port_suffix = if colon >= 0 {
    let raw_port = slice_str(authority, colon + 1, authority.length())
    if raw_port.length() == 0 {
      ""
    } else {
      let mut port_val = 0
      for i = 0; i < raw_port.length(); i = i + 1 {
        let c = raw_port.code_unit_at(i).to_int()
        if !is_ascii_digit(c) {
          return None
        }
        port_val = port_val * 10 + (c - 0x30)
        if port_val > 65535 {
          return None
        }
      }
      if (scheme == "https:" && port_val == 443) ||
        (scheme == "http:" && port_val == 80) {
        ""
      } else {
        ":" + port_val.to_string()
      }
    }
  } else {
    ""
  }
  Some((scheme, host + port_suffix))
}

///|
#export_name("deriveHumanConnectionUrlFast")
pub fn derive_human_connection_url_fast(hub_url : String) -> String? {
  let normalized = normalize_hub_url(hub_url)
  match parse_ascii_http_origin(normalized) {
    Some((scheme, hostport)) => {
      let ws_scheme = if scheme == "https:" { "wss:" } else { "ws:" }
      Some(ws_scheme + "//" + hostport + "/ws/humans")
    }
    None => None
  }
}

///|
fn is_simple_absolute_route(route : String) -> Bool {
  let len = route.length()
  if len == 0 || route.code_unit_at(0).to_int() != 0x2F {
    return false
  }
  if len >= 2 && route.code_unit_at(1).to_int() == 0x2F {
    return false
  }
  let mut i = 0
  while i < len {
    let c = route.code_unit_at(i).to_int()
    if c == 0x3F || c == 0x23 {
      break
    }
    if c <= 0x20 || c >= 0x7F || c == 0x5C {
      return false
    }
    if c == 0x2E &&
      (i == 0 || route.code_unit_at(i - 1).to_int() == 0x2F) {
      let next = if i + 1 < len { route.code_unit_at(i + 1).to_int() } else { 0 }
      if next == 0 || next == 0x2F || next == 0x3F || next == 0x23 {
        return false
      }
      if next == 0x2E {
        let next2 = if i + 2 < len {
          route.code_unit_at(i + 2).to_int()
        } else {
          0
        }
        if next2 == 0 || next2 == 0x2F || next2 == 0x3F || next2 == 0x23 {
          return false
        }
      }
    }
    i = i + 1
  }
  // Check query/hash characters are printable ASCII without spaces/control
  while i < len {
    let c = route.code_unit_at(i).to_int()
    if c <= 0x20 || c >= 0x7F {
      return false
    }
    i = i + 1
  }
  true
}

///|
#export_name("withRouteFast")
pub fn with_route_fast(base_url : String, route : String) -> String? {
  if !is_simple_absolute_route(route) {
    return None
  }
  let normalized = normalize_hub_url(base_url)
  match parse_ascii_http_origin(normalized) {
    Some((scheme, hostport)) => Some(scheme + "//" + hostport + route)
    None => None
  }
}
