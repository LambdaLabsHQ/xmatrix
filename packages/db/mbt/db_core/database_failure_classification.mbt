///|
pub(all) struct DatabaseDriverMessageSpecRow {
  message : String
  code : String
  driver_reason : String?
  provider_reason : String?
  retryable_plain_message : Bool
}

///|
pub(all) struct DatabaseFailureCodeTables {
  transport_codes : FixedArray[String]
  capacity_codes : FixedArray[String]
  transaction_conflict_codes : FixedArray[String]
  connectivity_codes : FixedArray[String]
  retryable_network_codes : FixedArray[String]
  evidence_codes : FixedArray[String]
}

///|
fn is_sqlstate_class_08_normalized(norm : String) -> Bool {
  if norm.length() != 5 {
    return false
  }
  if norm.code_unit_at(0).to_int() != 0x30 ||
    norm.code_unit_at(1).to_int() != 0x38 {
    return false
  }
  for i = 2; i < 5; i = i + 1 {
    let c = norm.code_unit_at(i).to_int()
    if !is_ascii_digit(c) && !is_ascii_upper(c) {
      return false
    }
  }
  true
}

///|
fn is_transport_code_normalized(norm : String) -> Bool {
  match norm {
    "ECONNREFUSED"
    | "ECONNRESET"
    | "EHOSTUNREACH"
    | "ENETDOWN"
    | "ENETUNREACH"
    | "ENOTFOUND"
    | "EPIPE"
    | "ETIMEDOUT"
    | "QUERY_READ_TIMEOUT"
    | "CONNECTION_TERMINATED"
    | "CONNECTION_UNUSABLE"
    | "CONNECT_TIMEOUT" => true
    _ => false
  }
}

///|
fn is_capacity_code_normalized(norm : String) -> Bool {
  norm == "53300" || norm == "57P03"
}

///|
fn is_transaction_conflict_code_normalized(norm : String) -> Bool {
  norm == "40001" || norm == "40P01"
}

///|
fn is_retryable_network_code_normalized(norm : String) -> Bool {
  is_transport_code_normalized(norm) ||
  norm == "DATABASE_COMMIT_UNKNOWN" ||
  norm == "DATABASE_CIRCUIT_OPEN"
}

///|
fn is_evidence_code_exact(code : String) -> Bool {
  is_retryable_network_code_normalized(code) ||
  code == "DATABASE_CONTRACT_ERROR" ||
  code == "DATABASE_ROW_LIMIT_EXCEEDED" ||
  code == "BINDING_UNAVAILABLE" ||
  code == "DATABASE_ERROR"
}

///|
fn driver_spec_for_message(message : String) -> DatabaseDriverMessageSpecRow? {
  match message {
    "Query read timeout" =>
      Some({
        message,
        code: "QUERY_READ_TIMEOUT",
        driver_reason: None,
        provider_reason: None,
        retryable_plain_message: true,
      })
    "Connection terminated" =>
      Some({
        message,
        code: "CONNECTION_TERMINATED",
        driver_reason: Some("pg_connection_terminated"),
        provider_reason: None,
        retryable_plain_message: false,
      })
    "Connection terminated unexpectedly" =>
      Some({
        message,
        code: "CONNECTION_TERMINATED",
        driver_reason: Some("pg_connection_terminated_unexpectedly"),
        provider_reason: None,
        retryable_plain_message: true,
      })
    "Egress connection severed outside of Hyperdrive" =>
      Some({
        message,
        code: "CONNECTION_TERMINATED",
        driver_reason: Some("hyperdrive_egress_severed"),
        provider_reason: None,
        retryable_plain_message: false,
      })
    "Client has encountered a connection error and is not queryable" =>
      Some({
        message,
        code: "CONNECTION_UNUSABLE",
        driver_reason: None,
        provider_reason: None,
        retryable_plain_message: true,
      })
    "Client was closed and is not queryable" =>
      Some({
        message,
        code: "CONNECTION_UNUSABLE",
        driver_reason: None,
        provider_reason: None,
        retryable_plain_message: true,
      })
    "Connection terminated due to connection timeout" =>
      Some({
        message,
        code: "CONNECT_TIMEOUT",
        driver_reason: None,
        provider_reason: None,
        retryable_plain_message: true,
      })
    "timeout exceeded when trying to connect" =>
      Some({
        message,
        code: "CONNECT_TIMEOUT",
        driver_reason: None,
        provider_reason: None,
        retryable_plain_message: true,
      })
    "Timed out while waiting for an open slot in the pool." =>
      Some({
        message,
        code: "CONNECT_TIMEOUT",
        driver_reason: None,
        provider_reason: None,
        retryable_plain_message: false,
      })
    "Failed to acquire a connection from the pool." =>
      Some({
        message,
        code: "CONNECT_TIMEOUT",
        driver_reason: None,
        provider_reason: Some("hyperdrive_pool_acquire"),
        retryable_plain_message: false,
      })
    "Server connection attempt failed: connection_refused" =>
      Some({
        message,
        code: "ECONNREFUSED",
        driver_reason: None,
        provider_reason: Some("hyperdrive_connection_refused"),
        retryable_plain_message: false,
      })
    "Internal error." =>
      Some({
        message,
        code: "58000",
        driver_reason: None,
        provider_reason: Some("hyperdrive_internal"),
        retryable_plain_message: false,
      })
    _ => None
  }
}

