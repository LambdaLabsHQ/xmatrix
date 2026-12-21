///|
/// 0 reject, 1 acknowledge an already covered edit, 2 commit sections,
/// 3 commit the tail, 4 commit both (legacy unscoped clients only).
/// Only an explicit append can rebase across edits to other sections,
/// and only while its original tail is still current.
#export_name("document_flush_plan")
pub fn document_flush_plan(
  stale : Bool,
  covered_edit : Bool,
  edit_only : Bool,
  append_only : Bool,
  edits : Bool,
  tail : Bool,
  same_tail : Bool,
) -> Int32 where {
  proof_ensure: r => {
    !stale ||
    r == 0 ||
    r == 1 ||
    (r == 3 && same_tail && append_only && !edit_only && tail)
  },
  proof_ensure: r => !append_only || r == 0 || r == 3,
  proof_ensure: r => !edit_only || r == 0 || r == 1 || r == 2,
  proof_ensure: r => {
    if stale {
      if covered_edit && edit_only && !append_only {
        r == 1
      } else if same_tail && append_only && !edit_only && tail {
        r == 3
      } else {
        r == 0
      }
    } else if edits && !append_only {
      if tail && !edit_only {
        r == 4
      } else {
        r == 2
      }
    } else if tail && !edit_only {
      r == 3
    } else if append_only {
      r == 0
    } else {
      r == 1
    }
  },
} {
  if stale {
    if edit_only && !append_only && covered_edit {
      1
    } else if append_only && !edit_only && tail && same_tail {
      3
    } else {
      0
    }
  } else if tail && !edit_only {
    if edits && !append_only {
      4
    } else {
      3
    }
  } else if append_only {
    0
  } else if edits {
    2
  } else {
    1
  }
}
