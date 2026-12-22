///| Pure diagnostics consent regime and decision algebra.

///|
const CONSENT_REQUIRED_CODES : String = " AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE AX GF GP MQ RE YT MF IS LI NO GB GG JE IM GI CH "

///|
pub fn diagnostics_regime_for_country(country : String?) -> String {
  let raw = match country {
    Some(v) => v
    None => return "consent-required"
  }
  let code = pm_upper_ascii(pm_trim(raw))
  if code.length() != 2 {
    return "consent-required"
  }
  for i = 0; i < 2; i = i + 1 {
    let cu = code.code_unit_at(i).to_int()
    if cu < 65 || cu > 90 {
      return "consent-required"
    }
  }
  if code == "XX" || code == "T1" {
    return "consent-required"
  }
  if pm_index_of(CONSENT_REQUIRED_CODES, " " + code + " ", 0) >= 0 {
    "consent-required"
  } else {
    "default-ok"
  }
}

///|
pub(all) struct DiagnosticsDecision {
  send : Bool
  prompt : String
}

///|
pub fn diagnostics_decision(
  build : String,
  hasConsent : Bool,
  accountRegime : String,
  requestRegime : String,
  hasChoice : Bool,
  choice : String,
  consentAgeMs : Double,
  privacySignal : Bool,
) -> DiagnosticsDecision {
  let fresh = hasConsent &&
    consentAgeMs == consentAgeMs &&
    consentAgeMs >= 0.0 &&
    consentAgeMs <= 600000.0 &&
    accountRegime.length() > 0 &&
    requestRegime.length() > 0
  if !fresh {
    return { send: false, prompt: "none" }
  }
  if hasChoice && choice == "opted-in" {
    return { send: true, prompt: "none" }
  }
  if (hasChoice && choice == "opted-out") || privacySignal || build != "beta" {
    return { send: false, prompt: "none" }
  }
  if accountRegime == "default-ok" && requestRegime == "default-ok" {
    return { send: true, prompt: "notice" }
  }
  { send: false, prompt: "opt-in" }
}
