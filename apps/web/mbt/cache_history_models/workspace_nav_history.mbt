///| Pure viewing-stack state machine, path metadata inference, keyboard
/// shortcut mapping, and scroll-restore planning for `workspace-nav-history.ts`.

///|
pub(all) struct MbtNavEntryMeta {
  title : String
  kind : String
}

///|
pub(all) struct MbtNavHistoryEntry {
  id : Int
  path : String
  title : String
  kind : String
  hasScrollTop : Bool
  scrollTop : Int
}

///|
pub(all) struct MbtNavHistoryState {
  entries : FixedArray[MbtNavHistoryEntry]
  index : Int
  nextId : Int
}

///|
pub(all) struct MbtNavPushResult {
  state : MbtNavHistoryState
  entry : MbtNavHistoryEntry
  pushed : Bool
  changed : Bool
}

///|
pub(all) struct MbtNavReplaceResult {
  state : MbtNavHistoryState
  entry : MbtNavHistoryEntry
  changed : Bool
}

///|
pub(all) struct MbtNavStateUpdate {
  state : MbtNavHistoryState
  changed : Bool
}

///|
pub(all) struct MbtNavScrollRestoreTick {
  action : String
  scrollTop : Int
}

///|
fn view_segment_title(segment : String) -> String? {
  match segment {
    "pages" | "memory" | "automation" => Some("Memory")
    "messages" | "flow" | "direct" | "channels" | "c" => Some("Flow")
    "status" | "agents" | "roles" => Some("Agents")
    "machines" => Some("Machines")
    "local" => Some("This Machine")
    "apps" => Some("App")
    "import" => Some("Import")
    "activity" => Some("Activity")
    "team" => Some("Team")
    "profile" => Some("Profile")
    "settings" => Some("Settings")
    "admin" => Some("Platform admin")
    "more" => Some("More")
    _ => None
  }
}

///|
fn split_path_segments(pathname : String) -> Array[String] {
  let out : Array[String] = []
  let len = pathname.length()
  let mut start = 0
  for i = 0; i <= len; i = i + 1 {
    if i == len || pathname.code_unit_at(i) == 47 {
      if i > start {
        out.push(pathname.unsafe_substring(start~, end=i))
      }
      start = i + 1
    }
  }
  out
}

///|
fn find_query_param(search : String, key : String) -> String? {
  if search.length() <= 1 || search.code_unit_at(0) != 63 {
    return None
  }
  let len = search.length()
  let mut i = 1
  while i < len {
    let mut amp = len
    for j = i; j < len; j = j + 1 {
      if search.code_unit_at(j) == 38 {
        amp = j
        break
      }
    }
    let mut eq = -1
    for j = i; j < amp; j = j + 1 {
      if search.code_unit_at(j) == 61 {
        eq = j
        break
      }
    }
    let k = if eq >= 0 {
      search.unsafe_substring(start=i, end=eq)
    } else {
      search.unsafe_substring(start=i, end=amp)
    }
    if k == key {
      let v = if eq >= 0 {
        search.unsafe_substring(start=eq + 1, end=amp)
      } else {
        ""
      }
      return Some(v)
    }
    i = amp + 1
  }
  None
}

///|
#export_name("wnhNavPathBase")
pub fn wnh_nav_path_base(normalized_path : String) -> String {
  let len = normalized_path.length()
  for i = 0; i < len; i = i + 1 {
    if normalized_path.code_unit_at(i) == 35 {
      return normalized_path.unsafe_substring(start=0, end=i)
    }
  }
  normalized_path
}

///|
#export_name("wnhInferNavEntryMeta")
pub fn wnh_infer_nav_entry_meta(
  pathname : String,
  search : String,
) -> MbtNavEntryMeta {
  let segments = split_path_segments(pathname)
  if segments.length() == 0 || segments[0] != "app" {
    return { title: "Workspace", kind: "view" }
  }
  let child = if segments.length() >= 3 {
    segments[2]
  } else if segments.length() == 2 {
    segments[1]
  } else {
    ""
  }
  if child == "channels" || child == "c" {
    if segments.length() >= 4 && segments[3].length() > 0 {
      return { title: "Flow", kind: "flow" }
    }
    return { title: "Flow", kind: "view" }
  }
  if child == "pages" || child == "memory" || child == "automation" {
    let page_param = match find_query_param(search, "page") {
      Some(v) => trim_str(v)
      None => ""
    }
    if page_param.length() == 0 || page_param == "overview" {
      return { title: "Overview", kind: "overview" }
    }
    return { title: "Memory", kind: "page" }
  }
  if child.length() > 0 {
    match view_segment_title(child) {
      Some(title) => return { title, kind: "view" }
      None => ()
    }
  }
  match find_query_param(search, "view") {
    Some(raw) => {
      let trimmed = trim_str(raw)
      if trimmed.length() > 0 {
        match view_segment_title(trimmed) {
          Some(title) => return { title, kind: "view" }
          None => ()
        }
      }
    }
    None => ()
  }
  { title: "Flow", kind: "view" }
}

