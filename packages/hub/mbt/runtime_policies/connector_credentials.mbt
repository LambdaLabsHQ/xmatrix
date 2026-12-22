///|
pub(all) struct MbtConnectorAppPolicyDbConfig {
  ok : Bool
  error : String
  connectionString : String
  shardId : String
  applicationName : String
  hasConnectTimeoutMs : Bool
  connectTimeoutMs : Int
  statementTimeoutMs : Int
  transactionTimeoutMs : Int
  lockTimeoutMs : Int
}

///|
const BASE64URL_ALPHABET : String = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"

///|
#export_name("encodeConnectorSecretBase64Url")
pub fn encode_connector_secret_base64url(bytes : Bytes) -> String {
  let len = bytes.length()
  let buf = StringBuilder()
  let mut i = 0
  while i < len {
    let b0 = bytes[i].to_int()
    let has1 = i + 1 < len
    let has2 = i + 2 < len
    let b1 = if has1 { bytes[i + 1].to_int() } else { 0 }
    let b2 = if has2 { bytes[i + 2].to_int() } else { 0 }
    let triple = (b0 << 16) | (b1 << 8) | b2
    buf.write_char(Int::unsafe_to_char(cu_at(BASE64URL_ALPHABET, (triple >> 18) & 0x3F)))
    buf.write_char(Int::unsafe_to_char(cu_at(BASE64URL_ALPHABET, (triple >> 12) & 0x3F)))
    if has1 {
      buf.write_char(Int::unsafe_to_char(cu_at(BASE64URL_ALPHABET, (triple >> 6) & 0x3F)))
    }
    if has2 {
      buf.write_char(Int::unsafe_to_char(cu_at(BASE64URL_ALPHABET, triple & 0x3F)))
    }
    i = i + 3
  }
  buf.to_string()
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
fn write_pct_byte(buf : StringBuilder, b : Int) -> Unit {
  buf.write_char('%')
  buf.write_char(hex_digit_upper((b >> 4) & 0xF))
  buf.write_char(hex_digit_upper(b & 0xF))
}

///|
fn encode_uri_component_mbt(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  let mut i = 0
  while i < len {
    let c = cu_at(s, i)
    if c <= 0x7F {
      if is_uri_component_unreserved(c) {
        buf.write_char(Int::unsafe_to_char(c))
      } else {
        write_pct_byte(buf, c)
      }
      i = i + 1
    } else if c <= 0x7FF {
      write_pct_byte(buf, 0xC0 | (c >> 6))
      write_pct_byte(buf, 0x80 | (c & 0x3F))
      i = i + 1
    } else if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
      let lo = cu_at(s, i + 1)
      if lo >= 0xDC00 && lo <= 0xDFFF {
        let cp = 0x10000 + ((c - 0xD800) << 10) + (lo - 0xDC00)
        write_pct_byte(buf, 0xF0 | (cp >> 18))
        write_pct_byte(buf, 0x80 | ((cp >> 12) & 0x3F))
        write_pct_byte(buf, 0x80 | ((cp >> 6) & 0x3F))
        write_pct_byte(buf, 0x80 | (cp & 0x3F))
        i = i + 2
      } else {
        write_pct_byte(buf, 0xEF)
        write_pct_byte(buf, 0xBF)
        write_pct_byte(buf, 0xBD)
        i = i + 1
      }
    } else {
      write_pct_byte(buf, 0xE0 | (c >> 12))
      write_pct_byte(buf, 0x80 | ((c >> 6) & 0x3F))
      write_pct_byte(buf, 0x80 | (c & 0x3F))
      i = i + 1
    }
  }
  buf.to_string()
}

///|
#export_name("buildConnectorIngressUrl")
pub fn build_connector_ingress_url(
  origin : String,
  providerId : String,
  spaceId : String,
  ingressKey : String,
) -> String {
  let mut end = origin.length()
  while end > 0 && cu_at(origin, end - 1) == 0x2F {
    end = end - 1
  }
  let base = slice_str(origin, 0, end)
  base +
  "/api/connectors/" +
  encode_uri_component_mbt(providerId) +
  "/events/" +
  encode_uri_component_mbt(spaceId) +
  "/" +
  encode_uri_component_mbt(ingressKey)
}

///|
#export_name("connectorAppPolicyDbConfig")
pub fn connector_app_policy_db_config(
  connectionString : String?,
  shardIdRaw : String?,
  receipt : Bool,
) -> MbtConnectorAppPolicyDbConfig {
  let conn = match connectionString {
    Some(s) => s
    None => ""
  }
  let shard = match shardIdRaw {
    Some(s) => trim_js(s)
    None => ""
  }
  if conn.length() == 0 || shard.length() == 0 {
    return {
      ok: false,
      error: "Connectors require the PostgreSQL App policy authority",
      connectionString: "",
      shardId: "",
      applicationName: "",
      hasConnectTimeoutMs: false,
      connectTimeoutMs: 0,
      statementTimeoutMs: 0,
      transactionTimeoutMs: 0,
      lockTimeoutMs: 0,
    }
  }
  if receipt {
    {
      ok: true,
      error: "",
      connectionString: conn,
      shardId: shard,
      applicationName: "xmatrix-hub-connectors",
      hasConnectTimeoutMs: true,
      connectTimeoutMs: 200,
      statementTimeoutMs: 200,
      transactionTimeoutMs: 600,
      lockTimeoutMs: 50,
    }
  } else {
    {
      ok: true,
      error: "",
      connectionString: conn,
      shardId: shard,
      applicationName: "xmatrix-hub-connectors",
      hasConnectTimeoutMs: false,
      connectTimeoutMs: 0,
      statementTimeoutMs: 5000,
      transactionTimeoutMs: 10000,
      lockTimeoutMs: 2000,
    }
  }
}