///|
#export_name("databaseDriverErrorSpecs")
pub fn database_driver_error_specs() -> FixedArray[DatabaseDriverMessageSpecRow] {
  let messages : FixedArray[String] = [
    "Query read timeout",
    "Connection terminated",
    "Connection terminated unexpectedly",
    "Egress connection severed outside of Hyperdrive",
    "Client has encountered a connection error and is not queryable",
    "Client was closed and is not queryable",
    "Connection terminated due to connection timeout",
    "timeout exceeded when trying to connect",
    "Timed out while waiting for an open slot in the pool.",
    "Failed to acquire a connection from the pool.",
    "Server connection attempt failed: connection_refused",
    "Internal error.",
  ]
  let out : Array[DatabaseDriverMessageSpecRow] = []
  for i = 0; i < messages.length(); i = i + 1 {
    match driver_spec_for_message(messages[i]) {
      Some(spec) => out.push(spec)
      None => ()
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("databaseFailureCodeTables")
pub fn database_failure_code_tables() -> DatabaseFailureCodeTables {
  let transport : FixedArray[String] = [
    "ECONNREFUSED",
    "ECONNRESET",
    "EHOSTUNREACH",
    "ENETDOWN",
    "ENETUNREACH",
    "ENOTFOUND",
    "EPIPE",
    "ETIMEDOUT",
    "QUERY_READ_TIMEOUT",
    "CONNECTION_TERMINATED",
    "CONNECTION_UNUSABLE",
    "CONNECT_TIMEOUT",
  ]
  let capacity : FixedArray[String] = ["53300", "57P03"]
  let conflict : FixedArray[String] = ["40001", "40P01"]
  let connectivity : FixedArray[String] = [
    "ECONNREFUSED",
    "ECONNRESET",
    "EHOSTUNREACH",
    "ENETDOWN",
    "ENETUNREACH",
    "ENOTFOUND",
    "EPIPE",
    "ETIMEDOUT",
    "QUERY_READ_TIMEOUT",
    "CONNECTION_TERMINATED",
    "CONNECTION_UNUSABLE",
    "CONNECT_TIMEOUT",
    "53300",
    "57P03",
  ]
  let retryable_network : FixedArray[String] = [
    "ECONNREFUSED",
    "ECONNRESET",
    "EHOSTUNREACH",
    "ENETDOWN",
    "ENETUNREACH",
    "ENOTFOUND",
    "EPIPE",
    "ETIMEDOUT",
    "QUERY_READ_TIMEOUT",
    "CONNECTION_TERMINATED",
    "CONNECTION_UNUSABLE",
    "CONNECT_TIMEOUT",
    "DATABASE_COMMIT_UNKNOWN",
    "DATABASE_CIRCUIT_OPEN",
  ]
  let evidence : FixedArray[String] = [
    "ECONNREFUSED",
    "ECONNRESET",
    "EHOSTUNREACH",
    "ENETDOWN",
    "ENETUNREACH",
    "ENOTFOUND",
    "EPIPE",
    "ETIMEDOUT",
    "QUERY_READ_TIMEOUT",
    "CONNECTION_TERMINATED",
    "CONNECTION_UNUSABLE",
    "CONNECT_TIMEOUT",
    "DATABASE_COMMIT_UNKNOWN",
    "DATABASE_CIRCUIT_OPEN",
    "DATABASE_CONTRACT_ERROR",
    "DATABASE_ROW_LIMIT_EXCEEDED",
    "BINDING_UNAVAILABLE",
    "DATABASE_ERROR",
  ]
  {
    transport_codes: transport,
    capacity_codes: capacity,
    transaction_conflict_codes: conflict,
    connectivity_codes: connectivity,
    retryable_network_codes: retryable_network,
    evidence_codes: evidence,
  }
}

///|
#export_name("isSqlstateClass08")
pub fn is_sqlstate_class_08(code : String) -> Bool {
  is_sqlstate_class_08_normalized(ascii_to_upper(trim_js(code)))
}

///|
#export_name("isDatabaseConnectivityCode")
pub fn is_database_connectivity_code(code : String) -> Bool {
  let norm = ascii_to_upper(trim_js(code))
  is_transport_code_normalized(norm) ||
  is_capacity_code_normalized(norm) ||
  is_sqlstate_class_08_normalized(norm)
}

///|
#export_name("isDatabaseTransportCode")
pub fn is_database_transport_code(code : String) -> Bool {
  let norm = ascii_to_upper(trim_js(code))
  is_transport_code_normalized(norm) || is_sqlstate_class_08_normalized(norm)
}

///|
#export_name("isDatabaseRetryableEvidenceCode")
pub fn is_database_retryable_evidence_code(code : String) -> Bool {
  let norm = ascii_to_upper(trim_js(code))
  is_retryable_network_code_normalized(norm) ||
  is_capacity_code_normalized(norm) ||
  is_transaction_conflict_code_normalized(norm) ||
  is_sqlstate_class_08_normalized(norm)
}

///|
#export_name("classifyHyperdriveProviderReasonFields")
pub fn classify_hyperdrive_provider_reason_fields(
  is_error : Bool,
  supplied_code : String?,
  message : String,
) -> String? {
  if !is_error {
    return None
  }
  match supplied_code {
    Some(code) if code != "58000" => return None
    _ => ()
  }
  match driver_spec_for_message(message) {
    Some(spec) => spec.provider_reason
    None => None
  }
}

///|
#export_name("isRetryablePlainDatabaseDriverMessage")
pub fn is_retryable_plain_database_driver_message(message : String) -> Bool {
  match driver_spec_for_message(message) {
    Some(spec) => spec.retryable_plain_message
    None => false
  }
}

///|
#export_name("classifyDatabaseErrorCodeFields")
pub fn classify_database_error_code_fields(
  is_error : Bool,
  supplied_code : String?,
  message : String,
  fallback : String,
) -> String {
  let bounded_supplied = match supplied_code {
    Some(code) if code.length() <= 80 => Some(code)
    _ => None
  }
  if is_error {
    let allow_driver_override = match bounded_supplied {
      None => true
      Some(code) => code == "58000"
    }
    if allow_driver_override {
      match driver_spec_for_message(message) {
        Some(spec) => return spec.code
        None => ()
      }
    }
  }
  match bounded_supplied {
    Some(code) => code
    None => fallback
  }
}

///|
fn driver_termination_reason_for_message(message : String) -> String? {
  match message {
    "Connection terminated" => Some("pg_connection_terminated")
    "Connection terminated unexpectedly" =>
      Some("pg_connection_terminated_unexpectedly")
    "Egress connection severed outside of Hyperdrive" =>
      Some("hyperdrive_egress_severed")
    _ => None
  }
}

///|
fn is_valid_driver_termination_reason(reason : String) -> Bool {
  reason == "pg_connection_terminated" ||
  reason == "pg_connection_terminated_unexpectedly" ||
  reason == "hyperdrive_egress_severed"
}