///|
fn resolve_entry_title_kind(
  inferred : MbtNavEntryMeta,
  has_meta_title : Bool,
  meta_title : String,
  has_meta_kind : Bool,
  meta_kind : String,
) -> (String, String) {
  let trimmed = if has_meta_title { trim_str(meta_title) } else { "" }
  let title = if trimmed.length() > 0 { trimmed } else { inferred.title }
  let kind = if has_meta_kind && meta_kind.length() > 0 {
    meta_kind
  } else {
    inferred.kind
  }
  (title, kind)
}

///|
#export_name("wnhCreateInitial")
pub fn wnh_create_initial(
  normalized_path : String,
  inferred_title : String,
  inferred_kind : String,
  has_meta_title : Bool,
  meta_title : String,
  has_meta_kind : Bool,
  meta_kind : String,
) -> MbtNavHistoryState {
  let (title, kind) = resolve_entry_title_kind(
    { title: inferred_title, kind: inferred_kind },
    has_meta_title,
    meta_title,
    has_meta_kind,
    meta_kind,
  )
  let entry : MbtNavHistoryEntry = {
    id: 1,
    path: normalized_path,
    title,
    kind,
    hasScrollTop: false,
    scrollTop: 0,
  }
  { entries: [entry], index: 0, nextId: 2 }
}

///|
#export_name("wnhPush")
pub fn wnh_push(
  state : MbtNavHistoryState,
  normalized_path : String,
  inferred_title : String,
  inferred_kind : String,
  has_meta_title : Bool,
  meta_title : String,
  has_meta_kind : Bool,
  meta_kind : String,
  max_entries : Int,
) -> MbtNavPushResult {
  let len = state.entries.length()
  if len == 0 || state.index < 0 || state.index >= len {
    let initial = wnh_create_initial(
      normalized_path,
      inferred_title,
      inferred_kind,
      has_meta_title,
      meta_title,
      has_meta_kind,
      meta_kind,
    )
    return {
      state: initial,
      entry: initial.entries[0],
      pushed: true,
      changed: true,
    }
  }
  let current = state.entries[state.index]
  if current.path == normalized_path {
    return { state, entry: current, pushed: false, changed: false }
  }
  let (title, kind) = resolve_entry_title_kind(
    { title: inferred_title, kind: inferred_kind },
    has_meta_title,
    meta_title,
    has_meta_kind,
    meta_kind,
  )
  let entry : MbtNavHistoryEntry = {
    id: state.nextId,
    path: normalized_path,
    title,
    kind,
    hasScrollTop: false,
    scrollTop: 0,
  }
  let limit = if max_entries < 1 { 1 } else { max_entries }
  let retained_len = state.index + 2
  let start = if retained_len > limit { retained_len - limit } else { 0 }
  let out : Array[MbtNavHistoryEntry] = []
  for i = start; i <= state.index; i = i + 1 {
    out.push(state.entries[i])
  }
  out.push(entry)
  let entries = FixedArray::from_array(out)
  {
    state: { entries, index: entries.length() - 1, nextId: state.nextId + 1 },
    entry,
    pushed: true,
    changed: true,
  }
}

