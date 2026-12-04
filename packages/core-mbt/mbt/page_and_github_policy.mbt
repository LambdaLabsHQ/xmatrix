/// Formally verified Page section-edit and embedded GitHub-file read gates.
///
/// Page section edit decision codes:
///   0 = allow
///   1 = deny_heading_required (400)
///   2 = deny_section_not_found (404)
///
/// Embedded GitHub file read decision codes:
///   0 = allow
///   1 = deny_invalid_ref (400)
///   2 = deny_not_referenced (404)
///   3 = deny_connection_required (409)

///|
#export_name("page_section_edit_gate")
pub fn page_section_edit_gate(
  has_section_id : Bool,
  has_heading_line : Bool,
  section_found : Bool,
) -> Int where {
  proof_ensure: result => {
    if !has_section_id {
      if section_found {
        result == 0
      } else {
        result == 2
      }
    } else if !has_heading_line {
      result == 1
    } else if !section_found {
      result == 2
    } else {
      result == 0
    }
  },
} {
  if has_section_id && !has_heading_line {
    1
  } else if !section_found {
    2
  } else {
    0
  }
}

///|
#export_name("page_github_file_read_gate")
pub fn page_github_file_read_gate(
  has_valid_ref : Bool,
  is_referenced : Bool,
  has_configured_connection : Bool,
) -> Int where {
  proof_ensure: result => {
    if !has_valid_ref {
      result == 1
    } else if !is_referenced {
      result == 2
    } else if !has_configured_connection {
      result == 3
    } else {
      result == 0
    }
  },
} {
  if !has_valid_ref {
    1
  } else if !is_referenced {
    2
  } else if !has_configured_connection {
    3
  } else {
    0
  }
}
