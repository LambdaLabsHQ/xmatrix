///| Pure Hub transport planning and hop/renewal/response policy decisions.

///|
pub(all) struct MbtHubTransportAttemptInput {
  hasWindow : Bool
  isStringInput : Bool
  hasNonStringBody : Bool
  hasApiPath : Bool
  methodName : String
  transport : String
  hasToken : Bool
  admitted : Bool
  isExtension : Bool
  edgeAvailable : Bool
  tokenExpired : Bool
}

///|
pub(all) struct MbtHubTransportPlan {
  mode : String
  reason : String
  transport : String
  preRenew : Bool
  hops : FixedArray[String]
}

///|
pub(all) struct MbtHubHopResponseDecision {
  outcome : String
  hasStatus : Bool
  status : Int
}

///|
#export_name("planHubTransportAttempt")
pub fn plan_hub_transport_attempt(
  input : MbtHubTransportAttemptInput,
) -> MbtHubTransportPlan {
  let empty_hops : FixedArray[String] = []
  let web_plan = fn(reason : String) -> MbtHubTransportPlan {
    {
      mode: "web",
      reason,
      transport: "",
      preRenew: false,
      hops: empty_hops,
    }
  }
  if !input.hasWindow {
    return web_plan("ssr")
  }
  if !input.isStringInput {
    return web_plan("non_string_input")
  }
  if input.hasNonStringBody {
    return web_plan("streaming_body")
  }
  if !input.hasApiPath {
    return web_plan("unmapped_path")
  }
  let valid_transport = input.transport == "read" ||
    input.transport == "command" ||
    (input.transport == "direct" && input.methodName == "GET")
  if !valid_transport {
    return web_plan("non_bearer_transport")
  }
  if !input.hasToken {
    return web_plan("missing_token")
  }
  if !input.admitted {
    return web_plan("unadmitted")
  }
  let use_edge = !input.isExtension &&
    input.transport != "direct" &&
    input.edgeAvailable
  let hops : FixedArray[String] = if use_edge {
    ["edge", "direct"]
  } else {
    ["direct"]
  }
  {
    mode: "hub",
    reason: "",
    transport: input.transport,
    preRenew: !input.isExtension && input.tokenExpired,
    hops,
  }
}

///|
#export_name("decideHubRenewalOutcome")
pub fn decide_hub_renewal_outcome(result : String) -> String {
  if result == "aborted" {
    "abort"
  } else if result == "renewed" {
    "proceed"
  } else {
    "fallback_web_and_notify"
  }
}

///|
#export_name("decideHubHopError")
pub fn decide_hub_hop_error(transport : String, aborted : Bool) -> String {
  if aborted || transport == "command" {
    "rethrow"
  } else {
    "next_hop"
  }
}

///|
#export_name("decideHubHopResponse")
pub fn decide_hub_hop_response(
  hop : String,
  status : Int,
  has_edge_proxy_marker : Bool,
  is_extension : Bool,
  renewed_after_401 : Bool,
) -> MbtHubHopResponseDecision {
  if status == 401 && !renewed_after_401 {
    return { outcome: "retry_after_401_renewal", hasStatus: false, status: 0 }
  }
  if status == 401 || status == 426 {
    if is_extension {
      return { outcome: "return_response", hasStatus: false, status: 0 }
    }
    return {
      outcome: "fallback_web_and_notify",
      hasStatus: true,
      status,
    }
  }
  if hop == "edge" &&
    !has_edge_proxy_marker &&
    (status == 404 || status == 405) {
    return { outcome: "disable_edge_and_next_hop", hasStatus: false, status: 0 }
  }
  { outcome: "return_response", hasStatus: false, status: 0 }
}