///|
#export_name("wnhReplace")
pub fn wnh_replace(
  state : MbtNavHistoryState,
  normalized_path : String,
  inferred_title : String,
  inferred_kind : String,
  has_meta_title : Bool,
  meta_title : String,
  has_meta_kind : Bool,
  meta_kind : String,
  preserve_meta : Bool,
) -> MbtNavReplaceResult {
  let len = state.entries.length()
  if len == 0 || state.index < 0 || state.index >= len {
    let initial = wnh_create_initial(
      normalized_path,
      inferred_title,
      inferred_kind,
      has_meta_title,
      meta_title,
      has_meta_kind,
      meta_kind,
    )
    return { state: initial, entry: initial.entries[0], changed: true }
  }
  let current = state.entries[state.index]
  let keep_meta = preserve_meta ||
    wnh_nav_path_base(current.path) == wnh_nav_path_base(normalized_path)
  let base_title = if keep_meta { current.title } else { inferred_title }
  let base_kind = if keep_meta { current.kind } else { inferred_kind }
  let (title, kind) = resolve_entry_title_kind(
    { title: base_title, kind: base_kind },
    has_meta_title,
    meta_title,
    has_meta_kind,
    meta_kind,
  )
  let next_entry : MbtNavHistoryEntry = {
    id: current.id,
    path: normalized_path,
    title,
    kind,
    hasScrollTop: false,
    scrollTop: 0,
  }
  if current.path == next_entry.path &&
    current.title == next_entry.title &&
    current.kind == next_entry.kind {
    return { state, entry: current, changed: false }
  }
  let out : Array[MbtNavHistoryEntry] = []
  for i = 0; i < len; i = i + 1 {
    out.push(if i == state.index { next_entry } else { state.entries[i] })
  }
  {
    state: {
      entries: FixedArray::from_array(out),
      index: state.index,
      nextId: state.nextId,
    },
    entry: next_entry,
    changed: true,
  }
}

///|
#export_name("wnhUpdateCurrentMeta")
pub fn wnh_update_current_meta(
  state : MbtNavHistoryState,
  title : String,
  kind : String,
  has_path : Bool,
  normalized_meta_path : String,
) -> MbtNavStateUpdate {
  let len = state.entries.length()
  if len == 0 || state.index < 0 || state.index >= len {
    return { state, changed: false }
  }
  let current = state.entries[state.index]
  if has_path &&
    wnh_nav_path_base(normalized_meta_path) != wnh_nav_path_base(current.path) {
    return { state, changed: false }
  }
  let trimmed = trim_str(title)
  if trimmed.length() == 0 {
    return { state, changed: false }
  }
  if current.title == trimmed && current.kind == kind {
    return { state, changed: false }
  }
  let updated : MbtNavHistoryEntry = {
    id: current.id,
    path: current.path,
    title: trimmed,
    kind,
    hasScrollTop: current.hasScrollTop,
    scrollTop: current.scrollTop,
  }
  let out : Array[MbtNavHistoryEntry] = []
  for i = 0; i < len; i = i + 1 {
    out.push(if i == state.index { updated } else { state.entries[i] })
  }
  {
    state: {
      entries: FixedArray::from_array(out),
      index: state.index,
      nextId: state.nextId,
    },
    changed: true,
  }
}

///|
#export_name("wnhUpdateCurrentScrollTop")
pub fn wnh_update_current_scroll_top(
  state : MbtNavHistoryState,
  raw_scroll_top : Double,
) -> MbtNavStateUpdate {
  let len = state.entries.length()
  if len == 0 || state.index < 0 || state.index >= len {
    return { state, changed: false }
  }
  let scroll_top = if !raw_scroll_top.is_nan() &&
    !raw_scroll_top.is_inf() &&
    raw_scroll_top > 0.0 {
    (raw_scroll_top + 0.5).floor().to_int()
  } else {
    0
  }
  let current = state.entries[state.index]
  let prev_scroll = if current.hasScrollTop { current.scrollTop } else { 0 }
  if prev_scroll == scroll_top {
    return { state, changed: false }
  }
  let updated : MbtNavHistoryEntry = {
    id: current.id,
    path: current.path,
    title: current.title,
    kind: current.kind,
    hasScrollTop: true,
    scrollTop: scroll_top,
  }
  let out : Array[MbtNavHistoryEntry] = []
  for i = 0; i < len; i = i + 1 {
    out.push(if i == state.index { updated } else { state.entries[i] })
  }
  {
    state: {
      entries: FixedArray::from_array(out),
      index: state.index,
      nextId: state.nextId,
    },
    changed: true,
  }
}

