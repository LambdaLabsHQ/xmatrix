///|
/// Verified Channel body admission & marked-reply parser boundary algebra.
///
/// Proves universally via Z3 (`moon prove --deny-warn`):
///   1. Tag-only Channel body admission: ONLY an explicitly closed, non-empty,
///      non-control `⟦doc <target> …⟧ … ⟦/doc⟧` (or legacy `⟦say …⟧ … ⟦/say⟧`)
///      block outside page co-write turns may enter the Channel body. Bare text
///      (`LocalText`, e.g. provider quota warnings like `⚠ Individual quota
///      reached...` or agent local commentary) is NEVER admitted regardless of
///      length, paragraph breaks, tool calls, or turn end.
///   2. Live preview containment: streamed preview frames (`append`) only carry
///      text inside an active local non-patch, non-control `Doc`/`Say` body
///      outside page co-write turns — never `LocalText`, `Status`, `InvalidDoc`,
///      control cards, or raw `patch:` `<<<`/`===`/`>>>` hunks.
///   3. Code-state boundary hygiene: backticks/tildes inside `⟦status⟧` never
///      enter inline/fenced code mode; every tool, thinking, turn, and marker
///      boundary resets `code_state` to `None` (`0`) so an unclosed backtick or
///      fence cannot leak across boundaries and swallow subsequent `⟦status⟧` or
///      `⟦doc …⟧` markers.
///   4. Fail-closed active-marker boundary transitions: no boundary (`ToolCall`,
///      `Thinking`, `TurnEnd`, `TurnStart`, `UnquotedOpener`) can ever commit a
///      Channel body. Unclosed `Doc`/`Say` always aborts at tool/thinking/turn
///      boundaries; unclosed `Status` flushes cursor-only; unclosed `InvalidDoc`
///      emits local error feedback and never swallows subsequent markers.
///   5. Patch containment & turn-end silence: failed `patch:` blocks never write
///      raw hunk syntax to the Channel, and no turn termination (`completed`,
///      `failed`, `interrupted`, `cancelled`) ever flushes bare text as a block.

///|
/// Whether a parser/reporter event may write or edit a Channel document body.
///
/// `event_kind`:
///   0 = LocalText (unmarked prose, quota warnings, CLI errors, local thoughts)
///   1 = Status (`⟦status⟧ … ⟦/status⟧`)
///   2 = InvalidMarker (bare `⟦doc⟧` or unparseable header)
///   3 = UnclosedReply (`⟦doc …⟧` / `⟦say …⟧` never closed)
///   4 = EmptyReply (closed with whitespace-only body)
///   5 = ControlAction (`ask`/`confirm`/`choose`/`delete`/`move`/`react`/...)
///   6 = ClosedBodyReply (valid, explicitly closed `Doc`/`Say` body)
#export_name("marked_channel_body_admitted")
pub fn marked_channel_body_admitted(
  event_kind : Int,
  is_page_cowrite : Bool,
  is_closed : Bool,
  has_valid_target : Bool,
  has_non_empty_body : Bool,
  is_control : Bool,
  bare_char_count : Int,
) -> Bool where {
  proof_require: event_kind >= 0 && event_kind <= 6 && bare_char_count >= 0,
  proof_ensure: res => if event_kind != 6 {
    !res
  } else if is_page_cowrite || !is_closed || !has_valid_target || !has_non_empty_body || is_control {
    !res
  } else {
    res
  },
} {
  let _ = bare_char_count
  event_kind == 6 &&
  !is_page_cowrite &&
  is_closed &&
  has_valid_target &&
  has_non_empty_body &&
  !is_control
}

///|
/// Whether live streaming preview frames (`LiveOutputFrame.append`) may stream
/// text for the current parser state.
///
/// `active_kind`: 0 = None, 1 = Doc, 2 = Say, 3 = Status, 4 = InvalidDoc.
#export_name("marked_live_preview_admitted")
pub fn marked_live_preview_admitted(
  active_kind : Int,
  targets_local_channel : Bool,
  is_patch : Bool,
  is_control : Bool,
  is_page_cowrite : Bool,
) -> Bool where {
  proof_require: active_kind >= 0 && active_kind <= 4,
  proof_ensure: res => res ==
  (
    (active_kind == 1 || active_kind == 2) &&
    targets_local_channel &&
    !is_patch &&
    !is_control &&
    !is_page_cowrite
  ),
} {
  (active_kind == 1 || active_kind == 2) &&
  targets_local_channel &&
  !is_patch &&
  !is_control &&
  !is_page_cowrite
}

///|
/// Next code-quoting state after scanning a run of `` ` `` or `~` characters.
///
/// `active_kind`: 0 = None, 1 = Doc, 2 = Say, 3 = Status, 4 = InvalidDoc.
/// `code_state`:  0 = None, 1 = Inline, 2 = Fence.
#export_name("marked_parser_code_after_fence_char")
pub fn marked_parser_code_after_fence_char(
  active_kind : Int,
  code_state : Int,
  is_backtick : Bool,
  run_len : Int,
  at_line_start : Bool,
  open_len : Int,
  same_mark : Bool,
) -> Int where {
  proof_require: active_kind >= 0 &&
  active_kind <= 4 &&
  code_state >= 0 &&
  code_state <= 2 &&
  run_len >= 1 &&
  open_len >= 0,
  proof_ensure: res => res >= 0 &&
  res <= 2 &&
  (if active_kind == 3 || active_kind == 4 { res == 0 } else { true }),
} {
  if active_kind == 3 || active_kind == 4 {
    0
  } else if code_state == 0 {
    if at_line_start && run_len >= 3 {
      2
    } else if is_backtick {
      1
    } else {
      0
    }
  } else if code_state == 1 {
    if is_backtick && run_len == open_len {
      0
    } else {
      1
    }
  } else if at_line_start && same_mark && run_len >= open_len {
    0
  } else {
    2
  }
}

