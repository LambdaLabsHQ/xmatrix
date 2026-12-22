///| Signup attribution normalization and host policy.

///|
fn ss_is_lower_alnum(cu : Int) -> Bool {
  (cu >= 48 && cu <= 57) || (cu >= 97 && cu <= 122)
}

///|
fn ss_is_lower_alnum_hyphen(cu : Int) -> Bool {
  ss_is_lower_alnum(cu) || cu == 45
}

///|
fn ss_valid_host(host : String) -> Bool {
  let n = host.length()
  if n == 0 {
    return false
  }
  let mut labels = 0
  let mut start = 0
  let mut i = 0
  while i <= n {
    if i == n || host.code_unit_at(i).to_int() == 46 {
      let len = i - start
      if len < 1 || len > 63 {
        return false
      }
      if !ss_is_lower_alnum(host.code_unit_at(start).to_int()) ||
        !ss_is_lower_alnum(host.code_unit_at(i - 1).to_int()) {
        return false
      }
      let mut j = start + 1
      while j < i - 1 {
        if !ss_is_lower_alnum_hyphen(host.code_unit_at(j).to_int()) {
          return false
        }
        j += 1
      }
      labels += 1
      start = i + 1
    }
    i += 1
  }
  labels >= 2
}

///|
pub fn normalize_signup_source_host(value : String?) -> String? {
  match value {
    None => None
    Some(raw) => {
      let mut host = pm_lower_ascii(pm_trim(raw))
      if host.has_prefix("www.") {
        host = host.unsafe_substring(start=4, end=host.length())
      }
      if host == "direct" {
        return Some(host)
      }
      if host.length() > 64 || !ss_valid_host(host) {
        None
      } else {
        Some(host)
      }
    }
  }
}

///|
pub fn normalize_signup_source_ref(value : String?) -> String? {
  match value {
    None => None
    Some(raw) => {
      let refTag = pm_lower_ascii(pm_trim(raw))
      let n = refTag.length()
      if n < 1 || n > 32 {
        return None
      }
      for i = 0; i < n; i = i + 1 {
        let cu = refTag.code_unit_at(i).to_int()
        if !(ss_is_lower_alnum(cu) || cu == 95 || cu == 45) {
          return None
        }
      }
      Some(refTag)
    }
  }
}

///|
pub fn normalize_signup_source_utm(value : String?) -> String? {
  match value {
    None => None
    Some(raw) => {
      let tag = pm_lower_ascii(pm_trim(raw))
      let n = tag.length()
      if n < 1 || n > 64 {
        return None
      }
      for i = 0; i < n; i = i + 1 {
        let cu = tag.code_unit_at(i).to_int()
        if !(ss_is_lower_alnum(cu) || cu == 46 || cu == 95 || cu == 45) {
          return None
        }
      }
      Some(tag)
    }
  }
}

///|
pub fn normalize_signup_paid_click(value : String?) -> String? {
  match value {
    None => None
    Some(raw) => {
      let network = pm_lower_ascii(pm_trim(raw))
      if network == "x" || network == "google" {
        Some(network)
      } else {
        None
      }
    }
  }
}

///|
pub fn is_own_signup_source_host(host : String) -> Bool {
  host == "xmatrix.sh" ||
  host == "xmatrix.page" ||
  host.has_suffix(".xmatrix.sh") ||
  host.has_suffix(".xmatrix.page")
}

///|
fn ss_opt_present(value : String?) -> Bool {
  match value {
    Some(s) => s.length() > 0
    None => false
  }
}

///|
pub fn has_explicit_signup_source(
  host : String,
  refTag : String?,
  utm_source : String?,
  utm_medium : String?,
  utm_campaign : String?,
  utm_content : String?,
  paid_click : String?,
) -> Bool {
  host != "direct" ||
  ss_opt_present(refTag) ||
  ss_opt_present(utm_source) ||
  ss_opt_present(utm_medium) ||
  ss_opt_present(utm_campaign) ||
  ss_opt_present(utm_content) ||
  ss_opt_present(paid_click)
}

///|
pub fn can_carry_signup_source_on_return(pathname : String) -> Bool {
  pathname == "/app" ||
  pathname.has_prefix("/app/") ||
  pathname == "/billing" ||
  pathname == "/console" ||
  pathname.has_prefix("/spaces/")
}