///|
#export_name("wnhNavShortcutDirection")
pub fn wnh_nav_shortcut_direction(
  key : String,
  code : String,
  meta_key : Bool,
  ctrl_key : Bool,
  alt_key : Bool,
  shift_key : Bool,
  default_prevented : Bool,
  is_composing : Bool,
  apple : Bool,
) -> String? {
  if default_prevented || is_composing {
    return None
  }
  if apple {
    if meta_key && !ctrl_key && !alt_key && !shift_key {
      if code == "BracketLeft" || key == "[" {
        return Some("back")
      }
      if code == "BracketRight" || key == "]" {
        return Some("forward")
      }
    }
    if ctrl_key && !meta_key && !alt_key {
      if !shift_key && (code == "Minus" || key == "-") {
        return Some("back")
      }
      if shift_key && (code == "Minus" || key == "_" || key == "-") {
        return Some("forward")
      }
    }
    return None
  }
  if !alt_key || ctrl_key || meta_key || shift_key {
    return None
  }
  if key == "ArrowLeft" {
    return Some("back")
  }
  if key == "ArrowRight" {
    return Some("forward")
  }
  None
}

///|
#export_name("wnhSyncOnPopState")
pub fn wnh_sync_on_pop_state(
  state : MbtNavHistoryState,
  has_entry_id : Bool,
  entry_id : Int,
  normalized_path : String,
  inferred_title : String,
  inferred_kind : String,
) -> MbtNavStateUpdate {
  let len = state.entries.length()
  if has_entry_id {
    let mut target_idx = -1
    for i = 0; i < len; i = i + 1 {
      if state.entries[i].id == entry_id {
        target_idx = i
        break
      }
    }
    if target_idx >= 0 {
      let target = state.entries[target_idx]
      if state.index == target_idx && target.path == normalized_path {
        return { state, changed: false }
      }
      if target.path == normalized_path {
        return {
          state: { entries: state.entries, index: target_idx, nextId: state.nextId },
          changed: true,
        }
      }
      let updated : MbtNavHistoryEntry = {
        id: target.id,
        path: normalized_path,
        title: target.title,
        kind: target.kind,
        hasScrollTop: target.hasScrollTop,
        scrollTop: target.scrollTop,
      }
      let out : Array[MbtNavHistoryEntry] = []
      for i = 0; i < len; i = i + 1 {
        out.push(if i == target_idx { updated } else { state.entries[i] })
      }
      return {
        state: {
          entries: FixedArray::from_array(out),
          index: target_idx,
          nextId: state.nextId,
        },
        changed: true,
      }
    }
  }
  if state.index > 0 && state.entries[state.index - 1].path == normalized_path {
    return {
      state: { entries: state.entries, index: state.index - 1, nextId: state.nextId },
      changed: true,
    }
  }
  if state.index >= 0 &&
    state.index + 1 < len &&
    state.entries[state.index + 1].path == normalized_path {
    return {
      state: { entries: state.entries, index: state.index + 1, nextId: state.nextId },
      changed: true,
    }
  }
  let id = if has_entry_id { entry_id } else { state.nextId }
  let next_id = if state.nextId + 1 > id + 1 { state.nextId + 1 } else { id + 1 }
  let entry : MbtNavHistoryEntry = {
    id,
    path: normalized_path,
    title: inferred_title,
    kind: inferred_kind,
    hasScrollTop: false,
    scrollTop: 0,
  }
  { state: { entries: [entry], index: 0, nextId: next_id }, changed: true }
}

///|
#export_name("wnhPlanScrollRestoreTick")
pub fn wnh_plan_scroll_restore_tick(
  has_scroller : Bool,
  scroll_height : Double,
  client_height : Double,
  target_scroll_top : Int,
  attempts : Int,
  max_frames : Int,
) -> MbtNavScrollRestoreTick {
  if has_scroller {
    let raw_max = scroll_height - client_height
    let max_scroll = if raw_max > 0.0 { raw_max } else { 0.0 }
    if max_scroll >= target_scroll_top.to_double() {
      return { action: "set_and_abort", scrollTop: target_scroll_top }
    }
    if max_scroll > 0.0 {
      return {
        action: if attempts >= max_frames { "set_and_abort" } else { "set_and_continue" },
        scrollTop: max_scroll.to_int(),
      }
    }
  }
  if attempts >= max_frames {
    { action: "abort", scrollTop: 0 }
  } else {
    { action: "continue", scrollTop: 0 }
  }
}

///|
#export_name("wnhPlanJumpDelta")
pub fn wnh_plan_jump_delta(
  target_index : Int,
  current_index : Int,
  entries_len : Int,
) -> Int {
  if target_index < 0 || target_index >= entries_len {
    return 0
  }
  target_index - current_index
}