///|
/// Next code-quoting state at a stream boundary.
///
/// `boundary_kind`:
///   0 = ToolCall, 1 = Thinking, 2 = TurnEnd, 3 = TurnStart,
///   4 = MarkerOpen, 5 = MarkerClose, 6 = Newline.
#export_name("marked_parser_boundary_next_code")
pub fn marked_parser_boundary_next_code(
  active_kind : Int,
  code_state : Int,
  boundary_kind : Int,
) -> Int where {
  proof_require: active_kind >= 0 &&
  active_kind <= 4 &&
  code_state >= 0 &&
  code_state <= 2 &&
  boundary_kind >= 0 &&
  boundary_kind <= 6,
  proof_ensure: res => res >= 0 &&
  res <= 2 &&
  (
    if boundary_kind != 6 {
      res == 0
    } else if active_kind == 3 || active_kind == 4 || code_state == 1 {
      res == 0
    } else {
      res == code_state
    }
  ),
} {
  if boundary_kind != 6 {
    0
  } else if active_kind == 3 || active_kind == 4 || code_state == 1 {
    0
  } else {
    code_state
  }
}

///|
/// Fail-closed active-marker outcome at a non-closing boundary.
///
/// `active_kind`:   0 = None, 1 = Doc, 2 = Say, 3 = Status, 4 = InvalidDoc.
/// `boundary_kind`: 0 = ToolCall, 1 = Thinking, 2 = TurnEnd, 3 = TurnStart,
///                  4 = UnquotedOpener.
///
/// Returns outcome code (strictly in `0..=3`; NEVER commits a Channel body):
///   0 = Noop
///   1 = FlushStatus (cursor-only)
///   2 = AbortUnclosedReply (drop draft & retract preview)
///   3 = EmitInvalidMarker (local diagnostic feedback only)
#export_name("marked_parser_boundary_outcome")
pub fn marked_parser_boundary_outcome(
  active_kind : Int,
  boundary_kind : Int,
) -> Int where {
  proof_require: active_kind >= 0 &&
  active_kind <= 4 &&
  boundary_kind >= 0 &&
  boundary_kind <= 4,
  proof_ensure: res => res >= 0 &&
  res <= 3 &&
  (
    if active_kind == 0 {
      res == 0
    } else if active_kind == 3 {
      res == 1
    } else if active_kind == 4 {
      res == 3
    } else if boundary_kind == 4 {
      res == 0
    } else {
      res == 2
    }
  ),
} {
  if active_kind == 0 {
    0
  } else if active_kind == 3 {
    1
  } else if active_kind == 4 {
    3
  } else if boundary_kind == 4 {
    0
  } else {
    2
  }
}

///|
/// Next `active_kind` after applying `marked_parser_boundary_outcome`.
#export_name("marked_parser_boundary_next_active")
pub fn marked_parser_boundary_next_active(
  active_kind : Int,
  boundary_kind : Int,
) -> Int where {
  proof_require: active_kind >= 0 &&
  active_kind <= 4 &&
  boundary_kind >= 0 &&
  boundary_kind <= 4,
  proof_ensure: res => res >= 0 &&
  res <= 4 &&
  (
    if (active_kind == 1 || active_kind == 2) && boundary_kind == 4 {
      res == active_kind
    } else {
      res == 0
    }
  ),
} {
  if (active_kind == 1 || active_kind == 2) && boundary_kind == 4 {
    active_kind
  } else {
    0
  }
}

///|
/// Patch body admission: a `patch:` target can never write raw `<<<`/`===`/`>>>`
/// patch syntax to a Channel when patch application failed.
#export_name("marked_patch_body_admitted")
pub fn marked_patch_body_admitted(
  is_patch : Bool,
  patch_applied : Bool,
  has_non_empty_result : Bool,
) -> Bool where {
  proof_ensure: res => if is_patch {
    res == (patch_applied && has_non_empty_result)
  } else {
    res == has_non_empty_result
  },
} {
  if is_patch {
    patch_applied && has_non_empty_result
  } else {
    has_non_empty_result
  }
}

///|
/// Turn-end bare-text flush gate: universally false across every turn outcome
/// (`0 = Completed, 1 = Failed, 2 = Interrupted, 3 = Cancelled`) and every bare
/// character count.
#export_name("marked_turn_end_bare_flush_admitted")
pub fn marked_turn_end_bare_flush_admitted(
  turn_outcome : Int,
  bare_non_ws_chars : Int,
  has_paragraph_break : Bool,
) -> Bool where {
  proof_require: turn_outcome >= 0 &&
  turn_outcome <= 3 &&
  bare_non_ws_chars >= 0,
  proof_ensure: res => !res,
} {
  let _ = (turn_outcome, bare_non_ws_chars, has_paragraph_break)
  false
}
